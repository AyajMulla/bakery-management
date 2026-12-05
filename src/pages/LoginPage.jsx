import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../auth/AuthContext";
import { Phone, LogIn, KeyRound, Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();
  const { login } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      const result = await login(mobile, password);
      if (result?.success) {
        toast.success("Welcome back, owner!");
        navigate("/");
      } else {
        toast.error(result?.message || "Invalid credentials");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-page-wrapper">
      <div className="login-card">
        <div className="login-icon-box" style={{ overflow: "hidden", padding: 0 }}>
          <img
            src="/icons/icon-192.png"
            alt="TAJ"
            style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }}
          />
        </div>

        <div className="login-header">
          <h2>Owner Login</h2>
          <p>Taj Enterprises · Bakery Inventory &amp; POS</p>
        </div>

        <hr className="login-divider" />

        <form onSubmit={handleSubmit} className="login-form">
          <div className="input-group">
            <Phone size={18} className="input-icon" />
            <input
              type="text"
              placeholder="Mobile Number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              autoComplete="tel"
              required
            />
          </div>

          <div className="input-group">
            <KeyRound size={18} className="input-icon" />
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ paddingRight: "44px" }}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="password-toggle-btn"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          <button
            className="primary login-submit"
            type="submit"
            disabled={isSubmitting}
          >
            <span>{isSubmitting ? "Signing in..." : "Sign In to Dashboard"}</span>
            <LogIn size={18} />
          </button>

          <div style={{ marginTop: "4px" }}>
            <Link
              to="/forgot-password"
              style={{
                color: "var(--accent)",
                textDecoration: "none",
                fontWeight: 700,
                fontSize: "0.88rem"
              }}
            >
              Forgot Password?
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
