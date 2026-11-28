/**
 * seed-products.js
 * Fetches all products from dummyjson.com and replaces the products table.
 * Run: node scripts/seed-products.js
 */
require("dotenv").config();
const pool = require("../src/pool");

const INR_RATE = 84; // 1 USD → ₹84

const CAT_MAP = {
  beauty: "Beauty",
  fragrances: "Beauty",
  skincare: "Beauty",
  "eye-shadow": "Beauty",
  "face-powder": "Beauty",
  "lipstick": "Beauty",
  "nail-polish": "Beauty",
  "perfumes": "Beauty",
  furniture: "Home",
  "home-decoration": "Home",
  "kitchen-accessories": "Home",
  lighting: "Home",
  "room-decor": "Home",
  groceries: "Grocery",
  laptops: "Electronics",
  smartphones: "Electronics",
  tablets: "Electronics",
  "mobile-accessories": "Electronics",
  "computer-accessories": "Electronics",
  "audio": "Electronics",
  "cameras": "Electronics",
  "mens-shirts": "Fashion",
  "mens-shoes": "Fashion",
  "mens-watches": "Fashion",
  "womens-bags": "Fashion",
  "womens-dresses": "Fashion",
  "womens-jewellery": "Fashion",
  "womens-shoes": "Fashion",
  "womens-watches": "Fashion",
  tops: "Fashion",
  sunglasses: "Fashion",
  jewelry: "Fashion",
  accessories: "Fashion",
  "sports-accessories": "Sports",
  sports: "Sports",
  automotive: "Sports",
  motorcycle: "Sports",
  vehicle: "Sports",
  books: "Books",
  toys: "Toys",
};

function mapCat(raw) {
  return CAT_MAP[raw?.toLowerCase()] || "Home";
}

function makeId() {
  return "p_" + Math.random().toString(36).slice(2, 10);
}

async function fetchAll() {
  const all = [];
  let skip = 0;
  const limit = 100;
  while (true) {
    const url = `https://dummyjson.com/products?limit=${limit}&skip=${skip}&select=title,price,category,stock,rating,description,thumbnail`;
    const res = await fetch(url);
    const data = await res.json();
    all.push(...data.products);
    if (all.length >= data.total) break;
    skip += limit;
  }
  return all;
}

async function run() {
  console.log("Fetching products from dummyjson.com…");
  const raw = await fetchAll();
  console.log(`Fetched ${raw.length} products.`);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Clear reviews (FK) then products
    await client.query("DELETE FROM reviews");
    await client.query("DELETE FROM products");
    console.log("Cleared existing products and reviews.");

    // Insert new products
    let count = 0;
    for (const p of raw) {
      const id = makeId();
      const name = p.title;
      const price = Math.round(p.price * INR_RATE);
      const category = mapCat(p.category);
      const stock = p.stock ?? 50;
      const rating = parseFloat((p.rating || 0).toFixed(1));
      const description = p.description || "";
      const image_url = p.thumbnail || null;

      await client.query(
        `INSERT INTO products (id, name, price, category, stock, rating, review_count, description, image_url)
         VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8)`,
        [id, name, price, category, stock, rating, description, image_url]
      );
      count++;
    }

    await client.query("COMMIT");
    console.log(`✓ Inserted ${count} products.`);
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
