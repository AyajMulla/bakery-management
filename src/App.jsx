import { useState, useEffect, useCallback } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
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

import { AuthProvider, useAuth } from "./auth/AuthContext";
import ProtectedRoute from "./auth/ProtectedRoute";

import "./index.css";

function AppContent({ isAuthenticated }) {
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [wastage, setWastage] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSale, setLastSale] = useState(null);

  // ✅ DATE FILTER STATE (THIS WAS MISSING)
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  /* =========================
     FETCH PRODUCTS + SALES
  ========================= */
  const loadAllData = useCallback(async ({ showSuccessToast = false } = {}) => {
    try {
      const [productsRes, salesRes, wastageRes] = await Promise.all([
        api.get("/products"),
        api.get("/sales"),
        api.get("/wastage")
      ]);

      setProducts(productsRes.data);
      setSales(salesRes.data);
      setWastage(wastageRes.data);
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
    } catch {
      toast.error("Add failed");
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
    } catch {
      toast.error("Update failed");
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
    } catch {
      toast.error("Delete failed");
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

  return (
    <Routes>
          {/* ================= PUBLIC ================= */}
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/forgot-password"
            element={<ForgotPasswordPage />}
          />

          {/* ================= PRODUCTS ================= */}
          <Route
            path="/products"
            element={
              <ProtectedRoute>
                <Navbar products={products} sales={sales} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
                  <ProductsPage
                    products={products}
                    sales={sales}
                    lastSale={lastSale}
                    onAdd={handleAddProduct}
                    onSell={handleSellProduct}
                    onCheckout={handleCheckoutBill}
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
                <Navbar products={products} sales={sales} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
                  <DashboardPage
                    products={products}
                    sales={sales}
                    wastage={wastage}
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
                <Navbar products={products} sales={sales} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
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
                 <Navbar products={products} sales={sales} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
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
          {/* ================= OWNERS & TEAM ================= */}
          <Route
            path="/users"
            element={
              <ProtectedRoute>
                <Navbar products={products} sales={sales} onRefresh={handleRefreshData} isRefreshing={isRefreshing}>
                  <UsersPage />
                </Navbar>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />

    </Routes>
  );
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
        <Toaster position="top-right" />
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  );
}
