"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  Keyboard,
  RefreshCw,
  ScanBarcode,
  SwitchCamera,
  Volume2,
  VolumeX,
  X,
  AlertTriangle,
} from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext";
import { playScanFeedbackTone, triggerHapticFeedback } from "../../lib/barcode-client-utils";

export interface UniversalScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (rawValue: string, source: "CAMERA" | "MANUAL") => Promise<string | void> | string | void;
  title?: string;
  titleAr?: string;
  continuous?: boolean;
  duplicateCooldownMs?: number;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
}

interface CameraDevice {
  id: string;
  label: string;
}

export function UniversalScannerModal({
  open,
  onClose,
  onScan,
  title = "Barcode & QR Scanner",
  titleAr = "ماسح الباركود ورمز QR",
  continuous: initialContinuous = false,
  duplicateCooldownMs = 1200,
  soundEnabled: initialSound = true,
  vibrationEnabled = true,
}: UniversalScannerModalProps) {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const regionId = `matager-scanner-${useId().replace(/:/g, "")}`;
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const busyRef = useRef(false);

  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [activeCameraIdx, setActiveCameraIdx] = useState(0);
  const [cameraState, setCameraState] = useState<"idle" | "starting" | "running" | "error">("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [continuous, setContinuous] = useState(initialContinuous);
  const [sound, setSound] = useState(initialSound);
  const [manualCode, setManualCode] = useState("");
  const [lastScanned, setLastScanned] = useState<{
    code: string;
    ok: boolean;
    message: string;
  } | null>(null);

  const stopCamera = useCallback(async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    setTorchOn(false);
    setTorchSupported(false);
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
      await inst.clear();
    } catch {
      // Ignore cleanup errors on unmount
    }
  }, []);

  const handleDecoded = useCallback(
    async (rawCode: string, source: "CAMERA" | "MANUAL") => {
      const clean = rawCode.trim();
      if (!clean) return;
      const now = Date.now();
      if (
        source === "CAMERA" &&
        lastScanRef.current.code === clean &&
        now - lastScanRef.current.at < duplicateCooldownMs
      ) {
        return;
      }
      if (busyRef.current) return;
      busyRef.current = true;
      lastScanRef.current = { code: clean, at: now };

      try {
        const feedback = await onScan(clean, source);
        if (sound) playScanFeedbackTone("success");
        if (vibrationEnabled) triggerHapticFeedback("success");
        setLastScanned({
          code: clean,
          ok: true,
          message:
            typeof feedback === "string" && feedback
              ? feedback
              : tr("Scanned successfully", "تم المسح بنجاح"),
        });
        if (!continuous && source === "CAMERA") {
          await stopCamera();
          onClose();
        }
      } catch (err) {
        if (sound) playScanFeedbackTone("error");
        if (vibrationEnabled) triggerHapticFeedback("error");
        setLastScanned({
          code: clean,
          ok: false,
          message: (err as Error).message || tr("Code not recognized", "الرمز غير معروف"),
        });
      } finally {
        busyRef.current = false;
      }
    },
    [continuous, duplicateCooldownMs, onClose, onScan, sound, stopCamera, tr, vibrationEnabled],
  );

  const startCamera = useCallback(
    async (cameraIndex = 0) => {
      await stopCamera();
      setCameraState("starting");
      setCameraError(null);

      if (typeof window === "undefined") return;
      const isSecure =
        window.isSecureContext ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";
      if (!isSecure) {
        setCameraState("error");
        setCameraError(
          tr(
            "Camera access requires HTTPS. Open Matager over HTTPS or use manual entry below.",
            "يتطلب الوصول إلى الكاميرا اتصال HTTPS آمن. افتح متاجر عبر HTTPS أو استخدم الإدخال اليدوي بالأسفل.",
          ),
        );
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState("error");
        setCameraError(
          tr(
            "This browser does not support camera scanning. Use manual entry or a USB/phone scanner.",
            "هذا المتصفح لا يدعم المسح بالكاميرا. استخدم الإدخال اليدوي أو قارئ USB أو الهاتف.",
          ),
        );
        return;
      }

      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        const deviceList = await Html5Qrcode.getCameras();
        const mapped: CameraDevice[] = (deviceList || []).map((d, i) => ({
          id: d.id,
          label: d.label || `Camera ${i + 1}`,
        }));
        setCameras(mapped);

        // Prefer rear/back/environment camera on initial start
        let chosenIdx = cameraIndex;
        if (cameraIndex === 0 && mapped.length > 1) {
          const rearIdx = mapped.findIndex((c) => /back|rear|environment/i.test(c.label));
          if (rearIdx >= 0) chosenIdx = rearIdx;
        }
        setActiveCameraIdx(chosenIdx);

        const inst = new Html5Qrcode(regionId, {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.ITF,
          ],
        });
        scannerRef.current = inst;

        const cameraTarget =
          mapped[chosenIdx]?.id || ({ facingMode: "environment" } as MediaTrackConstraints);

        await inst.start(
          cameraTarget,
          {
            fps: 12,
            qrbox: { width: 260, height: 160 },
            aspectRatio: 1.5,
          },
          (decodedText) => {
            void handleDecoded(decodedText, "CAMERA");
          },
          () => {
            // Frame had no readable code — expected during scanning
          },
        );

        setCameraState("running");

        // Check torch/flashlight capability
        try {
          const caps = inst.getRunningTrackCameraCapabilities();
          if (caps && caps.torchFeature && caps.torchFeature().isSupported()) {
            setTorchSupported(true);
          }
        } catch {
          setTorchSupported(false);
        }
      } catch (err) {
        const msg = (err as Error)?.message || String(err);
        setCameraState("error");
        if (/Permission|NotAllowedError/i.test(msg)) {
          setCameraError(
            tr(
              "Camera permission was denied. Allow camera access in your browser settings and retry.",
              "تم رفض إذن الكاميرا. اسمح بالوصول للكاميرا من إعدادات المتصفح ثم أعد المحاولة.",
            ),
          );
        } else if (/NotFoundError|no camera/i.test(msg)) {
          setCameraError(
            tr(
              "No camera was detected on this device. Connect a webcam or use manual entry below.",
              "لم يتم العثور على كاميرا في هذا الجهاز. وصّل كاميرا أو استخدم الإدخال اليدوي بالأسفل.",
            ),
          );
        } else {
          setCameraError(msg);
        }
      }
    },
    [handleDecoded, regionId, stopCamera, tr],
  );

  useEffect(() => {
    if (!open) {
      void stopCamera();
      setCameraState("idle");
      setLastScanned(null);
      setManualCode("");
      return;
    }
    const timer = setTimeout(() => {
      void startCamera(0);
    }, 120);
    return () => {
      clearTimeout(timer);
      void stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  const toggleTorch = async () => {
    const inst = scannerRef.current;
    if (!inst || !torchSupported) return;
    try {
      const next = !torchOn;
      await inst.getRunningTrackCameraCapabilities().torchFeature().apply(next);
      setTorchOn(next);
    } catch {
      // Ignore if device refuses torch toggle
    }
  };

  const switchCamera = () => {
    if (cameras.length < 2) return;
    const nextIdx = (activeCameraIdx + 1) % cameras.length;
    void startCamera(nextIdx);
  };

  const submitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const code = manualCode.trim();
    setManualCode("");
    await handleDecoded(code, "MANUAL");
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      dir={isAr ? "rtl" : "ltr"}
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-950 text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <ScanBarcode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">{tr(title, titleAr)}</h3>
              <p className="text-[11px] text-slate-400">
                {tr(
                  "EAN-13, EAN-8, UPC, Code 128, Code 39, ITF-14 & QR",
                  "EAN-13 و EAN-8 و UPC و Code 128 و Code 39 و ITF-14 و QR",
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopCamera();
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
            aria-label={tr("Close scanner", "إغلاق الماسح")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="p-4 space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black min-h-[240px] flex items-center justify-center">
            <div id={regionId} className="w-full" />

            {cameraState === "starting" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/80 text-slate-300 text-xs">
                <RefreshCw className="h-5 w-5 animate-spin text-indigo-400" />
                <span>{tr("Initializing camera...", "جارٍ تشغيل الكاميرا...")}</span>
              </div>
            )}

            {cameraState === "error" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-5 text-center">
                <CameraOff className="h-8 w-8 text-amber-400" />
                <p className="text-xs text-slate-300 max-w-sm leading-relaxed">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => void startCamera(activeCameraIdx)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 transition"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {tr("Retry Camera", "إعادة المحاولة")}
                </button>
              </div>
            )}

            {cameraState === "running" && (
              <div className="pointer-events-none absolute bottom-2 inset-x-2 flex items-center justify-between text-[11px] px-2.5 py-1 rounded-lg bg-black/60 text-emerald-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  {tr("Align barcode or QR inside frame", "وجّه الباركود أو رمز QR داخل الإطار")}
                </span>
                <span className="text-slate-400">
                  {continuous ? tr("Continuous", "مستمر") : tr("Single", "مسح واحد")}
                </span>
              </div>
            )}
          </div>

          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {cameras.length > 1 && (
                <button
                  type="button"
                  onClick={switchCamera}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs hover:bg-white/10 transition"
                >
                  <SwitchCamera className="h-3.5 w-3.5" />
                  {tr("Switch Camera", "تبديل الكاميرا")}
                </button>
              )}
              {torchSupported && (
                <button
                  type="button"
                  onClick={() => void toggleTorch()}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    torchOn
                      ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                      : "border-white/10 bg-white/5 hover:bg-white/10"
                  }`}
                >
                  <Flashlight className="h-3.5 w-3.5" />
                  {torchOn ? tr("Flash On", "الفلاش يعمل") : tr("Flashlight", "الفلاش")}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSound((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs hover:bg-white/10 transition"
                title={tr("Toggle beep sound", "تبديل صوت المسح")}
              >
                {sound ? <Volume2 className="h-3.5 w-3.5 text-emerald-400" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={continuous}
                onChange={(e) => setContinuous(e.target.checked)}
                className="rounded border-white/20 bg-slate-900 accent-indigo-500"
              />
              {tr("Continuous scanning", "مسح مستمر")}
            </label>
          </div>

          {/* Last Scanned Feedback */}
          {lastScanned && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                lastScanned.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-200"
              }`}
            >
              {lastScanned.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              )}
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[11px] truncate opacity-85">{lastScanned.code}</div>
                <div className="font-medium mt-0.5">{lastScanned.message}</div>
              </div>
            </div>
          )}

          {/* Manual Fallback Input */}
          <form onSubmit={submitManual} className="pt-2 border-t border-white/10">
            <label className="block text-[11px] font-medium text-slate-400 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Keyboard className="h-3.5 w-3.5" />
                {tr("Or enter barcode / SKU manually", "أو أدخل الباركود أو SKU يدوياً")}
              </span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={tr("Enter barcode, SKU, or order code...", "أدخل الباركود أو SKU أو رقم الطلب...")}
                className="flex-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 transition"
              >
                <Camera className="h-3.5 w-3.5" />
                {tr("Lookup", "بحث")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
