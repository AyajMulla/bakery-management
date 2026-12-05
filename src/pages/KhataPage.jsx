import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  BookOpen,
  UserPlus,
  IndianRupee,
  Phone,
  MessageCircle,
  Plus,
  CheckCircle,
  Trash2,
  Search,
  ChevronDown,
  ChevronUp,
  Users,
  QrCode
} from "lucide-react";
import UpiQrModal from "../components/UpiQrModal";
import { getUpiSettings, buildUpiUri } from "../utils/upiSettings";

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  })}`;
}

function getWhatsAppReminderUrl(customer, upiSettings) {
  const digits = String(customer.phone || "").replace(/\D/g, "");
  const formattedPhone =
    digits.length === 10 ? `91${digits}` : digits.length >= 11 ? digits : "";
  const due = Number(customer.balance || 0);
  const upiLink = buildUpiUri({
    upiId: upiSettings.upiId,
    payeeName: upiSettings.payeeName,
    amount: due,
    note: `Khata ${customer.name}`
  });
  const message = [
    `Hello ${customer.name}, reminder from Taj Enterprises:`,
    `Pending Khata balance: ₹${due.toLocaleString("en-IN")}.`,
    `UPI ID: ${upiSettings.upiId} (${upiSettings.payeeName})`,
    due > 0 ? `Pay directly: ${upiLink}` : null,
    `Thank you!`
  ]
    .filter(Boolean)
    .join("\n");
  const encoded = encodeURIComponent(message);
  return formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export default function KhataPage({
  customers = [],
  onCreateCustomer,
  onRecordTransaction,
  onDeleteCustomer
}) {
  const safeCustomers = useMemo(
    () => (Array.isArray(customers) ? customers : []),
    [customers]
  );

  const [form, setForm] = useState({
    name: "",
    phone: "",
    note: "",
    openingBalance: ""
  });
  const [creating, setCreating] = useState(false);

  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState("all");
  const [activeTxForm, setActiveTxForm] = useState(null); // { id, type: "credit"|"payment", amount, note }
  const [expandedId, setExpandedId] = useState(null);
  const [submittingTx, setSubmittingTx] = useState(false);
  const [upiSettings, setUpiSettings] = useState(() => getUpiSettings());
  const [khataQrModal, setKhataQrModal] = useState(null);

  const totalPending = useMemo(
    () => safeCustomers.reduce((sum, c) => sum + Number(c.balance || 0), 0),
    [safeCustomers]
  );

  const dueCount = useMemo(
    () => safeCustomers.filter((c) => Number(c.balance || 0) > 0).length,
    [safeCustomers]
  );

  const totalCollected = useMemo(() => {
    return safeCustomers.reduce((sum, c) => {
      const txs = Array.isArray(c.transactions) ? c.transactions : [];
      const paid = txs
        .filter((t) => t.type === "payment")
        .reduce((s, t) => s + Number(t.amount || 0), 0);
      return sum + paid;
    }, 0);
  }, [safeCustomers]);

  const filteredCustomers = useMemo(() => {
    return safeCustomers.filter((c) => {
      const q = search.trim().toLowerCase();
      const matches =
        !q ||
        c.name?.toLowerCase().includes(q) ||
        c.phone?.toLowerCase().includes(q) ||
        c.note?.toLowerCase().includes(q);
      if (!matches) return false;
      if (filterMode === "due") return Number(c.balance || 0) > 0;
      if (filterMode === "settled") return Number(c.balance || 0) === 0;
      return true;
    });
  }, [safeCustomers, search, filterMode]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || creating) return;

    setCreating(true);
    try {
      const created = await onCreateCustomer({
        name: form.name.trim(),
        phone: form.phone.trim(),
        note: form.note.trim(),
        openingBalance: form.openingBalance ? Number(form.openingBalance) : 0
      });
      if (created) {
        setForm({ name: "", phone: "", note: "", openingBalance: "" });
      }
    } finally {
      setCreating(false);
    }
  };

  const openTxForm = (customer, type) => {
    setActiveTxForm({
      id: customer._id,
      type,
      amount: type === "payment" ? String(customer.balance || "") : "",
      note: ""
    });
  };

  const handleSubmitTx = async (e) => {
    e.preventDefault();
    if (!activeTxForm || submittingTx) return;
    const numericAmount = Number(activeTxForm.amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      toast.error("Enter a valid amount in ₹");
      return;
    }

    setSubmittingTx(true);
    try {
      const updated = await onRecordTransaction(activeTxForm.id, {
        type: activeTxForm.type,
        amount: numericAmount,
        note: activeTxForm.note.trim()
      });
      if (updated) {
        setActiveTxForm(null);
      }
    } finally {
      setSubmittingTx(false);
    }
  };

  return (
    <div className="container">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">Credit Ledger · INR (₹)</span>
          <h2 className="page-title">Customer Khata (Udhaar Book)</h2>
          <p className="page-subtitle">
            Track regular &amp; wholesale buyers, record partial/full repayments, and send WhatsApp reminders.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="secondary"
            onClick={() =>
              setKhataQrModal({
                customerId: null,
                customerName: "Shop UPI ID",
                amount: 0,
                isDirectPay: false
              })
            }
          >
            <QrCode size={16} />
            <span>UPI: {upiSettings.upiId}</span>
          </button>
        </div>
      </header>

      {/* KPI CARDS */}
      <div className="kpi-grid">
        <div
          className="stat clickable-card"
          onClick={() => setFilterMode("due")}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter") setFilterMode("due"); }}
        >
          <div className="stat-top">
            <h3>Total Pending Udhaar</h3>
            <span className="stat-icon danger">
              <IndianRupee size={18} />
            </span>
          </div>
          <div className="stat-value" style={{ color: totalPending > 0 ? "var(--danger)" : "var(--success)" }}>
            {formatINR(totalPending)}
          </div>
          <div className="stat-meta">{dueCount} customer{dueCount === 1 ? "" : "s"} with balance due · Tap to filter</div>
        </div>

        <div
          className="stat clickable-card"
          onClick={() => setFilterMode("settled")}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter") setFilterMode("settled"); }}
        >
          <div className="stat-top">
            <h3>Total Repayments</h3>
            <span className="stat-icon success">
              <CheckCircle size={18} />
            </span>
          </div>
          <div className="stat-value" style={{ color: "var(--success)" }}>
            {formatINR(totalCollected)}
          </div>
          <div className="stat-meta">Collected across accounts · Tap for settled</div>
        </div>

        <div
          className="stat clickable-card"
          onClick={() => setFilterMode("all")}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter") setFilterMode("all"); }}
        >
          <div className="stat-top">
            <h3>Khata Customers</h3>
            <span className="stat-icon">
              <Users size={18} />
            </span>
          </div>
          <div className="stat-value">{safeCustomers.length}</div>
          <div className="stat-meta">Regular &amp; wholesale · Tap to show all</div>
        </div>
      </div>

      {/* ADD CUSTOMER + CUSTOMER LIST */}
      <div className="dashboard-split asymmetric">
        <div className="card">
          <div className="section-head">
            <h3 className="section-title">
              <UserPlus size={18} color="var(--primary)" />
              <span>Add Khata Customer</span>
            </h3>
          </div>

          <form
            onSubmit={handleCreate}
            style={{ display: "flex", flexDirection: "column", gap: "14px" }}
          >
            <div className="field">
              <label className="field-label" htmlFor="khata-name">Customer / Shop Name</label>
              <input
                id="khata-name"
                placeholder="e.g. Sharma Tea Stall"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="khata-phone">WhatsApp / Mobile (Optional)</label>
              <input
                id="khata-phone"
                type="tel"
                placeholder="10-digit mobile number"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="khata-balance">Opening Udhaar Balance (₹)</label>
              <input
                id="khata-balance"
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                value={form.openingBalance}
                onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="khata-note">Note (Optional)</label>
              <input
                id="khata-note"
                placeholder="e.g. Daily bread wholesale"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </div>

            <button type="submit" className="primary" disabled={creating}>
              <UserPlus size={16} />
              <span>{creating ? "Adding..." : "Add to Khata Book"}</span>
            </button>
          </form>
        </div>

        {/* CUSTOMERS LEDGER */}
        <div className="card card-flush">
          <div className="table-header">
            <div className="table-header-title">
              <BookOpen size={19} color="var(--primary)" />
              <h3>Customer Ledger</h3>
              <span className="badge-count">{filteredCustomers.length}</span>
            </div>

            <div className="search-container" style={{ maxWidth: "280px" }}>
              <Search size={16} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Search customer or phone..."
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
              {[
                { id: "all", label: "All" },
                { id: "due", label: "Balance Due" },
                { id: "settled", label: "Settled" }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`filter-pill ${filterMode === tab.id ? "active" : ""}`}
                  onClick={() => setFilterMode(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredCustomers.length === 0 ? (
            <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-light)" }}>
              No Khata customers found.
            </div>
          ) : (
            <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
              {filteredCustomers.map((c) => {
                const balance = Number(c.balance || 0);
                const isExpanded = expandedId === c._id;
                const isTxOpen = activeTxForm?.id === c._id;
                const txs = Array.isArray(c.transactions) ? c.transactions : [];

                return (
                  <div
                    key={c._id}
                    className="alert-item"
                    style={{ flexDirection: "column", alignItems: "stretch", gap: "12px" }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "12px",
                        flexWrap: "wrap"
                      }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 800, fontSize: "1.02rem", color: "var(--primary-dark)" }}>
                            {c.name}
                          </span>
                          <span className={`status-pill ${balance > 0 ? "pill-danger" : "pill-success"}`}>
                            {balance > 0 ? `${formatINR(balance)} Due` : "Settled"}
                          </span>
                        </div>

                        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", fontSize: "0.8rem", color: "var(--text-light)" }}>
                          {c.phone && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                              <Phone size={12} /> {c.phone}
                            </span>
                          )}
                          {c.note && <span>{c.note}</span>}
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => openTxForm(c, "credit")}
                          style={{ padding: "7px 11px", fontSize: "0.8rem" }}
                        >
                          <Plus size={14} /> Add Udhaar
                        </button>

                        {balance > 0 && (
                          <button
                            type="button"
                            className="success"
                            onClick={() => openTxForm(c, "payment")}
                            style={{ padding: "7px 11px", fontSize: "0.8rem" }}
                          >
                            <CheckCircle size={14} /> Record Pay
                          </button>
                        )}

                        {balance > 0 && (
                          <button
                            type="button"
                            className="secondary"
                            onClick={() =>
                              setKhataQrModal({
                                customerId: c._id,
                                customerName: c.name,
                                amount: balance,
                                isDirectPay: true
                              })
                            }
                            style={{ padding: "7px 11px", fontSize: "0.8rem" }}
                            title="Show exact UPI QR code for this customer"
                          >
                            <QrCode size={14} /> UPI QR
                          </button>
                        )}

                        {balance > 0 && (
                          <a
                            href={getWhatsAppReminderUrl(c, upiSettings)}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ textDecoration: "none" }}
                          >
                            <button
                              type="button"
                              className="ghost"
                              style={{
                                padding: "7px 11px",
                                fontSize: "0.8rem",
                                color: "var(--success)",
                                borderColor: "var(--success-border)",
                                background: "var(--success-soft)"
                              }}
                              title="Send WhatsApp balance reminder"
                            >
                              <MessageCircle size={14} /> Remind
                            </button>
                          </a>
                        )}

                        <button
                          type="button"
                          className="ghost icon-btn"
                          onClick={() => setExpandedId(isExpanded ? null : c._id)}
                          title="View transaction history"
                        >
                          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </button>

                        <button
                          type="button"
                          className="manage-btn danger-soft"
                          onClick={() => onDeleteCustomer(c._id)}
                          title="Delete customer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* INLINE TRANSACTION FORM */}
                    {isTxOpen && (
                      <form
                        onSubmit={handleSubmitTx}
                        style={{
                          padding: "12px",
                          borderRadius: "12px",
                          background: "rgba(255, 255, 255, 0.56)",
                          border: "1px solid var(--border)",
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "10px",
                          alignItems: "flex-end"
                        }}
                      >
                        <div className="field" style={{ flex: "1 1 130px" }}>
                          <label className="field-label">
                            {activeTxForm.type === "credit" ? "Udhaar Amount (₹)" : "Payment Received (₹)"}
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            max={activeTxForm.type === "payment" ? balance : undefined}
                            value={activeTxForm.amount}
                            onChange={(e) =>
                              setActiveTxForm({ ...activeTxForm, amount: e.target.value })
                            }
                            required
                          />
                        </div>

                        <div className="field" style={{ flex: "1.5 1 180px" }}>
                          <label className="field-label">Note (Optional)</label>
                          <input
                            placeholder={
                              activeTxForm.type === "credit" ? "e.g. Evening order" : "e.g. Paid via UPI"
                            }
                            value={activeTxForm.note}
                            onChange={(e) =>
                              setActiveTxForm({ ...activeTxForm, note: e.target.value })
                            }
                          />
                        </div>

                        <div style={{ display: "flex", gap: "8px" }}>
                          {activeTxForm.type === "payment" && (
                            <button
                              type="button"
                              className="secondary"
                              onClick={() =>
                                setKhataQrModal({
                                  customerId: c._id,
                                  customerName: c.name,
                                  amount: Number(activeTxForm.amount) || balance,
                                  isDirectPay: true
                                })
                              }
                            >
                              <QrCode size={14} /> QR
                            </button>
                          )}
                          <button
                            type="submit"
                            className={activeTxForm.type === "credit" ? "primary" : "success"}
                            disabled={submittingTx}
                          >
                            {submittingTx ? "Saving..." : "Save"}
                          </button>
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => setActiveTxForm(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {/* EXPANDED LEDGER HISTORY */}
                    {isExpanded && (
                      <div
                        style={{
                          paddingTop: "10px",
                          borderTop: "1px dashed var(--border)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px"
                        }}
                      >
                        <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase" }}>
                          Recent Transactions ({txs.length})
                        </div>

                        {txs.length === 0 ? (
                          <div style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
                            No transactions recorded yet.
                          </div>
                        ) : (
                          txs.slice(0, 12).map((tx, idx) => (
                            <div
                              key={tx._id || idx}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: "10px",
                                padding: "8px 10px",
                                borderRadius: "10px",
                                background: "rgba(255, 255, 255, 0.54)",
                                border: "1px solid var(--border-light)",
                                fontSize: "0.84rem"
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: 700, color: "var(--primary-dark)" }}>
                                  {tx.note || (tx.type === "credit" ? "Udhaar Added" : "Payment Received")}
                                </div>
                                <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
                                  {new Date(tx.date).toLocaleString("en-IN", {
                                    dateStyle: "medium",
                                    timeStyle: "short"
                                  })}
                                </div>
                              </div>
                              <span
                                className={`status-pill ${
                                  tx.type === "credit" ? "pill-danger" : "pill-success"
                                }`}
                              >
                                {tx.type === "credit" ? "+" : "-"}
                                {formatINR(tx.amount)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {khataQrModal && (
        <UpiQrModal
          amount={khataQrModal.amount}
          title={
            khataQrModal.isDirectPay
              ? `Collect from ${khataQrModal.customerName}`
              : "Shop UPI QR & Settings"
          }
          subtitle={
            khataQrModal.isDirectPay
              ? "Scan to pay exact Khata due"
              : "Tap settings gear above to edit your UPI ID"
          }
          note={`Khata ${khataQrModal.customerName}`}
          confirmLabel={
            khataQrModal.isDirectPay
              ? `Payment Received · Clear ${formatINR(khataQrModal.amount)}`
              : ""
          }
          onConfirmPaid={
            khataQrModal.isDirectPay && khataQrModal.customerId
              ? async () => {
                  const res = await onRecordTransaction(khataQrModal.customerId, {
                    type: "payment",
                    amount: khataQrModal.amount,
                    note: "Paid via UPI QR"
                  });
                  if (res) {
                    setKhataQrModal(null);
                    setActiveTxForm(null);
                  }
                }
              : undefined
          }
          onSettingsUpdated={(next) => setUpiSettings(next)}
          onClose={() => setKhataQrModal(null)}
        />
      )}
    </div>
  );
}
