import { useState, useEffect, useCallback, useRef } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import toast, { Toaster } from "react-hot-toast";
import api from "./api/api";
import {
  saveStoreCache,
  loadStoreCache,
  loadOfflineQueue,
  saveOfflineQueue,
  enqueueOfflineAction,
  applyOfflineQueueToState,
  isNetworkOfflineError
} from "./utils/offlineStore";

import Navbar from "./components/Navbar";
import DashboardPage from "./pages/DashboardPage";
import ProductsPage from "./pages/ProductsPage";
import ReportsPage from "./pages/ReportsPage";
import WastagePage from "./pages/WastagePage";

import LoginPage from "./pages/LoginPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import UsersPage from "./pages/UsersPage";
import KhataPage from "./pages/KhataPage";

import { AuthProvider, useAuth } from "./auth/AuthContext";
import ProtectedRoute from "./auth/ProtectedRoute";

import "./index.css";

function AppContent({ isAuthenticated }) {
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [wastage, setWastage] = useState([]);
  const [khataCustomers, setKhataCustomers] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSale, setLastSale] = useState(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(
    () => loadOfflineQueue().length
  );
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const syncLockRef = useRef(false);

  // ✅ DATE FILTER STATE (THIS WAS MISSING)
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  /* =========================
     FETCH PRODUCTS + SALES + WASTAGE + KHATA (WITH OFFLINE CACHE FALLBACK)
  ========================= */
  const loadAllData = useCallback(async ({ showSuccessToast = false } = {}) => {
    try {
      const [productsRes, salesRes, wastageRes, khataRes] = await Promise.all([
        api.get("/products"),
        api.get("/sales"),
        api.get("/wastage"),
        api.get("/khata").catch(() => ({ data: [] }))
      ]);

      const freshProducts = productsRes.data;
      const freshSales = salesRes.data;
      const freshWastage = wastageRes.data;
      const freshKhata = Array.isArray(khataRes.data) ? khataRes.data : [];

      saveStoreCache({
        products: freshProducts,
        sales: freshSales,
        wastage: freshWastage,
        khataCustomers: freshKhata
      });

      const queue = loadOfflineQueue();
      const merged = applyOfflineQueueToState(
        { products: freshProducts, sales: freshSales, khataCustomers: freshKhata },
        queue
      );

      setProducts(merged.products);
      setSales(merged.sales);
      setWastage(freshWastage);
      setKhataCustomers(merged.khataCustomers);
      setPendingSyncCount(queue.length);

      if (showSuccessToast) {
        toast.success("Data synced");
      }
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        const cached = loadStoreCache();
        const queue = loadOfflineQueue();
        const merged = applyOfflineQueueToState(cached, queue);
        setProducts(merged.products);
        setSales(merged.sales);
        setWastage(cached.wastage);
        setKhataCustomers(merged.khataCustomers);
        setPendingSyncCount(queue.length);
        if (showSuccessToast) {
          toast("Offline — showing saved phone data", { icon: "📶" });
        }
        return;
      }
      if (err.response?.status !== 401) {
        toast.error("Failed to load data");
      }
    }
  }, []);

  const syncOfflineQueue = useCallback(
    async ({ silentIfEmpty = true } = {}) => {
      if (syncLockRef.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        if (!silentIfEmpty) toast.error("Still offline — connect internet to sync");
        return;
      }

      const initialQueue = loadOfflineQueue();
      if (initialQueue.length === 0) {
        if (!silentIfEmpty) toast.success("All bills already synced");
        return;
      }

      syncLockRef.current = true;
      setIsSyncingOffline(true);
      let remaining = [...initialQueue];
      let syncedCount = 0;

      try {
        while (remaining.length > 0) {
          const item = remaining[0];
          if (item.kind === "sell") {
            await api.post("/sales/sell", {
              productId: item.productId,
              qty: item.qty,
              paymentMethod: item.paymentMethod || "cash"
            });
          } else if (item.kind === "checkout") {
            const res = await api.post("/sales/checkout", {
              items: item.items,
              paymentMethod: item.paymentMethod || "cash"
            });
            if (item.khataTx?.customerId) {
              await api.post(`/khata/${item.khataTx.customerId}/transaction`, {
                type: "credit",
                amount: res.data?.billTotal ?? item.khataTx.fallbackTotal ?? 0,
                note: item.khataTx.note || "Synced offline bill"
              });
            }
          }

          remaining = remaining.slice(1);
          saveOfflineQueue(remaining);
          setPendingSyncCount(remaining.length);
          syncedCount += 1;
        }

        if (syncedCount > 0) {
          toast.success(`Synced ${syncedCount} offline bill${syncedCount === 1 ? "" : "s"}`);
          await loadAllData();
        }
      } catch (err) {
        if (syncedCount > 0) {
          await loadAllData();
        }
        if (isNetworkOfflineError(err)) {
          if (!silentIfEmpty) {
            toast("Connection dropped — remaining bills stay saved offline", { icon: "📶" });
          }
        } else {
          toast.error(err.response?.data?.message || "Could not sync an offline bill");
        }
      } finally {
        syncLockRef.current = false;
        setIsSyncingOffline(false);
      }
    },
    [loadAllData]
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    loadAllData().then(() => {
      if (navigator.onLine && loadOfflineQueue().length > 0) {
        syncOfflineQueue({ silentIfEmpty: true });
      }
    });
  }, [isAuthenticated, loadAllData, syncOfflineQueue]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const handleOnline = () => {
      setIsOnline(true);
      if (loadOfflineQueue().length > 0) {
        syncOfflineQueue({ silentIfEmpty: true });
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast("Offline mode — bills will save on this phone", { icon: "📶" });
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [isAuthenticated, syncOfflineQueue]);

  const handleRefreshData = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await loadAllData({ showSuccessToast: true });
    } finally {
      setIsRefreshing(false);
    }
  };

  /* =========================
     ADD PRODUCT
  ========================= */
  const handleAddProduct = async (product) => {
    try {
      const res = await api.post("/products", product);
      setProducts((prev) => [...prev, res.data]);
      toast.success("Product added");
    } catch (err) {
      toast.error(err.response?.data?.message || "Add failed");
    }
  };

  /* =========================
     SELL PRODUCT (ONLINE + OFFLINE QUEUE)
  ========================= */
  const handleSellProduct = async (id, qty) => {
    const queueOfflineSell = () => {
      const targetProd = products.find((p) => p._id === id);
      if (!targetProd || qty > (Number(targetProd.quantity) || 0)) {
        toast.error("Insufficient stock");
        return;
      }

      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: "sell",
        productId: id,
        qty,
        paymentMethod: "cash",
        createdAt: new Date().toISOString()
      };
      const nextQueue = enqueueOfflineAction(entry);
      const updated = applyOfflineQueueToState(
        { products, sales, khataCustomers },
        [entry]
      );
      setProducts(updated.products);
      setSales(updated.sales);
      setLastSale(updated.sales[updated.sales.length - 1]);
      setPendingSyncCount(nextQueue.length);
      toast.success("Saved offline — will sync when online");
    };

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      queueOfflineSell();
      return;
    }

    try {
      const res = await api.post("/sales/sell", {
        productId: id,
        qty,
        paymentMethod: "cash"
      });

      setProducts((prev) =>
        prev.map((p) => (p._id === id ? res.data.product : p))
      );
      setSales((prev) => [...prev, res.data.sale]);
      setLastSale(res.data.sale);

      toast.success("Product sold");
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        queueOfflineSell();
        return;
      }
      toast.error(err.response?.data?.message || "Sell failed");
    }
  };

  /* =========================
     MULTI-ITEM BILL CHECKOUT (ONLINE + OFFLINE QUEUE)
  ========================= */
  const handleCheckoutBill = async (items, paymentMethod = "cash", khataTx = null) => {
    const queueOfflineCheckout = () => {
      const productMap = new Map(products.map((p) => [String(p._id), p]));
      let billTotal = 0;
      let billProfit = 0;

      for (const item of items) {
        const prod = productMap.get(String(item.productId));
        const qty = Number(item.qty) || 0;
        if (!prod || qty <= 0 || qty > (Number(prod.quantity) || 0)) {
          toast.error(`Not enough stock for ${prod?.name || "item"}`);
          return null;
        }
        billTotal += (Number(prod.sellingPrice) || 0) * qty;
        billProfit +=
          ((Number(prod.sellingPrice) || 0) - (Number(prod.buyingPrice) || 0)) *
          qty;
      }

      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: "checkout",
        items,
        paymentMethod,
        khataTx: khataTx ? { ...khataTx, fallbackTotal: billTotal } : null,
        createdAt: new Date().toISOString()
      };
      const nextQueue = enqueueOfflineAction(entry);
      const updated = applyOfflineQueueToState(
        { products, sales, khataCustomers },
        [entry]
      );
      setProducts(updated.products);
      setSales(updated.sales);
      setKhataCustomers(updated.khataCustomers);
      if (updated.sales.length > 0) {
        setLastSale(updated.sales[updated.sales.length - 1]);
      }
      setPendingSyncCount(nextQueue.length);

      toast.success(
        `Saved offline (₹${Number(billTotal).toLocaleString("en-IN")}) — will sync later`
      );
      return { offlineSaved: true, billTotal, billProfit };
    };

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return queueOfflineCheckout();
    }

    try {
      const res = await api.post("/sales/checkout", {
        items,
        paymentMethod
      });

      const updatedMap = new Map(
        (res.data.products || []).map((p) => [p._id, p])
      );

      setProducts((prev) =>
        prev.map((p) => updatedMap.get(p._id) || p)
      );

      if (Array.isArray(res.data.sales) && res.data.sales.length > 0) {
        setSales((prev) => [...prev, ...res.data.sales]);
        setLastSale(res.data.sales[res.data.sales.length - 1]);
      }

      toast.success(
        `Bill completed (₹${Number(res.data.billTotal || 0).toLocaleString("en-IN")})`
      );
      return res.data;
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        return queueOfflineCheckout();
      }
      toast.error(err.response?.data?.message || "Checkout failed");
      return null;
    }
  };

  /* =========================
     REVERSE / DELETE SALE
  ========================= */
  const handleDeleteSale = async (id) => {
    if (String(id).startsWith("offline-sale-")) {
      toast.error("Sync pending offline bill first before reversing");
      return;
    }
    if (!window.confirm("Reverse this sale and restore stock?")) return;

    try {
      const res = await api.delete(`/sales/${id}`);
      setSales((prev) => prev.filter((s) => s._id !== id));
      if (res.data?.product) {
        setProducts((prev) =>
          prev.map((p) =>
            p._id === res.data.product._id ? res.data.product : p
          )
        );
      }
      setLastSale((prev) => (prev?._id === id ? null : prev));
      toast.success(
        res.data?.product
          ? "Sale reversed and stock restored"
          : "Sale record deleted"
      );
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to reverse sale");
    }
  };

  /* =========================
     UPDATE PRODUCT
  ========================= */
  const handleUpdateProduct = async (product) => {
    try {
      const res = await api.put(
        `/products/${product._id}`,
        product
      );

      setProducts((prev) =>
        prev.map((p) =>
          p._id === product._id ? res.data : p
        )
      );

      toast.success("Product updated");
    } catch (err) {
      toast.error(err.response?.data?.message || "Update failed");
    }
  };

  /* =========================
     DELETE PRODUCT
  ========================= */
  const handleDeleteProduct = async (id) => {
    if (!window.confirm("Delete product?")) return;

    try {
      await api.delete(`/products/${id}`);
      setProducts((prev) =>
        prev.filter((p) => p._id !== id)
      );
      toast.success("Product deleted");
    } catch (err) {
      toast.error(err.response?.data?.message || "Delete failed");
    }
  };

  /* =========================
     LINK BARCODE TO EXISTING PRODUCT
  ========================= */
  const handleLinkBarcode = async (productId, barcode, mode = "unit") => {
    try {
      const res = await api.post(`/products/${productId}/link-barcode`, {
        barcode,
        mode
      });
      setProducts((prev) =>
        prev.map((p) => (p._id === productId ? res.data : p))
      );
      toast.success(
        mode === "pack"
          ? `Linked pack barcode to ${res.data.name}`
          : `Linked bottle barcode to ${res.data.name}`
      );
      return res.data;
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to link barcode");
      return null;
    }
  };

  /* =========================
     LOG WASTAGE
  ========================= */
  const handleLogWastage = async (productId, quantity, reason) => {
    try {
      const res = await api.post("/wastage", {
        productId,
        quantity,
        reason
      });

      // Update product stock
      setProducts((prev) =>
        prev.map((p) =>
          p._id === productId ? res.data.product : p
        )
      );

      // Append new wastage record
      setWastage((prev) => [res.data.wastage, ...prev]);

      toast.success("Wastage logged successfully");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to log wastage");
    }
  };

  /* =========================
     DELETE WASTAGE RECORD
  ========================= */
  const handleDeleteWastage = async (id) => {
    if (!window.confirm("Delete this wastage record and restore stock?")) return;

    try {
      const res = await api.delete(`/wastage/${id}`);
      setWastage((prev) => prev.filter((w) => w._id !== id));
      if (res.data?.product) {
        setProducts((prev) =>
          prev.map((p) =>
            p._id === res.data.product._id ? res.data.product : p
          )
        );
      }
      toast.success(
        res.data?.product
          ? "Wastage deleted and stock restored"
          : "Wastage record deleted"
      );
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete wastage record");
    }
  };

  /* =========================
     1-TAP MOVE EXPIRED TO WASTAGE
  ========================= */
  const handleMoveExpiredToWastage = async (product) => {
    const qty = Number(product?.quantity) || 0;
    if (!product?._id || qty <= 0) {
      toast.error("No remaining stock to move to wastage");
      return;
    }

    if (
      !window.confirm(
        `Move all ${qty} expired unit(s) of "${product.name}" to Wastage?`
      )
    ) {
      return;
    }

    await handleLogWastage(product._id, qty, "Expired");
  };

  /* =========================
     KHATA (UDHAAR) HANDLERS
  ========================= */
  const handleCreateKhataCustomer = async (payload) => {
    try {
      const res = await api.post("/khata", payload);
      setKhataCustomers((prev) => [res.data, ...prev]);
      toast.success(`Added ${res.data.name} to Khata`);
      return res.data;
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add Khata customer");
      return null;
    }
  };

  const handleKhataTransaction = async (customerId, payload) => {
    try {
      const res = await api.post(`/khata/${customerId}/transaction`, payload);
      setKhataCustomers((prev) =>
        prev.map((c) => (c._id === customerId ? res.data : c))
      );
      toast.success(
        payload.type === "credit"
          ? `Added ₹${Number(payload.amount).toLocaleString("en-IN")} Udhaar`
          : `Recorded ₹${Number(payload.amount).toLocaleString("en-IN")} payment`
      );
      return res.data;
    } catch (err) {
      toast.error(err.response?.data?.message || "Khata update failed");
      return null;
    }
  };

  const handleDeleteKhataCustomer = async (id) => {
    if (!window.confirm("Remove this customer from Khata?")) return;

    try {
      await api.delete(`/khata/${id}`);
      setKhataCustomers((prev) => prev.filter((c) => c._id !== id));
      toast.success("Khata customer removed");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete customer");
    }
  };

  const navProps = {
    products,
    sales,
    khataCustomers,
    onRefresh: handleRefreshData,
    isRefreshing,
    isOnline,
    pendingSyncCount,
    isSyncingOffline,
    onSyncOffline: () => syncOfflineQueue({ silentIfEmpty: false })
  };

  return (
    <Routes>
          {/* ================= PUBLIC ================= */}
          <Route
            path="/login"
            element={
              isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />
            }
          />
          <Route
            path="/forgot-password"
            element={<ForgotPasswordPage />}
          />

          {/* ================= PRODUCTS ================= */}
          <Route
            path="/products"
            element={
              <ProtectedRoute>
                <Navbar {...navProps}>
                  <ProductsPage
                    products={products}
                    sales={sales}
                    lastSale={lastSale}
                    khataCustomers={khataCustomers}
                    isOnline={isOnline}
                    pendingSyncCount={pendingSyncCount}
                    onAdd={handleAddProduct}
                    onSell={handleSellProduct}
                    onCheckout={handleCheckoutBill}
                    onAddKhataTx={handleKhataTransaction}
                    onMoveExpiredToWastage={handleMoveExpiredToWastage}
                    onLinkBarcode={handleLinkBarcode}
                    onDeleteSale={handleDeleteSale}
                    onUpdate={handleUpdateProduct}
                    onDelete={handleDeleteProduct}
                  />
                </Navbar>
              </ProtectedRoute>
            }
          />

          {/* ================= DASHBOARD ================= */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Navbar {...navProps}>
                  <DashboardPage
                    products={products}
                    sales={sales}
                    wastage={wastage}
                    khataCustomers={khataCustomers}
                    pendingSyncCount={pendingSyncCount}
                    onMoveExpiredToWastage={handleMoveExpiredToWastage}
                  />
                </Navbar>
              </ProtectedRoute>
            }
          />

          {/* ================= REPORTS ================= */}
          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <Navbar {...navProps}>
                  <ReportsPage
                    sales={sales}
                    fromDate={fromDate}
                    toDate={toDate}
                    setFromDate={setFromDate}
                    setToDate={setToDate}
                    onDeleteSale={handleDeleteSale}
                  />
                </Navbar>
              </ProtectedRoute>
            }
          />
          {/* ================= WASTAGE ================= */}
          <Route
            path="/wastage"
            element={
               <ProtectedRoute>
                 <Navbar {...navProps}>
                   <WastagePage
                     products={products}
                     wastage={wastage}
                     onLogWastage={handleLogWastage}
                     onDeleteWastage={handleDeleteWastage}
                   />
                 </Navbar>
               </ProtectedRoute>
            }
          />
          {/* ================= KHATA / CREDIT ================= */}
          <Route
            path="/khata"
            element={
              <ProtectedRoute>
                <Navbar {...navProps}>
                  <KhataPage
                    customers={khataCustomers}
                    onCreateCustomer={handleCreateKhataCustomer}
                    onRecordTransaction={handleKhataTransaction}
                    onDeleteCustomer={handleDeleteKhataCustomer}
                  />
                </Navbar>
              </ProtectedRoute>
            }
          />
          {/* ================= OWNERS & TEAM ================= */}
          <Route
            path="/users"
            element={
              <ProtectedRoute>
                <Navbar {...navProps}>
                  <UsersPage />
                </Navbar>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />

    </Routes>
  );
}

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pathname, search]);
  return null;
}

function AppShell() {
  const { isAuthenticated } = useAuth();
  return (
    <AppContent
      key={isAuthenticated ? "auth" : "guest"}
      isAuthenticated={isAuthenticated}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Toaster
          position="top-center"
          toastOptions={{
            className: "liquid-toast",
            duration: 3000
          }}
        />
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  );
}
