import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { api, inr, monogram } from "../api.js";
import { useCart } from "../context/CartContext.jsx";

export default function Cart() {
  const { items, setQty, remove, total, clear } = useCart();
  const [stockMap, setStockMap] = useState({});
  const [stockLoaded, setStockLoaded] = useState(false);

  useEffect(() => {
    if (items.length === 0) return;
    setStockLoaded(false);
    Promise.all(items.map((i) => api.getProduct(i.id)))
      .then((products) => {
        const map = {};
        for (const p of products) if (p) map[p.id] = p.stock;
        setStockMap(map);
        setStockLoaded(true);
      })
      .catch(() => setStockLoaded(true));
  }, [items.map((i) => i.id).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  if (items.length === 0) {
    return (
      <div className="empty">
        <h2>Your cart is empty</h2>
        <p>Looks like you haven’t added anything yet.</p>
        <Link to="/" className="btn btn-primary btn-lg">
          Start shopping
        </Link>
      </div>
    );
  }

  const shipping = total >= 4999 ? 0 : 99;

  return (
    <div className="cart">
      <h1>Your cart</h1>
      <div className="cart-grid">
        <div className="cart-items">
          {items.map((i) => {
            const maxStock = stockLoaded ? (stockMap[i.id] ?? Infinity) : Infinity;
            const atMax = i.qty >= maxStock;
            return (
              <div key={i.id} className="cart-row">
                <div className="cart-thumb" data-cat={i.category}>
                  {i.image_url
                    ? <img src={i.image_url} alt="" className="cart-thumb-img" onError={(e) => e.currentTarget.remove()} />
                    : monogram(i.name)}
                </div>
                <div className="cart-row-info">
                  <h3>{i.name}</h3>
                  <span className="muted">{inr(i.price)} each</span>
                  {atMax && maxStock !== Infinity && (
                    <span className="stock-warn">Only {maxStock} in stock</span>
                  )}
                </div>
                <div className="qty">
                  <button onClick={() => setQty(i.id, i.qty - 1)}>−</button>
                  <span>{i.qty}</span>
                  <button onClick={() => setQty(i.id, i.qty + 1)} disabled={atMax}>+</button>
                </div>
                <div className="cart-row-total">{inr(i.price * i.qty)}</div>
                <button className="remove" onClick={() => remove(i.id)}>✕</button>
              </div>
            );
          })}
          <button className="btn btn-ghost cart-clear" onClick={clear}>
            Clear cart
          </button>
        </div>

        <aside className="summary">
          <h3>Order summary</h3>
          <div className="summary-row">
            <span>Subtotal</span>
            <span>{inr(total)}</span>
          </div>
          <div className="summary-row">
            <span>Shipping</span>
            <span>{shipping === 0 ? "Free" : inr(shipping)}</span>
          </div>
          <div className="summary-row summary-total">
            <span>Total</span>
            <span>{inr(total + shipping)}</span>
          </div>
          <Link to="/checkout" className="btn btn-primary btn-lg btn-block">
            Proceed to checkout
          </Link>
        </aside>
      </div>
    </div>
  );
}
