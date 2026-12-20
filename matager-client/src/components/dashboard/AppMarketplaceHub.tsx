"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  CheckCircle2,
  Download,
  ExternalLink,
  Layers,
  Palette,
  Plug,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { useDash } from "@/lib/useDash";
import { ecosystemApi, type EcosystemApp } from "@/lib/ecosystem-api";
import { buildStudioUrl } from "@/config/routes";

type HubTab = "discover" | "installed" | "themes_ui" | "integrations" | "services";

export function AppMarketplaceHub({ storeId }: { storeId: string }) {
  const { tr, locale } = useDash();
  const isAr = locale === "ar";

  const [tab, setTab] = useState<HubTab>("discover");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [pricing, setPricing] = useState<"all" | "free" | "paid">("all");

  const [apps, setApps] = useState<EcosystemApp[]>([]);
  const [installed, setInstalled] = useState<any[]>([]);
  const [integrationCatalog, setIntegrationCatalog] = useState<any[]>([]);
  const [storeIntegrations, setStoreIntegrations] = useState<any[]>([]);
  const [integrationLogs, setIntegrationLogs] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [serviceOrders, setServiceOrders] = useState<any[]>([]);

  // Authorization & Install Modal
  const [authorizingApp, setAuthorizingApp] = useState<EcosystemApp | null>(null);

  // Integration Connect Modal
  const [connectingProvider, setConnectingProvider] = useState<any | null>(null);
  const [providerPublicVals, setProviderPublicVals] = useState<Record<string, string>>({});
  const [providerSecretVals, setProviderSecretVals] = useState<Record<string, string>>({});

  // Service Order Modal
  const [orderingService, setOrderingService] = useState<any | null>(null);
  const [serviceBrief, setServiceBrief] = useState("");

  const loadAll = useCallback(async () => {
    if (!storeId) return;
    setLoading(true);
    setError(null);
    try {
      const [appList, instList, catalog, connected, logs, svcList, svcOrders] = await Promise.all([
        ecosystemApi.discoverApps({
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(category !== "all" ? { category } : {}),
          ...(pricing !== "all" ? { pricing } : {}),
        }),
        ecosystemApi.listStoreApps(storeId),
        ecosystemApi.getIntegrationCatalog(),
        ecosystemApi.listStoreIntegrations(storeId),
        ecosystemApi.listIntegrationLogs(storeId),
        ecosystemApi.listServices(),
        ecosystemApi.listServiceOrders(storeId),
      ]);
      setApps(appList);
      setInstalled(instList);
      setIntegrationCatalog(catalog);
      setStoreIntegrations(connected);
      setIntegrationLogs(logs);
      setServices(svcList);
      setServiceOrders(svcOrders);
    } catch (err: any) {
      setError(err?.message || tr("Failed to load App Marketplace", "تعذر تحميل متجر التطبيقات"));
    } finally {
      setLoading(false);
    }
  }, [storeId, search, category, pricing, tr]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const installedAppIds = new Set(installed.map((i) => i.appId));

  const handleConfirmInstall = async () => {
    if (!authorizingApp) return;
    setError(null);
    try {
      const scopes =
        authorizingApp.approvedScopes?.length > 0
          ? authorizingApp.approvedScopes
          : authorizingApp.requestedScopes;
      await ecosystemApi.installApp(storeId, authorizingApp.id, {
        grantedScopes: scopes,
      });
      setNotice(
        tr(
          `Installed "${authorizingApp.nameEn}" successfully.`,
          `تم تثبيت "${authorizingApp.nameAr}" بنجاح.`,
        ),
      );
      setAuthorizingApp(null);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Install failed");
    }
  };

  const handleConnectIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectingProvider) return;
    setError(null);
    try {
      await ecosystemApi.connectIntegration(storeId, {
        providerKey: connectingProvider.providerKey,
        configPublic: providerPublicVals,
        credentials: providerSecretVals,
        syncEnabled: true,
      });
      setNotice(
        tr(
          `Connected ${connectingProvider.nameEn} with encrypted credentials.`,
          `تم ربط ${connectingProvider.nameAr} وتشفير بيانات الاعتماد.`,
        ),
      );
      setConnectingProvider(null);
      setProviderPublicVals({});
      setProviderSecretVals({});
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Connection failed");
    }
  };

  const handleOrderService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderingService || serviceBrief.trim().length < 10) return;
    setError(null);
    try {
      await ecosystemApi.createServiceOrder(storeId, {
        serviceId: orderingService.id,
        brief: serviceBrief.trim(),
      });
      setNotice(tr("Service inquiry submitted to agency.", "تم إرسال طلب الخدمة إلى الوكالة."));
      setOrderingService(null);
      setServiceBrief("");
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to submit order");
    }
  };

  const themesAndUiApps = apps.filter(
    (a) => a.appType === "THEME_PACKAGE" || a.appType === "STOREFRONT_UI_EXTENSION",
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink-primary">
            {tr("App Marketplace & Integration Hub", "متجر التطبيقات ومركز التكاملات")}
          </h2>
          <p className="text-xs text-ink-secondary">
            {tr(
              "Discover verified apps, Studio themes & UI components, third-party ERP/marketing connectors, and agency design services.",
              "اكتشف التطبيقات المعتمدة وثيمات ومكونات Studio والتكاملات الخارجية وخدمات الوكالات.",
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/developer"
            className="px-3 py-1.5 rounded-lg border border-line bg-surface text-xs font-semibold flex items-center gap-1.5 hover:border-brand-blue"
          >
            <ExternalLink className="w-3.5 h-3.5 text-brand-blue" />
            {tr("Developer Portal", "بوابة المطورين")}
          </Link>
          <Link
            href={buildStudioUrl(storeId, "ui")}
            className="px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Palette className="w-3.5 h-3.5" />
            {tr("Open Studio Builder", "فتح منشئ المتجر Studio")}
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: "discover", label: tr("App Marketplace", "متجر التطبيقات"), icon: Sparkles },
          { id: "installed", label: `${tr("Installed", "المثبتة")} (${installed.length})`, icon: Download },
          { id: "themes_ui", label: tr("Themes & UI Components", "الثيمات ومكونات الواجهة"), icon: Layers },
          { id: "integrations", label: tr("Integration Hub", "مركز التكاملات"), icon: Plug },
          { id: "services", label: tr("Design Services", "خدمات التصميم"), icon: Briefcase },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as HubTab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border ${
                active
                  ? "bg-brand-blue text-white border-brand-blue"
                  : "bg-surface text-ink-secondary border-line hover:text-ink-primary"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 text-xs">{error}</div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs">{notice}</div>
      )}

      {/* TAB: DISCOVER & THEMES/UI */}
      {(tab === "discover" || tab === "themes_ui") && (
        <div className="space-y-4">
          {tab === "discover" && (
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-ink-secondary absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr("Search apps, themes, ERP, marketing...", "ابحث عن تطبيقات أو ثيمات أو تكاملات...")}
                  className="w-full ps-9 pe-3 py-2 rounded-lg bg-surface border border-line text-xs"
                />
              </div>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-lg bg-surface border border-line text-xs">
                <option value="all">{tr("All Categories", "كل التصنيفات")}</option>
                <option value="marketing">{tr("Marketing", "التسويق")}</option>
                <option value="themes">{tr("Themes", "الثيمات")}</option>
                <option value="ui_components">{tr("UI Components", "مكونات الواجهة")}</option>
                <option value="erp_crm">{tr("ERP & CRM", "ERP و CRM")}</option>
                <option value="shipping">{tr("Shipping", "الشحن")}</option>
                <option value="payments">{tr("Payments", "المدفوعات")}</option>
                <option value="analytics">{tr("Analytics", "التحليلات")}</option>
                <option value="automation">{tr("Automation", "الأتمتة")}</option>
              </select>
              <select value={pricing} onChange={(e) => setPricing(e.target.value as any)} className="px-3 py-2 rounded-lg bg-surface border border-line text-xs">
                <option value="all">{tr("All Pricing", "كل الأسعار")}</option>
                <option value="free">{tr("Free", "مجاني")}</option>
                <option value="paid">{tr("Paid", "مدفوع")}</option>
              </select>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
              {[1, 2, 3].map((i) => <div key={i} className="h-44 rounded-xl bg-surface border border-line" />)}
            </div>
          ) : (tab === "themes_ui" ? themesAndUiApps : apps).length === 0 ? (
            <div className="rounded-xl bg-surface border border-line p-8 text-center space-y-2">
              <Sparkles className="w-8 h-8 text-ink-secondary mx-auto" />
              <h3 className="text-sm font-bold">{tr("No published applications found yet", "لا توجد تطبيقات منشورة مطابقة حالياً")}</h3>
              <p className="text-xs text-ink-secondary">
                {tr(
                  "Developers can publish apps, themes, and Studio UI components from the Developer Portal.",
                  "يمكن للمطورين نشر التطبيقات والثيمات ومكونات Studio من بوابة المطورين.",
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(tab === "themes_ui" ? themesAndUiApps : apps).map((app) => {
                const isInstalled = installedAppIds.has(app.id);
                return (
                  <div key={app.id} className="rounded-xl bg-surface border border-line p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold">{isAr ? app.nameAr : app.nameEn}</h3>
                          <div className="text-[11px] text-ink-secondary">{app.developerName} • v{app.currentVersion}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-canvas border border-line text-[11px] font-semibold">
                          {app.priceEgp > 0 ? `${app.priceEgp} EGP` : tr("Free", "مجاني")}
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary line-clamp-2">{isAr ? app.taglineAr : app.taglineEn}</p>
                      <div className="flex items-center gap-3 text-[11px] text-ink-secondary">
                        <span className="flex items-center gap-1"><Star className="w-3 h-3 text-amber-400" /> {app.ratingAvg || 0} ({app.reviewCount})</span>
                        <span>{app.activeInstallCount} {tr("installs", "تثبيت")}</span>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-line flex items-center justify-between">
                      <span className="text-[10px] font-mono text-ink-secondary">{app.appType}</span>
                      {isInstalled ? (
                        <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {tr("Installed", "مثبت")}
                        </span>
                      ) : (
                        <button
                          onClick={() => setAuthorizingApp(app)}
                          className="px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold"
                        >
                          {tr("Install", "تثبيت")}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: INSTALLED APPS */}
      {tab === "installed" && (
        <div className="space-y-3">
          {installed.length === 0 ? (
            <div className="rounded-xl bg-surface border border-line p-8 text-center text-xs text-ink-secondary">
              {tr("No applications installed on this store yet.", "لم يتم تثبيت أي تطبيقات على هذا المتجر بعد.")}
            </div>
          ) : (
            installed.map((inst) => (
              <div key={inst.id} className="rounded-xl bg-surface border border-line p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold">{isAr ? inst.appNameAr : inst.appNameEn}</h3>
                    <span className="px-2 py-0.5 rounded text-[10px] bg-canvas border border-line">{inst.status}</span>
                    <span className="text-[11px] font-mono text-ink-secondary">v{inst.installedVersion}</span>
                  </div>
                  <div className="text-[11px] text-ink-secondary mt-1">
                    {tr("Granted scopes", "الصلاحيات الممنوحة")}: {(inst.grantedScopes || []).join(", ")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {inst.appType === "THEME_PACKAGE" && (
                    <button
                      onClick={async () => {
                        await ecosystemApi.applyThemeToStudio(storeId, inst.appId);
                        setNotice(tr("Theme applied to Studio draft (backup revision saved).", "تم تطبيق الثيم على مسودة Studio مع حفظ نسخة احتياطية."));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold"
                    >
                      {tr("Apply Theme to Studio", "تطبيق الثيم في Studio")}
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await ecosystemApi.updateInstallation(storeId, inst.id, {
                        status: inst.status === "ACTIVE" ? "DISABLED" : "ACTIVE",
                      });
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-line bg-canvas text-xs"
                  >
                    {inst.status === "ACTIVE" ? tr("Disable", "تعطيل") : tr("Enable", "تفعيل")}
                  </button>
                  <button
                    onClick={async () => {
                      await ecosystemApi.uninstallApp(storeId, inst.id);
                      setNotice(tr("App uninstalled and all OAuth tokens/webhooks revoked.", "تم إلغاء التثبيت وسحب جميع رموز الوصول."));
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-red-500/30 text-red-400 text-xs flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> {tr("Uninstall", "إزالة")}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: THIRD-PARTY INTEGRATION HUB */}
      {tab === "integrations" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {integrationCatalog.map((provider) => {
              const existing = storeIntegrations.find((i) => i.providerKey === provider.providerKey);
              const connected = existing && existing.status === "CONNECTED";
              return (
                <div key={provider.providerKey} className="rounded-xl bg-surface border border-line p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold">{isAr ? provider.nameAr : provider.nameEn}</h3>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${connected ? "bg-emerald-500/15 text-emerald-400" : "bg-canvas border border-line text-ink-secondary"}`}>
                        {connected ? tr("Connected", "متصل") : tr("Available", "متاح")}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary">{isAr ? provider.descriptionAr : provider.descriptionEn}</p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-line">
                    <button
                      onClick={() => {
                        setConnectingProvider(provider);
                        setProviderPublicVals(existing?.configPublic || {});
                        setProviderSecretVals({});
                      }}
                      className="flex-1 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold"
                    >
                      {connected ? tr("Configure", "إعدادات") : tr("Connect", "ربط")}
                    </button>
                    {connected && (
                      <>
                        <button
                          onClick={async () => {
                            const res = await ecosystemApi.testIntegration(storeId, existing.id);
                            setNotice(res.message);
                            await loadAll();
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-line bg-canvas text-xs"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={async () => {
                            await ecosystemApi.disconnectIntegration(storeId, existing.id);
                            await loadAll();
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-red-500/30 text-red-400 text-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {integrationLogs.length > 0 && (
            <div className="rounded-xl bg-surface border border-line p-4 space-y-2">
              <h3 className="text-xs font-bold">{tr("Integration Sync & Connection Logs", "سجل نشاط ومزامنة التكاملات")}</h3>
              {integrationLogs.slice(0, 10).map((log) => (
                <div key={log.id} className="text-xs p-2 rounded bg-canvas border border-line flex items-center justify-between">
                  <span><strong>{log.providerKey}</strong> • {log.action} — {log.message}</span>
                  <span className={log.success ? "text-emerald-400" : "text-red-400"}>{log.success ? "OK" : "ERR"}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: DESIGN SERVICES MARKETPLACE */}
      {tab === "services" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {services.length === 0 ? (
              <div className="col-span-full rounded-xl bg-surface border border-line p-8 text-center text-xs text-ink-secondary">
                {tr("No agency service listings published yet.", "لا توجد خدمات وكالات منشورة حالياً.")}
              </div>
            ) : (
              services.map((svc) => (
                <div key={svc.id} className="rounded-xl bg-surface border border-line p-4 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-sm font-bold">{isAr ? svc.titleAr : svc.titleEn}</h3>
                      <div className="text-[11px] text-ink-secondary">{svc.developerName} • {svc.deliveryDays} {tr("days", "يوم")}</div>
                    </div>
                    <span className="text-xs font-bold text-brand-blue">{svc.startingPriceEgp} EGP</span>
                  </div>
                  <p className="text-xs text-ink-secondary">{isAr ? svc.descriptionAr : svc.descriptionEn}</p>
                  <button
                    onClick={() => setOrderingService(svc)}
                    className="px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold"
                  >
                    {tr("Request Project", "طلب الخدمة")}
                  </button>
                </div>
              ))
            )}
          </div>

          {serviceOrders.length > 0 && (
            <div className="rounded-xl bg-surface border border-line p-4 space-y-2">
              <h3 className="text-xs font-bold">{tr("Your Service Project Orders", "طلبات الخدمات الخاصة بك")}</h3>
              {serviceOrders.map((ord) => (
                <div key={ord.id} className="p-2.5 rounded bg-canvas border border-line text-xs flex items-center justify-between">
                  <span>{isAr ? ord.serviceTitleAr : ord.serviceTitleEn} • {ord.quotedPriceEgp} EGP</span>
                  <span className="px-2 py-0.5 rounded bg-surface border border-line text-[10px]">{ord.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: OAUTH SCOPE AUTHORIZATION & INSTALL */}
      {authorizingApp && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-xl bg-surface border border-line p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-brand-blue" />
              <h3 className="text-sm font-bold">
                {tr("Authorize Application Permissions", "تفويض صلاحيات التطبيق")}
              </h3>
            </div>
            <p className="text-xs text-ink-secondary">
              <strong>{isAr ? authorizingApp.nameAr : authorizingApp.nameEn}</strong>{" "}
              {tr("requests access to the following scopes on your store:", "يطلب الوصول إلى الصلاحيات التالية في متجرك:")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(authorizingApp.approvedScopes?.length ? authorizingApp.approvedScopes : authorizingApp.requestedScopes).map((s) => (
                <span key={s} className="px-2 py-1 rounded bg-canvas border border-line text-[11px] font-mono">{s}</span>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setAuthorizingApp(null)} className="px-3 py-1.5 rounded-lg border border-line text-xs">
                {tr("Cancel", "إلغاء")}
              </button>
              <button onClick={handleConfirmInstall} className="px-4 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                {tr("Authorize & Install", "تفويض وتثبيت")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONNECT THIRD-PARTY INTEGRATION */}
      {connectingProvider && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleConnectIntegration} className="max-w-md w-full rounded-xl bg-surface border border-line p-5 space-y-3">
            <h3 className="text-sm font-bold">
              {tr("Connect", "ربط")} {isAr ? connectingProvider.nameAr : connectingProvider.nameEn}
            </h3>
            {(connectingProvider.credentialFields || []).map((field: any) => (
              <div key={field.key}>
                <label className="block text-xs text-ink-secondary mb-1">
                  {isAr ? field.labelAr : field.labelEn} {field.required ? "*" : ""}
                </label>
                <input
                  required={field.required}
                  type={field.secret ? "password" : "text"}
                  placeholder={field.placeholder || ""}
                  dir="ltr"
                  value={field.secret ? providerSecretVals[field.key] || "" : providerPublicVals[field.key] || ""}
                  onChange={(e) => {
                    if (field.secret) {
                      setProviderSecretVals({ ...providerSecretVals, [field.key]: e.target.value });
                    } else {
                      setProviderPublicVals({ ...providerPublicVals, [field.key]: e.target.value });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs"
                />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConnectingProvider(null)} className="px-3 py-1.5 rounded-lg border border-line text-xs">
                {tr("Cancel", "إلغاء")}
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                {tr("Save & Encrypt Credentials", "حفظ وتشفير البيانات")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REQUEST DESIGN SERVICE */}
      {orderingService && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleOrderService} className="max-w-md w-full rounded-xl bg-surface border border-line p-5 space-y-3">
            <h3 className="text-sm font-bold">{isAr ? orderingService.titleAr : orderingService.titleEn}</h3>
            <textarea
              required
              minLength={10}
              rows={4}
              value={serviceBrief}
              onChange={(e) => setServiceBrief(e.target.value)}
              placeholder={tr("Describe your storefront design or integration requirements...", "اشرح متطلبات التصميم أو التكامل لمتجرك...")}
              className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOrderingService(null)} className="px-3 py-1.5 rounded-lg border border-line text-xs">
                {tr("Cancel", "إلغاء")}
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                {tr("Submit Request", "إرسال الطلب")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
