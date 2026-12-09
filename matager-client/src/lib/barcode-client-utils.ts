import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import type { BarcodeFormat } from "./barcode-api";

/**
 * Plays a short crisp beep using the Web Audio API (no external audio assets required).
 */
export function playScanFeedbackTone(type: "success" | "error" | "paired" = "success") {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "success") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(1180, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
      osc.start();
      osc.stop(ctx.currentTime + 0.11);
    } else if (type === "paired") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.setValueAtTime(1120, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start();
      osc.stop(ctx.currentTime + 0.22);
    } else {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(260, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start();
      osc.stop(ctx.currentTime + 0.22);
    }
    setTimeout(() => {
      ctx.close().catch(() => null);
    }, 350);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function triggerHapticFeedback(type: "success" | "error" = "success") {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(type === "success" ? 45 : [60, 40, 60]);
  } catch {
    // Ignore unsupported vibration
  }
}

export async function renderQrToDataUrl(
  value: string,
  opts?: { width?: number; margin?: number; errorCorrectionLevel?: "L" | "M" | "Q" | "H" },
): Promise<string> {
  return QRCode.toDataURL(value, {
    width: opts?.width ?? 220,
    margin: opts?.margin ?? 2,
    errorCorrectionLevel: opts?.errorCorrectionLevel ?? "M",
    color: { dark: "#000000", light: "#FFFFFF" },
  });
}

export async function renderQrToSvgString(
  value: string,
  opts?: { margin?: number; errorCorrectionLevel?: "L" | "M" | "Q" | "H" },
): Promise<string> {
  return QRCode.toString(value, {
    type: "svg",
    margin: opts?.margin ?? 1,
    errorCorrectionLevel: opts?.errorCorrectionLevel ?? "M",
  });
}

const JSBARCODE_FORMAT_MAP: Partial<Record<BarcodeFormat, string>> = {
  EAN13: "EAN13",
  EAN8: "EAN8",
  UPCA: "UPC",
  UPCE: "UPCE",
  CODE128: "CODE128",
  CODE39: "CODE39",
  ITF14: "ITF14",
  GS1_128: "CODE128",
};

/**
 * Renders a 1D barcode into an SVG string in the browser for instant label previews & crisp vector printing.
 */
export function renderBarcodeToSvgString(
  code: string,
  format: BarcodeFormat,
  opts?: { height?: number; width?: number; displayValue?: boolean; fontSize?: number },
): string {
  if (typeof document === "undefined" || !code.trim()) return "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const jsFormat = JSBARCODE_FORMAT_MAP[format] || "CODE128";
  try {
    JsBarcode(svg, code.trim(), {
      format: jsFormat,
      width: opts?.width ?? 1.6,
      height: opts?.height ?? 42,
      displayValue: opts?.displayValue ?? true,
      fontSize: opts?.fontSize ?? 11,
      margin: 4,
      background: "#ffffff",
      lineColor: "#000000",
    });
    return svg.outerHTML;
  } catch {
    // Fallback to CODE128 if user entered a non-standard code for preview
    try {
      JsBarcode(svg, code.trim(), {
        format: "CODE128",
        width: opts?.width ?? 1.5,
        height: opts?.height ?? 42,
        displayValue: opts?.displayValue ?? true,
        fontSize: opts?.fontSize ?? 11,
        margin: 4,
        background: "#ffffff",
        lineColor: "#000000",
      });
      return svg.outerHTML;
    } catch {
      return "";
    }
  }
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function generateClientEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
