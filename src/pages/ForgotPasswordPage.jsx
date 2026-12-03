import { useState, useEffect } from "react";
import { useAuth } from "../auth/AuthContext";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import {
  Mail,
  ShieldCheck,
  KeyRound,
  Lock,
  ArrowLeft,
  RefreshCcw,
  Timer
} from "lucide-react";

export default function ForgotPasswordPage() {
  const { sendOTP, verifyOTPAndResetPassword } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPass, setNewPass] = useState("");
  const [timer, setTimer] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    if (timer === 0) return;
    const interval = setInterval(() => {
      setTimer((t) => Math.max(0, t - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [timer]);

  const handleSendOTP = async (e) => {
    if (e) e.preventDefault();
    if (isSending) return;

    setIsSending(true);
    try {
      await sendOTP(email);
      toast.success("OTP sent to your email");
      setStep(2);
      setTimer(60);
    } catch (err) {
      toast.error(
        err.response?.data?.error ||
          err.response?.data?.message ||
          err.message ||
          "Failed to send OTP"
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    if (isResetting) return;

    setIsResetting(true);
    try {
      await verifyOTPAndResetPassword({
        email,
        otp,
        newPassword: newPass
      });
      toast.success("Password reset successful");
      navigate("/login");
    } catch (err) {
      toast.error(
        err.response?.data?.message || err.message || "Invalid OTP or Expired"
      );
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="login-page-wrapper">
      <div className="login-card">
        <div className="login-icon-box">
          {step === 1 ? <Mail size={30} /> : <Lock size={30} />}
        </div>

        <div className="login-header">
          <h2>{step === 1 ? "Reset Password" : "Verify OTP"}</h2>
          <p>
            {step === 1
              ? "Enter your registered email to receive a 6-digit code"
              : "Check your inbox and choose a new password"}
          </p>
        </div>

        <hr className="login-divider" />

        {step === 1 && (
          <form onSubmit={handleSendOTP} className="login-form">
            <div className="input-group">
              <Mail size={18} className="input-icon" />
              <input
                type="email"
                placeholder="Email Address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <button
              className="primary login-submit"
              type="submit"
              disabled={timer > 0 || isSending}
            >
              {isSending ? (
                "Sending OTP..."
              ) : timer > 0 ? (
                <>
                  <Timer size={17} />
                  <span>Resend in {timer}s</span>
                </>
              ) : (
                "Send OTP"
              )}
            </button>

            <div style={{ marginTop: "4px" }}>
              <Link
                to="/login"
                style={{
                  color: "var(--text-light)",
                  textDecoration: "none",
                  fontWeight: 700,
                  fontSize: "0.86rem",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <ArrowLeft size={14} /> Back to Login
              </Link>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleReset} className="login-form">
            <div className="input-group">
              <ShieldCheck size={18} className="input-icon" />
              <input
                placeholder="Enter 6-digit OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <KeyRound size={18} className="input-icon" />
              <input
                type="password"
                placeholder="New Password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                required
              />
            </div>

            <button
              className="primary login-submit"
              type="submit"
              disabled={isResetting}
            >
              {isResetting ? "Resetting..." : "Reset Password"}
            </button>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: "6px"
              }}
            >
              <button
                type="button"
                className="ghost"
                style={{ padding: "6px 10px", fontSize: "0.82rem" }}
                onClick={() => setStep(1)}
              >
                <ArrowLeft size={14} /> Change Email
              </button>

              <button
                type="button"
                className="ghost"
                style={{ padding: "6px 10px", fontSize: "0.82rem" }}
                disabled={timer > 0 || isSending}
                onClick={handleSendOTP}
              >
                <RefreshCcw size={14} />
                {timer > 0 ? `Wait ${timer}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
