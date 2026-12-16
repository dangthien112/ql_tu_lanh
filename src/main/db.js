/**
 * Database helper: khởi tạo & mở connection SQLite (better-sqlite3)
 * File data.db + thư mục uploads/ nằm CÙNG CẤP với file chạy (dev: thư mục gốc dự án;
 * packaged: cùng cấp với .exe) để tránh mất dữ liệu khi cập nhật app.
 */
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const Database = require('better-sqlite3');
const { runMigrations } = require('./migrations');

let global_sqliteDb = null; // Global variable để quản lý kết nối
 
/**
 * Trả về thư mục gốc chứa data: dev -> project root, packaged -> thư mục chứa .exe
 */
function getDataRoot() {
  if (app.isPackaged) {
    return path.dirname(process.execPath);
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
  fs.mkdirSync(getUploadsDir(), { recursive: true });

  const db = new Database(getDbPath());
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  return db;
}

/**
 * Đóng kết nối database cũ và mở lại kết nối mới
 */
function reinitDb() {
  if (global_sqliteDb) {
    global_sqliteDb.close();
  }
  global_sqliteDb = initDatabase();
  return global_sqliteDb;
}

module.exports = { initDatabase, reinitDb, getDataRoot, getDbPath, getUploadsDir };
