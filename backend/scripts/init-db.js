/**
 * init-db.js — create the Neon Postgres schema and seed it with products.
 *
 * Run with:  npm run db:init   (from the backend folder)
 *
 * Safe to re-run: tables are created IF NOT EXISTS and products are only
 * seeded when the table is empty, so existing data/orders are preserved.
 */
require("dotenv").config();
const pool = require("../src/pool");
const bcrypt = require("bcrypt");
const SALT_ROUNDS = 10;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS products (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    price       INTEGER NOT NULL,
    category    TEXT NOT NULL,
    stock       INTEGER NOT NULL DEFAULT 0,
    rating      NUMERIC(2,1) NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS orders (
    id        TEXT PRIMARY KEY,
    items     JSONB NOT NULL,
    customer  JSONB NOT NULL,
    total     INTEGER NOT NULL,
    status    TEXT NOT NULL DEFAULT 'Confirmed',
    date      TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- ---- AI layer objects ----

  -- F5 Shop-by-Vibe: a generated full-text column over the product's text,
  -- indexed with GIN for fast ranked search.
  ALTER TABLE products
    ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
      to_tsvector('english',
        coalesce(name,'') || ' ' || coalesce(category,'') || ' ' || coalesce(description,''))
    ) STORED;

  CREATE INDEX IF NOT EXISTS products_search_idx
    ON products USING GIN (search_vector);

  -- Audit + analytics trail for every AI interaction (powers admin insights).
  CREATE TABLE IF NOT EXISTS ai_query_log (
    id            BIGSERIAL PRIMARY KEY,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    feature       TEXT NOT NULL,
    nl_text       TEXT,
    intent        JSONB,
    generated_sql TEXT,
    result_count  INTEGER,
    engine        TEXT
  );

  -- Customer-care tickets raised by the AI support assistant. A ticket may be
  -- linked to an order (refund/return/track) or stand alone (general query).
  CREATE TABLE IF NOT EXISTS support_ticket (
    id            BIGSERIAL PRIMARY KEY,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    order_id      TEXT REFERENCES orders(id) ON DELETE SET NULL,
    topic         TEXT NOT NULL,
    message       TEXT,
    resolution    TEXT,
    status        TEXT NOT NULL DEFAULT 'Open',
    refund_amount INTEGER
  );

  -- ---- Supplier & Delivery layer ----

  -- Registered supplier and delivery accounts.
  CREATE TABLE IF NOT EXISTS users (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    email      TEXT UNIQUE NOT NULL,
    password   TEXT NOT NULL,
    role       TEXT NOT NULL,
    status     TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- Supplier application queue; approved ones become users rows.
  CREATE TABLE IF NOT EXISTS supplier_applications (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL,
    business_name TEXT NOT NULL,
    reason        TEXT,
    status        TEXT NOT NULL DEFAULT 'pending',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- Product image URL
  ALTER TABLE products
    ADD COLUMN IF NOT EXISTS image_url TEXT;

  -- Link each product to its supplying user.
  ALTER TABLE products
    ADD COLUMN IF NOT EXISTS supplier_id TEXT REFERENCES users(id) ON DELETE SET NULL;

  -- Link each order to its assigned delivery person + track progress.
  ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS delivery_person_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS delivery_status TEXT NOT NULL DEFAULT 'Pending';

  -- Extended buyer profile fields.
  ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT;

  -- Review count column on products for fast listing (no JOIN needed).
  ALTER TABLE products
    ADD COLUMN IF NOT EXISTS review_count INTEGER NOT NULL DEFAULT 0;

  -- One review per buyer per product.
  CREATE TABLE IF NOT EXISTS reviews (
    id          BIGSERIAL PRIMARY KEY,
    product_id  TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
    rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    body        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (product_id, user_id)
  );

  -- ---- Normalization: 3NF tables ----

  -- Buyer address book (supports multiple saved addresses per user).
  CREATE TABLE IF NOT EXISTS addresses (
    id         BIGSERIAL PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label      TEXT,
    door_no    TEXT,
    street     TEXT,
    area       TEXT,
    district   TEXT,
    state      TEXT,
    pincode    TEXT,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- Normalised order line items (extracted from orders.items JSONB).
  -- product_id uses RESTRICT so we can't accidentally delete an ordered product.
  CREATE TABLE IF NOT EXISTS order_items (
    id         BIGSERIAL PRIMARY KEY,
    order_id   TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES products(id) ON DELETE RESTRICT,
    name       TEXT NOT NULL,
    qty        INTEGER NOT NULL CHECK (qty > 0),
    price      INTEGER NOT NULL CHECK (price >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- Razorpay payment record (one per order).
  CREATE TABLE IF NOT EXISTS payments (
    id                   BIGSERIAL PRIMARY KEY,
    order_id             TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    razorpay_order_id    TEXT,
    razorpay_payment_id  TEXT,
    amount               INTEGER NOT NULL CHECK (amount >= 0),
    currency             TEXT NOT NULL DEFAULT 'INR',
    status               TEXT NOT NULL DEFAULT 'captured',
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- ---- CHECK constraints (idempotent via DO blocks) ----

  DO $$ BEGIN
    ALTER TABLE products ADD CONSTRAINT chk_products_price CHECK (price  > 0);
  EXCEPTION WHEN duplicate_object THEN NULL; END; $$;

  DO $$ BEGIN
    ALTER TABLE products ADD CONSTRAINT chk_products_stock CHECK (stock >= 0);
  EXCEPTION WHEN duplicate_object THEN NULL; END; $$;

  DO $$ BEGIN
    ALTER TABLE orders ADD CONSTRAINT chk_orders_status CHECK (status IN (
      'Confirmed','Processing','Shipped','Delivered','Cancelled'
    ));
  EXCEPTION WHEN duplicate_object THEN NULL; END; $$;

  DO $$ BEGIN
    ALTER TABLE orders ADD CONSTRAINT chk_orders_dstatus CHECK (delivery_status IN (
      'Pending','Assigned','Picked Up','Out for Delivery','Delivered','Cancelled'
    ));
  EXCEPTION WHEN duplicate_object THEN NULL; END; $$;

  DO $$ BEGIN
    ALTER TABLE users ADD CONSTRAINT chk_users_role CHECK (role IN ('buyer','supplier','delivery'));
  EXCEPTION WHEN duplicate_object THEN NULL; END; $$;

  DO $$ BEGIN
    ALTER TABLE supplier_applications ADD CONSTRAINT chk_app_status CHECK (status IN ('pending','approved','rejected'));
  EXCEPTION WHEN duplicate_object THEN NULL; END; $$;

  -- ---- Indexes ----

  CREATE INDEX IF NOT EXISTS idx_orders_customer_email
    ON orders ((customer->>'email'));

  CREATE INDEX IF NOT EXISTS idx_orders_delivery_person_id
    ON orders (delivery_person_id);

  CREATE INDEX IF NOT EXISTS idx_products_supplier_id
    ON products (supplier_id);

  CREATE INDEX IF NOT EXISTS idx_products_category
    ON products (category);

  CREATE INDEX IF NOT EXISTS idx_order_items_order_id
    ON order_items (order_id);

  CREATE INDEX IF NOT EXISTS idx_order_items_product_id
    ON order_items (product_id);

  CREATE INDEX IF NOT EXISTS idx_payments_order_id
    ON payments (order_id);

  CREATE INDEX IF NOT EXISTS idx_addresses_user_id
    ON addresses (user_id);

  CREATE INDEX IF NOT EXISTS idx_users_role
    ON users (role);

  -- ---- Trigger: auto-sync product rating on review change ----

  CREATE OR REPLACE FUNCTION sync_product_rating()
  RETURNS TRIGGER LANGUAGE plpgsql AS $$
  DECLARE v_pid TEXT;
  BEGIN
    v_pid := COALESCE(NEW.product_id, OLD.product_id);
    UPDATE products SET
      rating       = COALESCE((SELECT ROUND(AVG(rating)::numeric,1) FROM reviews WHERE product_id = v_pid), 0),
      review_count = (SELECT COUNT(*) FROM reviews WHERE product_id = v_pid)
    WHERE id = v_pid;
    RETURN NULL;
  END;
  $$;

  DROP TRIGGER IF EXISTS trg_product_rating ON reviews;
  CREATE TRIGGER trg_product_rating
    AFTER INSERT OR UPDATE OR DELETE ON reviews
    FOR EACH ROW EXECUTE FUNCTION sync_product_rating();

  -- ---- Stored procedures ----

  -- place_order: atomic stock-check + order insert + order_items + payment.
  -- Called by payment/verify after signature is confirmed.
  -- Returns the new order id as TEXT.
  CREATE OR REPLACE FUNCTION place_order(
    p_items    JSONB,
    p_customer JSONB,
    p_total    INTEGER,
    p_payment  JSONB
  ) RETURNS TEXT LANGUAGE plpgsql AS $$
  DECLARE
    v_order_id TEXT;
    v_elem     JSONB;
    v_pid      TEXT;
    v_qty      INTEGER;
    v_stock    INTEGER;
  BEGIN
    -- Lock every product row in a consistent order (by id) to avoid deadlocks
    FOR v_elem IN
      SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'id'
    LOOP
      v_pid  := v_elem->>'id';
      v_qty  := (v_elem->>'qty')::INTEGER;

      SELECT stock INTO v_stock
      FROM products WHERE id = v_pid FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Product % not found', v_pid;
      END IF;
      IF v_stock < v_qty THEN
        RAISE EXCEPTION 'Insufficient stock for product %', v_pid
          USING HINT = 'stock_error';
      END IF;
    END LOOP;

    -- Generate order id using same makeId-style prefix
    v_order_id := 'o_' || lower(substring(md5(random()::text || clock_timestamp()::text) FROM 1 FOR 8));

    INSERT INTO orders (id, items, customer, total, status, delivery_status, date)
    VALUES (v_order_id, p_items, p_customer, p_total, 'Confirmed', 'Pending', NOW());

    -- Normalised line items + stock decrement
    FOR v_elem IN SELECT value FROM jsonb_array_elements(p_items)
    LOOP
      v_pid := v_elem->>'id';
      v_qty := (v_elem->>'qty')::INTEGER;

      INSERT INTO order_items (order_id, product_id, name, qty, price)
      VALUES (
        v_order_id, v_pid,
        v_elem->>'name',
        v_qty,
        (v_elem->>'price')::INTEGER
      );

      UPDATE products SET stock = stock - v_qty WHERE id = v_pid;
    END LOOP;

    -- Payment record (optional — only when Razorpay data supplied)
    IF p_payment IS NOT NULL AND p_payment->>'razorpayPaymentId' IS NOT NULL THEN
      INSERT INTO payments (order_id, razorpay_order_id, razorpay_payment_id, amount, currency)
      VALUES (
        v_order_id,
        p_payment->>'razorpayOrderId',
        p_payment->>'razorpayPaymentId',
        p_total,
        COALESCE(p_payment->>'currency', 'INR')
      );
    END IF;

    RETURN v_order_id;
  END;
  $$;

  -- cancel_order_safe: atomic status update + stock restore.
  -- Raises an exception if the order cannot be cancelled.
  CREATE OR REPLACE FUNCTION cancel_order_safe(p_order_id TEXT, p_user_email TEXT)
  RETURNS BOOLEAN LANGUAGE plpgsql AS $$
  DECLARE
    v_order RECORD;
    v_item  RECORD;
  BEGIN
    SELECT id, status, delivery_status, items, customer
    INTO v_order
    FROM orders WHERE id = p_order_id FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Order % not found', p_order_id;
    END IF;

    -- Buyer ownership check (admin passes NULL to skip)
    IF p_user_email IS NOT NULL AND v_order.customer->>'email' != p_user_email THEN
      RAISE EXCEPTION 'Order does not belong to this user';
    END IF;

    IF v_order.status = 'Cancelled' THEN
      RAISE EXCEPTION 'Order is already cancelled';
    END IF;

    IF v_order.status = 'Delivered' OR v_order.delivery_status = 'Delivered' THEN
      RAISE EXCEPTION 'Cannot cancel a delivered order';
    END IF;

    IF v_order.delivery_status NOT IN ('Pending', 'Assigned') THEN
      RAISE EXCEPTION 'Cannot cancel: order is already being delivered (status: %)', v_order.delivery_status;
    END IF;

    UPDATE orders
    SET status = 'Cancelled', delivery_status = 'Cancelled'
    WHERE id = p_order_id;

    -- Restore stock from normalised order_items (preferred)
    FOR v_item IN SELECT product_id, qty FROM order_items WHERE order_id = p_order_id
    LOOP
      UPDATE products SET stock = stock + v_item.qty WHERE id = v_item.product_id;
    END LOOP;

    -- Fallback: restore from JSONB for legacy orders with no order_items rows
    IF NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = p_order_id) THEN
      FOR v_item IN
        SELECT (elem->>'id') AS product_id, (elem->>'qty')::INTEGER AS qty
        FROM jsonb_array_elements(v_order.items) AS elem
      LOOP
        UPDATE products SET stock = stock + v_item.qty WHERE id = v_item.product_id;
      END LOOP;
    END IF;

    RETURN TRUE;
  END;
  $$;

  -- approve_supplier_app: atomically marks application approved and creates user.
  -- Caller must pass a pre-hashed password.
  CREATE OR REPLACE FUNCTION approve_supplier_app(
    p_app_id        TEXT,
    p_user_id       TEXT,
    p_password_hash TEXT
  ) RETURNS TEXT LANGUAGE plpgsql AS $$
  DECLARE
    v_app RECORD;
  BEGIN
    SELECT id, name, email, status INTO v_app
    FROM supplier_applications WHERE id = p_app_id FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Application % not found', p_app_id;
    END IF;

    IF v_app.status != 'pending' THEN
      RAISE EXCEPTION 'Application % is not pending (current: %)', p_app_id, v_app.status;
    END IF;

    UPDATE supplier_applications SET status = 'approved' WHERE id = p_app_id;

    INSERT INTO users (id, name, email, password, role, status)
    VALUES (p_user_id, v_app.name, v_app.email, p_password_hash, 'supplier', 'active')
    ON CONFLICT (email) DO NOTHING;

    RETURN p_user_id;
  END;
  $$;
`;

const PRODUCTS = [
  ["Aurora Wireless Headphones", 8999, "Electronics", 24, 4.7, "Immersive over-ear headphones with active noise cancellation, 40-hour battery life, and plush memory-foam ear cushions."],
  ["Nebula Smart Watch", 12499, "Electronics", 15, 4.5, "AMOLED always-on display, heart-rate and SpO2 tracking, 7-day battery, and 100+ sport modes."],
  ["Pixel Pro Mirrorless Camera", 64999, "Electronics", 8, 4.9, "24MP APS-C sensor, 4K60 video, in-body stabilisation, and a compact weather-sealed body."],
  ["Sonic Bluetooth Speaker", 3499, "Electronics", 38, 4.4, "360° room-filling sound, 20-hour playtime, IPX7 waterproofing, and USB-C fast charging."],
  ["Vortex Mechanical Keyboard", 6299, "Electronics", 27, 4.6, "Hot-swappable switches, per-key RGB, aluminium frame, and a satisfying tactile typing feel."],
  ["Quantum 4K Streaming Stick", 3999, "Electronics", 44, 4.3, "Stream in 4K HDR with a voice remote, Wi-Fi 6, and instant access to every major app."],
  ["Cloudstep Running Shoes", 4599, "Fashion", 40, 4.4, "Ultra-light knit uppers with responsive foam midsole for all-day comfort and long runs."],
  ["Heritage Leather Backpack", 5999, "Fashion", 22, 4.6, "Full-grain leather, padded 15-inch laptop sleeve, and antique brass hardware built to last."],
  ["Meridian Aviator Sunglasses", 2499, "Fashion", 55, 4.2, "Polarised UV400 lenses with a lightweight titanium frame and a scratch-resistant coating."],
  ["Terra Merino Wool Sweater", 3899, "Fashion", 31, 4.5, "Breathable, temperature-regulating merino knit in a relaxed modern fit for every season."],
  ["Cascade Waterproof Jacket", 6799, "Fashion", 19, 4.7, "3-layer shell with taped seams, pit-zip venting, and a packable hood for unpredictable weather."],
  ["Ember Ceramic Pour-Over Set", 3299, "Home", 30, 4.8, "Hand-glazed ceramic dripper and server with a reusable stainless filter for the perfect brew."],
  ["Lumen Smart Desk Lamp", 3799, "Home", 18, 4.3, "Tunable warm-to-cool light, wireless charging base, and touch dimming with memory presets."],
  ["Verdant Indoor Plant Trio", 1899, "Home", 47, 4.5, "A curated set of low-maintenance air-purifying plants in matte stoneware pots."],
  ["Nordic Linen Duvet Set", 5499, "Home", 26, 4.6, "Stonewashed pure-linen duvet cover and pillowcases that get softer with every wash."],
  ["Cast Iron Chef's Skillet", 2999, "Home", 34, 4.8, "Pre-seasoned 12-inch cast iron pan for searing, baking and everything in between."],
  ["The Art of Clean Code", 1299, "Books", 60, 4.9, "A modern guide to writing readable, maintainable software with practical real-world examples."],
  ["Atlas of the Cosmos", 2199, "Books", 33, 4.7, "A stunning hardcover journey through galaxies, nebulae and the frontiers of astronomy."],
  ["Mindful Mornings Journal", 899, "Books", 75, 4.4, "A guided 90-day journal with prompts for gratitude, focus and intentional living."],
  ["Foundations of Databases", 1799, "Books", 41, 4.6, "A clear, example-driven introduction to relational design, SQL and query optimisation."],
  ["The Midnight Library", 999, "Books", 52, 4.5, "A moving novel about the infinite lives we could have lived, and the one we choose."],
];

function makeId(prefix) {
  return prefix + Math.random().toString(36).slice(2, 8);
}

// 3 imgix crop params supported by Unsplash CDN — produce visually different tiles from the same photo
const CROP_PARAMS = [
  'w=400&h=400&fit=crop&crop=entropy&auto=format',
  'w=400&h=400&fit=crop&crop=center&auto=format',
  'w=400&h=400&fit=crop&crop=edges&auto=format',
];

// FNV-1a hash → deterministic non-negative int (used to pick photo + crop per product)
function nameHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

// Ordered rules: first match wins. match(name, category) → bool.
// ids: Unsplash photo IDs; pickImage picks one per product via its DB id hash.
const IMAGE_RULES = [
  // ---- Electronics ----
  { match: (n) => /headphone|over.ear/i.test(n),              ids: ['1505740420928-5e560c06d30e', '1484704849700-f032a568e944'] },
  { match: (n) => /earbud|true wireless|in.ear/i.test(n),    ids: ['1590658411978-0b4699c1f73e'] },
  { match: (n) => /watch|smartwatch/i.test(n),               ids: ['1523275335684-37898b6baf30', '1434682881908-b43d0467b798'] },
  { match: (n) => /camera|mirrorless|dslr/i.test(n),         ids: ['1516035069371-29a1b244cc32'] },
  { match: (n) => /speaker|soundbar/i.test(n),               ids: ['1608043152269-423dbba4e7e1'] },
  { match: (n) => /keyboard/i.test(n),                       ids: ['1587829741301-dc798b83add3'] },
  { match: (n) => /streaming|tv stick|fire stick/i.test(n),  ids: ['1593359677879-a4bb92f829d1'] },
  { match: (n) => /laptop|notebook/i.test(n),                ids: ['1496181133206-80ce9b88a853'] },
  { match: (n) => /phone|smartphone|mobile/i.test(n),        ids: ['1511707171634-5f897ff02aa9'] },
  { match: (n) => /tablet|ipad/i.test(n),                    ids: ['1544244015-0df4b3ef8b65'] },
  // ---- Fashion ----
  { match: (n) => /boot/i.test(n),                           ids: ['1543163521-1bf539c55dd2'] },
  { match: (n) => /shoe|sneaker|trainer|running/i.test(n),   ids: ['1542291026-7eec264c27ff', '1595950653106-bda19f0cb035'] },
  { match: (n) => /backpack|bag|handbag|tote|purse|wallet/i.test(n), ids: ['1553062407-98eeb64c6a62'] },
  { match: (n) => /sunglass|aviator|polarised|eyewear/i.test(n), ids: ['1572635196237-14b3f281503f'] },
  { match: (n) => /sweater|wool|knit|merino|pullover/i.test(n), ids: ['1434389677669-e08b4cac3105'] },
  { match: (n) => /jacket|coat|parka|hoodie|windbreaker/i.test(n), ids: ['1591047139829-d91aecb6caea'] },
  { match: (n) => /dress|shirt|top|kurta|saree|lehenga|blouse/i.test(n), ids: ['1515372604703-d6fe476ec20f'] },
  { match: (n) => /jeans|pant|trouser|shorts|legging/i.test(n), ids: ['1542060748-f17dd9ccbe4a'] },
  // ---- Beauty ----
  { match: (n) => /perfume|eau de parfum|fragrance|cologne/i.test(n), ids: ['1541343672885-9be56236302a', '1544697524-66f4f96be6d1'] },
  { match: (n) => /serum|vitamin c|retinol|face oil/i.test(n), ids: ['1611930022428-a8b8d31c7f97'] },
  { match: (n) => /moisturis|face cream|day cream|night cream/i.test(n), ids: ['1556228578-8c89e6adf883'] },
  { match: (n) => /face wash|cleanser|gentle wash/i.test(n), ids: ['1526045431048-f857369baa9c'] },
  { match: (n) => /face mask|clay mask|sheet mask/i.test(n), ids: ['1596655804-adf5de6b3002'] },
  { match: (n) => /shampoo|conditioner|hair oil|argan|hair mask/i.test(n), ids: ['1522337360429-a1d7c6e4c2a4'] },
  { match: (n) => /lipstick|lip balm|lip gloss/i.test(n),    ids: ['1522335789203-aabd1fc54bc9'] },
  { match: (n) => /sunscreen|spf|sun protection/i.test(n),   ids: ['1596462502278-27bfdc6b3773'] },
  { match: (n) => /beard|grooming|razor|shaving/i.test(n),   ids: ['1621605815171-d04e5b9e3c64'] },
  // ---- Home ----
  { match: (n, c) => /coffee|pour.over|espresso|moka|french press/i.test(n) && c === "Home", ids: ['1495474472287-4d71bcdd2085', '1509042239860-f550ce710b93', '1461023058943-07fcbe16d735'] },
  { match: (n) => /lamp|desk light|table light/i.test(n),    ids: ['1507003211169-0a1dd7228f2d'] },
  { match: (n) => /plant|succulent|cactus|bonsai/i.test(n),  ids: ['1416879595882-3373a0480b5b'] },
  { match: (n) => /duvet|bedding|pillow|linen|blanket|quilt|bed sheet/i.test(n), ids: ['1611269154421-4e27233ac5c7'] },
  { match: (n) => /skillet|pan|cookware|pot|wok|cast iron/i.test(n), ids: ['1584568694244-14fbdf83bd30'] },
  { match: (n) => /candle|wax melt|aroma/i.test(n),          ids: ['1555164783-88b4f7773f21'] },
  { match: (n) => /knife|cutting board|chopper/i.test(n),    ids: ['1452251889946-15b4f4b6c5cf'] },
  { match: (n) => /towel|bath robe/i.test(n),                ids: ['1540518614-9a76fd1bb7c0'] },
  // ---- Sports ----
  { match: (n) => /yoga|meditation mat/i.test(n),            ids: ['1544367654-eda07a2ffa1e'] },
  { match: (n) => /gym|fitness|dumbbell|weight|kettlebell|resistance/i.test(n), ids: ['1526506118085-60ce8714f8c4'] },
  { match: (n) => /cycl|bicycle|bike|helmet/i.test(n),       ids: ['1546961342-ea5f42bdf638'] },
  { match: (n) => /swim|pool|aqua/i.test(n),                 ids: ['1530549387789-4c059992fcd4'] },
  { match: (n) => /cricket|bat.*ball|ball.*bat/i.test(n),    ids: ['1540747913346-19e346e17df7'] },
  { match: (n) => /football|soccer|futsal/i.test(n),         ids: ['1431324155629-787b96238d84'] },
  { match: (n) => /tennis|badminton|racket|squash/i.test(n), ids: ['1551698618-1dfef2c31634'] },
  // ---- Grocery ----
  { match: (n) => /tea|chai|herbal/i.test(n),                ids: ['1544787219-7f47ccb76574'] },
  { match: (n) => /coffee/i.test(n),                         ids: ['1495474472287-4d71bcdd2085', '1509042239860-f550ce710b93', '1461023058943-07fcbe16d735'] },
  { match: (n) => /spice|masala|turmeric|pepper|cumin|coriander/i.test(n), ids: ['1596040033229-a537d8db3568'] },
  { match: (n) => /rice|dal|grain|lentil|wheat|flour|oats|quinoa/i.test(n), ids: ['1586201375761-83865001e31c'] },
  { match: (n) => /almond|cashew|walnut|peanut|dry fruit|pistachio|raisin/i.test(n), ids: ['1536304993831-5c7daebb19cb'] },
  { match: (n) => /snack|chips|biscuit|cookie|cracker|chocolate|granola|protein bar/i.test(n), ids: ['1553787434-aec793a4d1b2'] },
  { match: (n) => /honey|jam|pickle|sauce|spread/i.test(n),  ids: ['1587049352851-8d4be89bc536'] },
  { match: (n) => /oil|ghee|butter|coconut|olive/i.test(n),  ids: ['1474979172253-25c2ef80cf20'] },
  // ---- Toys ----
  { match: (n) => /lego|brick|building block|construction set/i.test(n), ids: ['1587654780291-39c9404d58f6'] },
  { match: (n) => /puzzle|jigsaw|board game|chess|monopoly/i.test(n), ids: ['1611996015347-4f4a9e6e0ac1'] },
  { match: (n) => /remote control|rc car|drone|radio control/i.test(n), ids: ['1546960360-fdea82de5f49'] },
  { match: (n) => /doll|stuffed|plush|teddy|action figure/i.test(n), ids: ['1573155993873-bbe15a2afcb4'] },
  // ---- Books ----
  { match: (n) => /programming|clean code|software|pragmatic|architect/i.test(n), ids: ['1532012197267-da84d127e765'] },
  { match: (n) => /cosmos|space|astronomy|atlas of the cosmos/i.test(n), ids: ['1446776811953-b23d57bd21aa'] },
  { match: (n) => /habit|mindful|morning|journal|gratitude|self.help|deep work|ikigai|atomic/i.test(n), ids: ['1517842645767-c639042777db'] },
  { match: (n) => /database|foundation|sql|algorithm|data.intensive/i.test(n), ids: ['1551033406-611cf9a28f67'] },
  { match: (n) => /novel|fiction|library|midnight library|sapiens|alchemist|dune|educated|silent patient|psychology|money/i.test(n), ids: ['1512820790803-83ca734da794', '1507842217343-583bb7270b66'] },
];

// Arrays of verified photo IDs per category — used when no keyword rule matches
const CATEGORY_DEFAULTS = {
  Electronics: ['1518770660439-4636190af475', '1496181133206-80ce9b88a853', '1587829741301-dc798b83add3', '1593359677879-a4bb92f829d1'],
  Fashion:     ['1467043153537-a4fba2cd39ef', '1515372604703-d6fe476ec20f', '1542060748-f17dd9ccbe4a'],
  Beauty:      ['1596462502278-27bfdc6b3773', '1522335789203-aabd1fc54bc9', '1611930022428-a8b8d31c7f97'],
  Home:        ['1484101584729-33dfe4c24d3b', '1555164783-88b4f7773f21', '1507003211169-0a1dd7228f2d'],
  Sports:      ['1517637382994-af5d1e96cc93', '1526506118085-60ce8714f8c4', '1544367654-eda07a2ffa1e'],
  Grocery:     ['1542838132-92c53300491e', '1596040033229-a537d8db3568', '1536304993831-5c7daebb19cb', '1587049352851-8d4be89bc536'],
  Toys:        ['1558618666-fcd25c85cd64', '1587654780291-39c9404d58f6', '1611996015347-4f4a9e6e0ac1'],
  Books:       ['1456513080510-7bf3a84b82f8', '1532012197267-da84d127e765', '1517842645767-c639042777db', '1512820790803-83ca734da794'],
};

function pickImage(name, category, productId) {
  const h = nameHash(productId || name);
  for (const rule of IMAGE_RULES) {
    if (rule.match(name, category)) {
      const id = rule.ids[h % rule.ids.length];
      const crop = CROP_PARAMS[(h >> 2) % CROP_PARAMS.length];
      return `https://images.unsplash.com/photo-${id}?${crop}`;
    }
  }
  const catIds = CATEGORY_DEFAULTS[category] || ['1518770660439-4636190af475'];
  const id = catIds[h % catIds.length];
  const crop = CROP_PARAMS[(h >> 2) % CROP_PARAMS.length];
  return `https://images.unsplash.com/photo-${id}?${crop}`;
}

async function main() {
  console.log("Creating schema…");
  await pool.query(SCHEMA);

  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM products");
  if (rows[0].n > 0) {
    console.log(`Products table already has ${rows[0].n} rows — skipping seed.`);
  } else {
    console.log(`Seeding ${PRODUCTS.length} products…`);
    for (const [name, price, category, stock, rating, description] of PRODUCTS) {
      await pool.query(
        `INSERT INTO products (id, name, price, category, stock, rating, description)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [makeId("p"), name, price, category, stock, rating, description]
      );
    }
    console.log("Seed complete.");
  }

  // Update products with NULL, non-Unsplash, or old Unsplash (pre-crop-param) image URLs
  const { rows: toUpdate } = await pool.query(
    `SELECT id, name, category FROM products
     WHERE image_url IS NULL
        OR image_url LIKE '%picsum%'
        OR (image_url LIKE 'https://images.unsplash.com%' AND image_url NOT LIKE '%&crop=%')`
  );
  if (toUpdate.length > 0) {
    console.log(`Updating images for ${toUpdate.length} product(s)…`);
    for (const { id, name, category } of toUpdate) {
      await pool.query("UPDATE products SET image_url = $1 WHERE id = $2", [pickImage(name, category, id), id]);
    }
    console.log("Images updated.");
  }

  console.log("Done.");
}

// ---- Test accounts -------------------------------------------------------
// Buyers    → sign in at /login
// Suppliers → sign in at /supplier
// Delivery  → sign in at /delivery
// --------------------------------------------------------------------------
const TEST_USERS = [
  { name: "Priya Sharma",      email: "priya@buyer.com",      password: "buyer123",    role: "buyer",
    phone: "9876543210", address: JSON.stringify({ doorNo: "14B", street: "Gandhi Road", area: "T. Nagar", district: "Chennai", state: "Tamil Nadu", pincode: "600017" }) },
  { name: "Ravi Kumar",        email: "ravi@buyer.com",       password: "buyer123",    role: "buyer",
    phone: "9123456780", address: JSON.stringify({ doorNo: "22", street: "Anna Salai", area: "Teynampet", district: "Chennai", state: "Tamil Nadu", pincode: "600018" }) },
  // easy demo accounts — full, realistic profiles
  { name: "Aarav Mehta",       email: "buyer@gmail.com",      password: "1234",        role: "buyer",
    phone: "9811122233", address: JSON.stringify({ doorNo: "7C", street: "MG Road", area: "Indiranagar", district: "Bengaluru", state: "Karnataka", pincode: "560038" }) },
  { name: "TechVision Store",  email: "tech@supplier.com",    password: "supplier123", role: "supplier", phone: "9000011111" },
  { name: "FashionHub India",  email: "fashion@supplier.com", password: "supplier123", role: "supplier", phone: "9000022222" },
  { name: "Urban Threads Co.", email: "supplier@gmail.com",   password: "1234",        role: "supplier",
    phone: "9820044556", address: JSON.stringify({ doorNo: "3rd Flr", street: "Linking Road", area: "Bandra West", district: "Mumbai", state: "Maharashtra", pincode: "400050" }) },
  { name: "Karthik R",        email: "karthik@delivery.com", password: "delivery123", role: "delivery", phone: "9111100001" },
  { name: "Meena S",          email: "meena@delivery.com",   password: "delivery123", role: "delivery", phone: "9111100002" },
  { name: "Rohit Verma",       email: "delivery@gmail.com",   password: "1234",        role: "delivery",
    phone: "9830066778", address: JSON.stringify({ doorNo: "41", street: "Park Street", area: "Maidan", district: "Kolkata", state: "West Bengal", pincode: "700016" }) },
];

async function seedUsers() {
  // Re-hash any existing plain-text passwords (bcrypt hashes start with $2b$)
  const { rows: plain } = await pool.query(
    "SELECT id, password FROM users WHERE password NOT LIKE '$2b$%'"
  );
  if (plain.length > 0) {
    console.log(`Re-hashing ${plain.length} plain-text password(s)…`);
    for (const row of plain) {
      const hashed = await bcrypt.hash(row.password, SALT_ROUNDS);
      await pool.query("UPDATE users SET password = $1 WHERE id = $2", [hashed, row.id]);
    }
  }

  // Seed test accounts (skips emails already present)
  let seeded = 0;
  for (const u of TEST_USERS) {
    const { rows } = await pool.query("SELECT id FROM users WHERE email = $1", [u.email]);
    if (rows.length > 0) continue;
    const hashed = await bcrypt.hash(u.password, SALT_ROUNDS);
    await pool.query(
      `INSERT INTO users (id, name, email, password, role, phone, address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [makeId("u"), u.name, u.email, hashed, u.role, u.phone || null, u.address || null]
    );
    seeded++;
  }
  if (seeded > 0) console.log(`Seeded ${seeded} test user(s).`);
  else console.log("Test users already present — skipping.");
  await pool.end();
}

main().then(seedUsers).catch((err) => {
  console.error("DB init failed:", err.message);
  process.exit(1);
});
