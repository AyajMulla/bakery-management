import { useState, useEffect, useCallback } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import toast, { Toaster } from "react-hot-toast";
import api from "./api/api";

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

  // ✅ DATE FILTER STATE (THIS WAS MISSING)
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  /* =========================
     FETCH PRODUCTS + SALES + WASTAGE + KHATA
  ========================= */
  const loadAllData = useCallback(async ({ showSuccessToast = false } = {}) => {
    try {
      const [productsRes, salesRes, wastageRes, khataRes] = await Promise.all([
        api.get("/products"),
        api.get("/sales"),
        api.get("/wastage"),
        api.get("/khata").catch(() => ({ data: [] }))
      ]);

      setProducts(productsRes.data);
      setSales(salesRes.data);
      setWastage(wastageRes.data);
      setKhataCustomers(Array.isArray(khataRes.data) ? khataRes.data : []);
      if (showSuccessToast) {
        toast.success("Data synced");
      }
    } catch (err) {
      if (err.response?.status !== 401) {
        toast.error("Failed to load data");
      }
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadAllData();
  }, [isAuthenticated, loadAllData]);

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
     SELL PRODUCT
  ========================= */
  const handleSellProduct = async (id, qty) => {
    try {
      const res = await api.post("/sales/sell", {
        productId: id,
        qty
      });

      // update product stock
      setProducts((prev) =>
        prev.map((p) =>
          p._id === id ? res.data.product : p
        )
      );

      // append new sale
      setSales((prev) => [...prev, res.data.sale]);
      setLastSale(res.data.sale);

      toast.success("Product sold");
    } catch {
      toast.error("Sell failed");
    }
  };

  /* =========================
     MULTI-ITEM BILL CHECKOUT
  ========================= */
  const handleCheckoutBill = async (items) => {
    try {
      const res = await api.post("/sales/checkout", { items });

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
      toast.error(err.response?.data?.message || "Checkout failed");
      return null;
    }
  };

  /* =========================
     REVERSE / DELETE SALE
  ========================= */
  const handleDeleteSale = async (id) => {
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
                <Navbar products={products} sales={sales} khataCustomers={khataCustomers} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
                  <ProductsPage
                    products={products}
                    sales={sales}
                    lastSale={lastSale}
                    khataCustomers={khataCustomers}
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
                <Navbar products={products} sales={sales} khataCustomers={khataCustomers} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
                  <DashboardPage
                    products={products}
                    sales={sales}
                    wastage={wastage}
                    khataCustomers={khataCustomers}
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
                <Navbar products={products} sales={sales} khataCustomers={khataCustomers} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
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
                 <Navbar products={products} sales={sales} khataCustomers={khataCustomers} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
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
                <Navbar products={products} sales={sales} khataCustomers={khataCustomers} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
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
                <Navbar products={products} sales={sales} khataCustomers={khataCustomers} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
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
