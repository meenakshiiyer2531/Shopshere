/**
 * backup-db.js — portable logical backup of the ShopSphere database.
 *
 * Usage:  npm run db:backup
 * Writes: backups/shopsphere-YYYYMMDD-HHMMSS.json  (every table's rows)
 *
 * Pure Node + pg (no external pg_dump needed), so it runs locally or in CI.
 * Schema lives in init-db.js (version-controlled); this captures the DATA.
 * Neon additionally provides continuous point-in-time restore from its console.
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pool = require("../src/pool");

// FK-safe order (parents first) — used by the restore script too.
const TABLES = [
  "users", "products", "orders", "order_items", "payments",
  "reviews", "addresses", "supplier_applications", "ai_query_log", "support_ticket",
];

async function main() {
  if (!process.env.DATABASE_URL) { console.error("DATABASE_URL is not set."); process.exit(1); }
  const dir = path.join(__dirname, "..", "backups");
  fs.mkdirSync(dir, { recursive: true });

  const snapshot = { takenAt: new Date().toISOString(), tables: {} };
  for (const t of TABLES) {
    try {
      const { rows } = await pool.query(`SELECT * FROM ${t}`);
      snapshot.tables[t] = rows;
      console.log(`  ${t.padEnd(22)} ${rows.length} rows`);
    } catch (e) {
      console.warn(`  ${t.padEnd(22)} skipped (${e.message})`);
    }
  }

  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15);
  const out = path.join(dir, `shopsphere-${stamp}.json`);
  fs.writeFileSync(out, JSON.stringify(snapshot, null, 0));
  const kb = (fs.statSync(out).size / 1024).toFixed(1);
  console.log(`\nBackup written: ${out} (${kb} KB)`);
  await pool.end();
}

main().catch((e) => { console.error("Backup failed:", e.message); process.exit(1); });
