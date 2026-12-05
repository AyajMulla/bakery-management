import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Calendar,
  Search,
  ChevronLeft,
  ChevronRight,
  IndianRupee,
  FileText,
  Package,
  TrendingUp,
  RotateCcw,
  Download,
  Trash2
} from "lucide-react";

const PAGE_SIZE = 10;

function formatDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function Report({
  sales = [],
  fromDate,
  toDate,
  setFromDate,
  setToDate,
  onDeleteSale
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get("search") || "");
  const [page, setPage] = useState(1);

  const handleSearchChange = (value) => {
    setSearch(value);
    setPage(1);
    if (value.trim()) {
      setSearchParams({ search: value.trim() });
    } else {
      setSearchParams({});
    }
  };

  const filteredSales = useMemo(() => {
    const safeSales = Array.isArray(sales) ? sales : [];
    return safeSales
      .filter((sale) => {
        if (!sale) return false;

        const saleDate = new Date(sale.date).toISOString().split("T")[0];
        if (fromDate && saleDate < fromDate) return false;
        if (toDate && saleDate > toDate) return false;

        if (
          search &&
          !sale.productName?.toLowerCase().includes(search.toLowerCase())
        ) {
          return false;
        }

        return true;
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [sales, fromDate, toDate, search]);

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const paginatedSales = useMemo(() => {
    return filteredSales.slice(
      (currentPage - 1) * PAGE_SIZE,
      currentPage * PAGE_SIZE
    );
  }, [filteredSales, currentPage]);

  const totalRevenue = useMemo(
    () => filteredSales.reduce((sum, s) => sum + Number(s.total || 0), 0),
    [filteredSales]
  );

  const totalProfit = useMemo(
    () => filteredSales.reduce((sum, s) => sum + Number(s.profit || 0), 0),
    [filteredSales]
  );

  const totalUnits = useMemo(
    () => filteredSales.reduce((sum, s) => sum + Number(s.quantity || 0), 0),
    [filteredSales]
  );

  const applyPreset = (days) => {
    const today = new Date();
    const end = formatDateInput(today);
    if (days === null) {
      setFromDate("");
      setToDate("");
    } else {
      const start = new Date(today);
      start.setDate(today.getDate() - days);
      setFromDate(formatDateInput(start));
      setToDate(end);
    }
    setPage(1);
  };

  const handleExportSalesCSV = () => {
    if (filteredSales.length === 0) {
      toast.error("No sales records to export");
      return;
    }

    const headers = ["Date", "Product", "Quantity", "Revenue (INR)", "Profit (INR)"];
    const rows = filteredSales.map((s) => [
      new Date(s.date).toISOString().split("T")[0],
      `"${String(s.productName || "").replace(/"/g, '""')}"`,
      s.quantity || 0,
      s.total || 0,
      s.profit || 0
    ]);

    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `taj-bakery-sales-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Sales report exported to CSV");
  };

  return (
    <div className="container">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">Analytics</span>
          <h2 className="page-title">Sales &amp; Profit Reports</h2>
          <p className="page-subtitle">
            Filter transactions by date or product to review revenue and net profit.
          </p>
        </div>

        <div className="page-actions">
          <div className="filter-pills">
            {(() => {
              const today = new Date();
              const end = formatDateInput(today);
              const d6 = new Date(today);
              d6.setDate(today.getDate() - 6);
              const d29 = new Date(today);
              d29.setDate(today.getDate() - 29);
              const isToday = fromDate === end && toDate === end;
              const is7Days = fromDate === formatDateInput(d6) && toDate === end;
              const is30Days = fromDate === formatDateInput(d29) && toDate === end;

              return (
                <>
                  <button
                    type="button"
                    className={`filter-pill ${isToday ? "active" : ""}`}
                    onClick={() => applyPreset(0)}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${is7Days ? "active" : ""}`}
                    onClick={() => applyPreset(6)}
                  >
                    Last 7 Days
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${is30Days ? "active" : ""}`}
                    onClick={() => applyPreset(29)}
                  >
                    Last 30 Days
                  </button>
                  {(fromDate || toDate) && (
                    <button
                      type="button"
                      className="filter-pill"
                      onClick={() => applyPreset(null)}
                    >
                      <RotateCcw size={13} /> Clear Dates
                    </button>
                  )}
                </>
              );
            })()}
          </div>

          <button
            type="button"
            className="secondary"
            onClick={handleExportSalesCSV}
            style={{ height: "38px", padding: "0 14px", fontSize: "0.84rem" }}
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>
        </div>
      </header>

      {/* KPI CARDS */}
      <div className="kpi-grid">
        <div className="stat">
          <div className="stat-top">
            <h3>Total Orders</h3>
            <span className="stat-icon">
              <FileText size={18} />
            </span>
          </div>
          <div className="stat-value">{filteredSales.length}</div>
          <div className="stat-meta">Matching transactions</div>
        </div>

        <div className="stat">
          <div className="stat-top">
            <h3>Units Sold</h3>
            <span className="stat-icon accent">
              <Package size={18} />
            </span>
          </div>
          <div className="stat-value">{totalUnits.toLocaleString("en-IN")}</div>
          <div className="stat-meta">Items sold in period</div>
        </div>

        <div className="stat">
          <div className="stat-top">
            <h3>Period Revenue</h3>
            <span className="stat-icon">
              <IndianRupee size={18} />
            </span>
          </div>
          <div className="stat-value">₹{totalRevenue.toLocaleString("en-IN")}</div>
          <div className="stat-meta">Gross sales amount</div>
        </div>

        <div className="stat">
          <div className="stat-top">
            <h3>Net Profit</h3>
            <span
              className={`stat-icon ${totalProfit >= 0 ? "success" : "danger"}`}
            >
              <TrendingUp size={18} />
            </span>
          </div>
          <div
            className="stat-value"
            style={{
              color: totalProfit >= 0 ? "var(--success)" : "var(--danger)"
            }}
          >
            ₹{totalProfit.toLocaleString("en-IN")}
          </div>
          <div className="stat-meta">
            {totalProfit >= 0 ? "Profit realized" : "Loss incurred"}
          </div>
        </div>
      </div>

      {/* SALES TABLE CARD */}
      <div className="card card-flush">
        <div className="table-header">
          <div className="search-container" style={{ maxWidth: "360px" }}>
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Search sold product..."
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>

          <div className="date-range-row">
            <div className="date-input-wrap">
              <Calendar
                size={14}
                style={{
                  position: "absolute",
                  left: "11px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)",
                  pointerEvents: "none"
                }}
              />
              <input
                type="date"
                className="table-input"
                value={fromDate}
                aria-label="From date"
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>to</span>

            <div className="date-input-wrap">
              <Calendar
                size={14}
                style={{
                  position: "absolute",
                  left: "11px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)",
                  pointerEvents: "none"
                }}
              />
              <input
                type="date"
                className="table-input"
                value={toDate}
                aria-label="To date"
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>

        <div className="table-wrapper">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Product</th>
                <th>Quantity</th>
                <th>Revenue</th>
                <th>Profit / Loss</th>
                {onDeleteSale && <th style={{ textAlign: "right" }}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {filteredSales.length === 0 ? (
                <tr>
                  <td
                    colSpan={onDeleteSale ? 6 : 5}
                    style={{
                      textAlign: "center",
                      padding: "48px 24px",
                      color: "var(--text-light)"
                    }}
                  >
                    No matching sales records found for this filter.
                  </td>
                </tr>
              ) : (
                paginatedSales.map((s) => (
                  <tr key={s._id || s.saleId}>
                    <td data-label="Date" style={{ color: "var(--text-light)" }}>
                      {new Date(s.date).toLocaleDateString("en-IN", {
                        dateStyle: "medium"
                      })}
                    </td>
                    <td
                      data-label="Product"
                      style={{ fontWeight: 700, color: "var(--primary-dark)" }}
                    >
                      {s.productName}
                    </td>
                    <td data-label="Quantity" className="tabular">
                      <span className="status-pill pill-neutral">
                        {s.quantity} units
                      </span>
                    </td>
                    <td data-label="Revenue" className="tabular" style={{ fontWeight: 700 }}>
                      ₹{Number(s.total || 0).toLocaleString("en-IN")}
                    </td>
                    <td data-label="Profit / Loss" className="tabular">
                      <span
                        className={`status-pill ${
                          Number(s.profit) >= 0 ? "pill-success" : "pill-danger"
                        }`}
                      >
                        {Number(s.profit) >= 0 ? "+" : ""}₹
                        {Number(s.profit || 0).toLocaleString("en-IN")}
                      </span>
                    </td>
                    {onDeleteSale && (
                      <td data-label="Action" style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="manage-btn danger-soft"
                          onClick={() => onDeleteSale(s._id)}
                          title="Reverse accidental sale & restore stock"
                          aria-label={`Reverse sale of ${s.productName}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filteredSales.length > 0 && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              padding: "14px 22px",
              borderTop: "1px solid var(--border-light)",
              background: "rgba(255, 255, 255, 0.36)"
            }}
          >
            <span style={{ fontSize: "0.84rem", color: "var(--text-light)" }}>
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredSales.length)} of{" "}
              {filteredSales.length}
            </span>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <button
                type="button"
                className="manage-btn neutral"
                disabled={currentPage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft size={17} />
              </button>

              <span style={{ fontWeight: 700, fontSize: "0.86rem" }}>
                Page {currentPage} of {totalPages}
              </span>

              <button
                type="button"
                className="manage-btn neutral"
                disabled={currentPage === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
