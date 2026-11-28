/**
 * seed-books-toys.js
 * Adds Books and Toys products (not in dummyjson) using Open Library covers.
 */
require("dotenv").config();
const pool = require("../src/pool");

function makeId() {
  return "p_" + Math.random().toString(36).slice(2, 10);
}

// Open Library cover: https://covers.openlibrary.org/b/isbn/{ISBN}-L.jpg
const BOOKS = [
  { name: "Atomic Habits", price: 599, stock: 120, rating: 4.8, description: "An easy and proven way to build good habits and break bad ones by James Clear.", image_url: "https://covers.openlibrary.org/b/isbn/9780735211292-L.jpg" },
  { name: "The Alchemist", price: 349, stock: 200, rating: 4.7, description: "Paulo Coelho's masterpiece about following your dreams and listening to your heart.", image_url: "https://covers.openlibrary.org/b/isbn/9780062315007-L.jpg" },
  { name: "Rich Dad Poor Dad", price: 449, stock: 150, rating: 4.6, description: "Robert Kiyosaki's personal finance classic about what the rich teach their kids.", image_url: "https://covers.openlibrary.org/b/isbn/9781612680194-L.jpg" },
  { name: "Harry Potter and the Sorcerer's Stone", price: 499, stock: 180, rating: 4.9, description: "J.K. Rowling's magical first book in the beloved Harry Potter series.", image_url: "https://covers.openlibrary.org/b/isbn/9780439708180-L.jpg" },
  { name: "The Psychology of Money", price: 529, stock: 95, rating: 4.7, description: "Morgan Housel on timeless lessons about wealth, greed, and happiness.", image_url: "https://covers.openlibrary.org/b/isbn/9780857197689-L.jpg" },
  { name: "Think and Grow Rich", price: 299, stock: 130, rating: 4.5, description: "Napoleon Hill's classic guide to achieving success and financial independence.", image_url: "https://covers.openlibrary.org/b/isbn/9781585424337-L.jpg" },
  { name: "The 48 Laws of Power", price: 699, stock: 80, rating: 4.4, description: "Robert Greene's definitive guide to the timeless laws of power and strategy.", image_url: "https://covers.openlibrary.org/b/isbn/9780140280197-L.jpg" },
  { name: "Sapiens: A Brief History of Humankind", price: 599, stock: 110, rating: 4.8, description: "Yuval Noah Harari explores the history of our species from the Stone Age to the present.", image_url: "https://covers.openlibrary.org/b/isbn/9780062316097-L.jpg" },
  { name: "Zero to One", price: 499, stock: 70, rating: 4.5, description: "Peter Thiel's notes on startups and how to build the future.", image_url: "https://covers.openlibrary.org/b/isbn/9780804139021-L.jpg" },
  { name: "The Subtle Art of Not Giving a F*ck", price: 449, stock: 160, rating: 4.3, description: "Mark Manson's counterintuitive approach to living a good life.", image_url: "https://covers.openlibrary.org/b/isbn/9780062457714-L.jpg" },
  { name: "To Kill a Mockingbird", price: 379, stock: 90, rating: 4.8, description: "Harper Lee's Pulitzer Prize-winning novel of racial injustice and childhood in Alabama.", image_url: "https://covers.openlibrary.org/b/isbn/9780061743528-L.jpg" },
  { name: "The Lean Startup", price: 549, stock: 65, rating: 4.4, description: "Eric Ries on how continuous innovation creates radically successful businesses.", image_url: "https://covers.openlibrary.org/b/isbn/9780307887894-L.jpg" },
];

const TOYS = [
  { name: "LEGO Classic Brick Box", price: 2499, stock: 45, rating: 4.8, description: "Colourful LEGO classic brick box with 484 pieces for unlimited creative building.", image_url: "https://images.unsplash.com/photo-1587654780291-39c9404d746b?w=400&q=80" },
  { name: "Hot Wheels 20-Car Gift Pack", price: 999, stock: 80, rating: 4.6, description: "20 Hot Wheels die-cast vehicles in exciting styles and liveries for collectors.", image_url: "https://images.unsplash.com/photo-1594736797933-d0501ba2fe65?w=400&q=80" },
  { name: "Rubik's Cube 3×3", price: 399, stock: 200, rating: 4.5, description: "The original 3×3 Rubik's Cube puzzle. 43 quintillion possible combinations.", image_url: "https://images.unsplash.com/photo-1591991731833-b4807cf7c173?w=400&q=80" },
  { name: "Nerf N-Strike Elite Blaster", price: 1799, stock: 55, rating: 4.4, description: "Fires darts up to 27 metres. Includes 12 official Nerf Elite darts.", image_url: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&q=80" },
  { name: "Play-Doh Ultimate Color Collection", price: 1299, stock: 70, rating: 4.7, description: "65 cans of non-toxic Play-Doh modeling compound in 65 vibrant colours.", image_url: "https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=400&q=80" },
  { name: "Monopoly Classic Board Game", price: 1499, stock: 60, rating: 4.6, description: "The classic real estate board game for the whole family. 2–8 players.", image_url: "https://images.unsplash.com/photo-1611996575749-79a3a250f948?w=400&q=80" },
  { name: "Remote Control Racing Car", price: 2199, stock: 40, rating: 4.3, description: "High-speed 1:16 scale RC car with rechargeable battery. Up to 25 km/h.", image_url: "https://images.unsplash.com/photo-1581235720704-06d3acfcb36f?w=400&q=80" },
  { name: "Barbie Dreamhouse", price: 8999, stock: 20, rating: 4.7, description: "3-storey dollhouse with 8 rooms, a working elevator, and 70+ accessories.", image_url: "https://images.unsplash.com/photo-1612528443702-f6741f70a049?w=400&q=80" },
  { name: "Kinetic Sand Beach Kingdom", price: 1799, stock: 50, rating: 4.5, description: "2.27 kg of kinetic sand with mould tools and beach-themed accessories.", image_url: "https://images.unsplash.com/photo-1543579082-dc5a7bfbff5e?w=400&q=80" },
  { name: "UNO Card Game", price: 349, stock: 150, rating: 4.8, description: "The classic UNO card game for 2–10 players. 112 cards with Wild & Draw Four cards.", image_url: "https://images.unsplash.com/photo-1529750090789-4f2e7d0ab1a2?w=400&q=80" },
];

async function run() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    let count = 0;
    for (const b of BOOKS) {
      await client.query(
        `INSERT INTO products (id, name, price, category, stock, rating, review_count, description, image_url)
         VALUES ($1,$2,$3,'Books',$4,$5,0,$6,$7)`,
        [makeId(), b.name, b.price, b.stock, b.rating, b.description, b.image_url]
      );
      count++;
    }
    for (const t of TOYS) {
      await client.query(
        `INSERT INTO products (id, name, price, category, stock, rating, review_count, description, image_url)
         VALUES ($1,$2,$3,'Toys',$4,$5,0,$6,$7)`,
        [makeId(), t.name, t.price, t.stock, t.rating, t.description, t.image_url]
      );
      count++;
    }

    await client.query("COMMIT");
    console.log(`✓ Added ${count} products (12 Books + 10 Toys).`);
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
