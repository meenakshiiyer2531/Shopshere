import { useState, useCallback } from "react";
import { Routes, Route } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import Footer from "./components/Footer.jsx";
import Toast from "./components/Toast.jsx";
import Home from "./pages/Home.jsx";
import ProductDetail from "./pages/ProductDetail.jsx";
import Cart from "./pages/Cart.jsx";
import Checkout from "./pages/Checkout.jsx";
import Orders from "./pages/Orders.jsx";
import Login from "./pages/Login.jsx";
import Profile from "./pages/Profile.jsx";
import Admin from "./pages/Admin.jsx";
import Supplier from "./pages/Supplier.jsx";
import Delivery from "./pages/Delivery.jsx";
import Wishlist from "./pages/Wishlist.jsx";
import AIAssistant from "./components/AIAssistant.jsx";
import { WishlistProvider } from "./context/WishlistContext.jsx";

export default function App() {
  const [toast, setToast] = useState("");

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  }, []);

  return (
    <WishlistProvider>
      <div className="bf-banner" role="banner">
        <div className="bf-banner-track">
          <span>⚡ BLACK FRIDAY SALE — up to 50% OFF sitewide</span>
          <span>🚚 FREE delivery on orders over ₹4,999</span>
          <span>✨ Ask our AI for the best deals</span>
          <span>⚡ BLACK FRIDAY SALE — up to 50% OFF sitewide</span>
          <span>🚚 FREE delivery on orders over ₹4,999</span>
          <span>✨ Ask our AI for the best deals</span>
        </div>
      </div>
      <Navbar notify={notify} />
      <main className="main">
        <Routes>
          <Route path="/" element={<Home notify={notify} />} />
          <Route path="/product/:id" element={<ProductDetail notify={notify} />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/wishlist" element={<Wishlist notify={notify} />} />
          <Route path="/checkout" element={<Checkout notify={notify} />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/login" element={<Login notify={notify} />} />
          <Route path="/profile" element={<Profile notify={notify} />} />
          <Route path="/admin" element={<Admin notify={notify} />} />
          <Route path="/supplier" element={<Supplier notify={notify} />} />
          <Route path="/delivery" element={<Delivery notify={notify} />} />
        </Routes>
      </main>
      <Footer />
      <Toast message={toast} />
      <AIAssistant notify={notify} />
    </WishlistProvider>
  );
}
