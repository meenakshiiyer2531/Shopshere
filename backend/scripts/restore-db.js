/**
 * restore-db.js — restore a JSON snapshot produced by backup-db.js.
 *
 * Usage:  npm run db:restore -- backups/shopsphere-YYYYMMDD-HHMMSS.json
 *
 * Ensures the schema exists (run `npm run db:init` first on an empty DB), then
 * re-inserts each table's rows in FK-safe order. Existing rows with the same
 * primary key are skipped (ON CONFLICT DO NOTHING), so it is safe to re-run.
 */
require("dotenv").config();
const fs = require("fs");
const pool = require("../src/pool");

const TABLES = [
  "users", "products", "orders", "order_items", "payments",
  "reviews", "addresses", "supplier_applications", "ai_query_log", "support_ticket",
];

async function insertRow(table, row) {
  const cols = Object.keys(row);
  const vals = cols.map((c) => row[c]);
  const ph = cols.map((_, i) => `$${i + 1}`).join(", ");
  await pool.query(
    `INSERT INTO ${table} (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${ph}) ON CONFLICT DO NOTHING`,
    vals
  );
}

async function main() {
  const file = process.argv[2];
  if (!process.env.DATABASE_URL) { console.error("DATABASE_URL is not set."); process.exit(1); }
  if (!file || !fs.existsSync(file)) {
    console.error("Pass a snapshot: npm run db:restore -- backups/<file>.json");
    process.exit(1);
  }
  const snap = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const t of TABLES) {
    const rows = snap.tables?.[t] || [];
    let n = 0;
    for (const row of rows) { await insertRow(t, row); n++; }
    console.log(`  ${t.padEnd(22)} restored ${n} rows`);
  }
  console.log(`\nRestore complete from ${file}`);
  await pool.end();
}

main().catch((e) => { console.error("Restore failed:", e.message); process.exit(1); });
