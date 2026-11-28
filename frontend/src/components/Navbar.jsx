import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext.jsx";
import { useWishlist } from "../context/WishlistContext.jsx";

const SEARCHES_KEY = "shopsphere_searches";
const MAX_RECENT = 6;

function loadRecent() {
  try { return JSON.parse(localStorage.getItem(SEARCHES_KEY)) || []; } catch { return []; }
}
function saveSearch(term) {
  const prev = loadRecent().filter((s) => s !== term);
  localStorage.setItem(SEARCHES_KEY, JSON.stringify([term, ...prev].slice(0, MAX_RECENT)));
}
function isAnyoneLoggedIn() {
  return !!(
    sessionStorage.getItem("shopsphere_user_token") ||
    sessionStorage.getItem("shopsphere_supplier_token") ||
    sessionStorage.getItem("shopsphere_delivery_token") ||
    sessionStorage.getItem("shopsphere_admin")
  );
}
function isAdminSession() { return sessionStorage.getItem("shopsphere_admin") === "1"; }
function isBuyerSession() { return !!sessionStorage.getItem("shopsphere_user_token"); }
function isSupplierSession() { return !!sessionStorage.getItem("shopsphere_supplier_token"); }

function getSessionName() {
  if (sessionStorage.getItem("shopsphere_user_token")) {
    return JSON.parse(sessionStorage.getItem("shopsphere_user") || "{}").name || "";
  }
  if (sessionStorage.getItem("shopsphere_supplier_token")) {
    return JSON.parse(sessionStorage.getItem("shopsphere_supplier_user") || "{}").name || "";
  }
  if (sessionStorage.getItem("shopsphere_delivery_token")) {
    return JSON.parse(sessionStorage.getItem("shopsphere_delivery_user") || "{}").name || "";
  }
  if (sessionStorage.getItem("shopsphere_admin")) return "Admin";
  return "";
}

function initials(name = "") {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

export default function Navbar({ notify }) {
  const { count } = useCart();
  const { count: wishCount } = useWishlist();
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState([]);
  const [loggedIn, setLoggedIn] = useState(isAnyoneLoggedIn);
  const [isAdmin, setIsAdmin] = useState(isAdminSession);
  const [isBuyer, setIsBuyer] = useState(isBuyerSession);
  const [isSupplier, setIsSupplier] = useState(isSupplierSession);
  const [sessionName, setSessionName] = useState(getSessionName);
  const inputRef = useRef(null);
  const dropRef = useRef(null);

  useEffect(() => {
    const sync = () => {
      setLoggedIn(isAnyoneLoggedIn());
      setIsAdmin(isAdminSession());
      setIsBuyer(isBuyerSession());
      setIsSupplier(isSupplierSession());
      setSessionName(getSessionName());
    };
    window.addEventListener("storage", sync);
    window.addEventListener("sessionchange", sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("sessionchange", sync); };
  }, []);

  // Close search dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (dropRef.current && !dropRef.current.contains(e.target) && e.target !== inputRef.current) {
        setFocused(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const search = (e) => {
    e.preventDefault();
    const q = term.trim();
    if (q) {
      saveSearch(q);
      navigate(`/?q=${encodeURIComponent(q)}`);
    } else {
      navigate("/");
    }
    setTerm("");
    setFocused(false);
    inputRef.current?.blur();
  };

  const pick = (q) => {
    setTerm(q);
    saveSearch(q);
    navigate(`/?q=${encodeURIComponent(q)}`);
    setFocused(false);
  };

  const onFocus = () => {
    setRecent(loadRecent());
    setFocused(true);
  };

  const filtered = term.trim()
    ? recent.filter((s) => s.toLowerCase().includes(term.toLowerCase()))
    : recent;

  const showDropdown = focused && filtered.length > 0;

  return (
    <header className="az-header">
      <div className="az-top">
        <Link to="/" className="az-logo">
          ShopSphere<span className="az-logo-dot">.in</span>
        </Link>

        <div style={{ position: "relative", flex: 1, maxWidth: "720px" }}>
          <form className="az-search" onSubmit={search} role="search">
            <input
              ref={inputRef}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              onFocus={onFocus}
              placeholder="Search ShopSphere"
              aria-label="Search products"
              autoComplete="off"
            />
            <button className="az-search-btn" type="submit" aria-label="Search">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </button>
          </form>

          {showDropdown && (
            <div ref={dropRef} className="search-dropdown">
              <div className="search-dropdown-label">Recent searches</div>
              {filtered.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="search-dropdown-item"
                  onMouseDown={(e) => { e.preventDefault(); pick(q); }}
                >
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  {q}
                </button>
              ))}
              <button
                type="button"
                className="search-dropdown-clear"
                onMouseDown={(e) => {
                  e.preventDefault();
                  localStorage.removeItem(SEARCHES_KEY);
                  setRecent([]);
                  setFocused(false);
                }}
              >
                Clear history
              </button>
            </div>
          )}
        </div>

        <div className="az-actions">
          {loggedIn ? (
            <>
              <Link to="/profile" className="profile-icon-btn" aria-label="My profile">
                {initials(sessionName)}
              </Link>
              {sessionName && (
                <span className="az-act az-greeting">
                  <span className="az-act-1">Signed in as</span>
                  <span className="az-act-2">{sessionName}</span>
                </span>
              )}
              <Link to="/wishlist" className="az-cart" aria-label="Wishlist">
                <svg viewBox="0 0 24 24" width="26" height="26" fill={wishCount > 0 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
                {wishCount > 0 && <span className="az-cart-count">{wishCount}</span>}
              </Link>
              {isBuyer && (
                <>
                  <Link to="/orders" className="az-act">
                    <span className="az-act-1">Track</span>
                    <span className="az-act-2">Orders</span>
                  </Link>
                  <Link to="/cart" className="az-cart" aria-label="Cart">
                    <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
                      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                    </svg>
                    <span className="az-cart-count">{count}</span>
                    <span className="az-cart-label">Cart</span>
                  </Link>
                </>
              )}
              {!isBuyer && !isAdmin && (
                <Link to={isSupplier ? "/supplier" : "/delivery"} className="az-act">
                  <span className="az-act-1">Track</span>
                  <span className="az-act-2">{isSupplier ? "Orders" : "Deliveries"}</span>
                </Link>
              )}
              {isAdmin && (
                <Link to="/admin" className="az-act">
                  <span className="az-act-1">Admin</span>
                  <span className="az-act-2">Dashboard</span>
                </Link>
              )}
            </>
          ) : (
            <>
              <Link to="/login" className="az-act">
                <span className="az-act-1">Hello, sign in</span>
                <span className="az-act-2">Account & Orders</span>
              </Link>
              <Link to="/supplier" className="az-act">
                <span className="az-act-1">Supplier</span>
                <span className="az-act-2">Login</span>
              </Link>
              <Link to="/delivery" className="az-act">
                <span className="az-act-1">Delivery</span>
                <span className="az-act-2">Login</span>
              </Link>
              <Link to="/admin" className="az-act">
                <span className="az-act-1">Admin</span>
                <span className="az-act-2">Panel</span>
              </Link>
              <Link to="/wishlist" className="az-cart" aria-label="Wishlist">
                <svg viewBox="0 0 24 24" width="26" height="26" fill={wishCount > 0 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
                {wishCount > 0 && <span className="az-cart-count">{wishCount}</span>}
              </Link>
              <Link to="/cart" className="az-cart" aria-label="Cart">
                <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                </svg>
                <span className="az-cart-count">{count}</span>
                <span className="az-cart-label">Cart</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
