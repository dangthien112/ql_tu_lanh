/**
 * Database helper: khởi tạo & mở connection SQLite (better-sqlite3)
 * File data.db + thư mục uploads/ nằm CÙNG CẤP với file chạy (dev: thư mục gốc dự án;
 * packaged: Documents/QuanLyTuLanh_Data) để tránh lỗi Windows UAC và bảo toàn dữ liệu khi cài đè.
 */
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const Database = require('better-sqlite3');
const { runMigrations } = require('./migrations');

let db = null; // Module-level variable để quản lý kết nối
 
/**
 * Trả về thư mục gốc chứa data:
 * - dev: project root
 * - packaged: Documents/QuanLyTuLanh_Data (an toàn, tránh UAC, giữ dữ liệu khi cài đè)
 */
function getDataRoot() {
  if (app.isPackaged) {
    return path.join(app.getPath('documents'), 'QuanLyTuLanh_Data');
  }
  return path.join(__dirname, '..', '..');
}
 
function getDbPath() {
  return path.join(getDataRoot(), 'data.db');
}
 
function getUploadsDir() {
  return path.join(getDataRoot(), 'uploads');
}
 
function initDatabase() {
  const root = getDataRoot();
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(getUploadsDir(), { recursive: true });

  db = new Database(getDbPath());
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  runMigrations(db);
  return db;
}
 
/**
 * Đóng kết nối database cũ và mở lại kết nối mới
 */
function reinitDb() {
  if (db) {
    try {
      if (db.open) {
        db.close();
      }
    } catch (e) {
      console.error('Error closing database:', e);
    }
  }
  db = null;
  return initDatabase();
}
 
/**
 * Trả về kết nối database đang mở (tự khởi tạo nếu chưa có)
 */
function getDb() {
  if (!db || !db.open) {
    return initDatabase();
  }
  return db;
}
 
module.exports = { initDatabase, reinitDb, getDataRoot, getDbPath, getUploadsDir, getDb };