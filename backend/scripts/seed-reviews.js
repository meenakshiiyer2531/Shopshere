/**
 * seed-reviews.js
 * Inserts sample reviews directly into the DB (bypasses the "must have ordered" API check).
 * Run: npm run db:seed-reviews
 */
require("dotenv").config({ path: "../neon-storage.env" });
const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// Real buyer IDs from the database
const BUYERS = {
  priya:  "umro9zb",
  ravi:   "ue2tlj9",
  demo:   "ub771ia",
  mercy:  "b8d28b5d-72f7-4743-b776-c44a5a44c5dd",
};

// Reviews: [product_id, user_id, rating, body]
const REVIEWS = [
  // Electric Stove
  ["p_0ceo8oeo", BUYERS.priya, 5, "Excellent stove! Heats up super fast and the build quality is really sturdy. Been using it daily for 3 months — no complaints at all. Great value for money."],
  ["p_0ceo8oeo", BUYERS.ravi,  4, "Good product overall. Uniform heating and easy to clean. Delivery was quick too. Knocked one star because the knob feels a bit plasticky."],
  ["p_0ceo8oeo", BUYERS.demo,  5, "Perfect for our hostel kitchen. Compact, efficient, and looks great on the counter. Would definitely recommend to anyone looking for a reliable stove."],

  // Samsung Galaxy Tab S8 Plus
  ["p_nxdach4f", BUYERS.ravi,  5, "Absolutely love this tablet! The AMOLED display is stunning — colours are vivid and sharp. The S-Pen makes note-taking a breeze. Best purchase this year."],
  ["p_nxdach4f", BUYERS.priya, 4, "Very good tablet for the price. Performance is smooth, battery lasts all day. Only minor gripe is it gets slightly warm during gaming sessions."],
  ["p_nxdach4f", BUYERS.mercy, 5, "Perfect replacement for my laptop. I use it for college work, streaming, and sketching — handles everything beautifully. ShopSphere delivery was really fast!"],

  // Apple MacBook Pro 14
  ["p_i5ud8i52", BUYERS.demo,  5, "Worth every rupee. The M-series chip is insanely fast — compiles code in seconds. Battery easily lasts 12+ hours. The display is cinema-quality. Highly recommend."],
  ["p_i5ud8i52", BUYERS.priya, 5, "My go-to work machine now. Blazing performance, dead-silent fan, gorgeous Liquid Retina display. Build quality is premium as expected from Apple. No regrets!"],
  ["p_i5ud8i52", BUYERS.ravi,  4, "Great laptop, no doubt. Bit pricey but the performance justifies it. The keyboard feel is excellent. MagSafe charging is a nice touch. Missing a few ports though."],

  // Apple AirPods
  ["p_exth2fjo", BUYERS.mercy, 5, "Best wireless earbuds I've ever used. Pairing is instant, sound quality is crisp, and they fit perfectly. The case charges them so quickly too!"],
  ["p_exth2fjo", BUYERS.ravi,  4, "Very comfortable to wear for long hours. Call quality is excellent — people say my voice sounds very clear. Battery life could be a bit better but overall great."],
  ["p_exth2fjo", BUYERS.demo,  5, "Seamless pairing with my iPhone. The sound isolation is surprisingly good for open-ear buds. Totally worth the price. Got it delivered in 2 days from ShopSphere."],

  // AirPods Max
  ["p_p3c7sir8", BUYERS.priya, 5, "These are absolutely premium. The ANC is the best I've ever tried — complete silence on a noisy metro. Sound stage is wide and detailed. The aluminum build feels luxurious."],
  ["p_p3c7sir8", BUYERS.demo,  4, "Incredible sound quality. A bit heavy for extended use but you get used to it. The digital crown is a clever control. Very happy with the purchase."],

  // Apple Watch Series 4
  ["p_2ejz3i8w", BUYERS.ravi,  5, "Love tracking my workouts with this watch! Heart rate monitoring is accurate, notifications are crisp, and the fall detection gives my parents peace of mind. Great smartwatch."],
  ["p_2ejz3i8w", BUYERS.mercy, 4, "Very useful for daily health tracking. Looks elegant and pairs smoothly with iPhone. Battery lasts about a day and a half with normal use. Satisfied with the buy."],

  // Beats Flex
  ["p_rapx9r9u", BUYERS.demo,  4, "Great earphones for the price! Sound is punchy with nice bass. The magnetic earbuds are super convenient. Comfortable to wear during runs. Good value."],
  ["p_rapx9r9u", BUYERS.priya, 3, "Decent quality but nothing exceptional. Sound is okay, build feels a bit cheap for the price. The USB-C charging is nice though. Would look at other options at this price point."],

  // iPhone Charger
  ["p_4ie68kop", BUYERS.mercy, 5, "Genuine Apple charger — fast, reliable, and cable quality is solid. Many cheap fakes out there so getting the real thing from ShopSphere was reassuring."],
  ["p_4ie68kop", BUYERS.ravi,  4, "Works perfectly fine. Charges quickly and no overheating issues. Good packaging and fast delivery. Does exactly what a charger should do."],
];

async function run() {
  let inserted = 0;
  let skipped  = 0;

  for (const [productId, userId, rating, body] of REVIEWS) {
    try {
      await pool.query(
        `INSERT INTO reviews (product_id, user_id, rating, body)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (product_id, user_id) DO NOTHING`,
        [productId, userId, rating, body]
      );
      inserted++;
    } catch (err) {
      console.warn(`  Skipped (${productId}, ${userId}): ${err.message}`);
      skipped++;
    }
  }

  // Recompute rating + review_count for each affected product
  const productIds = [...new Set(REVIEWS.map((r) => r[0]))];
  for (const id of productIds) {
    await pool.query(
      `UPDATE products SET
         rating       = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews WHERE product_id = $1), 0),
         review_count = (SELECT COUNT(*) FROM reviews WHERE product_id = $1)
       WHERE id = $1`,
      [id]
    );
  }

  console.log(`\nDone — ${inserted} reviews inserted, ${skipped} skipped (already exist).`);
  console.log(`Ratings updated for ${productIds.length} products.`);
  await pool.end();
}

run().catch((e) => { console.error(e); process.exit(1); });
