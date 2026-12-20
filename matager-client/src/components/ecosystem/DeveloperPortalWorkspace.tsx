"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AppWindow,
  Box,
  CheckCircle2,
  Code2,
  Copy,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Rocket,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
  Users,
  Wallet,
  Webhook,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import { ThemeToggle } from "@/theme/ThemeToggle";
import {
  ALL_ECOSYSTEM_SCOPES,
  ALL_WEBHOOK_EVENTS,
  type DeveloperAccount,
  type DeveloperAccountType,
  type EcosystemApp,
  type EcosystemAppCategory,
  type EcosystemAppType,
  type EcosystemPricingModel,
  ecosystemApi,
} from "@/lib/ecosystem-api";

type DevTab = "overview" | "apps" | "api" | "webhooks" | "orgs" | "finance" | "docs";

const APP_TYPES: Array<{ value: EcosystemAppType; en: string; ar: string }> = [
  { value: "BACKEND_INTEGRATION", en: "Backend Integration", ar: "تكامل خلفي" },
  { value: "STOREFRONT_UI_EXTENSION", en: "Storefront UI Extension", ar: "إضافة واجهة متجر" },
  { value: "THEME_PACKAGE", en: "Theme & Template Package", ar: "حزمة ثيم وقالب" },
  { value: "MARKETING_APP", en: "Marketing Application", ar: "تطبيق تسويق" },
  { value: "DATA_ANALYTICS", en: "Data & Analytics", ar: "البيانات والتحليلات" },
  { value: "BUSINESS_MANAGEMENT", en: "Business Management", ar: "إدارة الأعمال" },
  { value: "AUTOMATION", en: "Automation", ar: "الأتمتة" },
  { value: "SHIPPING_LOGISTICS", en: "Shipping & Logistics", ar: "الشحن واللوجستيات" },
  { value: "PAYMENT_INTEGRATION", en: "Payment Integration", ar: "تكامل الدفع" },
  { value: "ERP_CRM", en: "ERP & CRM", ar: "أنظمة ERP و CRM" },
];

const APP_CATEGORIES: Array<{ value: EcosystemAppCategory; en: string; ar: string }> = [
  { value: "store_design", en: "Store Design", ar: "تصميم المتجر" },
  { value: "themes", en: "Themes", ar: "الثيمات" },
  { value: "ui_components", en: "UI Components", ar: "مكونات الواجهة" },
  { value: "marketing", en: "Marketing", ar: "التسويق" },
  { value: "analytics", en: "Analytics", ar: "التحليلات" },
  { value: "customer_experience", en: "Customer Experience", ar: "تجربة العملاء" },
  { value: "payments", en: "Payments", ar: "المدفوعات" },
  { value: "shipping", en: "Shipping", ar: "الشحن" },
  { value: "inventory", en: "Inventory", ar: "المخزون" },
  { value: "erp_crm", en: "ERP & CRM", ar: "ERP و CRM" },
  { value: "automation", en: "Automation", ar: "الأتمتة" },
  { value: "productivity", en: "Productivity", ar: "الإنتاجية" },
  { value: "ai_apps", en: "AI Applications", ar: "تطبيقات الذكاء الاصطناعي" },
  { value: "business_management", en: "Business Management", ar: "إدارة الأعمال" },
];

export function DeveloperPortalWorkspace() {
  const { user, isLoading: authLoading } = useAuth();
  const { locale, toggleLocale } = useLanguage();
  const isAr = locale === "ar";
  const tr = useCallback((en: string, ar: string) => (isAr ? ar : en), [isAr]);

  const [tab, setTab] = useState<DevTab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [account, setAccount] = useState<DeveloperAccount | null>(null);
  const [dashboard, setDashboard] = useState<any>(null);
  const [apps, setApps] = useState<EcosystemApp[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string>("");
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [apiLogs, setApiLogs] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [orgs, setOrgs] = useState<any[]>([]);
  const [finance, setFinance] = useState<any>(null);
  const [openApiDocs, setOpenApiDocs] = useState<any>(null);
  const [oneTimeSecret, setOneTimeSecret] = useState<{ label: string; value: string } | null>(null);

  // Onboarding form state
  const [regForm, setRegForm] = useState({
    displayName: "",
    accountType: "INDIVIDUAL" as DeveloperAccountType,
    companyName: "",
    country: "EG",
    phone: "",
    websiteUrl: "",
    acceptedTerms: true,
  });

  // Create app modal state
  const [showCreateApp, setShowCreateApp] = useState(false);
  const [appForm, setAppForm] = useState({
    nameEn: "",
    nameAr: "",
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    appType: "BACKEND_INTEGRATION" as EcosystemAppType,
    category: "erp_crm" as EcosystemAppCategory,
    pricingModel: "FREE" as EcosystemPricingModel,
    priceEgp: 0,
    requestedScopes: ["products:read", "orders:read"] as string[],
    securityDocSummary: "",
    redirectUri: "",
  });

  // Key / Webhook / Org / Payout quick forms
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyEnv, setNewKeyEnv] = useState<"sandbox" | "production">("sandbox");
  const [newWebhookUrl, setNewWebhookUrl] = useState("");
  const [newWebhookEvents, setNewWebhookEvents] = useState<string[]>(["order.created", "product.updated"]);
  const [newOrgName, setNewOrgName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("100");
  const [payoutMethod, setPayoutMethod] = useState<"BANK_TRANSFER" | "INSTAPAY" | "WALLET">("INSTAPAY");

  // Interactive API Explorer state
  const [explorerEndpoint, setExplorerEndpoint] = useState("/open-api/v1/products");
  const [explorerKey, setExplorerKey] = useState("");
  const [explorerStoreId, setExplorerStoreId] = useState("");
  const [explorerResult, setExplorerResult] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const acc = await ecosystemApi.getDeveloperAccount();
      setAccount(acc);
      const docs = await ecosystemApi.getOpenApiDocs().catch(() => null);
      setOpenApiDocs(docs);

      if (acc) {
        const [dash, appList, orgList, fin] = await Promise.all([
          ecosystemApi.getDeveloperDashboard(),
          ecosystemApi.listDeveloperApps(),
          ecosystemApi.listDeveloperOrgs(),
          ecosystemApi.getDeveloperFinance(),
        ]);
        setDashboard(dash);
        setApps(appList);
        setOrgs(orgList);
        setFinance(fin);
        if (acc.sandboxStoreId && !explorerStoreId) {
          setExplorerStoreId(acc.sandboxStoreId);
        }
        if (appList.length > 0 && !selectedAppId) {
          setSelectedAppId(appList[0].id);
        }
      }
    } catch (err: any) {
      setError(err?.message || tr("Failed to load developer portal", "تعذر تحميل بوابة المطورين"));
    } finally {
      setLoading(false);
    }
  }, [user, selectedAppId, explorerStoreId, tr]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadPortal();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, loadPortal]);

  const loadSelectedAppDetails = useCallback(async (appId: string) => {
    if (!appId) return;
    try {
      const [keys, logs, hooks, deliv] = await Promise.all([
        ecosystemApi.listApiKeys(appId),
        ecosystemApi.listApiLogs(appId),
        ecosystemApi.listWebhooks(appId),
        ecosystemApi.listWebhookDeliveries(appId),
      ]);
      setApiKeys(keys);
      setApiLogs(logs);
      setWebhooks(hooks);
      setDeliveries(deliv);
    } catch {
      // Ignore transient errors
    }
  }, []);

  useEffect(() => {
    if (selectedAppId && account) {
      void loadSelectedAppDetails(selectedAppId);
    }
  }, [selectedAppId, account, loadSelectedAppDetails]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await ecosystemApi.registerDeveloper({
        ...regForm,
        websiteUrl: regForm.websiteUrl || undefined,
        companyName: regForm.companyName || undefined,
      });
      setAccount(created);
      setNotice(tr("Developer account created successfully!", "تم إنشاء حساب المطور بنجاح!"));
      await loadPortal();
    } catch (err: any) {
      setError(err?.message || tr("Registration failed", "فشل التسجيل"));
    }
  };

  const handleProvisionSandbox = async () => {
    setError(null);
    try {
      const res = await ecosystemApi.provisionSandboxStore();
      setNotice(
        tr(
          `Sandbox test store provisioned: ${res.sandboxStoreId}`,
          `تم تجهيز متجر الاختبار بنجاح: ${res.sandboxStoreId}`,
        ),
      );
      setExplorerStoreId(res.sandboxStoreId);
      await loadPortal();
    } catch (err: any) {
      setError(err?.message || "Failed to provision sandbox store");
    }
  };

  const handleCreateApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        nameEn: appForm.nameEn,
        nameAr: appForm.nameAr || appForm.nameEn,
        taglineEn: appForm.taglineEn,
        taglineAr: appForm.taglineAr || appForm.taglineEn,
        descriptionEn: appForm.descriptionEn,
        descriptionAr: appForm.descriptionAr || appForm.descriptionEn,
        appType: appForm.appType,
        category: appForm.category,
        pricingModel: appForm.pricingModel,
        priceEgp: Number(appForm.priceEgp) || 0,
        requestedScopes: appForm.requestedScopes,
        securityDocSummary: appForm.securityDocSummary || undefined,
        redirectUris: appForm.redirectUri ? [appForm.redirectUri] : [],
      };

      // Attach starter declarative manifest when creating a Studio UI Extension or Theme Package
      if (appForm.appType === "STOREFRONT_UI_EXTENSION") {
        payload.builderExtension = {
          extensionKey: `ext_${Date.now().toString(36)}`,
          nameEn: appForm.nameEn,
          nameAr: appForm.nameAr || appForm.nameEn,
          category: "ecommerce",
          renderPreset: "product_showcase",
          supportsDataBinding: true,
          allowedDataSources: ["products", "categories", "custom_schema"],
          propsSchema: [
            { key: "titleEn", labelEn: "Heading (EN)", labelAr: "العنوان (إنجليزي)", type: "text", defaultValue: appForm.nameEn },
            { key: "titleAr", labelEn: "Heading (AR)", labelAr: "العنوان (عربي)", type: "text", defaultValue: appForm.nameAr || appForm.nameEn },
            { key: "badgeText", labelEn: "Badge", labelAr: "الشارة", type: "text", defaultValue: "Featured" },
          ],
          defaultProps: { titleEn: appForm.nameEn, titleAr: appForm.nameAr || appForm.nameEn, badgeText: "Featured" },
        };
      } else if (appForm.appType === "THEME_PACKAGE") {
        payload.themePackage = {
          themeKey: `thm_${Date.now().toString(36)}`,
          nameEn: appForm.nameEn,
          nameAr: appForm.nameAr || appForm.nameEn,
          themeTokens: {
            primaryColor: "#1E64EC",
            accentColor: "#0EA5E9",
            canvasColor: "#0B1120",
            surfaceColor: "#111A2E",
            textColor: "#F8FAFC",
            radius: "md",
            density: "comfortable",
            headingFont: "jakarta",
            bodyFont: "inter",
            headerStyle: "split",
          },
          defaultBlocks: [],
        };
      }

      const res = await ecosystemApi.createApp(payload);
      setOneTimeSecret({
        label: tr("OAuth Client Secret (shown once)", "المفتاح السري لـ OAuth (يُعرض مرة واحدة)"),
        value: res.clientSecret,
      });
      setShowCreateApp(false);
      setSelectedAppId(res.app.id);
      setNotice(tr("Application created in DRAFT state.", "تم إنشاء التطبيق في حالة مسودة."));
      await loadPortal();
    } catch (err: any) {
      setError(err?.message || "Failed to create application");
    }
  };

  const handleCreateApiKey = async () => {
    if (!selectedAppId || !newKeyName.trim()) return;
    setError(null);
    try {
      const app = apps.find((a) => a.id === selectedAppId);
      const res = await ecosystemApi.createApiKey(selectedAppId, {
        name: newKeyName.trim(),
        environment: newKeyEnv,
        scopes: app?.requestedScopes?.length ? app.requestedScopes : ["products:read"],
        storeId: newKeyEnv === "sandbox" ? account?.sandboxStoreId || undefined : undefined,
      });
      setOneTimeSecret({
        label: tr("API Key Secret (copy now — never shown again)", "مفتاح API السري (انسخه الآن — لن يظهر مجدداً)"),
        value: res.apiKey,
      });
      setExplorerKey(res.apiKey);
      setNewKeyName("");
      await loadSelectedAppDetails(selectedAppId);
    } catch (err: any) {
      setError(err?.message || "Failed to create API key");
    }
  };

  const handleCreateWebhook = async () => {
    if (!selectedAppId || !newWebhookUrl.trim()) return;
    setError(null);
    try {
      const res = await ecosystemApi.createWebhook(selectedAppId, {
        url: newWebhookUrl.trim(),
        events: newWebhookEvents,
        environment: "production",
      });
      setOneTimeSecret({
        label: tr("Webhook HMAC Signing Secret (shown once)", "مفتاح توقيع Webhook السري (يُعرض مرة واحدة)"),
        value: res.signingSecret,
      });
      setNewWebhookUrl("");
      await loadSelectedAppDetails(selectedAppId);
    } catch (err: any) {
      setError(err?.message || "Failed to register webhook");
    }
  };

  const handleRunExplorer = async () => {
    setExplorerResult(null);
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (explorerKey.startsWith("mtg_tok_")) {
        headers["Authorization"] = `Bearer ${explorerKey}`;
      } else if (explorerKey) {
        headers["X-Matager-Api-Key"] = explorerKey;
        if (explorerStoreId) headers["X-Matager-Store-Id"] = explorerStoreId;
      }
      const res = await fetch(`${base}${explorerEndpoint}`, { headers });
      const data = await res.json();
      setExplorerResult(JSON.stringify({ status: res.status, body: data }, null, 2));
      if (selectedAppId) void loadSelectedAppDetails(selectedAppId);
    } catch (err: any) {
      setExplorerResult(JSON.stringify({ error: err?.message || "Request failed" }, null, 2));
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-canvas text-ink-primary p-8">
        <div className="max-w-6xl mx-auto animate-pulse space-y-4">
          <div className="h-10 w-64 rounded bg-surface border border-line" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 rounded-lg bg-surface border border-line" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-canvas text-ink-primary flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl bg-surface border border-line p-6 text-center space-y-4">
          <Code2 className="w-10 h-10 text-brand-blue mx-auto" />
          <h1 className="text-xl font-bold">{tr("Matager Developer Portal", "بوابة مطوري متاجر")}</h1>
          <p className="text-sm text-ink-secondary">
            {tr(
              "Sign in with your Matager account to register as a developer, build apps, themes, and integrations.",
              "سجّل الدخول بحساب متاجر للتسجيل كمطور وبناء التطبيقات والثيمات والتكاملات.",
            )}
          </p>
          <Link
            href="/login"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-brand-blue text-white text-sm font-semibold"
          >
            {tr("Sign In", "تسجيل الدخول")}
          </Link>
        </div>
      </div>
    );
  }

  // Developer Onboarding Wizard
  if (!account) {
    return (
      <div className="min-h-screen bg-canvas text-ink-primary p-6">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-brand-blue/15 text-brand-blue flex items-center justify-center">
                <Code2 className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold">{tr("Join the Matager Developer Ecosystem", "انضم إلى منظومة مطوري متاجر")}</h1>
                <p className="text-xs text-ink-secondary">
                  {tr("Build apps, themes, Studio UI components, and integrations.", "ابنِ التطبيقات والثيمات ومكونات Studio والتكاملات.")}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={toggleLocale} className="px-3 py-1.5 rounded-lg border border-line bg-surface text-xs font-medium">
                {isAr ? "EN" : "العربية"}
              </button>
              <ThemeToggle />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleRegister} className="rounded-xl bg-surface border border-line p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  {tr("Developer / Partner Name", "اسم المطور أو الشريك")} *
                </label>
                <input
                  required
                  value={regForm.displayName}
                  onChange={(e) => setRegForm({ ...regForm, displayName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm"
                  placeholder="Cairo Commerce Labs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  {tr("Account Type", "نوع الحساب")} *
                </label>
                <select
                  value={regForm.accountType}
                  onChange={(e) => setRegForm({ ...regForm, accountType: e.target.value as DeveloperAccountType })}
                  className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm"
                >
                  <option value="INDIVIDUAL">{tr("Individual Developer", "مطور فردي")}</option>
                  <option value="DEVELOPMENT_AGENCY">{tr("Development Agency", "وكالة تطوير وتصميم")}</option>
                  <option value="TECHNOLOGY_PARTNER">{tr("Technology Partner", "شريك تقني")}</option>
                  <option value="MARKETING_PARTNER">{tr("Marketing Partner", "شريك تسويق")}</option>
                  <option value="INTEGRATION_PROVIDER">{tr("Integration Provider", "مزود تكاملات")}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  {tr("Company / Agency Name", "اسم الشركة أو الوكالة")}
                </label>
                <input
                  value={regForm.companyName}
                  onChange={(e) => setRegForm({ ...regForm, companyName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  {tr("Country Code", "الدولة")} *
                </label>
                <input
                  required
                  value={regForm.country}
                  onChange={(e) => setRegForm({ ...regForm, country: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm"
                  placeholder="EG"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  {tr("Website / Portfolio URL", "الموقع الإلكتروني أو معرض الأعمال")}
                </label>
                <input
                  type="url"
                  value={regForm.websiteUrl}
                  onChange={(e) => setRegForm({ ...regForm, websiteUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm"
                  placeholder="https://example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  {tr("Contact Phone", "رقم التواصل")}
                </label>
                <input
                  value={regForm.phone}
                  onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm"
                  dir="ltr"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-ink-secondary pt-2">
              <input
                type="checkbox"
                checked={regForm.acceptedTerms}
                onChange={(e) => setRegForm({ ...regForm, acceptedTerms: e.target.checked })}
                className="mt-0.5"
              />
              <span>
                {tr(
                  "I accept the Matager Developer Platform Agreement, API Security Policy, and Revenue Sharing Terms.",
                  "أوافق على اتفاقية مطوري متاجر، وسياسة أمان واجهات البرمجة، وشروط مشاركة الأرباح.",
                )}
              </span>
            </label>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-brand-blue text-white text-sm font-semibold hover:opacity-95"
            >
              {tr("Complete Developer Registration", "إكمال تسجيل حساب المطور")}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const selectedApp = apps.find((a) => a.id === selectedAppId) || apps[0] || null;
  const summary = dashboard?.summary || {};

  const navTabs: Array<{ id: DevTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: tr("Overview", "نظرة عامة"), icon: Activity },
    { id: "apps", label: tr("Applications", "التطبيقات"), icon: AppWindow },
    { id: "api", label: tr("API Console & Keys", "وحدة API والمفاتيح"), icon: KeyRound },
    { id: "webhooks", label: tr("Webhooks", "الويب هوك"), icon: Webhook },
    { id: "orgs", label: tr("Organizations", "المؤسسات والفريق"), icon: Users },
    { id: "finance", label: tr("Revenue & Payouts", "الإيرادات والمدفوعات"), icon: Wallet },
    { id: "docs", label: tr("API Docs & Explorer", "توثيق وتجربة API"), icon: Terminal },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink-primary">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-brand-blue/15 text-brand-blue flex items-center justify-center">
            <Code2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold">{tr("Matager Developer Portal", "بوابة مطوري متاجر")}</h1>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium border border-line bg-canvas">
                {account.verificationStatus}
              </span>
            </div>
            <p className="text-xs text-ink-secondary">{account.displayName} • {account.accountType}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleProvisionSandbox}
            className="px-3 py-1.5 rounded-lg border border-line bg-canvas text-xs font-medium flex items-center gap-1.5 hover:border-brand-blue"
          >
            <Box className="w-3.5 h-3.5 text-brand-blue" />
            {account.sandboxStoreId
              ? tr(`Sandbox: ${account.sandboxStoreId.slice(0, 14)}`, `متجر الاختبار جاهز`)
              : tr("Provision Sandbox Store", "إنشاء متجر اختبار")}
          </button>
          <Link href="/dashboard" className="px-3 py-1.5 rounded-lg border border-line bg-canvas text-xs font-medium">
            {tr("Merchant Console", "لوحة التاجر")}
          </Link>
          <button onClick={toggleLocale} className="px-2.5 py-1.5 rounded-lg border border-line bg-canvas text-xs font-medium">
            {isAr ? "EN" : "AR"}
          </button>
          <ThemeToggle />
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {navTabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap border transition ${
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
          <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="underline">{tr("Dismiss", "إغلاق")}</button>
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs flex items-center justify-between">
            <span>{notice}</span>
            <button onClick={() => setNotice(null)} className="underline">{tr("Dismiss", "إغلاق")}</button>
          </div>
        )}
        {oneTimeSecret && (
          <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-300">{oneTimeSecret.label}</span>
              <button onClick={() => setOneTimeSecret(null)} className="text-xs underline text-ink-secondary">
                {tr("I saved it", "تم الحفظ")}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 p-2 rounded bg-canvas border border-line text-xs font-mono break-all" dir="ltr">
                {oneTimeSecret.value}
              </code>
              <button
                onClick={() => navigator.clipboard.writeText(oneTimeSecret.value)}
                className="px-3 py-2 rounded-lg bg-brand-blue text-white text-xs flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                {tr("Copy", "نسخ")}
              </button>
            </div>
          </div>
        )}

        {/* TAB: OVERVIEW */}
        {tab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: tr("Total Apps", "إجمالي التطبيقات"), val: summary.totalApps ?? 0, sub: `${summary.publishedApps ?? 0} ${tr("published", "منشور")}` },
                { label: tr("Active Installations", "التثبيتات النشطة"), val: summary.activeInstallations ?? 0, sub: `${summary.totalInstallations ?? 0} ${tr("total", "إجمالي")}` },
                { label: tr("API Requests", "طلبات API"), val: summary.totalApiRequests ?? 0, sub: `${summary.apiErrorRate ?? 0}% ${tr("error rate", "نسبة الخطأ")}` },
                { label: tr("Net Earnings (EGP)", "صافي الأرباح (ج.م)"), val: `${summary.netEarningsEgp ?? 0}`, sub: `${summary.pendingEarningsEgp ?? 0} ${tr("available", "متاح")}` },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl bg-surface border border-line p-4 space-y-1">
                  <div className="text-xs text-ink-secondary">{kpi.label}</div>
                  <div className="text-2xl font-bold tabular-nums">{kpi.val}</div>
                  <div className="text-[11px] text-ink-secondary">{kpi.sub}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-surface border border-line p-4 space-y-3">
                <h2 className="text-sm font-bold">{tr("Recent API Activity", "آخر نشاط لـ API")}</h2>
                {(dashboard?.recentApiLogs || []).length === 0 ? (
                  <p className="text-xs text-ink-secondary">{tr("No Open API requests recorded yet.", "لا توجد طلبات API مسجلة بعد.")}</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {dashboard.recentApiLogs.map((log: any) => (
                      <div key={log.id} className="flex items-center justify-between text-xs p-2 rounded bg-canvas border border-line" dir="ltr">
                        <span className="font-mono">{log.method} {log.path}</span>
                        <span className={log.statusCode >= 400 ? "text-red-400" : "text-emerald-400"}>
                          {log.statusCode} • {log.durationMs}ms
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-surface border border-line p-4 space-y-3">
                <h2 className="text-sm font-bold">{tr("Webhook Delivery Health", "حالة تسليم الويب هوك")}</h2>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-lg bg-canvas border border-line">
                    <div className="text-lg font-bold tabular-nums">{summary.webhooksTotal ?? 0}</div>
                    <div className="text-[11px] text-ink-secondary">{tr("Total", "الإجمالي")}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-canvas border border-line">
                    <div className="text-lg font-bold text-emerald-400 tabular-nums">{summary.webhooksDelivered ?? 0}</div>
                    <div className="text-[11px] text-ink-secondary">{tr("Delivered", "تم التسليم")}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-canvas border border-line">
                    <div className="text-lg font-bold text-red-400 tabular-nums">{summary.webhooksFailed ?? 0}</div>
                    <div className="text-[11px] text-ink-secondary">{tr("Failed", "فشل")}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: APPLICATIONS */}
        {tab === "apps" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">{tr("Your Applications", "تطبيقاتك")}</h2>
              <button
                onClick={() => setShowCreateApp((v) => !v)}
                className="px-3.5 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {tr("Create Application", "إنشاء تطبيق جديد")}
              </button>
            </div>

            {showCreateApp && (
              <form onSubmit={handleCreateApp} className="rounded-xl bg-surface border border-line p-5 space-y-4">
                <h3 className="text-sm font-bold">{tr("Register New Application", "تسجيل تطبيق جديد")}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input required placeholder={tr("App Name (EN)", "اسم التطبيق (إنجليزي)")} value={appForm.nameEn} onChange={(e) => setAppForm({ ...appForm, nameEn: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
                  <input required placeholder={tr("App Name (AR)", "اسم التطبيق (عربي)")} value={appForm.nameAr} onChange={(e) => setAppForm({ ...appForm, nameAr: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
                  <input required placeholder={tr("Tagline (EN)", "وصف مختصر (إنجليزي)")} value={appForm.taglineEn} onChange={(e) => setAppForm({ ...appForm, taglineEn: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
                  <input required placeholder={tr("Tagline (AR)", "وصف مختصر (عربي)")} value={appForm.taglineAr} onChange={(e) => setAppForm({ ...appForm, taglineAr: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
                  <select value={appForm.appType} onChange={(e) => setAppForm({ ...appForm, appType: e.target.value as EcosystemAppType })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                    {APP_TYPES.map((t) => <option key={t.value} value={t.value}>{isAr ? t.ar : t.en}</option>)}
                  </select>
                  <select value={appForm.category} onChange={(e) => setAppForm({ ...appForm, category: e.target.value as EcosystemAppCategory })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                    {APP_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{isAr ? c.ar : c.en}</option>)}
                  </select>
                  <select value={appForm.pricingModel} onChange={(e) => setAppForm({ ...appForm, pricingModel: e.target.value as EcosystemPricingModel })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                    <option value="FREE">{tr("Free", "مجاني")}</option>
                    <option value="ONE_TIME">{tr("One-Time Purchase", "شراء لمرة واحدة")}</option>
                    <option value="MONTHLY_SUBSCRIPTION">{tr("Monthly Subscription", "اشتراك شهري")}</option>
                    <option value="ANNUAL_SUBSCRIPTION">{tr("Annual Subscription", "اشتراك سنوي")}</option>
                    <option value="USAGE_BASED">{tr("Usage-Based", "حسب الاستخدام")}</option>
                    <option value="FREEMIUM">{tr("Freemium", "مجاني مع ترقية")}</option>
                  </select>
                  <input type="number" min={0} placeholder={tr("Price (EGP)", "السعر (ج.م)")} value={appForm.priceEgp} onChange={(e) => setAppForm({ ...appForm, priceEgp: Number(e.target.value) })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
                </div>
                <textarea required rows={2} placeholder={tr("Description (EN)", "الوصف التفصيلي (إنجليزي)")} value={appForm.descriptionEn} onChange={(e) => setAppForm({ ...appForm, descriptionEn: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
                <textarea rows={2} placeholder={tr("Security & Data Handling Summary (required for write/webhook scopes)", "ملخص الأمان وحماية البيانات (مطلوب لصلاحيات الكتابة)")} value={appForm.securityDocSummary} onChange={(e) => setAppForm({ ...appForm, securityDocSummary: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />

                <div>
                  <div className="text-xs font-semibold mb-2">{tr("Requested OAuth Scopes", "صلاحيات OAuth المطلوبة")}</div>
                  <div className="flex flex-wrap gap-2">
                    {ALL_ECOSYSTEM_SCOPES.map((scope) => {
                      const checked = appForm.requestedScopes.includes(scope);
                      return (
                        <button
                          type="button"
                          key={scope}
                          onClick={() =>
                            setAppForm({
                              ...appForm,
                              requestedScopes: checked
                                ? appForm.requestedScopes.filter((s) => s !== scope)
                                : [...appForm.requestedScopes, scope],
                            })
                          }
                          className={`px-2.5 py-1 rounded-md text-[11px] font-mono border ${
                            checked ? "bg-brand-blue/20 border-brand-blue text-brand-blue" : "bg-canvas border-line text-ink-secondary"
                          }`}
                        >
                          {scope}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowCreateApp(false)} className="px-3 py-1.5 rounded-lg border border-line text-xs">
                    {tr("Cancel", "إلغاء")}
                  </button>
                  <button type="submit" className="px-4 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                    {tr("Create App", "إنشاء التطبيق")}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {apps.map((app) => (
                <div key={app.id} className="rounded-xl bg-surface border border-line p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold">{isAr ? app.nameAr : app.nameEn}</h3>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-canvas border border-line">{app.status}</span>
                      </div>
                      <p className="text-xs text-ink-secondary mt-0.5">{isAr ? app.taglineAr : app.taglineEn}</p>
                    </div>
                    <span className="text-xs font-mono text-ink-secondary">v{app.currentVersion}</span>
                  </div>

                  <div className="text-[11px] font-mono text-ink-secondary bg-canvas p-2 rounded border border-line" dir="ltr">
                    Client ID: {app.oauthClientId}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {app.requestedScopes.map((s) => (
                      <span key={s} className="px-2 py-0.5 rounded bg-canvas border border-line text-[10px] font-mono">{s}</span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
                    {["DRAFT", "CHANGES_REQUESTED", "UNPUBLISHED"].includes(app.status) && (
                      <button
                        onClick={async () => {
                          try {
                            await ecosystemApi.submitAppForReview(app.id);
                            setNotice(tr("Submitted for Super Admin review.", "تم إرسال التطبيق للمراجعة."));
                            await loadPortal();
                          } catch (err: any) {
                            setError(err?.message);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" /> {tr("Submit for Review", "إرسال للمراجعة")}
                      </button>
                    )}
                    {app.status === "APPROVED" && (
                      <button
                        onClick={async () => {
                          await ecosystemApi.publishApp(app.id);
                          setNotice(tr("Application published to Marketplace!", "تم نشر التطبيق في المتجر!"));
                          await loadPortal();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
                      >
                        <Rocket className="w-3 h-3" /> {tr("Publish", "نشر")}
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        const res = await ecosystemApi.rotateClientSecret(app.id);
                        setOneTimeSecret({
                          label: tr("Rotated OAuth Client Secret (shown once)", "تم تدوير مفتاح OAuth السري (يُعرض مرة واحدة)"),
                          value: res.clientSecret,
                        });
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-line bg-canvas text-xs"
                    >
                      {tr("Rotate Secret", "تدوير المفتاح")}
                    </button>
                    <button
                      onClick={() => {
                        setSelectedAppId(app.id);
                        setTab("api");
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-line bg-canvas text-xs"
                    >
                      {tr("Manage API & Hooks", "إدارة API والويب هوك")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: API CONSOLE & KEYS */}
        {tab === "api" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold">{tr("API Credentials & Logs", "مفاتيح وسجلات API")}</h2>
              {apps.length > 0 && (
                <select
                  value={selectedApp?.id || ""}
                  onChange={(e) => setSelectedAppId(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-surface border border-line text-xs"
                >
                  {apps.map((a) => <option key={a.id} value={a.id}>{isAr ? a.nameAr : a.nameEn}</option>)}
                </select>
              )}
            </div>

            {selectedApp && (
              <div className="rounded-xl bg-surface border border-line p-4 space-y-4">
                <div className="flex flex-wrap gap-2">
                  <input
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder={tr("API Key label (e.g. ERP Sync Worker)", "اسم المفتاح")}
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-canvas border border-line text-xs"
                  />
                  <select value={newKeyEnv} onChange={(e) => setNewKeyEnv(e.target.value as any)} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                    <option value="sandbox">{tr("Sandbox", "بيئة الاختبار")}</option>
                    <option value="production">{tr("Production", "الإنتاج")}</option>
                  </select>
                  <button onClick={handleCreateApiKey} className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                    {tr("Generate API Key", "إنشاء مفتاح API")}
                  </button>
                </div>

                <div className="space-y-2">
                  {apiKeys.map((k) => (
                    <div key={k.id} className="flex items-center justify-between p-3 rounded-lg bg-canvas border border-line text-xs">
                      <div>
                        <div className="font-semibold">{k.name} <span className="font-mono text-ink-secondary">({k.keyPrefix}...)</span></div>
                        <div className="text-[11px] text-ink-secondary">{k.environment} • {k.scopes?.join(", ")}</div>
                      </div>
                      {k.revoked ? (
                        <span className="text-red-400 text-[11px]">{tr("Revoked", "ملغي")}</span>
                      ) : (
                        <button
                          onClick={async () => {
                            await ecosystemApi.revokeApiKey(selectedApp.id, k.id);
                            await loadSelectedAppDetails(selectedApp.id);
                          }}
                          className="px-2.5 py-1 rounded border border-red-500/30 text-red-400 text-[11px]"
                        >
                          {tr("Revoke", "إلغاء")}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB: WEBHOOKS */}
        {tab === "webhooks" && selectedApp && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface border border-line p-4 space-y-3">
              <h2 className="text-sm font-bold">{tr("Register HTTPS Webhook Endpoint", "تسجيل رابط Webhook (HTTPS)")}</h2>
              <div className="flex flex-wrap gap-2">
                <input
                  value={newWebhookUrl}
                  onChange={(e) => setNewWebhookUrl(e.target.value)}
                  placeholder="https://api.yourpartner.com/matager/webhooks"
                  dir="ltr"
                  className="flex-1 min-w-[260px] px-3 py-2 rounded-lg bg-canvas border border-line text-xs"
                />
                <button onClick={handleCreateWebhook} className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                  {tr("Add Endpoint", "إضافة الرابط")}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_WEBHOOK_EVENTS.map((ev) => {
                  const active = newWebhookEvents.includes(ev);
                  return (
                    <button
                      type="button"
                      key={ev}
                      onClick={() =>
                        setNewWebhookEvents(
                          active ? newWebhookEvents.filter((x) => x !== ev) : [...newWebhookEvents, ev],
                        )
                      }
                      className={`px-2 py-1 rounded text-[11px] font-mono border ${
                        active ? "bg-brand-blue/20 border-brand-blue text-brand-blue" : "bg-canvas border-line text-ink-secondary"
                      }`}
                    >
                      {ev}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-surface border border-line p-4 space-y-2">
                <h3 className="text-sm font-bold">{tr("Configured Webhooks", "الروابط المسجلة")}</h3>
                {webhooks.map((w) => (
                  <div key={w.id} className="p-3 rounded-lg bg-canvas border border-line text-xs flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="font-mono break-all" dir="ltr">{w.url}</div>
                      <div className="text-[11px] text-ink-secondary">{w.events.join(", ")}</div>
                    </div>
                    <button
                      onClick={async () => {
                        await ecosystemApi.deleteWebhook(w.id);
                        await loadSelectedAppDetails(selectedApp.id);
                      }}
                      className="text-red-400 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-surface border border-line p-4 space-y-2">
                <h3 className="text-sm font-bold">{tr("Delivery Logs", "سجل التسليم")}</h3>
                {deliveries.map((d) => (
                  <div key={d.id} className="p-2.5 rounded-lg bg-canvas border border-line text-xs flex items-center justify-between">
                    <div>
                      <div className="font-mono">{d.event} • {d.status}</div>
                      <div className="text-[11px] text-ink-secondary">Attempts: {d.attempts} • HTTP {d.httpStatus ?? "-"}</div>
                    </div>
                    {d.status !== "DELIVERED" && (
                      <button
                        onClick={async () => {
                          await ecosystemApi.retryWebhookDelivery(d.id);
                          await loadSelectedAppDetails(selectedApp.id);
                        }}
                        className="px-2 py-1 rounded border border-line text-[11px] flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> {tr("Retry", "إعادة")}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: ORGANIZATIONS */}
        {tab === "orgs" && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface border border-line p-4 flex flex-wrap gap-2">
              <input
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
                placeholder={tr("New Organization / Agency Name", "اسم المؤسسة أو الوكالة الجديدة")}
                className="flex-1 px-3 py-2 rounded-lg bg-canvas border border-line text-xs"
              />
              <button
                onClick={async () => {
                  if (!newOrgName.trim()) return;
                  await ecosystemApi.createDeveloperOrg({ name: newOrgName.trim() });
                  setNewOrgName("");
                  await loadPortal();
                }}
                className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold"
              >
                {tr("Create Organization", "إنشاء مؤسسة")}
              </button>
            </div>

            {orgs.map((org) => (
              <div key={org.id} className="rounded-xl bg-surface border border-line p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">{org.name}</h3>
                  <span className="text-xs font-mono text-ink-secondary">{org.slug}</span>
                </div>
                <div className="flex gap-2">
                  <input
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@agency.com"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-canvas border border-line text-xs"
                  />
                  <button
                    onClick={async () => {
                      if (!inviteEmail.trim()) return;
                      await ecosystemApi.inviteOrgMember(org.id, { email: inviteEmail.trim(), role: "DEVELOPER" });
                      setInviteEmail("");
                      await loadPortal();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold"
                  >
                    {tr("Invite Developer", "دعوة مطور")}
                  </button>
                </div>
                <div className="space-y-1.5">
                  {(org.members || []).map((m: any) => (
                    <div key={m.id} className="flex items-center justify-between text-xs p-2 rounded bg-canvas border border-line">
                      <span>{m.email} • <strong>{m.role}</strong> ({m.status})</span>
                      {m.role !== "OWNER" && m.status !== "REVOKED" && (
                        <button
                          onClick={async () => {
                            await ecosystemApi.revokeOrgMember(org.id, m.id);
                            await loadPortal();
                          }}
                          className="text-red-400 text-[11px]"
                        >
                          {tr("Revoke", "إزالة")}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB: FINANCE & PAYOUTS */}
        {tab === "finance" && finance && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: tr("Gross Sales", "إجمالي المبيعات"), val: `${finance.grossRevenueEgp} EGP` },
                { label: tr("Platform Commission", "عمولة المنصة"), val: `${finance.platformCommissionEgp} EGP` },
                { label: tr("Net Earnings", "صافي الأرباح"), val: `${finance.netEarningsEgp} EGP` },
                { label: tr("Available Balance", "الرصيد المتاح"), val: `${finance.availableBalanceEgp} EGP` },
              ].map((k) => (
                <div key={k.label} className="rounded-xl bg-surface border border-line p-4">
                  <div className="text-xs text-ink-secondary">{k.label}</div>
                  <div className="text-xl font-bold tabular-nums mt-1">{k.val}</div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-surface border border-line p-4 flex flex-wrap items-center gap-3">
              <input
                type="number"
                min={50}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                className="w-36 px-3 py-2 rounded-lg bg-canvas border border-line text-xs"
              />
              <select value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value as any)} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                <option value="INSTAPAY">InstaPay</option>
                <option value="BANK_TRANSFER">{tr("Bank Transfer", "تحويل بنكي")}</option>
                <option value="WALLET">{tr("Mobile Wallet", "محفظة إلكترونية")}</option>
              </select>
              <button
                onClick={async () => {
                  try {
                    await ecosystemApi.requestDeveloperPayout({
                      amountEgp: Number(payoutAmount),
                      method: payoutMethod,
                    });
                    setNotice(tr("Payout request submitted for finance approval.", "تم تقديم طلب الصرف لمراجعة المالية."));
                    await loadPortal();
                  } catch (err: any) {
                    setError(err?.message);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold"
              >
                {tr("Request Payout", "طلب سحب الأرباح")}
              </button>
            </div>
          </div>
        )}

        {/* TAB: INTERACTIVE API DOCS & EXPLORER */}
        {tab === "docs" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-surface border border-line p-4 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand-blue" />
                {tr("Implemented Open API v1 Reference", "مرجع واجهة البرمجة المفتوحة v1")}
              </h2>
              <div className="space-y-2">
                {(openApiDocs?.endpoints || []).map((ep: any) => (
                  <button
                    key={`${ep.method}-${ep.path}`}
                    onClick={() => setExplorerEndpoint(ep.path)}
                    className="w-full text-start p-2.5 rounded-lg bg-canvas border border-line hover:border-brand-blue transition text-xs"
                  >
                    <div className="flex items-center justify-between font-mono" dir="ltr">
                      <span><strong className="text-brand-blue">{ep.method}</strong> {ep.path}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface border border-line">{ep.scope}</span>
                    </div>
                    <p className="text-[11px] text-ink-secondary mt-1">{ep.summary}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-surface border border-line p-4 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Terminal className="w-4 h-4 text-brand-blue" />
                {tr("Live API Explorer", "اختبار حي لواجهة البرمجة")}
              </h2>
              <input
                value={explorerEndpoint}
                onChange={(e) => setExplorerEndpoint(e.target.value)}
                dir="ltr"
                className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs font-mono"
              />
              <input
                value={explorerKey}
                onChange={(e) => setExplorerKey(e.target.value)}
                placeholder="mtg_test_... or mtg_tok_..."
                dir="ltr"
                className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs font-mono"
              />
              <input
                value={explorerStoreId}
                onChange={(e) => setExplorerStoreId(e.target.value)}
                placeholder={tr("Target Store ID (for API key)", "معرف المتجر المستهدف")}
                dir="ltr"
                className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs font-mono"
              />
              <button onClick={handleRunExplorer} className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                {tr("Send Live Request", "إرسال طلب تجريبي")}
              </button>
              {explorerResult && (
                <pre className="p-3 rounded-lg bg-canvas border border-line text-[11px] font-mono overflow-auto max-h-72" dir="ltr">
                  {explorerResult}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
