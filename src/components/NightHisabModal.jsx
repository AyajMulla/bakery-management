import { useMemo, useState } from "react";
import { X, MessageCircle, Copy, Moon, AlertTriangle, CheckCircle } from "lucide-react";
import toast from "react-hot-toast";

const OWNER_PHONE_KEY = "taj_owner_whatsapp";
const LOW_STOCK_LIMIT = 5;

function toLocalDateKey(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatINR(amount) {
  return `₹${Math.round(Number(amount) || 0).toLocaleString("en-IN")}`;
}

function getWhatsAppUrl(phone, text) {
  const digits = String(phone || "").replace(/\D/g, "");
  const formatted =
    digits.length === 10 ? `91${digits}` : digits.length >= 11 ? digits : "";
  const encoded = encodeURIComponent(text);
  return formatted
    ? `https://wa.me/${formatted}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export default function NightHisabModal({
  products = [],
  sales = [],
  wastage = [],
  khataCustomers = [],
  pendingSyncCount = 0,
  onClose
}) {
  const [ownerPhone, setOwnerPhone] = useState(() => {
    try {
      return localStorage.getItem(OWNER_PHONE_KEY) || "";
    } catch {
      return "";
    }
  });

  const handlePhoneChange = (val) => {
    setOwnerPhone(val);
    try {
      localStorage.setItem(OWNER_PHONE_KEY, val);
    } catch {
      // Ignore storage failures
    }
  };

  const summary = useMemo(() => {
    const todayKey = toLocalDateKey(new Date());
    const safeProducts = Array.isArray(products) ? products : [];
    const safeSales = Array.isArray(sales) ? sales : [];
    const safeWastage = Array.isArray(wastage) ? wastage : [];
    const safeKhata = Array.isArray(khataCustomers) ? khataCustomers : [];

    const todaySales = safeSales.filter((s) => toLocalDateKey(s.date) === todayKey);

    let totalSales = 0;
    let totalProfit = 0;
    let cashSales = 0;
    let upiSales = 0;
    let khataSales = 0;

    for (const s of todaySales) {
      const amt = Number(s.total || 0);
      totalSales += amt;
      totalProfit += Number(s.profit || 0);
      if (s.paymentMethod === "upi") upiSales += amt;
      else if (s.paymentMethod === "khata") khataSales += amt;
      else cashSales += amt;
    }

    let udhaarCollected = 0;
    let udhaarGiven = 0;
    for (const c of safeKhata) {
      const txs = Array.isArray(c.transactions) ? c.transactions : [];
      for (const tx of txs) {
        if (toLocalDateKey(tx.date) !== todayKey) continue;
        if (tx.type === "payment") udhaarCollected += Number(tx.amount || 0);
        if (tx.type === "credit") udhaarGiven += Number(tx.amount || 0);
      }
    }

    const totalUdhaarPending = safeKhata.reduce(
      (sum, c) => sum + Number(c.balance || 0),
      0
    );

    const todayWastageCost = safeWastage
      .filter((w) => toLocalDateKey(w.date || w.createdAt) === todayKey)
      .reduce((sum, w) => sum + Number(w.cost || 0), 0);

    const lowStockItems = safeProducts
      .filter((p) => (Number(p.quantity) || 0) <= LOW_STOCK_LIMIT)
      .sort((a, b) => (Number(a.quantity) || 0) - (Number(b.quantity) || 0));

    return {
      totalSales,
      totalProfit,
      cashSales,
      upiSales,
      khataSales,
      orderCount: todaySales.length,
      udhaarCollected,
      udhaarGiven,
      totalUdhaarPending,
      todayWastageCost,
      lowStockItems
    };
  }, [products, sales, wastage, khataCustomers]);

  const dateLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric"
  });

  const hisabText = useMemo(() => {
    const lowLines =
      summary.lowStockItems.length > 0
        ? summary.lowStockItems.map((p) => {
            const qty = Number(p.quantity || 0);
            const perPack = Number(p.unitsPerPack || 1);
            const packHint = perPack > 1 ? ` (Pack of ${perPack})` : "";
            return `• ${p.name}${packHint}: ${qty <= 0 ? "OUT OF STOCK" : `${qty} left`}`;
          })
        : ["• All items have good stock"];

    return [
      `*TAJ ENTERPRISES — TODAY'S HISAB*`,
      `Date: ${dateLabel}`,
      `--------------------------------`,
      `*Total Sale Today:* ${formatINR(summary.totalSales)} (${summary.orderCount} items)`,
      `• Cash: ${formatINR(summary.cashSales)}`,
      `• UPI / Online: ${formatINR(summary.upiSales)}`,
      `• Khata (Udhaar): ${formatINR(summary.khataSales)}`,
      `*Today's Net Profit:* ${formatINR(summary.totalProfit)}`,
      `--------------------------------`,
      `*Udhaar Collected Today:* ${formatINR(summary.udhaarCollected)}`,
      `*Total Udhaar Pending:* ${formatINR(summary.totalUdhaarPending)}`,
      summary.todayWastageCost > 0
        ? `*Today's Wastage:* ${formatINR(summary.todayWastageCost)}`
        : null,
      pendingSyncCount > 0
        ? `_Note: ${pendingSyncCount} offline bill(s) waiting to sync_`
        : null,
      `--------------------------------`,
      `*Low Stock (Order Tomorrow):*`,
      ...lowLines
    ]
      .filter(Boolean)
      .join("\n");
  }, [dateLabel, pendingSyncCount, summary]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(hisabText);
      toast.success("Today's Hisab copied");
    } catch {
      toast.error("Could not copy summary");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Today's Night Hisab"
      className="liquid-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="liquid-modal-sheet"
        style={{
          maxWidth: "500px",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
          maxHeight: "90vh",
          overflowY: "auto"
        }}
      >
        <div className="section-head" style={{ marginBottom: 0 }}>
          <div>
            <h3 className="section-title" style={{ fontSize: "1.15rem" }}>
              <Moon size={19} color="var(--primary)" />
              <span>Today&apos;s Night Hisab</span>
            </h3>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "2px" }}>
              {dateLabel}
            </div>
          </div>
          <button
            type="button"
            className="ghost icon-btn"
            onClick={onClose}
            aria-label="Close Hisab"
          >
            <X size={17} />
          </button>
        </div>

        {/* MAIN TOTALS */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <div className="product-metric-box">
            <span className="product-metric-label">Total Sales Today</span>
            <span className="product-metric-val" style={{ fontSize: "1.28rem" }}>
              {formatINR(summary.totalSales)}
            </span>
          </div>
          <div className="product-metric-box">
            <span className="product-metric-label">Today&apos;s Net Profit</span>
            <span
              className="product-metric-val"
              style={{
                fontSize: "1.28rem",
                color: summary.totalProfit >= 0 ? "var(--success)" : "var(--danger)"
              }}
            >
              {formatINR(summary.totalProfit)}
            </span>
          </div>
        </div>

        {/* CASH / UPI / KHATA SPLIT */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
          <div className="product-metric-box">
            <span className="product-metric-label">Cash</span>
            <span className="product-metric-val">{formatINR(summary.cashSales)}</span>
          </div>
          <div className="product-metric-box">
            <span className="product-metric-label">UPI / Online</span>
            <span className="product-metric-val" style={{ color: "var(--primary)" }}>
              {formatINR(summary.upiSales)}
            </span>
          </div>
          <div className="product-metric-box">
            <span className="product-metric-label">Khata Sale</span>
            <span className="product-metric-val" style={{ color: "var(--warning)" }}>
              {formatINR(summary.khataSales)}
            </span>
          </div>
        </div>

        {/* UDHAAR COLLECTED + WASTAGE */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <div className="product-metric-box">
            <span className="product-metric-label">Udhaar Collected Today</span>
            <span className="product-metric-val" style={{ color: "var(--success)" }}>
              {formatINR(summary.udhaarCollected)}
            </span>
          </div>
          <div className="product-metric-box">
            <span className="product-metric-label">Total Udhaar Pending</span>
            <span className="product-metric-val">{formatINR(summary.totalUdhaarPending)}</span>
          </div>
        </div>

        {/* LOW STOCK FOR TOMORROW */}
        <div
          style={{
            padding: "12px",
            borderRadius: "14px",
            background: "rgba(255, 255, 255, 0.45)",
            border: "1px solid var(--border)",
            display: "flex",
            flexDirection: "column",
            gap: "6px"
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: "0.82rem",
              fontWeight: 800,
              color: "var(--primary-dark)"
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              {summary.lowStockItems.length > 0 ? (
                <AlertTriangle size={15} color="var(--warning)" />
              ) : (
                <CheckCircle size={15} color="var(--success)" />
              )}
              Low Stock (Order Tomorrow)
            </span>
            <span>{summary.lowStockItems.length}</span>
          </div>

          {summary.lowStockItems.length === 0 ? (
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
              All items have more than {LOW_STOCK_LIMIT} in stock.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "4px", maxHeight: "130px", overflowY: "auto" }}>
              {summary.lowStockItems.map((p) => {
                const qty = Number(p.quantity || 0);
                return (
                  <div
                    key={p._id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "0.82rem",
                      padding: "4px 6px",
                      borderRadius: "8px",
                      background: "rgba(255, 255, 255, 0.52)"
                    }}
                  >
                    <span style={{ fontWeight: 700 }}>{p.name}</span>
                    <span
                      style={{
                        fontWeight: 800,
                        color: qty <= 0 ? "var(--danger)" : "var(--warning)"
                      }}
                    >
                      {qty <= 0 ? "OUT" : `${qty} left`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* OWNER WHATSAPP NUMBER */}
        <div className="field">
          <label className="field-label" htmlFor="owner-hisab-phone">
            Owner WhatsApp Number (Saved for next night)
          </label>
          <input
            id="owner-hisab-phone"
            type="tel"
            placeholder="10-digit WhatsApp number (optional)"
            value={ownerPhone}
            onChange={(e) => handlePhoneChange(e.target.value)}
          />
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" className="secondary" onClick={handleCopy}>
            <Copy size={15} />
            <span>Copy Summary</span>
          </button>

          <a
            href={getWhatsAppUrl(ownerPhone, hisabText)}
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "none", flex: 1 }}
          >
            <button type="button" className="success" style={{ width: "100%" }}>
              <MessageCircle size={16} />
              <span>Send on WhatsApp</span>
            </button>
          </a>
        </div>
      </div>
    </div>
  );
}
