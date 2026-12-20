"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookmarkPlus,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  Globe,
  GripVertical,
  History,
  Layers,
  Lock,
  Monitor,
  Palette,
  Plus,
  Redo2,
  Rocket,
  RotateCcw,
  Save,
  Sliders,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  studioApi,
  type StudioBlock,
  type StudioBlockType,
  type StudioLiveCategory,
  type StudioLiveProduct,
  type StudioMediaAsset,
  type StudioPage,
  type StudioRecord,
  type StudioRevision,
  type StudioSchema,
  type StudioTemplate,
  type StudioThemeTokens,
} from "@/lib/studio-api";
import type { StudioDict, StudioLocale } from "@/lib/studio-i18n";
import { ecosystemApi, type InstalledBuilderExtension } from "@/lib/ecosystem-api";
import { StudioBlockRenderer } from "./StudioBlockRenderer";

interface StudioUiBuilderProps {
  storeId: string;
  storeName?: string;
  storeSubdomain?: string;
  currency?: string;
  pages: StudioPage[];
  schemas: StudioSchema[];
  templates?: StudioTemplate[];
  liveProducts?: StudioLiveProduct[];
  liveCategories?: StudioLiveCategory[];
  schemaRecordsMap?: Record<string, StudioRecord[]>;
  mediaAssets?: StudioMediaAsset[];
  canPublish?: boolean;
  locale: StudioLocale;
  t: StudioDict;
  onPagesChange: (pages: StudioPage[]) => void;
  onTemplatesChange?: (templates: StudioTemplate[]) => void;
  onNotify: (msg: string, tone?: "ok" | "err") => void;
}

type BlockCategory = "navigation" | "marketing" | "ecommerce" | "content" | "layout";

const BLOCK_CATALOG: Array<{
  type: StudioBlockType;
  category: BlockCategory;
  labelEn: string;
  labelAr: string;
  defaultProps: Record<string, unknown>;
  defaultBinding?: StudioBlock["dataBinding"];
}> = [
  {
    type: "announcement_bar",
    category: "navigation",
    labelEn: "Announcement Bar",
    labelAr: "شريط الإعلانات",
    defaultProps: {
      badgeEn: "PROMO",
      badgeAr: "عرض",
      textEn: "Free delivery on orders over 1,500 EGP",
      textAr: "شحن مجاني للطلبات فوق 1,500 ج.م",
    },
  },
  {
    type: "header_nav",
    category: "navigation",
    labelEn: "Custom Header Nav",
    labelAr: "ترويسة مخصصة",
    defaultProps: {
      brandEn: "Flagship Store",
      brandAr: "المتجر الرسمي",
      link1En: "Home",
      link1Ar: "الرئيسية",
      link2En: "Catalog",
      link2Ar: "المنتجات",
      link3En: "Offers",
      link3Ar: "العروض",
    },
  },
  {
    type: "footer_bar",
    category: "navigation",
    labelEn: "Store Footer",
    labelAr: "تذييل المتجر",
    defaultProps: {
      copyrightEn: "All rights reserved.",
      copyrightAr: "جميع الحقوق محفوظة.",
      link1En: "Shipping",
      link1Ar: "الشحن",
      link2En: "Returns",
      link2Ar: "الاسترجاع",
      link3En: "Privacy",
      link3Ar: "الخصوصية",
    },
  },
  {
    type: "hero_banner",
    category: "marketing",
    labelEn: "Editorial Hero",
    labelAr: "بانر رئيسي",
    defaultProps: {
      eyebrowEn: "NEW ARRIVAL",
      eyebrowAr: "وصل حديثاً",
      headlineEn: "Built for Modern MENA Retail",
      headlineAr: "مصمم لتجارة التجزئة الحديثة",
      subtitleEn: "Customize every section visually with live catalog sync.",
      subtitleAr: "خصّص كل قسم بصرياً مع ربط مباشر بمنتجات متجرك.",
      primaryCtaEn: "Shop Now",
      primaryCtaAr: "تسوق الآن",
      secondaryCtaEn: "Learn More",
      secondaryCtaAr: "اعرف المزيد",
      imageUrl: "",
    },
  },
  {
    type: "featured_banner",
    category: "marketing",
    labelEn: "Promo Banner",
    labelAr: "بانر عرض ترويجي",
    defaultProps: {
      badgeEn: "LIMITED",
      badgeAr: "عرض محدود",
      titleEn: "Save 20% This Weekend",
      titleAr: "وفّر 20% هذا الأسبوع",
      subtitleEn: "Use code MATAGER20 at checkout.",
      subtitleAr: "استخدم الكود MATAGER20 عند الدفع.",
      ctaEn: "Shop Offer",
      ctaAr: "تسوق العرض",
    },
  },
  {
    type: "countdown_banner",
    category: "marketing",
    labelEn: "Countdown Campaign",
    labelAr: "عد تنازلي للعرض",
    defaultProps: {
      titleEn: "Flash Sale Ending Soon",
      titleAr: "ينتهي العرض الخاطف قريباً",
      subtitleEn: "Limited quantities across top categories.",
      subtitleAr: "كميات محدودة على أبرز الأقسام.",
    },
  },
  {
    type: "trust_badges",
    category: "marketing",
    labelEn: "Trust Badges",
    labelAr: "شارات الثقة والضمان",
    defaultProps: {
      badge1TitleEn: "Fast Nationwide Delivery",
      badge1TitleAr: "توصيل سريع لكل المحافظات",
      badge2TitleEn: "14-Day Easy Returns",
      badge2TitleAr: "استرجاع سهل خلال 14 يوماً",
      badge3TitleEn: "Secure Online & COD",
      badge3TitleAr: "دفع آمن أو عند الاستلام",
    },
  },
  {
    type: "newsletter_capture",
    category: "marketing",
    labelEn: "Newsletter Capture",
    labelAr: "الاشتراك البريدي",
    defaultProps: {
      titleEn: "Join the VIP List",
      titleAr: "انضم لقائمة VIP",
      subtitleEn: "Receive exclusive launches and vouchers.",
      subtitleAr: "احصل على أحدث العروض والإطلاقات الحصرية.",
      buttonEn: "Subscribe",
      buttonAr: "اشترك",
    },
  },
  {
    type: "product_grid",
    category: "ecommerce",
    labelEn: "Product Grid (Live)",
    labelAr: "شبكة المنتجات الحية",
    defaultProps: {
      titleEn: "Featured Products",
      titleAr: "المنتجات المميزة",
      subtitleEn: "Live synced with store inventory",
      subtitleAr: "متصل مباشرة بمخزون المتجر",
      columns: 4,
    },
    defaultBinding: { source: "products", limit: 8, sortBy: "newest" },
  },
  {
    type: "product_carousel",
    category: "ecommerce",
    labelEn: "Product Carousel (Live)",
    labelAr: "شريط المنتجات المتحرك",
    defaultProps: {
      titleEn: "Best Sellers",
      titleAr: "الأكثر مبيعاً",
      subtitleEn: "Swipe to explore top picks",
      subtitleAr: "تصفح أبرز اختيارات العملاء",
    },
    defaultBinding: { source: "products", limit: 10, sortBy: "featured" },
  },
  {
    type: "category_strip",
    category: "ecommerce",
    labelEn: "Category Strip (Live)",
    labelAr: "شريط الأقسام الحي",
    defaultProps: { titleEn: "Shop by Category", titleAr: "تسوق حسب القسم" },
    defaultBinding: { source: "categories", limit: 8 },
  },
  {
    type: "collection_grid",
    category: "ecommerce",
    labelEn: "Collection Cards (Live)",
    labelAr: "بطاقات المجموعات",
    defaultProps: { titleEn: "Browse Collections", titleAr: "تصفح المجموعات" },
    defaultBinding: { source: "categories", limit: 8 },
  },
  {
    type: "custom_collection_view",
    category: "content",
    labelEn: "Custom Data Collection",
    labelAr: "عرض بيانات مخصصة",
    defaultProps: { titleEn: "Store Collection", titleAr: "مجموعة البيانات المخصصة" },
    defaultBinding: { source: "custom_schema", schemaSlug: "", limit: 6 },
  },
  {
    type: "image_with_text",
    category: "content",
    labelEn: "Image with Text",
    labelAr: "صورة مع نص",
    defaultProps: {
      titleEn: "Crafted With Precision",
      titleAr: "مصنوعة بدقة عالية",
      bodyEn: "Highlight materials, sizing details, or brand heritage.",
      bodyAr: "اعرض الخامات وتفاصيل المقاسات وقصة علامتك.",
      imageUrl: "",
    },
  },
  {
    type: "faq_accordion",
    category: "content",
    labelEn: "FAQ Accordion",
    labelAr: "الأسئلة الشائعة",
    defaultProps: {
      titleEn: "Frequently Asked Questions",
      titleAr: "الأسئلة الشائعة",
      q1En: "How fast is delivery?",
      q1Ar: "ما هي مدة التوصيل؟",
      a1En: "Same-day in Cairo & Giza, 2-4 days nationwide.",
      a1Ar: "نفس اليوم داخل القاهرة والجيزة ومن 2 إلى 4 أيام للمحافظات.",
      q2En: "Can I return an order?",
      q2Ar: "هل يمكنني استرجاع الطلب؟",
      a2En: "Yes, within 14 days in original condition.",
      a2Ar: "نعم، خلال 14 يوماً بحالته الأصلية.",
    },
  },
  {
    type: "testimonials_grid",
    category: "content",
    labelEn: "Testimonials Grid",
    labelAr: "آراء العملاء",
    defaultProps: {
      titleEn: "Trusted by Shoppers",
      titleAr: "آراء عملائنا",
      quote1En: "Fast delivery and authentic quality.",
      quote1Ar: "توصيل سريع وجودة أصلية ممتازة.",
      quote2En: "Smooth checkout and helpful support.",
      quote2Ar: "تجربة دفع سلسة ودعم فني رائع.",
      quote3En: "My favorite store for seasonal drops.",
      quote3Ar: "متجري المفضل للإصدارات الموسمية.",
    },
  },
  {
    type: "video_embed",
    category: "content",
    labelEn: "Video Showcase",
    labelAr: "عرض فيديو",
    defaultProps: {
      titleEn: "Inside Our Atelier",
      titleAr: "نظرة داخل العلامة",
      videoUrl: "https://youtube.com/watch?v=example",
    },
  },
  {
    type: "social_links",
    category: "content",
    labelEn: "Social Media Bar",
    labelAr: "روابط التواصل",
    defaultProps: {
      instagram: "https://instagram.com",
      facebook: "https://facebook.com",
      tiktok: "https://tiktok.com",
      whatsapp: "https://wa.me/201000000000",
    },
  },
  {
    type: "rich_text",
    category: "content",
    labelEn: "Editorial Rich Text",
    labelAr: "نص تحريري",
    defaultProps: {
      titleEn: "Our Brand Story",
      titleAr: "قصة علامتنا التجارية",
      bodyEn: "Tell your customers what sets your store apart.",
      bodyAr: "شارك عملاءك قصة متجرك وما يميز منتجاتك.",
    },
  },
  {
    type: "spacer_divider",
    category: "layout",
    labelEn: "Divider / Spacer",
    labelAr: "فاصل بصري",
    defaultProps: {},
  },
];

const THEME_PRESETS: Array<{ name: string; tokens: StudioThemeTokens }> = [
  {
    name: "Obsidian Slate",
    tokens: {
      primaryColor: "#2563eb",
      accentColor: "#53a7ff",
      canvasColor: "#080b12",
      surfaceColor: "#121827",
      textColor: "#f8fafc",
      radius: "md",
      density: "comfortable",
      headingFont: "jakarta",
      bodyFont: "inter",
      headerStyle: "split",
    },
  },
  {
    name: "Cloud Paper",
    tokens: {
      primaryColor: "#0f172a",
      accentColor: "#2563eb",
      canvasColor: "#f8fafc",
      surfaceColor: "#ffffff",
      textColor: "#0f172a",
      radius: "md",
      density: "comfortable",
      headingFont: "jakarta",
      bodyFont: "inter",
      headerStyle: "centered",
    },
  },
  {
    name: "Cairo Sand",
    tokens: {
      primaryColor: "#b45309",
      accentColor: "#d97706",
      canvasColor: "#faf7f2",
      surfaceColor: "#ffffff",
      textColor: "#1c1917",
      radius: "lg",
      density: "spacious",
      headingFont: "ibm_arabic",
      bodyFont: "ibm_arabic",
      headerStyle: "centered",
    },
  },
  {
    name: "Emerald Commerce",
    tokens: {
      primaryColor: "#059669",
      accentColor: "#34d399",
      canvasColor: "#071310",
      surfaceColor: "#0f221c",
      textColor: "#ecfdf5",
      radius: "md",
      density: "comfortable",
      headingFont: "jakarta",
      bodyFont: "inter",
      headerStyle: "split",
    },
  },
];

export const StudioUiBuilder: React.FC<StudioUiBuilderProps> = ({
  storeId,
  storeName,
  storeSubdomain,
  currency = "EGP",
  pages,
  schemas,
  templates = [],
  liveProducts = [],
  liveCategories = [],
  schemaRecordsMap = {},
  canPublish = true,
  locale,
  t,
  onPagesChange,
  onTemplatesChange,
  onNotify,
}) => {
  const isAr = locale === "ar";
  const [activePageId, setActivePageId] = useState<string>(pages[0]?.id || "");
  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId) || pages[0] || null,
    [pages, activePageId],
  );

  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    activePage?.draftBlocks[0]?.id || null,
  );
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [zoom, setZoom] = useState<75 | 100 | 125>(100);
  const [inspectorTab, setInspectorTab] = useState<"block" | "theme" | "seo">("block");
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [pickerCategory, setPickerCategory] = useState<BlockCategory | "all" | "templates" | "extensions">("all");
  const [installedExtensions, setInstalledExtensions] = useState<InstalledBuilderExtension[]>([]);

  useEffect(() => {
    if (!storeId) return;
    ecosystemApi
      .listBuilderExtensions(storeId)
      .then((list) => setInstalledExtensions(list || []))
      .catch(() => setInstalledExtensions([]));
  }, [storeId]);
  const [showNewPageModal, setShowNewPageModal] = useState(false);
  const [showRevisions, setShowRevisions] = useState(false);
  const [revisions, setRevisions] = useState<StudioRevision[]>([]);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [dragOutlineId, setDragOutlineId] = useState<string | null>(null);

  const [undoStack, setUndoStack] = useState<StudioBlock[][]>([]);
  const [redoStack, setRedoStack] = useState<StudioBlock[][]>([]);

  const [newSlug, setNewSlug] = useState("");
  const [newTitleEn, setNewTitleEn] = useState("");
  const [newTitleAr, setNewTitleAr] = useState("");
  const [newPageType, setNewPageType] = useState<StudioPage["pageType"]>("landing");

  const selectedBlock = useMemo(
    () => activePage?.draftBlocks.find((b) => b.id === selectedBlockId) || null,
    [activePage, selectedBlockId],
  );

  const mutateActivePage = useCallback(
    (updater: (page: StudioPage) => StudioPage, recordUndo = false) => {
      if (!activePage) return;
      if (recordUndo) {
        setUndoStack((prev) => [...prev.slice(-19), activePage.draftBlocks]);
        setRedoStack([]);
      }
      const nextPages = pages.map((p) => (p.id === activePage.id ? updater(p) : p));
      onPagesChange(nextPages);
      setDirty(true);
    },
    [activePage, pages, onPagesChange],
  );

  const handleUndo = useCallback(() => {
    if (!activePage || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, activePage.draftBlocks]);
    onPagesChange(pages.map((p) => (p.id === activePage.id ? { ...p, draftBlocks: previous } : p)));
    setDirty(true);
  }, [activePage, undoStack, pages, onPagesChange]);

  const handleRedo = useCallback(() => {
    if (!activePage || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, activePage.draftBlocks]);
    onPagesChange(pages.map((p) => (p.id === activePage.id ? { ...p, draftBlocks: next } : p)));
    setDirty(true);
  }, [activePage, redoStack, pages, onPagesChange]);

  const handleSaveDraft = useCallback(async () => {
    if (!activePage) return;
    setSaving(true);
    try {
      const saved = await studioApi.updatePage(storeId, activePage.id, {
        titleEn: activePage.titleEn,
        titleAr: activePage.titleAr,
        draftBlocks: activePage.draftBlocks,
        themeTokens: activePage.themeTokens,
        seo: activePage.seo,
      });
      onPagesChange(pages.map((p) => (p.id === saved.id ? saved : p)));
      setDirty(false);
      onNotify(t.ui.draftSaved, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save draft", "err");
    } finally {
      setSaving(false);
    }
  }, [activePage, storeId, pages, onPagesChange, onNotify, t.ui.draftSaved]);

  // Keyboard shortcuts: Ctrl/Cmd+S, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === "s") {
        e.preventDefault();
        handleSaveDraft();
      } else if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSaveDraft, handleUndo, handleRedo]);

  const addBlock = (type: StudioBlockType) => {
    const template = BLOCK_CATALOG.find((c) => c.type === type);
    if (!template || !activePage) return;
    const newBlock: StudioBlock = {
      id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      label: isAr ? template.labelAr : template.labelEn,
      visible: true,
      props: { ...template.defaultProps },
      style: {
        paddingY: type === "announcement_bar" ? "sm" : "lg",
        background: type === "announcement_bar" ? "accent" : "canvas",
        maxWidth: "xl",
        align: "start",
      },
      dataBinding: template.defaultBinding ? { ...template.defaultBinding } : { source: "none" },
    };
    mutateActivePage((p) => ({ ...p, draftBlocks: [...p.draftBlocks, newBlock] }), true);
    setSelectedBlockId(newBlock.id);
    setInspectorTab("block");
    setShowAddPicker(false);
  };

  const insertSavedTemplate = (tpl: StudioTemplate) => {
    if (!activePage) return;
    const cloned = tpl.blocks.map((b) => ({
      ...JSON.parse(JSON.stringify(b)),
      id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    }));
    mutateActivePage((p) => ({ ...p, draftBlocks: [...p.draftBlocks, ...cloned] }), true);
    if (cloned[0]) setSelectedBlockId(cloned[0].id);
    setShowAddPicker(false);
  };

  const saveSelectedAsTemplate = async () => {
    if (!selectedBlock) return;
    try {
      const created = await studioApi.createTemplate(storeId, {
        kind: "section",
        nameEn: selectedBlock.label,
        nameAr: selectedBlock.label,
        category: selectedBlock.type,
        blocks: [selectedBlock],
      });
      onTemplatesChange?.([created, ...templates]);
      onNotify(isAr ? "تم حفظ القسم كقالب قابل لإعادة الاستخدام" : "Section saved as reusable template.", "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save template", "err");
    }
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    if (!activePage) return;
    const idx = activePage.draftBlocks.findIndex((b) => b.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= activePage.draftBlocks.length) return;
    mutateActivePage((p) => {
      const next = [...p.draftBlocks];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...p, draftBlocks: next };
    }, true);
  };

  const reorderBlocks = (fromId: string, toId: string) => {
    if (!activePage || fromId === toId) return;
    const fromIdx = activePage.draftBlocks.findIndex((b) => b.id === fromId);
    const toIdx = activePage.draftBlocks.findIndex((b) => b.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    mutateActivePage((p) => {
      const next = [...p.draftBlocks];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...p, draftBlocks: next };
    }, true);
  };

  const duplicateBlock = (id: string) => {
    if (!activePage) return;
    const idx = activePage.draftBlocks.findIndex((b) => b.id === id);
    if (idx < 0) return;
    const orig = activePage.draftBlocks[idx];
    const copy: StudioBlock = {
      ...JSON.parse(JSON.stringify(orig)),
      id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: `${orig.label} (Copy)`,
      locked: false,
    };
    mutateActivePage((p) => {
      const next = [...p.draftBlocks];
      next.splice(idx + 1, 0, copy);
      return { ...p, draftBlocks: next };
    }, true);
    setSelectedBlockId(copy.id);
  };

  const toggleBlockVisibility = (id: string) => {
    mutateActivePage(
      (p) => ({
        ...p,
        draftBlocks: p.draftBlocks.map((b) => (b.id === id ? { ...b, visible: !b.visible } : b)),
      }),
      true,
    );
  };

  const toggleBlockLock = (id: string) => {
    mutateActivePage(
      (p) => ({
        ...p,
        draftBlocks: p.draftBlocks.map((b) => (b.id === id ? { ...b, locked: !b.locked } : b)),
      }),
      true,
    );
  };

  const deleteBlock = (id: string) => {
    mutateActivePage(
      (p) => ({ ...p, draftBlocks: p.draftBlocks.filter((b) => b.id !== id) }),
      true,
    );
    if (selectedBlockId === id) setSelectedBlockId(null);
  };

  const updateSelectedBlock = (updater: (b: StudioBlock) => StudioBlock) => {
    if (!selectedBlock) return;
    mutateActivePage((p) => ({
      ...p,
      draftBlocks: p.draftBlocks.map((b) => (b.id === selectedBlock.id ? updater(b) : b)),
    }));
  };

  const updateThemeToken = <K extends keyof StudioThemeTokens>(key: K, value: StudioThemeTokens[K]) => {
    mutateActivePage((p) => ({
      ...p,
      themeTokens: { ...p.themeTokens, [key]: value },
    }));
  };

  const handlePublish = async () => {
    if (!activePage || !canPublish) return;
    setPublishing(true);
    try {
      await studioApi.updatePage(storeId, activePage.id, {
        titleEn: activePage.titleEn,
        titleAr: activePage.titleAr,
        draftBlocks: activePage.draftBlocks,
        themeTokens: activePage.themeTokens,
        seo: activePage.seo,
      });
      const res = await studioApi.publishPage(storeId, activePage.id);
      onPagesChange(pages.map((p) => (p.id === res.page.id ? res.page : p)));
      setDirty(false);
      onNotify(t.ui.publishSuccess, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Publish failed", "err");
    } finally {
      setPublishing(false);
    }
  };

  const handleDuplicatePage = async (page: StudioPage) => {
    const newCopySlug = `${page.slug}-${Date.now().toString(36).slice(-4)}`;
    try {
      const copy = await studioApi.duplicatePage(storeId, page.id, {
        slug: newCopySlug,
        titleEn: `${page.titleEn} (Copy)`,
        titleAr: `${page.titleAr} (نسخة)`,
      });
      onPagesChange([...pages, copy]);
      setActivePageId(copy.id);
      onNotify(isAr ? "تم نسخ الصفحة بنجاح" : "Page duplicated.", "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Duplicate failed", "err");
    }
  };

  const openRevisionsDrawer = async () => {
    if (!activePage) return;
    setShowRevisions(true);
    try {
      const list = await studioApi.listRevisions(storeId, activePage.id);
      setRevisions(list);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to load revisions", "err");
    }
  };

  const handleRollback = async (revisionId: string) => {
    if (!activePage) return;
    try {
      const restored = await studioApi.rollbackRevision(storeId, activePage.id, revisionId);
      onPagesChange(pages.map((p) => (p.id === restored.id ? restored : p)));
      setShowRevisions(false);
      setDirty(false);
      onNotify(t.ui.rollbackSuccess, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Rollback failed", "err");
    }
  };

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlug.trim() || !newTitleEn.trim()) return;
    try {
      const created = await studioApi.createPage(storeId, {
        slug: newSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-"),
        titleEn: newTitleEn.trim(),
        titleAr: newTitleAr.trim() || newTitleEn.trim(),
        pageType: newPageType,
      });
      onPagesChange([...pages, created]);
      setActivePageId(created.id);
      setSelectedBlockId(null);
      setShowNewPageModal(false);
      setNewSlug("");
      setNewTitleEn("");
      setNewTitleAr("");
      onNotify(t.ui.pageCreated, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to create page", "err");
    }
  };

  const handleDeletePage = async (pageId: string) => {
    try {
      await studioApi.deletePage(storeId, pageId);
      const remaining = pages.filter((p) => p.id !== pageId);
      onPagesChange(remaining);
      if (activePageId === pageId) setActivePageId(remaining[0]?.id || "");
      onNotify(t.ui.pageDeleted, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete page", "err");
    }
  };

  const handleUploadBlockImage = async (propKey: string, file: File) => {
    setUploadingImage(true);
    try {
      const uploaded = await studioApi.uploadMedia(storeId, file);
      updateSelectedBlock((b) => ({
        ...b,
        props: { ...b.props, [propKey]: uploaded.publicUrl },
      }));
      onNotify(isAr ? "تم رفع الصورة وربطها بالقسم" : "Image uploaded and applied.", "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Image upload failed", "err");
    } finally {
      setUploadingImage(false);
    }
  };

  if (!activePage) return null;

  const storeKey = storeSubdomain || storeId;
  const previewStoreUrl =
    activePage.status === "PUBLISHED" && activePage.slug !== "home"
      ? `/store/${encodeURIComponent(storeKey)}/pages/${encodeURIComponent(activePage.slug)}`
      : `/store/${encodeURIComponent(storeKey)}`;

  return (
    <div className="flex h-[calc(100vh-112px)] min-h-[660px] overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
      {/* LEFT PANE: Pages & Drag-and-Drop Layers */}
      <aside className="flex w-72 shrink-0 flex-col border-e border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-3.5 py-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
            {t.ui.pages}
          </span>
          <button
            type="button"
            onClick={() => setShowNewPageModal(true)}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-2 py-1 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            {t.ui.newPage}
          </button>
        </div>

        <div className="max-h-40 space-y-1 overflow-y-auto border-b border-[var(--color-border)] p-2">
          {pages.map((p) => (
            <div
              key={p.id}
              onClick={() => {
                setActivePageId(p.id);
                setSelectedBlockId(p.draftBlocks[0]?.id || null);
                setUndoStack([]);
                setRedoStack([]);
              }}
              className={`group flex cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                p.id === activePage.id
                  ? "bg-[var(--color-accent)]/15 font-semibold text-[var(--color-accent)]"
                  : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              <div className="min-w-0">
                <div className="truncate">{isAr ? p.titleAr : p.titleEn}</div>
                <div className="truncate text-[10px] opacity-65" dir="ltr">
                  /{p.slug}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                    p.status === "PUBLISHED"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-amber-500/15 text-amber-400"
                  }`}
                >
                  {p.status === "PUBLISHED" ? `v${p.publishedVersion}` : t.draft}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDuplicatePage(p);
                  }}
                  className="hidden rounded p-0.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] group-hover:inline-flex"
                  title="Duplicate page"
                >
                  <Copy className="h-3 w-3" />
                </button>
                {p.slug !== "home" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeletePage(p.id);
                    }}
                    className="hidden rounded p-0.5 text-rose-400 hover:bg-rose-500/15 group-hover:inline-flex"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Layers Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
            <Layers className="h-3.5 w-3.5" />
            {t.ui.layers} ({activePage.draftBlocks.length})
          </span>
          <button
            type="button"
            onClick={() => setShowAddPicker((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md bg-[var(--color-accent)] px-2 py-1 text-[11px] font-semibold text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.ui.addSection}
          </button>
        </div>

        {/* Categorized 20-Block Library + Saved Templates */}
        {showAddPicker && (
          <div className="mx-2 mb-2 flex max-h-72 flex-col overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)]">
            <div className="flex gap-1 overflow-x-auto border-b border-[var(--color-border)] p-1.5 text-[10px]">
              {(["all", "ecommerce", "marketing", "content", "navigation", "templates"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPickerCategory(cat)}
                  className={`shrink-0 rounded px-2 py-1 font-semibold capitalize ${
                    pickerCategory === cat
                      ? "bg-[var(--color-accent)] text-white"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto p-2">
              {installedExtensions.length > 0 && pickerCategory === "all" && (
                <div className="mb-2 border-b border-[var(--color-border-subtle)] pb-2 space-y-1">
                  <div className="px-2 text-[10px] font-bold uppercase text-[var(--color-accent)]">
                    {isAr ? "إضافات المتجر المثبتة" : "Installed Marketplace Extensions"}
                  </div>
                  {installedExtensions.map((ext) => (
                    <button
                      key={ext.installationId}
                      type="button"
                      onClick={() => {
                        const newBlock: StudioBlock = {
                          id: `ext_${Date.now().toString(36)}`,
                          type: "third_party_extension",
                          label: isAr ? ext.manifest.nameAr : ext.manifest.nameEn,
                          visible: true,
                          props: {
                            ...ext.manifest.defaultProps,
                            extensionKey: ext.manifest.extensionKey,
                            appId: ext.appId,
                            developerName: ext.developerName,
                            renderPreset: ext.manifest.renderPreset,
                          },
                          dataBinding: ext.manifest.supportsDataBinding
                            ? { source: "products", limit: 4, sortBy: "newest" }
                            : { source: "none" },
                        };
                        mutateActivePage(
                          (p) => ({ ...p, draftBlocks: [...p.draftBlocks, newBlock] }),
                          true,
                        );
                        setSelectedBlockId(newBlock.id);
                        setShowAddPicker(false);
                        setDirty(true);
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-start text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
                    >
                      <span className="truncate">
                        {isAr ? ext.manifest.nameAr : ext.manifest.nameEn}
                        <span className="ms-1 text-[10px] opacity-60">({ext.developerName})</span>
                      </span>
                      <Plus className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                    </button>
                  ))}
                </div>
              )}
              {pickerCategory === "templates" ? (
                templates.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-[var(--color-text-secondary)]">
                    {isAr ? "لا توجد قوالب محفوظة بعد" : "No saved section templates yet."}
                  </p>
                ) : (
                  templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => insertSavedTemplate(tpl)}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-start text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
                    >
                      <span>{isAr ? tpl.nameAr : tpl.nameEn}</span>
                      <Plus className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                    </button>
                  ))
                )
              ) : (
                BLOCK_CATALOG.filter((b) => pickerCategory === "all" || b.category === pickerCategory).map(
                  (item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => addBlock(item.type)}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-start text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
                    >
                      <span>{isAr ? item.labelAr : item.labelEn}</span>
                      <Plus className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                    </button>
                  ),
                )
              )}
            </div>
          </div>
        )}

        {/* Drag-and-Drop Outline List */}
        <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
          {activePage.draftBlocks.map((blk) => (
            <div
              key={blk.id}
              draggable={!blk.locked}
              onDragStart={() => setDragOutlineId(blk.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragOutlineId && dragOutlineId !== blk.id) {
                  reorderBlocks(dragOutlineId, blk.id);
                }
                setDragOutlineId(null);
              }}
              onDragEnd={() => setDragOutlineId(null)}
              onClick={() => {
                setSelectedBlockId(blk.id);
                setInspectorTab("block");
              }}
              className={`flex cursor-pointer items-center justify-between rounded-md border px-2 py-2 text-xs transition-colors ${
                selectedBlockId === blk.id
                  ? "border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-text-primary)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              }`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab opacity-50" />
                <div className="min-w-0">
                  <div className="truncate font-medium">{blk.label}</div>
                  <div className="truncate text-[10px] opacity-60">{blk.type}</div>
                </div>
              </div>
              <div className="flex items-center gap-0.5">
                {blk.locked && <Lock className="h-3 w-3 text-amber-400" />}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleBlockVisibility(blk.id);
                  }}
                  className="rounded p-1 hover:bg-[var(--color-surface-hover)]"
                >
                  {blk.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 opacity-50" />}
                </button>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* CENTER PANE: Toolbar + Zoomable Responsive Live Canvas */}
      <section className="flex min-w-0 flex-1 flex-col bg-[var(--color-canvas)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5">
          <div className="flex items-center gap-1">
            {(
              [
                ["desktop", Monitor, t.ui.viewportDesktop],
                ["tablet", Tablet, t.ui.viewportTablet],
                ["mobile", Smartphone, t.ui.viewportMobile],
              ] as const
            ).map(([vp, Icon, title]) => (
              <button
                key={vp}
                type="button"
                onClick={() => setViewport(vp)}
                className={`rounded-md p-1.5 ${
                  viewport === vp
                    ? "bg-[var(--color-accent)]/15 text-[var(--color-accent)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                }`}
                title={title}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}

            <div className="mx-1 h-4 w-px bg-[var(--color-border)]" />

            <button
              type="button"
              onClick={() => setZoom((z) => (z === 125 ? 100 : 75))}
              className="rounded-md p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              title="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-9 text-center font-mono text-[11px] tabular-nums text-[var(--color-text-secondary)]">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => (z === 75 ? 100 : 125))}
              className="rounded-md p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              title="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1 h-4 w-px bg-[var(--color-border)]" />

            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              className="rounded-md p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-30"
              title={`${t.undo} (Ctrl+Z)`}
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              className="rounded-md p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-30"
              title={`${t.redo} (Ctrl+Shift+Z)`}
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={previewStoreUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{isAr ? "معاينة المتجر" : "Preview Store"}</span>
            </a>
            <button
              type="button"
              onClick={openRevisionsDrawer}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
            >
              <History className="h-3.5 w-3.5" />
              {t.revisions}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
            >
              {saving ? (
                <Clock className="h-3.5 w-3.5 animate-spin" />
              ) : dirty ? (
                <Save className="h-3.5 w-3.5" />
              ) : (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              )}
              {saving ? t.saving : dirty ? t.saveDraft : t.saved}
            </button>
            {canPublish && (
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublish}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Rocket className="h-3.5 w-3.5" />
                {publishing ? t.publishing : t.publishLive}
              </button>
            )}
          </div>
        </div>

        {/* Live Interactive Canvas */}
        <div className="flex-1 overflow-auto p-5">
          <div
            style={{
              transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
              transformOrigin: "top center",
            }}
            className={`mx-auto min-h-full overflow-hidden rounded-xl border border-[var(--color-border)] shadow-xl transition-all ${
              viewport === "mobile"
                ? "max-w-[390px]"
                : viewport === "tablet"
                  ? "max-w-[768px]"
                  : "w-full"
            }`}
          >
            {activePage.draftBlocks.length === 0 ? (
              <div className="flex h-96 flex-col items-center justify-center gap-3 p-8 text-center">
                <Layers className="h-10 w-10 text-[var(--color-text-secondary)] opacity-50" />
                <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                  {t.ui.emptyCanvasTitle}
                </h3>
                <p className="max-w-sm text-xs text-[var(--color-text-secondary)]">
                  {t.ui.emptyCanvasDesc}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddPicker(true)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t.ui.addSection}
                </button>
              </div>
            ) : (
              <StudioBlockRenderer
                blocks={activePage.draftBlocks}
                themeTokens={activePage.themeTokens}
                locale={locale}
                storeName={storeName}
                storeSlug={storeSubdomain}
                currency={currency}
                viewport={viewport}
                editable
                selectedBlockId={selectedBlockId}
                schemas={schemas}
                liveProducts={liveProducts}
                liveCategories={liveCategories}
                schemaRecordsMap={schemaRecordsMap}
                onSelectBlock={(id) => {
                  setSelectedBlockId(id);
                  setInspectorTab("block");
                }}
                onMoveBlock={moveBlock}
                onReorderBlocks={reorderBlocks}
                onDuplicateBlock={duplicateBlock}
                onToggleBlockVisibility={toggleBlockVisibility}
                onToggleBlockLock={toggleBlockLock}
                onDeleteBlock={deleteBlock}
              />
            )}
          </div>
        </div>
      </section>

      {/* RIGHT PANE: Block Inspector / Theme System / Page SEO */}
      <aside className="flex w-80 shrink-0 flex-col border-s border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="grid grid-cols-3 border-b border-[var(--color-border)]">
          <button
            type="button"
            onClick={() => setInspectorTab("block")}
            className={`flex items-center justify-center gap-1 py-3 text-[11px] font-semibold transition-colors ${
              inspectorTab === "block"
                ? "border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]"
                : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            {t.ui.inspector}
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab("theme")}
            className={`flex items-center justify-center gap-1 py-3 text-[11px] font-semibold transition-colors ${
              inspectorTab === "theme"
                ? "border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]"
                : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            {isAr ? "الهوية" : "Theme"}
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab("seo")}
            className={`flex items-center justify-center gap-1 py-3 text-[11px] font-semibold transition-colors ${
              inspectorTab === "seo"
                ? "border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]"
                : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            SEO
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
          {inspectorTab === "block" ? (
            selectedBlock ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={selectedBlock.label}
                    onChange={(e) => updateSelectedBlock((b) => ({ ...b, label: e.target.value }))}
                    className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text-primary)]"
                  />
                  <button
                    type="button"
                    onClick={saveSelectedAsTemplate}
                    title={isAr ? "حفظ كقالب" : "Save as reusable template"}
                    className="rounded-md border border-[var(--color-border)] p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-accent)]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBlockLock(selectedBlock.id)}
                    title={selectedBlock.locked ? "Unlock" : "Lock"}
                    className="rounded-md border border-[var(--color-border)] p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                  >
                    {selectedBlock.locked ? (
                      <Lock className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Dynamic Props Editor with Real Media Upload for Image URLs */}
                <div className="space-y-3 border-t border-[var(--color-border)] pt-3">
                  <div className="font-semibold text-[var(--color-text-secondary)]">
                    {t.ui.blockContent}
                  </div>
                  {Object.entries(selectedBlock.props).map(([key, val]) => (
                    <div key={key} className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--color-text-secondary)]">
                        {key}
                      </label>
                      {key.toLowerCase().includes("image") ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={String(val ?? "")}
                            placeholder="https://... or upload below"
                            onChange={(e) =>
                              updateSelectedBlock((b) => ({
                                ...b,
                                props: { ...b.props, [key]: e.target.value },
                              }))
                            }
                            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                          />
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]">
                            <Upload className="h-3 w-3" />
                            <span>{uploadingImage ? "Uploading..." : isAr ? "رفع صورة" : "Upload Image"}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadBlockImage(key, file);
                              }}
                            />
                          </label>
                        </div>
                      ) : typeof val === "number" ? (
                        <input
                          type="number"
                          value={val}
                          onChange={(e) =>
                            updateSelectedBlock((b) => ({
                              ...b,
                              props: { ...b.props, [key]: Number(e.target.value) },
                            }))
                          }
                          className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                        />
                      ) : typeof val === "boolean" ? (
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={val}
                            onChange={(e) =>
                              updateSelectedBlock((b) => ({
                                ...b,
                                props: { ...b.props, [key]: e.target.checked },
                              }))
                            }
                          />
                          <span>{key}</span>
                        </label>
                      ) : String(val).length > 55 || key.toLowerCase().includes("subtitle") || key.toLowerCase().includes("body") ? (
                        <textarea
                          rows={3}
                          value={String(val ?? "")}
                          dir={key.endsWith("Ar") ? "rtl" : "ltr"}
                          onChange={(e) =>
                            updateSelectedBlock((b) => ({
                              ...b,
                              props: { ...b.props, [key]: e.target.value },
                            }))
                          }
                          className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                        />
                      ) : (
                        <input
                          type="text"
                          value={String(val ?? "")}
                          dir={key.endsWith("Ar") ? "rtl" : "ltr"}
                          onChange={(e) =>
                            updateSelectedBlock((b) => ({
                              ...b,
                              props: { ...b.props, [key]: e.target.value },
                            }))
                          }
                          className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                        />
                      )}
                    </div>
                  ))}
                </div>

                {/* Style & Responsive Device Visibility */}
                <div className="space-y-3 border-t border-[var(--color-border)] pt-3">
                  <div className="font-semibold text-[var(--color-text-secondary)]">
                    {t.ui.blockStyle}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">
                        Padding
                      </label>
                      <select
                        value={selectedBlock.style?.paddingY || "md"}
                        onChange={(e) =>
                          updateSelectedBlock((b) => ({
                            ...b,
                            style: { ...b.style, paddingY: e.target.value as any },
                          }))
                        }
                        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
                      >
                        <option value="none">None</option>
                        <option value="sm">Small</option>
                        <option value="md">Medium</option>
                        <option value="lg">Large</option>
                        <option value="xl">Extra Large</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">
                        Background
                      </label>
                      <select
                        value={selectedBlock.style?.background || "canvas"}
                        onChange={(e) =>
                          updateSelectedBlock((b) => ({
                            ...b,
                            style: { ...b.style, background: e.target.value as any },
                          }))
                        }
                        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
                      >
                        <option value="canvas">Canvas</option>
                        <option value="surface">Surface</option>
                        <option value="accent">Accent</option>
                        <option value="dark">Deep Dark</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                      {isAr ? "إخفاء على الأجهزة" : "Hide on Devices"}
                    </div>
                    <div className="flex gap-3 text-[11px]">
                      {(
                        [
                          ["hideOnDesktop", "Desktop"],
                          ["hideOnTablet", "Tablet"],
                          ["hideOnMobile", "Mobile"],
                        ] as const
                      ).map(([k, lbl]) => (
                        <label key={k} className="inline-flex items-center gap-1 text-[var(--color-text-secondary)]">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedBlock.style?.[k])}
                            onChange={(e) =>
                              updateSelectedBlock((b) => ({
                                ...b,
                                style: { ...b.style, [k]: e.target.checked },
                              }))
                            }
                          />
                          {lbl}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Dynamic Data Binding */}
                <div className="space-y-3 border-t border-[var(--color-border)] pt-3">
                  <div className="font-semibold text-[var(--color-text-secondary)]">
                    {t.ui.dataBinding}
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">
                      {t.ui.bindSource}
                    </label>
                    <select
                      value={selectedBlock.dataBinding?.source || "none"}
                      onChange={(e) =>
                        updateSelectedBlock((b) => ({
                          ...b,
                          dataBinding: { ...b.dataBinding, source: e.target.value as any },
                        }))
                      }
                      className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
                    >
                      <option value="none">Static</option>
                      <option value="products">Store Products (Live)</option>
                      <option value="categories">Store Categories (Live)</option>
                      <option value="custom_schema">Custom Data Schema (Live)</option>
                    </select>
                  </div>
                  {selectedBlock.dataBinding?.source === "products" && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">Sort</label>
                        <select
                          value={selectedBlock.dataBinding.sortBy || "newest"}
                          onChange={(e) =>
                            updateSelectedBlock((b) => ({
                              ...b,
                              dataBinding: { ...b.dataBinding!, sortBy: e.target.value as any },
                            }))
                          }
                          className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
                        >
                          <option value="newest">Newest</option>
                          <option value="featured">Featured</option>
                          <option value="price_asc">Price ↑</option>
                          <option value="price_desc">Price ↓</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">{t.ui.bindLimit}</label>
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={selectedBlock.dataBinding.limit || 8}
                          onChange={(e) =>
                            updateSelectedBlock((b) => ({
                              ...b,
                              dataBinding: { ...b.dataBinding!, limit: Number(e.target.value) },
                            }))
                          }
                          className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
                        />
                      </div>
                    </div>
                  )}
                  {selectedBlock.dataBinding?.source === "custom_schema" && (
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">
                        {t.ui.bindSchema}
                      </label>
                      <select
                        value={selectedBlock.dataBinding?.schemaSlug || ""}
                        onChange={(e) =>
                          updateSelectedBlock((b) => ({
                            ...b,
                            dataBinding: {
                              ...b.dataBinding,
                              source: "custom_schema",
                              schemaSlug: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
                      >
                        <option value="">-- Select Schema --</option>
                        {schemas.map((s) => (
                          <option key={s.id} value={s.slug}>
                            {isAr ? s.nameAr : s.nameEn} ({s.slug})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="py-12 text-center text-xs text-[var(--color-text-secondary)]">
                {t.ui.selectBlockHint}
              </p>
            )
          ) : inspectorTab === "theme" ? (
            /* Theme Presets + Tokens */
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="font-semibold text-[var(--color-text-secondary)]">
                  {isAr ? "قوالب الهوية الجاهزة" : "Theme Presets"}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        mutateActivePage((p) => ({ ...p, themeTokens: { ...preset.tokens } }))
                      }
                      className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-2 text-start text-[11px] font-medium hover:border-[var(--color-accent)]"
                    >
                      <span
                        style={{ backgroundColor: preset.tokens.primaryColor }}
                        className="h-4 w-4 shrink-0 rounded-full border border-white/20"
                      />
                      <span className="truncate">{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {(
                [
                  ["primaryColor", t.ui.primaryColor],
                  ["accentColor", t.ui.accentColor],
                  ["canvasColor", t.ui.canvasColor],
                  ["surfaceColor", t.ui.surfaceColor],
                  ["textColor", t.ui.textColor],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span className="text-[var(--color-text-secondary)]">{label}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={activePage.themeTokens[key]}
                      onChange={(e) => updateThemeToken(key, e.target.value)}
                      className="h-7 w-9 cursor-pointer rounded border border-[var(--color-border)] bg-transparent"
                    />
                    <span className="w-16 font-mono text-[11px] text-[var(--color-text-secondary)]" dir="ltr">
                      {activePage.themeTokens[key]}
                    </span>
                  </div>
                </div>
              ))}

              <div className="space-y-2 border-t border-[var(--color-border)] pt-3">
                <label className="block text-[var(--color-text-secondary)]">{t.ui.cornerRadius}</label>
                <select
                  value={activePage.themeTokens.radius}
                  onChange={(e) => updateThemeToken("radius", e.target.value as any)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                >
                  <option value="none">Sharp (0px)</option>
                  <option value="sm">Subtle (4px)</option>
                  <option value="md">Balanced (10px)</option>
                  <option value="lg">Soft (16px)</option>
                  <option value="full">Pill (24px)</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-[var(--color-text-secondary)]">{t.ui.headerStyle}</label>
                <select
                  value={activePage.themeTokens.headerStyle}
                  onChange={(e) => updateThemeToken("headerStyle", e.target.value as any)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                >
                  <option value="split">Split Navigation</option>
                  <option value="centered">Centered Editorial</option>
                  <option value="minimal">Minimal Commerce</option>
                </select>
              </div>
            </div>
          ) : (
            /* Page SEO Metadata Editor */
            <div className="space-y-3">
              <div className="font-semibold text-[var(--color-text-secondary)]">
                {isAr ? "إعدادات محركات البحث والمشاركة (SEO)" : "Search & Social Metadata"}
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">Meta Title (EN)</label>
                <input
                  type="text"
                  value={activePage.seo?.metaTitleEn || ""}
                  onChange={(e) =>
                    mutateActivePage((p) => ({
                      ...p,
                      seo: { ...(p.seo || {}), metaTitleEn: e.target.value },
                    }))
                  }
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">Meta Title (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={activePage.seo?.metaTitleAr || ""}
                  onChange={(e) =>
                    mutateActivePage((p) => ({
                      ...p,
                      seo: { ...(p.seo || {}), metaTitleAr: e.target.value },
                    }))
                  }
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">Meta Description (EN)</label>
                <textarea
                  rows={3}
                  value={activePage.seo?.metaDescriptionEn || ""}
                  onChange={(e) =>
                    mutateActivePage((p) => ({
                      ...p,
                      seo: { ...(p.seo || {}), metaDescriptionEn: e.target.value },
                    }))
                  }
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">Open Graph Image URL</label>
                <input
                  type="text"
                  dir="ltr"
                  value={activePage.seo?.ogImage || ""}
                  onChange={(e) =>
                    mutateActivePage((p) => ({
                      ...p,
                      seo: { ...(p.seo || {}), ogImage: e.target.value },
                    }))
                  }
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--color-text-secondary)]">
                <input
                  type="checkbox"
                  checked={Boolean(activePage.seo?.noIndex)}
                  onChange={(e) =>
                    mutateActivePage((p) => ({
                      ...p,
                      seo: { ...(p.seo || {}), noIndex: e.target.checked },
                    }))
                  }
                />
                {isAr ? "منع فهرسة محركات البحث (noindex)" : "Hide from search engines (noindex)"}
              </label>
            </div>
          )}
        </div>
      </aside>

      {/* New Page Modal */}
      {showNewPageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleCreatePage}
            className="w-full max-w-md space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">{t.ui.newPage}</h3>
              <button type="button" onClick={() => setShowNewPageModal(false)}>
                <X className="h-4 w-4 text-[var(--color-text-secondary)]" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <select
                value={newPageType}
                onChange={(e) => setNewPageType(e.target.value as StudioPage["pageType"])}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
              >
                <option value="landing">Campaign / Landing Page</option>
                <option value="about">About Us Page</option>
                <option value="contact">Contact Page</option>
                <option value="faq">FAQ Page</option>
                <option value="custom">Custom Page</option>
              </select>
              <input
                required
                placeholder={t.ui.slugPlaceholder}
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                dir="ltr"
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
              />
              <input
                required
                placeholder={t.ui.titleEnPlaceholder}
                value={newTitleEn}
                onChange={(e) => setNewTitleEn(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
              />
              <input
                placeholder={t.ui.titleArPlaceholder}
                value={newTitleAr}
                onChange={(e) => setNewTitleAr(e.target.value)}
                dir="rtl"
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewPageModal(false)}
                className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs text-[var(--color-text-secondary)]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="rounded-md bg-[var(--color-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                {t.create}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Revisions Drawer */}
      {showRevisions && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/55">
          <div className="flex h-full w-full max-w-md flex-col border-s border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                {t.revisions} — /{activePage.slug}
              </h3>
              <button type="button" onClick={() => setShowRevisions(false)}>
                <X className="h-4 w-4 text-[var(--color-text-secondary)]" />
              </button>
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto py-4">
              {revisions.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--color-text-secondary)]">
                  No published revisions yet.
                </p>
              ) : (
                revisions.map((rev) => (
                  <div
                    key={rev.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                        v{rev.version} · {rev.note || "Published"}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-secondary)]">
                        {new Date(rev.createdAt).toLocaleString()} · {rev.blocks.length} sections
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRollback(rev.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t.rollback}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
