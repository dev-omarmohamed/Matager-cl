"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { MobilePhoneScannerApp } from "../../../components/barcode/MobilePhoneScannerApp";

function ScannerPairInner() {
  const params = useSearchParams();
  const sid = params.get("sid");
  const tok = params.get("tok");
  return <MobilePhoneScannerApp initialSessionId={sid} initialPairingToken={tok} />;
}

export default function ScannerPairPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--color-surface-elevated)]" />}>
      <ScannerPairInner />
    </Suspense>
  );
}
