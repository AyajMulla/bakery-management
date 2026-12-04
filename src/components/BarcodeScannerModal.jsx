import { useEffect, useRef, useState } from "react";
import { Camera, X, Keyboard } from "lucide-react";

const SUPPORTED_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "qr_code"
];

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 1100;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // Ignore audio errors
  }
}

export default function BarcodeScannerModal({
  title = "Scan Product Barcode",
  onDetected,
  onClose
}) {
  const videoRef = useRef(null);
  const detectedRef = useRef(false);
  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [detectorSupported] = useState(
    () => typeof window !== "undefined" && "BarcodeDetector" in window
  );

  useEffect(() => {
    if (!detectorSupported) return;

    let active = true;
    let stream = null;
    let rafId = null;

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError("Camera access is not available in this browser.");
          return;
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false
        });

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const detector = new window.BarcodeDetector({
          formats: SUPPORTED_FORMATS
        });

        const scanLoop = async () => {
          if (!active || detectedRef.current) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2) {
            try {
              const barcodes = await detector.detect(video);
              if (barcodes.length > 0 && barcodes[0].rawValue) {
                detectedRef.current = true;
                playBeep();
                onDetected(barcodes[0].rawValue.trim());
                return;
              }
            } catch {
              // Keep scanning on transient frame errors
            }
          }
          rafId = requestAnimationFrame(scanLoop);
        };

        rafId = requestAnimationFrame(scanLoop);
      } catch {
        if (active) {
          setCameraError(
            "Could not open rear camera. Allow camera permission or enter barcode manually below."
          );
        }
      }
    };

    startCamera();

    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [detectorSupported, onDetected]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    onDetected(trimmed);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2000,
        background: "rgba(29, 20, 16, 0.65)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px"
      }}
    >
      <div
        className="card"
        style={{
          width: "100%",
          maxWidth: "440px",
          display: "flex",
          flexDirection: "column",
          gap: "14px"
        }}
      >
        <div className="section-head" style={{ marginBottom: 0 }}>
          <h3 className="section-title">
            <Camera size={18} color="var(--primary)" />
            <span>{title}</span>
          </h3>
          <button
            type="button"
            className="ghost icon-btn"
            onClick={onClose}
            aria-label="Close scanner"
          >
            <X size={17} />
          </button>
        </div>

        {detectorSupported && !cameraError ? (
          <div
            style={{
              position: "relative",
              borderRadius: "14px",
              overflow: "hidden",
              background: "#120c09",
              aspectRatio: "4 / 3"
            }}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
            <div
              style={{
                position: "absolute",
                inset: "22% 12%",
                border: "2px dashed rgba(255, 255, 255, 0.85)",
                borderRadius: "10px",
                pointerEvents: "none"
              }}
            />
          </div>
        ) : (
          <div
            className="status-pill pill-warning"
            style={{ padding: "12px", borderRadius: "12px", whiteSpace: "normal" }}
          >
            {cameraError ||
              "Live camera BarcodeDetector is unavailable in this browser (supported on Android Chrome / Edge). Enter or scan with a USB scanner below."}
          </div>
        )}

        <form onSubmit={handleManualSubmit} style={{ display: "flex", gap: "8px" }}>
          <div style={{ position: "relative", flex: 1 }}>
            <Keyboard
              size={15}
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
                pointerEvents: "none"
              }}
            />
            <input
              type="text"
              placeholder="Type or USB-scan barcode..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              style={{ paddingLeft: "36px" }}
              autoFocus
            />
          </div>
          <button type="submit" className="primary">
            Use Code
          </button>
        </form>
      </div>
    </div>
  );
}
