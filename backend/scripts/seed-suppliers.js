/**
 * seed-suppliers.js
 * Creates one supplier account per product category and links every product
 * to its category supplier.
 */
require("dotenv").config();
const pool = require("../src/pool");
const bcrypt = require("bcrypt");

const SALT = 10;
const PASSWORD = "123456";

const SUPPLIERS = [
  { category: "Electronics", name: "TechVision Electronics",   email: "electronics@shopsphere.in" },
  { category: "Fashion",     name: "TrendSet Fashion House",   email: "fashion@shopsphere.in"     },
  { category: "Home",        name: "HomeNest Interiors",       email: "home@shopsphere.in"        },
  { category: "Beauty",      name: "GlowUp Beauty Co.",        email: "beauty@shopsphere.in"      },
  { category: "Sports",      name: "ProGear Sports",           email: "sports@shopsphere.in"      },
  { category: "Grocery",     name: "FreshMart Grocers",        email: "grocery@shopsphere.in"     },
  { category: "Books",       name: "PageTurner Books",         email: "books@shopsphere.in"       },
  { category: "Toys",        name: "FunWorld Toys",            email: "toys@shopsphere.in"        },
];

function makeId() {
  return "u_" + Math.random().toString(36).slice(2, 10);
}

async function run() {
  const hash = await bcrypt.hash(PASSWORD, SALT);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    for (const s of SUPPLIERS) {
      // Upsert supplier (skip if email already exists)
      const existing = await client.query("SELECT id FROM users WHERE email = $1", [s.email]);
      let supplierId;

      if (existing.rows.length) {
        supplierId = existing.rows[0].id;
        // Update name/password in case they changed
        await client.query(
          "UPDATE users SET name=$1, password=$2 WHERE id=$3",
          [s.name, hash, supplierId]
        );
        console.log(`  ↺  updated  ${s.email}`);
      } else {
        supplierId = makeId();
        await client.query(
          `INSERT INTO users (id, name, email, password, role, status)
           VALUES ($1,$2,$3,$4,'supplier','active')`,
          [supplierId, s.name, s.email, hash]
        );
        console.log(`  ✓  created  ${s.email}`);
      }

      // Assign all products in this category to this supplier
      const { rowCount } = await client.query(
        "UPDATE products SET supplier_id = $1 WHERE category = $2",
        [supplierId, s.category]
      );
      console.log(`     → linked ${rowCount} ${s.category} products`);
    }

    await client.query("COMMIT");
    console.log("\n✓ Done. All suppliers created and products linked.");
    console.log("\nCredentials (all share password: 123456):");
    SUPPLIERS.forEach(s => console.log(`  ${s.category.padEnd(12)} ${s.email}`));
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error:", err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

run();
