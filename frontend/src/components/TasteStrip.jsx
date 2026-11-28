import { useEffect, useState } from "react";
import { api } from "../api.js";
import ProductCard from "./ProductCard.jsx";

export default function TasteStrip({ productId, notify }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    api.ai
      .recommend(productId, 4)
      .then((d) => alive && setData(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [productId]);

  if (!data || data.items.length === 0) return null;

  return (
    <section className="taste">
      <div className="taste-head">
        <h2>You may also like</h2>
      </div>
      <div className="grid">
        {data.items.map((p) => (
          <ProductCard key={p.id} product={p} onAdded={(x) => notify?.(`Added "${x.name}" to cart`)} />
        ))}
      </div>
    </section>
  );
}
