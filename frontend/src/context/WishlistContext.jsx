import { createContext, useContext, useEffect, useState } from "react";

const WishlistContext = createContext(null);

function getStorageKey() {
  if (sessionStorage.getItem("shopsphere_user_token")) {
    const u = JSON.parse(sessionStorage.getItem("shopsphere_user") || "{}");
    return `shopsphere_wishlist_${u.id || "buyer"}`;
  }
  if (sessionStorage.getItem("shopsphere_supplier_token")) {
    const u = JSON.parse(sessionStorage.getItem("shopsphere_supplier_user") || "{}");
    return `shopsphere_wishlist_${u.id || "supplier"}`;
  }
  if (sessionStorage.getItem("shopsphere_delivery_token")) {
    const u = JSON.parse(sessionStorage.getItem("shopsphere_delivery_user") || "{}");
    return `shopsphere_wishlist_${u.id || "delivery"}`;
  }
  if (sessionStorage.getItem("shopsphere_admin")) {
    return "shopsphere_wishlist_admin";
  }
  return "shopsphere_wishlist_guest";
}

function loadIds(key) {
  try { return new Set(JSON.parse(localStorage.getItem(key)) || []); }
  catch { return new Set(); }
}

export function WishlistProvider({ children }) {
  const [storageKey, setStorageKey] = useState(getStorageKey);
  const [ids, setIds] = useState(() => loadIds(getStorageKey()));

  // When the logged-in user changes, switch to their wishlist
  useEffect(() => {
    const sync = () => {
      const newKey = getStorageKey();
      setStorageKey(newKey);
      setIds(loadIds(newKey));
    };
    window.addEventListener("sessionchange", sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("sessionchange", sync); window.removeEventListener("storage", sync); };
  }, []);

  // Persist to the current user's key whenever ids change
  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify([...ids]));
  }, [ids, storageKey]);

  const toggle = (productId) =>
    setIds((prev) => {
      const next = new Set(prev);
      next.has(productId) ? next.delete(productId) : next.add(productId);
      return next;
    });

  const has = (productId) => ids.has(productId);
  const count = ids.size;

  return (
    <WishlistContext.Provider value={{ ids, toggle, has, count }}>
      {children}
    </WishlistContext.Provider>
  );
}

export const useWishlist = () => useContext(WishlistContext);
