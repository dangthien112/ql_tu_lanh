const path = require('node:path');

function runMigrations(db) {
  const projectRoot = path.join(__dirname, '..', '..');
  const uploadsDir = path.join(projectRoot, 'uploads');
  require('node:fs').mkdirSync(uploadsDir, { recursive: true });

  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS schools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      location TEXT DEFAULT '',
      google_maps_url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS fridge_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS fridges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      qr_code TEXT NOT NULL UNIQUE,
      fridge_type_id INTEGER REFERENCES fridge_types(id),
      school_id INTEGER REFERENCES schools(id),
      delivery_date TEXT,
      notes TEXT DEFAULT '',
      qr_image_path TEXT DEFAULT '',
      fridge_image_path TEXT DEFAULT '',
      last_rotation_date TEXT DEFAULT '',  -- ngày luân chuyển gần nhất
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS rotation_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fridge_id INTEGER NOT NULL REFERENCES fridges(id),
      from_school_id INTEGER,
      to_school_id INTEGER,
      rotation_date TEXT NOT NULL,
      reason TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_fridges_qr ON fridges(qr_code);
    CREATE INDEX IF NOT EXISTS idx_fridges_school ON fridges(school_id);
    CREATE INDEX IF NOT EXISTS idx_rotation_fridge ON rotation_history(fridge_id);
  `);

  // Safer migration: add last_rotation_date column if not exists
  const cols = db.prepare('PRAGMA table_info(fridges)').all().map((c) => c.name);
  if (!cols.includes('last_rotation_date')) {
    db.exec("ALTER TABLE fridges ADD COLUMN last_rotation_date TEXT DEFAULT ''");
  }
  // Backfill from rotation_history on new tables
  db.exec(`
    UPDATE fridges SET last_rotation_date = (
      SELECT MAX(rotation_date) FROM rotation_history rh WHERE rh.fridge_id = fridges.id
    ) WHERE last_rotation_date = '';
  `);

  // Seed default settings
  const stmt = db.prepare('INSERT OR IGNORE INTO settings(key, value) VALUES(?, ?)');
  stmt.run('lock_enabled', '0');
  stmt.run('pin_hash', '');
  stmt.run('default_qr_image_max_width_px', '1000');
  stmt.run('default_image_quality_percent', '80');
  stmt.run('default_image_format', 'jpeg');

  // Optional: seed default fridge types (có thể sửa)
  const types = db.prepare('SELECT name FROM fridge_types').all();
  if (types.length === 0) {
    const insertType = db.prepare('INSERT INTO fridge_types(name) VALUES(?)');
    insertType.run('Tủ đứng');
    insertType.run('Tủ nằm');
    insertType.run('Mini bar');
  }

  // Seed a demo school? Không cần cho skeleton.
}

module.exports = { runMigrations };
