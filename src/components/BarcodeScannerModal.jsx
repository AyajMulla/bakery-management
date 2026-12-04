import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import {
  Camera,
  X,
  Keyboard,
  Flashlight,
  ZoomIn,
  Focus,
  SwitchCamera
} from "lucide-react";

const SUPPORTED_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "itf",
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
  const trackRef = useRef(null);
  const onDetectedRef = useRef(onDetected);
  const detectedRef = useRef(false);

  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [cameras, setCameras] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState(null); // { min, max }
  const [zoomLevel, setZoomLevel] = useState(1);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    let active = true;
    let stream = null;
    let zxingControls = null;
    let nativeTimerId = null;

    const handleCodeFound = (rawCode) => {
      if (!active || detectedRef.current) return;
      const cleaned = String(rawCode || "").trim();
      if (!cleaned) return;
      detectedRef.current = true;
      playBeep();
      onDetectedRef.current?.(cleaned);
    };

    const openBestStream = async () => {
      const baseVideo = selectedDeviceId
        ? { deviceId: { exact: selectedDeviceId } }
        : { facingMode: { ideal: "environment" } };

      try {
        return await navigator.mediaDevices.getUserMedia({
          video: {
            ...baseVideo,
            width: { ideal: 1920, min: 1280 },
            height: { ideal: 1080, min: 720 }
          },
          audio: false
        });
      } catch {
        return await navigator.mediaDevices.getUserMedia({
          video: baseVideo,
          audio: false
        });
      }
    };

    const startScanner = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError("Camera access is not available in this browser.");
          return;
        }

        detectedRef.current = false;
        setCameraError("");

        stream = await openBestStream();
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const [track] = stream.getVideoTracks();
        trackRef.current = track || null;

        // Apply continuous autofocus & inspect hardware torch/zoom capabilities
        if (track) {
          const caps = track.getCapabilities ? track.getCapabilities() : {};
          const advanced = [];

          if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
            advanced.push({ focusMode: "continuous" });
          }

          setTorchSupported(!!caps.torch);
          setTorchOn(false);

          if (caps.zoom && caps.zoom.max > caps.zoom.min) {
            const initialZoom = Math.min(caps.zoom.max, Math.max(caps.zoom.min, 1.5));
            setZoomRange({ min: caps.zoom.min, max: caps.zoom.max });
            setZoomLevel(initialZoom);
            if (initialZoom > 1) {
              advanced.push({ zoom: initialZoom });
            }
          } else {
            setZoomRange(null);
          }

          if (advanced.length > 0 && track.applyConstraints) {
            track.applyConstraints({ advanced }).catch(() => {});
          }
        }

        // List available cameras so user can switch lens if needed
        if (navigator.mediaDevices.enumerateDevices) {
          navigator.mediaDevices
            .enumerateDevices()
            .then((devices) => {
              if (!active) return;
              const videoInputs = devices.filter((d) => d.kind === "videoinput");
              setCameras(videoInputs);
            })
            .catch(() => {});
        }

        const videoEl = videoRef.current;
        if (!videoEl) return;

        // 1. Cross-browser ZXing decoder (works on Android, iOS, Desktop)
        const reader = new BrowserMultiFormatReader(undefined, {
          delayBetweenScanAttempts: 180
        });
        zxingControls = await reader.decodeFromStream(stream, videoEl, (result) => {
          if (result?.getText) {
            handleCodeFound(result.getText());
          }
        });

        // 2. Native BarcodeDetector alongside ZXing when supported
        if ("BarcodeDetector" in window) {
          const detector = new window.BarcodeDetector({
            formats: SUPPORTED_FORMATS
          });
          const runNativeDetect = async () => {
            if (!active || detectedRef.current) return;
            if (videoEl.readyState >= 2) {
              try {
                const found = await detector.detect(videoEl);
                if (found.length > 0 && found[0].rawValue) {
                  handleCodeFound(found[0].rawValue);
                  return;
                }
              } catch {
                // Ignore transient detection frame errors
              }
            }
            nativeTimerId = setTimeout(runNativeDetect, 200);
          };
          nativeTimerId = setTimeout(runNativeDetect, 250);
        }
      } catch {
        if (active) {
          setCameraError(
            "Could not open rear camera. Allow camera permission or enter the barcode manually below."
          );
        }
      }
    };

    startScanner();

    return () => {
      active = false;
      if (nativeTimerId) clearTimeout(nativeTimerId);
      if (zxingControls?.stop) {
        try {
          zxingControls.stop();
        } catch {
          // Ignore stop errors
        }
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      trackRef.current = null;
    };
  }, [selectedDeviceId]);

  const handleToggleTorch = async () => {
    const track = trackRef.current;
    if (!track?.applyConstraints) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      // Ignore unsupported torch runtime failures
    }
  };

  const handleCycleZoom = async () => {
    const track = trackRef.current;
    if (!track?.applyConstraints || !zoomRange) return;
    const next = zoomLevel >= 2 ? 1 : zoomLevel >= 1.5 ? Math.min(2, zoomRange.max) : Math.min(1.5, zoomRange.max);
    const clamped = Math.max(zoomRange.min, Math.min(zoomRange.max, next));
    try {
      await track.applyConstraints({ advanced: [{ zoom: clamped }] });
      setZoomLevel(clamped);
    } catch {
      // Ignore zoom constraint errors
    }
  };

  const handleRefocus = async () => {
    const track = trackRef.current;
    if (!track?.applyConstraints) return;
    try {
      const caps = track.getCapabilities ? track.getCapabilities() : {};
      if (Array.isArray(caps.focusMode)) {
        if (caps.focusMode.includes("single-shot")) {
          await track.applyConstraints({ advanced: [{ focusMode: "single-shot" }] });
        }
        if (caps.focusMode.includes("continuous")) {
          await track.applyConstraints({ advanced: [{ focusMode: "continuous" }] });
        }
      }
    } catch {
      // Ignore refocus errors
    }
  };

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    const currentIndex = cameras.findIndex((c) => c.deviceId === selectedDeviceId);
    const nextIndex = (currentIndex + 1) % cameras.length;
    setSelectedDeviceId(cameras[nextIndex].deviceId);
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    onDetectedRef.current?.(trimmed);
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
        background: "rgba(29, 20, 16, 0.72)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "12px"
      }}
    >
      <div
        className="card"
        style={{
          width: "100%",
          maxWidth: "460px",
          padding: "18px",
          display: "flex",
          flexDirection: "column",
          gap: "12px"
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

        {!cameraError ? (
          <>
            <div
              onClick={handleRefocus}
              title="Tap to refocus"
              style={{
                position: "relative",
                borderRadius: "14px",
                overflow: "hidden",
                background: "#120c09",
                aspectRatio: "4 / 3",
                minHeight: "240px",
                cursor: "pointer"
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
                  inset: "22% 10%",
                  border: "2px solid rgba(255, 255, 255, 0.85)",
                  borderRadius: "10px",
                  boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.28)",
                  pointerEvents: "none"
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: "12%",
                  right: "12%",
                  top: "50%",
                  height: "2px",
                  background: "rgba(239, 68, 68, 0.85)",
                  pointerEvents: "none"
                }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "0.76rem", color: "var(--text-light)" }}>
                Hold barcode 15–20 cm away. Tap preview to focus.
              </span>

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="ghost"
                  onClick={handleRefocus}
                  style={{ padding: "6px 10px", fontSize: "0.78rem" }}
                >
                  <Focus size={14} /> Focus
                </button>

                {zoomRange && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={handleCycleZoom}
                    style={{ padding: "6px 10px", fontSize: "0.78rem" }}
                  >
                    <ZoomIn size={14} /> {zoomLevel.toFixed(1)}x
                  </button>
                )}

                {torchSupported && (
                  <button
                    type="button"
                    className={torchOn ? "primary" : "secondary"}
                    onClick={handleToggleTorch}
                    style={{ padding: "6px 10px", fontSize: "0.78rem" }}
                  >
                    <Flashlight size={14} /> {torchOn ? "Light On" : "Flash"}
                  </button>
                )}

                {cameras.length > 1 && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={handleSwitchCamera}
                    style={{ padding: "6px 10px", fontSize: "0.78rem" }}
                  >
                    <SwitchCamera size={14} /> Lens
                  </button>
                )}
              </div>
            </div>
          </>
        ) : (
          <div
            className="status-pill pill-warning"
            style={{ padding: "12px", borderRadius: "12px", whiteSpace: "normal" }}
          >
            {cameraError}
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
              placeholder="Or type / USB-scan barcode..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              style={{ paddingLeft: "36px" }}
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
