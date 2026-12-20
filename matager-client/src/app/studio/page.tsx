import React, { Suspense } from "react";
import type { Metadata } from "next";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

export const metadata: Metadata = {
  title: "Matager Studio — UI Builder, POS Designer, Data Schemas & Workflows",
  description:
    "Standalone visual storefront builder, POS operations studio, custom data schema manager, and automation workflow engine for Matager store owners.",
};

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-accent)] border-t-transparent" />
        </div>
      }
    >
      <StudioWorkspace />
    </Suspense>
  );
}
