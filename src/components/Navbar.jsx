import { useEffect, useState } from "react";
import { NavLink, Link, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  FileText,
  Trash2,
  LogOut,
  Calendar,
  AlertTriangle,
  IndianRupee,
  Users,
  RefreshCw,
  Smartphone,
  BookOpen,
  WifiOff,
  CloudUpload
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import toast from "react-hot-toast";

const OPERATIONS_LINKS = [
  { to: "/", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard, end: true },
  { to: "/products", label: "Products & POS", shortLabel: "Products", icon: Package },
  { to: "/khata", label: "Khata / Credit", shortLabel: "Khata", icon: BookOpen }
];

const ANALYTICS_LINKS = [
  { to: "/reports", label: "Sales Reports", shortLabel: "Reports", icon: FileText },
  { to: "/wastage", label: "Wastage & Loss", shortLabel: "Wastage", icon: Trash2 },
  { to: "/users", label: "Owners & Team", shortLabel: "Owners", icon: Users }
];

const ALL_MOBILE_LINKS = [
  OPERATIONS_LINKS[0],
  OPERATIONS_LINKS[1],
  OPERATIONS_LINKS[2],
  ANALYTICS_LINKS[0],
  ANALYTICS_LINKS[1]
];

export default function Navbar({
  products = [],
  sales = [],
  khataCustomers = [],
  onRefresh,
  isRefreshing = false,
  isOnline = true,
  pendingSyncCount = 0,
  isSyncingOffline = false,
  onSyncOffline,
  children
}) {
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    const handleInstalled = () => {
      setInstallPrompt(null);
      toast.success("Taj Bakery app installed!");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const safeProducts = Array.isArray(products) ? products : [];
  const safeSales = Array.isArray(sales) ? sales : [];
  const safeKhata = Array.isArray(khataCustomers) ? khataCustomers : [];

  const lowStockCount = safeProducts.filter(
    (p) => (Number(p.quantity) || 0) <= 5
  ).length;
  const dueKhataCount = safeKhata.filter((c) => Number(c.balance || 0) > 0).length;

  const todayKey = new Date().toISOString().split("T")[0];
  const todayRevenue = safeSales
    .filter((s) => s?.date && new Date(s.date).toISOString().split("T")[0] === todayKey)
    .reduce((sum, s) => sum + Number(s.total || 0), 0);

  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short"
  });

  const handleLogout = () => {
    logout();
    toast.success("Logged out successfully");
    navigate("/login");
  };

  return (
    <div className="app-shell">
      {/* LEFT SIDEBAR (DESKTOP) */}
      <aside className="sidebar" aria-label="Primary sidebar navigation">
        <div className="sidebar-top">
          <Link to="/" className="logo">
            <span className="logo-badge" aria-hidden="true">
              <img
                src="/icons/icon-192.png"
                alt="TAJ"
                style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }}
              />
            </span>
            <span className="logo-text">
              <span className="logo-title">Taj Enterprises</span>
              <span className="logo-sub">TAJ · Bakery POS</span>
            </span>
          </Link>

          <div className="sidebar-group">
            <span className="sidebar-group-label">Operations</span>
            {OPERATIONS_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? "active" : ""}`
                  }
                >
                  <span className="sidebar-link-main">
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </span>
                  {item.to === "/products" && lowStockCount > 0 && (
                    <span className="sidebar-badge">{lowStockCount}</span>
                  )}
                  {item.to === "/khata" && dueKhataCount > 0 && (
                    <span className="sidebar-badge">{dueKhataCount}</span>
                  )}
                </NavLink>
              );
            })}
          </div>

          <div className="sidebar-group">
            <span className="sidebar-group-label">Analytics &amp; Control</span>
            {ANALYTICS_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? "active" : ""}`
                  }
                >
                  <span className="sidebar-link-main">
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </span>
                </NavLink>
              );
            })}
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="store-chip">
            <div>
              <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--primary-dark)" }}>
                {user?.username || "Owner Portal"}
              </div>
              <div style={{ fontSize: "0.73rem", color: "var(--text-muted)" }}>
                {user?.role === "staff" ? "Counter Staff" : "Main Bakery Owner"}
              </div>
            </div>
            <span className="status-pill pill-neutral">INR ₹</span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="logout-btn"
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="main-area">
        <header className="topbar">
          <Link to="/" className="topbar-mobile-brand">
            <span className="logo-badge" style={{ width: "36px", height: "36px" }}>
              <img
                src="/icons/icon-192.png"
                alt="TAJ"
                style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }}
              />
            </span>
            <span className="logo-text" style={{ minWidth: 0 }}>
              <span className="logo-title" style={{ fontSize: "0.96rem" }}>Taj Enterprises</span>
              <span className="logo-sub" style={{ fontSize: "0.64rem" }}>TAJ · INR ₹</span>
            </span>
          </Link>

          <div className="topbar-meta">
            <Link to="/reports" style={{ textDecoration: "none" }}>
              <span className="status-pill pill-neutral">
                <Calendar size={13} />
                <span>{todayLabel}</span>
              </span>
            </Link>
            <Link to="/reports" style={{ textDecoration: "none" }}>
              <span className="status-pill pill-success tabular">
                <IndianRupee size={13} />
                <span>Today: ₹{todayRevenue.toLocaleString("en-IN")}</span>
              </span>
            </Link>
          </div>

          <div className="topbar-actions">
            {(!isOnline || pendingSyncCount > 0) && (
              <button
                type="button"
                onClick={() => isOnline && onSyncOffline && onSyncOffline()}
                disabled={!isOnline || isSyncingOffline}
                className="status-pill pill-warning"
                style={{
                  height: "34px",
                  padding: "0 10px",
                  fontSize: "0.75rem",
                  cursor: isOnline && pendingSyncCount > 0 ? "pointer" : "default"
                }}
                title={
                  !isOnline
                    ? "Offline mode: sales saved on phone"
                    : `${pendingSyncCount} offline bill(s) ready to sync`
                }
              >
                {!isOnline ? <WifiOff size={13} /> : <CloudUpload size={13} />}
                <span>
                  {!isOnline
                    ? pendingSyncCount > 0
                      ? `Offline (${pendingSyncCount})`
                      : "Offline"
                    : isSyncingOffline
                    ? "Syncing..."
                    : `Sync (${pendingSyncCount})`}
                </span>
              </button>
            )}

            {lowStockCount > 0 && (
              <Link
                to="/products?filter=low"
                className="topbar-low-stock"
                style={{ textDecoration: "none" }}
              >
                <span className="status-pill pill-warning">
                  <AlertTriangle size={13} />
                  <span>{lowStockCount} Low Stock</span>
                </span>
              </Link>
            )}

            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallApp}
                className="secondary"
                style={{ height: "38px", padding: "0 12px", fontSize: "0.82rem" }}
                title="Install mobile app"
              >
                <Smartphone size={15} />
                <span>Install</span>
              </button>
            )}

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="ghost icon-btn"
                title="Refresh store data"
                aria-label="Refresh store data"
              >
                <RefreshCw
                  size={16}
                  style={{
                    animation: isRefreshing ? "spin 0.9s linear infinite" : "none"
                  }}
                />
              </button>
            )}

            <Link
              to="/users"
              className="ghost icon-btn mobile-logout-btn"
              title="Owners & Team"
              aria-label="Owners & Team"
              style={{ textDecoration: "none" }}
            >
              <Users size={17} />
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="mobile-logout-btn mobile-logout-pill"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main>{children}</main>
      </div>

      {/* MOBILE BOTTOM TAB BAR */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {ALL_MOBILE_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.end}>
              <Icon size={18} />
              <span>{item.shortLabel}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
