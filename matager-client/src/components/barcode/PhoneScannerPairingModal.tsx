"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Link2Off,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext";
import { renderQrToDataUrl } from "../../lib/barcode-client-utils";
import type { useRemotePhoneScanner } from "../../hooks/useRemotePhoneScanner";

export interface PhoneScannerPairingModalProps {
  open: boolean;
  onClose: () => void;
  phoneScanner: ReturnType<typeof useRemotePhoneScanner>;
}

export function PhoneScannerPairingModal({
  open,
  onClose,
  phoneScanner,
}: PhoneScannerPairingModalProps) {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open && !phoneScanner.session && !phoneScanner.loading) {
      void phoneScanner.startPairing();
    }
  }, [open, phoneScanner.session, phoneScanner.loading, phoneScanner.startPairing]);

  useEffect(() => {
    let active = true;
    if (phoneScanner.session?.qrPayload) {
      renderQrToDataUrl(phoneScanner.session.qrPayload, {
        width: 240,
        margin: 2,
        errorCorrectionLevel: "M",
      })
        .then((url) => {
          if (active) setQrDataUrl(url);
        })
        .catch(() => {
          if (active) setQrDataUrl(null);
        });
    } else {
      setQrDataUrl(null);
    }
    return () => {
      active = false;
    };
  }, [phoneScanner.session?.qrPayload]);

  if (!open) return null;

  const copyPairingUrl = async () => {
    if (!phoneScanner.session?.pairingUrl) return;
    try {
      await navigator.clipboard.writeText(phoneScanner.session.pairingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const statusBadge = (() => {
    switch (phoneScanner.status) {
      case "PAIRED":
        return {
          cls: "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] border-[var(--color-status-green-border)]",
          label: tr("Connected", "متصل"),
        };
      case "PENDING":
        return {
          cls: "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] border-[var(--color-status-amber-border)]",
          label: tr("Waiting for phone...", "بانتظار مسح الهاتف..."),
        };
      case "DISCONNECTED":
        return {
          cls: "bg-[var(--color-status-orange-bg)] text-[var(--color-status-orange)] border-[var(--color-status-orange-border)]",
          label: tr("Phone disconnected", "انقطع اتصال الهاتف"),
        };
      case "REVOKED":
      case "EXPIRED":
        return {
          cls: "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] border-[var(--color-status-red-border)]",
          label: tr("Session ended", "انتهت الجلسة"),
        };
      default:
        return {
          cls: "bg-[var(--color-surface-active)] text-[var(--color-text-dim)] border-[var(--color-border-hover)]",
          label: tr("Not paired", "غير مقترن"),
        };
    }
  })();

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      dir={isAr ? "rtl" : "ltr"}
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[var(--color-surface-elevated)] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">
                {tr("Connect Phone Wireless Scanner", "ربط الهاتف كماسح باركود لاسلكي")}
              </h3>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {tr("Scan products with your phone — results appear here instantly", "امسح المنتجات بهاتفك وستظهر النتائج هنا فوراً")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-white/10 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Status Row */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              {phoneScanner.streamConnected ? (
                <Wifi className="h-4 w-4 text-[var(--color-status-green)]" />
              ) : (
                <WifiOff className="h-4 w-4 text-[var(--color-status-amber)]" />
              )}
              <span className="text-[var(--color-text-dim)]">
                {phoneScanner.deviceName || tr("No device paired yet", "لم يتم ربط هاتف بعد")}
              </span>
            </div>
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>

          {phoneScanner.error && (
            <div className="rounded-xl border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] px-3 py-2 text-xs text-[var(--color-status-red)]">
              {phoneScanner.error}
            </div>
          )}

          {/* PAIRED VIEW */}
          {phoneScanner.status === "PAIRED" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] p-4 text-center space-y-2">
                <CheckCircle2 className="h-10 w-10 text-[var(--color-status-green)] mx-auto" />
                <div className="text-sm font-semibold text-[var(--color-status-green)]">
                  {tr("Smartphone Connected & Ready", "الهاتف متصل وجاهز للمسح")}
                </div>
                <div className="text-xs text-[var(--color-text-dim)]">
                  {tr("Device:", "الجهاز:")} <strong>{phoneScanner.deviceName}</strong> ·{" "}
                  {tr("Scans received:", "عمليات المسح:")} <strong>{phoneScanner.scanCount}</strong>
                </div>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {tr(
                    "You can close this dialog — your phone stays connected in the background.",
                    "يمكنك إغلاق هذه النافذة — سيبقى هاتفك متصلاً في الخلفية.",
                  )}
                </p>
              </div>

              {phoneScanner.lastScan && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                  <div className="text-[11px] text-[var(--color-text-muted)]">{tr("Last scanned item", "آخر عنصر ممسوح")}</div>
                  <div className="font-medium text-white mt-0.5">
                    {phoneScanner.lastScan.label || phoneScanner.lastScan.normalizedValue}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void phoneScanner.revokePairing()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] px-3 py-2 text-xs font-medium text-[var(--color-status-red)] hover:bg-[var(--color-status-red-bg)] transition"
                >
                  <Link2Off className="h-3.5 w-3.5" />
                  {tr("Disconnect & Revoke", "فصل وإلغاء الاقتران")}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-[var(--color-status-green-solid)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-status-green-solid)] transition"
                >
                  {tr("Continue Working", "متابعة العمل")}
                </button>
              </div>
            </div>
          ) : (
            /* PAIRING QR VIEW */
            <div className="space-y-3">
              <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-white p-4">
                {phoneScanner.loading || !qrDataUrl ? (
                  <div className="flex h-[220px] w-[220px] items-center justify-center text-[var(--color-text-muted)]">
                    <Loader2 className="h-7 w-7 animate-spin" />
                  </div>
                ) : (
                  <img
                    src={qrDataUrl}
                    alt="Phone Scanner Pairing QR"
                    className="h-[220px] w-[220px] object-contain"
                  />
                )}
              </div>

              {phoneScanner.session?.pairingCode && (
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                      {tr("Manual Pairing Code (valid 5 min)", "رمز الاقتران اليدوي (صالح 5 دقائق)")}
                    </div>
                    <div className="font-mono text-lg font-bold tracking-widest text-indigo-300">
                      {phoneScanner.session.pairingCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyPairingUrl()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs hover:bg-white/10 transition"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copied ? tr("Copied!", "تم النسخ!") : tr("Copy Link", "نسخ الرابط")}
                  </button>
                </div>
              )}

              <ol className="space-y-1.5 text-xs text-[var(--color-text-dim)] list-decimal list-inside bg-white/[0.02] rounded-xl p-3 border border-white/10">
                <li>
                  {tr(
                    "Point your smartphone camera at the QR code above (or open /scanner on your phone).",
                    "وجّه كاميرا هاتفك إلى رمز QR أعلاه (أو افتح صفحة /scanner على هاتفك).",
                  )}
                </li>
                <li>
                  {tr(
                    "Works over any Wi-Fi or mobile data network — no app install required.",
                    "يعمل عبر أي شبكة Wi-Fi أو بيانات الهاتف — لا يتطلب تثبيت تطبيق.",
                  )}
                </li>
                <li>
                  {tr(
                    "Start scanning barcodes; items will appear immediately in this desktop window.",
                    "ابدأ بمسح الباركود وستظهر المنتجات فوراً في شاشة الكمبيوتر.",
                  )}
                </li>
              </ol>

              <div className="flex items-center justify-between pt-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-status-green)]" />
                  {tr("One-time encrypted pairing token", "رمز اقتران مشفر لمرة واحدة")}
                </span>
                <button
                  type="button"
                  onClick={() => void phoneScanner.startPairing()}
                  disabled={phoneScanner.loading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10 disabled:opacity-40 transition"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${phoneScanner.loading ? "animate-spin" : ""}`} />
                  {tr("New QR", "رمز جديد")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
