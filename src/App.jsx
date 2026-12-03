import { useState, useEffect } from "react";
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

  // ✅ DATE FILTER STATE (THIS WAS MISSING)
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  /* =========================
     FETCH PRODUCTS + SALES
  ========================= */
  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;

    const fetchData = async () => {
      try {
        const [productsRes, salesRes, wastageRes] = await Promise.all([
          api.get("/products"),
          api.get("/sales"),
          api.get("/wastage")
        ]);

        if (!cancelled) {
          setProducts(productsRes.data);
          setSales(salesRes.data);
          setWastage(wastageRes.data);
        }
      } catch (err) {
        if (!cancelled && err.response?.status !== 401) {
          toast.error("Failed to load data");
        }
      }
    };

    fetchData();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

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

      toast.success("Product sold");
    } catch {
      toast.error("Sell failed");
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
                <Navbar products={products} sales={sales}>
                  <ProductsPage
                    products={products}
                    sales={sales}
                    onAdd={handleAddProduct}
                    onSell={handleSellProduct}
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
                <Navbar products={products} sales={sales}>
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
                <Navbar products={products} sales={sales}>
                  <ReportsPage
                    sales={sales}
                    fromDate={fromDate}
                    toDate={toDate}
                    setFromDate={setFromDate}
                    setToDate={setToDate}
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
                 <Navbar products={products} sales={sales}>
                   <WastagePage
                     products={products}
                     wastage={wastage}
                     onLogWastage={handleLogWastage}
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
                <Navbar products={products} sales={sales}>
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
