import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus,
  X,
  Download,
  ShoppingCart,
  Trash2,
  MessageCircle,
  Copy,
  CheckCircle,
  RotateCcw,
  Camera,
  Printer,
  BookOpen,
  Link2,
  WifiOff,
  QrCode
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../api/api";
import AddProduct from "../components/AddProduct";
import ProductTable from "../components/ProductTable";
import BarcodeScannerModal from "../components/BarcodeScannerModal";
import UpiQrModal from "../components/UpiQrModal";
import { printThermalReceipt } from "../utils/printThermalReceipt";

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
    receipt.khataCustomerName
      ? `Payment: Added to Khata (${receipt.khataCustomerName})`
      : receipt.paymentMethod === "upi"
      ? "Payment: UPI / Online"
      : "Payment: Cash",
    `Date: ${dateStr}`,
    "--------------------------------",
    ...receipt.items.map(
      (item) =>
        `${item.name} x ${item.qty} = ₹${Number(
          item.sellingPrice * item.qty
        ).toLocaleString("en-IN")}`
    ),
    "--------------------------------",
    `*Total: ₹${Number(receipt.billTotal).toLocaleString("en-IN")}*`,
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
  khataCustomers = [],
  isOnline = true,
  pendingSyncCount = 0,
  onAdd,
  onSell,
  onCheckout,
  onAddKhataTx,
  onMoveExpiredToWastage,
  onLinkBarcode,
  onDeleteSale,
  onUpdate,
  onDelete
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [prefillProduct, setPrefillProduct] = useState(null);
  const [prefillKey, setPrefillKey] = useState(0);
  const [linkDraft, setLinkDraft] = useState(null); // { barcode, productId, mode }
  const [linkingBarcode, setLinkingBarcode] = useState(false);
  const [showBillPanel, setShowBillPanel] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [cartQtyById, setCartQtyById] = useState({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMode, setPaymentMode] = useState("cash"); // "cash" | "upi" | "khata"
  const [khataCustomerId, setKhataCustomerId] = useState("");
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [completedReceipt, setCompletedReceipt] = useState(null);
  const [upiQrModal, setUpiQrModal] = useState(null);

  const safeProducts = useMemo(
    () => (Array.isArray(products) ? products : []),
    [products]
  );
  const safeKhata = useMemo(
    () => (Array.isArray(khataCustomers) ? khataCustomers : []),
    [khataCustomers]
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

  const handleAddToBill = (product, qtyToAdd = 1) => {
    const maxStock = Number(product.quantity) || 0;
    if (maxStock <= 0) {
      toast.error(`${product.name} is out of stock`);
      return;
    }

    const addCount = Math.max(1, Number(qtyToAdd) || 1);
    let blocked = false;
    setCartQtyById((prev) => {
      const current = prev[product._id] || 0;
      if (current + addCount > maxStock) {
        blocked = true;
        return prev;
      }
      return { ...prev, [product._id]: current + addCount };
    });

    if (blocked) {
      toast.error(`Only ${maxStock} in stock for ${product.name}`);
      return;
    }

    setCompletedReceipt(null);
    setShowBillPanel(true);
    toast.success(
      addCount > 1
        ? `Added ${addCount} × ${product.name} (1 pack) to bill`
        : `Added ${product.name} to bill`
    );
  };

  const handleBarcodeLookup = async (code) => {
    const rawCode = String(code || "").trim();
    const cleaned = rawCode.toLowerCase();
    if (!cleaned) return;

    const match = safeProducts.find(
      (p) =>
        p.barcode?.trim().toLowerCase() === cleaned ||
        p.packBarcode?.trim().toLowerCase() === cleaned ||
        (Array.isArray(p.extraBarcodes) &&
          p.extraBarcodes.some((b) => b.trim().toLowerCase() === cleaned))
    );

    if (match) {
      const isPackScan = match.packBarcode?.trim().toLowerCase() === cleaned;
      const qtyToAdd = isPackScan
        ? Math.max(1, Number(match.unitsPerPack) || 1)
        : 1;
      handleAddToBill(match, qtyToAdd);
      setBarcodeInput("");
      return;
    }

    // New barcode not in catalog yet -> look up online & let user either link to existing pack OR create new product
    setBarcodeInput("");
    const loadingToast = toast.loading(`Looking up barcode ${rawCode}...`);
    try {
      const res = await api.get(`/products/barcode/${encodeURIComponent(rawCode)}`);
      if (res.data?.foundInStore && res.data?.product) {
        toast.dismiss(loadingToast);
        const qtyToAdd =
          res.data.matchType === "pack"
            ? Math.max(1, Number(res.data.product.unitsPerPack) || 1)
            : 1;
        handleAddToBill(res.data.product, qtyToAdd);
        return;
      }

      const suggestion = res.data?.suggestion || { barcode: rawCode };
      setPrefillProduct({
        barcode: rawCode,
        name: suggestion.name || "",
        category: suggestion.category || "",
        capacity: suggestion.capacity || ""
      });
      setPrefillKey((k) => k + 1);
      setLinkDraft({
        barcode: rawCode,
        productId: safeProducts[0]?._id || "",
        mode: "unit"
      });
      setShowAddForm(true);
      toast.dismiss(loadingToast);

      if (res.data?.foundExternal && suggestion.name) {
        toast.success(`Found "${suggestion.name}"! Save below.`);
      } else {
        toast(`New barcode ${rawCode} — add below or pick old item.`, {
          icon: "🏷️"
        });
      }
    } catch {
      toast.dismiss(loadingToast);
      setPrefillProduct({ barcode: rawCode });
      setPrefillKey((k) => k + 1);
      setLinkDraft({
        barcode: rawCode,
        productId: safeProducts[0]?._id || "",
        mode: "unit"
      });
      setShowAddForm(true);
      toast(`New barcode ${rawCode} — add below or pick old item.`, {
        icon: "🏷️"
      });
    }
  };

  const handleLinkAndBill = async (e) => {
    e.preventDefault();
    if (!linkDraft?.productId || !linkDraft?.barcode || !onLinkBarcode || linkingBarcode) {
      return;
    }

    setLinkingBarcode(true);
    try {
      const updated = await onLinkBarcode(
        linkDraft.productId,
        linkDraft.barcode,
        linkDraft.mode
      );
      if (updated) {
        const qtyToAdd =
          linkDraft.mode === "pack"
            ? Math.max(1, Number(updated.unitsPerPack) || 1)
            : 1;
        handleAddToBill(updated, qtyToAdd);
        setLinkDraft(null);
        setShowAddForm(false);
        setPrefillProduct(null);
      }
    } finally {
      setLinkingBarcode(false);
    }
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
    setPaymentMode("cash");
    setKhataCustomerId("");
  };

  const handleCompleteCheckout = async (modeOverride = null) => {
    if (cartItems.length === 0 || isCheckingOut) return;
    const effectiveMode =
      typeof modeOverride === "string" ? modeOverride : paymentMode;

    if (effectiveMode === "khata" && !khataCustomerId) {
      toast.error("Select a Khata customer or pick Cash / UPI");
      return;
    }

    setIsCheckingOut(true);
    try {
      const payloadItems = cartItems.map((item) => ({
        productId: item.productId,
        qty: item.qty
      }));

      const itemSummary = cartItems
        .map((i) => `${i.name} x${i.qty}`)
        .join(", ");
      const khataCustomer =
        effectiveMode === "khata" && khataCustomerId
          ? safeKhata.find((c) => c._id === khataCustomerId)
          : null;
      const khataTx = khataCustomer
        ? { customerId: khataCustomerId, note: `Bill: ${itemSummary}` }
        : null;

      const result = await onCheckout(payloadItems, effectiveMode, khataTx);
      if (result) {
        if (!result.offlineSaved && khataTx && onAddKhataTx) {
          await onAddKhataTx(khataTx.customerId, {
            type: "credit",
            amount: result.billTotal ?? billTotal,
            note: khataTx.note
          });
        }

        setCompletedReceipt({
          items: cartItems,
          billTotal: result.billTotal ?? billTotal,
          paymentMethod: effectiveMode,
          customerName: khataCustomer?.name || customerName.trim(),
          customerPhone: khataCustomer?.phone || customerPhone.trim(),
          khataCustomerName: khataCustomer?.name || "",
          createdAt: new Date().toISOString()
        });
        setCartQtyById({});
        setPaymentMode("cash");
        setKhataCustomerId("");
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

  const handlePrintReceipt = (width) => {
    if (!completedReceipt) return;
    const ok = printThermalReceipt(completedReceipt, width);
    if (!ok) {
      toast.error("Allow popups to print thermal receipt");
    }
  };

  const handleAdd = async (product) => {
    await onAdd(product);
    setPrefillProduct(null);
    setLinkDraft(null);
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
      "Barcode",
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
      p.barcode || "",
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
              Scan barcodes, build multi-item bills, print 58mm/80mm receipts, or move expired items to wastage.
            </p>
          </div>

          <div className="page-actions">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              style={{
                background: "rgba(255, 255, 255, 0.14)",
                color: "#ffffff",
                border: "1px solid rgba(255, 255, 255, 0.24)"
              }}
            >
              <Camera size={16} />
              <span>Scan Barcode</span>
            </button>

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
              onClick={() => {
                if (showAddForm) {
                  setShowAddForm(false);
                  setPrefillProduct(null);
                } else {
                  setPrefillProduct(null);
                  setPrefillKey((k) => k + 1);
                  setShowAddForm(true);
                }
              }}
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
          <Link
            to="/products"
            className="card-link"
            onClick={() => {
              document.getElementById("product-catalog")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <div className="hero-stat-pill is-clickable">
              <span className="hero-stat-label">Catalog Items</span>
              <span className="hero-stat-value">{safeProducts.length}</span>
            </div>
          </Link>
          <Link
            to="/products?sort=stock-low"
            className="card-link"
            onClick={() => {
              document.getElementById("product-catalog")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <div className="hero-stat-pill is-clickable">
              <span className="hero-stat-label">Units On Hand</span>
              <span className="hero-stat-value">{totalUnits.toLocaleString("en-IN")}</span>
            </div>
          </Link>
          <Link to="/wastage" className="card-link">
            <div className="hero-stat-pill is-clickable">
              <span className="hero-stat-label">Stock Cost (INR)</span>
              <span className="hero-stat-value">{formatINR(stockCostValue)}</span>
            </div>
          </Link>
          <Link to="/reports" className="card-link">
            <div className="hero-stat-pill is-clickable">
              <span className="hero-stat-label">Retail Value (INR)</span>
              <span className="hero-stat-value">{formatINR(retailValue)}</span>
            </div>
          </Link>
          <Link
            to="/products?filter=low"
            className="card-link"
            onClick={() => {
              document.getElementById("product-catalog")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <div className="hero-stat-pill is-clickable">
              <span className="hero-stat-label">Low / Out Alerts</span>
              <span
                className="hero-stat-value"
                style={{ color: lowStockCount > 0 ? "#fde68a" : "#bbf7d0" }}
              >
                {lowStockCount}
              </span>
            </div>
          </Link>
        </div>
      </header>

      {/* QUICK USB / MANUAL BARCODE INPUT BAR */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleBarcodeLookup(barcodeInput);
        }}
        className="card"
        style={{
          padding: "12px 16px",
          display: "flex",
          gap: "10px",
          alignItems: "center",
          flexWrap: "wrap"
        }}
      >
        <input
          type="text"
          placeholder="Scan barcode or type barcode number"
          value={barcodeInput}
          onChange={(e) => setBarcodeInput(e.target.value)}
          style={{ flex: "1 1 240px" }}
        />
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="submit" className="secondary">
            Add to Bill
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => setScannerOpen(true)}
          >
            <Camera size={16} />
            <span>Camera</span>
          </button>
        </div>
      </form>

      {/* LINK BARCODE TO EXISTING PACK / PRODUCT BANNER */}
      {linkDraft && safeProducts.length > 0 && (
        <form
          onSubmit={handleLinkAndBill}
          className="card"
          style={{
            padding: "16px 18px",
            background: "var(--accent-soft)",
            borderColor: "var(--accent-border)",
            display: "flex",
            flexDirection: "column",
            gap: "12px"
          }}
        >
          <div className="section-head" style={{ marginBottom: 0 }}>
            <h3 className="section-title" style={{ fontSize: "0.96rem" }}>
              <Link2 size={17} color="var(--accent)" />
              <span>
                New Barcode ({linkDraft.barcode}) — Already in your shop?
              </span>
            </h3>
            <button
              type="button"
              className="ghost icon-btn"
              onClick={() => setLinkDraft(null)}
              aria-label="Dismiss link banner"
            >
              <X size={16} />
            </button>
          </div>

          <p style={{ fontSize: "0.84rem", color: "var(--text-light)" }}>
            If this bottle is inside an old pack/product, pick it here. Otherwise fill New Product below.
          </p>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}>
            <div className="field" style={{ flex: "2 1 200px" }}>
              <label className="field-label" htmlFor="link-product-select">
                Pick Old Product
              </label>
              <select
                id="link-product-select"
                value={linkDraft.productId}
                onChange={(e) =>
                  setLinkDraft((prev) => ({ ...prev, productId: e.target.value }))
                }
              >
                {safeProducts.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} ({p.quantity} left)
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ flex: "1 1 160px" }}>
              <label className="field-label" htmlFor="link-mode-select">
                Add How Many?
              </label>
              <select
                id="link-mode-select"
                value={linkDraft.mode}
                onChange={(e) =>
                  setLinkDraft((prev) => ({ ...prev, mode: e.target.value }))
                }
              >
                <option value="unit">1 Bottle / Piece</option>
                <option value="pack">1 Full Pack</option>
              </select>
            </div>

            <button
              type="submit"
              className="primary"
              disabled={linkingBarcode}
            >
              <Link2 size={15} />
              <span>{linkingBarcode ? "Saving..." : "Save & Add to Bill"}</span>
            </button>
          </div>
        </form>
      )}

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
        <section className="card liquid-sheet-enter" aria-label="Counter Bill">
          <div className="section-head">
            <h3 className="section-title">
              <ShoppingCart size={18} color="var(--primary)" />
              <span>Counter Bill, Print &amp; WhatsApp Receipt</span>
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

          {(!isOnline || pendingSyncCount > 0) && (
            <div
              style={{
                marginBottom: "12px",
                padding: "10px 14px",
                borderRadius: "12px",
                background: "var(--warning-soft)",
                border: "1px solid var(--warning-border)",
                fontSize: "0.82rem",
                fontWeight: 700,
                color: "var(--primary-dark)",
                display: "flex",
                alignItems: "center",
                gap: "8px"
              }}
            >
              <WifiOff size={15} color="var(--warning)" />
              <span>
                {!isOnline
                  ? "No internet right now — bills save on this phone and sync automatically when internet returns."
                  : `${pendingSyncCount} offline bill(s) saved on phone — syncing to server...`}
              </span>
            </div>
          )}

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
              <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--success)", fontWeight: 800, flexWrap: "wrap" }}>
                <CheckCircle size={20} />
                <span>
                  Sale Recorded · Total {formatINR(completedReceipt.billTotal)}
                </span>
                {completedReceipt.khataCustomerName && (
                  <span className="status-pill pill-warning">
                    Added to Khata: {completedReceipt.khataCustomerName}
                  </span>
                )}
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

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="primary"
                  onClick={() => handlePrintReceipt("58mm")}
                >
                  <Printer size={15} />
                  <span>Print 58mm</span>
                </button>

                <button
                  type="button"
                  className="secondary"
                  onClick={() => handlePrintReceipt("80mm")}
                >
                  <Printer size={15} />
                  <span>Print 80mm</span>
                </button>

                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    setUpiQrModal({
                      amount: completedReceipt.billTotal,
                      note: "Taj Enterprises Bill",
                      allowCheckout: false
                    })
                  }
                >
                  <QrCode size={15} />
                  <span>Show UPI QR</span>
                </button>

                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ textDecoration: "none" }}
                >
                  <button type="button" className="success">
                    <MessageCircle size={16} />
                    <span>WhatsApp Receipt</span>
                  </button>
                </a>

                <button type="button" className="secondary" onClick={handleCopyReceipt}>
                  <Copy size={15} />
                  <span>Copy</span>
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
                  New Bill
                </button>
              </div>
            </div>
          ) : cartItems.length === 0 ? (
            <div style={{ textAlign: "center", padding: "24px 12px", color: "var(--text-light)" }}>
              <p style={{ fontWeight: 700, color: "var(--primary-dark)" }}>
                Your bill cart is empty
              </p>
              <p style={{ fontSize: "0.86rem", marginTop: "4px" }}>
                Tap <strong>+ Bill</strong> on any product card or scan a barcode above.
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

              {/* PAYMENT MODE: CASH / UPI / KHATA */}
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <span className="field-label">Payment Mode</span>
                <div className="filter-pills">
                  <button
                    type="button"
                    className={`filter-pill ${paymentMode === "cash" ? "active" : ""}`}
                    onClick={() => setPaymentMode("cash")}
                  >
                    Cash
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${paymentMode === "upi" ? "active" : ""}`}
                    onClick={() => {
                      setPaymentMode("upi");
                      if (billTotal > 0) {
                        setUpiQrModal({
                          amount: billTotal,
                          note: "Taj Enterprises Bill",
                          allowCheckout: true
                        });
                      }
                    }}
                  >
                    <QrCode size={13} /> UPI / QR
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${paymentMode === "khata" ? "active" : ""}`}
                    onClick={() => setPaymentMode("khata")}
                  >
                    <BookOpen size={13} /> Khata (Udhaar)
                  </button>
                </div>
              </div>

              {paymentMode === "khata" ? (
                <div className="field">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <label className="field-label" htmlFor="bill-khata-customer">
                      Select Khata Customer
                    </label>
                    <Link
                      to="/khata"
                      style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--accent)", textDecoration: "none" }}
                    >
                      + Manage Khata Customers
                    </Link>
                  </div>
                  <select
                    id="bill-khata-customer"
                    value={khataCustomerId}
                    onChange={(e) => setKhataCustomerId(e.target.value)}
                  >
                    <option value="">Choose customer...</option>
                    {safeKhata.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} (Current due: {formatINR(c.balance)})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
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
              )}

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
                    className="secondary"
                    onClick={() =>
                      setUpiQrModal({
                        amount: billTotal,
                        note: "Taj Enterprises Bill",
                        allowCheckout: paymentMode !== "khata"
                      })
                    }
                  >
                    <QrCode size={16} />
                    <span>Show UPI QR</span>
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={isCheckingOut}
                    onClick={() => handleCompleteCheckout()}
                  >
                    <CheckCircle size={16} />
                    <span>
                      {isCheckingOut
                        ? "Processing..."
                        : paymentMode === "khata"
                        ? `Save to Khata · ${formatINR(billTotal)}`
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
          key={prefillKey}
          initialData={prefillProduct}
          onAdd={handleAdd}
          onCancel={() => {
            setShowAddForm(false);
            setPrefillProduct(null);
          }}
        />
      )}

      <ProductTable
        products={products}
        sales={sales}
        cartQtyById={cartQtyById}
        onAddToBill={handleAddToBill}
        onMoveExpiredToWastage={onMoveExpiredToWastage}
        onSell={onSell}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />

      {scannerOpen && (
        <BarcodeScannerModal
          title="Scan Barcode to Add to Bill"
          onDetected={(code) => {
            setScannerOpen(false);
            handleBarcodeLookup(code);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}

      {upiQrModal && (
        <UpiQrModal
          amount={upiQrModal.amount}
          title="Scan & Pay Exact Bill"
          subtitle="Customer scans this QR — amount fills automatically"
          note={upiQrModal.note}
          confirmLabel={
            upiQrModal.allowCheckout
              ? `Payment Received · Complete Bill (${formatINR(upiQrModal.amount)})`
              : ""
          }
          onConfirmPaid={
            upiQrModal.allowCheckout
              ? async () => {
                  setUpiQrModal(null);
                  await handleCompleteCheckout("upi");
                }
              : undefined
          }
          onClose={() => setUpiQrModal(null)}
        />
      )}
    </div>
  );
}
