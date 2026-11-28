import { Link, useNavigate } from "react-router-dom";
import { inr, monogram, saleInfo } from "../api.js";
import { useCart } from "../context/CartContext.jsx";
import { useWishlist } from "../context/WishlistContext.jsx";

export default function ProductCard({ product, onAdded, style }) {
  const { add } = useCart();
  const { toggle, has } = useWishlist();
  const navigate = useNavigate();
  const wished = has(product.id);
  const sale = saleInfo(product);

  const handleAdd = (e) => {
    e.preventDefault();
    add(product);
    onAdded?.(product);
  };

  const handleWish = (e) => {
    e.preventDefault();
    const loggedIn = !!(
      sessionStorage.getItem("shopsphere_user_token") ||
      sessionStorage.getItem("shopsphere_supplier_token") ||
      sessionStorage.getItem("shopsphere_delivery_token") ||
      sessionStorage.getItem("shopsphere_admin")
    );
    if (!loggedIn) { navigate("/login"); return; }
    toggle(product.id);
  };

  const price = inr(product.price);

  return (
    <Link to={`/product/${product.id}`} className="card card-animate" style={style}>
      <div className="card-art" data-cat={product.category}>
        <span className="sale-badge">{sale.pct}% OFF</span>
        {!product.image_url && (
          <span className="card-mono">{monogram(product.name)}</span>
        )}
        {product.image_url && (
          <img
            src={product.image_url}
            alt=""
            className="card-img"
            onError={(e) => e.currentTarget.remove()}
          />
        )}
        <button
          className={`wish-btn ${wished ? "wish-btn-active" : ""}`}
          onClick={handleWish}
          aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
          title={wished ? "Remove from wishlist" : "Save to wishlist"}
        >{wished ? "♥" : "♡"}</button>
      </div>
      <div className="card-body">
        <h3 className="card-title">{product.name}</h3>
        <div className="card-meta">
          <span className="stars">★ {product.rating > 0 ? Number(product.rating).toFixed(1) : "—"}</span>
          <span className="rating-count">
            {product.review_count > 0 ? `(${product.review_count})` : (product.stock > 0 ? "In stock" : "Unavailable")}
          </span>
        </div>
        <div className="card-foot">
          <span className="price">
            <span className="cur">₹</span>
            {price.replace("₹", "")}
            <span className="price-mrp">{inr(sale.mrp)}</span>
          </span>
          <button
            className="btn btn-add"
            onClick={handleAdd}
            disabled={product.stock <= 0}
          >
            Add to Cart
          </button>
        </div>
      </div>
    </Link>
  );
}
