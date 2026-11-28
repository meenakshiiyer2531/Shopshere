import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, inr, monogram } from "../api.js";
import { useCart } from "../context/CartContext.jsx";
import GlassBox from "./GlassBox.jsx";

/**
 * AIAssistant — ShopSphere's single conversational AI chatbot.
 *
 * Besides shopping/search, it runs two guided, human-style customer-care
 * journeys end to end: an AI Return service (pick order → pick reason →
 * ticket raised) and a Feedback service (rate → comment). The assistant
 * introduces itself by name and talks like a real support agent.
 */
const AGENT = "Riya";

const RETURN_REASONS = [
  "Damaged or defective",
  "Wrong item delivered",
  "No longer needed",
  "Quality not as expected",
  "Size / fit issue",
  "Other",
];

function ProductResult({ p, onAdd }) {
  return (
    <div className="ai-prod">
      <Link to={`/product/${p.id}`} className="ai-prod-thumb" data-cat={p.category}>
        {monogram(p.name)}
      </Link>
      <Link to={`/product/${p.id}`} className="ai-prod-main">
        <span className="ai-prod-name">{p.name}</span>
        <span className="ai-prod-sub">
          {p.category} · <span className="stars">★ {p.rating > 0 ? Number(p.rating).toFixed(1) : "—"}{p.review_count > 0 ? ` (${p.review_count})` : ""}</span>
        </span>
      </Link>
      <span className="ai-prod-price">{inr(p.price)}</span>
      <button className="btn btn-add" onClick={() => onAdd(p)}>
        Add
      </button>
    </div>
  );
}

function getGreeting() {
  const user = JSON.parse(sessionStorage.getItem("shopsphere_user") || "null");
  const firstName = user?.name?.split(" ")[0];
  return firstName
    ? `Hi ${firstName}! I'm ${AGENT} from ShopSphere. Ask me about products, track an order, start a return, or share feedback.`
    : `Hi! I'm ${AGENT}, your ShopSphere assistant. Tell me what you're after — a product, a gift idea, a budget, or help with an order.`;
}

function getSuggestions() {
  return ["wireless headphones under 10000", "a gift for a coffee lover", "Return an item", "Give feedback"];
}

const isBuyer = () => !!sessionStorage.getItem("shopsphere_user_token");

export default function AIAssistant({ notify }) {
  const { add } = useCart();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState(() => [{ from: "bot", text: getGreeting() }]);
  const [suggestions, setSuggestions] = useState(getSuggestions);
  const [flow, setFlow] = useState(null); // guided return / feedback state machine
  const endRef = useRef(null);

  useEffect(() => {
    const sync = () => {
      setSuggestions(getSuggestions());
      setMsgs((prev) =>
        prev.length === 1 && prev[0].from === "bot"
          ? [{ from: "bot", text: getGreeting() }]
          : prev
      );
    };
    window.addEventListener("sessionchange", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("sessionchange", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, open]);

  const addProduct = (p, qty = 1) => {
    add(p, qty);
    notify?.(`Added "${p.name}" to cart`);
  };

  const pushBot = (msg) => setMsgs((m) => [...m, { from: "bot", ...msg }]);
  const pushUser = (t) => setMsgs((m) => [...m, { from: "user", text: t }]);

  /* ---------------- guided return flow ---------------- */
  async function startReturn() {
    if (!isBuyer()) {
      pushBot({ text: `I'd love to help with a return! Please sign in to your account first, then I can pull up your orders.` });
      return;
    }
    setBusy(true);
    try {
      const orders = await api.listOrders();
      // Completed / delivered orders are eligible for return first; otherwise
      // show any active order that isn't already cancelled/refunded.
      const eligible = (orders || []).filter((o) => o.status === "Delivered");
      const fallback = (orders || []).filter((o) => !["Cancelled", "Refund Initiated"].includes(o.status));
      const list = eligible.length ? eligible : fallback;
      if (!list.length) {
        pushBot({ text: `I checked your account and you don't have any completed orders to return right now. Let me know if there's anything else I can help with!` });
        setFlow(null);
        return;
      }
      const options = list.slice(0, 6).map((o) => ({
        kind: "order",
        value: o.id,
        label: `#${o.id} · ${inr(o.total)} · ${new Date(o.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${o.status}`,
      }));
      setFlow({ type: "return", step: "pickOrder" });
      pushBot({
        text: `Hi, I'm ${AGENT} from ShopSphere Support — I'll gladly set up your return. Which order would you like to return?`,
        options,
      });
    } catch {
      pushBot({ text: "Sorry, I couldn't load your orders just now. Please try again in a moment." });
      setFlow(null);
    } finally {
      setBusy(false);
    }
  }

  function startFeedback() {
    setFlow({ type: "feedback", step: "rating", orderId: null });
    pushBot({
      text: `I'd love to hear how we did, this helps us improve. How would you rate your ShopSphere experience?`,
      options: [1, 2, 3, 4, 5].map((n) => ({ kind: "rating", value: n, label: `${"★".repeat(n)}${"☆".repeat(5 - n)}  ${n}` })),
    });
  }

  async function handleOption(opt) {
    if (busy) return;
    if (opt.kind === "order") {
      pushUser(opt.label.split(" · ")[0]);
      setFlow((f) => ({ ...f, step: "pickReason", orderId: opt.value }));
      pushBot({
        text: `Thanks! Why are you returning order #${opt.value}? Pick the closest reason:`,
        options: RETURN_REASONS.map((r) => ({ kind: "reason", value: r, label: r })),
      });
      return;
    }
    if (opt.kind === "reason") {
      pushUser(opt.value);
      const orderId = flow?.orderId;
      setBusy(true);
      try {
        const r = await api.ai.support(`I want to return order ${orderId} because: ${opt.value}`, orderId);
        pushBot({
          text:
            r.reply ||
            `All set — I've logged a return for order #${orderId} (reason: ${opt.value}). Our team will arrange a pickup in 2–3 business days and your refund follows once we receive the item.`,
          ticket: r.ticket,
          action: r.action,
        });
        // flow into feedback
        setFlow({ type: "feedback", step: "rating", orderId });
        pushBot({
          text: `Is there anything else? Also, how was this support experience?`,
          options: [1, 2, 3, 4, 5].map((n) => ({ kind: "rating", value: n, label: `${"★".repeat(n)}${"☆".repeat(5 - n)}  ${n}` })),
        });
      } catch {
        pushBot({ text: "Hmm, I hit a snag creating that return. Please try again or contact support." });
        setFlow(null);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (opt.kind === "rating") {
      pushUser(`${opt.value} / 5`);
      setFlow((f) => ({ ...(f || {}), type: "feedback", step: "comment", rating: opt.value }));
      pushBot({
        text: `Thank you! Would you like to add a comment? Type it below, or tap Skip.`,
        options: [{ kind: "skipComment", value: "skip", label: "Skip" }],
      });
      return;
    }
    if (opt.kind === "skipComment") {
      await submitFeedback("");
      return;
    }
  }

  async function submitFeedback(comment) {
    const rating = flow?.rating || 5;
    const orderId = flow?.orderId || null;
    setBusy(true);
    try {
      const r = await api.ai.feedback({ rating, comment, orderId });
      pushBot({
        text: `Thank you for the ${rating}-star feedback — it genuinely helps us do better. Have a great day! 💛`,
        ticket: r.ticket,
      });
    } catch {
      pushBot({ text: "Thanks for the feedback!" });
    } finally {
      setFlow(null);
      setBusy(false);
    }
  }

  /* ---------------- main send ---------------- */
  async function send(q) {
    const message = (q ?? text).trim();
    if (!message || busy) return;

    // In-flow free text: capture a feedback comment.
    if (flow?.type === "feedback" && flow.step === "comment") {
      pushUser(message);
      setText("");
      await submitFeedback(message);
      return;
    }

    // Quick-start triggers for the guided journeys.
    const lower = message.toLowerCase();
    if (/^return an item$/.test(lower) || /\b(return|send.?back|exchange)\b/.test(lower)) {
      pushUser(message);
      setText("");
      await startReturn();
      return;
    }
    if (/^give feedback$/.test(lower) || /\b(feedback|rate (you|your|the)|review your service)\b/.test(lower)) {
      pushUser(message);
      setText("");
      startFeedback();
      return;
    }

    pushUser(message);
    setText("");
    setBusy(true);
    try {
      const r = await api.ai.chat(message);
      if (r.cartAction === "add_to_cart" && r.products?.[0]) {
        addProduct(r.products[0], r.quantity || 1);
      }
      pushBot({
        text: r.reply,
        products: r.products || [],
        sql: r.sql,
        engine: r.engine,
        mode: r.mode,
        action: r.action,
        ticket: r.ticket,
        spent: r.spent,
        budget: r.budget,
      });
    } catch {
      pushBot({ text: "Sorry, something went wrong. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        className={`ai-fab ${open ? "ai-fab-open" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-label="Open ShopSphere AI assistant"
      >
        {open ? "✕" : "✨ Ask AI"}
      </button>

      {open && (
        <div className="ai-panel" role="dialog" aria-label="ShopSphere AI assistant">
          <div className="ai-panel-head">
            <div>
              <strong>ShopSphere AI · {AGENT}</strong>
            </div>
            <p className="ai-panel-sub">Shopping, returns & feedback — every answer shows the real database query behind it.</p>
          </div>

          <div className="ai-body">
            <div className="ai-chat">
              {msgs.map((m, i) => (
                <div key={i} className={`ai-msg ai-msg-${m.from}`}>
                  {m.text && <div className="ai-bubble">{m.text}</div>}

                  {m.products?.length > 0 && (
                    <div className="ai-prodlist">
                      {m.products.map((p) => (
                        <ProductResult key={p.id} p={p} onAdd={addProduct} />
                      ))}
                      {m.mode === "budget" && (
                        <div className="ai-budget-foot">
                          <span>
                            Total {inr(m.spent)} / {inr(m.budget)}
                          </span>
                          <button
                            className="btn btn-primary"
                            onClick={() => {
                              m.products.forEach((p) => add(p, 1));
                              notify?.(`Added ${m.products.length} items to cart`);
                            }}
                          >
                            Add all
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {m.options?.length > 0 && (
                    <div className="ai-options">
                      {m.options.map((o) => (
                        <button
                          key={o.value}
                          className="ai-opt"
                          disabled={busy}
                          onClick={() => handleOption(o)}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {m.action?.type === "refund" && (
                    <div className="ai-refund">
                      ✓ Refund of {inr(m.action.amount)} initiated · order now “{m.action.newStatus}”
                    </div>
                  )}
                  {m.ticket && (
                    <div className="ai-ticket">
                      Ticket #{m.ticket.id} · {m.ticket.status}
                    </div>
                  )}
                  {m.sql && sessionStorage.getItem("shopsphere_admin") === "1" && <GlassBox sql={m.sql} engine={m.engine} />}
                </div>
              ))}
              {busy && (
                <div className="ai-msg ai-msg-bot">
                  <div className="ai-bubble ai-typing">
                    <span></span><span></span><span></span>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          </div>

          {msgs.length <= 1 && (
            <div className="ai-examples">
              {suggestions.map((ex) => (
                <button key={ex} className="ai-ex" onClick={() => send(ex)} disabled={busy}>
                  {ex}
                </button>
              ))}
            </div>
          )}

          <form
            className="ai-input"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Message ShopSphere AI…"
              disabled={busy}
            />
            <button className="btn btn-primary" type="submit" disabled={busy}>
              Send
            </button>
          </form>
        </div>
      )}
    </>
  );
}
