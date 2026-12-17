/**
 * IPC Handlers: toàn bộ logic nghiệp vụ chạy trong Main process
 * (SQLite, file ảnh, settings PIN, thống kê)
 */
const { ipcMain } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const sharp = require('sharp');
const { getDataRoot, getUploadsDir, initDatabase, reinitDb, getDb } = require('./db');

function hashPin(pin) {
  return crypto.createHash('sha256').update(String(pin)).digest('hex');
}

function getSetting(db, key) {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setSetting(db, key, value) {
  getDb().prepare('INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)').run(key, String(value));
}

/** Bỏ dấu tiếng Việt + chuẩn hóa làm tên thư mục an toàn: "TH A Lưới 1" -> "th_a_luoi_1" */
function slugify(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

/** Đường dẫn thư mục ảnh của một tủ: uploads/<trường_bỏ_dấu>/<mã_QR>/ */
function fridgeImageDir(db, schoolId, qrCode) {
  let schoolName = '';
  if (schoolId) {
    const row = getDb().prepare('SELECT name FROM schools WHERE id = ?').get(Number(schoolId));
    if (row) schoolName = row.name;
  }
  const schoolSeg = slugify(schoolName) || 'chua_gan_truong';
  const qrSeg = slugify(qrCode) || 'ma_qr';
  return path.join(getUploadsDir(), schoolSeg, qrSeg);
}

/** Nén ảnh (max width 1000px, JPEG 80%) từ base64 vào thư mục, trả đường dẫn tương đối */
async function saveCompressedImage(dir, base64, fileName) {
  await fs.promises.mkdir(dir, { recursive: true });
  const raw = String(base64 || '').replace(/^data:.*?;base64,/, '');
  const buf = Buffer.from(raw, 'base64');
  if (!buf.length) throw new Error('dữ liệu ảnh rỗng');
  const out = path.join(dir, fileName);
  await sharp(buf)
    .rotate() // căn thẳng theo EXIF
    .resize(1000, null, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toFile(out);
  return path.relative(getDataRoot(), out).split(path.sep).join('/');
}

/** Xóa file ảnh + thư mục rỗng (nếu còn trống) */
function removeImageFiles(relPaths) {
  const dirs = new Set();
  for (const rel of relPaths || []) {
    if (!rel) continue;
    const abs = path.join(getDataRoot(), rel);
    try {
      if (fs.existsSync(abs)) fs.unlinkSync(abs);
      dirs.add(path.dirname(abs));
    } catch { /* bỏ qua */ }
  }
  // Dọn thư mục rỗng (từ trong ra ngoài, chỉ trong uploads/)
  for (const dir of Array.from(dirs).sort((a, b) => b.length - a.length)) {
    try {
      if (!dir.startsWith(getUploadsDir())) continue;
      if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    } catch { /* bỏ qua */ }
  }
}

/**
 * Xử lý ảnh của tủ sau khi tạo/cập nhật:
 * - Ảnh mới (base64): nén & lưu vào thư mục uploads/<trường>/<QR>/ với tên [QR]_qr.jpg và [QR]_tu.jpg
 * - Ảnh cũ: nếu trường hoặc mã QR đổi → di chuyển file vào thư mục mới, đổi tên theo QR mới
 * Trả về { qrPath, frPath } (đường dẫn tương đối hoặc '').
 */
async function handleFridgeImages(db, id, data, newQr, newSchoolId) {
  const current = getDb().prepare('SELECT * FROM fridges WHERE id = ?').get(id);
  const oldQr = current?.qr_code || '';
  const dir = fridgeImageDir(db, newSchoolId, newQr);
  const dirRel = path.relative(getDataRoot(), dir).split(path.sep).join('/');
  const qrCur = current?.qr_image_path || '';
  const frCur = current?.fridge_image_path || '';

  // Tên file mới dựa trên Mã QR mới
  const qrFileName = `${newQr}_qr.jpg`;
  const fridgeFileName = `${newQr}_tu.jpg`;

  let qrPath = '';
  let frPath = '';

  const ensureMoved = (oldRel, targetName) => {
    if (!oldRel) return '';
    const oldAbs = path.join(getDataRoot(), oldRel);
    if (!fs.existsSync(oldAbs)) return '';
    fs.mkdirSync(dir, { recursive: true });
    const newAbs = path.join(dir, targetName);
    const newRel = path.relative(getDataRoot(), newAbs).split(path.sep).join('/');
    if (oldRel === newRel) return oldRel;
    if (fs.existsSync(newAbs)) {
      try { fs.unlinkSync(newAbs); } catch { /* bỏ qua */ }
    }
    fs.renameSync(oldAbs, newAbs);
    removeImageFiles([]); // không ảnh hưởng
    // Dọn thư mục cũ rỗng
    const oldDir = path.dirname(oldAbs);
    try {
      if (oldDir.startsWith(getUploadsDir()) && fs.existsSync(oldDir) && fs.readdirSync(oldDir).length === 0) {
        fs.rmdirSync(oldDir);
        const parent = path.dirname(oldDir);
        if (fs.existsSync(parent) && parent.startsWith(getUploadsDir()) && fs.readdirSync(parent).length === 0) fs.rmdirSync(parent);
      }
    } catch { /* bỏ qua */ }
    return newRel;
  };

  // Xử lý khi đổi Mã QR: đổi tên thư mục và 2 file ảnh
  if (oldQr && oldQr !== newQr && (qrCur || frCur)) {
    // Di chuyển file cũ sang thư mục mới với tên file mới
    if (qrCur) {
      qrPath = ensureMoved(qrCur, qrFileName);
    }
    if (frCur) {
      frPath = ensureMoved(frCur, fridgeFileName);
    }
  } else {
    // Không đổi QR, xử lý bình thường
    if (data.qr_image_base64) {
      qrPath = await saveCompressedImage(dir, data.qr_image_base64, qrFileName);
      if (qrCur && path.dirname(qrCur) !== dirRel) removeImageFiles([qrCur]);
    } else if (qrCur) {
      qrPath = ensureMoved(qrCur, qrFileName);
    }

    if (data.fridge_image_base64) {
      frPath = await saveCompressedImage(dir, data.fridge_image_base64, fridgeFileName);
      if (frCur && path.dirname(frCur) !== dirRel) removeImageFiles([frCur]);
    } else if (frCur) {
      frPath = ensureMoved(frCur, fridgeFileName);
    }
  }

  return { qrPath, frPath };
}

/** Đọc mã QR từ ảnh base64: dùng zxing-wasm chuẩn Electron (WASM local, RGBA 4 kênh, crop nếu cần) */
async function decodeQrFromBase64(base64) {
  const raw = String(base64 || '').replace(/^data:.*?;base64,/, '');
  const buf = Buffer.from(raw, 'base64');
  if (!buf.length) return { ok: false, message: 'Không đọc được dữ liệu ảnh.' };

  try {
    // 1. Khởi tạo zxing-wasm với file .wasm local (quan trọng cho Electron)
    let readBarcodesFromImageData;
    try {
      const zxingModule = await import('zxing-wasm/reader');
      readBarcodesFromImageData = zxingModule.readBarcodesFromImageData;
      
      const fs = require('fs');
      const path = require('path');
      const wasmPath = path.join(__dirname, '..', '..', 'node_modules', 'zxing-wasm', 'dist', 'reader', 'zxing_reader.wasm');
      if (fs.existsSync(wasmPath)) {
        const wasmBinary = fs.readFileSync(wasmPath);
        await zxingModule.prepareZXingModule({ overrides: { wasmBinary } });
        console.log('[QR] zxing-wasm initialized with local WASM:', wasmPath);
      } else {
        console.warn('[QR] WASM file not found at:', wasmPath, '- using default CDN load');
      }
    } catch (e) {
      console.error('[QR] Failed to init zxing-wasm:', e);
      return { ok: false, message: 'Lỗi khởi tạo bộ đọc QR: ' + e.message };
    }

    // 2. Thử quét toàn ảnh
    try {
      const result = await tryDecodeWithZxing(buf, readBarcodesFromImageData, 'full');
      if (result) return { ok: true, code: result };
    } catch (e) {
      console.error('[QR] decode full image failed:', e);
      return { ok: false, message: 'LOI_QR: ' + e.message };
    }

    // 3. Thử crop 50% trung tâm + resize 1000px
    try {
      const centerResult = await tryDecodeCenterRegion(buf, readBarcodesFromImageData);
      if (centerResult) return { ok: true, code: centerResult };
    } catch (e) {
      console.error('[QR] decode center region failed:', e);
      return { ok: false, message: 'LOI_QR: ' + e.message };
    }

    return { ok: true, code: null };
  } catch (e) {
    console.error('LOI_QR:', e);
    return { ok: false, message: 'Lỗi xử lý dữ liệu ảnh: ' + e.message };
  }
}

/** Quét QR từ buffer ảnh với sharp -> RGBA 4 kênh chuẩn */
async function tryDecodeWithZxing(buffer, readBarcodesFromImageData, label) {
  try {
    // sharp: rotate theo EXIF, ensureAlpha để chắc chắn 4 kênh RGBA
    const { data, info } = await sharp(buffer)
      .rotate()                    // tự xoay theo EXIF
      .ensureAlpha()               // đảm bảo 4 kênh (RGBA)
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Log kích thước & kênh màu
    console.log(`[QR:${label}] Image: ${info.width}x${info.height}, channels: ${info.channels}, bytes: ${data.length}, expected: ${info.width * info.height * 4}`);

    // Kiểm tra data.length === width * height * 4
    if (data.length !== info.width * info.height * 4) {
      console.warn(`[QR:${label}] Channel mismatch! data.length=${data.length}, expected=${info.width * info.height * 4}`);
    }

    // Truyền Uint8ClampedArray view đúng byteOffset/byteLength
    const rgba = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);

    const results = await readBarcodesFromImageData(
      { data: rgba, width: info.width, height: info.height },
      { tryHarder: true, tryRotate: true, tryInvert: true, formats: ['QRCode'] }
    );

    if (results && results.length > 0) {
      console.log(`[QR:${label}] Found:`, results[0].text);
      return results[0].text;
    }
    console.log(`[QR:${label}] No barcode found`);
    return null;
  } catch (e) {
    console.error(`[QR:${label}] Decode error:`, e);
    return null;
  }
}

/** Crop 50% vùng trung tâm, resize 1000px, quét lại */
async function tryDecodeCenterRegion(buffer, readBarcodesFromImageData) {
  try {
    // Lấy info gốc để tính crop
    const metadata = await sharp(buffer).rotate().metadata();
    const { width: w, height: h } = metadata;
    
    const cropW = Math.floor(w * 0.5);
    const cropH = Math.floor(h * 0.5);
    const left = Math.floor((w - cropW) / 2);
    const top = Math.floor((h - cropH) / 2);

    const { data, info } = await sharp(buffer)
      .rotate()
      .ensureAlpha()
      .extract({ left, top, width: cropW, height: cropH })
      .resize({ width: 1000, withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });

    console.log(`[QR:center] Cropped: ${info.width}x${info.height}, channels: ${info.channels}, bytes: ${data.length}`);

    if (data.length !== info.width * info.height * 4) {
      console.warn(`[QR:center] Channel mismatch!`);
    }

    const rgba = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);

    const results = await readBarcodesFromImageData(
      { data: rgba, width: info.width, height: info.height },
      { tryHarder: true, tryRotate: true, tryInvert: true, formats: ['QRCode'] }
    );

    if (results && results.length > 0) {
      console.log(`[QR:center] Found:`, results[0].text);
      return results[0].text;
    }
    console.log(`[QR:center] No barcode found`);
    return null;
  } catch (e) {
    console.error('[QR:center] Decode error:', e);
    return null;
  }
}

function registerIpcHandlers(db) {
  // ============ KHỎI SỰ DB ============
  ipcMain.handle('db:ping', () => 'pong');
  ipcMain.handle('db:countFridges', () => getDb().prepare('SELECT COUNT(*) c FROM fridges').get().c);

  // ============ TRƯỜNG (schools) ============
  ipcMain.handle('schools:list', (_e, filter = {}) => {
    const { search = '', typeFilter = '', countFilter = '' } = filter;
    const where = [];
    const params = [];

    if (search) {
      where.push('(s.name LIKE ? OR s.location LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    // Lọc theo số lượng tủ: 0-4 = đúng số, 5 = "5 tủ trở lên"
    if (countFilter && countFilter !== 'all') {
      const n = Number(countFilter);
      if (Number.isNaN(n)) {
        // bỏ qua giá trị không hợp lệ
      } else if (n === 0) {
        where.push('(SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) = 0');
      } else if (n >= 5) {
        where.push('(SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) >= 5');
      } else {
        where.push('(SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) = ?');
        params.push(n);
      }
    }

    // Lọc theo loại tủ: trường có ít nhất 1 tủ thuộc loại đó
    if (typeFilter && typeFilter !== 'all') {
      where.push('EXISTS (SELECT 1 FROM fridges f WHERE f.school_id = s.id AND f.fridge_type_id = ?)');
      params.push(Number(typeFilter));
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const rows = getDb()
      .prepare(
        `SELECT s.*,
           (SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) AS fridge_count
         FROM schools s
         ${whereSql}
         ORDER BY s.name COLLATE NOCASE ASC`
      )
      .all(...params);

    // Gắn thống kê loại tủ tại mỗi trường
    const typeStatMap = {};
    getDb().prepare(
      `SELECT f.school_id, t.name AS type_name, COUNT(*) AS c
       FROM fridges f
       JOIN fridge_types t ON t.id = f.fridge_type_id
       GROUP BY f.school_id, t.id`
    )
      .all()
      .forEach((r) => {
        typeStatMap[r.school_id] = typeStatMap[r.school_id] || [];
        typeStatMap[r.school_id].push({ typeName: r.type_name, count: r.c });
      });

    return rows.map((s) => ({ ...s, typeStats: typeStatMap[s.id] || [] }));
  });

  ipcMain.handle('schools:get', (_e, id) => {
    return getDb().prepare('SELECT * FROM schools WHERE id = ?').get(Number(id)) || null;
  });

  ipcMain.handle('schools:create', (_e, data = {}) => {
    if (!data.name || !String(data.name).trim()) {
      return { ok: false, message: 'Tên điểm trường không được để trống.' };
    }
    const exists = getDb()
      .prepare('SELECT id FROM schools WHERE name = ? COLLATE NOCASE')
      .get(String(data.name).trim());
    if (exists) {
      return { ok: false, message: `Đã tồn tại điểm trường "${data.name}".` };
    }
    const result = getDb()
      .prepare('INSERT INTO schools(name, location, google_maps_url) VALUES(?, ?, ?)')
      .run(String(data.name).trim(), data.location || '', data.google_maps_url || '');
    return { ok: true, id: Number(result.lastInsertRowid) };
  });

  ipcMain.handle('schools:update', (_e, id, data = {}) => {
    if (!data.name || !String(data.name).trim()) {
      return { ok: false, message: 'Tên điểm trường không được để trống.' };
    }
    const result = getDb()
      .prepare('UPDATE schools SET name = ?, location = ?, google_maps_url = ? WHERE id = ?')
      .run(String(data.name).trim(), data.location || '', data.google_maps_url || '', Number(id));
    return result.changes > 0
      ? { ok: true }
      : { ok: false, message: 'Không tìm thấy điểm trường để cập nhật.' };
  });

  ipcMain.handle('schools:delete', (_e, id) => {
    const count = getDb()
      .prepare('SELECT COUNT(*) AS c FROM fridges WHERE school_id = ?')
      .get(Number(id)).c;
    if (count > 0) {
      return {
        ok: false,
        message: `Không thể xóa: điểm trường này đang còn ${count} tủ lạnh. Hãy luân chuyển hết tủ đi trước.`,
      };
    }
    getDb().prepare('DELETE FROM schools WHERE id = ?').run(Number(id));
    return { ok: true, message: 'Đã xóa điểm trường.' };
  });

  // Xóa tất cả điểm trường không có tủ (0 tủ) - dùng để dọn dẹp
  ipcMain.handle('schools:deleteEmpty', () => {
    const schools = getDb().prepare('SELECT id FROM schools WHERE (SELECT COUNT(*) FROM fridges f WHERE f.school_id = schools.id) = 0').all();
    if (schools.length === 0) {
      return { ok: true, count: 0, message: 'Không có trường nào đang trống để xóa.' };
    }
    const ids = schools.map(s => s.id);
    const placeholders = ids.map(() => '?').join(',');
    getDb().prepare(`DELETE FROM schools WHERE id IN (${placeholders})`).run(...ids);
    return { ok: true, count: ids.length, message: `Đã xóa ${ids.length} điểm trường trống.` };
  });

  ipcMain.handle('schools:getFridges', (_e, schoolId) => {
    return getDb()
      .prepare(
        `SELECT f.id, f.qr_code, f.delivery_date, f.notes, f.qr_image_path, f.fridge_image_path,
                t.name AS type_name
         FROM fridges f
         LEFT JOIN fridge_types t ON t.id = f.fridge_type_id
         WHERE f.school_id = ?
         ORDER BY f.qr_code COLLATE NOCASE ASC`
      )
      .all(Number(schoolId));
  });

  // ============ LOẠI TỦ (fridge_types) ============
  ipcMain.handle('types:list', () => {
    const types = getDb().prepare('SELECT * FROM fridge_types ORDER BY name COLLATE NOCASE ASC').all();
    const counts = {};
    getDb().prepare('SELECT fridge_type_id, COUNT(*) AS c FROM fridges GROUP BY fridge_type_id')
      .all()
      .forEach((r) => (counts[r.fridge_type_id] = r.c));
    return types.map((t) => ({ ...t, fridgeCount: counts[t.id] || 0 }));
  });

  ipcMain.handle('types:create', (_e, name) => {
    name = String(name || '').trim();
    if (!name) return { ok: false, message: 'Tên loại tủ không được để trống.' };
    const exists = getDb().prepare('SELECT id FROM fridge_types WHERE name = ? COLLATE NOCASE').get(name);
    if (exists) return { ok: false, message: `Loại tủ "${name}" đã tồn tại.` };
    const result = getDb().prepare('INSERT INTO fridge_types(name) VALUES(?)').run(name);
    return { ok: true, id: Number(result.lastInsertRowid) };
  });

  ipcMain.handle('types:update', (_e, id, name) => {
    name = String(name || '').trim();
    if (!name) return { ok: false, message: 'Tên loại tủ không được để trống.' };
    const result = getDb().prepare('UPDATE fridge_types SET name = ? WHERE id = ?').run(name, Number(id));
    return result.changes > 0
      ? { ok: true }
      : { ok: false, message: 'Không tìm thấy loại tủ để cập nhật.' };
  });

  ipcMain.handle('types:delete', (_e, id) => {
    const count = getDb().prepare('SELECT COUNT(*) AS c FROM fridges WHERE fridge_type_id = ?').get(Number(id)).c;
    if (count > 0) {
      return { ok: false, message: `Không thể xóa: còn ${count} tủ lạnh thuộc loại này. Hãy chuyển loại tủ của các tủ đó trước.` };
    }
    getDb().prepare('DELETE FROM fridge_types WHERE id = ?').run(Number(id));
    return { ok: true, message: 'Đã xóa loại tủ.' };
  });

  // ============ CÀI ĐẶT & Khóa (settings) ============
  // Khóa đơn giản: chỉ bật/tắt, không cần mã PIN. Khi khóa bật → nút Sửa/Xóa sẽ bị vô hiệu hóa.
  ipcMain.handle('settings:getLock', () => {
    return { enabled: getSetting(db, 'lock_enabled') === '1', hasPin: false };
  });

  ipcMain.handle('settings:setLockEnabled', (_e, enabled) => {
    setSetting(db, 'lock_enabled', enabled ? '1' : '0');
    return { ok: true };
  });

  // ============ THỐNG KÊ (stats) ============
  ipcMain.handle('stats:overview', () => {
    const totals = getDb()
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM fridges) AS total_fridges,
           (SELECT COUNT(*) FROM schools) AS total_schools,
           (SELECT COUNT(*) FROM fridge_types) AS total_types`
      )
      .get();

    const fridgesByType = getDb()
      .prepare(
        `SELECT COALESCE(t.name, '(chưa phân loại)') AS type_name, COUNT(f.id) AS c
         FROM fridges f
         LEFT JOIN fridge_types t ON t.id = f.fridge_type_id
         GROUP BY COALESCE(t.id, 0)
         ORDER BY c DESC, type_name COLLATE NOCASE ASC`
      )
      .all();

    // Trường theo số tủ: 0 / 1 / 2 / 3 / 4 / 5+
    const schoolBuckets = getDb()
      .prepare(
        `SELECT CASE
                 WHEN c = 0 THEN 0
                 WHEN c = 1 THEN 1
                 WHEN c = 2 THEN 2
                 WHEN c = 3 THEN 3
                 WHEN c = 4 THEN 4
                 ELSE 5
               END AS bucket, COUNT(*) AS c
         FROM (
           SELECT s.id, (SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) AS c
           FROM schools s
         )
         GROUP BY bucket
         ORDER BY bucket ASC`
      )
      .all();
    const schoolsByCount = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    schoolBuckets.forEach((b) => (schoolsByCount[b.bucket] = b.c));

    return {
      totalFridges: totals.total_fridges,
      totalSchools: totals.total_schools,
      totalTypes: totals.total_types,
      fridgesByType,
      schoolsByCount,
    };
  });

  // ============ TỦ LẠNH (fridges) - Giai đoạn 3 ============

  // Kiểm tra trùng mã QR (cảnh báo trên giao diện)
  ipcMain.handle('fridges:checkQrDuplicate', (_e, qr, excludeId = 0) => {
    const row = getDb()
      .prepare('SELECT id FROM fridges WHERE qr_code = ? COLLATE NOCASE AND id != ?')
      .get(String(qr || '').trim(), Number(excludeId));
    return !!row;
  });

  // Danh sách tủ: tìm kiếm + lọc kết hợp + phân trang 30 tủ/trang
  ipcMain.handle('fridges:list', (_e, filter = {}) => {
    const { search = '', schoolId = '', typeId = '', rotation = 'all', page = 1, pageSize = 30 } = filter;
    const where = [];
    const params = [];

    // Tìm theo Mã QR hoặc Ghi chú
    if (search) {
      where.push('(f.qr_code LIKE ? OR f.notes LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    // Lọc theo Điểm trường
    if (schoolId && schoolId !== 'all') {
      where.push('f.school_id = ?');
      params.push(Number(schoolId));
    }
    // Lọc theo Loại tủ
    if (typeId && typeId !== 'all') {
      where.push('f.fridge_type_id = ?');
      params.push(Number(typeId));
    }
    // Lọc theo Trạng thái luân chuyển
    if (rotation === 'rotated') {
      where.push("f.last_rotation_date IS NOT NULL AND f.last_rotation_date != ''");
    } else if (rotation === 'not-rotated') {
      where.push("f.last_rotation_date IS NULL OR f.last_rotation_date = ''");
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = getDb().prepare(`SELECT COUNT(*) c FROM fridges f ${whereSql}`).get(...params).c;

    const ps = Math.max(1, Number(pageSize) || 30);
    const pg = Math.max(1, Number(page) || 1);

    const items = getDb()
      .prepare(
        `SELECT f.id, f.qr_code, f.fridge_type_id, f.school_id, f.delivery_date, f.notes, f.last_rotation_date,
                f.qr_image_path, f.fridge_image_path,
                t.name AS type_name, s.name AS school_name
         FROM fridges f
         LEFT JOIN fridge_types t ON t.id = f.fridge_type_id
         LEFT JOIN schools s ON s.id = f.school_id
         ${whereSql}
         ORDER BY f.qr_code COLLATE NOCASE ASC
         LIMIT ? OFFSET ?`
      )
      .all(...params, ps, (pg - 1) * ps);

    return { items, total, page: pg, pageSize: ps, pages: Math.max(1, Math.ceil(total / ps)) };
  });

  ipcMain.handle('fridges:get', (_e, id) => {
    return (
      getDb()
        .prepare(
          `SELECT f.*, t.name AS type_name, s.name AS school_name
           FROM fridges f
           LEFT JOIN fridge_types t ON t.id = f.fridge_type_id
           LEFT JOIN schools s ON s.id = f.school_id
           WHERE f.id = ?`
        )
        .get(Number(id)) || null
    );
  });

  // Tạo tủ: lưu thông tin + nén & lưu ảnh vào uploads/<trường>/<QR>/
  ipcMain.handle('fridges:create', async (_e, data = {}) => {
    const qr = String(data.qr_code || '').trim();
    if (!qr) return { ok: false, message: 'Mã QR không được để trống.' };

    const dup = getDb().prepare('SELECT id FROM fridges WHERE qr_code = ? COLLATE NOCASE').get(qr);
    if (dup) return { ok: false, message: `Mã QR "${qr}" đã tồn tại trong hệ thống.` };

    const schoolId = data.school_id ? Number(data.school_id) : null;
    const typeId = data.fridge_type_id ? Number(data.fridge_type_id) : null;
    if (schoolId && !getDb().prepare('SELECT id FROM schools WHERE id = ?').get(schoolId)) {
      return { ok: false, message: 'Điểm trường đã chọn không tồn tại.' };
    }
    if (typeId && !getDb().prepare('SELECT id FROM fridge_types WHERE id = ?').get(typeId)) {
      return { ok: false, message: 'Loại tủ đã chọn không tồn tại.' };
    }

    const info = getDb()
      .prepare(
        `INSERT INTO fridges (qr_code, fridge_type_id, school_id, delivery_date, notes)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(qr, typeId, schoolId, data.delivery_date || null, String(data.notes || '').trim());
    const id = Number(info.lastInsertRowid);

    try {
      const images = await handleFridgeImages(db, id, data, qr, schoolId);
      getDb().prepare('UPDATE fridges SET qr_image_path = ?, fridge_image_path = ? WHERE id = ?')
        .run(images.qrPath, images.frPath, id);
    } catch (e) {
      // Lỗi ảnh (định dạng hỏng...) → hủy cả bản ghi mới để dữ liệu sạch
      getDb().prepare('DELETE FROM fridges WHERE id = ?').run(id);
      return { ok: false, message: 'Không đọc được ảnh, vui lòng thử file khác.' };
    }

    return { ok: true, id };
  });

  // Sửa tủ: cập nhật thông tin + ảnh (di chuyển file ảnh nếu đổi trường/mã QR)
  ipcMain.handle('fridges:update', async (_e, id, data = {}) => {
    id = Number(id);
    const current = getDb().prepare('SELECT * FROM fridges WHERE id = ?').get(id);
    if (!current) return { ok: false, message: 'Không tìm thấy tủ lạnh cần cập nhật.' };

    const qr = String(data.qr_code ?? current.qr_code).trim();
    const dup = getDb().prepare('SELECT id FROM fridges WHERE qr_code = ? COLLATE NOCASE AND id != ?').get(qr, id);
    if (dup) return { ok: false, message: `Mã QR "${qr}" đã tồn tại trong hệ thống.` };

    const schoolId = data.school_id ? Number(data.school_id) : null;
    const typeId = data.fridge_type_id ? Number(data.fridge_type_id) : null;

    // Xử lý ảnh trước (nếu lỗi ảnh → không đổi dữ liệu trong DB)
    let images;
    try {
      images = await handleFridgeImages(db, id, data, qr, schoolId);
    } catch {
      return { ok: false, message: 'Không đọc được ảnh, vui lòng thử file khác.' };
    }

    getDb().prepare(
      `UPDATE fridges SET qr_code = ?, fridge_type_id = ?, school_id = ?, delivery_date = ?, notes = ?,
              qr_image_path = ?, fridge_image_path = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      qr,
      typeId,
      schoolId,
      data.delivery_date ?? current.delivery_date,
      String(data.notes ?? current.notes ?? '').trim(),
      images.qrPath,
      images.frPath,
      id
    );
    return { ok: true };
  });


  // Xóa tủ: xóa bản ghi + file ảnh + lịch sử luân chuyển (bọc trong transaction)
  ipcMain.handle('fridges:delete', (_e, id) => {
    const f = getDb().prepare('SELECT * FROM fridges WHERE id = ?').get(Number(id));
    if (!f) return { ok: false, message: 'Không tìm thấy tủ lạnh.' };

    const qrPath = f.qr_image_path;
    const frPath = f.fridge_image_path;

    // Xác định đường dẫn tuyệt đối và thư mục chứa QR/Fridge
    const qrAbsPath = qrPath ? path.join(getDataRoot(), qrPath) : null;
    const frAbsPath = frPath ? path.join(getDataRoot(), frPath) : null;

    const fridgeDir = qrAbsPath ? path.dirname(qrAbsPath) : (frAbsPath ? path.dirname(frAbsPath) : null);

    // Bắt đầu transaction bằng API của better-sqlite3
    const deleteTx = getDb().transaction(() => {
      // 1. Xóa các bản ghi lịch sử luân chuyển liên quan trước (tránh FOREIGN KEY constraint)
      getDb().prepare('DELETE FROM rotation_history WHERE fridge_id = ?').run(Number(id));

      // 2. Xóa bản ghi tủ sau khi đã xóa lịch sử
      getDb().prepare('DELETE FROM fridges WHERE id = ?').run(Number(id));

      // 3. Dọn dẹp file ảnh và thư mục
      if (fridgeDir) {
        // Xóa nguyên cả thư mục [Mã_QR] đó
        try {
          if (fs.existsSync(fridgeDir)) {
            fs.rmSync(fridgeDir, { recursive: true, force: true });
            console.log(`[CLEANUP] Đã xóa thư mục tủ: ${fridgeDir}`);
          }
        } catch (e) {
          console.error('[CLEANUP] Lỗi khi xóa thư mục tủ:', e);
        }

        // Kiểm tra thư mục của điểm trường cha
        const schoolDir = path.dirname(fridgeDir);
        try {
          if (fs.existsSync(schoolDir) && fs.readdirSync(schoolDir).length === 0) {
            fs.rmSync(schoolDir, { recursive: true, force: true });
            console.log(`[CLEANUP] Đã xóa thư mục trường rỗng: ${schoolDir}`);
          }
        } catch (e) {
          console.error('[CLEANUP] Lỗi khi xóa thư mục trường rỗng:', e);
        }
      }
    });

    try {
      deleteTx(); // Execute the transaction
      return { ok: true, message: 'Đã xóa tủ lạnh.' };
    } catch (error) {
      console.error('Lỗi xóa tủ:', error);
      return { ok: false, message: 'Lỗi khi xóa tủ: ' + (error?.message || error) };
    }
  });
  // Xóa tủ: xóa bản ghi + file ảnh + lịch sử luân chuyển (bọc trong transaction)
  ipcMain.handle('fridges:delete', (_e, id) => {
    const f = getDb().prepare('SELECT * FROM fridges WHERE id = ?').get(Number(id));
    if (!f) return { ok: false, message: 'Không tìm thấy tủ lạnh.' };

    // Bắt đầu transaction bằng API của better-sqlite3
    const deleteTx = getDb().transaction(() => {
      // 1. Xóa các bản ghi lịch sử luân chuyển liên quan trước (tránh FOREIGN KEY constraint)
      getDb().prepare('DELETE FROM rotation_history WHERE fridge_id = ?').run(Number(id));

      // 2. Xóa bản ghi tủ sau khi đã xóa lịch sử
      getDb().prepare('DELETE FROM fridges WHERE id = ?').run(Number(id));

      // 3. Dọn dẹp file ảnh và thư mục
      const qrPath = f.qr_image_path;
      const frPath = f.fridge_image_path;

      // Xác định đường dẫn tuyệt đối và thư mục chứa QR/Fridge
      const qrAbsPath = qrPath ? path.join(getDataRoot(), qrPath) : null;
      const frAbsPath = frPath ? path.join(getDataRoot(), frPath) : null;
      
      const fridgeDir = qrAbsPath ? path.dirname(qrAbsPath) : (frAbsPath ? path.dirname(frAbsPath) : null);
      const schoolId = f.school_id;

      if (fridgeDir) {
        // 2. Xóa nguyên cả thư mục [Mã_QR] đó
        try {
          if (fs.existsSync(fridgeDir)) {
            fs.rmSync(fridgeDir, { recursive: true, force: true });
            console.log(`[CLEANUP] Đã xóa thư mục tủ: ${fridgeDir}`);
          }
        } catch (e) {
          console.error('[CLEANUP] Lỗi khi xóa thư mục tủ:', e);
        }
        
        // 3. Kiểm tra thư mục của điểm trường cha
        if (schoolId) {
          const schoolName = getDb().prepare('SELECT name FROM schools WHERE id = ?').get(schoolId)?.name;
          const schoolSlug = slugify(schoolName);
          const schoolDir = path.join(getUploadsDir(), schoolSlug);

          try {
            if (fs.existsSync(schoolDir) && fs.readdirSync(schoolDir).length === 0) {
              fs.rmSync(schoolDir, { recursive: true, force: true });
              console.log(`[CLEANUP] Đã xóa thư mục trường rỗng: ${schoolDir}`);
            }
          } catch (e) {
            console.error('[CLEANUP] Lỗi khi xóa thư mục trường rỗng:', e);
          }
        }
      }
    });

    try {
      deleteTx(); // Execute the transaction
      return { ok: true, message: 'Đã xóa tủ lạnh.' };
    } catch (error) {
      console.error('Lỗi xóa tủ:', error);
      return { ok: false, message: 'Lỗi khi xóa tủ: ' + (error?.message || error) };
    }
  });

  // Lịch sử luân chuyển của một tủ (sắp xếp mới → cũ)
  ipcMain.handle('fridges:history', (_e, fridgeId) => {
    return getDb()
      .prepare(
        `SELECT h.id, h.rotation_date, h.reason,
                sf.name AS from_school_name, st.name AS to_school_name
         FROM rotation_history h
         LEFT JOIN schools sf ON sf.id = h.from_school_id
         LEFT JOIN schools st ON st.id = h.to_school_id
         WHERE h.fridge_id = ?
         ORDER BY h.rotation_date DESC, h.id DESC`
      )
      .all(Number(fridgeId));
  });

  // Luân chuyển tủ (Giai đoạn 4)
  ipcMain.handle('fridges:rotate', async (_e, payload) => {
    console.log('ROTATE_PAYLOAD:', payload);
    const { fridgeId, targetSchoolId, rotationDate, reason } = payload || {};

    if (!fridgeId || !targetSchoolId || !rotationDate) {
      return { ok: false, message: 'Thiếu thông tin: fridgeId, targetSchoolId, rotationDate' };
    }

    try {
      // 1. Kiem tra tu ton tai
      const fridge = getDb().prepare('SELECT * FROM fridges WHERE id = ?').get(fridgeId);
      if (!fridge) return { ok: false, message: 'Tu lanh khong ton tai.' };

      // 2. Kiem tra truong dich ton tai
      const school = getDb().prepare('SELECT * FROM schools WHERE id = ?').get(targetSchoolId);
      if (!school) return { ok: false, message: 'Truong dich khong ton tai.' };

      // 3. Cap nhat school_id tu
      const oldSchoolId = fridge.school_id;
      getDb().prepare("UPDATE fridges SET school_id = ?, last_rotation_date = ?, updated_at = datetime('now') WHERE id = ?")
        .run(targetSchoolId, rotationDate, fridgeId);

      // 4. Luu lich su luan chuyen
      getDb().prepare('INSERT INTO rotation_history (fridge_id, from_school_id, to_school_id, rotation_date, reason) VALUES (?, ?, ?, ?, ?)')
        .run(fridgeId, oldSchoolId, targetSchoolId, rotationDate, reason);

      // 5. Di chuyển nguyên thư mục tủ sang trường mới
      if (fridge.fridge_image_path || fridge.qr_image_path) {
        // Lấy tên trường cũ và mới
        const oldSchool = getDb().prepare('SELECT name FROM schools WHERE id = ?').get(oldSchoolId);
        const newSchool = getDb().prepare('SELECT name FROM schools WHERE id = ?').get(targetSchoolId);

        if (oldSchool && newSchool) {
          const oldSchoolName = oldSchool.name;
          const newSchoolName = newSchool.name;
          const oldSchoolSeg = slugify(oldSchoolName);
          const newSchoolSeg = slugify(newSchoolName);
          const qrCode = fridge.qr_code || '';
          const qrSeg = slugify(qrCode);

          // Xác định thư mục hiện tại của tủ (từ ảnh nào có)
          const oldFridgeImageAbsPath = fridge.fridge_image_path ? path.join(getDataRoot(), fridge.fridge_image_path) : null;
          const oldQrImageAbsPath = fridge.qr_image_path ? path.join(getDataRoot(), fridge.qr_image_path) : null;

          // Thư mục folder hiện tại: uploads/<oldSchoolFolder>/<qrFolder>
          let oldFridgeDir = null;
          if (oldFridgeImageAbsPath) {
            oldFridgeDir = path.dirname(oldFridgeImageAbsPath);
          } else if (oldQrImageAbsPath) {
            oldFridgeDir = path.dirname(oldQrImageAbsPath);
          }

          // Nếu không có ảnh, tìm theo đường dẫn mẫu
          if (!oldFridgeDir) {
            const potentialDir = path.join(getUploadsDir(), oldSchoolSeg, qrSeg);
            if (fs.existsSync(potentialDir)) {
              oldFridgeDir = path.join(getDataRoot(), potentialDir);
            }
          }

          // Thư mục đích mới
          const newFridgeDir = path.join(getUploadsDir(), newSchoolSeg, qrSeg);

          // Di chuyển nguyên thư mục tủ
          if (oldFridgeDir && oldFridgeDir !== newFridgeDir) {
            // Xóa thư mục đích nếu tồn tại và rỗng
            if (fs.existsSync(newFridgeDir) && fs.readdirSync(newFridgeDir).length === 0) {
              fs.rmSync(newFridgeDir, { recursive: true, force: true });
            }

            // Tạo thư mục cha trường mới
            const newSchoolDir = path.join(getUploadsDir(), newSchoolSeg);
            if (!fs.existsSync(newSchoolDir)) {
              fs.mkdirSync(newSchoolDir, { recursive: true });
            }

            console.log(`[MOVE_IMG] Di chuyển thư mục tủ: ${oldFridgeDir} -> ${newFridgeDir}`);

            try {
              // Rename chuyển toàn bộ folder
              fs.renameSync(oldFridgeDir, newFridgeDir);

              // Cập nhật đường dẫn mới trong DB
              const newFridgeRelPath = path.relative(getDataRoot(), path.join(newFridgeDir, path.basename(fridge.fridge_image_path || ''))).split(path.sep).join('/');
              const newQrRelPath = path.relative(getDataRoot(), path.join(newFridgeDir, path.basename(fridge.qr_image_path || ''))).split(path.sep).join('/');

              getDb().prepare("UPDATE fridges SET fridge_image_path = ?, qr_image_path = ? WHERE id = ?").run(newFridgeRelPath, newQrRelPath, fridgeId);
            } catch (e) {
              // Fallback cho lỗi rename (ví dụ: khác ổ đĩa trên Windows)
              console.warn(`[MOVE_IMG] Lỗi rename, thử copy/rm: ${e.message}`);
              try {
                fs.cpSync(oldFridgeDir, newFridgeDir, { recursive: true });
                fs.rmSync(oldFridgeDir, { recursive: true, force: true });

                // Cập nhật đường dẫn mới trong DB
                const newFridgeRelPath = path.relative(getDataRoot(), path.join(newFridgeDir, path.basename(fridge.fridge_image_path || ''))).split(path.sep).join('/');
                const newQrRelPath = path.relative(getDataRoot(), path.join(newFridgeDir, path.basename(fridge.qr_image_path || ''))).split(path.sep).join('/');

                getDb().prepare("UPDATE fridges SET fridge_image_path = ?, qr_image_path = ? WHERE id = ?").run(newFridgeRelPath, newQrRelPath, fridgeId);
              } catch (e2) {
                console.error(`[MOVE_IMG] Lỗi copy folder: ${e2.message}`);
              }
            }
          }

          // Xóa thư mục trường cũ nếu rỗng
          const oldSchoolFolderPath = path.join(getUploadsDir(), oldSchoolSeg);
          if (fs.existsSync(oldSchoolFolderPath) && fs.readdirSync(oldSchoolFolderPath).length === 0) {
            fs.rmSync(oldSchoolFolderPath, { recursive: true, force: true });
            console.log(`[MOVE_IMG] Đã xóa thư mục trường cũ rỗng: ${oldSchoolFolderPath}`);
          }
        }
      }

      return { ok: true, message: 'Luuan chuyen thanh cong.' };
    } catch (error) {
      console.error('Transfer error:', error);
      return { ok: false, message: 'Loi he thong: ' + (error?.message || error) };
    }
  });

  // Đọc mã QR từ ảnh (base64): dùng zxing-wasm (tryHarder, tryRotate, tryInvert) + sharp RGBA
  ipcMain.handle('fridges:readQrFromImage', async (_e, base64) => {
    console.log('[MAIN] fridges:readQrFromImage called, base64 length:', base64?.length || 0);
    try {
      const r = await decodeQrFromBase64(base64);
      if (!r.ok) {
        console.error('LOI_DOC_QR: main handler error:', r.message);
        return r;
      }
      if (r.code) {
        const dup = getDb().prepare('SELECT COUNT(*) c FROM fridges WHERE qr_code = ? COLLATE NOCASE').get(r.code);
        return { ok: true, code: r.code, isDuplicate: dup.c > 0 };
      }
      return { ok: true, code: null };
    } catch (e) {
      console.error('LOI_DOC_QR:', e);
      return { ok: false, message: 'Không đọc được ảnh, vui lòng thử file khác.' };
    }
  });


  // ============ BACKUP / EXCEL - Giai đoạn 5 ============
  
  // Tạo file backup .zip chứa data.db + uploads/
  ipcMain.handle('backup:create', async () => {
    try {
      const AdmZip = require('adm-zip');
      const zip = new AdmZip();
      
      // 1. Checkpoint WAL để đảm bảo dữ liệu mới nhất ghi vào data.db
      getDb().pragma('wal_checkpoint(TRUNCATE)');
      
      // 2. Tạo bản sao an toàn của database đang chạy bằng hàm backup() của better-sqlite3
      const tempDbPath = path.join(os.tmpdir(), 'backup_data_' + Date.now() + '.db');
      await getDb().backup(tempDbPath);
      
      // 3. Thêm bản sao data.db vào zip gốc (đặt thẳng tên file data.db ở thư mục gốc)
      if (fs.existsSync(tempDbPath)) {
        zip.addLocalFile(tempDbPath, '', 'data.db');
      }
      
      // 4. Thêm toàn bộ uploads/
      const uploadsPath = getUploadsDir();
      if (fs.existsSync(uploadsPath)) {
        zip.addLocalFolder(uploadsPath, 'uploads');
      }
      
      // 5. Dọn file tạm
      if (fs.existsSync(tempDbPath)) {
        fs.unlinkSync(tempDbPath);
      }
      
      const zipBuffer = zip.toBuffer();
      return { ok: true, data: zipBuffer.toString('base64') };
    } catch (e) {
      console.error('Backup error:', e);
      return { ok: false, message: 'Lỗi tạo backup: ' + e.message };
    }
  });
  
  // Khôi phục từ file .zip
  ipcMain.handle('backup:restore', async (_e, zipData) => {
    try {
      // Nhận base64 hoặc ArrayBuffer từ renderer
      let buffer;
      if (Buffer.isBuffer(zipData)) {
        buffer = zipData;
      } else if (typeof zipData === 'string') {
        buffer = Buffer.from(zipData, 'base64');
      } else if (zipData instanceof ArrayBuffer) {
        buffer = Buffer.from(zipData);
      } else {
        return { ok: false, message: 'File backup không hợp lệ.' };
      }
      
      const AdmZip = require('adm-zip');
      const zip = new AdmZip(buffer);
      
      // Kiểm tra có entry data.db không
      const entries = zip.getEntries();
      const hasDb = entries.some(e => e.entryName === 'data.db' || e.entryName === './data.db');
      if (!hasDb) {
        return { ok: false, message: 'File sao lưu không hợp lệ, thiếu dữ liệu data.db' };
      }
      
      // Xóa thư mục uploads hiện tại trước
      const uploadsPath = getUploadsDir();
      if (fs.existsSync(uploadsPath)) {
        fs.rmSync(uploadsPath, { recursive: true, force: true });
      }
      
      // Đóng kết nối database hiện tại và xóa cũ data.db + WAL/SHM
      if (global.sqliteDb) {
        global.sqliteDb.close();
      }
      
      const dbPath = path.join(getDataRoot(), 'data.db');
      ['data.db', 'data.db-wal', 'data.db-shm'].forEach(f => {
        const fp = path.join(dbPath, f);
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      });
      
      // Giải nén file
      zip.extractAllTo('/tmp/restore_temp', true);
      
      // Di chuyển data.db
      const tempDb = '/tmp/restore_temp/data.db';
      if (fs.existsSync(tempDb)) {
        fs.copyFileSync(tempDb, dbPath);
      }
      
      // Di chuyển uploads
      const tempUploads = '/tmp/restore_temp/uploads';
      if (fs.existsSync(tempUploads)) {
        fs.cpSync(tempUploads, uploadsPath, { recursive: true });
      }
      
      // Dọn thư mục tạm
      fs.rmSync('/tmp/restore_temp', { recursive: true, force: true });
      
      // Khởi động lại Database tại chỗ
      reinitDb();
      
      return { ok: true, message: 'Khôi phục thành công!' };
    } catch (e) {
      console.error('Restore error:', e);
      return { ok: false, message: 'Lỗi khôi phục: ' + e.message };
    }
  });
  
  // Xuất danh sách tủ ra Excel
  ipcMain.handle('excel:exportFridges', async () => {
    try {
      const XLSX = require('xlsx');
      
      // Lấy danh sách tủ
      const fridges = getDb().prepare('SELECT * FROM fridges ORDER BY qr_code').all();
      const schools = getDb().prepare('SELECT id, name FROM schools').all();
      const types = getDb().prepare('SELECT id, name FROM fridge_types').all();
        
      // Tạo bảng dữ liệu với tên trường, loại tủ
      const wsData = fridges.map(f => {
        const school = schools.find(s => s.id === f.school_id);
        const type = types.find(t => t.id === f.fridge_type_id);
        return [
          f.qr_code || '',
          type?.name || '(chưa phân loại)',
          school?.name || '-',
          f.delivery_date || '',
          f.last_rotation_date || '',
          f.notes || '',
          f.qr_image_path ? 'Có' : '',
          f.fridge_image_path ? 'Có' : '',
        ];
      });
        
      const ws = XLSX.utils.aoa_to_sheet(
        [['Mã QR', 'Loại tủ', 'Điểm trường', 'Ngày cấp', 'Ngày luân chuyển gần nhất', 'Ghi chú', 'Có ảnh QR', 'Có ảnh tủ'],
         ...wsData]
      );
      
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Danh sách tủ');
      
      const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
      return { ok: true, data: Buffer.from(excelBuffer).toString('base64') };
    } catch (e) {
      console.error('Excel export error:', e);
      return { ok: false, message: 'Lỗi xuất Excel: ' + e.message };
    }
  });
  
  // Xuất lịch sử luân chuyển ra Excel
  ipcMain.handle('excel:exportHistory', async () => {
    try {
      const XLSX = require('xlsx');
      
      const history = getDb().prepare(`
        SELECT h.id, h.rotation_date, h.reason,
               sf.name AS from_school_name, st.name AS to_school_name
        FROM rotation_history h
        LEFT JOIN schools sf ON sf.id = h.from_school_id
        LEFT JOIN schools st ON st.id = h.to_school_id
        ORDER BY h.rotation_date DESC
      `).all();
        
      const wsData = history.map(h => [
        h.rotation_date || '',
        h.from_school_name || '-',
        h.to_school_name || '-',
        h.reason || '',
      ]);
        
      const ws = XLSX.utils.aoa_to_sheet(
        [['Ngày luân chuyển', 'Từ trường', 'Đến trường', 'Lý do'],
         ...wsData]
      );
        
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Lịch sử luân chuyển');
      
      const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
      return { ok: true, data: Buffer.from(excelBuffer).toString('base64') };
    } catch (e) {
      console.error('Excel export history error:', e);
      return { ok: false, message: 'Lỗi xuất Excel: ' + e.message };
    }
  });
  
  // Nhập danh sách trường từ Excel (dòng: Tên trường, Vị trí, Link Google Maps)
  ipcMain.handle('excel:importSchools', async (_e, base64Data) => {
    try {
      const XLSX = require('xlsx');
      // Giải mã base64 thành Buffer UTF-8 chuẩn
      const buf = Buffer.from(base64Data, 'base64');
      // Đọc với codepage 65001 (UTF-8) để hỗ trợ tiếng Việt
      const workbook = XLSX.read(buf, { type: 'buffer', codepage: 65001 });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
      if (!data || data.length < 2) {
        return { ok: false, message: 'File Excel không có dữ liệu.' };
      }
      
      // Bỏ hàng tiêu đề, giả định cột 1=Tên, 2=Vị trí, 3=Link
      const schools = data.slice(1).map(row => ({
        name: String(row[0] || '').trim(),
        location: String(row[1] || '').trim(),
        google_maps_url: String(row[2] || '').trim(),
      })).filter(s => s.name);
      
      let count = 0;
      for (const s of schools) {
        getDb().prepare('INSERT OR IGNORE INTO schools(name, location, google_maps_url) VALUES(?, ?, ?)').run(s.name, s.location, s.google_maps_url);
        count++;
      }
      
      return { ok: true, count };
    } catch (e) {
      console.error('Excel import schools error:', e);
      return { ok: false, message: 'Lỗi nhập Excel: ' + e.message };
    }
  });
  
  // Nhập danh sách tủ từ Excel (dòng: Mã QR, Loại tủ, Trường, Ngày cấp, Ghi chú)
  ipcMain.handle('excel:importFridges', async (_e, base64Data) => {
    try {
      const XLSX = require('xlsx');
      // Giải mã base64 thành Buffer UTF-8 chuẩn
      const buf = Buffer.from(base64Data, 'base64');
      // Đọc với codepage 65001 (UTF-8) để hỗ trợ tiếng Việt
      const workbook = XLSX.read(buf, { type: 'buffer', codepage: 65001 });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
      if (!data || data.length < 2) {
        return { ok: false, message: 'File Excel không có dữ liệu.' };
      }
      
      const schools = getDb().prepare('SELECT id, name FROM schools').all();
      const types = getDb().prepare('SELECT id, name FROM fridge_types').all();
      let count = 0;
      
      for (const row of data.slice(1)) {
        if (!row[0]) continue;
        
        const qrCode = String(row[0] || '').trim();
        const typeName = row[1] ? String(row[1]).trim() : null;
        const schoolName = row[2] ? String(row[2]).trim() : null;
        const deliveryDate = row[3] ? String(row[3]).trim() : null;
        const notes = row[4] ? String(row[4]).trim() : null;
        
        // Tìm hoặc tạo loại tủ
        let typeId = null;
        if (typeName) {
          let type = types.find(t => t.name === typeName);
          if (!type) {
            type = getDb().prepare('INSERT INTO fridge_types(name) VALUES(?)').run(typeName);
            const lastId = getDb().prepare('SELECT last_insert_rowid() as id').get();
            typeId = lastId.id;
          } else {
            typeId = type.id;
          }
        }
        
        // Tìm hoặc tạo trường
        let schoolId = null;
        if (schoolName) {
          let school = schools.find(s => s.name === schoolName);
          if (!school) {
            school = getDb().prepare('INSERT INTO schools(name) VALUES(?)').run(schoolName);
          }
          schoolId = school.id;
        }
        
        // Thêm tủ
        getDb().prepare('INSERT INTO fridges(qr_code, fridge_type_id, school_id, delivery_date, notes) VALUES(?, ?, ?, ?, ?)').run(
          qrCode, typeId, schoolId, deliveryDate, notes || null
        );
        count++;
      }
      
      return { ok: true, count };
    } catch (e) {
      console.error('Excel import fridges error:', e);
      return { ok: false, message: 'Lỗi nhập Excel: ' + e.message };
    }
  });

  // Xuất danh sách trường ra Excel
  ipcMain.handle('excel:exportSchools', async () => {
    try {
      const XLSX = require('xlsx');
      
      const schools = getDb().prepare('SELECT id, name, location, google_maps_url FROM schools ORDER BY name COLLATE NOCASE ASC').all();
        
      const wsData = schools.map(s => [
        s.name,
        s.location || '-',
        s.google_maps_url || '-'
      ]);
        
      const ws = XLSX.utils.aoa_to_sheet(
        [['Tên trường', 'Vị trí', 'Link Google Maps'],
         ...wsData]
      );
        
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Danh sách trường');
      
      const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
      return { ok: true, data: Buffer.from(excelBuffer).toString('base64') };
    } catch (e) {
      console.error('Excel export schools error:', e);
      return { ok: false, message: 'Lỗi xuất Excel: ' + e.message };
    }
  });
  
  // Link ngoài (Google Maps) - mở bằng trình duyệt mặc định
  ipcMain.handle('shell:openExternal', (_e, url) => {
    const { shell } = require('electron');
    if (url && /^https?:\/\//.test(url)) shell.openExternal(url);
    return { ok: true };
  });
}
module.exports = { registerIpcHandlers };
