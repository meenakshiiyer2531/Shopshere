import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import ProductCard from "../components/ProductCard.jsx";
import GlassBox from "../components/GlassBox.jsx";

const CATEGORIES = ["All", "Electronics", "Fashion", "Home", "Books", "Beauty", "Sports", "Toys", "Grocery"];
const SORT_OPTIONS = [
  { value: "featured",   label: "Featured" },
  { value: "price_asc",  label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "rating",     label: "Top Rated" },
];

function SkeletonCard() {
  return (
    <div className="product-card skeleton-card" aria-hidden="true">
      <div className="skel skel-img" />
      <div className="skel-body">
        <div className="skel skel-line skel-title" />
        <div className="skel skel-line skel-subtitle" />
        <div className="skel skel-line skel-price" />
        <div className="skel skel-btn" />
      </div>
    </div>
  );
}

function StarFilter({ value, onChange }) {
  return (
    <div className="filter-stars-row">
      {[4, 3, 2, 1].map((n) => (
        <button
          key={n}
          className={`filter-star-btn ${value === n ? "active" : ""}`}
          onClick={() => onChange(value === n ? 0 : n)}
        >
          {"★".repeat(n)}{"☆".repeat(5 - n)} &amp; up
        </button>
      ))}
    </div>
  );
}

export default function Home({ notify }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get("category") || "All";
  const q = searchParams.get("q") || "";

  const [products, setProducts]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState("");
  const [ai, setAi]               = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Client-side filter state
  const [sortBy,     setSortBy]     = useState("featured");
  const [maxPrice,   setMaxPrice]   = useState("");
  const [minRating,  setMinRating]  = useState(0);

  useEffect(() => {
    setLoading(true);
    setAi(null);

    if (q) {
      (async () => {
        try {
          const r = await api.ai.ask(q);
          setProducts(r.results);
          setAi({ sql: r.sql });
          setError("");
        } catch {
          try {
            setProducts(await api.listProducts({ q }));
            setError("");
          } catch (e) {
            setError(e.message);
          }
        } finally {
          setLoading(false);
        }
      })();
      return;
    }

    api
      .listProducts({ category })
      .then((data) => { setProducts(data); setError(""); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [category, q]);

  const pickCategory = (c) => {
    const next = new URLSearchParams(searchParams);
    next.delete("q");
    if (c === "All") next.delete("category");
    else next.set("category", c);
    setSearchParams(next);
    setSidebarOpen(false);
  };

  const filtered = useMemo(() => {
    let list = [...products];
    if (maxPrice !== "" && !isNaN(Number(maxPrice))) {
      list = list.filter((p) => p.price <= Number(maxPrice));
    }
    if (minRating > 0) {
      list = list.filter((p) => (p.rating || 0) >= minRating);
    }
    if (sortBy === "price_asc")  list.sort((a, b) => a.price - b.price);
    if (sortBy === "price_desc") list.sort((a, b) => b.price - a.price);
    if (sortBy === "rating")     list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    return list;
  }, [products, maxPrice, minRating, sortBy]);

  const clearFilters = () => { setSortBy("featured"); setMaxPrice(""); setMinRating(0); };
  const hasFilters = sortBy !== "featured" || maxPrice !== "" || minRating > 0;

  let heading = "Today's picks";
  if (q) heading = `Results for "${q}"`;
  else if (category !== "All") heading = category;

  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <div className="hero-free-badge">🚚 Free delivery on orders over ₹4,999</div>
          <h1>
            Great deals, <span className="accent">delivered fast.</span>
          </h1>
          <p>
            Shop electronics, fashion, home, books and more at ShopSphere — or
            just tell our AI what you need. Free delivery on orders over Rs. 4,999.
          </p>
          <a href="#catalog" className="btn btn-primary btn-lg">
            Shop all deals
          </a>
        </div>
        <div className="hero-tiles" aria-hidden="false">
          <button data-cat="Electronics" onClick={() => pickCategory("Electronics")}>Electronics</button>
          <button data-cat="Fashion" onClick={() => pickCategory("Fashion")}>Fashion</button>
          <button data-cat="Home" onClick={() => pickCategory("Home")}>Home</button>
          <button data-cat="Books" onClick={() => pickCategory("Books")}>Books</button>
        </div>
      </section>

      {/* Trust bar */}
      <div className="trust-bar">
        <div className="trust-item"><span className="trust-icon">🔒</span>Secure payments</div>
        <div className="trust-item"><span className="trust-icon">🚚</span>Fast delivery</div>
        <div className="trust-item"><span className="trust-icon">↩️</span>Easy returns</div>
        <div className="trust-item"><span className="trust-icon">🤖</span>AI-powered search</div>
        <div className="trust-item"><span className="trust-icon">⭐</span>Verified reviews</div>
      </div>

      <section id="catalog" className="catalog">
        {/* Mobile filter toggle */}
        <div className="filter-toggle-row">
          <button className="btn btn-ghost btn-sm filter-toggle-btn" onClick={() => setSidebarOpen((o) => !o)}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="12" y1="18" x2="20" y2="18"/>
            </svg>
            Filters {hasFilters && <span className="filter-dot" />}
          </button>
          <div className="catalog-head-inline">
            <h2>{heading}</h2>
            {!loading && !error && <span className="result-note">{filtered.length} items</span>}
          </div>
        </div>

        {q && ai && (
          <div className="ai-search-note">
            <span className="ai-search-badge">✨ AI search</span>
            {sessionStorage.getItem("shopsphere_admin") === "1" && (
              <GlassBox sql={ai.sql} label="See the SQL this search generated" />
            )}
          </div>
        )}

        <div className={`catalog-layout ${sidebarOpen ? "sidebar-open" : ""}`}>
          {/* ---- Left filter sidebar ---- */}
          <aside className="filter-sidebar">
            <div className="filter-sidebar-inner">
              <div className="filter-sidebar-head">
                <span>Filters</span>
                {hasFilters && (
                  <button className="link-btn" style={{ fontSize: "0.78rem" }} onClick={clearFilters}>Clear all</button>
                )}
              </div>

              {/* Categories */}
              <div className="filter-group">
                <div className="filter-group-title">Category</div>
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    className={`filter-cat-btn ${category === c && !q ? "active" : ""}`}
                    onClick={() => pickCategory(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>

              {/* Sort */}
              <div className="filter-group">
                <div className="filter-group-title">Sort by</div>
                {SORT_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    className={`filter-cat-btn ${sortBy === o.value ? "active" : ""}`}
                    onClick={() => setSortBy(o.value)}
                  >
                    {o.label}
                  </button>
                ))}
              </div>

              {/* Price */}
              <div className="filter-group">
                <div className="filter-group-title">Max price (₹)</div>
                <input
                  className="filter-price-input"
                  type="number"
                  placeholder="e.g. 5000"
                  value={maxPrice}
                  min={0}
                  onChange={(e) => setMaxPrice(e.target.value)}
                />
              </div>

              {/* Rating */}
              <div className="filter-group">
                <div className="filter-group-title">Min rating</div>
                <StarFilter value={minRating} onChange={setMinRating} />
              </div>
            </div>
          </aside>

          {/* ---- Product grid ---- */}
          <div className="catalog-main">
            <div className="catalog-head">
              <h2>{heading}</h2>
              {!loading && !error && <span className="result-note">{filtered.length} items</span>}
            </div>

            {loading && (
              <div className="grid">
                {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
              </div>
            )}
            {error && <div className="state state-error">{error}</div>}
            {!loading && !error && filtered.length === 0 && (
              <div className="state">No products match your filters. Try adjusting them.</div>
            )}

            <div className="grid">
              {filtered.map((p, i) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  style={{ animationDelay: `${Math.min(i, 11) * 60}ms` }}
                  onAdded={(prod) => notify(`Added "${prod.name}" to cart`)}
                />
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
