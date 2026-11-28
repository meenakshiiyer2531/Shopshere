import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, inr, monogram } from "../api.js";
import { useWishlist } from "../context/WishlistContext.jsx";
import { useCart } from "../context/CartContext.jsx";

export default function Wishlist({ notify }) {
  const { ids, toggle } = useWishlist();
  const { add } = useCart();
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loggedIn = !!(
      sessionStorage.getItem("shopsphere_user_token") ||
      sessionStorage.getItem("shopsphere_supplier_token") ||
      sessionStorage.getItem("shopsphere_delivery_token") ||
      sessionStorage.getItem("shopsphere_admin")
    );
    if (!loggedIn) { navigate("/login", { replace: true }); return; }
    if (ids.size === 0) { setProducts([]); setLoading(false); return; }
    setLoading(true);
    api.listProducts()
      .then((all) => setProducts(all.filter((p) => ids.has(p.id))))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [ids, navigate]);

  if (loading) return <div className="state">Loading…</div>;

  if (products.length === 0)
    return (
      <div className="empty">
        <h2>Your wishlist is empty</h2>
        <p>Tap the ♡ on any product to save it here.</p>
        <Link to="/" className="btn btn-primary" style={{ marginTop: 16 }}>Browse products</Link>
      </div>
    );

  return (
    <div className="wishlist-page">
      <h1 className="wishlist-heading">My Wishlist <span className="tab-count">{products.length}</span></h1>
      <div className="grid">
        {products.map((p) => (
          <div key={p.id} className="wishlist-card-wrap">
            <Link to={`/product/${p.id}`} className="card">
              <div className="card-art" data-cat={p.category}>
                <span className="card-mono">{monogram(p.name)}</span>
                {p.image_url && (
                  <img src={p.image_url} alt="" className="card-img" onError={(e) => e.currentTarget.remove()} />
                )}
                <span className="card-tag">{p.category}</span>
              </div>
              <div className="card-body">
                <h3 className="card-title">{p.name}</h3>
                <div className="card-meta">
                  <span className="stars">★ {p.rating > 0 ? Number(p.rating).toFixed(1) : "—"}</span>
                  <span className="rating-count">{p.review_count > 0 ? `(${p.review_count})` : (p.stock > 0 ? "In stock" : "Unavailable")}</span>
                </div>
                <div className="card-foot">
                  <span className="price"><span className="cur">₹</span>{inr(p.price).replace("₹", "")}</span>
                  <button
                    className="btn btn-add"
                    onClick={(e) => { e.preventDefault(); add(p); notify?.(`Added "${p.name}" to cart`); }}
                    disabled={p.stock <= 0}
                  >Add to Cart</button>
                </div>
              </div>
            </Link>
            <button
              className="wish-btn wish-btn-active"
              onClick={() => { toggle(p.id); notify?.(`Removed from wishlist`); }}
              aria-label="Remove from wishlist"
              title="Remove from wishlist"
            >♥</button>
          </div>
        ))}
      </div>
    </div>
  );
}
