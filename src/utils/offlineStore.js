const CACHE_KEYS = {
  products: "taj_cache_products_v1",
  sales: "taj_cache_sales_v1",
  wastage: "taj_cache_wastage_v1",
  khata: "taj_cache_khata_v1",
  queue: "taj_offline_queue_v1"
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function saveStoreCache({ products, sales, wastage, khataCustomers }) {
  if (Array.isArray(products)) writeJSON(CACHE_KEYS.products, products);
  if (Array.isArray(sales)) writeJSON(CACHE_KEYS.sales, sales);
  if (Array.isArray(wastage)) writeJSON(CACHE_KEYS.wastage, wastage);
  if (Array.isArray(khataCustomers)) writeJSON(CACHE_KEYS.khata, khataCustomers);
}

export function loadStoreCache() {
  return {
    products: readJSON(CACHE_KEYS.products, []),
    sales: readJSON(CACHE_KEYS.sales, []),
    wastage: readJSON(CACHE_KEYS.wastage, []),
    khataCustomers: readJSON(CACHE_KEYS.khata, [])
  };
}

export function loadOfflineQueue() {
  const q = readJSON(CACHE_KEYS.queue, []);
  return Array.isArray(q) ? q : [];
}

export function saveOfflineQueue(queue) {
  writeJSON(CACHE_KEYS.queue, Array.isArray(queue) ? queue : []);
}

export function enqueueOfflineAction(action) {
  const queue = loadOfflineQueue();
  const next = [...queue, action];
  saveOfflineQueue(next);
  return next;
}

export function isNetworkOfflineError(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  return Boolean(err && !err.response);
}

/**
 * Applies queued offline sales/checkouts deterministically onto a snapshot
 * of products, sales, and khataCustomers so reloads while offline stay accurate.
 */
export function applyOfflineQueueToState(
  { products = [], sales = [], khataCustomers = [] },
  queue = []
) {
  if (!Array.isArray(queue) || queue.length === 0) {
    return { products, sales, khataCustomers };
  }

  const nextProducts = products.map((p) => ({ ...p }));
  const productById = new Map(nextProducts.map((p) => [String(p._id), p]));
  const nextSales = [...sales];
  const nextKhata = khataCustomers.map((c) => ({
    ...c,
    transactions: Array.isArray(c.transactions) ? [...c.transactions] : []
  }));
  const khataById = new Map(nextKhata.map((c) => [String(c._id), c]));

  for (const entry of queue) {
    const lineItems =
      entry.kind === "sell"
        ? [{ productId: entry.productId, qty: entry.qty }]
        : Array.isArray(entry.items)
        ? entry.items
        : [];

    let billTotal = 0;
    for (const item of lineItems) {
      const prod = productById.get(String(item.productId));
      const qty = Math.max(1, Number(item.qty) || 1);
      if (!prod) continue;

      const revenue = qty * (Number(prod.sellingPrice) || 0);
      const profit =
        ((Number(prod.sellingPrice) || 0) - (Number(prod.buyingPrice) || 0)) *
        qty;

      prod.quantity = Math.max(0, (Number(prod.quantity) || 0) - qty);
      prod.soldQty = (Number(prod.soldQty) || 0) + qty;
      billTotal += revenue;

      nextSales.push({
        _id: `offline-sale-${entry.id}-${item.productId}`,
        productId: prod._id,
        productName: prod.name,
        quantity: qty,
        total: revenue,
        profit,
        paymentMethod: entry.paymentMethod || "cash",
        date: entry.createdAt,
        offlinePending: true
      });
    }

    if (entry.kind === "checkout" && entry.khataTx?.customerId && billTotal > 0) {
      const cust = khataById.get(String(entry.khataTx.customerId));
      if (cust) {
        cust.balance = (Number(cust.balance) || 0) + billTotal;
        cust.transactions.unshift({
          _id: `offline-tx-${entry.id}`,
          type: "credit",
          amount: billTotal,
          note: entry.khataTx.note || "Offline Bill",
          date: entry.createdAt
        });
      }
    }
  }

  return {
    products: nextProducts,
    sales: nextSales,
    khataCustomers: nextKhata
  };
}
