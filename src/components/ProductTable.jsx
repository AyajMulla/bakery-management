import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Edit3,
  Trash2,
  Save,
  XCircle,
  TrendingUp,
  TrendingDown,
  Package,
  Search,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  PlusCircle,
  ArrowUpDown,
  ShoppingCart
} from "lucide-react";
import SellProduct from "./SellProduct";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "Bakery", label: "Bakery" },
  { id: "Cold Drink", label: "Cold Drinks" },
  { id: "low", label: "Low Stock" },
  { id: "expiring", label: "Expiring Soon" }
];

function getDaysUntilExpiry(expiryDate) {
  if (!expiryDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  exp.setHours(0, 0, 0, 0);
  return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  })}`;
}

export default function ProductTable({
  products = [],
  sales = [],
  cartQtyById = {},
  onAddToBill,
  onMoveExpiredToWastage,
  onSell,
  onUpdate,
  onDelete
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedIds, setExpandedIds] = useState({});

  const urlFilter = searchParams.get("filter");
  const activeFilter = FILTERS.some((f) => f.id === urlFilter) ? urlFilter : "all";

  const urlSort = searchParams.get("sort");
  const validSorts = ["newest", "name", "stock-low", "revenue-high", "expiry"];
  const sortBy = validSorts.includes(urlSort) ? urlSort : "newest";

  const setActiveFilter = (filterId) => {
    const next = new URLSearchParams(searchParams);
    if (filterId === "all") {
      next.delete("filter");
    } else {
      next.set("filter", filterId);
    }
    setSearchParams(next);
  };

  const setSortBy = (nextSort) => {
    const next = new URLSearchParams(searchParams);
    if (nextSort === "newest") {
      next.delete("sort");
    } else {
      next.set("sort", nextSort);
    }
    setSearchParams(next);
  };

  const getExpiryStatus = (expiryDate) => {
    const diffDays = getDaysUntilExpiry(expiryDate);
    if (diffDays === null) return null;
    if (diffDays < 0) return { label: "Expired", pillClass: "pill-danger", urgent: true, isExpired: true };
    if (diffDays === 0) return { label: "Expires today", pillClass: "pill-warning", urgent: true, isExpired: false };
    if (diffDays <= 3) return { label: `Exp in ${diffDays}d`, pillClass: "pill-warning", urgent: true, isExpired: false };
    return {
      label: new Date(expiryDate).toLocaleDateString("en-IN", { dateStyle: "medium" }),
      pillClass: "pill-neutral",
      urgent: false,
      isExpired: false
    };
  };

  const metricsById = useMemo(() => {
    const safeSales = Array.isArray(sales) ? sales : [];
    const map = new Map();
    for (const s of safeSales) {
      const key = String(s.productId);
      const curr = map.get(key) || { revenue: 0, profit: 0 };
      curr.revenue += Number(s.total || 0);
      curr.profit += Number(s.profit || 0);
      map.set(key, curr);
    }
    return map;
  }, [sales]);

  const filteredProducts = useMemo(() => {
    const safeProducts = Array.isArray(products) ? products : [];

    const filtered = safeProducts.filter((p) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        p.name?.toLowerCase().includes(term) ||
        p.barcode?.toLowerCase().includes(term) ||
        p.packBarcode?.toLowerCase().includes(term) ||
        (Array.isArray(p.extraBarcodes) &&
          p.extraBarcodes.some((code) => code?.toLowerCase().includes(term)));
      if (!matchesSearch) return false;

      if (activeFilter === "Bakery") return p.category === "Bakery";
      if (activeFilter === "Cold Drink") return p.category === "Cold Drink";
      if (activeFilter === "low") return (Number(p.quantity) || 0) <= 5;
      if (activeFilter === "expiring") {
        const days = getDaysUntilExpiry(p.expiryDate);
        return days !== null && days <= 3;
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === "name") {
      sorted.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    } else if (sortBy === "stock-low") {
      sorted.sort((a, b) => (Number(a.quantity) || 0) - (Number(b.quantity) || 0));
    } else if (sortBy === "revenue-high") {
      sorted.sort((a, b) => {
        const revA = metricsById.get(String(a._id))?.revenue || 0;
        const revB = metricsById.get(String(b._id))?.revenue || 0;
        return revB - revA;
      });
    } else if (sortBy === "expiry") {
      sorted.sort((a, b) => {
        const dA = getDaysUntilExpiry(a.expiryDate);
        const dB = getDaysUntilExpiry(b.expiryDate);
        if (dA === null && dB === null) return 0;
        if (dA === null) return 1;
        if (dB === null) return -1;
        return dA - dB;
      });
    }

    return sorted;
  }, [products, searchTerm, activeFilter, sortBy, metricsById]);

  const allExpanded =
    filteredProducts.length > 0 &&
    filteredProducts.every((p) => !!expandedIds[p._id]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
    if (editId === id) {
      setEditId(null);
    }
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds({});
      setEditId(null);
    } else {
      const next = {};
      filteredProducts.forEach((p) => {
        next[p._id] = true;
      });
      setExpandedIds(next);
    }
  };

  const startEdit = (product) => {
    setExpandedIds((prev) => ({ ...prev, [product._id]: true }));
    setEditId(product._id);
    setEditForm({ ...product });
  };

  const saveEdit = () => {
    onUpdate({
      ...editForm,
      capacity: Number(editForm.capacity),
      quantity: Number(editForm.quantity),
      buyingPrice: Number(editForm.buyingPrice),
      sellingPrice: Number(editForm.sellingPrice),
      unitsPerPack: Math.max(1, Number(editForm.unitsPerPack) || 1),
      packBarcode: editForm.packBarcode ? String(editForm.packBarcode).trim() : "",
      expiryDate: editForm.expiryDate || undefined
    });
    setEditId(null);
  };

  const handleQuickRestock = (product, amount) => {
    onUpdate({
      ...product,
      quantity: (Number(product.quantity) || 0) + amount
    });
  };

  const formatCapacity = (product) => {
    const capacity = Number(product.capacity);
    if (!capacity) return "—";
    if (product.category === "Bakery") {
      return capacity >= 1000 ? `${capacity / 1000} kg` : `${capacity} g`;
    }
    if (product.category === "Cold Drink") {
      return capacity >= 1000 ? `${capacity / 1000} L` : `${capacity} ml`;
    }
    return capacity;
  };

  return (
    <div id="product-catalog" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* TOOLBAR CARD */}
      <div className="card" style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          <div className="search-container" style={{ maxWidth: "400px" }}>
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder="Search product by name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
              <ArrowUpDown
                size={14}
                style={{
                  position: "absolute",
                  left: "12px",
                  color: "var(--text-muted)",
                  pointerEvents: "none"
                }}
              />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort products"
                style={{
                  height: "40px",
                  paddingLeft: "34px",
                  paddingRight: "14px",
                  fontSize: "0.86rem",
                  fontWeight: 600,
                  width: "auto",
                  minWidth: "168px",
                  background: "var(--bg)"
                }}
              >
                <option value="newest">Sort: Newest</option>
                <option value="name">Sort: Name (A–Z)</option>
                <option value="stock-low">Sort: Lowest Stock</option>
                <option value="revenue-high">Sort: Top Revenue</option>
                <option value="expiry">Sort: Soonest Expiry</option>
              </select>
            </div>

            {filteredProducts.length > 0 && (
              <button
                type="button"
                className="secondary"
                onClick={toggleExpandAll}
                style={{ height: "40px", padding: "0 14px", fontSize: "0.85rem" }}
              >
                <ChevronsUpDown size={15} />
                <span>{allExpanded ? "Collapse All" : "Expand All"}</span>
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <div className="filter-pills">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`filter-pill ${activeFilter === f.id ? "active" : ""}`}
                onClick={() => setActiveFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <span className="badge-count">
            {filteredProducts.length} product{filteredProducts.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {/* PRODUCT GRID */}
      {filteredProducts.length === 0 ? (
        <div className="card" style={{ padding: "56px 24px", textAlign: "center" }}>
          <Package
            size={44}
            color="var(--text-muted)"
            style={{ opacity: 0.35, marginBottom: "10px" }}
          />
          <p style={{ fontWeight: 700, color: "var(--primary-dark)" }}>
            {searchTerm || activeFilter !== "all"
              ? "No products match this filter"
              : "No products in your inventory yet"}
          </p>
          <p style={{ fontSize: "0.86rem", marginTop: "4px" }}>
            {searchTerm || activeFilter !== "all"
              ? "Try clearing your search or choosing All."
              : "Click Add Product above to add your first item."}
          </p>
        </div>
      ) : (
        <div className="product-grid">
          {filteredProducts.map((p) => {
            const { revenue, profit } = metricsById.get(String(p._id)) || {
              revenue: 0,
              profit: 0
            };
            const isExpanded = !!expandedIds[p._id];
            const isEditing = editId === p._id;
            const qty = Number(p.quantity) || 0;
            const unitsPerPack = Math.max(1, Number(p.unitsPerPack) || 1);
            const fullPacks = unitsPerPack > 1 ? Math.floor(qty / unitsPerPack) : 0;
            const extraBarcodes = Array.isArray(p.extraBarcodes) ? p.extraBarcodes : [];
            const isOutOfStock = qty <= 0;
            const isLowStock = qty > 0 && qty <= 5;
            const expiryStatus = getExpiryStatus(p.expiryDate);
            const buyPrice = Number(p.buyingPrice) || 0;
            const sellPrice = Number(p.sellingPrice) || 0;
            const unitProfit = sellPrice - buyPrice;
            const marginPct = buyPrice > 0 ? Math.round((unitProfit / buyPrice) * 100) : 0;

            return (
              <article
                key={p._id}
                className={`product-grid-card ${
                  isOutOfStock ? "is-out" : isLowStock ? "is-low" : ""
                } ${isExpanded ? "is-expanded" : ""}`}
              >
                {/* COLLAPSED SUMMARY HEADER (CLICK TO EXPAND/COLLAPSE) */}
                <button
                  type="button"
                  className="product-card-trigger"
                  onClick={() => toggleExpand(p._id)}
                  aria-expanded={isExpanded}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div style={{ fontWeight: 800, fontSize: "1.04rem", color: "var(--primary-dark)" }}>
                      {p.name}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                      <span className="status-pill pill-accent">{p.category}</span>
                      <span className="status-pill pill-neutral">{formatCapacity(p)}</span>
                      {expiryStatus?.urgent && (
                        <span className={`status-pill ${expiryStatus.pillClass}`}>
                          {expiryStatus.label}
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="product-expand-chevron" aria-hidden="true">
                    {isExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                  </span>
                </button>

                {/* COMPACT PRICE + STOCK ROW (ALWAYS VISIBLE) */}
                <div className="product-card-compact-row">
                  <div>
                    <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                      Selling Price
                    </div>
                    <div className="tabular" style={{ fontFamily: "var(--font-heading)", fontSize: "1.3rem", fontWeight: 800, color: "var(--primary-dark)" }}>
                      {formatINR(sellPrice)}
                    </div>
                  </div>

                  <span
                    className={`status-pill ${
                      isOutOfStock
                        ? "pill-danger"
                        : isLowStock
                        ? "pill-warning"
                        : "pill-success"
                    }`}
                  >
                    {isOutOfStock
                      ? "Out of stock"
                      : `${qty} in stock${unitsPerPack > 1 ? ` · ${fullPacks}p × ${unitsPerPack}` : ""}`}
                  </span>
                </div>

                {/* QUICK SELL BAR (ALWAYS ACCESSIBLE) */}
                <div className="product-card-sell-row">
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <Link
                      to={`/reports?search=${encodeURIComponent(p.name)}`}
                      style={{ fontSize: "0.78rem", color: "var(--primary)", fontWeight: 700, textDecoration: "none" }}
                      title="View sales report for this product"
                    >
                      {p.soldQty || 0} sold →
                    </Link>
                    {onAddToBill && !isOutOfStock && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => onAddToBill(p, 1)}
                        style={{ height: "34px", padding: "0 10px", fontSize: "0.78rem", borderRadius: "9px" }}
                        title="Add 1 unit to multi-item customer bill"
                      >
                        <ShoppingCart size={13} />
                        <span>
                          {cartQtyById[p._id] ? `+ Bill (${cartQtyById[p._id]})` : "+ Bill"}
                        </span>
                      </button>
                    )}
                    {onAddToBill && unitsPerPack > 1 && qty >= unitsPerPack && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => onAddToBill(p, unitsPerPack)}
                        style={{ height: "34px", padding: "0 10px", fontSize: "0.78rem", borderRadius: "9px" }}
                        title={`Add 1 full pack (${unitsPerPack} units) to customer bill`}
                      >
                        <ShoppingCart size={13} />
                        <span>+ Pack ({unitsPerPack})</span>
                      </button>
                    )}
                    {expiryStatus?.isExpired && !isOutOfStock && onMoveExpiredToWastage && (
                      <button
                        type="button"
                        className="manage-btn danger-soft"
                        onClick={() => onMoveExpiredToWastage(p)}
                        style={{ width: "auto", height: "34px", padding: "0 10px", fontSize: "0.76rem", gap: "5px" }}
                        title="Move remaining expired stock to wastage"
                      >
                        <Trash2 size={13} />
                        <span>Move to Wastage</span>
                      </button>
                    )}
                  </div>
                  <SellProduct product={p} onSell={onSell} />
                </div>

                {/* EXPANDABLE DETAILS & ACTIONS */}
                {isExpanded && (
                  <div className="product-card-details">
                    {isEditing ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                        <div className="field">
                          <label className="field-label">Product Name</label>
                          <input
                            className="table-input"
                            value={editForm.name}
                            onChange={(e) =>
                              setEditForm({ ...editForm, name: e.target.value })
                            }
                          />
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                          <div className="field">
                            <label className="field-label">Capacity</label>
                            <input
                              type="number"
                              className="table-input"
                              value={editForm.capacity}
                              onChange={(e) =>
                                setEditForm({ ...editForm, capacity: e.target.value })
                              }
                            />
                          </div>
                          <div className="field">
                            <label className="field-label">Stock Qty</label>
                            <input
                              type="number"
                              className="table-input"
                              value={editForm.quantity}
                              onChange={(e) =>
                                setEditForm({ ...editForm, quantity: e.target.value })
                              }
                            />
                          </div>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                          <div className="field">
                            <label className="field-label">Buy Price (₹)</label>
                            <input
                              type="number"
                              className="table-input"
                              value={editForm.buyingPrice}
                              onChange={(e) =>
                                setEditForm({ ...editForm, buyingPrice: e.target.value })
                              }
                            />
                          </div>
                          <div className="field">
                            <label className="field-label">Sell Price (₹)</label>
                            <input
                              type="number"
                              className="table-input"
                              value={editForm.sellingPrice}
                              onChange={(e) =>
                                setEditForm({ ...editForm, sellingPrice: e.target.value })
                              }
                            />
                          </div>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                          <div className="field">
                            <label className="field-label">Expiry Date</label>
                            <input
                              type="date"
                              className="table-input"
                              value={editForm.expiryDate ? editForm.expiryDate.split("T")[0] : ""}
                              onChange={(e) =>
                                setEditForm({ ...editForm, expiryDate: e.target.value })
                              }
                            />
                          </div>
                          <div className="field">
                            <label className="field-label">
                              {editForm.category === "Cold Drink" ? "Unit Barcode" : "Barcode"}
                            </label>
                            <input
                              className="table-input"
                              placeholder="Optional barcode"
                              value={editForm.barcode || ""}
                              onChange={(e) =>
                                setEditForm({ ...editForm, barcode: e.target.value })
                              }
                            />
                          </div>
                        </div>

                        {(editForm.category === "Cold Drink" ||
                          Number(editForm.unitsPerPack) > 1 ||
                          editForm.packBarcode) && (
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                            <div className="field">
                              <label className="field-label">Units / Pack</label>
                              <input
                                type="number"
                                min="1"
                                className="table-input"
                                value={editForm.unitsPerPack ?? 1}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, unitsPerPack: e.target.value })
                                }
                              />
                            </div>
                            <div className="field">
                              <label className="field-label">Pack Barcode</label>
                              <input
                                className="table-input"
                                placeholder="Outer case/pack barcode"
                                value={editForm.packBarcode || ""}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, packBarcode: e.target.value })
                                }
                              />
                            </div>
                          </div>
                        )}

                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => setEditId(null)}
                            style={{ padding: "8px 12px", fontSize: "0.84rem" }}
                          >
                            <XCircle size={15} /> Cancel
                          </button>
                          <button
                            type="button"
                            className="success"
                            onClick={saveEdit}
                            style={{ padding: "8px 14px", fontSize: "0.84rem" }}
                          >
                            <Save size={15} /> Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="product-metrics-grid">
                          <div className="product-metric-box">
                            <span className="product-metric-label">Buying Price</span>
                            <span className="product-metric-val">{formatINR(buyPrice)}</span>
                          </div>
                          <div className="product-metric-box">
                            <span className="product-metric-label">Unit Margin</span>
                            <span
                              className="product-metric-val"
                              style={{ color: unitProfit >= 0 ? "var(--success)" : "var(--danger)" }}
                            >
                              {unitProfit >= 0 ? "+" : ""}
                              {formatINR(unitProfit)} ({marginPct}%)
                            </span>
                          </div>
                          <div className="product-metric-box">
                            <span className="product-metric-label">Total Revenue</span>
                            <span className="product-metric-val">{formatINR(revenue)}</span>
                          </div>
                          <div className="product-metric-box">
                            <span className="product-metric-label">Net Profit</span>
                            <span
                              className="product-metric-val"
                              style={{
                                color: profit < 0 ? "var(--danger)" : "var(--success)",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px"
                              }}
                            >
                              {profit < 0 ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
                              {formatINR(profit)}
                            </span>
                          </div>
                          <div className="product-metric-box">
                            <span className="product-metric-label">Units Sold</span>
                            <span className="product-metric-val">{p.soldQty || 0}</span>
                          </div>
                          <div className="product-metric-box">
                            <span className="product-metric-label">Expiry Date</span>
                            <span className="product-metric-val">
                              {expiryStatus ? expiryStatus.label : "No expiry"}
                            </span>
                          </div>
                          {unitsPerPack > 1 && (
                            <div className="product-metric-box">
                              <span className="product-metric-label">Pack Size</span>
                              <span className="product-metric-val">
                                {unitsPerPack} / pack ({fullPacks} full{qty % unitsPerPack ? ` + ${qty % unitsPerPack} loose` : ""})
                              </span>
                            </div>
                          )}
                          {p.packBarcode && (
                            <div className="product-metric-box">
                              <span className="product-metric-label">Pack Barcode</span>
                              <span className="product-metric-val">{p.packBarcode}</span>
                            </div>
                          )}
                          {p.barcode && (
                            <div className="product-metric-box" style={{ gridColumn: "1 / -1" }}>
                              <span className="product-metric-label">Unit Barcode</span>
                              <span className="product-metric-val">{p.barcode}</span>
                            </div>
                          )}
                          {extraBarcodes.length > 0 && (
                            <div className="product-metric-box" style={{ gridColumn: "1 / -1" }}>
                              <span className="product-metric-label">
                                Linked Bottle Barcodes ({extraBarcodes.length})
                              </span>
                              <span className="product-metric-val" style={{ fontSize: "0.8rem", wordBreak: "break-all" }}>
                                {extraBarcodes.join(", ")}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="product-card-actions">
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => handleQuickRestock(p, unitsPerPack > 1 ? unitsPerPack : 10)}
                            style={{ padding: "8px 12px", fontSize: "0.82rem" }}
                            title={
                              unitsPerPack > 1
                                ? `Add 1 pack (${unitsPerPack} units) to stock`
                                : "Add 10 units to stock"
                            }
                          >
                            <PlusCircle size={15} />
                            <span>
                              {unitsPerPack > 1 ? `Restock +1 Pack (+${unitsPerPack})` : "Restock +10"}
                            </span>
                          </button>

                          <div style={{ display: "inline-flex", gap: "8px" }}>
                            <button
                              type="button"
                              className="manage-btn neutral"
                              onClick={() => startEdit(p)}
                              title="Edit product"
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              type="button"
                              className="manage-btn danger-soft"
                              onClick={() => onDelete(p._id)}
                              title="Delete product"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
