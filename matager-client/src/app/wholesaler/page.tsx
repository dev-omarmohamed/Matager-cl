"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { DashboardLanguageProvider } from "@/lib/i18n";
import { WholesalerTopNav } from "@/components/wholesaler/WholesalerTopNav";
import { EmailVerificationBanner } from "@/components/auth/EmailVerificationBanner";
import { WholesalerKpiStrip } from "@/components/wholesaler/WholesalerKpiStrip";
import { CatalogManager } from "@/components/wholesaler/CatalogManager";
import { AddProductDrawer } from "@/components/wholesaler/AddProductDrawer";
import { InquiryInbox } from "@/components/wholesaler/InquiryInbox";
import { Wholesaler, getWholesalerById, getWholesalerInquiries } from "@/lib/wholesalers";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/api-client";

function WholesalerConsoleContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, wholesalerId: authWholesalerId, isLoading: authLoading } = useAuth();

  const wholesalerIdParam =
    searchParams.get("wholesalerId") || authWholesalerId || "";
  const [wholesaler, setWholesaler] = useState<Wholesaler | null>(null);
  const [inquiriesCount, setInquiriesCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  // Server-backed Role Guard Check
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/landing");
      return;
    }
    if (user.role === "STORE_OWNER" || user.role === "MANAGER") {
      router.push("/dashboard");
      return;
    }
    if (user.role !== "WHOLESALER" && user.role !== "SUPER_ADMIN") {
      router.push("/landing");
    }
  }, [user, authLoading, router]);

  const loadWholesaler = async () => {
    if (!wholesalerIdParam) {
      setLoading(false);
      return;
    }
    try {
      const apiProfile = await apiClient
        .get<any>(`/wholesalers/${encodeURIComponent(wholesalerIdParam)}`)
        .catch(() => null);
      if (apiProfile) {
        const productsMap: Record<string, any> = {};
        for (const p of apiProfile.products || []) {
          productsMap[p.id || p.sku] = p;
        }
        setWholesaler({
          id: apiProfile.id,
          profile: {
            name: apiProfile.name,
            nameAr: apiProfile.nameAr || apiProfile.name,
            description: apiProfile.description || "",
            descriptionAr: apiProfile.descriptionAr || "",
            categories: apiProfile.categories || [],
            country: apiProfile.country || "Egypt",
            city: apiProfile.city || "Cairo",
            contact: {
              email: apiProfile.email || "",
              phone: apiProfile.phone || "",
              whatsapp: apiProfile.whatsapp || apiProfile.phone || "",
            },
            minOrderValue: Number(apiProfile.minOrderValue || 0),
            currency: apiProfile.currency || "EGP",
            status: apiProfile.status || "active",
            createdAt: apiProfile.createdAt || new Date().toISOString(),
          },
          products: productsMap,
        });
        const inqs = await apiClient
          .get<any[]>(`/wholesalers/${encodeURIComponent(wholesalerIdParam)}/inquiries`)
          .catch(() => []);
        setInquiriesCount(Array.isArray(inqs) ? inqs.length : 0);
      } else {
        const data = await getWholesalerById(wholesalerIdParam);
        setWholesaler(data);
        const inqs = await getWholesalerInquiries(wholesalerIdParam);
        setInquiriesCount(inqs.length);
      }
    } catch (err) {
      console.warn("Failed to load wholesaler:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && user) {
      void loadWholesaler();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wholesalerIdParam, authLoading, user]);

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)] font-ui pb-16 transition-colors duration-200">
      {/* Top Navbar */}
      <WholesalerTopNav wholesaler={wholesaler} />

      {/* Email Verification Banner */}
      <EmailVerificationBanner />

      {/* Main Console Canvas */}
      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* 1. KPI Metric Strip */}
        <WholesalerKpiStrip
          wholesaler={wholesaler}
          inquiriesCount={inquiriesCount}
        />

        {/* 2. Add Product Drawer */}
        <AddProductDrawer
          wholesalerId={wholesalerIdParam}
          onProductAdded={loadWholesaler}
        />

        {/* 3. Catalog Manager */}
        <CatalogManager
          wholesaler={wholesaler}
          onRefresh={loadWholesaler}
        />

        {/* 4. Inquiry Inbox */}
        <InquiryInbox
          wholesalerId={wholesalerIdParam}
          onInquiryUpdated={loadWholesaler}
        />
      </main>
    </div>
  );
}

export default function WholesalerConsolePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)] flex items-center justify-center text-xs">
          Loading Matager Wholesaler Console...
        </div>
      }
    >
      <DashboardLanguageProvider>
        <WholesalerConsoleContent />
      </DashboardLanguageProvider>
    </Suspense>
  );
}

