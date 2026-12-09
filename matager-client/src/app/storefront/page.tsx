"use client";

import React, { Suspense } from "react";
import { StorefrontWorkspace } from "@/components/storefront/StorefrontWorkspace";

export default function StorefrontPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#040507] text-white flex items-center justify-center text-xs">
          Loading Matager Storefront...
        </div>
      }
    >
      <StorefrontWorkspace />
    </Suspense>
  );
}
