import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Package,
  AlertTriangle,
  CheckCircle,
  IndianRupee,
  Clock,
  ArrowRight,
  Plus,
  TrendingUp,
  ShoppingBag,
  Trash2,
  BarChart3,
  Layers,
  Moon
} from "lucide-react";
import NightHisabModal from "../components/NightHisabModal";

const LOW_STOCK_LIMIT = 5;

function toLocalDateKey(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDaysUntilExpiry(expiryDate) {
  if (!expiryDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  exp.setHours(0, 0, 0, 0);
  return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function formatINR(amount) {
  return `₹${(Number(amount) || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  })}`;
}

export default function DashboardPage({
  products = [],
  sales = [],
  wastage = [],
  khataCustomers = [],
  pendingSyncCount = 0,
  onMoveExpiredToWastage
}) {
  const [hisabOpen, setHisabOpen] = useState(false);
  const safeProducts = Array.isArray(products) ? products : [];
  const safeSales = Array.isArray(sales) ? sales : [];
  const safeWastage = Array.isArray(wastage) ? wastage : [];
  const safeKhata = Array.isArray(khataCustomers) ? khataCustomers : [];
  const pendingKhata = safeKhata.reduce((sum, c) => sum + Number(c.balance || 0), 0);

  const todayKey = toLocalDateKey(new Date());

  // 1. Revenue, Profit & Wastage KPIs (INR)
  const totalRevenue = safeSales.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const totalProfit = safeSales.reduce((sum, s) => sum + Number(s.profit || 0), 0);
  const marginPct = totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 100) : 0;

  const todaySales = safeSales.filter((s) => toLocalDateKey(s.date) === todayKey);
  const todayRevenue = todaySales.reduce((sum, s) => sum + Number(s.total || 0), 0);

  const totalWastageCost = safeWastage.reduce((sum, w) => sum + Number(w.cost || 0), 0);
  const totalWastageUnits = safeWastage.reduce((sum, w) => sum + Number(w.quantity || 0), 0);

  // 2. Inventory & Alerts
  const totalStock = safeProducts.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0);
  const outOfStockCount = safeProducts.filter((p) => (Number(p.quantity) || 0) <= 0).length;

  const lowStockProducts = safeProducts
    .filter((p) => (Number(p.quantity) || 0) <= LOW_STOCK_LIMIT)
    .sort((a, b) => (Number(a.quantity) || 0) - (Number(b.quantity) || 0));

  const expiringProducts = safeProducts
    .map((p) => ({ ...p, daysLeft: getDaysUntilExpiry(p.expiryDate) }))
    .filter((p) => p.daysLeft !== null && p.daysLeft <= 3)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const alertCount = lowStockProducts.length + expiringProducts.length;

  // 3. Last 7 Days Revenue & Profit Chart
  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const key = toLocalDateKey(d);
    const daySales = safeSales.filter((s) => toLocalDateKey(s.date) === key);
    const rev = daySales.reduce((sum, s) => sum + Number(s.total || 0), 0);
    const prof = daySales.reduce((sum, s) => sum + Number(s.profit || 0), 0);
    return {
      key,
      label: d.toLocaleDateString("en-IN", { weekday: "short" }),
      revenue: rev,
      profit: Math.max(0, prof)
    };
  });

  const maxChartVal = Math.max(
    1,
    ...last7Days.map((d) => Math.max(d.revenue, d.profit))
  );
  const weekRevenue = last7Days.reduce((sum, d) => sum + d.revenue, 0);

  // 4. Category Breakdown (Bakery vs Cold Drink)
  const productCategoryById = new Map(
    safeProducts.map((p) => [String(p._id), p.category || "Bakery"])
  );

  const categoryStats = ["Bakery", "Cold Drink"].map((cat) => {
    const items = safeProducts.filter((p) => p.category === cat);
    const stockUnits = items.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0);
    const rev = safeSales
      .filter((s) => productCategoryById.get(String(s.productId)) === cat)
      .reduce((sum, s) => sum + Number(s.total || 0), 0);
    return { category: cat, count: items.length, stockUnits, revenue: rev };
  });

  // 5. Combined Live Operations Feed (Sales + Wastage)
  const activityFeed = [
    ...safeSales.map((s) => ({
      id: `sale-${s._id || s.saleId}`,
      type: "sale",
      title: s.productName,
      subtitle: `${s.quantity} sold`,
      amount: Number(s.total || 0),
      profit: Number(s.profit || 0),
      date: s.date
    })),
    ...safeWastage.map((w) => ({
      id: `waste-${w._id}`,
      type: "wastage",
      title: w.productName,
      subtitle: `${w.quantity} discarded · ${w.reason}`,
      amount: Number(w.cost || 0),
      date: w.date || w.createdAt
    }))
  ]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6);

  return (
    <div className="container">
      {/* HEADER */}
      <header className="page-header">
        <div>
          <span className="page-eyebrow">Central Operations · INR (₹)</span>
          <h2 className="page-title">Bakery Command Center</h2>
          <p className="page-subtitle">
            Monitor daily sales, margins, inventory health, and wastage write-offs in real time.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="primary"
            onClick={() => setHisabOpen(true)}
          >
            <Moon size={17} />
            <span>Today&apos;s Hisab</span>
          </button>
          <Link to="/products" style={{ textDecoration: "none" }}>
            <button type="button" className="secondary">
              <Plus size={17} />
              <span>Quick Sell / Stock</span>
            </button>
          </Link>
          <Link to="/khata" style={{ textDecoration: "none" }}>
            <button type="button" className="secondary">
              <IndianRupee size={16} />
              <span>Khata ({formatINR(pendingKhata)})</span>
            </button>
          </Link>
        </div>
      </header>

      {/* 4 KPI CARDS */}
      <div className="kpi-grid">
        <Link to="/reports" className="card-link">
          <div className="stat clickable-card">
            <div className="stat-top">
              <h3>Today&apos;s Revenue</h3>
              <span className="stat-icon success">
                <IndianRupee size={18} />
              </span>
            </div>
            <div className="stat-value">{formatINR(todayRevenue)}</div>
            <div className="stat-meta">
              {todaySales.length} order{todaySales.length === 1 ? "" : "s"} today · Total{" "}
              <strong style={{ color: "var(--primary-dark)" }}>{formatINR(totalRevenue)}</strong>
            </div>
          </div>
        </Link>

        <Link to="/reports" className="card-link">
          <div className="stat clickable-card">
            <div className="stat-top">
              <h3>Net Profit</h3>
              <span className={`stat-icon ${totalProfit >= 0 ? "success" : "danger"}`}>
                <TrendingUp size={18} />
              </span>
            </div>
            <div
              className="stat-value"
              style={{ color: totalProfit >= 0 ? "var(--success)" : "var(--danger)" }}
            >
              {formatINR(totalProfit)}
            </div>
            <div className="stat-meta">
              Average margin: <strong>{marginPct}%</strong> of gross sales
            </div>
          </div>
        </Link>

        <Link to="/products" className="card-link">
          <div className="stat clickable-card">
            <div className="stat-top">
              <h3>Live Stock</h3>
              <span className="stat-icon accent">
                <Package size={18} />
              </span>
            </div>
            <div className="stat-value">{totalStock.toLocaleString("en-IN")}</div>
            <div className="stat-meta">
              {safeProducts.length} items ·{" "}
              {outOfStockCount > 0 ? `${outOfStockCount} out of stock` : "All stocked"}
            </div>
          </div>
        </Link>

        <Link to="/wastage" className="card-link">
          <div className="stat clickable-card">
            <div className="stat-top">
              <h3>Wastage Write-Off</h3>
              <span className="stat-icon danger">
                <Trash2 size={18} />
              </span>
            </div>
            <div className="stat-value" style={{ color: "var(--danger)" }}>
              {formatINR(totalWastageCost)}
            </div>
            <div className="stat-meta">
              {totalWastageUnits.toLocaleString("en-IN")} units · {alertCount} stock alerts
            </div>
          </div>
        </Link>
      </div>

      {/* ANALYTICS ROW: 7-DAY CHART + CATEGORY MIX */}
      <div className="dashboard-split">
        <div className="card">
          <div className="section-head">
            <div>
              <h3 className="section-title">
                <BarChart3 size={18} color="var(--primary)" />
                <span>7-Day Revenue &amp; Profit (₹)</span>
              </h3>
              <p style={{ fontSize: "0.82rem", marginTop: "3px" }}>
                Last 7 days total: <strong>{formatINR(weekRevenue)}</strong>
              </p>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "0.78rem", fontWeight: 700 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "var(--primary)" }}>
                <span style={{ width: "10px", height: "10px", borderRadius: "3px", background: "var(--primary)" }} />
                Revenue
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "var(--success)" }}>
                <span style={{ width: "10px", height: "10px", borderRadius: "3px", background: "var(--success)" }} />
                Profit
              </span>
            </div>
          </div>

          <div className="chart-bars-grid" role="img" aria-label="Last 7 days revenue and profit chart in INR">
            {last7Days.map((day) => {
              const revH = day.revenue > 0 ? Math.max(8, Math.round((day.revenue / maxChartVal) * 100)) : 3;
              const profH = day.profit > 0 ? Math.max(6, Math.round((day.profit / maxChartVal) * 100)) : 3;
              return (
                <div
                  key={day.key}
                  className="chart-col"
                  title={`${day.label}: Revenue ${formatINR(day.revenue)}, Profit ${formatINR(day.profit)}`}
                >
                  <div className="chart-bar-pair">
                    <div
                      className="chart-bar revenue"
                      style={{ height: `${revH}%`, opacity: day.revenue > 0 ? 1 : 0.25 }}
                    />
                    <div
                      className="chart-bar profit"
                      style={{ height: `${profH}%`, opacity: day.profit > 0 ? 1 : 0.25 }}
                    />
                  </div>
                  <span className="chart-day-label">{day.label}</span>
                </div>
              );
            })}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: "12px",
              fontSize: "0.82rem",
              color: "var(--text-light)"
            }}
          >
            <span>Hover any day bar to inspect exact ₹ totals</span>
            <Link
              to="/reports"
              style={{
                fontWeight: 700,
                color: "var(--primary)",
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px"
              }}
            >
              Detailed Reports <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        {/* CATEGORY PERFORMANCE */}
        <div className="card">
          <div className="section-head">
            <h3 className="section-title">
              <Layers size={18} color="var(--secondary)" />
              <span>Category Performance</span>
            </h3>
            <span className="status-pill pill-neutral">INR ₹</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            {categoryStats.map((cat, index) => {
              const sharePct =
                totalRevenue > 0 ? Math.round((cat.revenue / totalRevenue) * 100) : 0;
              return (
                <Link
                  key={cat.category}
                  to={`/products?filter=${encodeURIComponent(cat.category)}`}
                  className="card-link"
                >
                  <div
                    className="clickable-card"
                    style={{
                      padding: "14px 16px",
                      borderRadius: "12px",
                      background: "var(--bg)",
                      border: "1px solid var(--border-light)"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                      <div>
                        <div style={{ fontWeight: 800, color: "var(--primary-dark)" }}>
                          {cat.category}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "2px" }}>
                          {cat.count} products · {cat.stockUnits} units in stock
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="tabular" style={{ fontWeight: 800, color: "var(--primary-dark)" }}>
                          {formatINR(cat.revenue)}
                        </div>
                        <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--text-light)" }}>
                          {sharePct}% of sales
                        </div>
                      </div>
                    </div>
                    <div className="cat-progress-track">
                      <div
                        className="cat-progress-fill"
                        style={{
                          width: `${Math.max(4, sharePct)}%`,
                          background: index === 0 ? "var(--primary)" : "var(--accent)"
                        }}
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* OPERATIONS ROW: ALERTS + LIVE ACTIVITY */}
      <div className="dashboard-split">
        <div className="card">
          <div className="section-head">
            <h3 className="section-title">
              <AlertTriangle size={18} color="var(--warning)" />
              <span>Restock &amp; Expiry Watchlist</span>
            </h3>
            <Link
              to="/products"
              style={{
                fontSize: "0.84rem",
                fontWeight: 700,
                color: "var(--primary)",
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px"
              }}
            >
              Manage Stock <ArrowRight size={14} />
            </Link>
          </div>

          {alertCount === 0 ? (
            <div style={{ textAlign: "center", padding: "36px 16px" }}>
              <CheckCircle
                size={40}
                color="var(--success)"
                style={{ marginBottom: "10px", opacity: 0.9 }}
              />
              <p style={{ color: "var(--success)", fontWeight: 700, fontSize: "1rem" }}>
                All inventory levels are healthy
              </p>
              <p style={{ fontSize: "0.85rem", marginTop: "4px" }}>
                No low-stock items or upcoming expiries right now.
              </p>
            </div>
          ) : (
            <div className="alert-list">
              {lowStockProducts.slice(0, 5).map((p) => {
                const qty = Number(p.quantity) || 0;
                const fillPct = Math.min(100, Math.max(8, (qty / LOW_STOCK_LIMIT) * 100));
                return (
                  <Link
                    key={`low-${p._id}`}
                    to="/products?filter=low"
                    className="card-link"
                  >
                    <div className="alert-item clickable-card">
                      <div>
                        <div style={{ fontWeight: 700, color: "var(--primary-dark)" }}>
                          {p.name}
                        </div>
                        <div className="stock-bar-track">
                          <div
                            className="stock-bar-fill"
                            style={{
                              width: `${qty === 0 ? 100 : fillPct}%`,
                              background: qty === 0 ? "var(--danger)" : "var(--warning)"
                            }}
                          />
                        </div>
                      </div>
                      <span className={`status-pill ${qty === 0 ? "pill-danger" : "pill-warning"}`}>
                        {qty === 0 ? "Out of stock" : `${qty} left`}
                      </span>
                    </div>
                  </Link>
                );
              })}

              {expiringProducts.slice(0, 4).map((p) => (
                <div key={`exp-${p._id}`} className="alert-item" style={{ flexWrap: "wrap" }}>
                  <Link to="/products?filter=expiring" className="card-link" style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, color: "var(--primary-dark)" }}>
                      {p.name}
                    </div>
                    <div
                      style={{
                        fontSize: "0.78rem",
                        color: "var(--text-light)",
                        display: "flex",
                        alignItems: "center",
                        gap: "5px",
                        marginTop: "2px"
                      }}
                    >
                      <Clock size={12} />
                      <span>
                        {new Date(p.expiryDate).toLocaleDateString("en-IN", {
                          dateStyle: "medium"
                        })} · {p.quantity} in stock
                      </span>
                    </div>
                  </Link>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <Link to="/products?filter=expiring" className="card-link">
                      <span className={`status-pill ${p.daysLeft < 0 ? "pill-danger" : "pill-warning"}`}>
                        {p.daysLeft < 0
                          ? "Expired"
                          : p.daysLeft === 0
                          ? "Expires today"
                          : `Expires in ${p.daysLeft}d`}
                      </span>
                    </Link>
                    {p.daysLeft < 0 && Number(p.quantity) > 0 && onMoveExpiredToWastage && (
                      <button
                        type="button"
                        className="manage-btn danger-soft"
                        onClick={() => onMoveExpiredToWastage(p)}
                        style={{ width: "auto", height: "30px", padding: "0 10px", fontSize: "0.74rem", gap: "4px" }}
                      >
                        <Trash2 size={12} />
                        <span>Move to Wastage</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* LIVE OPERATIONS FEED */}
        <div className="card">
          <div className="section-head">
            <h3 className="section-title">
              <ShoppingBag size={18} color="var(--primary)" />
              <span>Live Store Activity</span>
            </h3>
            <Link
              to="/reports"
              style={{
                fontSize: "0.84rem",
                fontWeight: 700,
                color: "var(--primary)",
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px"
              }}
            >
              All Activity <ArrowRight size={14} />
            </Link>
          </div>

          {activityFeed.length === 0 ? (
            <div style={{ textAlign: "center", padding: "36px 16px" }}>
              <ShoppingBag
                size={38}
                color="var(--text-muted)"
                style={{ marginBottom: "10px", opacity: 0.45 }}
              />
              <p style={{ fontWeight: 600 }}>No store activity recorded yet</p>
              <p style={{ fontSize: "0.85rem", marginTop: "4px" }}>
                Counter sales and wastage entries will appear here live.
              </p>
            </div>
          ) : (
            <div className="alert-list">
              {activityFeed.map((item) => (
                <Link
                  key={item.id}
                  to={item.type === "sale" ? "/reports" : "/wastage"}
                  className="card-link"
                >
                  <div className="alert-item clickable-card">
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 700, color: "var(--primary-dark)" }}>
                          {item.title}
                        </span>
                        <span
                          className={`status-pill ${
                            item.type === "sale" ? "pill-success" : "pill-danger"
                          }`}
                        >
                          {item.type === "sale" ? "Sale" : "Wastage"}
                        </span>
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "3px" }}>
                        {item.subtitle} ·{" "}
                        {new Date(item.date).toLocaleDateString("en-IN", {
                          dateStyle: "medium"
                        })}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div
                        className="tabular"
                        style={{
                          fontWeight: 800,
                          color: item.type === "sale" ? "var(--primary-dark)" : "var(--danger)"
                        }}
                      >
                        {item.type === "sale" ? formatINR(item.amount) : `-${formatINR(item.amount)}`}
                      </div>
                      {item.type === "sale" && (
                        <div
                          className="tabular"
                          style={{
                            fontSize: "0.74rem",
                            fontWeight: 700,
                            color: item.profit >= 0 ? "var(--success)" : "var(--danger)"
                          }}
                        >
                          {item.profit >= 0 ? "+" : ""}
                          {formatINR(item.profit)} profit
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {hisabOpen && (
        <NightHisabModal
          products={products}
          sales={sales}
          wastage={wastage}
          khataCustomers={khataCustomers}
          pendingSyncCount={pendingSyncCount}
          onClose={() => setHisabOpen(false)}
        />
      )}
    </div>
  );
}
