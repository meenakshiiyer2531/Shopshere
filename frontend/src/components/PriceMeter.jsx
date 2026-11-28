import { useEffect, useState } from "react";
import { api, inr } from "../api.js";

export default function PriceMeter({ productId }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let alive = true;
    api.ai
      .priceMeter(productId)
      .then((d) => alive && setData(d))
      .catch(() => alive && setErr(true));
    return () => { alive = false; };
  }, [productId]);

  if (err || !data) return null;

  const span = Math.max(1, data.max - data.min);
  const pos = Math.min(100, Math.max(0, ((data.price - data.min) / span) * 100));
  const verdict =
    data.cheaperThanPct >= 60 ? "Great price"
    : data.cheaperThanPct >= 35 ? "Fair price"
    : "Premium price";

  return (
    <div className="pricemeter">
      <div className="pricemeter-head">
        <span className={`pm-badge pm-${verdict.split(" ")[0].toLowerCase()}`}>{verdict}</span>
        <span className="pm-claim">
          Cheaper than <strong>{data.cheaperThanPct}%</strong> of {data.category}
        </span>
      </div>

      <div className="pm-track">
        <div className="pm-fill" style={{ width: `${pos}%` }} />
        <div className="pm-dot" style={{ left: `${pos}%` }} />
      </div>
      <div className="pm-scale">
        <span>low {inr(data.min)}</span>
        <span>avg {inr(data.avg)}</span>
        <span>high {inr(data.max)}</span>
      </div>
      <span className="pm-based-on">Based on {data.count} {data.category} products</span>
    </div>
  );
}
