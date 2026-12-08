"use client";

import React, { useState, useMemo, memo } from "react";
import { useLanguage } from "@/i18n";
import { TESTIMONIALS, TestimonialItem } from "@/data/testimonials.data";

type RoleFilter = "all" | "store_owner" | "wholesaler" | "customer";

export const TestimonialsSection: React.FC = memo(() => {
  const { locale, dir } = useLanguage();
  const isAr = locale === "ar";
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");

  const filtered = useMemo(() => {
    if (roleFilter === "all") return TESTIMONIALS.slice(0, 6);
    return TESTIMONIALS.filter((item) => item.role === roleFilter).slice(0, 6);
  }, [roleFilter]);

  const filters: { id: RoleFilter; label: string }[] = [
    { id: "all", label: isAr ? "الكل" : "All Stories" },
    { id: "store_owner", label: isAr ? "أصحاب المتاجر" : "Merchants" },
    { id: "wholesaler", label: isAr ? "تجار الجملة" : "Wholesalers" },
    { id: "customer", label: isAr ? "المتسوقون" : "Customers" },
  ];

  return (
    <section
      id="testimonials"
      dir={dir}
      aria-label={isAr ? "آراء وتقييمات العملاء" : "Customer Testimonials"}
      className="w-full py-20 sm:py-24 relative text-[var(--color-text-primary)]"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div data-reveal className="text-center max-w-[680px] mx-auto mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary-light)] mb-3">
            {isAr ? "قصص نجاح شركائنا" : "Customer Outcomes"}
          </p>
          <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] mb-4 leading-[1.18]">
            {isAr ? "ماذا يقول عملاؤنا عنا" : "Trusted by growing commerce teams"}
          </h2>
          <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed">
            {isAr
              ? "تجار التجزئة، العملاء، وموردو الجملة يشاركون تجاربهم مع منظومة متاجر المتكاملة."
              : "Retailers, multi-branch operators, and B2B wholesalers running daily operations on Matager."}
          </p>

          {/* Filter Pills */}
          <div className="mt-6 inline-flex flex-wrap items-center justify-center gap-1.5 p-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]">
            {filters.map((f) => {
              const active = roleFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRoleFilter(f.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[var(--color-primary-light)] text-white shadow-sm"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Structured 3-Column Business Testimonial Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item: TestimonialItem) => (
            <div
              key={item.id}
              dir={dir}
              className="carbon-card p-6 flex flex-col justify-between text-start"
            >
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                &ldquo;{isAr ? item.quoteAr : item.quoteEn}&rdquo;
              </p>

              <div className="flex items-center gap-3 pt-5 mt-5 border-t border-[var(--color-border-subtle)]">
                <div className="w-9 h-9 rounded-full bg-[var(--color-status-blue-bg)] border border-[var(--color-status-blue-border)] flex items-center justify-center font-bold text-xs text-[var(--color-primary-light)] shrink-0">
                  {item.initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-sm text-[var(--color-text-primary)] truncate">
                    {isAr ? item.nameAr : item.nameEn}
                  </div>
                  <div className="text-xs text-[var(--color-text-muted)] truncate">
                    <span>{isAr ? item.roleLabelAr : item.roleLabelEn}</span>
                    <span className="mx-1.5 opacity-50">·</span>
                    <span>{isAr ? item.companyCityAr : item.companyCityEn}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
});

TestimonialsSection.displayName = "TestimonialsSection";
