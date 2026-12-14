"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDash } from "@/lib/useDash";
import { btnGhost, btnPrimary, divider, focusRing, inputCls } from "./styles";

export interface ImageEditorModalProps {
  isOpen: boolean;
  imageUrl: string;
  title?: string;
  fileName?: string;
  recommendedSize?: {
    width: number;
    height: number;
    label?: string;
    labelAr?: string;
  };
  onClose: () => void;
  onApply: (editedFile: File) => Promise<void> | void;
}

type OutputFormat = "image/webp" | "image/jpeg" | "image/png";
type FitMode = "cover" | "contain" | "stretch";
type EditorTab = "colors" | "size" | "quality";

interface ColorAdjustments {
  brightness: number; // 20 - 200
  contrast: number; // 20 - 200
  saturation: number; // 0 - 200
  hue: number; // -180 - 180
  sepia: number; // 0 - 100
  grayscale: number; // 0 - 100
  blur: number; // 0 - 10
}

const DEFAULT_COLORS: ColorAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  sepia: 0,
  grayscale: 0,
  blur: 0,
};

const COLOR_PRESETS: Array<{
  id: string;
  en: string;
  ar: string;
  values: ColorAdjustments;
}> = [
  { id: "original", en: "Original", ar: "أصلي", values: { ...DEFAULT_COLORS } },
  {
    id: "vivid",
    en: "Vivid",
    ar: "حيوي",
    values: { ...DEFAULT_COLORS, brightness: 105, contrast: 116, saturation: 135 },
  },
  {
    id: "warm",
    en: "Warm",
    ar: "دافئ",
    values: { ...DEFAULT_COLORS, brightness: 104, contrast: 106, saturation: 115, sepia: 24 },
  },
  {
    id: "cool",
    en: "Cool",
    ar: "بارد",
    values: { ...DEFAULT_COLORS, brightness: 102, contrast: 108, saturation: 96, hue: -14 },
  },
  {
    id: "bw",
    en: "B & W",
    ar: "أبيض وأسود",
    values: { ...DEFAULT_COLORS, grayscale: 100, contrast: 115 },
  },
  {
    id: "soft",
    en: "Soft",
    ar: "ناعم",
    values: { ...DEFAULT_COLORS, brightness: 108, contrast: 92, saturation: 88 },
  },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildFilterString(c: ColorAdjustments): string {
  const parts: string[] = [];
  if (c.brightness !== 100) parts.push(`brightness(${c.brightness}%)`);
  if (c.contrast !== 100) parts.push(`contrast(${c.contrast}%)`);
  if (c.saturation !== 100) parts.push(`saturate(${c.saturation}%)`);
  if (c.hue !== 0) parts.push(`hue-rotate(${c.hue}deg)`);
  if (c.sepia !== 0) parts.push(`sepia(${c.sepia}%)`);
  if (c.grayscale !== 0) parts.push(`grayscale(${c.grayscale}%)`);
  if (c.blur !== 0) parts.push(`blur(${c.blur}px)`);
  return parts.length > 0 ? parts.join(" ") : "none";
}

function clampDim(val: number): number {
  if (!Number.isFinite(val)) return 16;
  return Math.max(16, Math.min(4096, Math.round(val)));
}

function renderToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  opts: {
    width: number;
    height: number;
    rotation: number;
    flipH: boolean;
    flipV: boolean;
    fitMode: FitMode;
    colors: ColorAdjustments;
    format: OutputFormat;
    showOriginal?: boolean;
  },
) {
  const outW = clampDim(opts.width);
  const outH = clampDim(opts.height);
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, outW, outH);

  // JPEG does not support alpha transparency; fill with white background
  if (opts.format === "image/jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (opts.showOriginal) {
    ctx.filter = "none";
    const scale = Math.min(outW / img.naturalWidth, outH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    ctx.drawImage(img, (outW - drawW) / 2, (outH - drawH) / 2, drawW, drawH);
    return;
  }

  ctx.save();
  ctx.filter = buildFilterString(opts.colors);

  // Move origin to center of output canvas
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((opts.rotation * Math.PI) / 180);
  ctx.scale(opts.flipH ? -1 : 1, opts.flipV ? -1 : 1);

  const isQuarterTurn = Math.abs(opts.rotation) % 180 === 90;
  // Target box in the rotated coordinate space
  const targetW = isQuarterTurn ? outH : outW;
  const targetH = isQuarterTurn ? outW : outH;

  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;

  let drawW = targetW;
  let drawH = targetH;

  if (opts.fitMode === "cover") {
    const scale = Math.max(targetW / srcW, targetH / srcH);
    drawW = srcW * scale;
    drawH = srcH * scale;
  } else if (opts.fitMode === "contain") {
    const scale = Math.min(targetW / srcW, targetH / srcH);
    drawW = srcW * scale;
    drawH = srcH * scale;
  }

  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

export const ImageEditorModal: React.FC<ImageEditorModalProps> = ({
  isOpen,
  imageUrl,
  title,
  fileName = "edited-image",
  recommendedSize,
  onClose,
  onApply,
}) => {
  const { dir, tr } = useDash();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [loadingImage, setLoadingImage] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<EditorTab>("colors");
  const [showOriginal, setShowOriginal] = useState(false);

  // Natural dimensions
  const [naturalW, setNaturalW] = useState(0);
  const [naturalH, setNaturalH] = useState(0);

  // Editing controls
  const [width, setWidth] = useState(512);
  const [height, setHeight] = useState(512);
  const [lockAspect, setLockAspect] = useState(true);
  const [fitMode, setFitMode] = useState<FitMode>("cover");
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [colors, setColors] = useState<ColorAdjustments>({ ...DEFAULT_COLORS });
  const [format, setFormat] = useState<OutputFormat>("image/webp");
  const [quality, setQuality] = useState(88);

  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);

  const resetAll = useCallback((natW: number, natH: number) => {
    setWidth(clampDim(natW));
    setHeight(clampDim(natH));
    setLockAspect(true);
    setFitMode("cover");
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setColors({ ...DEFAULT_COLORS });
    setFormat("image/webp");
    setQuality(88);
    setShowOriginal(false);
    setApplyError(null);
  }, []);

  // Load image into an HTMLImageElement safely (CORS-friendly)
  useEffect(() => {
    if (!isOpen || !imageUrl) return;
    let cancelled = false;

    const cleanupObjectUrl = () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };

    const loadImage = async () => {
      setLoadingImage(true);
      setLoadError(null);
      setApplyError(null);
      loadedImageRef.current = null;
      cleanupObjectUrl();

      const loadFromSrc = (src: string, useCrossOrigin: boolean) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          if (useCrossOrigin) img.crossOrigin = "anonymous";
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error("Image load failed"));
          img.src = src;
        });

      try {
        let img: HTMLImageElement;
        if (imageUrl.startsWith("data:") || imageUrl.startsWith("blob:")) {
          img = await loadFromSrc(imageUrl, false);
        } else {
          // Fetch with CORS + no-store to avoid stale non-CORS cached <img> responses
          try {
            const cacheBust = imageUrl.includes("?") ? `${imageUrl}&_edit=1` : `${imageUrl}?_edit=1`;
            const res = await fetch(cacheBust, { mode: "cors", cache: "no-store" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            const objUrl = URL.createObjectURL(blob);
            objectUrlRef.current = objUrl;
            img = await loadFromSrc(objUrl, false);
          } catch {
            // Fallback to direct crossOrigin img load
            const cacheBust = imageUrl.includes("?") ? `${imageUrl}&_edit=2` : `${imageUrl}?_edit=2`;
            img = await loadFromSrc(cacheBust, true);
          }
        }

        if (cancelled) return;
        loadedImageRef.current = img;
        setNaturalW(img.naturalWidth);
        setNaturalH(img.naturalHeight);
        resetAll(img.naturalWidth, img.naturalHeight);
      } catch {
        if (cancelled) return;
        setLoadError(
          tr(
            "Unable to load this image for editing (it may be blocked by external CORS rules). Please re-upload the image first.",
            "تعذّر تحميل هذه الصورة للتعديل (قد تكون محمية بقيود CORS خارجية). يرجى إعادة رفع الصورة أولاً.",
          ),
        );
      } finally {
        if (!cancelled) setLoadingImage(false);
      }
    };

    void loadImage();

    return () => {
      cancelled = true;
      cleanupObjectUrl();
    };
  }, [isOpen, imageUrl, resetAll, tr]);

  // Escape to close
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !applying) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, applying, onClose]);

  // Redraw preview canvas whenever any parameter changes
  useEffect(() => {
    const img = loadedImageRef.current;
    const canvas = canvasRef.current;
    if (!isOpen || !img || !canvas || loadingImage) return;

    renderToCanvas(canvas, img, {
      width,
      height,
      rotation,
      flipH,
      flipV,
      fitMode,
      colors,
      format,
      showOriginal,
    });
  }, [isOpen, loadingImage, width, height, rotation, flipH, flipV, fitMode, colors, format, showOriginal]);

  // Debounced output file-size estimation
  useEffect(() => {
    const img = loadedImageRef.current;
    const canvas = canvasRef.current;
    if (!isOpen || !img || !canvas || loadingImage) {
      setEstimatedBytes(null);
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        canvas.toBlob(
          (blob) => {
            setEstimatedBytes(blob ? blob.size : null);
          },
          format,
          format === "image/png" ? undefined : quality / 100,
        );
      } catch {
        setEstimatedBytes(null);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [isOpen, loadingImage, width, height, rotation, flipH, flipV, fitMode, colors, format, quality]);

  const effectiveAspect = (() => {
    if (!naturalW || !naturalH) return 1;
    const isQuarter = Math.abs(rotation) % 180 === 90;
    return isQuarter ? naturalH / naturalW : naturalW / naturalH;
  })();

  const handleWidthChange = (nextRaw: number) => {
    const nextW = clampDim(nextRaw);
    setWidth(nextW);
    if (lockAspect && effectiveAspect > 0) {
      setHeight(clampDim(nextW / effectiveAspect));
    }
  };

  const handleHeightChange = (nextRaw: number) => {
    const nextH = clampDim(nextRaw);
    setHeight(nextH);
    if (lockAspect && effectiveAspect > 0) {
      setWidth(clampDim(nextH * effectiveAspect));
    }
  };

  const handleRotate = (delta: number) => {
    const nextRot = (rotation + delta + 360) % 360;
    setRotation(nextRot);
    // Swap output width & height on 90-degree turns so framing stays natural
    setWidth(height);
    setHeight(width);
  };

  const handleScalePercent = (pct: number) => {
    if (!naturalW || !naturalH) return;
    const isQuarter = Math.abs(rotation) % 180 === 90;
    const baseW = isQuarter ? naturalH : naturalW;
    const baseH = isQuarter ? naturalW : naturalH;
    setWidth(clampDim((baseW * pct) / 100));
    setHeight(clampDim((baseH * pct) / 100));
  };

  const handleRecommendedPreset = () => {
    if (!recommendedSize) return;
    setLockAspect(false);
    setFitMode("cover");
    setWidth(clampDim(recommendedSize.width));
    setHeight(clampDim(recommendedSize.height));
  };

  const exportBlob = async (): Promise<Blob> => {
    const img = loadedImageRef.current;
    if (!img) throw new Error("No image loaded");
    const exportCanvas = document.createElement("canvas");
    renderToCanvas(exportCanvas, img, {
      width,
      height,
      rotation,
      flipH,
      flipV,
      fitMode,
      colors,
      format,
      showOriginal: false,
    });
    const blob = await new Promise<Blob | null>((resolve) =>
      exportCanvas.toBlob(
        (b) => resolve(b),
        format,
        format === "image/png" ? undefined : quality / 100,
      ),
    );
    if (!blob) {
      throw new Error(tr("Failed to render edited image.", "تعذّر معالجة الصورة المعدّلة."));
    }
    return blob;
  };

  const handleDownloadCopy = async () => {
    try {
      const blob = await exportBlob();
      const ext = format === "image/png" ? "png" : format === "image/jpeg" ? "jpg" : "webp";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${fileName.replace(/\.[^.]+$/, "")}-edited.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setApplyError(
        err instanceof Error ? err.message : tr("Failed to export image.", "تعذّر تصدير الصورة."),
      );
    }
  };

  const handleApply = async () => {
    setApplying(true);
    setApplyError(null);
    try {
      const blob = await exportBlob();
      const ext = format === "image/png" ? "png" : format === "image/jpeg" ? "jpg" : "webp";
      const safeBase = fileName.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "image";
      const editedFile = new File([blob], `${safeBase}-${Date.now()}.${ext}`, {
        type: format,
      });
      await onApply(editedFile);
      onClose();
    } catch (err) {
      setApplyError(
        err instanceof Error
          ? err.message
          : tr("Failed to apply and upload edited image.", "تعذّر حفظ ورفع الصورة المعدّلة."),
      );
    } finally {
      setApplying(false);
    }
  };

  if (!isOpen) return null;

  const updateColor = (key: keyof ColorAdjustments, value: number) => {
    setColors((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div
      dir={dir}
      role="dialog"
      aria-modal="true"
      aria-label={title || tr("Edit Image", "تعديل الصورة")}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay-wash)] backdrop-blur-sm p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget && !applying) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-pop)] overflow-hidden">
        {/* Header */}
        <div className={`flex items-center justify-between gap-3 px-4 py-3 border-b ${divider}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)] text-[var(--color-primary-light)] flex items-center justify-center shrink-0">
              <i className="bi bi-sliders2 text-sm" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--color-text-primary)] truncate">
                {title || tr("Image Studio", "محرر الصور")}
              </h3>
              <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                {tr(
                  "Adjust dimensions, quality, format, colors, and orientation.",
                  "عدّل المقاس، الجودة، الصيغة، الألوان، والاتجاه قبل الحفظ.",
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={applying}
            onClick={onClose}
            aria-label={tr("Close", "إغلاق")}
            className={`w-8 h-8 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] flex items-center justify-center ${focusRing}`}
          >
            <i className="bi bi-x-lg text-xs" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* Preview Pane */}
          <div className="lg:col-span-7 flex flex-col bg-[color-mix(in_srgb,var(--color-surface-elevated)_60%,transparent)] border-b lg:border-b-0 lg:border-e border-[var(--color-border-subtle)] p-4 gap-3">
            {/* Preview Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--color-text-muted)]">
                <span className="px-2 py-0.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border-subtle)] text-[var(--color-text-primary)] font-semibold">
                  {width} × {height} px
                </span>
                {estimatedBytes !== null && (
                  <span className="px-2 py-0.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border-subtle)]">
                    ~{formatBytes(estimatedBytes)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={loadingImage || Boolean(loadError)}
                  onClick={() => setShowOriginal((v) => !v)}
                  className={`${btnGhost} ${
                    showOriginal
                      ? "!border-[var(--color-primary-light)] !text-[var(--color-primary-light)]"
                      : ""
                  }`}
                >
                  <i className="bi bi-eye" aria-hidden="true" />
                  <span>
                    {showOriginal
                      ? tr("Showing Original", "عرض الأصل")
                      : tr("Compare Original", "مقارنة بالأصل")}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={loadingImage || Boolean(loadError)}
                  onClick={() => {
                    if (naturalW && naturalH) resetAll(naturalW, naturalH);
                  }}
                  className={btnGhost}
                >
                  <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
                  <span>{tr("Reset", "إعادة ضبط")}</span>
                </button>
              </div>
            </div>

            {/* Canvas Stage */}
            <div
              className="flex-1 min-h-[240px] lg:min-h-[340px] rounded-xl border border-[var(--color-border-subtle)] flex items-center justify-center overflow-hidden p-3 relative"
              style={{
                backgroundImage:
                  "linear-gradient(45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.12) 75%)",
                backgroundSize: "16px 16px",
                backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
              }}
            >
              {loadingImage ? (
                <div className="flex flex-col items-center gap-2 text-xs text-[var(--color-text-muted)]">
                  <i className="bi bi-arrow-repeat animate-spin text-xl text-[var(--color-primary-light)]" />
                  <span>{tr("Loading image...", "جاري تحميل الصورة...")}</span>
                </div>
              ) : loadError ? (
                <div className="max-w-sm text-center space-y-2 p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-status-red-border)]">
                  <i className="bi bi-exclamation-triangle-fill text-lg text-[var(--color-status-red)]" />
                  <p className="text-xs text-[var(--color-status-red)]">{loadError}</p>
                </div>
              ) : (
                <canvas
                  ref={canvasRef}
                  className="max-w-full max-h-[340px] w-auto h-auto rounded-lg shadow-md object-contain"
                />
              )}
            </div>

            {naturalW > 0 && naturalH > 0 && (
              <p className="text-[11px] text-[var(--color-text-muted)] flex items-center justify-between">
                <span>
                  {tr("Original:", "الأصل:")} {naturalW} × {naturalH} px
                </span>
                <span>
                  {format === "image/webp"
                    ? "WebP"
                    : format === "image/jpeg"
                      ? "JPEG"
                      : "PNG"}{" "}
                  {format !== "image/png" ? `• ${quality}%` : `• ${tr("Lossless", "بدون فقدان")}`}
                </span>
              </p>
            )}
          </div>

          {/* Controls Pane */}
          <div className="lg:col-span-5 flex flex-col min-h-0">
            {/* Control Tabs */}
            <div className={`grid grid-cols-3 border-b ${divider} bg-[var(--color-surface)]`}>
              {(
                [
                  { id: "colors", icon: "bi-palette", en: "Colors", ar: "الألوان" },
                  { id: "size", icon: "bi-aspect-ratio", en: "Size", ar: "المقاس" },
                  { id: "quality", icon: "bi-stars", en: "Quality", ar: "الجودة" },
                ] as const
              ).map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold border-b-2 transition-colors ${
                      active
                        ? "border-[var(--color-primary-light)] text-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_5%,transparent)]"
                        : "border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    <i className={`bi ${t.icon}`} aria-hidden="true" />
                    <span>{tr(t.en, t.ar)}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Tab Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeTab === "colors" && (
                <>
                  {/* Quick Color Presets */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-[var(--color-text-primary)]">
                      {tr("Quick Presets", "فلاتر سريعة")}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setColors({ ...preset.values })}
                          className="px-2 py-1.5 rounded-lg text-[11px] font-semibold border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:border-[var(--color-primary-light)] transition-colors"
                        >
                          {tr(preset.en, preset.ar)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Color Sliders */}
                  <div className="space-y-3">
                    {(
                      [
                        { key: "brightness", en: "Brightness", ar: "السطوع", min: 20, max: 200, step: 1, unit: "%" },
                        { key: "contrast", en: "Contrast", ar: "التباين", min: 20, max: 200, step: 1, unit: "%" },
                        { key: "saturation", en: "Saturation", ar: "التشبع اللوني", min: 0, max: 200, step: 1, unit: "%" },
                        { key: "hue", en: "Hue Shift", ar: "تدرج الألوان", min: -180, max: 180, step: 1, unit: "°" },
                        { key: "sepia", en: "Warmth / Sepia", ar: "الدفء (سيبيا)", min: 0, max: 100, step: 1, unit: "%" },
                        { key: "grayscale", en: "Grayscale", ar: "تدرج رمادي", min: 0, max: 100, step: 1, unit: "%" },
                        { key: "blur", en: "Soften / Blur", ar: "تعتيم ناعم", min: 0, max: 10, step: 0.5, unit: "px" },
                      ] as const
                    ).map((slider) => (
                      <div key={slider.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[var(--color-text-primary)]">
                            {tr(slider.en, slider.ar)}
                          </span>
                          <span className="font-mono text-[var(--color-text-muted)]">
                            {colors[slider.key]}
                            {slider.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={slider.min}
                          max={slider.max}
                          step={slider.step}
                          value={colors[slider.key]}
                          onChange={(e) => updateColor(slider.key, Number(e.target.value))}
                          className="w-full accent-[var(--color-primary-light)] cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activeTab === "size" && (
                <>
                  {/* Dimensions */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[var(--color-text-primary)]">
                        {tr("Dimensions (px)", "الأبعاد (بكسل)")}
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lockAspect}
                          onChange={(e) => setLockAspect(e.target.checked)}
                          className="accent-[var(--color-primary-light)]"
                        />
                        <span>{tr("Lock aspect ratio", "الحفاظ على النسبة")}</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="block text-[10px] font-semibold text-[var(--color-text-muted)] mb-1">
                          {tr("Width", "العرض")}
                        </span>
                        <input
                          type="number"
                          dir="ltr"
                          min={16}
                          max={4096}
                          value={width}
                          onChange={(e) => handleWidthChange(Number(e.target.value))}
                          className={`${inputCls} font-mono text-start`}
                        />
                      </label>
                      <label className="block">
                        <span className="block text-[10px] font-semibold text-[var(--color-text-muted)] mb-1">
                          {tr("Height", "الارتفاع")}
                        </span>
                        <input
                          type="number"
                          dir="ltr"
                          min={16}
                          max={4096}
                          value={height}
                          onChange={(e) => handleHeightChange(Number(e.target.value))}
                          className={`${inputCls} font-mono text-start`}
                        />
                      </label>
                    </div>

                    {/* Quick Scale & Recommended */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {[100, 75, 50].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => handleScalePercent(pct)}
                          className={btnGhost}
                        >
                          {pct}%
                        </button>
                      ))}
                      {recommendedSize && (
                        <button
                          type="button"
                          onClick={handleRecommendedPreset}
                          className={`${btnGhost} !border-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] !text-[var(--color-primary-light)]`}
                        >
                          <i className="bi bi-magic" aria-hidden="true" />
                          <span>
                            {tr(
                              recommendedSize.label ||
                                `Recommended (${recommendedSize.width}×${recommendedSize.height})`,
                              recommendedSize.labelAr ||
                                `المقاس الموصى به (${recommendedSize.width}×${recommendedSize.height})`,
                            )}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Fit Mode */}
                  <div className={`pt-3 border-t ${divider} space-y-2`}>
                    <span className="block text-[11px] font-bold text-[var(--color-text-primary)]">
                      {tr("Resize Fit Mode", "طريقة ملاءمة الصورة")}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "cover", en: "Fill / Crop", ar: "ملء وقص" },
                          { id: "contain", en: "Fit Inside", ar: "احتواء كامل" },
                          { id: "stretch", en: "Stretch", ar: "تمديد" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setFitMode(m.id)}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                            fitMode === m.id
                              ? "border-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)] text-[var(--color-primary-light)]"
                              : "border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]"
                          }`}
                        >
                          {tr(m.en, m.ar)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Rotate & Flip */}
                  <div className={`pt-3 border-t ${divider} space-y-2`}>
                    <span className="block text-[11px] font-bold text-[var(--color-text-primary)]">
                      {tr("Orientation", "التدوير والانعكاس")}
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => handleRotate(-90)} className={btnGhost}>
                        <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
                        <span>{tr("Rotate -90°", "تدوير يسار")}</span>
                      </button>
                      <button type="button" onClick={() => handleRotate(90)} className={btnGhost}>
                        <i className="bi bi-arrow-clockwise" aria-hidden="true" />
                        <span>{tr("Rotate +90°", "تدوير يمين")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlipH((v) => !v)}
                        className={`${btnGhost} ${
                          flipH ? "!border-[var(--color-primary-light)] !text-[var(--color-primary-light)]" : ""
                        }`}
                      >
                        <i className="bi bi-symmetry-vertical" aria-hidden="true" />
                        <span>{tr("Flip Horizontal", "قلب أفقي")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlipV((v) => !v)}
                        className={`${btnGhost} ${
                          flipV ? "!border-[var(--color-primary-light)] !text-[var(--color-primary-light)]" : ""
                        }`}
                      >
                        <i className="bi bi-symmetry-horizontal" aria-hidden="true" />
                        <span>{tr("Flip Vertical", "قلب رأسي")}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {activeTab === "quality" && (
                <>
                  {/* Output Format */}
                  <div className="space-y-2">
                    <span className="block text-[11px] font-bold text-[var(--color-text-primary)]">
                      {tr("Output Format", "صيغة الملف")}
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: "image/webp", label: "WebP", noteEn: "Smallest", noteAr: "أصغر حجم" },
                          { id: "image/jpeg", label: "JPEG", noteEn: "Photos", noteAr: "للصور" },
                          { id: "image/png", label: "PNG", noteEn: "Lossless", noteAr: "شفاف/نقي" },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFormat(f.id)}
                          className={`p-2.5 rounded-xl border text-center transition-colors ${
                            format === f.id
                              ? "border-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)] text-[var(--color-primary-light)]"
                              : "border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]"
                          }`}
                        >
                          <div className="text-xs font-bold">{f.label}</div>
                          <div className="text-[10px] opacity-75">{tr(f.noteEn, f.noteAr)}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quality Slider */}
                  <div className={`pt-3 border-t ${divider} space-y-2`}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[var(--color-text-primary)]">
                        {tr("Compression Quality", "جودة الضغط")}
                      </span>
                      <span className="font-mono text-[var(--color-text-muted)]">
                        {format === "image/png" ? tr("Lossless", "بدون فقدان") : `${quality}%`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={1}
                      disabled={format === "image/png"}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      className="w-full accent-[var(--color-primary-light)] cursor-pointer disabled:opacity-40"
                    />
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {format === "image/png"
                        ? tr(
                            "PNG is lossless and preserves transparency. Switch to WebP or JPEG to reduce file size.",
                            "صيغة PNG تحافظ على الجودة والشفافية بالكامل. اختر WebP أو JPEG لتقليل الحجم.",
                          )
                        : tr(
                            "Recommended: 80%–90% for crisp storefront visuals with fast loading.",
                            "الموصى به: 80%–90% للحصول على جودة عالية وسرعة تحميل ممتازة.",
                          )}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t ${divider} bg-[var(--color-surface)]`}
        >
          <div className="min-w-0 flex-1">
            {applyError ? (
              <p className="text-xs font-semibold text-[var(--color-status-red)] truncate">
                <i className="bi bi-exclamation-triangle-fill me-1.5" aria-hidden="true" />
                {applyError}
              </p>
            ) : (
              <button
                type="button"
                disabled={loadingImage || Boolean(loadError) || applying}
                onClick={() => void handleDownloadCopy()}
                className={btnGhost}
              >
                <i className="bi bi-download" aria-hidden="true" />
                <span>{tr("Download Copy", "تنزيل نسخة")}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button type="button" disabled={applying} onClick={onClose} className={btnGhost}>
              {tr("Cancel", "إلغاء")}
            </button>
            <button
              type="button"
              disabled={loadingImage || Boolean(loadError) || applying}
              onClick={() => void handleApply()}
              className={btnPrimary}
            >
              <i
                className={`bi ${applying ? "bi-arrow-repeat animate-spin" : "bi-check2-circle"}`}
                aria-hidden="true"
              />
              <span>
                {applying
                  ? tr("Uploading...", "جاري الرفع...")
                  : tr("Apply & Upload", "تطبيق ورفع الصورة")}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
