"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail, Phone, MapPin, Clock, CheckCircle2, ArrowRight, Store } from "lucide-react";
import { getStorefrontDict } from "@/lib/storefront-i18n";
import { subscribeNewsletter } from "./storefront-service";
import type { StorefrontStore } from "./types";

interface StorefrontFooterProps {
  store: StorefrontStore;
  storeSlug: string;
  isDark: boolean;
  isAr: boolean;
}

export function StorefrontAnnouncementBar({
  store,
  isAr,
}: {
  store: StorefrontStore;
  isAr: boolean;
}) {
  const bar = store.storefrontConfig?.announcementBar;
  if (!bar?.enabled) return null;
  const text = isAr ? bar.textAr || bar.textEn : bar.textEn || bar.textAr;
  if (!text) return null;

  const accent = store.storefrontConfig?.brandColor || "var(--color-primary)";

  return (
    <div
      style={{ backgroundColor: accent }}
      className="text-white text-[11px] sm:text-xs font-semibold py-2 px-4 text-center"
    >
      {bar.linkUrl ? (
        <Link href={bar.linkUrl} className="hover:underline inline-flex items-center gap-1.5">
          <span>{text}</span>
          <ArrowRight className={`w-3.5 h-3.5 ${isAr ? "rotate-180" : ""}`} />
        </Link>
      ) : (
        <span>{text}</span>
      )}
    </div>
  );
}

export function StorefrontFooter({ store, storeSlug, isAr }: StorefrontFooterProps) {
  const dict = getStorefrontDict(isAr ? "ar" : "en");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || submitting) return;
    setSubmitting(true);
    try {
      await subscribeNewsletter(store.id, email.trim(), isAr ? "ar" : "en");
      setSubscribed(true);
      setEmail("");
    } catch {
      // Keep input editable on error
    } finally {
      setSubmitting(false);
    }
  };

  const baseStorePath = `/store/${encodeURIComponent(storeSlug)}`;
  const whatsappRaw = store.storefrontConfig?.whatsappNumber || store.phone || "";
  const whatsappDigits = whatsappRaw.replace(/\D+/g, "");

  return (
    <footer className="mt-16 border-t border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] transition-colors">
      {/* Newsletter Strip */}
      <div className="border-b border-[var(--color-border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-base font-semibold text-[var(--color-text-primary)]">
              {dict.sections.newsletterTitle}
            </h2>
            <p className="text-xs mt-1 text-[var(--color-text-muted)]">
              {dict.sections.newsletterSubtitle}
            </p>
          </div>
          {subscribed ? (
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-md)] bg-[var(--color-status-green-bg)] border border-[var(--color-status-green-border)] text-[var(--color-status-green)] text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>{dict.sections.newsletterSuccess}</span>
            </div>
          ) : (
            <form onSubmit={handleSubscribe} className="flex w-full md:w-auto gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={dict.sections.newsletterPlaceholder}
                aria-label={dict.sections.newsletterPlaceholder}
                className="flex-1 md:w-64 h-10 px-3.5 rounded-[var(--radius-inputs)] text-xs bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--store-accent,var(--color-primary-light))]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="h-10 px-5 rounded-[var(--radius-buttons)] bg-[var(--store-accent,var(--color-primary))] hover:brightness-110 text-white text-xs font-semibold shrink-0 disabled:opacity-50 transition-[filter]"
              >
                {dict.sections.newsletterCta}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Main Footer Columns */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
        {/* Brand Column */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--color-primary)] text-white flex items-center justify-center overflow-hidden shrink-0">
              {store.logoUrl ? (
                <img src={store.logoUrl} alt={store.name} className="w-full h-full object-cover" />
              ) : (
                <Store className="w-4 h-4" />
              )}
            </div>
            <div>
              <p className="font-heading font-semibold text-sm text-[var(--color-text-primary)]">{store.name}</p>
              {store.category && (
                <p className="text-[11px] text-[var(--color-text-muted)]">{store.category}</p>
              )}
            </div>
          </div>
          {(store.taglineAr || store.tagline) && (
            <p className="leading-relaxed text-[var(--color-text-secondary)]">
              {isAr ? store.taglineAr || store.tagline : store.tagline}
            </p>
          )}
        </div>

        {/* Customer Service Links */}
        <div className="space-y-2.5">
          <h3 className="font-semibold text-[11px] ltr:uppercase ltr:tracking-[0.08em] text-[var(--color-text-muted)]">
            {dict.footer.customerService}
          </h3>
          <ul className="space-y-2 text-[var(--color-text-secondary)]">
            <li>
              <Link href={`${baseStorePath}/track`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                {dict.header.orders}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/account`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                {dict.account.title}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/about`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                {dict.footer.about}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/contact`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                {dict.footer.contact}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/faq`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                {dict.footer.faq}
              </Link>
            </li>
            {store.branches && store.branches.length > 0 && (
              <li>
                <Link href={`${baseStorePath}/pages/locations`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                  {dict.footer.storeLocations}
                </Link>
              </li>
            )}
          </ul>
        </div>

        {/* Policies Links */}
        <div className="space-y-2.5">
          <h3 className="font-semibold text-[11px] ltr:uppercase ltr:tracking-[0.08em] text-[var(--color-text-muted)]">
            {dict.footer.policies}
          </h3>
          <ul className="space-y-2 text-[var(--color-text-secondary)]">
            <li>
              <Link href={`${baseStorePath}/pages/shipping`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                {dict.footer.shippingPolicy}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/returns`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                {dict.footer.returnPolicy}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/privacy`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                {dict.footer.privacyPolicy}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/terms`} className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                {dict.footer.terms}
              </Link>
            </li>
          </ul>
        </div>

        {/* Real Merchant Contact Details */}
        <div className="space-y-2.5">
          <h3 className="font-semibold text-[11px] ltr:uppercase ltr:tracking-[0.08em] text-[var(--color-text-muted)]">
            {dict.footer.contact}
          </h3>
          <ul className="space-y-2 text-[var(--color-text-secondary)]">
            {store.phone && (
              <li className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[var(--store-accent,var(--color-primary-light))] shrink-0" />
                <a href={`tel:${store.phone}`} dir="ltr" className="hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors">
                  {store.phone}
                </a>
              </li>
            )}
            {store.email && (
              <li className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[var(--store-accent,var(--color-primary-light))] shrink-0" />
                <a href={`mailto:${store.email}`} className="hover:text-[var(--store-accent,var(--color-primary-light))] truncate transition-colors">
                  {store.email}
                </a>
              </li>
            )}
            {(store.address || store.city) && (
              <li className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[var(--store-accent,var(--color-primary-light))] shrink-0 mt-0.5" />
                <span>{[store.address, store.city].filter(Boolean).join(", ")}</span>
              </li>
            )}
            {(store.storefrontConfig?.workingHours || store.storefrontConfig?.workingHoursAr) && (
              <li className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[var(--store-accent,var(--color-primary-light))] shrink-0" />
                <span>
                  {isAr
                    ? store.storefrontConfig.workingHoursAr || store.storefrontConfig.workingHours
                    : store.storefrontConfig.workingHours}
                </span>
              </li>
            )}
            {whatsappDigits.length >= 9 && (
              <li className="pt-1">
                <a
                  href={`https://wa.me/${whatsappDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-md)] bg-[var(--color-status-green-bg)] border border-[var(--color-status-green-border)] text-[var(--color-status-green)] font-semibold hover:brightness-110 transition-[filter]"
                >
                  <span>WhatsApp</span>
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* Bottom Copyright */}
      <div className="border-t border-[var(--color-border-subtle)] bg-[var(--color-canvas)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
          <p className="font-mono">
            © {new Date().getFullYear()} {store.name}
          </p>
          <Link href="/" className="hover:text-[var(--store-accent,var(--color-primary-light))] font-semibold transition-colors">
            {dict.footer.poweredBy}
          </Link>
        </div>
      </div>
    </footer>
  );
}
