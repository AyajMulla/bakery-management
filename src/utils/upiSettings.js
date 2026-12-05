const UPI_SETTINGS_KEY = "taj_upi_settings_v1";

export const DEFAULT_UPI_SETTINGS = {
  upiId: "mullaayaj2@ibl",
  payeeName: "Ayaj Amir Mulla"
};

export function getUpiSettings() {
  try {
    const raw = localStorage.getItem(UPI_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_UPI_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      upiId: String(parsed?.upiId || DEFAULT_UPI_SETTINGS.upiId).trim(),
      payeeName: String(
        parsed?.payeeName || DEFAULT_UPI_SETTINGS.payeeName
      ).trim()
    };
  } catch {
    return { ...DEFAULT_UPI_SETTINGS };
  }
}

export function saveUpiSettings({ upiId, payeeName }) {
  const next = {
    upiId: String(upiId || "").trim() || DEFAULT_UPI_SETTINGS.upiId,
    payeeName:
      String(payeeName || "").trim() || DEFAULT_UPI_SETTINGS.payeeName
  };
  try {
    localStorage.setItem(UPI_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function buildUpiUri({ upiId, payeeName, amount, note }) {
  const pa = encodeURIComponent(String(upiId || DEFAULT_UPI_SETTINGS.upiId).trim());
  const pn = encodeURIComponent(
    String(payeeName || DEFAULT_UPI_SETTINGS.payeeName).trim()
  );
  const numericAmount = Number(amount || 0);
  const amPart = numericAmount > 0 ? `&am=${numericAmount.toFixed(2)}` : "";
  const tnPart = note ? `&tn=${encodeURIComponent(String(note).slice(0, 60))}` : "";
  return `upi://pay?pa=${pa}&pn=${pn}${amPart}&cu=INR${tnPart}`;
}
