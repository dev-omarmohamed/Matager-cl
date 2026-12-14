"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  Keyboard,
  Link2Off,
  Loader2,
  QrCode,
  RefreshCw,
  ScanBarcode,
  ShieldCheck,
  Smartphone,
  SwitchCamera,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext";
import { LanguageSwitcher } from "../../i18n/LanguageSwitcher";
import {
  barcodeApi,
  type ClaimedPhoneSession,
  type ScanResolutionResult,
} from "../../lib/barcode-api";
import {
  generateClientEventId,
  playScanFeedbackTone,
  triggerHapticFeedback,
} from "../../lib/barcode-client-utils";

const STORAGE_KEY = "matager_phone_scanner_session_v1";

interface RecentScanEntry {
  eventId: string;
  code: string;
  label: string;
  found: boolean;
  price?: number;
  at: string;
}

export interface MobilePhoneScannerAppProps {
  initialSessionId?: string | null;
  initialPairingToken?: string | null;
}

export function MobilePhoneScannerApp({
  initialSessionId,
  initialPairingToken,
}: MobilePhoneScannerAppProps) {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const regionId = `mobile-scanner-${useId().replace(/:/g, "")}`;
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const sendingRef = useRef(false);

  const [session, setSession] = useState<ClaimedPhoneSession | null>(null);
  const [pairingCode, setPairingCode] = useState("");
  const [deviceName, setDeviceName] = useState("My Smartphone");
  const [pairingLoading, setPairingLoading] = useState(false);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [connectionOk, setConnectionOk] = useState(true);
  const [scanMode, setScanMode] = useState<"IDLE" | "PAIR_QR" | "PRODUCT_SCAN">("IDLE");

  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [cameraIdx, setCameraIdx] = useState(0);
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [sound, setSound] = useState(true);
  const [vibrate, setVibrate] = useState(true);
  const [manualInput, setManualInput] = useState("");
  const [recentScans, setRecentScans] = useState<RecentScanEntry[]>([]);
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    code: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  // Detect default phone model name
  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const ua = navigator.userAgent;
    if (/iPhone/i.test(ua)) setDeviceName("iPhone Scanner");
    else if (/iPad/i.test(ua)) setDeviceName("iPad Scanner");
    else if (/Android/i.test(ua)) setDeviceName("Android Scanner");
  }, []);

  // Restore saved session if still active
  useEffect(() => {
    if (initialSessionId && initialPairingToken) return;
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as ClaimedPhoneSession;
      if (saved?.deviceToken && new Date(saved.expiresAt).getTime() > Date.now()) {
        barcodeApi
          .heartbeatPhone(saved.deviceToken)
          .then(() => {
            setSession(saved);
            setConnectionOk(true);
          })
          .catch(() => {
            sessionStorage.removeItem(STORAGE_KEY);
          });
      }
    } catch {
      // Ignore storage errors
    }
  }, [initialSessionId, initialPairingToken]);

  const stopCamera = useCallback(async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    setCameraRunning(false);
    setTorchOn(false);
    setTorchSupported(false);
    if (!inst) return;
    try {
      if (inst.isScanning) await inst.stop();
      await inst.clear();
    } catch {
      // Ignore cleanup errors
    }
  }, []);

  const claimSession = useCallback(
    async (params: { sessionId?: string; pairingToken?: string; pairingCode?: string }) => {
      setPairingLoading(true);
      setPairingError(null);
      try {
        const claimed = await barcodeApi.claimPhoneSession({
          ...params,
          deviceName: deviceName.trim() || "Smartphone Scanner",
        });
        setSession(claimed);
        setConnectionOk(true);
        setScanMode("IDLE");
        try {
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(claimed));
        } catch {
          // Ignore storage failure
        }
        if (sound) playScanFeedbackTone("paired");
        if (vibrate) triggerHapticFeedback("success");
      } catch (err) {
        setPairingError(
          (err as Error).message || tr("Pairing failed. Please scan a fresh QR code.", "فشل الاقتران. امسح رمز QR جديد."),
        );
        if (sound) playScanFeedbackTone("error");
      } finally {
        setPairingLoading(false);
      }
    },
    [deviceName, sound, tr, vibrate],
  );

  // Auto-claim when opened from QR URL (`/scanner/pair?sid=...&tok=...`)
  const autoClaimedRef = useRef(false);
  useEffect(() => {
    if (initialSessionId && initialPairingToken && !autoClaimedRef.current) {
      autoClaimedRef.current = true;
      void claimSession({ sessionId: initialSessionId, pairingToken: initialPairingToken });
    }
  }, [initialSessionId, initialPairingToken, claimSession]);

  // Periodic heartbeat & network reconnection monitor
  useEffect(() => {
    if (!session?.deviceToken) return;
    const id = setInterval(() => {
      barcodeApi
        .heartbeatPhone(session.deviceToken)
        .then(() => setConnectionOk(true))
        .catch((err: Error) => {
          if (/revoked|expired|Invalid/i.test(err.message || "")) {
            void stopCamera();
            setSession(null);
            sessionStorage.removeItem(STORAGE_KEY);
            setPairingError(err.message);
          } else {
            setConnectionOk(false);
          }
        });
    }, 25_000);
    return () => clearInterval(id);
  }, [session?.deviceToken, stopCamera]);

  const sendScannedValue = useCallback(
    async (rawCode: string) => {
      if (!session?.deviceToken) return;
      const clean = rawCode.trim();
      if (!clean) return;

      const now = Date.now();
      if (lastScanRef.current.code === clean && now - lastScanRef.current.at < 1100) {
        return;
      }
      if (sendingRef.current) return;
      sendingRef.current = true;
      lastScanRef.current = { code: clean, at: now };

      try {
        const res = await barcodeApi.submitRemoteScan(session.deviceToken, {
          rawValue: clean,
          clientEventId: generateClientEventId(),
        });
        setConnectionOk(true);
        const r: ScanResolutionResult = res.resolution;
        if (sound) playScanFeedbackTone(r.found ? "success" : "error");
        if (vibrate) triggerHapticFeedback(r.found ? "success" : "error");

        const label =
          r.posCartPreview?.name ||
          r.label ||
          (r.found ? clean : tr("Unknown code (sent to desktop)", "رمز غير معروف (تم إرساله للكمبيوتر)"));

        setLastResult({
          ok: r.found,
          code: r.normalizedValue || clean,
          title: label,
          subtitle: r.posCartPreview
            ? `${r.posCartPreview.unitPrice.toFixed(2)} EGP · ${tr("Stock:", "المخزون:")} ${r.posCartPreview.availableQty}`
            : r.error || tr("Delivered to desktop", "تم الإرسال للكمبيوتر"),
        });

        setRecentScans((prev) => [
          {
            eventId: res.eventId,
            code: r.normalizedValue || clean,
            label,
            found: r.found,
            price: r.posCartPreview?.unitPrice,
            at: new Date().toLocaleTimeString(),
          },
          ...prev.slice(0, 9),
        ]);
      } catch (err) {
        const msg = (err as Error).message || "Failed to transmit scan";
        if (sound) playScanFeedbackTone("error");
        if (vibrate) triggerHapticFeedback("error");
        if (/revoked|expired/i.test(msg)) {
          await stopCamera();
          setSession(null);
          sessionStorage.removeItem(STORAGE_KEY);
          setPairingError(msg);
        } else {
          setConnectionOk(false);
          setLastResult({ ok: false, code: clean, title: msg });
        }
      } finally {
        sendingRef.current = false;
      }
    },
    [session?.deviceToken, sound, stopCamera, tr, vibrate],
  );

  const startCamera = useCallback(
    async (mode: "PAIR_QR" | "PRODUCT_SCAN", camIdx = 0) => {
      await stopCamera();
      setScanMode(mode);
      setCameraError(null);

      const isSecure =
        typeof window !== "undefined" &&
        (window.isSecureContext ||
          window.location.hostname === "localhost" ||
          window.location.hostname === "127.0.0.1");
      if (!isSecure) {
        setCameraError(
          tr(
            "Mobile browser camera requires HTTPS. Open this page via HTTPS or use manual input below.",
            "كاميرا الهاتف تتطلب اتصال HTTPS. افتح هذه الصفحة عبر HTTPS أو استخدم الإدخال اليدوي بالأسفل.",
          ),
        );
        return;
      }

      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        const list = await Html5Qrcode.getCameras();
        const mapped = (list || []).map((c, i) => ({ id: c.id, label: c.label || `Camera ${i + 1}` }));
        setCameras(mapped);

        let chosen = camIdx;
        if (camIdx === 0 && mapped.length > 1) {
          const rear = mapped.findIndex((c) => /back|rear|environment/i.test(c.label));
          if (rear >= 0) chosen = rear;
        }
        setCameraIdx(chosen);

        const inst = new Html5Qrcode(regionId, {
          verbose: false,
          formatsToSupport:
            mode === "PAIR_QR"
              ? [Html5QrcodeSupportedFormats.QR_CODE]
              : [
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

        await inst.start(
          mapped[chosen]?.id || { facingMode: "environment" },
          { fps: 12, qrbox: mode === "PAIR_QR" ? { width: 220, height: 220 } : { width: 260, height: 150 } },
          (decoded) => {
            if (mode === "PAIR_QR") {
              try {
                const parsed = new URL(decoded);
                const sid = parsed.searchParams.get("sid");
                const tok = parsed.searchParams.get("tok");
                if (sid && tok) {
                  void stopCamera();
                  void claimSession({ sessionId: sid, pairingToken: tok });
                }
              } catch {
                // Ignore non-pairing QR codes while in PAIR_QR mode
              }
            } else {
              void sendScannedValue(decoded);
            }
          },
          () => {},
        );

        setCameraRunning(true);
        try {
          const caps = inst.getRunningTrackCameraCapabilities();
          if (caps?.torchFeature?.().isSupported()) setTorchSupported(true);
        } catch {
          setTorchSupported(false);
        }
      } catch (err) {
        setCameraError((err as Error).message || tr("Unable to start camera", "تعذر تشغيل الكاميرا"));
      }
    },
    [claimSession, regionId, sendScannedValue, stopCamera, tr],
  );

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const toggleTorch = async () => {
    const inst = scannerRef.current;
    if (!inst || !torchSupported) return;
    try {
      const next = !torchOn;
      await inst.getRunningTrackCameraCapabilities().torchFeature().apply(next);
      setTorchOn(next);
    } catch {
      // Ignore
    }
  };

  const handleDisconnect = async () => {
    await stopCamera();
    if (session?.deviceToken) {
      await barcodeApi.disconnectPhone(session.deviceToken).catch(() => null);
    }
    sessionStorage.removeItem(STORAGE_KEY);
    setSession(null);
    setLastResult(null);
    setRecentScans([]);
  };

  return (
    <div
      className="min-h-screen bg-[var(--color-surface-elevated)] text-white flex flex-col"
      dir={isAr ? "rtl" : "ltr"}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[var(--color-surface-elevated)] backdrop-blur px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-tight">
              {tr("Matager Wireless Scanner", "ماسح متاجر اللاسلكي")}
            </h1>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              {session
                ? `${session.storeName} · ${session.context}`
                : tr("Pair your phone with desktop POS", "اربط هاتفك بنقطة البيع على الكمبيوتر")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {session && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border ${
                connectionOk
                  ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                  : "border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)]"
              }`}
            >
              {connectionOk ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {connectionOk ? tr("Live", "متصل") : tr("Reconnecting", "إعادة اتصال")}
            </span>
          )}
          <LanguageSwitcher />
        </div>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto p-4 space-y-4">
        {pairingError && (
          <div className="flex items-start gap-2 rounded-xl border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] p-3 text-xs text-[var(--color-status-red)]">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--color-status-red)]" />
            <span>{pairingError}</span>
          </div>
        )}

        {/* UNPAIRED STATE */}
        {!session ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--color-text-dim)] mb-1">
                  {tr("Device Name", "اسم الجهاز")}
                </label>
                <input
                  type="text"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {pairingLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-sm text-indigo-300">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  {tr("Connecting to desktop...", "جارٍ الربط بالكمبيوتر...")}
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void startCamera("PAIR_QR")}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500 transition"
                  >
                    <QrCode className="h-5 w-5" />
                    {tr("Scan Desktop Pairing QR", "مسح رمز QR من شاشة الكمبيوتر")}
                  </button>

                  {scanMode === "PAIR_QR" && (
                    <div className="space-y-2">
                      <div className="overflow-hidden rounded-xl border border-white/15 bg-black min-h-[220px]">
                        <div id={regionId} className="w-full" />
                      </div>
                      {cameraError && <p className="text-xs text-[var(--color-status-amber)]">{cameraError}</p>}
                      <button
                        type="button"
                        onClick={() => {
                          void stopCamera();
                          setScanMode("IDLE");
                        }}
                        className="w-full rounded-lg border border-white/15 py-2 text-xs text-[var(--color-text-dim)]"
                      >
                        {tr("Cancel Camera", "إيقاف الكاميرا")}
                      </button>
                    </div>
                  )}

                  <div className="relative py-1 text-center text-[11px] text-[var(--color-text-muted)]">
                    {tr("OR ENTER 6-CHARACTER CODE", "أو أدخل رمز الاقتران")}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (pairingCode.trim()) void claimSession({ pairingCode: pairingCode.trim() });
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={pairingCode}
                      onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
                      placeholder="ABC-123"
                      className="flex-1 rounded-xl border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2.5 text-center font-mono text-sm tracking-widest uppercase text-white focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!pairingCode.trim()}
                      className="rounded-xl bg-[var(--color-status-green-solid)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-status-green-solid)] disabled:opacity-40 transition"
                    >
                      {tr("Connect", "ربط")}
                    </button>
                  </form>
                </>
              )}
            </div>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-status-green)]" />
              {tr("Encrypted session-scoped pairing · Works over any network", "اقتران مشفر آمن · يعمل عبر أي شبكة")}
            </div>
          </div>
        ) : (
          /* PAIRED SCANNER STATE */
          <div className="space-y-4">
            {/* Camera Box */}
            <div className="rounded-2xl border border-white/15 bg-black overflow-hidden">
              <div id={regionId} className={cameraRunning ? "w-full min-h-[240px]" : "hidden"} />
              {!cameraRunning && (
                <div className="p-6 text-center space-y-3 bg-[var(--color-surface-elevated)]">
                  {cameraError ? (
                    <>
                      <CameraOff className="h-9 w-9 text-[var(--color-status-amber)] mx-auto" />
                      <p className="text-xs text-[var(--color-status-amber)]">{cameraError}</p>
                    </>
                  ) : (
                    <>
                      <ScanBarcode className="h-10 w-10 text-indigo-400 mx-auto" />
                      <p className="text-xs text-[var(--color-text-dim)]">
                        {tr("Tap below to activate your rear camera and start scanning.", "اضغط بالأسفل لتشغيل الكاميرا والبدء بالمسح.")}
                      </p>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => void startCamera("PRODUCT_SCAN", cameraIdx)}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500 transition"
                  >
                    <Camera className="h-4 w-4" />
                    {tr("Start Camera Scanner", "تشغيل ماسح الكاميرا")}
                  </button>
                </div>
              )}
            </div>

            {/* Camera Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {cameraRunning && (
                  <button
                    type="button"
                    onClick={() => void stopCamera()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-[var(--color-text-dim)]"
                  >
                    <CameraOff className="h-3.5 w-3.5" />
                    {tr("Pause", "إيقاف مؤقت")}
                  </button>
                )}
                {cameraRunning && cameras.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void startCamera("PRODUCT_SCAN", (cameraIdx + 1) % cameras.length)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-[var(--color-text-dim)]"
                  >
                    <SwitchCamera className="h-3.5 w-3.5" />
                    {tr("Flip", "تبديل")}
                  </button>
                )}
                {cameraRunning && torchSupported && (
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs ${
                      torchOn
                        ? "border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)]"
                        : "border-white/15 bg-white/5 text-[var(--color-text-dim)]"
                    }`}
                  >
                    <Flashlight className="h-3.5 w-3.5" />
                    {tr("Flash", "فلاش")}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSound((s) => !s)}
                  className="rounded-lg border border-white/15 bg-white/5 p-2 text-xs"
                  title={tr("Sound", "الصوت")}
                >
                  {sound ? <Volume2 className="h-3.5 w-3.5 text-[var(--color-status-green)]" /> : <VolumeX className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] px-2.5 py-1.5 text-xs text-[var(--color-status-red)]"
                >
                  <Link2Off className="h-3.5 w-3.5" />
                  {tr("Disconnect", "فصل")}
                </button>
              </div>
            </div>

            {/* Last Scanned Result */}
            {lastResult && (
              <div
                className={`rounded-xl border p-3 flex items-start gap-2.5 ${
                  lastResult.ok
                    ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                    : "border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)]"
                }`}
              >
                {lastResult.ok ? (
                  <CheckCircle2 className="h-5 w-5 text-[var(--color-status-green)] shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-[var(--color-status-amber)] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold truncate">{lastResult.title}</div>
                  {lastResult.subtitle && <div className="text-xs opacity-85">{lastResult.subtitle}</div>}
                  <div className="text-[11px] font-mono opacity-65 mt-0.5 truncate">{lastResult.code}</div>
                </div>
              </div>
            )}

            {/* Manual Fallback */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualInput.trim()) return;
                const code = manualInput.trim();
                setManualInput("");
                void sendScannedValue(code);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Keyboard className="h-4 w-4 text-[var(--color-text-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={tr("Type barcode manually...", "أدخل الباركود يدوياً...")}
                  className="w-full rounded-xl border border-white/15 bg-[var(--color-surface-elevated)] ps-9 pe-3 py-2.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!manualInput.trim()}
                className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                {tr("Send", "إرسال")}
              </button>
            </form>

            {/* Recent Scans */}
            {recentScans.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--color-text-muted)]">
                  <span>{tr("Recent Scans Sent to Desktop", "آخر عمليات المسح المرسلة للكمبيوتر")}</span>
                  <span>{recentScans.length}</span>
                </div>
                <div className="divide-y divide-white/5">
                  {recentScans.map((entry) => (
                    <div key={entry.eventId} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{entry.label}</div>
                        <div className="text-[10px] font-mono text-[var(--color-text-muted)] truncate">{entry.code}</div>
                      </div>
                      <span className="text-[10px] text-[var(--color-text-muted)] shrink-0">{entry.at}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Reconnect Helper */}
            {!connectionOk && (
              <button
                type="button"
                onClick={() => {
                  if (session?.deviceToken) {
                    barcodeApi
                      .heartbeatPhone(session.deviceToken)
                      .then(() => setConnectionOk(true))
                      .catch(() => null);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] py-2 text-xs text-[var(--color-status-amber)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {tr("Tap to Reconnect", "اضغط لإعادة الاتصال")}
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
