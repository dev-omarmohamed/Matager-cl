"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { ReportStudio, type ReportStudioPreset } from "@/components/reports/ReportStudio";

interface ReportCenterContextValue {
  openReportCenter: (preset?: ReportStudioPreset) => void;
  closeReportCenter: () => void;
  isOpen: boolean;
}

const ReportCenterContext = createContext<ReportCenterContextValue>({
  openReportCenter: () => {},
  closeReportCenter: () => {},
  isOpen: false,
});

export function ReportCenterProvider({
  storeId,
  children,
}: {
  storeId: string;
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [preset, setPreset] = useState<ReportStudioPreset | undefined>(undefined);

  const openReportCenter = useCallback((nextPreset?: ReportStudioPreset) => {
    setPreset(nextPreset);
    setIsOpen(true);
  }, []);

  const closeReportCenter = useCallback(() => {
    setIsOpen(false);
  }, []);

  const value = useMemo(
    () => ({ openReportCenter, closeReportCenter, isOpen }),
    [openReportCenter, closeReportCenter, isOpen],
  );

  return (
    <ReportCenterContext.Provider value={value}>
      {children}
      {isOpen && storeId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeReportCenter();
          }}
        >
          <div className="w-full max-w-[1220px] max-h-[94vh] overflow-y-auto rounded-2xl bg-[var(--color-canvas)] border border-[var(--color-border)] shadow-[var(--shadow-pop)] p-3 sm:p-5">
            <ReportStudio
              storeId={storeId}
              preset={preset}
              compactModal
              onClose={closeReportCenter}
            />
          </div>
        </div>
      )}
    </ReportCenterContext.Provider>
  );
}

export function useReportCenter() {
  return useContext(ReportCenterContext);
}
