import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

type Msg = { id: string; role: "user" | "assistant"; text: string; shown: string; done: boolean };

const SUGGESTIONS = [
  { icon: "🔍", label: "High-value churn risk", prompt: "Which high-value buyers are currently at risk of churning, and what are the top drivers behind their inactivity?" },
  { icon: "📊", label: "Omnichannel performance", prompt: "How do online Shopify buyers compare to in-store POS customers in lifetime value and retention?" },
  { icon: "🔄", label: "Replenishment cycles", prompt: "What is the average reorder cycle for Essential Oils vs. Supplements, and who is overdue for a refill?" },
];

const TOP_INACTIVE_ANSWER = `**Top 5 Inactive Buyers Identified:**
1. \`CUST-1004\` — Sarah Jenkins ($420 CLV, 92 days inactive)
2. \`CUST-1012\` — Marcus Chen ($380 CLV, 105 days inactive)
3. \`CUST-1025\` — Elena Rostova ($310 CLV, 88 days inactive)
4. \`CUST-1008\` — David Miller ($290 CLV, 110 days inactive)
5. \`CUST-1031\` — Claire Dubois ($280 CLV, 95 days inactive)
- **Total Revenue at Risk:** **$1,680**

**💡 Auto-Suggested Strategy (Copilot Recommendation):**
- **Core Driver:** All 5 buyers are past their normal 45-day replenishment window for *Black Seed Oil* or *Essential Oils*.
- **Recommended Action:** Send a personal win-back email or SMS with a **15% VIP refill discount code** (\`SARAH-VIP15\`).`;

const ANSWERS: Record<string, string> = {
  [SUGGESTIONS[0].prompt]: `**Risk Overview:** **4 high-value repeat customers** (representing $1,850 in annual CLV) have entered the **High Churn Risk tier (>75% probability)** over the past 30 days.

**Top At-Risk Customer Profile:**
- **Customer ID:** \`CUST-1004\` (*Sarah's Repeat Buyer*)
- **Unified Profile:** Linked across Shopify Online and POS Downtown Store.
- **XGBoost Churn Risk Score:** **84%**

**SHAP Risk Drivers (Plain-English Attributions):**
- 🔴 **+42% Impact:** \`Recency Gap\` — 182 days since last purchase (normal replenishment cycle is 45 days).
- 🔴 **+28% Impact:** \`Category Abandonment\` — Stopped reordering *Cold-Pressed Black Seed Oil 500ml*.
- 🟢 **-14% Impact:** \`Historical Loyalty\` — High monetary score (4 lifetime purchases total).

**Recommended Retention Action:**
- **Drafted Campaign:** *Cold-Pressed Black Seed Oil Replenishment VIP Offer* (15% discount code + free shipping).
- **Governance Note:** Drafted offer ready for **Human Manager Authorization** before sending.`,

  [SUGGESTIONS[1].prompt]: `**Entity Resolution Summary:** Processed 48 multi-channel transactions across \`Shopify_Online\`, \`POS_Downtown\`, and \`POS_Suburbs\`, identifying 32 unique customer entities.

**Channel Comparison Breakdown:**
- **Omnichannel Buyers (Shopify + POS):** **2.4× higher Customer Lifetime Value ($345 vs. $142)** and a **42% lower churn rate** than single-channel buyers.
- **POS-Only Buyers:** Highest average order value ($52.00) but lowest retention rate (68% churn risk after 90 days due to missing email capture).
- **Shopify-Only Buyers:** Consistent repeat frequency (every 60 days) primarily driven by *Essential Oils*.

**Strategic Recommendation:**
- Invite POS-only customers to create a digital account by offering a digital receipt & 10% online voucher to capture missing contact information and boost cross-channel retention.`,

  [SUGGESTIONS[2].prompt]: `**Category Replenishment Intelligence:**
- **Supplements (Cold-Pressed Black Seed Oil 500ml):** Average reorder interval = **45 days**.
- **Essential Oils (Organic Lavender Oil 30ml):** Average reorder interval = **90 days**.
- **Skincare (Botanical Salve 100g):** Average reorder interval = **75 days**.

**Immediate Overdue Refill Cohort:**
- **14 customers** who purchased *Black Seed Oil 500ml* between 50 and 70 days ago have not yet placed a reorder.
- **Protected Revenue Impact:** Capturing this replenishment cohort represents **$532 in immediate reorder revenue**.

**Recommended Action:**
- Trigger a personalized *"Time for a Refill?"* notification for the 14 overdue buyers.`,

  "Who are my top 5 inactive buyers?": TOP_INACTIVE_ANSWER,
};

const FALLBACK = TOP_INACTIVE_ANSWER;
function uid() { return Math.random().toString(36).slice(2, 9); }

export function DemoAiCopilot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([
    { id: uid(), role: "assistant", text: "Hi! I'm the Nextlytics Copilot. I can explain your data, surface risks, and recommend actions — using only your workspace data.", shown: "Hi! I'm the Nextlytics Copilot. I can explain your data, surface risks, and recommend actions — using only your workspace data.", done: true },
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const isBusy = thinking || messages.some((m) => m.role === "assistant" && !m.done);

  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [messages, open, thinking]);

  useEffect(() => {
    const pending = messages.find((m) => m.role === "assistant" && !m.done);
    if (!pending) return;
    const t = window.setInterval(() => {
      setMessages((prev) => prev.map((m) => {
        if (m.id !== pending.id || m.done) return m;
        const next = m.text.slice(0, Math.min(m.text.length, m.shown.length + 3));
        return { ...m, shown: next, done: next.length >= m.text.length };
      }));
    }, 14);
    return () => window.clearInterval(t);
  }, [messages]);

  function send(prompt: string) {
    const q = prompt.trim();
    if (!q || isBusy) return;
    const answer = ANSWERS[q] ?? FALLBACK;
    setMessages((prev) => [...prev, { id: uid(), role: "user", text: q, shown: q, done: true }]);
    setInput("");
    setThinking(true);
    window.setTimeout(() => {
      setThinking(false);
      setMessages((prev) => [...prev, { id: uid(), role: "assistant", text: answer, shown: "", done: false }]);
    }, 2500);
  }

  const visibleSuggestions = useMemo(() => SUGGESTIONS.filter((s) => !messages.some((m) => m.role === "user" && m.text === s.prompt)), [messages]);

  return (
    <div className={`demo-copilot ${open ? "is-open" : ""}`}>
      {open && (
        <div className="demo-copilot-panel" role="dialog" aria-label="Nextlytics AI Copilot">
          <div className="demo-copilot-head">
            <div className="demo-copilot-head-left">
              <span className="demo-copilot-avatar">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 2l1.8 4.2L18 8l-4.2 1.8L12 14l-1.8-4.2L6 8l4.2-1.8L12 2Z"/><path d="M19 14l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z"/><path d="M4.5 14l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7L2 16.5l1.7-.8.8-1.7Z"/></svg>
              </span>
              <div><strong>Nextlytics Copilot</strong><span className="demo-copilot-sub">Read-only insights · Demo</span></div>
            </div>
            <button type="button" className="demo-copilot-close" onClick={() => setOpen(false)} aria-label="Close chat">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
            </button>
          </div>

          <div className="demo-copilot-messages" ref={listRef}>
            {messages.map((m) => (
              <div key={m.id} className={`demo-copilot-msg is-${m.role}`}>
                {m.role === "assistant" && <span className="demo-copilot-msg-avatar" aria-hidden="true">✦</span>}
                <div className="demo-copilot-bubble">
                  <MessageText text={m.shown} />
                  {!m.done && <span className="demo-copilot-caret" aria-hidden="true" />}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="demo-copilot-msg is-assistant">
                <span className="demo-copilot-msg-avatar" aria-hidden="true">✦</span>
                <div className="demo-copilot-bubble demo-copilot-thinking"><span /><span /><span /></div>
              </div>
            )}
          </div>

          <div className="demo-copilot-compose">
            {visibleSuggestions.length > 0 && !isBusy && (
              <div className="demo-copilot-suggestions" aria-label="Suggested questions">
                {visibleSuggestions.map((s) => (
                  <button key={s.prompt} type="button" className="demo-copilot-suggestion" onClick={() => send(s.prompt)}>
                    <span className="demo-copilot-suggestion-icon">{s.icon}</span>
                    <span className="demo-copilot-suggestion-text">{s.prompt}</span>
                  </button>
                ))}
              </div>
            )}
            <form className="demo-copilot-inputbar" onSubmit={(e) => { e.preventDefault(); send(input); }}>
              <input className="demo-copilot-input" placeholder="Ask about your customers, revenue, or risk..." value={input} onChange={(e) => setInput(e.target.value)} disabled={isBusy} />
              <button type="submit" className="demo-copilot-send" disabled={isBusy || !input.trim()} aria-label="Send">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z"/></svg>
              </button>
            </form>
            <div className="demo-copilot-foot">AI-generated demo response. Read-only — no actions executed.</div>
          </div>
        </div>
      )}

      <button type="button" className="demo-copilot-fab" onClick={() => setOpen((v) => !v)} aria-label={open ? "Close AI Copilot" : "Open AI Copilot"} aria-expanded={open}>
        {open ? (
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 2l1.8 4.2L18 8l-4.2 1.8L12 14l-1.8-4.2L6 8l4.2-1.8L12 2Z"/><path d="M19 14l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z"/><path d="M4.5 14l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7L2 16.5l1.7-.8.8-1.7Z"/></svg>
        )}
        {!open && <span className="demo-copilot-fab-dot" />}
      </button>
    </div>
  );
}

function MessageText({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/);
  return <div className="demo-copilot-md">{blocks.map((block, bi) => {
    const lines = block.split("\n");
    const isList = lines.every((l) => /^\s*-\s+/.test(l) || l.trim() === "");
    if (isList) return <ul key={bi}>{lines.filter(Boolean).map((l, i) => <li key={i}>{inline(l.replace(/^\s*-\s+/, ""))}</li>)}</ul>;
    return <p key={bi}>{lines.map((l, i) => <span key={i}>{i > 0 && <br />}{inline(l)}</span>)}</p>;
  })}</div>;
}

function inline(s: string): ReactNode {
  const out: Array<string | ReactNode> = [];
  const re = /(\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[2]) out.push(<strong key={k++}>{m[2]}</strong>);
    else if (m[3]) out.push(<em key={k++}>{m[3]}</em>);
    else if (m[4]) out.push(<code key={k++}>{m[4]}</code>);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out.length ? out : s;
}
