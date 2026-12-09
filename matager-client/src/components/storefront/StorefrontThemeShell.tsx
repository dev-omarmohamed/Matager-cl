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

  const accent = store.storefrontConfig?.brandColor || "#0083FE";

  return (
    <div
      style={{ backgroundColor: accent }}
      className="text-white text-[11px] sm:text-xs font-bold py-2 px-4 text-center"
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

export function StorefrontFooter({ store, storeSlug, isDark, isAr }: StorefrontFooterProps) {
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
    <footer
      className={`mt-16 border-t transition-colors ${
        isDark
          ? "bg-[#06080d] border-white/[0.08] text-white"
          : "bg-white border-slate-200 text-slate-900"
      }`}
    >
      {/* Newsletter Strip */}
      <div className={`border-b ${isDark ? "border-white/[0.08]" : "border-slate-200"}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-black">{dict.sections.newsletterTitle}</h2>
            <p className={`text-xs mt-1 ${isDark ? "text-white/55" : "text-slate-500"}`}>
              {dict.sections.newsletterSubtitle}
            </p>
          </div>
          {subscribed ? (
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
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
                className={`flex-1 md:w-64 h-10 px-3.5 rounded-xl text-xs border focus:outline-none focus:border-[#0083FE] ${
                  isDark
                    ? "bg-white/[0.04] border-white/[0.1] text-white placeholder:text-white/35"
                    : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
                }`}
              />
              <button
                type="submit"
                disabled={submitting}
                className="h-10 px-5 rounded-xl bg-[#0083FE] hover:brightness-110 text-white text-xs font-bold shrink-0 disabled:opacity-50"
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
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0052FF] to-[#0083FE] text-white flex items-center justify-center overflow-hidden shrink-0">
              {store.logoUrl ? (
                <img src={store.logoUrl} alt={store.name} className="w-full h-full object-cover" />
              ) : (
                <Store className="w-4 h-4" />
              )}
            </div>
            <div>
              <p className="font-black text-sm">{store.name}</p>
              {store.category && (
                <p className={`text-[11px] ${isDark ? "text-white/50" : "text-slate-500"}`}>
                  {store.category}
                </p>
              )}
            </div>
          </div>
          {(store.taglineAr || store.tagline) && (
            <p className={`leading-relaxed ${isDark ? "text-white/60" : "text-slate-600"}`}>
              {isAr ? store.taglineAr || store.tagline : store.tagline}
            </p>
          )}
        </div>

        {/* Customer Service Links */}
        <div className="space-y-2.5">
          <h3 className="font-bold text-xs uppercase tracking-wider opacity-70">
            {dict.footer.customerService}
          </h3>
          <ul className="space-y-2">
            <li>
              <Link href={`${baseStorePath}/track`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                {dict.header.orders}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/account`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                {dict.account.title}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/about`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                {dict.footer.about}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/contact`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                {dict.footer.contact}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/faq`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                {dict.footer.faq}
              </Link>
            </li>
            {store.branches && store.branches.length > 0 && (
              <li>
                <Link href={`${baseStorePath}/pages/locations`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                  {dict.footer.storeLocations}
                </Link>
              </li>
            )}
          </ul>
        </div>

        {/* Policies Links */}
        <div className="space-y-2.5">
          <h3 className="font-bold text-xs uppercase tracking-wider opacity-70">
            {dict.footer.policies}
          </h3>
          <ul className="space-y-2">
            <li>
              <Link href={`${baseStorePath}/pages/shipping`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                {dict.footer.shippingPolicy}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/returns`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                {dict.footer.returnPolicy}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/privacy`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                {dict.footer.privacyPolicy}
              </Link>
            </li>
            <li>
              <Link href={`${baseStorePath}/pages/terms`} className="opacity-75 hover:opacity-100 hover:text-[#0083FE]">
                {dict.footer.terms}
              </Link>
            </li>
          </ul>
        </div>

        {/* Real Merchant Contact Details */}
        <div className="space-y-2.5">
          <h3 className="font-bold text-xs uppercase tracking-wider opacity-70">
            {dict.footer.contact}
          </h3>
          <ul className="space-y-2 opacity-80">
            {store.phone && (
              <li className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#0083FE] shrink-0" />
                <a href={`tel:${store.phone}`} dir="ltr" className="hover:text-[#0083FE]">
                  {store.phone}
                </a>
              </li>
            )}
            {store.email && (
              <li className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#0083FE] shrink-0" />
                <a href={`mailto:${store.email}`} className="hover:text-[#0083FE] truncate">
                  {store.email}
                </a>
              </li>
            )}
            {(store.address || store.city) && (
              <li className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#0083FE] shrink-0 mt-0.5" />
                <span>{[store.address, store.city].filter(Boolean).join(", ")}</span>
              </li>
            )}
            {(store.storefrontConfig?.workingHours || store.storefrontConfig?.workingHoursAr) && (
              <li className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[#0083FE] shrink-0" />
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366]/15 border border-[#25D366]/35 text-[#25D366] font-bold hover:bg-[#25D366]/25"
                >
                  <span>WhatsApp</span>
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* Bottom Copyright */}
      <div className={`border-t ${isDark ? "border-white/[0.06]" : "border-slate-200"}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] opacity-60">
          <p>
            © {new Date().getFullYear()} {store.name}
          </p>
          <Link href="/" className="hover:text-[#0083FE] font-semibold">
            {dict.footer.poweredBy}
          </Link>
        </div>
      </div>
    </footer>
  );
}
