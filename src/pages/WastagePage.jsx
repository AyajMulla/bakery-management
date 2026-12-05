import { useState, useMemo } from "react";
import toast from "react-hot-toast";
import {
  Trash2,
  IndianRupee,
  ClipboardList,
  Calendar,
  AlertOctagon,
  Search
} from "lucide-react";

const REASONS = [
  "Expired",
  "Spoiled/Molded",
  "Damaged/Dropped",
  "Other"
];

export default function WastagePage({
  products = [],
  wastage = [],
  onLogWastage,
  onDeleteWastage
}) {
  const safeProducts = Array.isArray(products) ? products : [];
  const safeWastage = useMemo(
    () => (Array.isArray(wastage) ? wastage : []),
    [wastage]
  );

  const [form, setForm] = useState({
    productId: "",
    quantity: "",
    reason: ""
  });
  const [search, setSearch] = useState("");
  const [reasonFilter, setReasonFilter] = useState("all");

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const selectedProduct = safeProducts.find((p) => p._id === form.productId);
  const previewCost =
    selectedProduct && form.quantity
      ? Number(selectedProduct.buyingPrice || 0) * Number(form.quantity || 0)
      : 0;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.productId || !form.quantity || !form.reason) {
      toast.error("Please select product, quantity, and reason");
      return;
    }

    onLogWastage(form.productId, Number(form.quantity), form.reason);

    setForm({
      productId: "",
      quantity: "",
      reason: ""
    });
  };

  const filteredWastage = useMemo(() => {
    return safeWastage.filter((w) => {
      const matchesName = w.productName
        ?.toLowerCase()
        .includes(search.toLowerCase());
      if (!matchesName) return false;
      if (reasonFilter !== "all" && w.reason !== reasonFilter) return false;
      return true;
    });
  }, [safeWastage, search, reasonFilter]);

  const totalWastageCost = useMemo(() => {
    return filteredWastage.reduce((sum, w) => sum + Number(w.cost || 0), 0);
  }, [filteredWastage]);

  const totalWastedItems = useMemo(() => {
    return filteredWastage.reduce((sum, w) => sum + Number(w.quantity || 0), 0);
  }, [filteredWastage]);

  return (
    <div className="container">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">Loss Control</span>
          <h2 className="page-title">Wastage Management</h2>
          <p className="page-subtitle">
            Record expired or damaged items, or delete an accidental log to restore stock.
          </p>
        </div>
      </header>

      {/* KPI STATS */}
      <div className="kpi-grid">
        <div className="stat">
          <div className="stat-top">
            <h3>Total Write-Off Cost</h3>
            <span className="stat-icon danger">
              <IndianRupee size={18} />
            </span>
          </div>
          <div className="stat-value" style={{ color: "var(--danger)" }}>
            ₹{totalWastageCost.toLocaleString("en-IN")}
          </div>
          <div className="stat-meta">Financial loss recorded</div>
        </div>

        <div className="stat">
          <div className="stat-top">
            <h3>Discarded Units</h3>
            <span className="stat-icon warning">
              <Trash2 size={18} />
            </span>
          </div>
          <div className="stat-value">
            {totalWastedItems.toLocaleString("en-IN")}
          </div>
          <div className="stat-meta">Total items removed from stock</div>
        </div>

        <div className="stat">
          <div className="stat-top">
            <h3>Wastage Entries</h3>
            <span className="stat-icon">
              <ClipboardList size={18} />
            </span>
          </div>
          <div className="stat-value">{filteredWastage.length}</div>
          <div className="stat-meta">Matching logs</div>
        </div>
      </div>

      {/* FORM + LOGS */}
      <div className="dashboard-split asymmetric">
        <div className="card">
          <div className="section-head">
            <h3 className="section-title">
              <AlertOctagon size={18} color="var(--danger)" />
              <span>Log Wastage</span>
            </h3>
          </div>

          <form
            onSubmit={handleSubmit}
            style={{ display: "flex", flexDirection: "column", gap: "14px" }}
          >
            <div className="field">
              <label className="field-label" htmlFor="waste-product">
                Product
              </label>
              <select
                id="waste-product"
                name="productId"
                value={form.productId}
                onChange={handleChange}
                required
              >
                <option value="">Select Product</option>
                {safeProducts.map((p) => (
                  <option key={p._id} value={p._id} disabled={p.quantity <= 0}>
                    {p.name} ({p.quantity} in stock)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="waste-qty">
                Quantity to Discard
              </label>
              <input
                id="waste-qty"
                type="number"
                min="1"
                max={selectedProduct?.quantity || undefined}
                name="quantity"
                placeholder={
                  selectedProduct
                    ? `Max ${selectedProduct.quantity} units`
                    : "Enter quantity"
                }
                value={form.quantity}
                onChange={handleChange}
                required
              />
            </div>

            <div className="field">
              <span className="field-label">Reason (Tap to select)</span>
              <div className="filter-pills">
                {REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`filter-pill ${form.reason === r ? "active" : ""}`}
                    onClick={() => setForm((prev) => ({ ...prev, reason: r }))}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {previewCost > 0 && (
              <div
                className="status-pill pill-danger"
                style={{ justifyContent: "center", padding: "8px 12px" }}
              >
                Estimated write-off: ₹{previewCost.toLocaleString("en-IN")}
              </div>
            )}

            <button type="submit" className="primary" style={{ marginTop: "4px" }}>
              <Trash2 size={16} />
              <span>Record Wastage</span>
            </button>
          </form>
        </div>

        <div className="card card-flush">
          <div className="table-header">
            <div className="table-header-title">
              <ClipboardList size={19} color="var(--primary)" />
              <h3>Wastage History</h3>
              <span className="badge-count">{filteredWastage.length}</span>
            </div>

            <div className="search-container" style={{ maxWidth: "280px" }}>
              <Search size={16} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Filter by product..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div
            style={{
              padding: "12px 20px",
              borderBottom: "1px solid var(--border-light)",
              background: "rgba(255, 255, 255, 0.36)"
            }}
          >
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${reasonFilter === "all" ? "active" : ""}`}
                onClick={() => setReasonFilter("all")}
              >
                All Reasons
              </button>
              {REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`filter-pill ${reasonFilter === r ? "active" : ""}`}
                  onClick={() => setReasonFilter(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="table-wrapper">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Quantity</th>
                  <th>Write-off Cost</th>
                  <th>Reason</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredWastage.length === 0 ? (
                  <tr>
                    <td
                      colSpan="6"
                      style={{
                        textAlign: "center",
                        padding: "48px 24px",
                        color: "var(--text-light)"
                      }}
                    >
                      No wastage logs match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredWastage.map((w) => (
                    <tr key={w._id}>
                      <td data-label="Date" style={{ color: "var(--text-light)" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <Calendar size={14} />
                          {new Date(w.date || w.createdAt).toLocaleDateString(
                            "en-IN",
                            { dateStyle: "medium" }
                          )}
                        </span>
                      </td>
                      <td
                        data-label="Product"
                        style={{ fontWeight: 700, color: "var(--primary-dark)" }}
                      >
                        {w.productName}
                      </td>
                      <td data-label="Quantity" className="tabular" style={{ fontWeight: 700 }}>
                        {w.quantity} units
                      </td>
                      <td
                        data-label="Write-off Cost"
                        className="tabular"
                        style={{ fontWeight: 800, color: "var(--danger)" }}
                      >
                        ₹{Number(w.cost || 0).toLocaleString("en-IN")}
                      </td>
                      <td data-label="Reason">
                        <span className="status-pill pill-danger">{w.reason}</span>
                      </td>
                      <td data-label="Action" style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="manage-btn danger-soft"
                          onClick={() => onDeleteWastage(w._id)}
                          title="Delete wastage record & restore stock"
                          aria-label={`Delete wastage log for ${w.productName}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
