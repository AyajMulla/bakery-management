import { useState } from "react";
import toast from "react-hot-toast";
import { Plus, X, Camera } from "lucide-react";
import api from "../api/api";
import BarcodeScannerModal from "./BarcodeScannerModal";

const COLD_DRINK_SIZES = [
  "100 ml",
  "150 ml",
  "180 ml",
  "200 ml",
  "250 ml",
  "300 ml",
  "330 ml",
  "350 ml",
  "400 ml",
  "500 ml",
  "600 ml",
  "750 ml",
  "1000 ml",
  "1250 ml",
  "1500 ml",
  "1750 ml",
  "2000 ml",
  "2250 ml",
  "2500 ml"
];

function formatCapacityForForm(category, rawCap) {
  if (!rawCap) return "";
  const num = Number(rawCap);
  if (isNaN(num) || num <= 0) return "";
  if (category === "Cold Drink") return `${num} ml`;
  return String(num);
}

export default function AddProduct({ onAdd, onCancel, initialData = null }) {
  const [form, setForm] = useState(() => ({
    name: initialData?.name || "",
    category: initialData?.category || "",
    capacity: formatCapacityForForm(initialData?.category, initialData?.capacity),
    quantity: "",
    buyingPrice: "",
    sellingPrice: "",
    expiryDate: "",
    barcode: initialData?.barcode || ""
  }));
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "category") {
      setForm({ ...form, category: value, capacity: "" });
    } else {
      setForm({ ...form, [name]: value });
    }
  };

  const handleScannedBarcode = async (code) => {
    setScannerOpen(false);
    setForm((prev) => ({ ...prev, barcode: code }));
    setLookingUp(true);

    try {
      const res = await api.get(`/products/barcode/${encodeURIComponent(code)}`);
      if (res.data?.foundInStore) {
        toast.error(`Already in catalog: ${res.data.product?.name}`);
        return;
      }

      const sug = res.data?.suggestion;
      if (res.data?.foundExternal && sug?.name) {
        setForm((prev) => ({
          ...prev,
          barcode: code,
          name: prev.name || sug.name || "",
          category: prev.category || sug.category || "",
          capacity:
            prev.capacity ||
            formatCapacityForForm(prev.category || sug.category, sug.capacity)
        }));
        toast.success(`Found: ${sug.name}`);
      } else {
        toast.success(`Barcode ${code} set — enter product name`);
      }
    } catch {
      toast.success(`Barcode set: ${code}`);
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    let numericCapacity = Number(form.capacity);

    if (form.category === "Cold Drink") {
      numericCapacity = Number(form.capacity.split(" ")[0]);
    }

    if (isNaN(numericCapacity) || numericCapacity <= 0) {
      toast.error("Please enter a valid capacity");
      return;
    }

    onAdd({
      name: form.name.trim(),
      category: form.category,
      capacity: numericCapacity,
      quantity: Number(form.quantity),
      buyingPrice: Number(form.buyingPrice),
      sellingPrice: Number(form.sellingPrice),
      soldQty: 0,
      expiryDate: form.expiryDate || undefined,
      barcode: form.barcode.trim()
    });

    setForm({
      name: "",
      category: "",
      capacity: "",
      quantity: "",
      buyingPrice: "",
      sellingPrice: "",
      expiryDate: "",
      barcode: ""
    });
  };

  const buy = Number(form.buyingPrice);
  const sell = Number(form.sellingPrice);
  const hasMargin = form.buyingPrice !== "" && form.sellingPrice !== "" && !isNaN(buy) && !isNaN(sell);
  const unitProfit = sell - buy;
  const marginPct = buy > 0 ? Math.round((unitProfit / buy) * 100) : 0;

  const drinkOptions =
    form.category === "Cold Drink" &&
    form.capacity &&
    !COLD_DRINK_SIZES.includes(form.capacity)
      ? [form.capacity, ...COLD_DRINK_SIZES]
      : COLD_DRINK_SIZES;

  return (
    <div className="card" style={{ animation: "fadeIn 0.25s ease-out" }}>
      <div className="section-head">
        <div>
          <h3 className="section-title">
            <Plus size={18} color="var(--primary)" />
            <span>Add New Product</span>
          </h3>
          <p style={{ fontSize: "0.84rem", marginTop: "3px" }}>
            {lookingUp
              ? "Looking up product details from barcode..."
              : "Scan a barcode to auto-fill details, or enter manually."}
          </p>
        </div>

        {onCancel && (
          <button type="button" className="ghost icon-btn" onClick={onCancel} aria-label="Close">
            <X size={18} />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="form-grid">
        <div className="field">
          <label className="field-label" htmlFor="add-name">Product Name</label>
          <input
            id="add-name"
            name="name"
            placeholder="e.g. Butter Croissant"
            value={form.name}
            onChange={handleChange}
            required
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="add-category">Category</label>
          <select
            id="add-category"
            name="category"
            value={form.category}
            onChange={handleChange}
            required
          >
            <option value="">Select Category</option>
            <option value="Bakery">Bakery</option>
            <option value="Cold Drink">Cold Drink</option>
          </select>
        </div>

        {form.category === "Cold Drink" && (
          <div className="field">
            <label className="field-label" htmlFor="add-drink-cap">Bottle / Can Size</label>
            <select
              id="add-drink-cap"
              name="capacity"
              value={form.capacity}
              onChange={handleChange}
              required
            >
              <option value="">Select Size</option>
              {drinkOptions.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>
        )}

        {form.category === "Bakery" && (
          <div className="field">
            <label className="field-label" htmlFor="add-bakery-cap">Weight (grams)</label>
            <input
              id="add-bakery-cap"
              type="number"
              min="1"
              name="capacity"
              placeholder="e.g. 250"
              value={form.capacity}
              onChange={handleChange}
              required
            />
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="add-qty">Stock Quantity</label>
          <input
            id="add-qty"
            type="number"
            min="0"
            name="quantity"
            placeholder="e.g. 24"
            value={form.quantity}
            onChange={handleChange}
            required
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="add-buy">Buying Price (₹)</label>
          <input
            id="add-buy"
            type="number"
            min="0"
            step="0.01"
            name="buyingPrice"
            placeholder="Cost per unit"
            value={form.buyingPrice}
            onChange={handleChange}
            required
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="add-sell">Selling Price (₹)</label>
          <input
            id="add-sell"
            type="number"
            min="0"
            step="0.01"
            name="sellingPrice"
            placeholder="Sale price per unit"
            value={form.sellingPrice}
            onChange={handleChange}
            required
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="add-expiry">Expiry Date (Optional)</label>
          <input
            id="add-expiry"
            type="date"
            name="expiryDate"
            value={form.expiryDate}
            onChange={handleChange}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="add-barcode">Barcode (Optional)</label>
          <div style={{ display: "flex", gap: "8px" }}>
            <input
              id="add-barcode"
              name="barcode"
              placeholder="Scan or type barcode"
              value={form.barcode}
              onChange={handleChange}
            />
            <button
              type="button"
              className="secondary icon-btn"
              style={{ width: "44px", height: "44px", flexShrink: 0 }}
              onClick={() => setScannerOpen(true)}
              title="Scan barcode with camera"
              aria-label="Scan barcode with camera"
            >
              <Camera size={17} />
            </button>
          </div>
        </div>

        <div
          style={{
            gridColumn: "1 / -1",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            paddingTop: "6px",
            borderTop: "1px solid var(--border-light)"
          }}
        >
          <div>
            {hasMargin ? (
              <span className={`status-pill ${unitProfit >= 0 ? "pill-success" : "pill-danger"}`}>
                Unit Margin: {unitProfit >= 0 ? "+" : ""}₹{unitProfit.toFixed(2)} ({marginPct}%)
              </span>
            ) : (
              <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Enter buying &amp; selling prices to preview margin
              </span>
            )}
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            {onCancel && (
              <button type="button" className="ghost" onClick={onCancel}>
                Cancel
              </button>
            )}
            <button type="submit" className="primary">
              <Plus size={16} />
              <span>Add Product</span>
            </button>
          </div>
        </div>
      </form>

      {scannerOpen && (
        <BarcodeScannerModal
          title="Scan Product Barcode"
          onDetected={handleScannedBarcode}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
