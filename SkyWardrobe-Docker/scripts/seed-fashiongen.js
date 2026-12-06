// Seeds the wardrobe database from the catalogue (www/data/wardrobe-catalog.js),
// replacing whatever garments it held. The server also does this by itself
// whenever the catalogue's version goes up, so running this by hand is only
// needed to reset a database.
const { ensureCatalog, db } = require("../db");
const Catalog = require("../www/data/wardrobe-catalog.js");

console.log(`Seeding the wardrobe with ${Catalog.items.length} garments (catalogue v${Catalog.CATALOG_VERSION})...`);

Promise.resolve(ensureCatalog({ force: true }))
  .then(() => {
    console.log("Database seeded successfully!");
    db.close();
    process.exit(0);
  })
  .catch((err) => {
    console.error("Seeding failed:", err.message);
    process.exit(1);
  });
