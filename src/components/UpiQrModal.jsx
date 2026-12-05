import { useEffect, useRef, useState } from "react";
import { BrowserQRCodeSvgWriter } from "@zxing/browser";
import {
  X,
  QrCode,
  Copy,
  CheckCircle,
  Settings,
  Smartphone
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getUpiSettings,
  saveUpiSettings,
  buildUpiUri
} from "../utils/upiSettings";

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  })}`;
}

export function UpiQrCode({ value, size = 220 }) {
  const hostRef = useRef(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !value) return;

    try {
      const writer = new BrowserQRCodeSvgWriter();
      const svg = writer.write(value, size, size);
      svg.setAttribute("width", String(size));
      svg.setAttribute("height", String(size));
      svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
      svg.style.display = "block";
      el.replaceChildren(svg);
    } catch {
      el.textContent = "Could not render QR code";
    }
  }, [value, size]);

  return (
    <div
      style={{
        background: "#ffffff",
        padding: "14px",
        borderRadius: "20px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 12px 30px -8px rgba(15, 23, 42, 0.16)",
        border: "1px solid rgba(255, 255, 255, 0.9)"
      }}
    >
      <div ref={hostRef} aria-label="UPI QR Code" />
    </div>
  );
}

export default function UpiQrModal({
  amount = 0,
  title = "Scan & Pay via UPI",
  subtitle = "",
  note = "Taj Enterprises Bill",
  confirmLabel = "",
  onConfirmPaid,
  onSettingsUpdated,
  onClose
}) {
  const [settings, setSettings] = useState(() => getUpiSettings());
  const [editingSettings, setEditingSettings] = useState(false);
  const [draftUpi, setDraftUpi] = useState(settings.upiId);
  const [draftName, setDraftName] = useState(settings.payeeName);
  const [confirming, setConfirming] = useState(false);

  const numericAmount = Math.max(0, Number(amount) || 0);
  const upiUri = buildUpiUri({
    upiId: settings.upiId,
    payeeName: settings.payeeName,
    amount: numericAmount,
    note
  });

  const handleSaveSettings = (e) => {
    e.preventDefault();
    if (!draftUpi.trim() || !draftUpi.includes("@")) {
      toast.error("Enter a valid UPI ID (e.g. name@bank)");
      return;
    }
    const saved = saveUpiSettings({
      upiId: draftUpi,
      payeeName: draftName
    });
    setSettings(saved);
    setEditingSettings(false);
    if (onSettingsUpdated) onSettingsUpdated(saved);
    toast.success("UPI ID saved for all bills & Khata");
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(settings.upiId);
      toast.success(`Copied ${settings.upiId}`);
    } catch {
      toast.error("Could not copy UPI ID");
    }
  };

  const handleConfirm = async () => {
    if (!onConfirmPaid || confirming) return;
    setConfirming(true);
    try {
      await onConfirmPaid();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="liquid-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="liquid-modal-sheet"
        style={{
          maxWidth: "430px",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
          textAlign: "center"
        }}
      >
        <div className="section-head" style={{ marginBottom: 0, textAlign: "left" }}>
          <div>
            <h3 className="section-title" style={{ fontSize: "1.1rem" }}>
              <QrCode size={18} color="var(--primary)" />
              <span>{title}</span>
            </h3>
            {subtitle && (
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "2px" }}>
                {subtitle}
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            <button
              type="button"
              className="ghost icon-btn"
              onClick={() => {
                setDraftUpi(settings.upiId);
                setDraftName(settings.payeeName);
                setEditingSettings((prev) => !prev);
              }}
              title="Change UPI ID"
              aria-label="Change UPI ID"
            >
              <Settings size={16} />
            </button>
            <button
              type="button"
              className="ghost icon-btn"
              onClick={onClose}
              aria-label="Close UPI QR"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {editingSettings ? (
          <form
            onSubmit={handleSaveSettings}
            style={{
              textAlign: "left",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              padding: "12px",
              borderRadius: "14px",
              background: "rgba(255, 255, 255, 0.48)",
              border: "1px solid var(--border)"
            }}
          >
            <div className="field">
              <label className="field-label" htmlFor="upi-setting-id">
                Shop UPI ID
              </label>
              <input
                id="upi-setting-id"
                placeholder="e.g. mullaayaj2@ibl"
                value={draftUpi}
                onChange={(e) => setDraftUpi(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="upi-setting-name">
                Payee Name
              </label>
              <input
                id="upi-setting-name"
                placeholder="e.g. Ayaj Amir Mulla"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
              />
            </div>

            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="ghost"
                onClick={() => setEditingSettings(false)}
              >
                Cancel
              </button>
              <button type="submit" className="primary">
                Save UPI ID
              </button>
            </div>
          </form>
        ) : (
          <>
            {numericAmount > 0 && (
              <div>
                <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                  Exact Amount to Pay
                </div>
                <div
                  className="tabular"
                  style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: "2rem",
                    fontWeight: 800,
                    color: "var(--primary-dark)"
                  }}
                >
                  {formatINR(numericAmount)}
                </div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "center" }}>
              <UpiQrCode value={upiUri} size={216} />
            </div>

            <div>
              <div style={{ fontWeight: 800, fontSize: "0.95rem", color: "var(--primary-dark)" }}>
                {settings.payeeName}
              </div>
              <div style={{ fontSize: "0.84rem", color: "var(--text-light)", marginTop: "2px" }}>
                UPI ID: <strong>{settings.upiId}</strong>
              </div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" }}>
                Scan with PhonePe, GPay, Paytm, or BHIM — amount is pre-filled automatically.
              </div>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="secondary" style={{ flex: 1 }} onClick={handleCopyUpi}>
                <Copy size={15} />
                <span>Copy UPI ID</span>
              </button>

              <a
                href={upiUri}
                style={{ textDecoration: "none", flex: 1 }}
              >
                <button type="button" className="secondary" style={{ width: "100%" }}>
                  <Smartphone size={15} />
                  <span>Open UPI App</span>
                </button>
              </a>
            </div>

            {onConfirmPaid && (
              <button
                type="button"
                className="success"
                disabled={confirming}
                onClick={handleConfirm}
                style={{ width: "100%", height: "46px", fontSize: "0.94rem" }}
              >
                <CheckCircle size={17} />
                <span>
                  {confirming
                    ? "Saving..."
                    : confirmLabel || `Payment Received · ${formatINR(numericAmount)}`}
                </span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
