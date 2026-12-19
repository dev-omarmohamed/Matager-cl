"use client";

import React from "react";
import { useLanguage } from "@/i18n";
import { Mail, ArrowRight } from "lucide-react";

interface WholesalerCTABannerProps {
  onOpenContact: () => void;
}

export const WholesalerCTABanner: React.FC<WholesalerCTABannerProps> = ({ onOpenContact }) => {
  const { locale, dir } = useLanguage();
  const isAr = locale === "ar";

  return (
    <section className="relative px-4 sm:px-6 py-12 sm:py-16 max-w-[1320px] mx-auto" dir={dir}>
      <div className="relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 sm:p-12 transition-colors duration-200 hover:border-[var(--color-border-hover)]">
        {/* Hairline grid texture — clipped to the panel, fading from the ae corner */}
        <div
          className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)] opacity-60"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-5 max-w-2xl text-center lg:text-start">
            <div className="flex items-center justify-center lg:justify-start gap-2.5">
              <span className="h-px w-7 bg-[var(--color-primary-light)]" aria-hidden="true" />
              <span className="eyebrow !text-[var(--color-primary-light)]">
                {isAr ? "قناة التوريد" : "Supply Channel"}
              </span>
            </div>

            <h2 className="font-heading text-2xl sm:text-3xl lg:text-[38px] font-bold leading-[1.08] tracking-[-0.03em] text-[var(--color-text-primary)]">
              {isAr ? "هل أنت تاجر جملة أو مصنّع؟" : "Are You a Wholesaler or Manufacturer?"}
            </h2>

            <p className="text-sm sm:text-base font-subtitle text-[var(--color-text-secondary)] leading-relaxed">
              {isAr
                ? "زوّد آلاف متاجر التجزئة المعتمدة على متاجر مباشرة بشرائح أسعار مرنة وطلبات تجارية موثقة."
                : "Supply thousands of verified Matager retail stores directly with tiered pricing and direct trade inquiries."}
            </p>

            <ul className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2.5 pt-1 text-xs text-[var(--color-text-secondary)]">
              {[
                isAr ? "وصول حصري لتجار التجزئة المعتمدين" : "Category-gated buyer exposure",
                isAr ? "شرائح أسعار متدرجة حسب كميات التوريد" : "Tiered volume pricing ladders",
                isAr ? "طلبات تجارية واستفسارات موثقة" : "Direct verified inquiries",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <i className="bi bi-check2 text-[13px] leading-none text-[var(--color-primary-light)]" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Single Contact Us Button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenContact}
              className="btn-primary-pill text-[13px] sm:text-[14px] font-ui py-2 sm:py-2.5 px-4 sm:px-5"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              <span>{isAr ? "تواصل معنا" : "Contact us"}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

