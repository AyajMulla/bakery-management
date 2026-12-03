import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  UserPlus,
  Users,
  ShieldCheck,
  Phone,
  Mail,
  Trash2,
  Eye,
  EyeOff,
  Lock
} from "lucide-react";
import api from "../api/api";
import { useAuth } from "../auth/AuthContext";

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [form, setForm] = useState({
    username: "",
    mobile: "",
    email: "",
    password: "",
    role: "owner"
  });

  useEffect(() => {
    let cancelled = false;

    const loadUsers = async () => {
      try {
        const res = await api.get("/auth/users");
        if (!cancelled) {
          setUsers(Array.isArray(res.data) ? res.data : []);
          setForbidden(false);
        }
      } catch (err) {
        if (!cancelled) {
          if (err.response?.status === 403) {
            setForbidden(true);
          } else if (err.response?.status !== 401) {
            toast.error("Failed to load users");
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadUsers();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    try {
      const res = await api.post("/auth/users", form);
      setUsers((prev) => [res.data, ...prev]);
      toast.success(
        `${res.data.role === "owner" ? "Owner" : "Staff"} account created for ${res.data.username}`
      );
      setForm({
        username: "",
        mobile: "",
        email: "",
        password: "",
        role: "owner"
      });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add user");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async (target) => {
    if (!window.confirm(`Remove access for ${target.username || target.mobile}?`)) {
      return;
    }

    try {
      await api.delete(`/auth/users/${target._id}`);
      setUsers((prev) => prev.filter((u) => u._id !== target._id));
      toast.success("Account removed");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to remove user");
    }
  };

  const ownerCount = users.filter((u) => u.role === "owner").length;
  const staffCount = users.filter((u) => u.role === "staff").length;

  return (
    <div className="container">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">Access Control</span>
          <h2 className="page-title">Owners &amp; Team</h2>
          <p className="page-subtitle">
            Add new owners or counter staff directly from the portal without public signup.
          </p>
        </div>
      </header>

      {forbidden ? (
        <div className="card" style={{ textAlign: "center", padding: "48px 24px" }}>
          <Lock size={42} color="var(--warning)" style={{ marginBottom: "10px" }} />
          <h3>Owner Access Required</h3>
          <p style={{ marginTop: "6px", fontSize: "0.9rem" }}>
            Only owner accounts can view or add new users.
          </p>
        </div>
      ) : (
        <>
          <div className="kpi-grid">
            <div className="stat">
              <div className="stat-top">
                <h3>Total Accounts</h3>
                <span className="stat-icon">
                  <Users size={18} />
                </span>
              </div>
              <div className="stat-value">{users.length}</div>
              <div className="stat-meta">Authorized portal logins</div>
            </div>

            <div className="stat">
              <div className="stat-top">
                <h3>Owners</h3>
                <span className="stat-icon success">
                  <ShieldCheck size={18} />
                </span>
              </div>
              <div className="stat-value">{ownerCount}</div>
              <div className="stat-meta">Full inventory &amp; admin access</div>
            </div>

            <div className="stat">
              <div className="stat-top">
                <h3>Staff</h3>
                <span className="stat-icon accent">
                  <Users size={18} />
                </span>
              </div>
              <div className="stat-value">{staffCount}</div>
              <div className="stat-meta">Counter sales &amp; wastage access</div>
            </div>
          </div>

          <div className="dashboard-split" style={{ gridTemplateColumns: "1fr 1.45fr" }}>
            {/* ADD NEW USER FORM */}
            <div className="card">
              <div className="section-head">
                <h3 className="section-title">
                  <UserPlus size={18} color="var(--primary)" />
                  <span>Add New Owner / User</span>
                </h3>
              </div>

              <form
                onSubmit={handleCreateUser}
                style={{ display: "flex", flexDirection: "column", gap: "14px" }}
              >
                <div className="field">
                  <label className="field-label" htmlFor="user-name">Full Name</label>
                  <input
                    id="user-name"
                    name="username"
                    placeholder="e.g. Imran Mulla"
                    value={form.username}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="user-mobile">Mobile Number (Login ID)</label>
                  <input
                    id="user-mobile"
                    name="mobile"
                    placeholder="10-digit mobile number"
                    value={form.mobile}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="user-email">Email Address (For OTP Reset)</label>
                  <input
                    id="user-email"
                    type="email"
                    name="email"
                    placeholder="name@example.com"
                    value={form.email}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="user-password">Password (min 6 characters)</label>
                  <div style={{ position: "relative" }}>
                    <input
                      id="user-password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      placeholder="Set login password"
                      value={form.password}
                      onChange={handleChange}
                      minLength={6}
                      style={{ paddingRight: "42px" }}
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="user-role">Account Role</label>
                  <select
                    id="user-role"
                    name="role"
                    value={form.role}
                    onChange={handleChange}
                  >
                    <option value="owner">Owner (Full Access + Add Users)</option>
                    <option value="staff">Staff (Quick Sell &amp; Wastage Only)</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className="primary"
                  disabled={submitting}
                  style={{ marginTop: "4px" }}
                >
                  <UserPlus size={16} />
                  <span>{submitting ? "Creating Account..." : "Create Account"}</span>
                </button>
              </form>
            </div>

            {/* USERS LIST */}
            <div className="card card-flush">
              <div className="table-header">
                <div className="table-header-title">
                  <ShieldCheck size={19} color="var(--primary)" />
                  <h3>Registered Accounts</h3>
                </div>
                <span className="badge-count">{users.length} Users</span>
              </div>

              {loading ? (
                <div style={{ padding: "40px 24px", textAlign: "center", color: "var(--text-light)" }}>
                  Loading accounts...
                </div>
              ) : users.length === 0 ? (
                <div style={{ padding: "40px 24px", textAlign: "center", color: "var(--text-light)" }}>
                  No accounts found.
                </div>
              ) : (
                <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "10px" }}>
                  {users.map((u) => {
                    const isSelf =
                      currentUser?.id && String(currentUser.id) === String(u._id);
                    return (
                      <div key={u._id} className="alert-item">
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <span style={{ fontWeight: 800, color: "var(--primary-dark)" }}>
                              {u.username || u.mobile}
                            </span>
                            <span
                              className={`status-pill ${
                                u.role === "owner" ? "pill-success" : "pill-accent"
                              }`}
                            >
                              {u.role === "owner" ? "Owner" : "Staff"}
                            </span>
                            {isSelf && (
                              <span className="status-pill pill-neutral">You</span>
                            )}
                          </div>

                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "14px",
                              flexWrap: "wrap",
                              fontSize: "0.82rem",
                              color: "var(--text-light)"
                            }}
                          >
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                              <Phone size={13} /> {u.mobile}
                            </span>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                              <Mail size={13} /> {u.email}
                            </span>
                          </div>
                        </div>

                        {!isSelf && (
                          <button
                            type="button"
                            className="manage-btn danger-soft"
                            onClick={() => handleDeleteUser(u)}
                            title="Remove user"
                            aria-label={`Remove ${u.username || u.mobile}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
