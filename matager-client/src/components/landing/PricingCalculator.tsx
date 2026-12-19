"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/i18n";
import { apiClient } from "@/lib/api-client";
import { ArrowRight, Minus, Plus, RotateCcw } from "lucide-react";

export interface InitialPlanOptions {
  planId?: string;
  posCount?: number;
  billing?: "monthly" | "yearly";
  mode?: "catalog" | "pos_only";
  expectedVolume?: string;
  tierPrice?: number;
}

interface Props {
  onOpenAuth: (
    mode?: "signin" | "signup",
    role?: "owner" | "employee",
    options?: InitialPlanOptions,
  ) => void;
  onOpenEnterpriseContact?: () => void;
}

interface Plan {
  code: string;
  name: string;
  productRange: string;
  monthlyBasePrice: number;
  freePosCount: number;
}

interface Quote {
  planBaseMonthly: number;
  billablePosCount: number;
  posMonthlyTotal: number;
  grossMonthlyTotal: number;
  monthlyDiscount: number;
  netMonthlyTotal: number;
  yearlyGrossTotal: number;
  yearlySavings: number;
  yearlyNetTotal: number;
}

export const PricingCalculator: React.FC<Props> = ({
  onOpenAuth,
  onOpenEnterpriseContact,
}) => {
  const { locale, dir } = useLanguage();
  const isAr = locale === "ar";
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planIndex, setPlanIndex] = useState(0);
  const [posCount, setPosCount] = useState(0);
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [mode, setMode] = useState<"catalog" | "pos_only">("catalog");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [error, setError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const retryLoad = useCallback(() => {
    setError(false);
    setLoadingPlans(true);
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get<Plan[]>("/subscriptions/plans", {
        skipAuth: true,
        signal: controller.signal,
      })
      .then((result) => {
        const valid = Array.isArray(result)
          ? result.filter((p) => p?.code && p?.name)
          : [];
        setPlans(valid);
        setError(valid.length === 0);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingPlans(false);
      });
    return () => controller.abort();
  }, [reloadNonce]);

  const plan = plans[planIndex];

  useEffect(() => {
    if (loadingPlans || (mode === "catalog" && !plan)) return;
    const controller = new AbortController();
    setLoadingQuote(true);
    setError(false);
    apiClient
      .post<Quote>(
        "/subscriptions/calculate",
        {
          planId: mode === "pos_only" ? "pos_only" : plan.code,
          mode,
          billing,
          posCount,
        },
        { skipAuth: true, signal: controller.signal },
      )
      .then(setQuote)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingQuote(false);
      });
    return () => controller.abort();
  }, [loadingPlans, plan?.code, mode, billing, posCount]);

  const amount =
    billing === "yearly" ? quote?.yearlyNetTotal : quote?.netMonthlyTotal;
  const formattedAmount = useMemo(
    () =>
      amount == null
        ? "—"
        : new Intl.NumberFormat(isAr ? "ar-EG" : "en-EG", {
            maximumFractionDigits: 0,
          }).format(amount),
    [amount, isAr],
  );

  const choosePlan = () => {
    if (!quote || !plan) return;
    onOpenAuth("signup", "owner", {
      mode,
      planId: mode === "pos_only" ? "pos_only" : plan.code,
      posCount: mode === "pos_only" ? Math.max(1, posCount) : posCount,
      billing,
      expectedVolume:
        mode === "pos_only"
          ? `${Math.max(1, posCount)} POS stations`
          : plan.productRange,
      tierPrice: quote.netMonthlyTotal,
    });
  };

  const minPos = mode === "pos_only" ? 1 : 0;
  const maxPos = mode === "pos_only" ? 50 : 20;
  const effectivePosCount =
    mode === "pos_only" ? Math.max(1, posCount) : posCount;

  return (
    <section
      id="pricing"
      dir={dir}
      className="relative overflow-hidden px-4 text-[var(--color-text-primary)] sm:px-6 py-12 sm:py-16 max-w-[1320px] mx-auto" //  relative overflow-hidden px-4 py-20 text-[var(--color-text-primary)] sm:px-6 sm:py-28
    >
      <div className="">
        <div className="grid gap-6 border-b border-[var(--color-border)] pb-8 md:grid-cols-[1fr_0.82fr] md:items-end">
          <div>
            <p className="eyebrow mb-3 !text-[var(--color-primary-light)]">
              {isAr ? "الخطط والأسعار" : "Plans & pricing"}
            </p>
            <h2 className="max-w-[16ch] font-heading text-3xl font-bold leading-[1.1] tracking-[-0.03em] sm:text-5xl">
              {isAr
                ? "سعر واضح، محسوب حسب احتياجك."
                : "A clear price, calculated for your setup."}
            </h2>
          </div>
          <p className="max-w-[46ch] text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {isAr
              ? "الأسعار والإجماليات تُحمّل وتُحسب من إعدادات الاشتراك الحالية على الخادم."
              : "Plan options and totals come directly from the live subscription configuration on the server."}
          </p>
        </div>

        {/* Segmented Control Strip */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-1"
            role="group"
            aria-label={isAr ? "نوع الاشتراك" : "Subscription type"}
          >
            {(
              [
                ["catalog", isAr ? "المتجر والكتالوج" : "Store & catalog"],
                ["pos_only", isAr ? "نقاط البيع فقط" : "POS only"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                aria-pressed={mode === value}
                className={`rounded-[var(--radius-sm)] px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  mode === value
                    ? "bg-[var(--color-btn-primary-bg)] text-[var(--color-btn-primary-text)] shadow-[var(--shadow-xs)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className="inline-flex rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-1"
            role="group"
            aria-label={isAr ? "دورة الفوترة" : "Billing cycle"}
          >
            {(
              [
                ["monthly", isAr ? "شهري" : "Monthly"],
                ["yearly", isAr ? "سنوي" : "Yearly"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setBilling(value)}
                aria-pressed={billing === value}
                className={`rounded-[var(--radius-sm)] px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  billing === value
                    ? "bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)] shadow-[var(--shadow-xs)]"
                    : "border border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Plan Tier Selector Matrix */}
        {mode === "catalog" && (
          <div
            className="mt-6"
            aria-label={isAr ? "اختر الخطة" : "Choose a plan"}
          >
            {loadingPlans ? (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="skeleton h-[68px] rounded-[var(--radius-md)]"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-px overflow-hidden rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-border)]">
                {plans.map((item, index) => {
                  const selected = planIndex === index;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setPlanIndex(index)}
                      aria-pressed={selected}
                      className={`px-4 py-3.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary-light)] ${
                        selected
                          ? "bg-[var(--color-surface-elevated)] shadow-[inset_0_2px_0_var(--color-primary-light)]"
                          : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)]"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                          {item.name}
                        </span>
                        {selected && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary-light)] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span className="mt-1 block font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                        {item.productRange} {isAr ? "منتج" : "SKUs"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Ledger Quote Box */}
        <div className="mt-6 grid overflow-hidden rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] md:grid-cols-[1.2fr_0.8fr]">
          <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <p className="eyebrow">
                {loadingPlans
                  ? isAr
                    ? "جارٍ تحميل الخطط"
                    : "Loading plans"
                  : mode === "pos_only"
                    ? isAr
                      ? "نقاط البيع المستقلة"
                      : "Standalone POS"
                    : (plan?.name ??
                      (isAr ? "الخطة المختارة" : "Selected plan"))}
              </p>
              <h3 className="mt-2 font-heading text-2xl font-semibold sm:text-3xl text-[var(--color-text-primary)]">
                {mode === "pos_only"
                  ? isAr
                    ? "اختر عدد نقاط البيع"
                    : "Configure POS stations"
                  : plan
                    ? `${plan.productRange} ${isAr ? "منتج" : "products"}`
                    : "—"}
              </h3>
              {plan && mode === "catalog" && (
                <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
                  {isAr
                    ? `يتضمن ${plan.freePosCount} نقطة بيع مجاناً ضمن الباقة`
                    : `Includes ${plan.freePosCount} complimentary POS ${plan.freePosCount === 1 ? "station" : "stations"}`}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[var(--color-border-subtle)]">
              <div className="inline-flex items-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
                <button
                  type="button"
                  onClick={() => setPosCount((n) => Math.max(minPos, n - 1))}
                  disabled={effectivePosCount <= minPos}
                  aria-label={isAr ? "تقليل العدد" : "Decrease quantity"}
                  className="grid h-9 w-9 place-items-center text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-35 transition-colors"
                >
                  <Minus size={14} />
                </button>
                <span className="min-w-10 px-2 text-center font-mono text-sm font-semibold tabular-nums text-[var(--color-text-primary)] border-x border-[var(--color-border-subtle)]">
                  {effectivePosCount}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPosCount((n) => Math.min(maxPos, effectivePosCount + 1))
                  }
                  disabled={effectivePosCount >= maxPos}
                  aria-label={isAr ? "زيادة العدد" : "Increase quantity"}
                  className="grid h-9 w-9 place-items-center text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-35 transition-colors"
                >
                  <Plus size={14} />
                </button>
              </div>
              <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                {isAr
                  ? mode === "pos_only"
                    ? "نقطة بيع"
                    : "نقطة بيع إضافية"
                  : mode === "pos_only"
                    ? "POS stations"
                    : "additional POS stations"}
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 sm:p-8 md:border-t-0 md:border-s">
            <div>
              <p className="eyebrow">
                {billing === "yearly"
                  ? isAr
                    ? "الإجمالي السنوي · جنيه مصري"
                    : "Annual total · EGP"
                  : isAr
                    ? "الإجمالي الشهري · جنيه مصري"
                    : "Monthly total · EGP"}
              </p>
              <p
                aria-live="polite"
                className="mt-2.5 numeric text-4xl font-semibold text-[var(--color-text-primary)]"
              >
                {loadingQuote ? "…" : formattedAmount}
              </p>
              <p className="mt-2 min-h-5 text-xs text-[var(--color-text-muted)]">
                {error ? (
                  <span className="text-[var(--color-status-red)]">
                    {isAr
                      ? "تعذر تحميل السعر الحالي. أعد المحاولة."
                      : "Current pricing could not be loaded."}
                  </span>
                ) : quote && billing === "yearly" ? (
                  <span className="text-[var(--color-status-green)] font-medium">
                    {isAr ? "التوفير السنوي" : "Annual savings"}:{" "}
                    {new Intl.NumberFormat(isAr ? "ar-EG" : "en-EG", {
                      maximumFractionDigits: 0,
                    }).format(quote.yearlySavings)}{" "}
                    EGP
                  </span>
                ) : (
                  <span>
                    {isAr
                      ? "شامل المزامنة الفورية والتحديثات"
                      : "Includes real-time sync & updates"}
                  </span>
                )}
              </p>
            </div>

            {error ? (
              <button
                type="button"
                onClick={retryLoad}
                className="btn-outline-action mt-5 w-full py-2.5 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isAr ? "إعادة تحميل الخطط" : "Retry loading plans"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!quote || loadingQuote || error}
                onClick={choosePlan}
                className="btn-primary-pill mt-5 w-full py-2.5 text-[13.5px]"
              >
                <span>{isAr ? "المتابعة بالخطة" : "Continue with plan"}</span>
                <ArrowRight
                  size={15}
                  className="rtl:rotate-180"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        </div>

        {mode === "catalog" && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary)]">
              {isAr
                ? "تحتاج إلى نطاق منتجات أكبر أو عرض مؤسسي مخصص؟"
                : "Need a larger SKU catalog range or a tailored enterprise agreement?"}
            </p>
            <button
              type="button"
              onClick={onOpenEnterpriseContact}
              className="text-xs sm:text-sm font-semibold text-[var(--color-primary-light)] underline underline-offset-4 hover:opacity-80 transition-opacity"
            >
              {isAr ? "تواصل مع الفريق" : "Contact the team"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
