import { useState } from "react";
import { Plus, X, Download } from "lucide-react";
import toast from "react-hot-toast";
import AddProduct from "../components/AddProduct";
import ProductTable from "../components/ProductTable";

function formatINR(amount) {
  return `₹${Math.round(Number(amount) || 0).toLocaleString("en-IN")}`;
}

export default function ProductsPage({
  products = [],
  sales = [],
  onAdd,
  onSell,
  onUpdate,
  onDelete
}) {
  const [showAddForm, setShowAddForm] = useState(false);

  const safeProducts = Array.isArray(products) ? products : [];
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
              Tap any card to expand full margins, analytics, restock, and edit controls.
            </p>
          </div>

          <div className="page-actions">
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

      {showAddForm && (
        <AddProduct
          onAdd={handleAdd}
          onCancel={() => setShowAddForm(false)}
        />
      )}

      <ProductTable
        products={products}
        sales={sales}
        onSell={onSell}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    </div>
  );
}
