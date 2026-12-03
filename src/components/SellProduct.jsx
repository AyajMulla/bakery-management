import { useState } from "react";

export default function SellProduct({ product, onSell }) {
  const maxStock = Number(product.quantity) || 0;
  const [qty, setQty] = useState(1);

  if (maxStock <= 0) {
    return (
      <span className="status-pill pill-danger">
        Out of stock
      </span>
    );
  }

  const updateQty = (next) => {
    if (isNaN(next)) return;
    setQty(Math.max(1, Math.min(maxStock, next)));
  };

  const handleSell = () => {
    const validQty = Math.max(1, Math.min(maxStock, Number(qty) || 1));
    onSell(product._id, validQty);
    setQty(1);
  };

  return (
    <div className="sell-stepper">
      <button
        type="button"
        className="sell-step-btn"
        onClick={() => updateQty(qty - 1)}
        disabled={qty <= 1}
        aria-label="Decrease quantity"
      >
        −
      </button>
      <input
        type="number"
        min="1"
        max={maxStock}
        value={qty}
        onChange={(e) => updateQty(Number(e.target.value))}
        className="sell-qty-input tabular"
        aria-label={`Quantity to sell for ${product.name}`}
      />
      <button
        type="button"
        className="sell-step-btn"
        onClick={() => updateQty(qty + 1)}
        disabled={qty >= maxStock}
        aria-label="Increase quantity"
      >
        +
      </button>
      <button
        type="button"
        className="sell-submit-btn"
        onClick={handleSell}
      >
        Sell
      </button>
    </div>
  );
}
