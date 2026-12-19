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
const { initDatabase, reinitDb, getDb } = require('./db');
const { getDataRoot, getUploadsDir } = require('./paths');

function hashPin(pin) {
  return crypto.createHash('sha256').update(String(pin)).digest('hex');
}

function getSetting(key) {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setSetting(key, value) {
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
function fridgeImageDir(schoolId, qrCode) {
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
    .rotate()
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
  for (const dir of Array.from(dirs).sort((a, b) => b.length - a.length)) {
    try {
      if (!dir.startsWith(getUploadsDir())) continue;
      if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    } catch { /* bỏ qua */ }
  }
}

/** Xử lý ảnh của tủ sau khi tạo/cập nhật */
async function handleFridgeImages(id, data, newQr, newSchoolId) {
  const current = getDb().prepare('SELECT * FROM fridges WHERE id = ?').get(id);
  const oldQr = current?.qr_code || '';
  const dir = fridgeImageDir(newSchoolId, newQr);
  const dirRel = path.relative(getDataRoot(), dir).split(path.sep).join('/');
  const qrCur = current?.qr_image_path || '';
  const frCur = current?.fridge_image_path || '';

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
    if (fs.existsSync(newAbs)) { try { fs.unlinkSync(newAbs); } catch { } }
    fs.renameSync(oldAbs, newAbs);
    const oldDir = path.dirname(oldAbs);
    try {
      if (oldDir.startsWith(getUploadsDir()) && fs.existsSync(oldDir) && fs.readdirSync(oldDir).length === 0) {
        fs.rmdirSync(oldDir);
        const parent = path.dirname(oldDir);
        if (fs.existsSync(parent) && parent.startsWith(getUploadsDir()) && fs.readdirSync(parent).length === 0) fs.rmdirSync(parent);
      }
    } catch { }
    return newRel;
  };

  if (oldQr && oldQr !== newQr && (qrCur || frCur)) {
    if (data.qr_image_base64) {
      qrPath = await saveCompressedImage(dir, data.qr_image_base64, qrFileName);
      if (qrCur && path.dirname(qrCur) !== dirRel) removeImageFiles([qrCur]);
    } else if (qrCur) qrPath = ensureMoved(qrCur, qrFileName);

    if (data.fridge_image_base64) {
      frPath = await saveCompressedImage(dir, data.fridge_image_base64, fridgeFileName);
      if (frCur && path.dirname(frCur) !== dirRel) removeImageFiles([frCur]);
    } else if (frCur) frPath = ensureMoved(frCur, fridgeFileName);
  } else {
    if (data.qr_image_base64) {
      qrPath = await saveCompressedImage(dir, data.qr_image_base64, qrFileName);
      if (qrCur && path.dirname(qrCur) !== dirRel) removeImageFiles([qrCur]);
    } else if (qrCur) qrPath = ensureMoved(qrCur, qrFileName);

    if (data.fridge_image_base64) {
      frPath = await saveCompressedImage(dir, data.fridge_image_base64, fridgeFileName);
      if (frCur && path.dirname(frCur) !== dirRel) removeImageFiles([frCur]);
    } else if (frCur) frPath = ensureMoved(frCur, fridgeFileName);
  }
  return { qrPath, frPath };
}

/** Đọc mã QR từ ảnh base64: dùng zxing-wasm */
async function decodeQrFromBase64(base64) {
  const raw = String(base64 || '').replace(/^data:.*?;base64,/, '');
  const buf = Buffer.from(raw, 'base64');
  if (!buf.length) return { ok: false, message: 'Không đọc được dữ liệu ảnh.' };

  try {
    let readBarcodesFromImageData;
    try {
      const zxingModule = await import('zxing-wasm/reader');
      readBarcodesFromImageData = zxingModule.readBarcodesFromImageData;
      const fs2 = require('fs');
      const wasmPath = path.join(__dirname, '..', '..', 'node_modules', 'zxing-wasm', 'dist', 'reader', 'zxing_reader.wasm');
      if (fs2.existsSync(wasmPath)) {
        const wasmBinary = fs2.readFileSync(wasmPath);
        await zxingModule.prepareZXingModule({ overrides: { wasmBinary } });
        console.log('[QR] zxing-wasm initialized with local WASM:', wasmPath);
      } else {
        console.warn('[QR] WASM file not found at:', wasmPath, '- using default CDN load');
      }
    } catch (e) {
      console.error('[QR] Failed to init zxing-wasm:', e);
      return { ok: false, message: 'Lỗi khởi tạo bộ đọc QR: ' + e.message };
    }

    try {
      const result = await tryDecodeWithZxing(buf, readBarcodesFromImageData, 'full');
      if (result) return { ok: true, code: result };
    } catch (e) {
      console.error('[QR] decode full image failed:', e);
    }

    try {
      const centerResult = await tryDecodeCenterRegion(buf, readBarcodesFromImageData);
      if (centerResult) return { ok: true, code: centerResult };
    } catch (e) {
      console.error('[QR] decode center region failed:', e);
    }
    // Cả hai bước đều lỗi -> trả về {ok: false}
    return { ok: false, message: 'Không đọc được mã QR từ ảnh.' };
  } catch (e) {
    console.error('LOI_QR:', e);
    return { ok: false, message: 'Lỗi xử lý dữ liệu ảnh: ' + e.message };
  }
}

async function tryDecodeWithZxing(buffer, readBarcodesFromImageData, label) {
  try {
    const { data, info } = await sharp(buffer).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    console.log(`[QR:${label}] Image: ${info.width}x${info.height}, channels: ${info.channels}, bytes: ${data.length}`);
    if (data.length !== info.width * info.height * 4) console.warn(`[QR:${label}] Channel mismatch!`);
    const rgba = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
    const results = await readBarcodesFromImageData(
      { data: rgba, width: info.width, height: info.height },
      { tryHarder: true, tryRotate: true, tryInvert: true, formats: ['QRCode'] }
    );
    if (results && results.length > 0) { console.log(`[QR:${label}] Found:`, results[0].text); return results[0].text; }
    console.log(`[QR:${label}] No barcode found`); return null;
  } catch (e) { console.error(`[QR:${label}] Decode error:`, e); return null; }
}

async function tryDecodeCenterRegion(buffer, readBarcodesFromImageData) {
  try {
    const metadata = await sharp(buffer).rotate().metadata();
    const { width: w, height: h } = metadata;
    const cropW = Math.floor(w * 0.5);
    const cropH = Math.floor(h * 0.5);
    const left = Math.floor((w - cropW) / 2);
    const top = Math.floor((h - cropH) / 2);
    const { data, info } = await sharp(buffer).rotate().ensureAlpha().extract({ left, top, width: cropW, height: cropH }).resize({ width: 1000, withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
    console.log(`[QR:center] Cropped: ${info.width}x${info.height}, channels: ${info.channels}, bytes: ${data.length}`);
    if (data.length !== info.width * info.height * 4) console.warn(`[QR:center] Channel mismatch!`);
    const rgba = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
    const results = await readBarcodesFromImageData(
      { data: rgba, width: info.width, height: info.height },
      { tryHarder: true, tryRotate: true, tryInvert: true, formats: ['QRCode'] }
    );
    if (results && results.length > 0) { console.log(`[QR:center] Found:`, results[0].text); return results[0].text; }
    console.log(`[QR:center] No barcode found`); return null;
  } catch (e) { console.error('[QR:center] Decode error:', e); return null; }
}

function registerIpcHandlers(db) {
  // Helper: xóa handler cũ nếu tồn tại trước khi đăng ký mới
  const removeHandler = (name) => { try { ipcMain.removeHandler(name); } catch { } };

  // ============ KHỎI SỰ DB ============
  removeHandler('db:ping'); ipcMain.handle('db:ping', () => 'pong');
  removeHandler('db:countFridges'); ipcMain.handle('db:countFridges', () => getDb().prepare('SELECT COUNT(*) c FROM fridges').get().c);

  // ============ TRƯỜNG (schools) ============
  removeHandler('schools:list'); ipcMain.handle('schools:list', (_e, filter = {}) => {
    const { search = '', typeFilter = '', countFilter = '' } = filter;
    const where = []; const params = [];

    if (search) { where.push('(s.name LIKE ? OR s.location LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }

    if (countFilter && countFilter !== 'all') {
      const n = Number(countFilter);
      if (!Number.isNaN(n)) {
        if (n === 0) where.push('(SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) = 0');
        else if (n >= 5) where.push('(SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) >= 5');
        else { where.push('(SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) = ?'); params.push(n); }
      }
    }

    if (typeFilter && typeFilter !== 'all') { where.push('EXISTS (SELECT 1 FROM fridges f WHERE f.school_id = s.id AND f.fridge_type_id = ?)'); params.push(Number(typeFilter)); }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = getDb().prepare(`SELECT s.*, (SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) AS fridge_count FROM schools s ${whereSql} ORDER BY s.name COLLATE NOCASE ASC`).all(...params);
    const typeStatMap = {};
    getDb().prepare(`SELECT f.school_id, t.name AS type_name, COUNT(*) AS c FROM fridges f JOIN fridge_types t ON t.id = f.fridge_type_id GROUP BY f.school_id, t.id`).all().forEach(r => {
      typeStatMap[r.school_id] = typeStatMap[r.school_id] || [];
      typeStatMap[r.school_id].push({ typeName: r.type_name, count: r.c });
    });
    return rows.map(s => ({ ...s, typeStats: typeStatMap[s.id] || [] }));
  });

  removeHandler('schools:get'); ipcMain.handle('schools:get', (_e, id) => getDb().prepare('SELECT * FROM schools WHERE id = ?').get(Number(id)) || null);

  removeHandler('schools:create'); ipcMain.handle('schools:create', (_e, data = {}) => {
    if (!data.name || !String(data.name).trim()) return { ok: false, message: 'Tên điểm trường không được để trống.' };
    const exists = getDb().prepare('SELECT id FROM schools WHERE name = ? COLLATE NOCASE').get(String(data.name).trim());
    if (exists) return { ok: false, message: `Đã tồn tại điểm trường "${data.name}".` };
    const result = getDb().prepare('INSERT INTO schools(name, location, google_maps_url) VALUES(?, ?, ?)').run(String(data.name).trim(), data.location || '', data.google_maps_url || '');
    return { ok: true, id: Number(result.lastInsertRowid) };
  });

  removeHandler('schools:update'); ipcMain.handle('schools:update', (_e, id, data = {}) => {
    if (!data.name || !String(data.name).trim()) return { ok: false, message: 'Tên điểm trường không được để trống.' };
    
    const schoolId = Number(id);
    const currentRow = getDb().prepare('SELECT name FROM schools WHERE id = ?').get(schoolId);
    if (!currentRow) return { ok: false, message: 'Không tìm thấy điểm trường để cập nhật.' };
    
    const oldName = currentRow.name;
    const oldSlug = slugify(oldName);
    const newName = String(data.name).trim();
    const newSlug = slugify(newName);
    const nameChanged = oldSlug !== newSlug;
    
    getDb().prepare('UPDATE schools SET name = ?, location = ?, google_maps_url = ? WHERE id = ?').run(newName, data.location || '', data.google_maps_url || '', schoolId);
    
    // Nếu tên trường đổi, cập nhật thư mục ảnh và đường dẫn trong tủ
    if (nameChanged) {
      const oldUploadsDir = path.join(getUploadsDir(), oldSlug);
      const newUploadsDir = path.join(getUploadsDir(), newSlug);
      
      // Đổi tên thư mục nếu tồn tại
      if (fs.existsSync(oldUploadsDir) && !fs.existsSync(newUploadsDir)) {
        fs.renameSync(oldUploadsDir, newUploadsDir);
      } else if (fs.existsSync(oldUploadsDir) && fs.existsSync(newUploadsDir)) {
        // Nếu cả hai tồn tại, dịch chuyển nội dung
        const files = fs.readdirSync(oldUploadsDir, { withFileTypes: true, recursive: true });
        for (const file of files) {
          const src = path.join(file.parentPath || oldUploadsDir, file.name);
          const dest = path.join(newUploadsDir, file.name);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(src, dest);
        }
        fs.rmSync(oldUploadsDir, { recursive: true, force: true });
      }
      
      // Cập nhật đường dẫn ảnh cho các tủ thuộc trường
      const fridges = getDb().prepare('SELECT id, qr_image_path, fridge_image_path FROM fridges WHERE school_id = ?').all(schoolId);
      for (const f of fridges) {
        const qrPath = f.qr_image_path;
        const frPath = f.fridge_image_path;
        let newQrPath = '';
        let newFrPath = '';
        if (qrPath.startsWith(oldSlug + '/')) {
          newQrPath = qrPath.replace(oldSlug + '/', newSlug + '/');
        }
        if (frPath.startsWith(oldSlug + '/')) {
          newFrPath = frPath.replace(oldSlug + '/', newSlug + '/');
        }
        if (newQrPath || newFrPath) {
          getDb().prepare('UPDATE fridges SET qr_image_path = ?, fridge_image_path = ?, updated_at = datetime(\'now\') WHERE id = ?').run(newQrPath, newFrPath, f.id);
        }
      }
    }
    
    return { ok: true };
  });

  removeHandler('schools:delete'); ipcMain.handle('schools:delete', (_e, id) => {
    const count = getDb().prepare('SELECT COUNT(*) AS c FROM fridges WHERE school_id = ?').get(Number(id)).c;
    if (count > 0) return { ok: false, message: `Không thể xóa: điểm trường này đang còn ${count} tủ lạnh. Hãy luân chuyển hết tủ đi trước.` };
    getDb().prepare('DELETE FROM schools WHERE id = ?').run(Number(id));
    return { ok: true, message: 'Đã xóa điểm trường.' };
  });

  removeHandler('schools:deleteEmpty'); ipcMain.handle('schools:deleteEmpty', () => {
    const schools = getDb().prepare('SELECT id FROM schools WHERE (SELECT COUNT(*) FROM fridges f WHERE f.school_id = schools.id) = 0').all();
    if (schools.length === 0) return { ok: true, count: 0, message: 'Không có trường nào đang trống để xóa.' };
    const ids = schools.map(s => s.id);
    getDb().prepare(`DELETE FROM schools WHERE id IN (${ids.map(() => '?').join(',')})`).run(...ids);
    return { ok: true, count: ids.length, message: `Đã xóa ${ids.length} điểm trường trống.` };
  });

  removeHandler('schools:getFridges'); ipcMain.handle('schools:getFridges', (_e, schoolId) => getDb().prepare(`SELECT f.id, f.qr_code, f.delivery_date, f.notes, f.qr_image_path, f.fridge_image_path, t.name AS type_name FROM fridges f LEFT JOIN fridge_types t ON t.id = f.fridge_type_id WHERE f.school_id = ? ORDER BY f.qr_code COLLATE NOCASE ASC`).all(Number(schoolId)));

  // ============ LOẠI TỦ (fridge_types) ============
  removeHandler('types:list'); ipcMain.handle('types:list', () => {
    const types = getDb().prepare('SELECT * FROM fridge_types ORDER BY name COLLATE NOCASE ASC').all();
    const counts = {}; getDb().prepare('SELECT fridge_type_id, COUNT(*) AS c FROM fridges GROUP BY fridge_type_id').all().forEach(r => counts[r.fridge_type_id] = r.c);
    return types.map(t => ({ ...t, fridgeCount: counts[t.id] || 0 }));
  });

  removeHandler('types:create'); ipcMain.handle('types:create', (_e, name) => {
    name = String(name || '').trim();
    if (!name) return { ok: false, message: 'Tên loại tủ không được để trống.' };
    const exists = getDb().prepare('SELECT id FROM fridge_types WHERE name = ? COLLATE NOCASE').get(name);
    if (exists) return { ok: false, message: `Loại tủ "${name}" đã tồn tại.` };
    const result = getDb().prepare('INSERT INTO fridge_types(name) VALUES(?)').run(name);
    return { ok: true, id: Number(result.lastInsertRowid) };
  });

  removeHandler('types:update'); ipcMain.handle('types:update', (_e, id, name) => {
    name = String(name || '').trim();
    if (!name) return { ok: false, message: 'Tên loại tủ không được để trống.' };
    const exists = getDb().prepare('SELECT id FROM fridge_types WHERE name = ? COLLATE NOCASE AND id != ?').get(name, Number(id));
    if (exists) return { ok: false, message: `Loại tủ "${name}" đã tồn tại.` };
    const result = getDb().prepare('UPDATE fridge_types SET name = ? WHERE id = ?').run(name, Number(id));
    return result.changes > 0 ? { ok: true } : { ok: false, message: 'Không tìm thấy loại tủ để cập nhật.' };
  });

  removeHandler('types:delete'); ipcMain.handle('types:delete', (_e, id) => {
    const count = getDb().prepare('SELECT COUNT(*) AS c FROM fridges WHERE fridge_type_id = ?').get(Number(id)).c;
    if (count > 0) return { ok: false, message: `Không thể xóa: còn ${count} tủ lạnh thuộc loại này. Hãy chuyển loại tủ của các tủ đó trước.` };
    getDb().prepare('DELETE FROM fridge_types WHERE id = ?').run(Number(id));
    return { ok: true, message: 'Đã xóa loại tủ.' };
  });

  // ============ CÀI ĐẶT & Khóa (settings) ============
  removeHandler('settings:getLock'); ipcMain.handle('settings:getLock', () => ({ enabled: getSetting('lock_enabled') === '1', hasPin: false }));
  removeHandler('settings:setLockEnabled'); ipcMain.handle('settings:setLockEnabled', (_e, enabled) => { setSetting('lock_enabled', enabled ? '1' : '0'); return { ok: true }; });

  // ============ THỐNG KÊ (stats) ============
  removeHandler('stats:overview'); ipcMain.handle('stats:overview', () => {
    const totals = getDb().prepare(`SELECT (SELECT COUNT(*) FROM fridges) AS total_fridges, (SELECT COUNT(*) FROM schools) AS total_schools, (SELECT COUNT(*) FROM fridge_types) AS total_types`).get();
    const fridgesByType = getDb().prepare(`SELECT COALESCE(t.name, '(chưa phân loại)') AS type_name, COUNT(f.id) AS c FROM fridges f LEFT JOIN fridge_types t ON t.id = f.fridge_type_id GROUP BY COALESCE(t.id, 0) ORDER BY c DESC, type_name COLLATE NOCASE ASC`).all();
    const schoolBuckets = getDb().prepare(`SELECT CASE WHEN c = 0 THEN 0 WHEN c = 1 THEN 1 WHEN c = 2 THEN 2 WHEN c = 3 THEN 3 WHEN c = 4 THEN 4 ELSE 5 END AS bucket, COUNT(*) AS c FROM (SELECT s.id, (SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) AS c FROM schools s) GROUP BY bucket ORDER BY bucket ASC`).all();
    const schoolsByCount = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, '5+': 0 };
    schoolBuckets.forEach(b => {
      if (b.bucket === 5) {
        schoolsByCount['5+'] = (schoolsByCount['5+'] || 0) + b.c;
      } else {
        schoolsByCount[b.bucket] = b.c;
      }
    });
    return { totalFridges: totals.total_fridges, totalSchools: totals.total_schools, totalTypes: totals.total_types, fridgesByType, schoolsByCount };
  });

  // ============ TỦ LẠNH (fridges) ============
  removeHandler('fridges:checkQrDuplicate'); ipcMain.handle('fridges:checkQrDuplicate', (_e, qr, excludeId = 0) => !!getDb().prepare('SELECT id FROM fridges WHERE qr_code = ? COLLATE NOCASE AND id != ?').get(String(qr || '').trim(), Number(excludeId)));

  removeHandler('fridges:list'); ipcMain.handle('fridges:list', (_e, filter = {}) => {
    const { search = '', schoolCountFilter = '', typeId = '', rotation = 'all', page = 1, pageSize = 30 } = filter;
    const where = []; const params = [];

    // ===== TÌM KIẾM MỞ RỘNG (khớp BẤT KỲ điều kiện nào - nối bằng OR) =====
    if (search) {
      const kw = String(search)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'd')
        .toLowerCase()
        .trim();
      if (kw) {
        const like = `%${kw}%`;
        where.push(`(
          strip_accents(f.qr_code) LIKE ?
          OR strip_accents(COALESCE(f.notes, '')) LIKE ?
          OR EXISTS (SELECT 1 FROM schools s WHERE s.id = f.school_id AND strip_accents(s.name) LIKE ?)
          OR EXISTS (SELECT 1 FROM rotation_history rh JOIN schools sf ON sf.id = rh.from_school_id WHERE rh.fridge_id = f.id AND strip_accents(sf.name) LIKE ?)
          OR EXISTS (SELECT 1 FROM rotation_history rh JOIN schools st ON st.id = rh.to_school_id WHERE rh.fridge_id = f.id AND strip_accents(st.name) LIKE ?)
        )`);
        params.push(like, like, like, like, like);
      }
    }

    // ===== BỘ LỌC THEO SỐ TỦ CỦA TRƯỜNG =====
    // 'all' hoặc '' = tất cả; '1','2','3' = đúng N tủ; '4+' = 4 tủ trở lên
    if (schoolCountFilter && schoolCountFilter !== 'all') {
      const n = Number(schoolCountFilter);
      if (!Number.isNaN(n) && n >= 4) {
        where.push("(SELECT COUNT(*) FROM fridges fc WHERE fc.school_id = f.school_id) >= 4");
      } else if (!Number.isNaN(n)) {
        where.push("(SELECT COUNT(*) FROM fridges fc WHERE fc.school_id = f.school_id) = ?");
        params.push(n);
      }
    }

    if (typeId && typeId !== 'all') { where.push('f.fridge_type_id = ?'); params.push(Number(typeId)); }
    if (rotation === 'rotated') where.push("f.last_rotation_date IS NOT NULL AND f.last_rotation_date != ''");
    else if (rotation === 'not-rotated') where.push("f.last_rotation_date IS NULL OR f.last_rotation_date = ''");
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = getDb().prepare(`SELECT COUNT(*) c FROM fridges f ${whereSql}`).get(...params).c;
    const ps = Math.max(1, Number(pageSize) || 30); const pg = Math.max(1, Number(page) || 1);
    const items = getDb().prepare(`SELECT f.id, f.qr_code, f.fridge_type_id, f.school_id, f.delivery_date, f.notes, f.last_rotation_date, f.qr_image_path, f.fridge_image_path, t.name AS type_name, s.name AS school_name FROM fridges f LEFT JOIN fridge_types t ON t.id = f.fridge_type_id LEFT JOIN schools s ON s.id = f.school_id ${whereSql} ORDER BY f.qr_code COLLATE NOCASE ASC LIMIT ? OFFSET ?`).all(...params, ps, (pg - 1) * ps);
    return { items, total, page: pg, pageSize: ps, pages: Math.max(1, Math.ceil(total / ps)) };
  });

  removeHandler('fridges:get'); ipcMain.handle('fridges:get', (_e, id) => getDb().prepare(`SELECT f.*, t.name AS type_name, s.name AS school_name FROM fridges f LEFT JOIN fridge_types t ON t.id = f.fridge_type_id LEFT JOIN schools s ON s.id = f.school_id WHERE f.id = ?`).get(Number(id)) || null);

  removeHandler('fridges:create'); ipcMain.handle('fridges:create', async (_e, data = {}) => {
    const qr = String(data.qr_code || '').trim(); if (!qr) return { ok: false, message: 'Mã QR không được để trống.' };
    const dup = getDb().prepare('SELECT id FROM fridges WHERE qr_code = ? COLLATE NOCASE').get(qr); if (dup) return { ok: false, message: `Mã QR "${qr}" đã tồn tại trong hệ thống.` };
    const schoolId = data.school_id ? Number(data.school_id) : null; const typeId = data.fridge_type_id ? Number(data.fridge_type_id) : null;
    if (schoolId && !getDb().prepare('SELECT id FROM schools WHERE id = ?').get(schoolId)) return { ok: false, message: 'Điểm trường đã chọn không tồn tại.' };
    if (typeId && !getDb().prepare('SELECT id FROM fridge_types WHERE id = ?').get(typeId)) return { ok: false, message: 'Loại tủ đã chọn không tồn tại.' };
    const info = getDb().prepare(`INSERT INTO fridges (qr_code, fridge_type_id, school_id, delivery_date, notes) VALUES (?, ?, ?, ?, ?)`).run(qr, typeId, schoolId, data.delivery_date || null, String(data.notes || '').trim());
    const newId = Number(info.lastInsertRowid);
    try { const images = await handleFridgeImages(newId, data, qr, schoolId); getDb().prepare('UPDATE fridges SET qr_image_path = ?, fridge_image_path = ? WHERE id = ?').run(images.qrPath, images.frPath, newId); } catch (e) { 
        console.error('[FRIDGES:CREATE] Lỗi xử lý ảnh:', e); 
        getDb().prepare('DELETE FROM fridges WHERE id = ?').run(newId); 
        if (qrPath) fs.unlinkSync(qrPath); 
        if (frPath) fs.unlinkSync(frPath); 
        return { ok: false, message: 'Không đọc được ảnh, vui lòng thử file khác.' }; 
    }
    return { ok: true, id: newId };
  });

  removeHandler('fridges:update'); ipcMain.handle('fridges:update', async (_e, id, data = {}) => {
    id = Number(id); const current = getDb().prepare('SELECT * FROM fridges WHERE id = ?').get(id); if (!current) return { ok: false, message: 'Không tìm thấy tủ lạnh cần cập nhật.' };
    const qr = String(data.qr_code ?? current.qr_code).trim(); const dup = getDb().prepare('SELECT id FROM fridges WHERE qr_code = ? COLLATE NOCASE AND id != ?').get(qr, id); if (dup) return { ok: false, message: `Mã QR "${qr}" đã tồn tại trong hệ thống.` };
    const schoolId = data.school_id ? Number(data.school_id) : null; const typeId = data.fridge_type_id ? Number(data.fridge_type_id) : null;
    let images; try { images = await handleFridgeImages(id, data, qr, schoolId); } catch { return { ok: false, message: 'Không đọc được ảnh, vui lòng thử file khác.' }; }
    getDb().prepare(`UPDATE fridges SET qr_code = ?, fridge_type_id = ?, school_id = ?, delivery_date = ?, notes = ?, qr_image_path = ?, fridge_image_path = ?, updated_at = datetime('now') WHERE id = ?`).run(qr, typeId, schoolId, data.delivery_date ?? current.delivery_date, String(data.notes ?? current.notes ?? '').trim(), images.qrPath, images.frPath, id);
    return { ok: true };
  });

  // Xóa tủ: xóa bản ghi + file ảnh + lịch sử luân chuyển (bọc trong transaction)
  removeHandler('fridges:delete'); ipcMain.handle('fridges:delete', (_e, id) => {
    const f = getDb().prepare('SELECT * FROM fridges WHERE id = ?').get(Number(id)); if (!f) return { ok: false, message: 'Không tìm thấy tủ lạnh.' };
    const qrPath = f.qr_image_path; const frPath = f.fridge_image_path;
    const qrAbsPath = qrPath ? path.join(getDataRoot(), qrPath) : null;
    const frAbsPath = frPath ? path.join(getDataRoot(), frPath) : null;
    const fridgeDir = qrAbsPath ? path.dirname(qrAbsPath) : (frAbsPath ? path.dirname(frAbsPath) : null);
    const deleteTx = getDb().transaction(() => {
      getDb().prepare('DELETE FROM rotation_history WHERE fridge_id = ?').run(Number(id));
      getDb().prepare('DELETE FROM fridges WHERE id = ?').run(Number(id));
      if (fridgeDir) {
        try { if (fs.existsSync(fridgeDir)) { fs.rmSync(fridgeDir, { recursive: true, force: true }); console.log(`[CLEANUP] Đã xóa thư mục tủ: ${fridgeDir}`); } } catch (e) { console.error('[CLEANUP] Lỗi khi xóa thư mục tủ:', e); }
        const schoolDir = path.dirname(fridgeDir);
        try { if (fs.existsSync(schoolDir) && fs.readdirSync(schoolDir).length === 0) { fs.rmSync(schoolDir, { recursive: true, force: true }); console.log(`[CLEANUP] Đã xóa thư mục trường rỗng: ${schoolDir}`); } } catch (e) { console.error('[CLEANUP] Lỗi khi xóa thư mục trường rỗng:', e); }
      }
    });
    try { deleteTx(); return { ok: true, message: 'Đã xóa tủ lạnh.' }; } catch (error) { console.error('Lỗi xóa tủ:', error); return { ok: false, message: 'Lỗi khi xóa tủ: ' + (error?.message || error) }; }
  });

  removeHandler('fridges:history'); ipcMain.handle('fridges:history', (_e, fridgeId) => getDb().prepare(`SELECT h.id, h.rotation_date, h.reason, sf.name AS from_school_name, st.name AS to_school_name FROM rotation_history h LEFT JOIN schools sf ON sf.id = h.from_school_id LEFT JOIN schools st ON st.id = h.to_school_id WHERE h.fridge_id = ? ORDER BY h.rotation_date DESC, h.id DESC`).all(Number(fridgeId)));

  removeHandler('fridges:rotate'); ipcMain.handle('fridges:rotate', async (_e, payload) => {
    console.log('ROTATE_PAYLOAD:', payload); const { fridgeId, targetSchoolId, rotationDate, reason } = payload || {};
    if (!fridgeId || !targetSchoolId || !rotationDate) return { ok: false, message: 'Thiếu thông tin: fridgeId, targetSchoolId, rotationDate' };
    try {
      const fridge = getDb().prepare('SELECT * FROM fridges WHERE id = ?').get(fridgeId); if (!fridge) return { ok: false, message: 'Tu lanh khong ton tai.' };
      const school = getDb().prepare('SELECT * FROM schools WHERE id = ?').get(targetSchoolId); if (!school) return { ok: false, message: 'Truong dich khong ton tai.' };
      const oldSchoolId = fridge.school_id;
      
      // CHẦN: Không cho phép luân chuyển về chính trường hiện tại
      if (oldSchoolId === targetSchoolId) {
        return { ok: false, message: 'Không thể luân chuyển về trường hiện tại.' };
      }
      
      getDb().transaction(() => {
        getDb().prepare("UPDATE fridges SET school_id = ?, last_rotation_date = ?, updated_at = datetime('now') WHERE id = ?").run(targetSchoolId, rotationDate, fridgeId);
        getDb().prepare('INSERT INTO rotation_history (fridge_id, from_school_id, to_school_id, rotation_date, reason) VALUES (?, ?, ?, ?, ?)').run(fridgeId, oldSchoolId, targetSchoolId, rotationDate, reason);
      })();
      
      if (fridge.fridge_image_path || fridge.qr_image_path) {
        const oldSchool = getDb().prepare('SELECT name FROM schools WHERE id = ?').get(oldSchoolId);
        const newSchool = getDb().prepare('SELECT name FROM schools WHERE id = ?').get(targetSchoolId);
        if (oldSchool && newSchool) {
          const oldSchoolSeg = slugify(oldSchool.name); const newSchoolSeg = slugify(newSchool.name);
          const qrCode = fridge.qr_code || ''; const qrSeg = slugify(qrCode);
          const oldFridgeImageAbsPath = fridge.fridge_image_path ? path.join(getDataRoot(), fridge.fridge_image_path) : null;
          const oldQrImageAbsPath = fridge.qr_image_path ? path.join(getDataRoot(), fridge.qr_image_path) : null;
          let oldFridgeDir = null;
          if (oldFridgeImageAbsPath) oldFridgeDir = path.dirname(oldFridgeImageAbsPath);
          else if (oldQrImageAbsPath) oldFridgeDir = path.dirname(oldQrImageAbsPath);
          if (!oldFridgeDir) { const potentialDir = path.join(getUploadsDir(), oldSchoolSeg, qrSeg); if (fs.existsSync(potentialDir)) oldFridgeDir = path.join(getDataRoot(), potentialDir); }
          const newFridgeDir = path.join(getUploadsDir(), newSchoolSeg, qrSeg);
          if (oldFridgeDir && oldFridgeDir !== newFridgeDir) {
            if (fs.existsSync(newFridgeDir) && fs.readdirSync(newFridgeDir).length === 0) fs.rmSync(newFridgeDir, { recursive: true, force: true });
            const newSchoolDir = path.join(getUploadsDir(), newSchoolSeg);
            if (!fs.existsSync(newSchoolDir)) fs.mkdirSync(newSchoolDir, { recursive: true });
            console.log(`[MOVE_IMG] Di chuyển thư mục tủ: ${oldFridgeDir} -> ${newFridgeDir}`);
            try {
              fs.renameSync(oldFridgeDir, newFridgeDir);
              const newFridgeRelPath = path.relative(getDataRoot(), path.join(newFridgeDir, path.basename(fridge.fridge_image_path || ''))).split(path.sep).join('/');
              const newQrRelPath = path.relative(getDataRoot(), path.join(newFridgeDir, path.basename(fridge.qr_image_path || ''))).split(path.sep).join('/');
              getDb().prepare("UPDATE fridges SET fridge_image_path = ?, qr_image_path = ? WHERE id = ?").run(newFridgeRelPath, newQrRelPath, fridgeId);
            } catch (e) {
              console.warn(`[MOVE_IMG] Lỗi rename, thử copy/rm: ${e.message}`);
              try {
                fs.cpSync(oldFridgeDir, newFridgeDir, { recursive: true });
                fs.rmSync(oldFridgeDir, { recursive: true, force: true });
                const newFridgeRelPath = path.relative(getDataRoot(), path.join(newFridgeDir, path.basename(fridge.fridge_image_path || ''))).split(path.sep).join('/');
                const newQrRelPath = path.relative(getDataRoot(), path.join(newFridgeDir, path.basename(fridge.qr_image_path || ''))).split(path.sep).join('/');
                getDb().prepare("UPDATE fridges SET fridge_image_path = ?, qr_image_path = ? WHERE id = ?").run(newFridgeRelPath, newQrRelPath, fridgeId);
              } catch (e2) { console.error(`[MOVE_IMG] Lỗi copy folder: ${e2.message}`); }
            }
          }
          const oldSchoolFolderPath = path.join(getUploadsDir(), oldSchoolSeg);
          if (fs.existsSync(oldSchoolFolderPath) && fs.readdirSync(oldSchoolFolderPath).length === 0) {
            fs.rmSync(oldSchoolFolderPath, { recursive: true, force: true });
            console.log(`[MOVE_IMG] Đã xóa thư mục trường cũ rỗng: ${oldSchoolFolderPath}`);
          }
        }
      }
      
      return { ok: true, message: 'Luuan chuyen thanh cong.' };
    } catch (error) { console.error('Transfer error:', error); return { ok: false, message: 'Loi he thong: ' + (error?.message || error) }; }
  });

  removeHandler('fridges:readQrFromImage'); ipcMain.handle('fridges:readQrFromImage', async (_e, base64) => {
    console.log('[MAIN] fridges:readQrFromImage called, base64 length:', base64?.length || 0);
    try { const r = await decodeQrFromBase64(base64); if (!r.ok) { console.error('LOI_DOC_QR: main handler error:', r.message); return r; } if (r.code) { const dup = getDb().prepare('SELECT COUNT(*) c FROM fridges WHERE qr_code = ? COLLATE NOCASE').get(r.code); return { ok: true, code: r.code, isDuplicate: dup.c > 0 }; } return { ok: true, code: null }; } catch (e) { console.error('LOI_DOC_QR:', e); return { ok: false, message: 'Không đọc được ảnh, vui lòng thử file khác.' }; }
  });

  // ============ BACKUP / EXCEL ============
  removeHandler('backup:create'); ipcMain.handle('backup:create', async () => {
    try {
      const AdmZip = require('adm-zip');
      const zip = new AdmZip();
      getDb().pragma('wal_checkpoint(TRUNCATE)');
      const tempDbPath = path.join(os.tmpdir(), 'backup_data_' + Date.now() + '.db');
      await getDb().backup(tempDbPath);
      if (fs.existsSync(tempDbPath)) zip.addLocalFile(tempDbPath, '', 'data.db');
      const uploadsPath = getUploadsDir();
      if (fs.existsSync(uploadsPath)) zip.addLocalFolder(uploadsPath, 'uploads');
      if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
      return { ok: true, data: zip.toBuffer().toString('base64') };
    } catch (e) { console.error('Backup error:', e); return { ok: false, message: 'Lỗi tạo backup: ' + e.message }; }
  });

  removeHandler('backup:restore'); ipcMain.handle('backup:restore', async (_e, zipData) => {
    try {
      let buffer;
      if (Buffer.isBuffer(zipData)) buffer = zipData;
      else if (typeof zipData === 'string') buffer = Buffer.from(zipData, 'base64');
      else if (zipData instanceof ArrayBuffer) buffer = Buffer.from(zipData);
      else return { ok: false, message: 'File backup không hợp lệ.' };

      const AdmZip = require('adm-zip');
      const zip = new AdmZip(buffer);
      const entries = zip.getEntries();
      const hasDb = entries.some(e => e.entryName === 'data.db' || e.entryName === './data.db');
      if (!hasDb) return { ok: false, message: 'File sao lưu không hợp lệ, thiếu dữ liệu data.db' };

      const uploadsPath = getUploadsDir();
      if (fs.existsSync(uploadsPath)) fs.rmSync(uploadsPath, { recursive: true, force: true });

      if (global.sqliteDb) global.sqliteDb.close();

      const dbPath = path.join(getDataRoot(), 'data.db');
      ['data.db', 'data.db-wal', 'data.db-shm'].forEach(f => { const fp = path.join(getDataRoot(), f); if (fs.existsSync(fp)) fs.unlinkSync(fp); });

      const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'qltl-restore-'));
      const tempDb = path.join(tempDir, 'data.db');
      try {
        zip.extractAllTo(tempDir, true);
        if (fs.existsSync(tempDb)) fs.copyFileSync(tempDb, dbPath);
        const tempUploads = path.join(tempDir, 'uploads');
        if (fs.existsSync(tempUploads)) fs.cpSync(tempUploads, uploadsPath, { recursive: true });
      } finally {
        // Xóa thư mục tạm dù có lỗi
        await fs.promises.rm(tempDir, { recursive: true, force: true });
      }

      reinitDb();
      global.sqliteDb = getDb();
      return { ok: true, message: 'Khôi phục thành công!' };
    } catch (e) { console.error('Restore error:', e); return { ok: false, message: 'Lỗi khôi phục: ' + e.message }; }
  });

  removeHandler('excel:exportFridges'); ipcMain.handle('excel:exportFridges', async () => {
    try {
      const XLSX = require('xlsx');
      const fridges = getDb().prepare('SELECT * FROM fridges ORDER BY qr_code').all();
      const schools = getDb().prepare('SELECT id, name FROM schools').all();
      const types = getDb().prepare('SELECT id, name FROM fridge_types').all();
      const wsData = fridges.map(f => {
        const school = schools.find(s => s.id === f.school_id);
        const type = types.find(t => t.id === f.fridge_type_id);
        return [f.qr_code || '', type?.name || '(chưa phân loại)', school?.name || '-', f.delivery_date || '', f.last_rotation_date || '', f.notes || '', f.qr_image_path ? 'Có' : '', f.fridge_image_path ? 'Có' : ''];
      });
      const ws = XLSX.utils.aoa_to_sheet([['Mã QR', 'Loại tủ', 'Điểm trường', 'Ngày cấp', 'Ngày luân chuyển gần nhất', 'Ghi chú', 'Có ảnh QR', 'Có ảnh tủ'], ...wsData]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Danh sách tủ');
      return { ok: true, data: Buffer.from(XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' })).toString('base64') };
    } catch (e) { console.error('Excel export error:', e); return { ok: false, message: 'Lỗi xuất Excel: ' + e.message }; }
  });

  removeHandler('excel:exportHistory'); ipcMain.handle('excel:exportHistory', async () => {
    try {
      const XLSX = require('xlsx');
      const history = getDb().prepare(`SELECT h.id, h.rotation_date, h.reason, sf.name AS from_school_name, st.name AS to_school_name FROM rotation_history h LEFT JOIN schools sf ON sf.id = h.from_school_id LEFT JOIN schools st ON st.id = h.to_school_id ORDER BY h.rotation_date DESC`).all();
      const wsData = history.map(h => [h.rotation_date || '', h.from_school_name || '-', h.to_school_name || '-', h.reason || '']);
      const ws = XLSX.utils.aoa_to_sheet([['Ngày luân chuyển', 'Từ trường', 'Đến trường', 'Lý do'], ...wsData]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Lịch sử luân chuyển');
      return { ok: true, data: Buffer.from(XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' })).toString('base64') };
    } catch (e) { console.error('Excel export history error:', e); return { ok: false, message: 'Lỗi xuất Excel: ' + e.message }; }
  });

  removeHandler('excel:importSchools'); ipcMain.handle('excel:importSchools', async (_e, base64Data) => {
    try {
      const XLSX = require('xlsx');
      const buf = Buffer.from(base64Data, 'base64');
      const workbook = XLSX.read(buf, { type: 'buffer', codepage: 65001 });
      const data = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
      if (!data || data.length < 2) return { ok: false, message: 'File Excel không có dữ liệu.' };
      const schools = data.slice(1).map(row => ({ name: String(row[0] || '').trim(), location: String(row[1] || '').trim(), google_maps_url: String(row[2] || '').trim() })).filter(s => s.name);
      let count = 0;
      for (const s of schools) {
        getDb().prepare('INSERT OR IGNORE INTO schools(name, location, google_maps_url) VALUES(?, ?, ?)').run(s.name, s.location, s.google_maps_url);
        count++;
      }
      return { ok: true, count };
    } catch (e) { console.error('Excel import schools error:', e); return { ok: false, message: 'Lỗi nhập Excel: ' + e.message }; }
  });

  removeHandler('excel:importFridges'); ipcMain.handle('excel:importFridges', async (_e, base64Data) => {
    try {
      const XLSX = require('xlsx');
      const buf = Buffer.from(base64Data, 'base64');
      const workbook = XLSX.read(buf, { type: 'buffer', codepage: 65001 });
      const data = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
      if (!data || data.length < 2) return { ok: false, message: 'File Excel không có dữ liệu.' };
      
      const db = getDb();
      const schools = db.prepare('SELECT id, name FROM schools').all();
      const types = db.prepare('SELECT id, name FROM fridge_types').all();
      
      let totalCount = 0;
      let skippedCount = 0;
      
      const runImport = db.transaction(() => {
        for (const row of data.slice(1)) {
          if (!row[0]) continue;
          const qrCode = String(row[0] || '').trim();
          const typeName = row[1] ? String(row[1]).trim() : null;
          const schoolName = row[2] ? String(row[2]).trim() : null;
          const deliveryDate = row[3] ? String(row[3]).trim() : null;
          const notes = row[4] ? String(row[4]).trim() : null;
          
          let typeId = null;
          if (typeName) {
            let type = types.find(t => t.name.toLowerCase() === typeName.toLowerCase());
            if (!type) {
              const r = db.prepare('INSERT INTO fridge_types(name) VALUES(?)').run(typeName);
              typeId = Number(r.lastInsertRowid);
              types.push({ id: typeId, name: typeName });
            } else typeId = type.id;
          }
          
          let schoolId = null;
          if (schoolName) {
            let school = schools.find(s => s.name.toLowerCase() === schoolName.toLowerCase());
            if (!school) {
              const r = db.prepare('INSERT INTO schools(name) VALUES(?)').run(schoolName);
              schoolId = Number(r.lastInsertRowid);
              schools.push({ id: schoolId, name: schoolName });
            } else schoolId = school.id;
          }
          
          const insertRes = db.prepare('INSERT OR IGNORE INTO fridges(qr_code, fridge_type_id, school_id, delivery_date, notes) VALUES(?, ?, ?, ?, ?)').run(qrCode, typeId, schoolId, deliveryDate, notes || null);
          if (insertRes.changes > 0) {
            totalCount++;
          } else {
            skippedCount++;
          }
        }
      });
      runImport();
      
      return { ok: true, count: totalCount, skipped: skippedCount };
    } catch (e) { console.error('Excel import fridges error:', e); return { ok: false, message: 'Lỗi nhập Excel: ' + e.message }; }
  });

  removeHandler('excel:exportSchools'); ipcMain.handle('excel:exportSchools', async () => {
    try {
      const XLSX = require('xlsx');
      const schools = getDb().prepare('SELECT id, name, location, google_maps_url FROM schools ORDER BY name COLLATE NOCASE ASC').all();
      const wsData = schools.map(s => [s.name, s.location || '-', s.google_maps_url || '-']);
      const ws = XLSX.utils.aoa_to_sheet([['Tên trường', 'Vị trí', 'Link Google Maps'], ...wsData]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Danh sách trường');
      return { ok: true, data: Buffer.from(XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' })).toString('base64') };
    } catch (e) { console.error('Excel export schools error:', e); return { ok: false, message: 'Lỗi xuất Excel: ' + e.message }; }
  });

  removeHandler('shell:openExternal'); ipcMain.handle('shell:openExternal', (_e, url) => { const { shell } = require('electron'); if (url && /^https?:\/\//.test(url)) shell.openExternal(url); return { ok: true }; });

  // ===== THỐNG KÊ SỐ TỦ THEO TRƯỜNG (dùng cho dropdown filter trong FridgeTab) =====
  removeHandler('fridges:countBySchool'); ipcMain.handle('fridges:countBySchool', () => {
    return getDb().prepare(`
      SELECT s.id, s.name, 
             COALESCE((SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id), 0) AS fridge_count
      FROM schools s
      ORDER BY s.name COLLATE NOCASE ASC
    `).all();
  });
}

module.exports = { registerIpcHandlers };
