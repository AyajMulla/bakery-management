import { useState } from "react";
import toast from "react-hot-toast";
import { Plus, X, Camera, Layers } from "lucide-react";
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
    barcode: initialData?.barcode || "",
    unitsPerPack: initialData?.category === "Cold Drink" ? "12" : "1",
    packBarcode: ""
  }));

  const [packCount, setPackCount] = useState("");
  const [packBuyingCost, setPackBuyingCost] = useState("");
  const [drinkBuyMode, setDrinkBuyMode] = useState("pack"); // "pack" | "single"
  const [scanTarget, setScanTarget] = useState(null); // "unit" | "pack" | null
  const [lookingUp, setLookingUp] = useState(false);

  const handleDrinkModeChange = (mode) => {
    setDrinkBuyMode(mode);
    if (mode === "single") {
      setPackCount("");
      setPackBuyingCost("");
      setForm((prev) => ({
        ...prev,
        unitsPerPack: "1",
        packBarcode: ""
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        unitsPerPack:
          Number(prev.unitsPerPack) > 1 ? prev.unitsPerPack : "12"
      }));
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "category") {
      const nextColdDrink = value === "Cold Drink";
      setForm({
        ...form,
        category: value,
        capacity: "",
        unitsPerPack: nextColdDrink ? "12" : "1",
        packBarcode: nextColdDrink ? form.packBarcode : ""
      });
      if (nextColdDrink) {
        setDrinkBuyMode("pack");
      } else {
        setPackCount("");
        setPackBuyingCost("");
      }
    } else if (name === "unitsPerPack") {
      const perPack = Number(value) || 0;
      const packs = Number(packCount) || 0;
      const packCost = Number(packBuyingCost) || 0;
      setForm((prev) => ({
        ...prev,
        unitsPerPack: value,
        quantity: packs > 0 && perPack > 0 ? String(packs * perPack) : prev.quantity,
        buyingPrice:
          packCost > 0 && perPack > 0
            ? (packCost / perPack).toFixed(2)
            : prev.buyingPrice
      }));
    } else {
      setForm({ ...form, [name]: value });
    }
  };

  const handlePackCountChange = (val) => {
    setPackCount(val);
    const packs = Number(val);
    const perPack = Math.max(1, Number(form.unitsPerPack) || 1);
    setForm((prev) => ({
      ...prev,
      quantity: !isNaN(packs) && packs > 0 ? String(packs * perPack) : ""
    }));
  };

  const handlePackCostChange = (val) => {
    setPackBuyingCost(val);
    const totalCost = Number(val);
    const perPack = Math.max(1, Number(form.unitsPerPack) || 1);
    setForm((prev) => ({
      ...prev,
      buyingPrice:
        !isNaN(totalCost) && totalCost > 0
          ? (totalCost / perPack).toFixed(2)
          : ""
    }));
  };

  const handleScannedBarcode = async (code) => {
    const target = scanTarget;
    setScanTarget(null);

    if (target === "pack") {
      setForm((prev) => ({ ...prev, packBarcode: code }));
      toast.success(`Pack barcode set: ${code}`);
      return;
    }

    setForm((prev) => ({ ...prev, barcode: code }));
    setLookingUp(true);

    try {
      const res = await api.get(`/products/barcode/${encodeURIComponent(code)}`);
      if (res.data?.foundInStore) {
        toast.error(`Already saved: ${res.data.product?.name}`);
        return;
      }

      const sug = res.data?.suggestion;
      if (res.data?.foundExternal && sug?.name) {
        setForm((prev) => ({
          ...prev,
          barcode: code,
          name: prev.name || sug.name || "",
          category: prev.category || sug.category || "",
          unitsPerPack:
            (prev.category || sug.category) === "Cold Drink" && prev.unitsPerPack === "1"
              ? "12"
              : prev.unitsPerPack,
          capacity:
            prev.capacity ||
            formatCapacityForForm(prev.category || sug.category, sug.capacity)
        }));
        toast.success(`Found: ${sug.name}`);
      } else {
        toast.success(`Barcode ${code} added — enter product name`);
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
      barcode: form.barcode.trim(),
      unitsPerPack:
        form.category === "Cold Drink"
          ? Math.max(1, Number(form.unitsPerPack) || 1)
          : 1,
      packBarcode: form.category === "Cold Drink" ? form.packBarcode.trim() : ""
    });

    setForm({
      name: "",
      category: "",
      capacity: "",
      quantity: "",
      buyingPrice: "",
      sellingPrice: "",
      expiryDate: "",
      barcode: "",
      unitsPerPack: "1",
      packBarcode: ""
    });
    setPackCount("");
    setPackBuyingCost("");
    setDrinkBuyMode("pack");
  };

  const buy = Number(form.buyingPrice);
  const sell = Number(form.sellingPrice);
  const hasMargin =
    form.buyingPrice !== "" &&
    form.sellingPrice !== "" &&
    !isNaN(buy) &&
    !isNaN(sell);
  const unitProfit = sell - buy;
  const marginPct = buy > 0 ? Math.round((unitProfit / buy) * 100) : 0;

  const isColdDrink = form.category === "Cold Drink";

  const drinkOptions =
    isColdDrink &&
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
              ? "Finding product name..."
              : "Fill the boxes below and tap Add Product."}
          </p>
        </div>

        {onCancel && (
          <button
            type="button"
            className="ghost icon-btn"
            onClick={onCancel}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="form-grid">
        <div className="field">
          <label className="field-label" htmlFor="add-name">
            Product Name
          </label>
          <input
            id="add-name"
            name="name"
            placeholder={
              isColdDrink
                ? "e.g. Sprite 500ml / Mixed Cold Drinks"
                : "e.g. Chocolate Cake"
            }
            value={form.name}
            onChange={handleChange}
            required
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="add-category">
            Category
          </label>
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
            <label className="field-label" htmlFor="add-drink-cap">
              Bottle / Can Size
            </label>
            <select
              id="add-drink-cap"
              name="capacity"
              value={form.capacity}
              onChange={handleChange}
              required
            >
              <option value="">Select Size</option>
              {drinkOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        )}

        {form.category === "Bakery" && (
          <div className="field">
            <label className="field-label" htmlFor="add-bakery-cap">
              Weight (grams)
            </label>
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

        {/* COLD DRINK PACK VS SINGLE CHOICE */}
        {isColdDrink && (
          <div
            style={{
              gridColumn: "1 / -1",
              padding: "12px 14px",
              borderRadius: "12px",
              background: "var(--bg)",
              border: "1px solid var(--border-light)",
              display: "flex",
              flexDirection: "column",
              gap: "12px"
            }}
          >
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)" }}>
                How did you buy it?
              </span>
              <button
                type="button"
                className={drinkBuyMode === "pack" ? "primary" : "secondary"}
                style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                onClick={() => handleDrinkModeChange("pack")}
              >
                <Layers size={14} />
                <span>By Pack / Box</span>
              </button>
              <button
                type="button"
                className={drinkBuyMode === "single" ? "primary" : "secondary"}
                style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                onClick={() => handleDrinkModeChange("single")}
              >
                <span>Loose Bottles</span>
              </button>
            </div>

            {drinkBuyMode === "pack" && (
              <>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: "12px"
                  }}
                >
                  <div className="field">
                    <label className="field-label" htmlFor="add-per-pack">
                      Bottles in 1 Pack
                    </label>
                    <input
                      id="add-per-pack"
                      type="number"
                      min="1"
                      name="unitsPerPack"
                      placeholder="e.g. 12"
                      value={form.unitsPerPack}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="add-pack-count">
                      How many Packs?
                    </label>
                    <input
                      id="add-pack-count"
                      type="number"
                      min="1"
                      placeholder="e.g. 2"
                      value={packCount}
                      onChange={(e) => handlePackCountChange(e.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="add-pack-cost">
                      1 Pack Buy Price (₹)
                    </label>
                    <input
                      id="add-pack-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="e.g. 360"
                      value={packBuyingCost}
                      onChange={(e) => handlePackCostChange(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {(form.quantity || form.buyingPrice) && (
                  <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--primary-dark)" }}>
                    {form.quantity ? `Total Bottles: ${form.quantity}` : ""}
                    {form.quantity && form.buyingPrice ? " · " : ""}
                    {form.buyingPrice ? `1 Bottle Cost: ₹${form.buyingPrice}` : ""}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {(!isColdDrink || drinkBuyMode === "single") && (
          <>
            <div className="field">
              <label className="field-label" htmlFor="add-qty">
                {isColdDrink ? "Total Bottles" : "Total Pieces"}
              </label>
              <input
                id="add-qty"
                type="number"
                min="0"
                name="quantity"
                placeholder="e.g. 20"
                value={form.quantity}
                onChange={handleChange}
                required
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="add-buy">
                {isColdDrink ? "1 Bottle Buy Price (₹)" : "Buy Price per Piece (₹)"}
              </label>
              <input
                id="add-buy"
                type="number"
                min="0"
                step="0.01"
                name="buyingPrice"
                placeholder="Cost price"
                value={form.buyingPrice}
                onChange={handleChange}
                required
              />
            </div>
          </>
        )}

        <div className="field">
          <label className="field-label" htmlFor="add-sell">
            {isColdDrink ? "1 Bottle Sell Price (₹)" : "Sell Price per Piece (₹)"}
          </label>
          <input
            id="add-sell"
            type="number"
            min="0"
            step="0.01"
            name="sellingPrice"
            placeholder="Sale price"
            value={form.sellingPrice}
            onChange={handleChange}
            required
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="add-expiry">
            Expiry Date (Optional)
          </label>
          <input
            id="add-expiry"
            type="date"
            name="expiryDate"
            value={form.expiryDate}
            onChange={handleChange}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="add-barcode">
            {isColdDrink ? "Bottle Barcode (Optional)" : "Barcode (Optional)"}
          </label>
          <div style={{ display: "flex", gap: "8px" }}>
            <input
              id="add-barcode"
              name="barcode"
              placeholder={isColdDrink ? "Scan 1 bottle" : "Scan barcode"}
              value={form.barcode}
              onChange={handleChange}
            />
            <button
              type="button"
              className="secondary icon-btn"
              style={{ width: "44px", height: "44px", flexShrink: 0 }}
              onClick={() => setScanTarget("unit")}
              title="Scan barcode"
              aria-label="Scan barcode"
            >
              <Camera size={17} />
            </button>
          </div>
        </div>

        {isColdDrink && drinkBuyMode === "pack" && (
          <div className="field">
            <label className="field-label" htmlFor="add-pack-barcode">
              Pack Box Barcode (Optional)
            </label>
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                id="add-pack-barcode"
                name="packBarcode"
                placeholder="Scan big box / pack"
                value={form.packBarcode}
                onChange={handleChange}
              />
              <button
                type="button"
                className="secondary icon-btn"
                style={{ width: "44px", height: "44px", flexShrink: 0 }}
                onClick={() => setScanTarget("pack")}
                title="Scan pack box barcode"
                aria-label="Scan pack box barcode"
              >
                <Camera size={17} />
              </button>
            </div>
          </div>
        )}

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
              <span
                className={`status-pill ${
                  unitProfit >= 0 ? "pill-success" : "pill-danger"
                }`}
              >
                Unit Margin: {unitProfit >= 0 ? "+" : ""}₹{unitProfit.toFixed(2)} (
                {marginPct}%)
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

      {scanTarget && (
        <BarcodeScannerModal
          title={
            scanTarget === "pack"
              ? "Scan Outer Pack / Case Barcode"
              : "Scan Single Bottle / Item Barcode"
          }
          onDetected={handleScannedBarcode}
          onClose={() => setScanTarget(null)}
        />
      )}
    </div>
  );
}
