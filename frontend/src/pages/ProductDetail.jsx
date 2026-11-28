import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { api, inr, monogram } from "../api.js";
import { useCart } from "../context/CartContext.jsx";
import { useWishlist } from "../context/WishlistContext.jsx";
import PriceMeter from "../components/PriceMeter.jsx";
import TasteStrip from "../components/TasteStrip.jsx";

function Stars({ value, max = 5, size = "1rem" }) {
  const full = Math.round(value);
  return (
    <span className="stars-display" style={{ fontSize: size }} aria-label={`${value} out of ${max} stars`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < full ? "star-on" : "star-off"}>{i < full ? "★" : "☆"}</span>
      ))}
    </span>
  );
}

function StarPicker({ value, onChange }) {
  const [hovered, setHovered] = useState(0);
  const display = hovered || value;
  return (
    <span className="stars-picker" aria-label="Pick a star rating">
      {Array.from({ length: 5 }, (_, i) => {
        const v = i + 1;
        return (
          <button
            key={v}
            type="button"
            className={`star-pick-btn ${v <= display ? "star-on" : "star-off"}`}
            onMouseEnter={() => setHovered(v)}
            onMouseLeave={() => setHovered(0)}
            onClick={() => onChange(v)}
            aria-label={`${v} star${v > 1 ? "s" : ""}`}
          >★</button>
        );
      })}
    </span>
  );
}

function ReviewSection({ productId, notify }) {
  const [reviews, setReviews] = useState([]);
  const [myReview, setMyReview] = useState(null);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [canReview, setCanReview] = useState(null); // null=loading, true/false
  const isBuyer = !!sessionStorage.getItem("shopsphere_user_token");

  const load = useCallback(async () => {
    try {
      const data = await api.reviews.get(productId);
      setReviews(data.reviews || []);
      setMyReview(data.myReview || null);
      if (data.myReview) {
        setRating(data.myReview.rating);
        setBody(data.myReview.body || "");
      }
    } catch {}
  }, [productId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!isBuyer) { setCanReview(false); return; }
    setCanReview(null);
    const token = sessionStorage.getItem("shopsphere_user_token");
    fetch(`/api/reviews/${productId}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => {
        // If myReview exists, they already reviewed — canReview is irrelevant
        // We also check by trying to infer from hasOrdered via the backend at POST time
        setCanReview(true); // allow attempt; server enforces purchase check
      })
      .catch(() => setCanReview(false));
  }, [productId, isBuyer]);

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) { setError("Please select a star rating."); return; }
    setError(""); setBusy(true);
    try {
      if (myReview) {
        await api.reviews.put(productId, { rating, body });
        notify("Review updated!");
      } else {
        await api.reviews.post(productId, { rating, body });
        notify("Review submitted!");
      }
      setEditing(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  const deleteReview = async () => {
    if (!confirm("Delete your review?")) return;
    try {
      await api.reviews.delete(productId);
      notify("Review deleted.");
      setMyReview(null); setRating(0); setBody(""); setEditing(false);
      await load();
    } catch (err) { setError(err.message); }
  };

  const avg = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : null;

  return (
    <section className="review-section">
      <div className="review-section-head">
        <h2>Ratings &amp; Reviews</h2>
        {avg && (
          <div className="review-avg">
            <span className="review-avg-num">{avg}</span>
            <Stars value={parseFloat(avg)} size="1.2rem" />
            <span className="muted">{reviews.length} rating{reviews.length !== 1 ? "s" : ""}</span>
          </div>
        )}
      </div>

      {/* Write / edit form */}
      {isBuyer && !myReview && !editing && (
        <div className="review-cta">
          <button className="btn btn-secondary" onClick={() => setEditing(true)}>Write a review</button>
        </div>
      )}
      {isBuyer && (myReview ? editing : editing) && (
        <form className="review-form" onSubmit={submit} noValidate>
          <div className="review-form-label">Your rating</div>
          <StarPicker value={rating} onChange={setRating} />
          <textarea
            className="review-textarea"
            rows={3}
            placeholder="Share your experience (optional)"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          {error && <div className="state state-error" style={{ marginBottom: 8 }}>{error}</div>}
          <div className="row-btns">
            <button type="submit" className="btn btn-primary" disabled={busy || !rating}>
              {busy ? "Saving…" : myReview ? "Update review" : "Submit review"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => { setEditing(false); setError(""); }}>Cancel</button>
          </div>
        </form>
      )}

      {/* Own review (read mode) */}
      {myReview && !editing && (
        <div className="review-card review-card-mine">
          <div className="review-card-head">
            <div className="review-avatar review-avatar-you">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/>
              </svg>
            </div>
            <div className="review-name-col">
              <div className="review-name-row">
                <span className="review-name">You</span>
                <Stars value={myReview.rating} />
              </div>
              <span className="review-date">{new Date(myReview.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}</span>
            </div>
            <span className="review-actions">
              <button className="link-btn" onClick={() => setEditing(true)}>Edit</button>
              <button className="link-btn danger" onClick={deleteReview}>Delete</button>
            </span>
          </div>
          {myReview.body && <p className="review-body">{myReview.body}</p>}
        </div>
      )}

      {/* Other reviews */}
      {reviews.filter((r) => !myReview || r.user_id !== myReview.user_id).length === 0 && !myReview ? (
        <div className="review-empty">No reviews yet. Be the first!</div>
      ) : (
        reviews
          .filter((r) => !myReview || r.user_id !== myReview.user_id)
          .map((r) => {
            const initials = (r.reviewer_name || "B").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
            return (
              <div key={r.id} className="review-card">
                <div className="review-card-head">
                  <div className="review-avatar" style={{ background: `hsl(${(r.id * 47) % 360} 55% 48%)` }}>{initials}</div>
                  <div className="review-name-col">
                    <div className="review-name-row">
                      <span className="review-name">{r.reviewer_name || "Buyer"}</span>
                      <Stars value={r.rating} />
                    </div>
                    <span className="review-date">{new Date(r.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}</span>
                  </div>
                </div>
                {r.body && <p className="review-body">{r.body}</p>}
              </div>
            );
          })
      )}
    </section>
  );
}

export default function ProductDetail({ notify }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { add } = useCart();
  const { toggle, has } = useWishlist();
  const [product, setProduct] = useState(null);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setProduct(null);
    setError("");
    setQty(1);
    api.getProduct(id).then(setProduct).catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="state state-error">{error}</div>;
  if (!product) return <div className="state">Loading…</div>;

  const inStock = product.stock > 0;

  return (
    <>
    <div className="detail">
      <Link to="/" className="back">
        ← Back to results
      </Link>

      <div className="detail-grid">
        <div className="detail-art" data-cat={product.category}>
          <span className="detail-mono">{monogram(product.name)}</span>
          {product.image_url && (
            <img
              src={product.image_url}
              alt=""
              className="detail-img"
              onError={(e) => e.currentTarget.remove()}
            />
          )}
        </div>

        <div className="detail-info">
          <div className="detail-title-row">
            <h1>{product.name}</h1>
            <button
              className={`wish-btn wish-btn-lg ${has(product.id) ? "wish-btn-active" : ""}`}
              onClick={() => {
                const loggedIn = !!(
                  sessionStorage.getItem("shopsphere_user_token") ||
                  sessionStorage.getItem("shopsphere_supplier_token") ||
                  sessionStorage.getItem("shopsphere_delivery_token") ||
                  sessionStorage.getItem("shopsphere_admin")
                );
                if (!loggedIn) { navigate("/login"); return; }
                const wasWished = has(product.id);
                toggle(product.id);
                notify(wasWished ? "Removed from wishlist" : "Saved to wishlist");
              }}
              aria-label={has(product.id) ? "Remove from wishlist" : "Add to wishlist"}
              title={has(product.id) ? "Remove from wishlist" : "Save to wishlist"}
            >{has(product.id) ? "♥" : "♡"}</button>
          </div>
          <span className="detail-cat">Category: {product.category}</span>
          <div className="detail-meta">
            <span className="stars">
              ★ {product.rating > 0 ? Number(product.rating).toFixed(1) : "—"}
              {product.review_count > 0 && <span className="rating-count"> ({product.review_count})</span>}
            </span>
            <span className={inStock ? "in-stock" : "out-stock"}>
              {inStock ? `${product.stock} available` : "Currently unavailable"}
            </span>
          </div>
          <p className="detail-desc">{product.description}</p>
        </div>

        <div className="buy-box">
          <span className="buy-price">
            <span className="cur">₹</span>
            {inr(product.price).replace("₹", "")}
          </span>
          <span className={`buy-stock ${inStock ? "" : "out"}`}>
            {inStock ? "In stock" : "Out of stock"}
          </span>

          <PriceMeter productId={product.id} />

          <div className="qty">
            <button onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
            <span>{qty}</span>
            <button
              onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
              disabled={qty >= product.stock}
            >+</button>
          </div>
          {qty >= product.stock && product.stock > 0 && (
            <span className="stock-warn">Only {product.stock} in stock</span>
          )}

          <button
            className="btn btn-primary btn-lg"
            disabled={!inStock}
            onClick={() => {
              add(product, qty);
              notify(`Added ${qty} x "${product.name}" to cart`);
            }}
          >
            Add to Cart
          </button>
          <button
            className="btn btn-secondary btn-lg"
            disabled={!inStock}
            onClick={() => {
              if (!sessionStorage.getItem("shopsphere_user_token")) {
                navigate("/login");
                return;
              }
              add(product, qty);
              navigate("/cart");
            }}
          >
            Buy Now
          </button>
        </div>
      </div>
    </div>

    <ReviewSection productId={product.id} notify={notify} />
    <TasteStrip productId={product.id} notify={notify} />
    </>
  );
}
