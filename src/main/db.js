/**
 * Database helper: khởi tạo & mở connection SQLite (better-sqlite3)
 * File data.db + thư mục uploads/ nằm CÙNG CẤP với file chạy (dev: thư mục gốc dự án;
 * packaged: Documents/QuanLyTuLanh_Data) để tránh lỗi Windows UAC và bảo toàn dữ liệu khi cài đè.
 * Note: getDataRoot, getDbPath, getUploadsDir được đưa vào file paths.js để tránh vòng lặp phụ thuộc
 * giữa db.js và migrations.js
 */
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const Database = require('better-sqlite3');
const { runMigrations } = require('./migrations');
const { getDataRoot, getDbPath, getUploadsDir } = require('./paths');

let db = null; // Module-level variable để quản lý kết nối

function initDatabase() {
  const root = getDataRoot();
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(getUploadsDir(), { recursive: true });

  db = new Database(getDbPath());
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  // Hàm SQL strip_accents: bỏ dấu tiếng Việt + viết thường ("Trường A" -> "truong a")
  // Dùng cho tìm kiếm không phân biệt hoa thường và bỏ dấu. An toàn, không đổi cấu trúc bảng.
  if (!db.functions || !db.functions.strip_accents) {
    try {
      db.function('strip_accents', (value) =>
        String(value ?? '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd')
          .replace(/Đ/g, 'd')
          .toLowerCase()
      );
    } catch (e) {
      console.error('[DB] Không đăng ký được hàm strip_accents:', e);
    }
  }

  runMigrations(db, root);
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