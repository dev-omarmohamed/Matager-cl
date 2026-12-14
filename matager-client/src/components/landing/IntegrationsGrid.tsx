"use client";

import React from "react";
import { useLanguage } from "@/i18n";
import { Marquee } from "@/components/ui/Marquee";

export const IntegrationsGrid: React.FC = () => {
  const { t, dir, locale } = useLanguage();
  const isAr = locale === "ar";

  const row1Brands = [
    { name: "Kashier", tone: "text-[var(--color-primary-light)] bg-[var(--color-badge-bg)] border-[var(--color-badge-border)]", category: "Egypt Rail", tag: "KASH" },
    { name: "Visa", tone: "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)] border-[var(--color-status-blue-border)]", category: "Cards", tag: "VISA" },
    { name: "Mastercard", tone: "text-[var(--color-status-orange)] bg-[var(--color-status-orange-bg)] border-[var(--color-status-orange-border)]", category: "Cards", tag: "MC" },
    { name: "Apple Pay", tone: "text-[var(--color-text-primary)] bg-[var(--color-surface-elevated)] border-[var(--color-border)]", category: "Mobile Pay", tag: "APAY" },
    { name: "InstaPay", tone: "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)] border-[var(--color-status-purple-border)]", category: "Instant Bank", tag: "INSTA" },
    { name: "Mada", tone: "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]", category: "GCC Rail", tag: "MADA" },
    { name: "Tabby", tone: "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]", category: "BNPL", tag: "TABBY" },
    { name: "Tamara", tone: "text-[var(--color-accent-brass)] bg-[var(--color-accent-brass-bg)] border-[var(--color-accent-brass-border)]", category: "BNPL", tag: "TAMARA" },
  ];

  const row2Brands = [
    { name: "DHL Express", tone: "text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)] border-[var(--color-status-amber-border)]", category: "Global Freight", tag: "DHL" },
    { name: "FedEx", tone: "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)] border-[var(--color-status-purple-border)]", category: "Express Logistics", tag: "FEDEX" },
    { name: "Aramex", tone: "text-[var(--color-status-red)] bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)]", category: "Regional Courier", tag: "ARAMEX" },
    { name: "Bosta", tone: "text-[var(--color-status-red)] bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)]", category: "Last-Mile Delivery", tag: "BOSTA" },
    { name: "Shopify Sync", tone: "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]", category: "E-Commerce", tag: "SHOP" },
    { name: "SAP ERP", tone: "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)] border-[var(--color-status-blue-border)]", category: "Enterprise ERP", tag: "SAP" },
    { name: "QuickBooks", tone: "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]", category: "Accounting", tag: "QB" },
    { name: "Odoo ERP", tone: "text-[var(--color-accent-brass)] bg-[var(--color-accent-brass-bg)] border-[var(--color-accent-brass-border)]", category: "Operations", tag: "ODOO" },
  ];

  return (
    <section id="integrations" dir={dir} className="w-full py-16 sm:py-24 relative border-t border-[var(--color-border-subtle)] overflow-hidden">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 mb-10 sm:mb-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--color-border)] pb-6">
          <div className="max-w-xl">
            <p className="eyebrow !text-[var(--color-primary-light)] mb-2.5">
              {isAr ? "التكاملات والشركاء" : "Connected Infrastructure"}
            </p>
            <h2 className="font-heading text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--color-text-primary)] leading-[1.14]">
              {t.integrations.heading}
            </h2>
          </div>
          <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed max-w-[46ch]">
            {t.integrations.subhead}
          </p>
        </div>
      </div>

      <div className="space-y-3.5">
        <Marquee
          speed={26}
          direction="left"
          gap={12}
          pauseOnHover={true}
          ariaLabel="Financial and payment rail integrations"
        >
          {row1Brands.map((b, idx) => (
            <div
              key={idx}
              dir={dir}
              className="w-[172px] sm:w-[190px] shrink-0 rounded-[var(--radius-cards)] bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-border-hover)] px-3.5 py-3 flex items-center gap-3 transition-colors duration-150"
            >
              <div
                className={`w-9 h-9 shrink-0 rounded-md border flex items-center justify-center font-mono text-[9.5px] font-semibold tracking-[0.04em] ${b.tone}`}
              >
                {b.tag}
              </div>
              <div className="min-w-0 text-start">
                <div className="text-[12.5px] font-semibold text-[var(--color-text-primary)] truncate">
                  {b.name}
                </div>
                <div className="text-[10.5px] text-[var(--color-text-muted)] truncate">
                  {b.category}
                </div>
              </div>
            </div>
          ))}
        </Marquee>

        <Marquee
          speed={26}
          direction="right"
          gap={12}
          pauseOnHover={true}
          ariaLabel="Logistics and enterprise ERP connectors"
        >
          {row2Brands.map((b, idx) => (
            <div
              key={idx}
              dir={dir}
              className="w-[172px] sm:w-[190px] shrink-0 rounded-[var(--radius-cards)] bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-border-hover)] px-3.5 py-3 flex items-center gap-3 transition-colors duration-150"
            >
              <div
                className={`w-9 h-9 shrink-0 rounded-md border flex items-center justify-center font-mono text-[9.5px] font-semibold tracking-[0.04em] ${b.tone}`}
              >
                {b.tag}
              </div>
              <div className="min-w-0 text-start">
                <div className="text-[12.5px] font-semibold text-[var(--color-text-primary)] truncate">
                  {b.name}
                </div>
                <div className="text-[10.5px] text-[var(--color-text-muted)] truncate">
                  {b.category}
                </div>
              </div>
            </div>
          ))}
        </Marquee>
      </div>
    </section>
  );
};
