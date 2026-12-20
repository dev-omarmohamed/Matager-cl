"use client";

import React, { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { resolveDefaultWorkspaceUrl, resolveSafeNextUrl } from "@/config/routes";

interface AuthRouteGateProps {
  mode: "signin" | "signup";
}

function AuthRouteGateInner({ mode }: AuthRouteGateProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading, user, activeStoreId, wholesalerId } = useAuth();
  const { locale, dir } = useLanguage();
  const isAr = locale === "ar";

  useEffect(() => {
    if (isLoading) return;

    const safeNext = resolveSafeNextUrl(searchParams.get("next"));

    if (isAuthenticated && user) {
      const workspaceUrl = resolveDefaultWorkspaceUrl(user, {
        activeStoreId,
        wholesalerId,
      });
      router.replace(safeNext || workspaceUrl);
      return;
    }

    const params = new URLSearchParams();
    params.set("auth", mode);
    const role = searchParams.get("role");
    if (role === "owner" || role === "employee" || role === "wholesaler") {
      params.set("role", role);
    }
    if (safeNext) {
      params.set("next", safeNext);
    }
    router.replace(`/?${params.toString()}`);
  }, [activeStoreId, isAuthenticated, isLoading, mode, router, searchParams, user, wholesalerId]);

  return (
    <div
      dir={dir}
      className="min-h-screen w-full bg-[var(--color-canvas)] text-[var(--color-text-primary)] flex items-center justify-center p-6"
    >
      <div className="w-full max-w-xs surface-card p-6 flex flex-col items-center text-center gap-4">
        <MatagerLogo size="md" showWordmark={true} animated={false} />
        <div className="w-full h-1 rounded-full bg-[var(--color-surface-elevated)] overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-[var(--color-primary-light)] animate-pulse" />
        </div>
        <p className="text-xs text-[var(--color-text-secondary)]">
          {isAuthenticated
            ? isAr
              ? "أنت مسجل الدخول بالفعل — جاري تحويلك إلى مساحة عملك..."
              : "You are already signed in — redirecting to your workspace..."
            : isAr
              ? "جاري التحقق من الجلسة..."
              : "Checking your session..."}
        </p>
      </div>
    </div>
  );
}

export function AuthRouteGate({ mode }: AuthRouteGateProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[var(--color-canvas)] flex items-center justify-center p-6">
          <div className="w-40 h-1 rounded-full bg-[var(--color-surface-elevated)] overflow-hidden">
            <div className="h-full w-1/2 rounded-full bg-[var(--color-primary-light)] animate-pulse" />
          </div>
        </div>
      }
    >
      <AuthRouteGateInner mode={mode} />
    </Suspense>
  );
}
