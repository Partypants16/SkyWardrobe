const path = require("path");
const Database = require("better-sqlite3");
const Catalog = require("./www/data/wardrobe-catalog.js");

const dbPath = process.env.DATABASE_PATH || path.join(__dirname, "wardrobe.db");
const db = new Database(dbPath);

// Enable WAL mode for better concurrent read performance
db.pragma("journal_mode = WAL");

// Each garment is one row; its full description (temperature band, rain and
// wind ratings, style, colour, drawing) is kept as JSON so the catalogue can
// grow without schema changes. The old `clothing_items` table from before
// 2026-12 is left alone in existing databases but no longer used.
function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wardrobe_items (
      id       TEXT PRIMARY KEY,
      category TEXT NOT NULL CHECK (category IN ('top', 'bottom', 'outerwear', 'footwear', 'accessory')),
      data     TEXT NOT NULL
    )
  `);
  return Promise.resolve();
}

/**
 * Makes sure the database holds the current catalogue. Re-seeds when the
 * catalogue version (stored as SQLite's user_version) is older, or when forced.
 */
function ensureCatalog({ force = false } = {}) {
  initDatabase();
  const version = db.pragma("user_version", { simple: true });
  if (!force && version >= Catalog.CATALOG_VERSION) return Promise.resolve(false);

  const insert = db.prepare("INSERT INTO wardrobe_items (id, category, data) VALUES (?, ?, ?)");
  db.transaction(() => {
    db.prepare("DELETE FROM wardrobe_items").run();
    for (const item of Catalog.items) insert.run(item.id, item.category, JSON.stringify(item));
    db.pragma(`user_version = ${Number(Catalog.CATALOG_VERSION)}`);
  })();
  return Promise.resolve(true);
}

let _ready = false;

/** Every garment in the wardrobe, as catalogue objects. */
function getAllItems() {
  if (!_ready) { ensureCatalog(); _ready = true; }
  const rows = db.prepare("SELECT data FROM wardrobe_items ORDER BY rowid").all();
  return Promise.resolve(rows.map((r) => JSON.parse(r.data)));
}

module.exports = {
  initDatabase,
  ensureCatalog,
  getAllItems,
  db
};
