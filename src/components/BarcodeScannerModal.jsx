import { useEffect, useRef, useState } from "react";
import { BarcodeFormat, BrowserMultiFormatReader } from "@zxing/browser";
import {
  Camera,
  X,
  Keyboard,
  Flashlight,
  Focus,
  ZoomIn,
  Aperture
} from "lucide-react";

const NATIVE_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "qr_code"
];

const ZXING_FORMATS = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.QR_CODE
];

function isPlausibleBarcode(code) {
  const trimmed = String(code || "").trim();
  if (trimmed.length < 6) return false;
  // Reject trivial false positives like "00000000" or "111111"
  if (/^(.)\1+$/.test(trimmed)) return false;
  return true;
}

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

function formatCameraLabel(device, index) {
  const raw = (device.label || "").trim();
  if (!raw) return `Camera ${index + 1}`;
  const lower = raw.toLowerCase();
  if (lower.includes("front") || lower.includes("facing front")) {
    return `Front Camera (${raw})`;
  }
  if (lower.includes("back") || lower.includes("rear") || lower.includes("environment")) {
    return `Back Camera ${index + 1} (${raw})`;
  }
  return raw;
}

export default function BarcodeScannerModal({
  title = "Scan Product Barcode",
  onDetected,
  onClose
}) {
  const videoRef = useRef(null);
  const trackRef = useRef(null);
  const readerRef = useRef(null);
  const onDetectedRef = useRef(onDetected);
  const detectedRef = useRef(false);
  const refocusTimerRef = useRef(null);
  const candidateRef = useRef({ code: "", count: 0, lastSeenAt: 0 });

  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [cameras, setCameras] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [hwZoomRange, setHwZoomRange] = useState(null);
  const [zoomLevel, setZoomLevel] = useState(2);

  const [focusDistRange, setFocusDistRange] = useState(null);
  const [focusDist, setFocusDist] = useState(null);
  const [focusModes, setFocusModes] = useState([]);
  const [snapping, setSnapping] = useState(false);

  const zoomRef = useRef(zoomLevel);
  const hwZoomRangeRef = useRef(hwZoomRange);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    zoomRef.current = zoomLevel;
  }, [zoomLevel]);

  useEffect(() => {
    hwZoomRangeRef.current = hwZoomRange;
  }, [hwZoomRange]);

  useEffect(() => {
    let active = true;
    let stream = null;
    let scanTimerId = null;

    const acceptCode = (rawCode, { immediate = false } = {}) => {
      if (!active || detectedRef.current) return false;
      const cleaned = String(rawCode || "").trim();
      if (!isPlausibleBarcode(cleaned)) return false;

      if (!immediate) {
        const now = Date.now();
        const requiredHits = cleaned.length <= 8 ? 3 : 2;
        const prev = candidateRef.current;

        if (prev.code === cleaned && now - prev.lastSeenAt <= 1500) {
          prev.count += 1;
          prev.lastSeenAt = now;
        } else {
          candidateRef.current = { code: cleaned, count: 1, lastSeenAt: now };
        }

        if (candidateRef.current.count < requiredHits) {
          setStatusNote(`Reading ${cleaned}... hold steady`);
          return false;
        }
      }

      detectedRef.current = true;
      playBeep();
      onDetectedRef.current?.(cleaned);
      return true;
    };

    const openBestStream = async () => {
      const baseVideo = selectedDeviceId
        ? { deviceId: { exact: selectedDeviceId } }
        : { facingMode: { ideal: "environment" } };

      const attempts = [
        {
          ...baseVideo,
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 }
        },
        {
          ...baseVideo,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        baseVideo
      ];

      let lastErr;
      for (const videoConstraint of attempts) {
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: false
          });
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr;
    };

    const startScanner = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError("Camera access is not available in this browser.");
          return;
        }

        detectedRef.current = false;
        candidateRef.current = { code: "", count: 0, lastSeenAt: 0 };
        setCameraError("");
        setStatusNote("");

        stream = await openBestStream();
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const [track] = stream.getVideoTracks();
        trackRef.current = track || null;

        if (track) {
          const settings = track.getSettings ? track.getSettings() : {};
          const caps = track.getCapabilities ? track.getCapabilities() : {};
          const modes = Array.isArray(caps.focusMode) ? caps.focusMode : [];
          setFocusModes(modes);

          const advanced = [];
          if (modes.includes("continuous")) {
            advanced.push({ focusMode: "continuous" });
          }

          setTorchSupported(!!caps.torch);
          setTorchOn(false);

          if (caps.zoom && caps.zoom.max > caps.zoom.min) {
            const range = {
              min: caps.zoom.min,
              max: Math.min(4, caps.zoom.max),
              step: caps.zoom.step || 0.1
            };
            const initial = Math.min(range.max, Math.max(range.min, 2));
            setHwZoomRange(range);
            hwZoomRangeRef.current = range;
            setZoomLevel(initial);
            zoomRef.current = initial;
            advanced.push({ zoom: initial });
          } else {
            setHwZoomRange(null);
            hwZoomRangeRef.current = null;
            setZoomLevel(1.5);
            zoomRef.current = 1.5;
          }

          if (caps.focusDistance && caps.focusDistance.max > caps.focusDistance.min) {
            setFocusDistRange({
              min: caps.focusDistance.min,
              max: caps.focusDistance.max,
              step: caps.focusDistance.step || 0.05
            });
            setFocusDist(settings.focusDistance ?? caps.focusDistance.min);
          } else {
            setFocusDistRange(null);
            setFocusDist(null);
          }

          if (advanced.length > 0 && track.applyConstraints) {
            track.applyConstraints({ advanced }).catch(() => {});
          }

          if (!selectedDeviceId && settings.deviceId) {
            setSelectedDeviceId(settings.deviceId);
          }
        }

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

        videoEl.srcObject = stream;
        await videoEl.play();

        const reader = new BrowserMultiFormatReader();
        reader.possibleFormats = ZXING_FORMATS;
        readerRef.current = reader;

        const nativeDetector =
          "BarcodeDetector" in window
            ? new window.BarcodeDetector({ formats: NATIVE_FORMATS })
            : null;

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        const scanFrame = async () => {
          if (!active || detectedRef.current) return;

          if (videoEl.readyState >= 2 && videoEl.videoWidth > 0 && ctx) {
            const vw = videoEl.videoWidth;
            const vh = videoEl.videoHeight;

            // Crop strictly to the center target guide box (80% wide x 56% tall),
            // further zoomed if digital zoom fallback is active.
            const digitalZoom = hwZoomRangeRef.current ? 1 : Math.max(1, zoomRef.current);
            const boxW = (vw * 0.8) / digitalZoom;
            const boxH = (vh * 0.56) / digitalZoom;
            const sx = Math.max(0, Math.round((vw - boxW) / 2));
            const sy = Math.max(0, Math.round((vh - boxH) / 2));
            const sw = Math.min(vw - sx, Math.round(boxW));
            const sh = Math.min(vh - sy, Math.round(boxH));

            const targetW = Math.min(1100, sw);
            const targetH = Math.max(1, Math.round((targetW / sw) * sh));

            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }

            ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, targetW, targetH);

            let matchedThisFrame = false;

            if (nativeDetector) {
              try {
                const found = await nativeDetector.detect(canvas);
                if (found.length > 0 && found[0].rawValue) {
                  matchedThisFrame = true;
                  if (acceptCode(found[0].rawValue)) return;
                }
              } catch {
                // Fallback to ZXing
              }
            }

            if (!matchedThisFrame) {
              try {
                const result = reader.decodeFromCanvas(canvas);
                if (result?.getText) {
                  matchedThisFrame = true;
                  if (acceptCode(result.getText())) return;
                }
              } catch {
                // No barcode in this frame
              }
            }

            if (
              !matchedThisFrame &&
              candidateRef.current.code &&
              Date.now() - candidateRef.current.lastSeenAt > 1200
            ) {
              candidateRef.current = { code: "", count: 0, lastSeenAt: 0 };
              setStatusNote("");
            }
          }

          scanTimerId = setTimeout(scanFrame, 190);
        };

        // Wait 550ms for camera exposure & autofocus to settle before scanning
        scanTimerId = setTimeout(scanFrame, 550);
      } catch {
        if (active) {
          setCameraError(
            "Could not open camera. Allow camera permission or enter the barcode manually below."
          );
        }
      }
    };

    startScanner();

    return () => {
      active = false;
      if (scanTimerId) clearTimeout(scanTimerId);
      if (refocusTimerRef.current) clearTimeout(refocusTimerRef.current);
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
      // Ignore torch errors
    }
  };

  const handleZoomChange = async (value) => {
    const num = Number(value);
    setZoomLevel(num);
    zoomRef.current = num;

    const track = trackRef.current;
    if (hwZoomRange && track?.applyConstraints) {
      try {
        await track.applyConstraints({ advanced: [{ zoom: num }] });
      } catch {
        // Ignore zoom errors
      }
    }
  };

  const handleRefocus = async () => {
    const track = trackRef.current;
    if (!track?.applyConstraints) return;
    if (refocusTimerRef.current) clearTimeout(refocusTimerRef.current);

    setStatusNote("Focusing center...");
    try {
      if (focusModes.includes("single-shot")) {
        await track.applyConstraints({
          advanced: [
            {
              focusMode: "single-shot",
              pointsOfInterest: [{ x: 0.5, y: 0.5 }]
            }
          ]
        });
        refocusTimerRef.current = setTimeout(() => {
          setStatusNote("");
          if (focusModes.includes("continuous") && trackRef.current) {
            trackRef.current
              .applyConstraints({ advanced: [{ focusMode: "continuous" }] })
              .catch(() => {});
          }
        }, 1200);
      } else if (focusModes.includes("continuous")) {
        await track.applyConstraints({
          advanced: [
            {
              focusMode: "continuous",
              pointsOfInterest: [{ x: 0.5, y: 0.5 }]
            }
          ]
        });
        refocusTimerRef.current = setTimeout(() => setStatusNote(""), 900);
      } else {
        setStatusNote("Try switching Camera Lens or sliding Zoom to 2x–3x and hold 20 cm away.");
      }
    } catch {
      setStatusNote("");
    }
  };

  const handleFocusDistanceChange = async (value) => {
    const num = Number(value);
    setFocusDist(num);
    const track = trackRef.current;
    if (!track?.applyConstraints) return;
    try {
      await track.applyConstraints({
        advanced: [{ focusMode: "manual", focusDistance: num }]
      });
    } catch {
      // Ignore manual focus errors
    }
  };

  const handleSnapAndScan = async () => {
    if (snapping || detectedRef.current) return;
    const track = trackRef.current;
    const reader = readerRef.current || new BrowserMultiFormatReader();
    reader.possibleFormats = ZXING_FORMATS;
    setSnapping(true);
    setStatusNote("Capturing sharp photo...");

    try {
      let bitmap = null;
      if (track && "ImageCapture" in window) {
        try {
          const ic = new window.ImageCapture(track);
          const blob = await ic.takePhoto();
          bitmap = await createImageBitmap(blob);
        } catch {
          bitmap = null;
        }
      }

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      if (bitmap && ctx) {
        // Crop center 80% x 56% of snapped photo matching the guide box
        const sx = Math.round(bitmap.width * 0.1);
        const sy = Math.round(bitmap.height * 0.22);
        const sw = Math.round(bitmap.width * 0.8);
        const sh = Math.round(bitmap.height * 0.56);
        canvas.width = Math.min(1400, sw);
        canvas.height = Math.round((canvas.width / sw) * sh);
        ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        bitmap.close?.();
      } else if (videoRef.current && videoRef.current.videoWidth > 0 && ctx) {
        const vw = videoRef.current.videoWidth;
        const vh = videoRef.current.videoHeight;
        const sx = Math.round(vw * 0.1);
        const sy = Math.round(vh * 0.22);
        const sw = Math.round(vw * 0.8);
        const sh = Math.round(vh * 0.56);
        canvas.width = sw;
        canvas.height = sh;
        ctx.drawImage(videoRef.current, sx, sy, sw, sh, 0, 0, sw, sh);
      }

      if ("BarcodeDetector" in window) {
        try {
          const detector = new window.BarcodeDetector({ formats: NATIVE_FORMATS });
          const found = await detector.detect(canvas);
          if (found.length > 0 && isPlausibleBarcode(found[0].rawValue)) {
            detectedRef.current = true;
            playBeep();
            onDetectedRef.current?.(found[0].rawValue.trim());
            return;
          }
        } catch {
          // Continue to ZXing
        }
      }

      try {
        const result = reader.decodeFromCanvas(canvas);
        if (result?.getText && isPlausibleBarcode(result.getText())) {
          detectedRef.current = true;
          playBeep();
          onDetectedRef.current?.(result.getText().trim());
          return;
        }
      } catch {
        // Not found in photo
      }

      setStatusNote("No barcode inside box. Align barcode on red line and try again.");
    } finally {
      setSnapping(false);
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    onDetectedRef.current?.(trimmed);
  };

  const previewScale = hwZoomRange ? 1 : zoomLevel;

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
        padding: "10px",
        overflowY: "auto"
      }}
    >
      <div
        className="card"
        style={{
          width: "100%",
          maxWidth: "460px",
          padding: "16px",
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

        {/* CAMERA / LENS SELECTOR */}
        {cameras.length > 1 && (
          <div className="field">
            <label className="field-label" htmlFor="scanner-lens-select">
              Select Camera Lens (pick Back Camera if blurry)
            </label>
            <select
              id="scanner-lens-select"
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              style={{ height: "38px", fontSize: "0.84rem" }}
            >
              {cameras.map((cam, idx) => (
                <option key={cam.deviceId} value={cam.deviceId}>
                  {formatCameraLabel(cam, idx)}
                </option>
              ))}
            </select>
          </div>
        )}

        {!cameraError ? (
          <>
            <div
              onClick={handleRefocus}
              title="Tap to focus"
              style={{
                position: "relative",
                borderRadius: "14px",
                overflow: "hidden",
                background: "#120c09",
                aspectRatio: "4 / 3",
                minHeight: "230px",
                cursor: "pointer"
              }}
            >
              <video
                ref={videoRef}
                playsInline
                muted
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${previewScale})`,
                  transformOrigin: "center center",
                  transition: "transform 0.15s ease"
                }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: "22% 10%",
                  border: "2px solid rgba(255, 255, 255, 0.88)",
                  borderRadius: "10px",
                  boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.34)",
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
                  background: "rgba(239, 68, 68, 0.9)",
                  pointerEvents: "none"
                }}
              />
            </div>

            {/* CONTROLS: ZOOM, FOCUS, SNAP PHOTO, TORCH */}
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-light)", display: "inline-flex", alignItems: "center", gap: "4px", minWidth: "74px" }}>
                  <ZoomIn size={14} /> {zoomLevel.toFixed(1)}x
                </span>
                <input
                  type="range"
                  min={hwZoomRange ? hwZoomRange.min : 1}
                  max={hwZoomRange ? hwZoomRange.max : 3.5}
                  step={hwZoomRange ? hwZoomRange.step : 0.25}
                  value={zoomLevel}
                  onChange={(e) => handleZoomChange(e.target.value)}
                  style={{ height: "28px", padding: 0, border: "none", flex: 1 }}
                  aria-label="Zoom level"
                />
              </div>

              {focusDistRange && focusDist !== null && (
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-light)", display: "inline-flex", alignItems: "center", gap: "4px", minWidth: "74px" }}>
                    <Focus size={14} /> Focus
                  </span>
                  <input
                    type="range"
                    min={focusDistRange.min}
                    max={focusDistRange.max}
                    step={focusDistRange.step}
                    value={focusDist}
                    onChange={(e) => handleFocusDistanceChange(e.target.value)}
                    style={{ height: "28px", padding: 0, border: "none", flex: 1 }}
                    aria-label="Manual close focus distance"
                  />
                </div>
              )}

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="secondary"
                  onClick={handleRefocus}
                  style={{ padding: "7px 11px", fontSize: "0.78rem", flex: "1 1 auto" }}
                >
                  <Focus size={14} /> Auto Focus
                </button>

                <button
                  type="button"
                  className="primary"
                  onClick={handleSnapAndScan}
                  disabled={snapping}
                  style={{ padding: "7px 11px", fontSize: "0.78rem", flex: "1 1 auto" }}
                >
                  <Aperture size={14} /> {snapping ? "Scanning..." : "Snap Photo"}
                </button>

                {torchSupported && (
                  <button
                    type="button"
                    className={torchOn ? "primary" : "secondary"}
                    onClick={handleToggleTorch}
                    style={{ padding: "7px 11px", fontSize: "0.78rem" }}
                  >
                    <Flashlight size={14} /> {torchOn ? "On" : "Flash"}
                  </button>
                )}
              </div>

              <div style={{ fontSize: "0.76rem", color: statusNote ? "var(--accent)" : "var(--text-light)", fontWeight: statusNote ? 700 : 500 }}>
                {statusNote ||
                  "Align barcode inside the box on the red line (requires 2 steady reads)."}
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
