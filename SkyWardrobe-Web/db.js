const path = require("path");
const sqlite3 = require("sqlite3").verbose();
const Catalog = require("./www/data/wardrobe-catalog.js");

const dbPath = process.env.DATABASE_PATH || path.join(__dirname, "wardrobe.db");
const db = new sqlite3.Database(dbPath);

function run(sql, params = []) {
  return new Promise((resolve, reject) => db.run(sql, params, (err) => (err ? reject(err) : resolve())));
}
function get(sql, params = []) {
  return new Promise((resolve, reject) => db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row))));
}
function all(sql, params = []) {
  return new Promise((resolve, reject) => db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows))));
}

// Each garment is one row; its full description (temperature band, rain and
// wind ratings, style, colour, drawing) is kept as JSON so the catalogue can
// grow without schema changes. The old `clothing_items` table from before
// 2026-12 is left alone in existing databases but no longer used.
function initDatabase() {
  return run(`
    CREATE TABLE IF NOT EXISTS wardrobe_items (
      id       TEXT PRIMARY KEY,
      category TEXT NOT NULL CHECK (category IN ('top', 'bottom', 'outerwear', 'footwear', 'accessory')),
      data     TEXT NOT NULL
    )
  `);
}

/**
 * Makes sure the database holds the current catalogue. Re-seeds when the
 * catalogue version (stored as SQLite's user_version) is older, or when forced.
 */
async function ensureCatalog({ force = false } = {}) {
  await initDatabase();
  const row = await get("PRAGMA user_version");
  const version = row ? row.user_version : 0;
  if (!force && version >= Catalog.CATALOG_VERSION) return false;

  await run("BEGIN");
  try {
    await run("DELETE FROM wardrobe_items");
    for (const item of Catalog.items) {
      await run("INSERT INTO wardrobe_items (id, category, data) VALUES (?, ?, ?)",
        [item.id, item.category, JSON.stringify(item)]);
    }
    await run(`PRAGMA user_version = ${Number(Catalog.CATALOG_VERSION)}`);
    await run("COMMIT");
  } catch (err) {
    await run("ROLLBACK").catch(() => {});
    throw err;
  }
  return true;
}

let _ready = null;

/** Every garment in the wardrobe, as catalogue objects. */
async function getAllItems() {
  if (!_ready) _ready = ensureCatalog().catch((err) => { _ready = null; throw err; });
  await _ready;
  const rows = await all("SELECT data FROM wardrobe_items ORDER BY rowid");
  return rows.map((r) => JSON.parse(r.data));
}

module.exports = {
  initDatabase,
  ensureCatalog,
  getAllItems,
  db
};
