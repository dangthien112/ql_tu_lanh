/**
 * Path helpers - file độc lập không phụ thuộc vào other modules
 * Tránh vòng lặp phụ thuộc giữa db.js và migrations.js
 */
const path = require('node:path');
const { app } = require('electron');

/**
 * Trả về thư mục gốc chứa data (data.db + uploads/):
 * - Dev: thư mục gốc dự án
 * - Packaged: userData thay vì Program Files (đảm bảo quyền ghi)
 */
function getDataRoot() {
  if (app.isPackaged) {
    return app.getPath('userData');
  }
  return path.join(__dirname, '..', '..');
}

function getDbPath() {
  return path.join(getDataRoot(), 'data.db');
}

function getUploadsDir() {
  return path.join(getDataRoot(), 'uploads');
}

module.exports = { getDataRoot, getDbPath, getUploadsDir };