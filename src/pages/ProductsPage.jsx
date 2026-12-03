import { useMemo, useState } from "react";
import {
  Plus,
  X,
  Download,
  ShoppingCart,
  Trash2,
  MessageCircle,
  Copy,
  CheckCircle,
  RotateCcw
} from "lucide-react";
import toast from "react-hot-toast";
import AddProduct from "../components/AddProduct";
import ProductTable from "../components/ProductTable";

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  })}`;
}

function buildReceiptText(receipt) {
  const dateStr = new Date(receipt.createdAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });

  const lines = [
    "*Taj Enterprises - Bakery & Beverages*",
    receipt.customerName ? `Customer: ${receipt.customerName}` : null,
    `Date: ${dateStr}`,
    "--------------------------------",
    ...receipt.items.map(
      (item) =>
        `${item.name} x ${item.qty} = ₹${Number(
          item.sellingPrice * item.qty
        ).toLocaleString("en-IN")}`
    ),
    "--------------------------------",
    `*Total Paid: ₹${Number(receipt.billTotal).toLocaleString("en-IN")}*`,
    "Thank you for visiting Taj Enterprises!"
  ].filter(Boolean);

  return lines.join("\n");
}

function getWhatsAppUrl(phone, text) {
  const digits = String(phone || "").replace(/\D/g, "");
  const formattedPhone =
    digits.length === 10 ? `91${digits}` : digits.length >= 11 ? digits : "";
  const encoded = encodeURIComponent(text);
  return formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export default function ProductsPage({
  products = [],
  sales = [],
  lastSale = null,
  onAdd,
  onSell,
  onCheckout,
  onDeleteSale,
  onUpdate,
  onDelete
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [showBillPanel, setShowBillPanel] = useState(false);
  const [cartQtyById, setCartQtyById] = useState({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [completedReceipt, setCompletedReceipt] = useState(null);

  const safeProducts = useMemo(
    () => (Array.isArray(products) ? products : []),
    [products]
  );

  const totalUnits = safeProducts.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0);
  const stockCostValue = safeProducts.reduce(
    (sum, p) => sum + (Number(p.quantity) || 0) * (Number(p.buyingPrice) || 0),
    0
  );
  const retailValue = safeProducts.reduce(
    (sum, p) => sum + (Number(p.quantity) || 0) * (Number(p.sellingPrice) || 0),
    0
  );
  const lowStockCount = safeProducts.filter((p) => (Number(p.quantity) || 0) <= 5).length;

  const cartItems = useMemo(() => {
    const productMap = new Map(safeProducts.map((p) => [p._id, p]));
    return Object.entries(cartQtyById)
      .map(([id, qty]) => {
        const product = productMap.get(id);
        if (!product || qty <= 0) return null;
        const maxStock = Number(product.quantity) || 0;
        if (maxStock <= 0) return null;
        return {
          productId: id,
          name: product.name,
          sellingPrice: Number(product.sellingPrice) || 0,
          buyingPrice: Number(product.buyingPrice) || 0,
          maxStock,
          qty: Math.min(qty, maxStock)
        };
      })
      .filter(Boolean);
  }, [cartQtyById, safeProducts]);

  const billTotal = cartItems.reduce(
    (sum, item) => sum + item.sellingPrice * item.qty,
    0
  );
  const billProfit = cartItems.reduce(
    (sum, item) => sum + (item.sellingPrice - item.buyingPrice) * item.qty,
    0
  );
  const billCount = cartItems.reduce((sum, item) => sum + item.qty, 0);

  const handleAddToBill = (product) => {
    const maxStock = Number(product.quantity) || 0;
    if (maxStock <= 0) {
      toast.error(`${product.name} is out of stock`);
      return;
    }

    setCartQtyById((prev) => {
      const current = prev[product._id] || 0;
      if (current >= maxStock) {
        toast.error(`Only ${maxStock} in stock for ${product.name}`);
        return prev;
      }
      return { ...prev, [product._id]: current + 1 };
    });
    setCompletedReceipt(null);
    setShowBillPanel(true);
    toast.success(`Added ${product.name} to bill`);
  };

  const updateCartItemQty = (productId, nextQty, maxStock) => {
    if (nextQty <= 0) {
      setCartQtyById((prev) => {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      });
      return;
    }
    setCartQtyById((prev) => ({
      ...prev,
      [productId]: Math.min(maxStock, nextQty)
    }));
  };

  const handleClearCart = () => {
    setCartQtyById({});
    setCustomerName("");
    setCustomerPhone("");
  };

  const handleCompleteCheckout = async () => {
    if (cartItems.length === 0 || isCheckingOut) return;

    setIsCheckingOut(true);
    try {
      const payloadItems = cartItems.map((item) => ({
        productId: item.productId,
        qty: item.qty
      }));

      const result = await onCheckout(payloadItems);
      if (result) {
        setCompletedReceipt({
          items: cartItems,
          billTotal: result.billTotal ?? billTotal,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          createdAt: new Date().toISOString()
        });
        setCartQtyById({});
        setShowBillPanel(true);
      }
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleCopyReceipt = async () => {
    if (!completedReceipt) return;
    try {
      await navigator.clipboard.writeText(buildReceiptText(completedReceipt));
      toast.success("Receipt copied to clipboard");
    } catch {
      toast.error("Could not copy receipt");
    }
  };

  const handleAdd = async (product) => {
    await onAdd(product);
    setShowAddForm(false);
  };

  const handleExportCSV = () => {
    if (safeProducts.length === 0) {
      toast.error("No products to export");
      return;
    }

    const headers = [
      "Name",
      "Category",
      "Capacity",
      "Stock Quantity",
      "Sold Qty",
      "Buying Price (INR)",
      "Selling Price (INR)",
      "Expiry Date"
    ];

    const rows = safeProducts.map((p) => [
      `"${String(p.name || "").replace(/"/g, '""')}"`,
      p.category || "",
      p.capacity || 0,
      p.quantity || 0,
      p.soldQty || 0,
      p.buyingPrice || 0,
      p.sellingPrice || 0,
      p.expiryDate ? String(p.expiryDate).split("T")[0] : ""
    ]);

    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `taj-bakery-inventory-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Inventory exported to CSV");
  };

  const receiptText = completedReceipt ? buildReceiptText(completedReceipt) : "";
  const whatsappHref = completedReceipt
    ? getWhatsAppUrl(completedReceipt.customerPhone, receiptText)
    : "#";

  return (
    <div className="container">
      {/* REDESIGNED HEADER WITH SUMMARY TILES */}
      <header className="products-hero">
        <div className="products-hero-top">
          <div>
            <span
              className="page-eyebrow"
              style={{ color: "var(--secondary)", marginBottom: "4px" }}
            >
              Inventory &amp; Counter POS · INR (₹)
            </span>
            <h2 className="products-hero-title">Products Catalog</h2>
            <p className="products-hero-sub">
              Use Quick Sell for single items or + Bill for multi-item customer receipts.
            </p>
          </div>

          <div className="page-actions">
            <button
              type="button"
              onClick={() => setShowBillPanel((prev) => !prev)}
              style={{
                background: billCount > 0 ? "var(--secondary)" : "rgba(255, 255, 255, 0.14)",
                color: "#ffffff",
                border: "1px solid rgba(255, 255, 255, 0.28)"
              }}
            >
              <ShoppingCart size={16} />
              <span>
                {billCount > 0
                  ? `Bill (${billCount}) · ${formatINR(billTotal)}`
                  : "Counter Bill"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              style={{
                background: "rgba(255, 255, 255, 0.14)",
                color: "#ffffff",
                border: "1px solid rgba(255, 255, 255, 0.24)"
              }}
            >
              <Download size={16} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              style={{
                background: "#ffffff",
                color: "var(--primary-dark)",
                boxShadow: "0 4px 14px rgba(0, 0, 0, 0.18)"
              }}
            >
              {showAddForm ? <X size={17} /> : <Plus size={17} />}
              <span>{showAddForm ? "Close Form" : "Add Product"}</span>
            </button>
          </div>
        </div>

        <div className="products-hero-stats">
          <div className="hero-stat-pill">
            <span className="hero-stat-label">Catalog Items</span>
            <span className="hero-stat-value">{safeProducts.length}</span>
          </div>
          <div className="hero-stat-pill">
            <span className="hero-stat-label">Units On Hand</span>
            <span className="hero-stat-value">{totalUnits.toLocaleString("en-IN")}</span>
          </div>
          <div className="hero-stat-pill">
            <span className="hero-stat-label">Stock Cost (INR)</span>
            <span className="hero-stat-value">{formatINR(stockCostValue)}</span>
          </div>
          <div className="hero-stat-pill">
            <span className="hero-stat-label">Retail Value (INR)</span>
            <span className="hero-stat-value">{formatINR(retailValue)}</span>
          </div>
          <div className="hero-stat-pill">
            <span className="hero-stat-label">Low / Out Alerts</span>
            <span
              className="hero-stat-value"
              style={{ color: lowStockCount > 0 ? "#fde68a" : "#bbf7d0" }}
            >
              {lowStockCount}
            </span>
          </div>
        </div>
      </header>

      {/* UNDO LAST SALE QUICK BANNER */}
      {lastSale && onDeleteSale && (
        <div
          className="card"
          style={{
            padding: "12px 18px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            background: "var(--secondary-light)"
          }}
        >
          <span style={{ fontSize: "0.88rem", fontWeight: 700, color: "var(--primary-dark)" }}>
            Last sale: {lastSale.quantity} × {lastSale.productName} ({formatINR(lastSale.total)})
          </span>
          <button
            type="button"
            className="ghost"
            onClick={() => onDeleteSale(lastSale._id)}
            style={{
              padding: "6px 12px",
              fontSize: "0.82rem",
              background: "#ffffff",
              color: "var(--danger)",
              borderColor: "var(--danger-border)"
            }}
          >
            <RotateCcw size={14} />
            <span>Undo Last Sale</span>
          </button>
        </div>
      )}

      {/* MULTI-ITEM COUNTER BILL PANEL */}
      {showBillPanel && (
        <section className="card" aria-label="Counter Bill">
          <div className="section-head">
            <h3 className="section-title">
              <ShoppingCart size={18} color="var(--primary)" />
              <span>Counter Bill &amp; WhatsApp Receipt</span>
            </h3>
            <button
              type="button"
              className="ghost icon-btn"
              onClick={() => setShowBillPanel(false)}
              aria-label="Close Counter Bill"
            >
              <X size={17} />
            </button>
          </div>

          {completedReceipt ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "14px",
                padding: "16px",
                borderRadius: "14px",
                background: "var(--success-soft)",
                border: "1px solid var(--success-border)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--success)", fontWeight: 800 }}>
                <CheckCircle size={20} />
                <span>
                  Sale Recorded · Total {formatINR(completedReceipt.billTotal)}
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "0.88rem" }}>
                {completedReceipt.items.map((item) => (
                  <div
                    key={item.productId}
                    style={{ display: "flex", justifyContent: "space-between", gap: "10px" }}
                  >
                    <span>
                      {item.name} × {item.qty}
                    </span>
                    <strong className="tabular">
                      {formatINR(item.sellingPrice * item.qty)}
                    </strong>
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ textDecoration: "none" }}
                >
                  <button type="button" className="success">
                    <MessageCircle size={16} />
                    <span>Send WhatsApp Receipt</span>
                  </button>
                </a>

                <button type="button" className="secondary" onClick={handleCopyReceipt}>
                  <Copy size={15} />
                  <span>Copy Receipt</span>
                </button>

                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    setCompletedReceipt(null);
                    setCustomerName("");
                    setCustomerPhone("");
                  }}
                >
                  Start New Bill
                </button>
              </div>
            </div>
          ) : cartItems.length === 0 ? (
            <div style={{ textAlign: "center", padding: "24px 12px", color: "var(--text-light)" }}>
              <p style={{ fontWeight: 700, color: "var(--primary-dark)" }}>
                Your bill cart is empty
              </p>
              <p style={{ fontSize: "0.86rem", marginTop: "4px" }}>
                Tap <strong>+ Bill</strong> on any bakery or drink card below to build a multi-item bill.
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div className="alert-list">
                {cartItems.map((item) => (
                  <div key={item.productId} className="alert-item" style={{ flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontWeight: 700, color: "var(--primary-dark)" }}>
                        {item.name}
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        {formatINR(item.sellingPrice)} each · {item.maxStock} in stock
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                      <div className="sell-stepper">
                        <button
                          type="button"
                          className="sell-step-btn"
                          onClick={() =>
                            updateCartItemQty(item.productId, item.qty - 1, item.maxStock)
                          }
                          aria-label={`Decrease ${item.name}`}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={item.maxStock}
                          value={item.qty}
                          onChange={(e) =>
                            updateCartItemQty(
                              item.productId,
                              Number(e.target.value) || 1,
                              item.maxStock
                            )
                          }
                          className="sell-qty-input tabular"
                        />
                        <button
                          type="button"
                          className="sell-step-btn"
                          onClick={() =>
                            updateCartItemQty(item.productId, item.qty + 1, item.maxStock)
                          }
                          disabled={item.qty >= item.maxStock}
                          aria-label={`Increase ${item.name}`}
                        >
                          +
                        </button>
                      </div>

                      <strong className="tabular" style={{ minWidth: "74px", textAlign: "right" }}>
                        {formatINR(item.sellingPrice * item.qty)}
                      </strong>

                      <button
                        type="button"
                        className="manage-btn danger-soft"
                        onClick={() => updateCartItemQty(item.productId, 0, item.maxStock)}
                        title="Remove from bill"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="bill-customer-name">
                    Customer Name (Optional)
                  </label>
                  <input
                    id="bill-customer-name"
                    placeholder="e.g. Rahul Sharma"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="bill-customer-phone">
                    WhatsApp Number (Optional)
                  </label>
                  <input
                    id="bill-customer-phone"
                    type="tel"
                    placeholder="10-digit mobile for receipt"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                  paddingTop: "12px",
                  borderTop: "1px solid var(--border-light)"
                }}
              >
                <div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 700 }}>
                    Bill Total ({billCount} items)
                  </div>
                  <div className="tabular" style={{ fontFamily: "var(--font-heading)", fontSize: "1.55rem", fontWeight: 800, color: "var(--primary-dark)" }}>
                    {formatINR(billTotal)}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "var(--success)", fontWeight: 700 }}>
                    Est. profit: +{formatINR(billProfit)}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <button type="button" className="ghost" onClick={handleClearCart}>
                    Clear Bill
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={isCheckingOut}
                    onClick={handleCompleteCheckout}
                  >
                    <CheckCircle size={16} />
                    <span>
                      {isCheckingOut
                        ? "Processing..."
                        : `Complete Bill · ${formatINR(billTotal)}`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {showAddForm && (
        <AddProduct
          onAdd={handleAdd}
          onCancel={() => setShowAddForm(false)}
        />
      )}

      <ProductTable
        products={products}
        sales={sales}
        cartQtyById={cartQtyById}
        onAddToBill={handleAddToBill}
        onSell={onSell}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    </div>
  );
}
