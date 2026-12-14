"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { barcodeApi, type BarcodeFormat } from "../../lib/barcode-api";
import {
  renderBarcodeToSvgString,
  renderQrToDataUrl,
  triggerBlobDownload,
} from "../../lib/barcode-client-utils";

export interface BarcodeQrPreviewProps {
  code: string;
  format: BarcodeFormat;
  storeId?: string | null;
  height?: number;
  qrSize?: number;
  showDownload?: boolean;
  className?: string;
}

export function BarcodeQrPreview({
  code,
  format,
  storeId,
  height = 46,
  qrSize = 140,
  showDownload = false,
  className = "",
}: BarcodeQrPreviewProps) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const barcodeSvg = useMemo(() => {
    if (!code || format === "QR") return "";
    return renderBarcodeToSvgString(code, format, { height, displayValue: true });
  }, [code, format, height]);

  useEffect(() => {
    let active = true;
    if (format === "QR" && code) {
      renderQrToDataUrl(code, { width: qrSize, margin: 1 })
        .then((url) => {
          if (active) setQrUrl(url);
        })
        .catch(() => {
          if (active) setQrUrl(null);
        });
    } else {
      setQrUrl(null);
    }
    return () => {
      active = false;
    };
  }, [code, format, qrSize]);

  const handleDownload = async (output: "png" | "svg") => {
    if (!code) return;
    setDownloading(true);
    try {
      if (storeId) {
        const blob = await barcodeApi.downloadRenderedCode(storeId, { code, format, output });
        triggerBlobDownload(blob, `${format.toLowerCase()}-${code.slice(0, 24).replace(/[^a-zA-Z0-9-_]/g, "_")}.${output}`);
      } else if (format === "QR" && qrUrl && output === "png") {
        const res = await fetch(qrUrl);
        triggerBlobDownload(await res.blob(), `qr-${Date.now()}.png`);
      } else if (barcodeSvg && output === "svg") {
        triggerBlobDownload(new Blob([barcodeSvg], { type: "image/svg+xml" }), `barcode-${code}.svg`);
      }
    } finally {
      setDownloading(false);
    }
  };

  if (!code) return null;

  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <div className="rounded-lg bg-white p-2 border border-[var(--color-border)] inline-flex items-center justify-center">
        {format === "QR" ? (
          qrUrl ? (
            <img src={qrUrl} alt="QR Code" style={{ width: qrSize, height: qrSize }} />
          ) : (
            <div style={{ width: qrSize, height: qrSize }} className="bg-[var(--color-surface-hover)] animate-pulse rounded" />
          )
        ) : (
          <div
            className="[&_svg]:max-w-full [&_svg]:h-auto"
            dangerouslySetInnerHTML={{ __html: barcodeSvg }}
          />
        )}
      </div>

      {showDownload && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload("png")}
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-[var(--color-text-dim)] hover:bg-white/10 disabled:opacity-40 transition"
          >
            <Download className="h-3 w-3" />
            PNG
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload("svg")}
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-[var(--color-text-dim)] hover:bg-white/10 disabled:opacity-40 transition"
          >
            <Download className="h-3 w-3" />
            SVG
          </button>
        </div>
      )}
    </div>
  );
}
