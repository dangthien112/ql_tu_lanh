/**
 * IPC Handlers: toàn bộ logic nghiệp vụ chạy trong Main process
 * (SQLite, file ảnh, settings PIN, thống kê)
 */
const { ipcMain } = require('electron');
const crypto = require('node:crypto');

function hashPin(pin) {
  return crypto.createHash('sha256').update(String(pin)).digest('hex');
}

function getSetting(db, key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setSetting(db, key, value) {
  db.prepare('INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)').run(key, String(value));
}

function registerIpcHandlers(db) {
  // ============ TRƯỜNG (schools) ============
  ipcMain.handle('schools:list', (_e, filter = {}) => {
    const { search = '', typeFilter = '', countFilter = '' } = filter;
    const where = [];
    const params = [];

    if (search) {
      where.push('(s.name LIKE ? OR s.location LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    // Lọc theo số lượng tủ: "0", "1", "2", "3", "4" (4 nghĩa là 5+ theo UI)
    if (countFilter && countFilter !== 'all') {
      const n = Number(countFilter);
      if (Number.isNaN(n)) {
        where.push('1=1');
      } else if (n === 0) {
        where.push('(SELECT COUNT(*) FROM fridges f WHERE f.school_id = s.id) = 0');
      } else if (n === 4) {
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

    const rows = db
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
    db.prepare(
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
    return db.prepare('SELECT * FROM schools WHERE id = ?').get(Number(id)) || null;
  });

  ipcMain.handle('schools:create', (_e, data = {}) => {
    if (!data.name || !String(data.name).trim()) {
      return { ok: false, message: 'Tên điểm trường không được để trống.' };
    }
    const exists = db
      .prepare('SELECT id FROM schools WHERE name = ? COLLATE NOCASE')
      .get(String(data.name).trim());
    if (exists) {
      return { ok: false, message: `Đã tồn tại điểm trường "${data.name}".` };
    }
    const result = db
      .prepare('INSERT INTO schools(name, location, google_maps_url) VALUES(?, ?, ?)')
      .run(String(data.name).trim(), data.location || '', data.google_maps_url || '');
    return { ok: true, id: Number(result.lastInsertRowid) };
  });

  ipcMain.handle('schools:update', (_e, id, data = {}) => {
    if (!data.name || !String(data.name).trim()) {
      return { ok: false, message: 'Tên điểm trường không được để trống.' };
    }
    const result = db
      .prepare('UPDATE schools SET name = ?, location = ?, google_maps_url = ? WHERE id = ?')
      .run(String(data.name).trim(), data.location || '', data.google_maps_url || '', Number(id));
    return result.changes > 0
      ? { ok: true }
      : { ok: false, message: 'Không tìm thấy điểm trường để cập nhật.' };
  });

  ipcMain.handle('schools:delete', (_e, id) => {
    const count = db
      .prepare('SELECT COUNT(*) AS c FROM fridges WHERE school_id = ?')
      .get(Number(id)).c;
    if (count > 0) {
      return {
        ok: false,
        message: `Không thể xóa: điểm trường này đang còn ${count} tủ lạnh. Hãy luân chuyển hết tủ đi trước.`,
      };
    }
    db.prepare('DELETE FROM schools WHERE id = ?').run(Number(id));
    return { ok: true, message: 'Đã xóa điểm trường.' };
  });

  ipcMain.handle('schools:getFridges', (_e, schoolId) => {
    return db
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
    const types = db.prepare('SELECT * FROM fridge_types ORDER BY name COLLATE NOCASE ASC').all();
    const counts = {};
    db.prepare('SELECT fridge_type_id, COUNT(*) AS c FROM fridges GROUP BY fridge_type_id')
      .all()
      .forEach((r) => (counts[r.fridge_type_id] = r.c));
    return types.map((t) => ({ ...t, fridgeCount: counts[t.id] || 0 }));
  });

  ipcMain.handle('types:create', (_e, name) => {
    name = String(name || '').trim();
    if (!name) return { ok: false, message: 'Tên loại tủ không được để trống.' };
    const exists = db.prepare('SELECT id FROM fridge_types WHERE name = ? COLLATE NOCASE').get(name);
    if (exists) return { ok: false, message: `Loại tủ "${name}" đã tồn tại.` };
    const result = db.prepare('INSERT INTO fridge_types(name) VALUES(?)').run(name);
    return { ok: true, id: Number(result.lastInsertRowid) };
  });

  ipcMain.handle('types:update', (_e, id, name) => {
    name = String(name || '').trim();
    if (!name) return { ok: false, message: 'Tên loại tủ không được để trống.' };
    const result = db.prepare('UPDATE fridge_types SET name = ? WHERE id = ?').run(name, Number(id));
    return result.changes > 0
      ? { ok: true }
      : { ok: false, message: 'Không tìm thấy loại tủ để cập nhật.' };
  });

  ipcMain.handle('types:delete', (_e, id) => {
    const count = db.prepare('SELECT COUNT(*) AS c FROM fridges WHERE fridge_type_id = ?').get(Number(id)).c;
    if (count > 0) {
      return { ok: false, message: `Không thể xóa: còn ${count} tủ lạnh thuộc loại này. Hãy chuyển loại tủ của các tủ đó trước.` };
    }
    db.prepare('DELETE FROM fridge_types WHERE id = ?').run(Number(id));
    return { ok: true, message: 'Đã xóa loại tủ.' };
  });

  // ============ CÀI ĐẶT & PIN (settings) ============
  ipcMain.handle('settings:getLock', () => {
    return { enabled: getSetting(db, 'lock_enabled') === '1', hasPin: getSetting(db, 'pin_hash') !== '' };
  });

  ipcMain.handle('settings:setLockEnabled', (_e, enabled) => {
    setSetting(db, 'lock_enabled', enabled ? '1' : '0');
    return { ok: true };
  });

  ipcMain.handle('settings:setPin', (_e, pin) => {
    pin = String(pin || '');
    if (!/^\d{4}$/.test(pin)) {
      return { ok: false, message: 'PIN phải gồm đúng 4 chữ số.' };
    }
    setSetting(db, 'pin_hash', hashPin(pin));
    return { ok: true, message: 'Đã lưu mã PIN mới.' };
  });

  ipcMain.handle('settings:changePin', (_e, oldPin, newPin) => {
    newPin = String(newPin || '');
    if (!/^\d{4}$/.test(newPin)) {
      return { ok: false, message: 'PIN mới phải gồm đúng 4 chữ số.' };
    }
    const stored = getSetting(db, 'pin_hash');
    if (stored && hashPin(String(oldPin || '')) !== stored) {
      return { ok: false, message: 'PIN hiện tại không đúng.' };
    }
    setSetting(db, 'pin_hash', hashPin(newPin));
    return { ok: true, message: 'Đã đổi mã PIN.' };
  });

  ipcMain.handle('settings:verifyPin', (_e, pin) => {
    const stored = getSetting(db, 'pin_hash');
    if (!stored) return false; // chưa đặt PIN thì coi như luôn đúng
    return hashPin(String(pin || '')) === stored;
  });

  // ============ THỐNG KÊ (stats) ============
  ipcMain.handle('stats:overview', () => {
    const totals = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM fridges) AS total_fridges,
           (SELECT COUNT(*) FROM schools) AS total_schools,
           (SELECT COUNT(*) FROM fridge_types) AS total_types`
      )
      .get();

    const fridgesByType = db
      .prepare(
        `SELECT COALESCE(t.name, '(chưa phân loại)') AS type_name, COUNT(f.id) AS c
         FROM fridges f
         LEFT JOIN fridge_types t ON t.id = f.fridge_type_id
         GROUP BY COALESCE(t.id, 0)
         ORDER BY c DESC, type_name COLLATE NOCASE ASC`
      )
      .all();

    // Trường theo số tủ: 0 / 1 / 2 / 3 / 4 / 5+
    const schoolBuckets = db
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

  // ============ TỦ LẠNH (fridges) - Giai đoạn 3 sẽ thay các stub ============
  ipcMain.handle('fridges:checkQrDuplicate', (_e, qr, excludeId = 0) => {
    const row = db
      .prepare('SELECT id FROM fridges WHERE qr_code = ? COLLATE NOCASE AND id != ?')
      .get(String(qr || '').trim(), Number(excludeId));
    return !!row;
  });

  ['fridges:list', 'fridges:get', 'fridges:create', 'fridges:update', 'fridges:delete',
   'fridges:history', 'fridges:transfer', 'fridges:uploadImage', 'fridges:readQrFromImage'].forEach((ch) => {
    ipcMain.handle(ch, () => ({ ok: false, message: 'Chưa triển khai (sẽ có ở Giai đoạn 3).' }));
  });

  // ============ BACKUP / EXCEL - Giai đoạn 5 ============
  ['backup:create', 'backup:restore', 'excel:exportFridges', 'excel:exportHistory',
   'excel:importSchools', 'excel:importFridges'].forEach((ch) => {
    ipcMain.handle(ch, () => ({ ok: false, message: 'Chưa triển khai (sẽ có ở Giai đoạn 5).' }));
  });

  // Link ngoài (Google Maps) - mở bằng trình duyệt mặc định
  ipcMain.handle('shell:openExternal', (_e, url) => {
    const { shell } = require('electron');
    if (url && /^https?:\/\//.test(url)) shell.openExternal(url);
    return { ok: true };
  });
}

module.exports = { registerIpcHandlers };
