"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useDash } from "@/lib/useDash";
import { apiClient, getAccessToken } from "@/lib/api-client";
import { validateImageUpload } from "@/lib/validation";
import { rtdb, auth } from "@/lib/firebase";
import { resolveRealStoreOwnerUid } from "@/lib/storeowner-service";
import { getApp } from "firebase/app";
import { onAuthStateChanged } from "firebase/auth";
import {
  getDatabase,
  ref as rtdbRef,
  get as rtdbGet,
  set as rtdbSet,
  update as rtdbUpdate,
} from "firebase/database";
import {
  inputCls,
  btnPrimary,
  btnGhost,
  btnIconDanger,
  eyebrow,
} from "./ui/styles";

import categoryTree from "@/data/categories.json";

const CATALOG_META = (categoryTree as any) || {};
const RTDB_URL: string =
  CATALOG_META?.defaults?.rtdbUrl ||
  "https://matager-egv01-default-rtdb.europe-west1.firebasedatabase.app";
const DEFAULT_STORE_OWNER_UID: string =
  CATALOG_META?.defaults?.storeOwnerUid || "A3ireYsqqIMJ5ORmeRxuWeg1EqM2";
const MAX_BUNDLES = Number(CATALOG_META?.defaults?.maxBundles) || 3;
const STORAGE_DRAFT_KEY = "matager_product_wizard_autosave";

const PRESET_COLORS: { name: string; hex: string }[] = Array.isArray(
  CATALOG_META?.defaults?.presetColors
)
  ? CATALOG_META.defaults.presetColors
  : [
    { name: "Black", hex: "#111827" },
    { name: "White", hex: "#F9FAFB" },
    { name: "Navy", hex: "#1E3A8A" },
    { name: "Red", hex: "#DC2626" },
    { name: "Green", hex: "#16A34A" },
  ];

const ORDERED_INTERVALS: Record<string, string[]> =
  CATALOG_META?.defaults?.orderedIntervals &&
    typeof CATALOG_META.defaults.orderedIntervals === "object"
    ? CATALOG_META.defaults.orderedIntervals
    : {
      clothingSizes: ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL"],
    };

type WizardStep = 1 | 2 | 3 | 4 | 5;

const getTargetDb = () => {
  try {
    const app = getApp();
    return getDatabase(app, RTDB_URL);
  } catch {
    return rtdb;
  }
};

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

type JsonInnerSubmain = string | { name?: string };
type JsonSubmain = {
  name: string;
  innersubmain?: JsonInnerSubmain[];
  valueSuggestions?: string[];
  defaultAttributeName?: string;
  intervalKey?: string;
};
type JsonCategory = {
  main: string;
  defaultAttributeName?: string;
  intervalKey?: string;
  attributeSuggestions?: string[];
  valueSuggestions?: string[];
  submain: JsonSubmain[];
};

const CATEGORY_TREE: JsonCategory[] = Array.isArray(CATALOG_META?.categories)
  ? CATALOG_META.categories
  : [];

const getCategoryNode = (main: string): JsonCategory | undefined =>
  CATEGORY_TREE.find((c) => c.main === main);

const getSubNode = (main: string, sub: string): JsonSubmain | undefined =>
  getCategoryNode(main)?.submain.find((s) => s.name === sub);

const getSubsFor = (main: string): string[] => {
  const found = getCategoryNode(main);
  return found ? found.submain.map((s) => s.name) : [];
};

const getInnerSubsFor = (main: string, sub: string): string[] => {
  const foundSub = getSubNode(main, sub);
  if (!foundSub?.innersubmain?.length) return [];
  return foundSub.innersubmain
    .map((item) => (typeof item === "string" ? item : item?.name || ""))
    .filter(Boolean);
};

const resolveSellingCategories = (route?: string): JsonCategory[] => {
  if (!route || !route.trim()) return CATEGORY_TREE;
  const q = route.toLowerCase().trim();
  const exact = CATEGORY_TREE.filter((c) => c.main.toLowerCase() === q);
  if (exact.length) return exact;
  const partial = CATEGORY_TREE.filter(
    (c) =>
      c.main.toLowerCase().includes(q) || q.includes(c.main.toLowerCase())
  );
  return partial.length ? partial : CATEGORY_TREE;
};

const getDefaultAttributeName = (
  baseCategory: string,
  subCategory?: string
): string => {
  const subNode = subCategory ? getSubNode(baseCategory, subCategory) : undefined;
  if (subNode?.defaultAttributeName) return subNode.defaultAttributeName;
  const catNode = getCategoryNode(baseCategory);
  if (catNode?.defaultAttributeName) return catNode.defaultAttributeName;
  return "Variant";
};

const getAttributeNameSuggestions = (
  baseCategory: string,
  subCategory: string
): string[] => {
  const catNode = getCategoryNode(baseCategory);
  const subs = getSubsFor(baseCategory);
  const inner = getInnerSubsFor(baseCategory, subCategory);
  const fromJson = Array.isArray(catNode?.attributeSuggestions)
    ? catNode.attributeSuggestions
    : [];
  return Array.from(new Set([...fromJson, ...inner, ...subs.slice(0, 4)]));
};

const getAttributeValueSuggestions = (
  baseCategory: string,
  subCategory: string
): string[] => {
  const catNode = getCategoryNode(baseCategory);
  const subNode = getSubNode(baseCategory, subCategory);
  const subs = getSubsFor(baseCategory);
  const inner = getInnerSubsFor(baseCategory, subCategory);
  const fromCat = Array.isArray(catNode?.valueSuggestions)
    ? catNode.valueSuggestions
    : [];
  const fromSub = Array.isArray(subNode?.valueSuggestions)
    ? subNode.valueSuggestions
    : [];
  return Array.from(new Set([...fromSub, ...fromCat, ...inner, ...subs]));
};

const resolveKnowledgeInterval = (
  baseCategory: string,
  subCategory: string,
  fromVal: string,
  toVal: string
): { sequence: string[]; display: string } => {
  const f = fromVal.trim();
  const t = toVal.trim();
  if (!f && !t) return { sequence: [], display: "" };
  if (f && !t) return { sequence: [f], display: f };
  if (!f && t) return { sequence: [t], display: t };

  const subNode = getSubNode(baseCategory, subCategory);
  const catNode = getCategoryNode(baseCategory);
  const intervalKey =
    subNode?.intervalKey ||
    catNode?.intervalKey ||
    (/clothing|fashion|apparel|tops|bottoms|leg wear/i.test(
      `${baseCategory} ${subCategory}`
    )
      ? "clothingSizes"
      : "");

  const list = intervalKey ? ORDERED_INTERVALS[intervalKey] || [] : [];
  if (list.length > 0) {
    const startIdx = list.findIndex(
      (item) => item.toLowerCase() === f.toLowerCase()
    );
    const endIdx = list.findIndex(
      (item) => item.toLowerCase() === t.toLowerCase()
    );
    if (startIdx !== -1 && endIdx !== -1) {
      const low = Math.min(startIdx, endIdx);
      const high = Math.max(startIdx, endIdx);
      const slice =
        startIdx <= endIdx
          ? list.slice(low, high + 1)
          : [...list.slice(low, high + 1)].reverse();
      return {
        sequence: slice,
        display: slice.join(" - "),
      };
    }
  }

  return {
    sequence: [f, t],
    display: `${f} - ${t}`,
  };
};

const formatNotesWithLeadingDash = (raw: string): string => {
  if (!raw) return "";
  const lines = raw.split(/\r?\n/);
  return lines
    .map((line, index) => {
      if (index === 0) {
        if (line.trim() === "") return "";
        return /^\s*-\s?/.test(line) ? line : `- ${line}`;
      }
      if (/^\s*-\s/.test(line)) return line;
      if (/^\s*-\s*$/.test(line)) return "- ";
      return `- ${line.replace(/^\s+/, "")}`;
    })
    .join("\n");
};

const sampleColorFromImageUrl = (
  url: string
): Promise<{ hex: string; label: string } | null> => {
  return new Promise((resolve) => {
    if (!url || typeof document === "undefined") {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count++;
        }
        if (!count) {
          resolve(null);
          return;
        }
        r = Math.round(r / count);
        g = Math.round(g / count);
        b = Math.round(b / count);
        const hex = `#${[r, g, b]
          .map((x) => x.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase()}`;

        let closestName = hex;
        let minDist = Infinity;
        for (const preset of PRESET_COLORS) {
          const pHex = preset.hex.replace("#", "");
          const pr = parseInt(pHex.slice(0, 2), 16);
          const pg = parseInt(pHex.slice(2, 4), 16);
          const pb = parseInt(pHex.slice(4, 6), 16);
          const dist = Math.hypot(r - pr, g - pg, b - pb);
          if (dist < minDist) {
            minDist = dist;
            closestName = preset.name;
          }
        }
        resolve({ hex, label: `${closestName} (${hex})` });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
};

export interface ProductVariant {
  id: string;
  attributeName: string;
  attribute: string;
  color: string;
  colorHex?: string;
  colorRefImage?: string;
  useCustomPrice?: boolean;
  price?: number | string;
  stockQty: number | string;
  mainImage?: string;
  imageUrls: string[];
  imageUrl?: string;
}

const migrateVariants = (
  vars: any[],
  baseCategory: string,
  subCategory: string,
  fallbackStock: number | string = 0
): ProductVariant[] => {
  const defaultName = getDefaultAttributeName(baseCategory, subCategory);
  return vars.map((v, i) => {
    const imgs: string[] = Array.isArray(v.imageUrls)
      ? v.imageUrls.filter((u: any) => typeof u === "string" && u.trim())
      : v.imageUrl
        ? [String(v.imageUrl)]
        : [];
    const mainImg = v.mainImage || imgs[0] || v.imageUrl || "";
    const hasPrice =
      v.price !== "" && v.price !== undefined && v.price !== null;
    return {
      id: v.id || `v_${i}_${Math.random().toString(36).slice(2, 6)}`,
      attributeName: v.attributeName || defaultName,
      attribute: v.attribute || "",
      color: v.color || "Black",
      colorHex: v.colorHex || "#0F172A",
      colorRefImage: v.colorRefImage || "",
      useCustomPrice: v.useCustomPrice ?? hasPrice,
      price: v.price ?? "",
      stockQty: v.stockQty ?? (i === 0 ? fallbackStock : 0),
      mainImage: mainImg,
      imageUrls: imgs,
      imageUrl: mainImg || imgs[0] || v.imageUrl || "",
    };
  });
};

export interface BundleTier {
  id: string;
  targetVariantId: string;
  qty: number | string;
  payAmount: number | string;
  freeShipping: boolean;
}

export interface ProductWizardData {
  id?: string;
  sku?: string;
  draftId?: string;
  isDraft?: boolean;
  name: string;
  brand: string;
  price: number | string;
  cost?: number | string;
  netProfit?: number;
  profitMarginPercent?: number;
  hidePrice?: boolean;
  askForPrice?: boolean;
  allowDropshipping?: boolean;
  isPublicCatalog?: boolean;
  stockQty: number;
  sellingChannel: "both" | "pos" | "storefront";
  baseCategory: string;
  subCategory: string;
  category?: string;
  currency?: string;
  image?: string;
  images: string[];
  variants: ProductVariant[];
  notes: string;
  freeDelivery: boolean;
  attachedManual?: string;
  bundlesEnabled: boolean;
  bundles: {
    id?: string;
    targetVariantId?: string;
    qty: number;
    payAmount: number;
    discountPercent: number;
    freeShipping: boolean;
  }[];
  promoCode: string;
  promoDiscountPercent: number;
  created_at?: string;
}

interface ProductWizardModalProps {
  initialData?: Partial<ProductWizardData>;
  targetUid?: string;
  storeOwnerUid?: string;
  sellingRoute?: string;
  posEnabled?: boolean;
  storefrontEnabled?: boolean;
  onClose: () => void;
  onSaved: (product: any) => Promise<void> | void;
}

type FieldKey = "name" | "price";

export const ProductWizardModal: React.FC<ProductWizardModalProps> = ({
  initialData,
  targetUid = DEFAULT_STORE_OWNER_UID,
  storeOwnerUid,
  sellingRoute,
  posEnabled = true,
  storefrontEnabled = true,
  onClose,
  onSaved,
}) => {
  const [authUid, setAuthUid] = useState<string>(() =>
    auth.currentUser && !auth.currentUser.isAnonymous ? auth.currentUser.uid : ""
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser && !firebaseUser.isAnonymous && firebaseUser.uid) {
        setAuthUid(firebaseUser.uid);
      } else {
        setAuthUid("");
      }
    });
    return () => unsub();
  }, []);

  const effectiveOwnerUid = useMemo(() => {
    return (
      resolveRealStoreOwnerUid(
        storeOwnerUid || targetUid,
        DEFAULT_STORE_OWNER_UID
      ) || DEFAULT_STORE_OWNER_UID
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUid, storeOwnerUid, targetUid]);

  const storageKey = `${STORAGE_DRAFT_KEY}_${effectiveOwnerUid}`;
  const { tr, isRtl } = useDash();

  const restoredSnapshot = useMemo(() => {
    if (initialData) return null;
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }, [initialData, storageKey]);

  const seed = initialData || restoredSnapshot?.data || {};

  const [step, setStep] = useState<WizardStep>(
    !initialData &&
      [1, 2, 3, 4, 5].includes(Number(restoredSnapshot?.step))
      ? (Number(restoredSnapshot.step) as WizardStep)
      : 1
  );
  const [restoredFromStorage, setRestoredFromStorage] = useState<boolean>(
    !initialData && !!restoredSnapshot?.data
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [draftStatusMsg, setDraftStatusMsg] = useState<string | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);
  const [collapsedVariants, setCollapsedVariants] = useState<
    Record<string, boolean>
  >({});
  const [openSuggestionMenu, setOpenSuggestionMenu] = useState<{
    variantId: string;
    field: "attrName" | "attrValue" | "rangeFrom" | "rangeTo";
  } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const variantCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [draftId, setDraftId] = useState<string>(
    seed?.draftId || `draft_${Date.now()}`
  );

  const [fieldErrors, setFieldErrors] = useState<Record<FieldKey, boolean>>({
    name: false,
    price: false,
  });

  const availableCategories = useMemo(
    () => resolveSellingCategories(sellingRoute),
    [sellingRoute]
  );
  const availableMains = useMemo(
    () => availableCategories.map((c) => c.main),
    [availableCategories]
  );

  const parsedLegacyCategory = useMemo(() => {
    const rawCat = typeof seed?.category === "string" ? seed.category : "";
    const parts = rawCat
      .split(">")
      .map((s: string) => s.trim())
      .filter(Boolean);
    return { base: parts[0] || "", sub: parts[1] || "" };
  }, [seed?.category]);

  // Step 1: Channel & Dropshipping
  const [sellingChannel, setSellingChannel] = useState<
    "both" | "pos" | "storefront"
  >(seed?.sellingChannel || "both");
  const [allowDropshipping, setAllowDropshipping] = useState<boolean>(
    Boolean(seed?.allowDropshipping ?? seed?.isPublicCatalog ?? false)
  );

  // Step 2: Name, Brand, Price, Cost, Hide/Show Price
  const [name, setName] = useState(seed?.name || "");
  const [brand, setBrand] = useState(seed?.brand || "");
  const [price, setPrice] = useState<number | string>(seed?.price ?? "");
  const [cost, setCost] = useState<number | string>(seed?.cost ?? "");
  const [hidePrice, setHidePrice] = useState<boolean>(!!seed?.hidePrice);
  const [askForPrice, setAskForPrice] = useState<boolean>(!!seed?.askForPrice);

  const profitStats = useMemo(() => {
    const p = Number(price) || 0;
    const c = Number(cost) || 0;
    const hasCost = cost !== "" && !Number.isNaN(c) && c >= 0;
    const hasPrice = !hidePrice && !askForPrice && p > 0;
    if (!hasPrice || !hasCost) {
      return { hasStats: false, netProfit: 0, marginPct: 0, isLoss: false };
    }
    const netProfit = p - c;
    const marginPct = p > 0 ? (netProfit / p) * 100 : 0;
    return {
      hasStats: true,
      netProfit: Math.round(netProfit * 100) / 100,
      marginPct: Math.round(marginPct * 10) / 10,
      isLoss: netProfit < 0,
    };
  }, [price, cost, hidePrice, askForPrice]);

  // Step 3: Media
  const [images, setImages] = useState<string[]>(() => {
    if (Array.isArray(seed?.images) && seed.images.length > 0) return seed.images;
    if (typeof seed?.image === "string" && seed.image.trim())
      return [seed.image.trim()];
    return [];
  });
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);

  // Step 4: Category & Variants
  const [baseCategory, setBaseCategory] = useState<string>(() => {
    const candidate = seed?.baseCategory || parsedLegacyCategory.base;
    if (candidate && availableMains.includes(candidate)) return candidate;
    return availableMains[0] || "";
  });

  const [subCategory, setSubCategory] = useState<string>(() => {
    const base =
      seed?.baseCategory || parsedLegacyCategory.base || availableMains[0] || "";
    const subs = getSubsFor(base);
    const candidateSub = seed?.subCategory || parsedLegacyCategory.sub;
    if (candidateSub && subs.includes(candidateSub)) return candidateSub;
    return subs[0] || "";
  });

  const [subCategories, setSubCategories] = useState<string[]>(() =>
    getSubsFor(
      seed?.baseCategory || parsedLegacyCategory.base || availableMains[0] || ""
    )
  );
  const [userSubs, setUserSubs] = useState<string[]>([]);
  const [isAddingSubCategory, setIsAddingSubCategory] = useState(false);
  const [newSubCategoryInput, setNewSubCategoryInput] = useState("");
  const [isSavingSubCategory, setIsSavingSubCategory] = useState(false);

  const [variants, setVariants] = useState<ProductVariant[]>(() => {
    const initBase =
      seed?.baseCategory || parsedLegacyCategory.base || availableMains[0] || "";
    const initSub =
      seed?.subCategory ||
      parsedLegacyCategory.sub ||
      getSubsFor(initBase)[0] ||
      "";
    if (seed?.variants && seed.variants.length) {
      return migrateVariants(
        seed.variants,
        initBase,
        initSub,
        seed?.stockQty ?? 0
      );
    }
    return [
      {
        id: "v1",
        attributeName: getDefaultAttributeName(initBase, initSub),
        attribute: "",
        color: "Black",
        colorHex: "#0F172A",
        colorRefImage: "",
        useCustomPrice: false,
        price: "",
        stockQty: seed?.stockQty ?? 1,
        mainImage: "",
        imageUrls: [],
        imageUrl: "",
      },
    ];
  });

  const [variantRangeMode, setVariantRangeMode] = useState<
    Record<string, { from: string; to: string }>
  >({});

  const totalStockQty = useMemo(() => {
    return variants.reduce((sum, v) => sum + (Number(v.stockQty) || 0), 0);
  }, [variants]);

  // Step 5: Extras
  const [notes, setNotes] = useState<string>(() =>
    formatNotesWithLeadingDash(seed?.notes || "")
  );
  const notesTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [freeDelivery, setFreeDelivery] = useState<boolean>(
    !!seed?.freeDelivery
  );
  const [attachedManual, setAttachedManual] = useState<string>(
    seed?.attachedManual || ""
  );

  const [bundlesEnabled, setBundlesEnabled] = useState<boolean>(
    !!seed?.bundlesEnabled
  );
  const [bundles, setBundles] = useState<BundleTier[]>(() => {
    const src = seed?.bundles;
    if (src && src.length) {
      return src.slice(0, MAX_BUNDLES).map((b: any, i: number) => ({
        id: b.id || `b_${i}_${Math.random().toString(36).slice(2, 6)}`,
        targetVariantId: b.targetVariantId || "all",
        qty: b.qty ?? "",
        payAmount: b.payAmount ?? "",
        freeShipping: !!b.freeShipping,
      }));
    }
    return [
      {
        id: "b_1",
        targetVariantId: "all",
        qty: 2,
        payAmount: "",
        freeShipping: false,
      },
    ];
  });

  const [promoCode, setPromoCode] = useState(seed?.promoCode || "");
  const [promoDiscountPercent, setPromoDiscountPercent] = useState<
    number | string
  >(seed?.promoDiscountPercent ?? "");

  const isPublishedRef = useRef(false);

  const persistToLocalStorage = useMemo(
    () => () => {
      if (isPublishedRef.current || typeof window === "undefined") return;
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({
            step,
            savedAt: new Date().toISOString(),
            data: {
              draftId,
              sellingChannel,
              allowDropshipping,
              name,
              brand,
              price,
              cost,
              hidePrice,
              askForPrice,
              baseCategory,
              subCategory,
              images,
              variants,
              notes,
              freeDelivery,
              attachedManual,
              bundlesEnabled,
              bundles,
              promoCode,
              promoDiscountPercent,
            },
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    },
    [
      storageKey,
      step,
      draftId,
      sellingChannel,
      allowDropshipping,
      name,
      brand,
      price,
      cost,
      hidePrice,
      askForPrice,
      baseCategory,
      subCategory,
      images,
      variants,
      notes,
      freeDelivery,
      attachedManual,
      bundlesEnabled,
      bundles,
      promoCode,
      promoDiscountPercent,
    ]
  );

  useEffect(() => {
    persistToLocalStorage();
  }, [persistToLocalStorage]);

  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  const clearLocalStorageSnapshot = () => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore
    }
  };

  const handleCloseWizard = () => {
    persistToLocalStorage();
    onClose();
  };

  const inputClsR = (err?: boolean, extra = "") =>
    `${inputCls} !rounded-lg transition-colors ${err
      ? "!border-[var(--color-status-red)] !ring-2 !ring-[color-mix(in_srgb,var(--color-status-red)_25%,transparent)]"
      : ""
      } ${extra}`.trim();

  const clearErr = (field: FieldKey) =>
    setFieldErrors((e) => (e[field] ? { ...e, [field]: false } : e));

  const attributeNameSuggestions = useMemo(
    () => getAttributeNameSuggestions(baseCategory, subCategory),
    [baseCategory, subCategory]
  );
  const attributeValueSuggestions = useMemo(
    () => getAttributeValueSuggestions(baseCategory, subCategory),
    [baseCategory, subCategory]
  );

  useEffect(() => {
    const bothOk = posEnabled && storefrontEnabled;
    if (sellingChannel === "both" && !bothOk) {
      setSellingChannel(
        posEnabled ? "pos" : storefrontEnabled ? "storefront" : "pos"
      );
    } else if (sellingChannel === "pos" && !posEnabled) {
      setSellingChannel(storefrontEnabled ? "storefront" : "both");
    } else if (sellingChannel === "storefront" && !storefrontEnabled) {
      setSellingChannel(posEnabled ? "pos" : "both");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posEnabled, storefrontEnabled]);

  useEffect(() => {
    if (availableMains.length && !availableMains.includes(baseCategory)) {
      setBaseCategory(availableMains[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableMains]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const db = getTargetDb();
      if (!db) return;
      try {
        let subSnap = await rtdbGet(
          rtdbRef(db, `stores/${effectiveOwnerUid}/storeconfig/subcategories`)
        );
        if (!subSnap.exists()) {
          subSnap = await rtdbGet(
            rtdbRef(db, `${effectiveOwnerUid}/storeconfig/subcategories`)
          );
        }
        if (alive && subSnap.exists()) {
          const val = subSnap.val();
          let list: string[] = [];
          if (Array.isArray(val))
            list = val.filter((x) => typeof x === "string");
          else if (val && typeof val === "object")
            list = (Object.values(val).flat() as any[]).filter(
              (x) => typeof x === "string"
            );
          setUserSubs(list);
        }
      } catch (err) {
        console.warn("RTDB subcategory fetch warning:", err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [effectiveOwnerUid]);

  useEffect(() => {
    const jsonSubs = getSubsFor(baseCategory);
    const merged = Array.from(new Set([...jsonSubs, ...userSubs]));
    setSubCategories(merged);
    if (!merged.includes(subCategory)) setSubCategory(merged[0] || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseCategory, userSubs]);

  const isClothing =
    /clothing|fashion|apparel|tops|bottoms|leg wear|footwear/i.test(
      baseCategory
    ) || /clothing|fashion|apparel/i.test(subCategory);

  const isStep1Valid = useMemo(() => {
    return (
      (sellingChannel === "pos" && posEnabled) ||
      (sellingChannel === "storefront" && storefrontEnabled) ||
      (sellingChannel === "both" && posEnabled && storefrontEnabled)
    );
  }, [sellingChannel, posEnabled, storefrontEnabled]);

  const isStep2Valid = useMemo(() => {
    const priceOk =
      hidePrice ||
      askForPrice ||
      (price !== "" && !Number.isNaN(Number(price)) && Number(price) > 0);
    return name.trim().length > 0 && priceOk;
  }, [name, price, hidePrice, askForPrice]);

  const isStep3Valid = useMemo(() => images.length > 0, [images]);

  const isStep4Valid = useMemo(() => {
    if (!baseCategory.trim() || !subCategory.trim()) return false;
    if (!variants.length) return false;
    return variants.every((v) => {
      const hasAttr = v.attribute.trim().length > 0;
      const hasStock =
        v.stockQty !== "" &&
        !Number.isNaN(Number(v.stockQty)) &&
        Number(v.stockQty) >= 0;
      return hasAttr && hasStock;
    });
  }, [baseCategory, subCategory, variants]);

  const isCurrentStepNextDisabled = useMemo(() => {
    if (step === 1) return !isStep1Valid;
    if (step === 2) return !isStep2Valid;
    if (step === 3) return !isStep3Valid;
    if (step === 4) return !isStep4Valid;
    return false;
  }, [step, isStep1Valid, isStep2Valid, isStep3Valid, isStep4Valid]);

  const canJumpToStep = (target: WizardStep) => {
    if (target <= step) return true;
    if (target === 2) return isStep1Valid;
    if (target === 3) return isStep1Valid && isStep2Valid;
    if (target === 4) return isStep1Valid && isStep2Valid && isStep3Valid;
    if (target === 5)
      return isStep1Valid && isStep2Valid && isStep3Valid && isStep4Valid;
    return false;
  };

  const handleNextStep = () => {
    setOpenSuggestionMenu(null);
    if (step === 1) {
      if (!isStep1Valid) return;
      setStep(2);
      return;
    }
    if (step === 2) {
      setFieldErrors({
        name: !name.trim(),
        price: !hidePrice && !askForPrice && (price === "" || Number(price) <= 0),
      });
      if (!isStep2Valid) return;
      setStep(3);
      return;
    }
    if (step === 3) {
      if (!isStep3Valid) return;
      setStep(4);
      return;
    }
    if (step === 4) {
      if (!isStep4Valid) return;
      setStep(5);
    }
  };

  const getBundleUnitPrice = (targetVariantId: string): number => {
    if (!targetVariantId || targetVariantId === "all") {
      return Number(price) || 0;
    }
    const found = variants.find((v) => v.id === targetVariantId);
    if (
      found &&
      found.useCustomPrice &&
      found.price !== "" &&
      Number(found.price) > 0
    ) {
      return Number(found.price);
    }
    return Number(price) || 0;
  };

  const calcBundlePreview = (
    targetVariantId: string,
    qty: number | string,
    payAmount: number | string
  ) => {
    const q = Number(qty) || 0;
    const p = Number(payAmount) || 0;
    const unit = getBundleUnitPrice(targetVariantId);
    const original = unit * q;
    if (q <= 0 || unit <= 0) return null;
    const hasPay = p > 0;
    const saved = hasPay ? original - p : 0;
    const pct = hasPay && original > 0 ? (saved / original) * 100 : 0;
    return { q, unit, original, hasPay, saved, pct };
  };

  const addBundleTier = () => {
    if (bundles.length >= MAX_BUNDLES) return;
    setBundles((prev) => [
      ...prev,
      {
        id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetVariantId: "all",
        qty: 2,
        payAmount: "",
        freeShipping: false,
      },
    ]);
  };

  const removeBundleTier = (id: string) => {
    if (bundles.length <= 1) return;
    setBundles((prev) => prev.filter((b) => b.id !== id));
  };

  const updateBundleTier = (
    id: string,
    field: "targetVariantId" | "qty" | "payAmount" | "freeShipping",
    value: any
  ) => {
    setBundles((prev) =>
      prev.map((b) => (b.id === id ? { ...b, [field]: value } : b))
    );
  };

  const handleAddNewSubCategory = async () => {
    const trimmed = newSubCategoryInput.trim();
    if (!trimmed) return;
    setIsSavingSubCategory(true);
    try {
      const nextUserSubs = Array.from(new Set([...userSubs, trimmed]));
      setUserSubs(nextUserSubs);
      setSubCategory(trimmed);
      setNewSubCategoryInput("");
      setIsAddingSubCategory(false);

      await (auth as any).authStateReady?.().catch(() => null);
      const subOwnerUid =
        resolveRealStoreOwnerUid(
          storeOwnerUid || targetUid,
          DEFAULT_STORE_OWNER_UID
        ) || effectiveOwnerUid;

      const db = getTargetDb();
      if (db) {
        await rtdbSet(
          rtdbRef(db, `stores/${subOwnerUid}/storeconfig/subcategories`),
          nextUserSubs
        );
      }
    } catch (err) {
      console.warn("Error saving subcategory:", err);
    } finally {
      setIsSavingSubCategory(false);
    }
  };

  const appendMediaUrls = (raw: string) => {
    const parts = raw
      .split(/[\n,\s]+/)
      .map((s) => s.trim())
      .filter((s) => /^(https?:\/\/|data:image\/)/i.test(s));
    if (!parts.length) return false;
    setImages((prev) => Array.from(new Set([...prev, ...parts])));
    return true;
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (!appendMediaUrls(trimmed)) {
      setImages((prev) => Array.from(new Set([...prev, trimmed])));
    }
    setImageUrlInput("");
  };

  const handleMediaPaste = (
    e: React.ClipboardEvent<HTMLInputElement | HTMLDivElement>
  ) => {
    const pastedText = e.clipboardData?.getData("text/plain") || "";
    if (/https?:\/\//i.test(pastedText)) {
      const added = appendMediaUrls(pastedText);
      if (added) {
        e.preventDefault();
        setImageUrlInput("");
      }
    }
  };

  const handleMediaDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingMedia(false);

    const uriList = e.dataTransfer?.getData("text/uri-list") || "";
    const textPlain = e.dataTransfer?.getData("text/plain") || "";
    if (appendMediaUrls(`${uriList}\n${textPlain}`)) return;

    const files = Array.from(e.dataTransfer?.files || []);
    files.forEach((file) => {
      if (!file.type.startsWith("image/")) return;
      const validationErr = validateImageUpload(file);
      if (validationErr) return;
      void apiClient
        .upload<{ publicUrl?: string }>(file, { folder: "products" })
        .then((res) => {
          if (res?.publicUrl) {
            setImages((prev) => [...prev, res.publicUrl!]);
          }
        })
        .catch(() => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              setImages((prev) => [...prev, reader.result as string]);
            }
          };
          reader.readAsDataURL(file);
        });
    });
  };

  const handleRemoveImage = (index: number) => {
    const removedUrl = images[index];
    setImages((prev) => prev.filter((_, i) => i !== index));
    if (removedUrl) {
      setVariants((prev) =>
        prev.map((v) => {
          const nextImgs = (v.imageUrls || []).filter((u) => u !== removedUrl);
          const nextMain =
            v.mainImage === removedUrl ? nextImgs[0] || "" : v.mainImage || "";
          return {
            ...v,
            imageUrls: nextImgs,
            mainImage: nextMain,
            imageUrl: nextMain || nextImgs[0] || "",
            colorRefImage:
              v.colorRefImage === removedUrl ? "" : v.colorRefImage,
          };
        })
      );
    }
  };

  const handleAddVariant = () => {
    const newId = `v_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    setVariants((prev) => [
      ...prev,
      {
        id: newId,
        attributeName: getDefaultAttributeName(baseCategory, subCategory),
        attribute: "",
        color: "Black",
        colorHex: "#0F172A",
        colorRefImage: "",
        useCustomPrice: false,
        price: "",
        stockQty: 0,
        mainImage: images[0] || "",
        imageUrls: [],
        imageUrl: images[0] || "",
      },
    ]);
  };

  const handleDuplicateVariant = (variantId: string) => {
    const source = variants.find((v) => v.id === variantId);
    if (!source) return;
    const newId = `v_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const cloned: ProductVariant = {
      ...source,
      id: newId,
      imageUrls: [...(source.imageUrls || [])],
      mainImage: source.mainImage || source.imageUrls?.[0] || "",
      imageUrl: source.mainImage || source.imageUrls?.[0] || source.imageUrl || "",
    };

    setVariants((prev) => {
      const idx = prev.findIndex((v) => v.id === variantId);
      if (idx === -1) return [...prev, cloned];
      const next = [...prev];
      next.splice(idx + 1, 0, cloned);
      return next;
    });

    setCollapsedVariants((prev) => ({ ...prev, [newId]: false }));

    if (variantRangeMode[variantId]) {
      setVariantRangeMode((prev) => ({
        ...prev,
        [newId]: { ...prev[variantId] },
      }));
    }

    setDuplicateNotice(
      tr(
        "Variant duplicated.",
        "تم تكرار المتغير."
      )
    );

    requestAnimationFrame(() => {
      const targetEl = variantCardRefs.current[newId];
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
  };

  const toggleCollapseVariant = (variantId: string) => {
    setCollapsedVariants((prev) => ({
      ...prev,
      [variantId]: !prev[variantId],
    }));
  };

  const getRangeState = (v: ProductVariant) => variantRangeMode[v.id];

  const toggleRangeMode = (v: ProductVariant) => {
    setOpenSuggestionMenu(null);
    if (variantRangeMode[v.id]) {
      setVariantRangeMode((prev) => {
        const next = { ...prev };
        delete next[v.id];
        return next;
      });
    } else {
      const parts = v.attribute
        .split(/\s*[-–]\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length >= 2) {
        const resolved = resolveKnowledgeInterval(
          baseCategory,
          subCategory,
          parts[0],
          parts[parts.length - 1]
        );
        setVariantRangeMode((prev) => ({
          ...prev,
          [v.id]: { from: parts[0], to: parts[parts.length - 1] },
        }));
        if (resolved.display) {
          handleUpdateVariant(v.id, "attribute", resolved.display);
        }
      } else {
        setVariantRangeMode((prev) => ({
          ...prev,
          [v.id]: { from: v.attribute || "", to: "" },
        }));
      }
    }
  };

  const updateRange = (
    v: ProductVariant,
    field: "from" | "to",
    value: string
  ) => {
    const current = variantRangeMode[v.id] || { from: "", to: "" };
    const next = { ...current, [field]: value };
    setVariantRangeMode((prev) => ({ ...prev, [v.id]: next }));
    const resolved = resolveKnowledgeInterval(
      baseCategory,
      subCategory,
      next.from,
      next.to
    );
    handleUpdateVariant(v.id, "attribute", resolved.display);
  };

  const handleUpdateVariant = (
    id: string,
    field: keyof ProductVariant,
    value: any
  ) => {
    setVariants((prev) =>
      prev.map((v) => (v.id === id ? { ...v, [field]: value } : v))
    );
  };

  const handleUseImageAsColorReference = async (
    variantId: string,
    imgUrl: string
  ) => {
    const sampled = await sampleColorFromImageUrl(imgUrl);
    setVariants((prev) =>
      prev.map((v) => {
        if (v.id !== variantId) return v;
        return {
          ...v,
          colorRefImage: imgUrl,
          colorHex: sampled?.hex || v.colorHex || "#0F172A",
          color: sampled?.label || v.color || "Image Reference",
        };
      })
    );
  };

  const handleClickVariantImageChip = (variantId: string, imgUrl: string) => {
    setVariants((prev) =>
      prev.map((v) => {
        if (v.id !== variantId) return v;
        const current = v.imageUrls || [];
        const isAlreadyLinked = current.includes(imgUrl);

        if (!isAlreadyLinked) {
          const nextUrls = [...current, imgUrl];
          const nextMain = v.mainImage || nextUrls[0] || "";
          return {
            ...v,
            imageUrls: nextUrls,
            mainImage: nextMain,
            imageUrl: nextMain || nextUrls[0] || "",
          };
        }

        return {
          ...v,
          mainImage: imgUrl,
          imageUrl: imgUrl,
        };
      })
    );
  };

  const handleUnlinkVariantImage = (variantId: string, imgUrl: string) => {
    setVariants((prev) =>
      prev.map((v) => {
        if (v.id !== variantId) return v;
        const nextUrls = (v.imageUrls || []).filter((u) => u !== imgUrl);
        const nextMain =
          v.mainImage === imgUrl ? nextUrls[0] || "" : v.mainImage || "";
        return {
          ...v,
          imageUrls: nextUrls,
          mainImage: nextMain,
          imageUrl: nextMain || nextUrls[0] || "",
        };
      })
    );
  };

  const handleRemoveVariant = (id: string) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((v) => v.id !== id));
    setVariantRangeMode((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleNotesChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setNotes(formatNotesWithLeadingDash(e.target.value));
  };

  const handleNotesKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart ?? notes.length;
      const end = el.selectionEnd ?? notes.length;
      const insertion = "\n- ";
      const updated = notes.slice(0, start) + insertion + notes.slice(end);
      setNotes(formatNotesWithLeadingDash(updated));
      requestAnimationFrame(() => {
        if (notesTextareaRef.current) {
          const pos = start + insertion.length;
          notesTextareaRef.current.selectionStart = pos;
          notesTextareaRef.current.selectionEnd = pos;
        }
      });
    }
  };

  const buildPayload = (isDraftFlag: boolean) => {
    const prodId = isDraftFlag
      ? draftId
      : initialData?.id || `prod_${Date.now()}`;
    const primaryImage =
      images[0] ||
      (isClothing
        ? "https://assets.adidas.com/images/w_1880,f_auto,q_auto/a4ff4a779ee34deca8cc9a6f1f411440_9366/KC6611_HM1.jpg"
        : "https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&q=80");

    const categoryFull = `${baseCategory} > ${subCategory}`;
    const formattedNotes = formatNotesWithLeadingDash(notes);
    const normalizedVariants = variants.map((v) => {
      const imgs =
        v.imageUrls && v.imageUrls.length
          ? v.imageUrls
          : v.imageUrl
            ? [v.imageUrl]
            : [];
      const resolvedMain = v.mainImage || imgs[0] || v.imageUrl || "";
      return {
        ...v,
        stockQty: Number(v.stockQty) || 0,
        price: v.useCustomPrice ? Number(v.price) || 0 : "",
        mainImage: resolvedMain,
        imageUrls: imgs,
        imageUrl: resolvedMain || imgs[0] || "",
      };
    });

    const computedStock = normalizedVariants.reduce(
      (acc, item) => acc + (Number(item.stockQty) || 0),
      0
    );

    const priceIsHidden = !!(hidePrice || askForPrice);
    const numericPrice = priceIsHidden ? 0 : Number(price) || 0;
    const numericCost = cost === "" ? undefined : Number(cost) || 0;
    const nowIso = new Date().toISOString();

    return stripUndefinedDeep({
      id: prodId,
      sku: initialData?.sku || `SKU-${prodId.slice(-6).toUpperCase()}`,
      storeOwnerUid: effectiveOwnerUid,
      isDraft: isDraftFlag,
      status: isDraftFlag ? "draft" : "published",
      name: name.trim(),
      brand: brand.trim(),
      price: numericPrice,
      cost: numericCost,
      netProfit:
        !priceIsHidden && numericCost !== undefined
          ? Math.round((numericPrice - numericCost) * 100) / 100
          : undefined,
      profitMarginPercent:
        !priceIsHidden && numericCost !== undefined && numericPrice > 0
          ? Math.round(((numericPrice - numericCost) / numericPrice) * 1000) / 10
          : undefined,
      hidePrice: priceIsHidden,
      askForPrice: priceIsHidden,
      priceDisplayMode: priceIsHidden ? "ask_for_price" : "fixed",
      allowDropshipping: !!allowDropshipping,
      isPublicCatalog: !!allowDropshipping,
      currency: CATALOG_META?.defaults?.currency || "EGP",
      stockQty: computedStock,
      stockText: `${computedStock} in Stock`,
      sellingChannel,
      baseCategory,
      subCategory,
      category: categoryFull,
      images,
      image: primaryImage,
      variants: normalizedVariants,
      notes: formattedNotes,
      freeDelivery,
      attachedManual,
      bundlesEnabled,
      bundles: bundlesEnabled
        ? bundles
          .map((b) => {
            const qty = Number(b.qty) || 0;
            const pay = Number(b.payAmount) || 0;
            const unit = getBundleUnitPrice(b.targetVariantId);
            const original = unit * qty;
            const pct =
              original > 0 && pay > 0 && pay < original
                ? (1 - pay / original) * 100
                : 0;
            return {
              id: b.id,
              targetVariantId: b.targetVariantId || "all",
              qty,
              unitPrice: unit,
              bundleBasePrice: original,
              payAmount: pay,
              discountPercent: Math.round(pct * 100) / 100,
              freeShipping: !!b.freeShipping,
            };
          })
          .filter((b) => b.qty > 0 && (b.payAmount > 0 || priceIsHidden))
        : [],
      promoCode: promoCode.trim(),
      promoDiscountPercent: Number(promoDiscountPercent) || 0,
      updated_at: nowIso,
      created_at: initialData?.created_at || nowIso,
      statusVariant:
        computedStock > 5 ? "success" : computedStock > 0 ? "pending" : "danger",
    });
  };

  const handleSaveDraft = async () => {
    setIsSavingDraft(true);
    setSubmitError(null);
    setDraftStatusMsg(null);
    try {
      await (auth as any).authStateReady?.().catch(() => null);
      const draftOwnerUid =
        resolveRealStoreOwnerUid(
          storeOwnerUid || targetUid,
          DEFAULT_STORE_OWNER_UID
        ) || effectiveOwnerUid;
      const payload = {
        ...buildPayload(true),
        storeOwnerUid: draftOwnerUid,
      };
      const db = getTargetDb();
      if (db) {
        await rtdbSet(
          rtdbRef(db, `stores/${draftOwnerUid}/productDrafts/${payload.id}`),
          stripUndefinedDeep({
            ...payload,
            created_at: payload.created_at || new Date().toISOString(),
          })
        );
      }
      setDraftId(payload.id);
      setDraftStatusMsg(tr("Draft saved to RTDB.", "تم حفظ المسودة."));
      await onSaved(payload);
    } catch (err: any) {
      console.error("Error saving draft:", err);
      setSubmitError(
        err?.message || tr("Failed to save draft.", "فشل في حفظ المسودة.")
      );
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleFinalSubmit = async (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    if (!isStep2Valid) {
      setFieldErrors({
        name: !name.trim(),
        price:
          !hidePrice &&
          !askForPrice &&
          (price === "" || Number(price) <= 0),
      });
      setStep(2);
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      await (auth as any).authStateReady?.().catch(() => null);
      const submitOwnerUid =
        resolveRealStoreOwnerUid(
          storeOwnerUid || targetUid,
          DEFAULT_STORE_OWNER_UID
        ) || effectiveOwnerUid;

      const payload = buildPayload(false);
      const { created_at, ...cleanPayload } = payload;
      const productJson = stripUndefinedDeep({
        ...cleanPayload,
        storeOwnerUid: submitOwnerUid,
        created_at: created_at || new Date().toISOString(),
      });

      let savedViaBackend = false;
      const token = getAccessToken();
      if (token && submitOwnerUid) {
        const backendStoreId = submitOwnerUid.startsWith("store_")
          ? submitOwnerUid
          : `store_${submitOwnerUid}`;
        const sellingChannelVal = (["both", "pos", "storefront"].includes(
          String(productJson.sellingChannel || "both").toLowerCase()
        )
          ? String(productJson.sellingChannel || "both").toLowerCase()
          : "both") as "both" | "pos" | "storefront";

        const backendDto = stripUndefinedDeep({
          name: productJson.name,
          sku: productJson.sku || undefined,
          brand: productJson.brand || undefined,
          category:
            productJson.category ||
            productJson.subCategory ||
            productJson.baseCategory ||
            "General",
          baseCategory: productJson.baseCategory || undefined,
          subCategory: productJson.subCategory || undefined,
          notes: productJson.notes || undefined,
          price: Number(productJson.price || 0),
          cost:
            productJson.cost !== undefined ? Number(productJson.cost) : undefined,
          currency: productJson.currency || "EGP",
          stockQty: Math.max(0, Math.round(Number(productJson.stockQty || 0))),
          sellingChannel: sellingChannelVal,
          allowDropshipping: Boolean(productJson.allowDropshipping),
          isPublicCatalog: Boolean(productJson.isPublicCatalog),
          primaryImage: productJson.image || productJson.images?.[0] || undefined,
          images: Array.isArray(productJson.images) ? productJson.images : [],
          variants: Array.isArray(productJson.variants)
            ? productJson.variants
            : undefined,
          bundlesEnabled: Boolean(productJson.bundlesEnabled),
          bundles: Array.isArray(productJson.bundles)
            ? productJson.bundles
            : undefined,
          promoCode: productJson.promoCode || undefined,
          promoDiscountPercent: productJson.promoDiscountPercent
            ? Number(productJson.promoDiscountPercent)
            : undefined,
          freeDelivery: Boolean(productJson.freeDelivery),
          attachedManual: productJson.attachedManual || undefined,
          hidePrice: Boolean(productJson.hidePrice),
          askForPrice: Boolean(productJson.askForPrice),
          isDraft: false,
        });

        try {
          if (initialData?.id) {
            await apiClient.patch(
              `/stores/${encodeURIComponent(backendStoreId)}/products/${encodeURIComponent(initialData.id)}`,
              backendDto
            );
          } else {
            await apiClient.post(
              `/stores/${encodeURIComponent(backendStoreId)}/products`,
              backendDto
            );
          }
          savedViaBackend = true;
        } catch (apiErr) {
          console.warn(
            "Backend product save failed, falling back to RTDB:",
            apiErr
          );
        }
      }

      const db = getTargetDb();
      if (db) {
        try {
          await rtdbUpdate(rtdbRef(db, `stores/${submitOwnerUid}/products`), {
            [productJson.id]: productJson,
            [`category/${productJson.id}`]: productJson.category,
          });
          if (productJson.allowDropshipping) {
            await rtdbSet(
              rtdbRef(db, `dropshippingCatalog/${productJson.id}`),
              stripUndefinedDeep({
                ...productJson,
                sourceStoreUid: submitOwnerUid,
              })
            );
          }
        } catch (rtdbErr) {
          if (!savedViaBackend) throw rtdbErr;
        }
      }
      isPublishedRef.current = true;
      clearLocalStorageSnapshot();
      await onSaved(productJson);
      onClose();
    } catch (err: any) {
      console.error("Error creating product:", err);
      const isPermDenied =
        err?.code === "PERMISSION_DENIED" ||
        String(err?.message || "").toLowerCase().includes("permission_denied");
      setSubmitError(
        isPermDenied
          ? tr(
            "Permission denied writing to RTDB. Please sign in to publish.",
            "تم رفض الإذن للكتابة. يرجى تسجيل الدخول."
          )
          : err?.message || tr("Failed to save product.", "فشل في حفظ المنتج.")
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const wizardSteps: { id: WizardStep; title: string; icon: string }[] = [
    { id: 1, title: tr("Channel", "القناة"), icon: "bi-broadcast" },
    { id: 2, title: tr("Pricing", "السعر"), icon: "bi-tag" },
    { id: 3, title: tr("Media", "الصور"), icon: "bi-images" },
    { id: 4, title: tr("Variants", "المتغيرات"), icon: "bi-grid-3x3-gap" },
    { id: 5, title: tr("Extras", "إضافات"), icon: "bi-stars" },
  ];

  const channelOptions = [
    {
      id: "pos" as const,
      label: tr("POS", "الكاشير"),
      desc: tr("Branch cashier only", "الكاشير فقط"),
      icon: "bi-pc-display",
      disabled: !posEnabled,
    },
    {
      id: "storefront" as const,
      label: tr("Storefront", "المتجر"),
      desc: tr("Online store only", "المتجر الإلكتروني فقط"),
      icon: "bi-globe",
      disabled: !storefrontEnabled,
    },
    {
      id: "both" as const,
      label: tr("Both", "الكل"),
      desc: tr("Live sync POS + Store", "مزامنة الكاشير والمتجر"),
      icon: "bi-shop",
      disabled: !posEnabled || !storefrontEnabled,
    },
  ];

  const nextStepLabel = useMemo(() => {
    if (step === 1) return tr("Next: Pricing", "التالي: السعر");
    if (step === 2) return tr("Next: Media", "التالي: الصور");
    if (step === 3) return tr("Next: Variants", "التالي: المتغيرات");
    if (step === 4) return tr("Next: Extras", "التالي: الإضافات");
    return tr("Publish", "نشر");
  }, [step, tr]);

  const progressPct = ((step - 1) / 4) * 100;
  const freeShippingTierCount = bundles.filter((b) => b.freeShipping).length;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden h-full">
      <style>{`
        .matager-swatch-circle::-webkit-color-swatch-wrapper { padding: 0; }
        .matager-swatch-circle::-webkit-color-swatch { border: none; border-radius: 9999px; }
        .matager-swatch-circle::-moz-color-swatch { border: none; border-radius: 9999px; }
        @keyframes wizardStepIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .wizard-step-enter { animation: wizardStepIn 0.22s ease-out forwards; }
      `}</style>

      {/* ─── COMPACT STEPPER BAR ─── */}
      <div className="px-4 sm:px-7 py-2 bg-[var(--color-surface)] shrink-0 sticky top-0 z-20 border-b border-[var(--color-border-subtle)]">
        <div className="relative flex items-center justify-between py-0.5">
          <div className="absolute left-1.5 right-1.5 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--color-primary-light)] transition-all duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {([1, 2, 3, 4, 5] as WizardStep[]).map((num) => {
            const isDone = step > num;
            const isCurrent = step === num;
            const unlocked = canJumpToStep(num);
            return (
              <button
                key={num}
                type="button"
                onClick={() => unlocked && setStep(num)}
                disabled={!unlocked}
                aria-label={`Step ${num}`}
                className={`relative z-10 w-3 h-3 rounded-full transition-all duration-200 ${isDone || isCurrent
                  ? "bg-[var(--color-primary-light)]"
                  : "bg-[var(--color-surface)] border border-[var(--color-border-subtle)]"
                  } ${isCurrent ? "scale-125 ring-2 ring-[color-mix(in_srgb,var(--color-primary-light)_28%,transparent)]" : ""
                  } ${unlocked ? "cursor-pointer" : "cursor-default opacity-50"}`}
              />
            );
          })}
        </div>
      </div>

      {/* ─── EDGE-TO-EDGE BODY (NO CARDS, MINIMAL PADDING) ─── */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto scroll-smooth overscroll-contain px-2.5 py-2 space-y-2.5 custom-scrollbar"
      >
        {restoredFromStorage && (
          <div className="py-1.5 px-2 flex items-center justify-between gap-2 text-[11px] border-b border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]">
            <span>
              {tr("Restored unsaved draft.", "تمت استعادة المسودة.")}
            </span>
            <button
              type="button"
              onClick={() => {
                clearLocalStorageSnapshot();
                setRestoredFromStorage(false);
              }}
              className="font-bold text-[var(--color-primary-light)] hover:underline"
            >
              {tr("Clear", "مسح")}
            </button>
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="py-2 px-2.5 flex items-center gap-2 text-xs border-s-2 border-[var(--color-status-red)] bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
          >
            <i className="bi bi-exclamation-circle shrink-0" />
            <span className="flex-1 font-medium">{submitError}</span>
          </div>
        )}

        {draftStatusMsg && (
          <div
            role="status"
            className="py-1.5 px-2.5 flex items-center justify-between gap-2 text-xs border-s-2 border-[var(--color-status-green)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
          >
            <span className="font-medium">{draftStatusMsg}</span>
            <button
              type="button"
              onClick={() => setDraftStatusMsg(null)}
              className="text-[11px] underline"
            >
              {tr("Dismiss", "إغلاق")}
            </button>
          </div>
        )}

        {/* ─── STEP 1: CHANNEL & DROPSHIPPING ─── */}
        {step === 1 && (
          <div
            key="step-1"
            className="wizard-step-enter divide-y divide-[var(--color-border-subtle)]"
          >
            <div className="pb-3 space-y-2">
              <span className={eyebrow}>
                {tr("Selling Channel", "قناة البيع")}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[var(--color-border-subtle)] border border-[var(--color-border-subtle)] rounded-lg overflow-hidden">
                {channelOptions.map((ch) => {
                  const active = sellingChannel === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      disabled={ch.disabled}
                      onClick={() => !ch.disabled && setSellingChannel(ch.id)}
                      className={`text-start px-3 py-2.5 transition-colors flex items-center gap-2.5 ${active
                        ? "bg-[color-mix(in_srgb,var(--color-primary-light)_14%,transparent)] text-[var(--color-primary-light)]"
                        : ch.disabled
                          ? "opacity-40 cursor-not-allowed"
                          : "hover:bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]"
                        }`}
                    >
                      <i className={`bi ${ch.icon} text-base shrink-0`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">{ch.label}</p>
                        <p className="text-[10px] text-[var(--color-text-muted)] truncate">
                          {ch.desc}
                        </p>
                      </div>
                      {active && (
                        <i className="bi bi-check-circle-fill text-xs shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="py-3 flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2.5 min-w-0">
                <i className="bi bi-globe2 text-base text-[var(--color-primary-light)] shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[var(--color-text-primary)]">
                      {tr(
                        "Public for Dropshipping",
                        "منتج عام للدروب شيبينج"
                      )}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--color-text-muted)]">
                      {allowDropshipping
                        ? tr("PUBLIC", "عام")
                        : tr("PRIVATE", "خاص")}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {tr(
                      "Allow other stores to import and list this item as dropshipping.",
                      "السماح للمتاجر الأخرى باستيراد المنتج وعرضه كدروب شيبينج."
                    )}
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={allowDropshipping}
                onChange={(e) => setAllowDropshipping(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--color-primary-light)] cursor-pointer shrink-0"
              />
            </label>
          </div>
        )}

        {/* ─── STEP 2: NAME, PRICE, COST & PROFIT, HIDE/SHOW PRICE ─── */}
        {step === 2 && (
          <div
            key="step-2"
            className="wizard-step-enter divide-y divide-[var(--color-border-subtle)]"
          >
            <div className="pb-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Product Name", "اسم المنتج")}{" "}
                  <span className="text-[var(--color-status-red)]">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearErr("name");
                  }}
                  placeholder={tr(
                    "e.g. Classic Oversized Cotton Hoodie",
                    "مثال: هودي قطني كلاسيكي"
                  )}
                  required
                  aria-invalid={fieldErrors.name}
                  className={inputClsR(fieldErrors.name)}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Brand (Optional)", "الماركة (اختياري)")}
                </label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder={tr("Matager Collection", "تشكيلة متاجر")}
                  className={inputClsR(false)}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Cost (Optional · EGP)", "التكلفة (اختياري · ج.م)")}
                </label>
                <input
                  type="number"
                  min="0"
                  value={cost}
                  onChange={(e) =>
                    setCost(e.target.value === "" ? "" : Number(e.target.value))
                  }
                  placeholder="250"
                  className={inputClsR(false)}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Price (EGP)", "السعر (ج.م)")}{" "}
                  {!hidePrice && !askForPrice && (
                    <span className="text-[var(--color-status-red)]">*</span>
                  )}
                </label>
                <input
                  type="number"
                  min="0"
                  disabled={hidePrice || askForPrice}
                  value={hidePrice || askForPrice ? "" : price}
                  onChange={(e) => {
                    setPrice(
                      e.target.value === "" ? "" : Number(e.target.value)
                    );
                    clearErr("price");
                  }}
                  placeholder={
                    hidePrice || askForPrice
                      ? tr("Ask for Price", "اطلب السعر")
                      : "450"
                  }
                  required={!hidePrice && !askForPrice}
                  aria-invalid={fieldErrors.price}
                  className={inputClsR(
                    fieldErrors.price,
                    hidePrice || askForPrice ? "opacity-50" : ""
                  )}
                />
              </div>
            </div>

            {profitStats.hasStats && (
              <div
                className={`py-2 px-2.5 flex items-center justify-between gap-2 text-xs ${profitStats.isLoss
                  ? "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
                  : "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                  }`}
              >
                <span className="font-bold">
                  {profitStats.isLoss
                    ? tr("Est. Loss:", "خسارة متوقعة:")
                    : tr("Est. Net Profit:", "صافي الربح:")}{" "}
                  <span className="font-mono">{profitStats.netProfit} EGP</span>
                </span>
                <span className="font-mono font-bold">
                  {profitStats.marginPct}%
                </span>
              </div>
            )}

            <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--color-text-primary)]">
                  {tr(
                    "Hide Price (Show 'Ask for Price')",
                    "إخفاء السعر (إظهار 'اطلب السعر')"
                  )}
                </p>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {tr(
                    "Visitors inquire for pricing instead of seeing a fixed tag.",
                    "يظهر زر الاستفسار عن السعر بدلاً من السعر الثابت."
                  )}
                </p>
              </div>
              <input
                type="checkbox"
                checked={hidePrice || askForPrice}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setHidePrice(checked);
                  setAskForPrice(checked);
                  if (checked) clearErr("price");
                }}
                className="w-4 h-4 rounded accent-[var(--color-primary-light)] cursor-pointer shrink-0"
              />
            </label>
          </div>
        )}

        {/* ─── STEP 3: MEDIA GALLERY ─── */}
        {step === 3 && (
          <div
            key="step-3"
            className="wizard-step-enter divide-y divide-[var(--color-border-subtle)]"
          >
            <div className="pb-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className={eyebrow}>
                  {tr("Media Gallery", "معرض الصور")}{" "}
                  <span className="text-[var(--color-status-red)]">*</span>
                </span>
                <span className="text-[11px] font-mono text-[var(--color-text-muted)]">
                  {images.length}
                </span>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  onPaste={handleMediaPaste}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddImageUrl();
                    }
                  }}
                  placeholder={tr(
                    "Paste image URL(s) (https://...)",
                    "الصق رابط أو عدة روابط (https://...)"
                  )}
                  className={inputClsR(false)}
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  disabled={!imageUrlInput.trim()}
                  className={`${btnPrimary} !rounded-lg shrink-0`}
                >
                  <i className="bi bi-plus-lg" />
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingMedia(true);
                }}
                onDragLeave={() => setIsDraggingMedia(false)}
                onDrop={handleMediaDrop}
                onPaste={handleMediaPaste}
                className={`border border-dashed rounded-lg py-3.5 px-3 text-center text-xs transition-colors ${isDraggingMedia
                  ? "border-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)] text-[var(--color-primary-light)]"
                  : "border-[var(--color-border-subtle)] text-[var(--color-text-muted)]"
                  }`}
              >
                <i className="bi bi-cloud-arrow-up text-lg text-[var(--color-primary-light)] me-1.5 align-middle" />
                <span className="font-semibold text-[var(--color-text-secondary)]">
                  {tr(
                    "Drop files/links or paste URLs",
                    "اسحب الملفات/الروابط أو الصق الروابط"
                  )}
                </span>
              </div>
            </div>

            {images.length > 0 && (
              <div className="pt-2.5 grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-1.5">
                {images.map((img, idx) => (
                  <div
                    key={`${img}_${idx}`}
                    className="relative aspect-square rounded-md overflow-hidden border border-[var(--color-border-subtle)] group bg-[var(--color-surface)]"
                  >
                    <img
                      src={img}
                      alt={`Media ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="absolute top-0.5 end-0.5 w-4 h-4 rounded-full bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100"
                      aria-label="Remove image"
                    >
                      <i className="bi bi-x text-[10px]" />
                    </button>
                    <span className="absolute bottom-0 inset-x-0 bg-black/65 text-white text-[8px] text-center font-bold">
                      {idx === 0 ? tr("Main", "رئيسية") : `#${idx + 1}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ─── STEP 4: CATEGORY, SUB-CATEGORY & VARIANTS ─── */}
        {step === 4 && (
          <div
            key="step-4"
            className="wizard-step-enter divide-y divide-[var(--color-border-subtle)]"
          >
            <div className="pb-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Base Category", "التصنيف الرئيسي")}{" "}
                  <span className="text-[var(--color-status-red)]">*</span>
                </label>
                <select
                  value={baseCategory}
                  onChange={(e) => setBaseCategory(e.target.value)}
                  className={inputClsR(false, "!font-semibold")}
                >
                  {availableMains.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[var(--color-text-primary)]">
                    {tr("Sub-Category", "التصنيف الفرعي")}{" "}
                    <span className="text-[var(--color-status-red)]">*</span>
                  </label>
                  {!isAddingSubCategory && (
                    <button
                      type="button"
                      onClick={() => setIsAddingSubCategory(true)}
                      className="text-[11px] font-bold text-[var(--color-primary-light)] hover:underline"
                    >
                      {tr("+ Add", "+ إضافة")}
                    </button>
                  )}
                </div>

                {isAddingSubCategory ? (
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={newSubCategoryInput}
                      onChange={(e) => setNewSubCategoryInput(e.target.value)}
                      placeholder={tr("New sub-category", "تصنيف فرعي جديد")}
                      className={inputClsR(false)}
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleAddNewSubCategory}
                      disabled={
                        isSavingSubCategory || !newSubCategoryInput.trim()
                      }
                      className={`${btnPrimary} !rounded-lg !px-2.5 shrink-0`}
                    >
                      {isSavingSubCategory ? (
                        <i className="bi bi-arrow-repeat animate-spin" />
                      ) : (
                        tr("Save", "حفظ")
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingSubCategory(false);
                        setNewSubCategoryInput("");
                      }}
                      className={`${btnGhost} !rounded-lg !px-2 shrink-0`}
                    >
                      <i className="bi bi-x-lg" />
                    </button>
                  </div>
                ) : (
                  <select
                    value={subCategory}
                    onChange={(e) => setSubCategory(e.target.value)}
                    className={inputClsR(false)}
                  >
                    {subCategories.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="pt-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[var(--color-text-muted)]">
                  {tr("Stock:", "المخزون:")} {totalStockQty} · {variants.length}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const allCollapsed = variants.every(
                        (item) => !!collapsedVariants[item.id]
                      );
                      const nextState: Record<string, boolean> = {};
                      variants.forEach((item) => {
                        nextState[item.id] = !allCollapsed;
                      });
                      setCollapsedVariants(nextState);
                    }}
                    className={`${btnGhost} !rounded-lg !px-2 !py-1 text-[11px]`}
                  >
                    {variants.every((item) => !!collapsedVariants[item.id])
                      ? tr("Expand All", "توسيع الكل")
                      : tr("Collapse All", "طي الكل")}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddVariant}
                    className={`${btnGhost} !rounded-lg !px-2 !py-1 text-[11px]`}
                  >
                    {tr("+ Variant", "+ متغير")}
                  </button>
                </div>
              </div>

              {duplicateNotice && (
                <div className="py-1 px-2 flex items-center justify-between text-[11px] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]">
                  <span>{duplicateNotice}</span>
                  <button
                    type="button"
                    onClick={() => setDuplicateNotice(null)}
                    className="underline"
                  >
                    {tr("OK", "حسناً")}
                  </button>
                </div>
              )}

              <div className="divide-y divide-[var(--color-border-subtle)] border-t border-b border-[var(--color-border-subtle)]">
                {variants.map((v, vIdx) => {
                  const rangeState = getRangeState(v);
                  const isCollapsed = !!collapsedVariants[v.id];
                  const linkedImgs =
                    v.imageUrls && v.imageUrls.length
                      ? v.imageUrls
                      : v.imageUrl
                        ? [v.imageUrl]
                        : [];
                  const activeMainImg =
                    v.mainImage || linkedImgs[0] || images[0] || "";

                  return (
                    <div
                      key={v.id}
                      ref={(el) => {
                        variantCardRefs.current[v.id] = el;
                      }}
                      className="py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleCollapseVariant(v.id)}
                            className="w-5 h-5 flex items-center justify-center text-xs text-[var(--color-text-secondary)] shrink-0"
                            aria-label="Toggle variant"
                          >
                            <i
                              className={`bi ${isCollapsed
                                ? "bi-chevron-down"
                                : "bi-chevron-up"
                                }`}
                            />
                          </button>
                          <span className="text-[11px] font-bold text-[var(--color-text-primary)] truncate">
                            #{vIdx + 1}
                            {v.attribute ? ` · ${v.attribute}` : ""}
                            {v.color ? ` · ${v.color}` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDuplicateVariant(v.id)}
                            className={`${btnGhost} !rounded-lg !px-2 !py-0.5 text-[11px]`}
                          >
                            <i className="bi bi-copy text-xs" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveVariant(v.id)}
                            disabled={variants.length <= 1}
                            className={btnIconDanger}
                            aria-label="Delete variant"
                          >
                            <i className="bi bi-trash3 text-xs" />
                          </button>
                        </div>
                      </div>

                      <div
                        className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ${isCollapsed
                          ? "grid-rows-[0fr] opacity-0 mt-0"
                          : "grid-rows-[1fr] opacity-100 mt-2.5"
                          }`}
                      >
                        <div className="overflow-hidden space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-start">
                            {/* Attribute Name */}
                            <div className="relative">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[10px] font-bold text-[var(--color-text-muted)]">
                                  {tr("Attribute", "الخاصية")}
                                </span>
                              </div>
                              <input
                                type="text"
                                value={v.attributeName}
                                onFocus={() =>
                                  setOpenSuggestionMenu({
                                    variantId: v.id,
                                    field: "attrName",
                                  })
                                }
                                onBlur={() =>
                                  setTimeout(
                                    () => setOpenSuggestionMenu(null),
                                    140
                                  )
                                }
                                onChange={(e) =>
                                  handleUpdateVariant(
                                    v.id,
                                    "attributeName",
                                    e.target.value
                                  )
                                }
                                placeholder={tr("Size", "المقاس")}
                                className={inputClsR(false, "!py-1.5 !text-xs")}
                              />
                              {openSuggestionMenu?.variantId === v.id &&
                                openSuggestionMenu?.field === "attrName" &&
                                attributeNameSuggestions.length > 0 && (
                                  <div className="absolute top-full inset-x-0 mt-1 z-30 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] shadow-lg p-1 max-h-40 overflow-y-auto">
                                    {attributeNameSuggestions.map((s) => (
                                      <button
                                        key={s}
                                        type="button"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          handleUpdateVariant(
                                            v.id,
                                            "attributeName",
                                            s
                                          );
                                          setOpenSuggestionMenu(null);
                                        }}
                                        className="w-full text-start px-2 py-1 rounded text-xs hover:bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)]"
                                      >
                                        {s}
                                      </button>
                                    ))}
                                  </div>
                                )}
                            </div>

                            {/* Value / Range */}
                            <div className="relative">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[10px] font-bold text-[var(--color-text-muted)]">
                                  {tr("Value", "القيمة")} *
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleRangeMode(v)}
                                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${rangeState
                                    ? "bg-[var(--color-primary-light)] text-white border-[var(--color-primary-light)]"
                                    : "text-[var(--color-text-muted)] border-[var(--color-border-subtle)]"
                                    }`}
                                >
                                  {rangeState
                                    ? tr("Single", "مفرد")
                                    : tr("Range", "نطاق")}
                                </button>
                              </div>

                              {rangeState ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={rangeState.from}
                                    onChange={(e) =>
                                      updateRange(v, "from", e.target.value)
                                    }
                                    placeholder="S"
                                    className={inputClsR(
                                      false,
                                      "!py-1.5 !text-xs !px-2"
                                    )}
                                  />
                                  <span className="text-xs text-[var(--color-text-muted)]">
                                    –
                                  </span>
                                  <input
                                    type="text"
                                    value={rangeState.to}
                                    onChange={(e) =>
                                      updateRange(v, "to", e.target.value)
                                    }
                                    placeholder="XL"
                                    className={inputClsR(
                                      false,
                                      "!py-1.5 !text-xs !px-2"
                                    )}
                                  />
                                </div>
                              ) : (
                                <input
                                  type="text"
                                  value={v.attribute}
                                  onFocus={() =>
                                    setOpenSuggestionMenu({
                                      variantId: v.id,
                                      field: "attrValue",
                                    })
                                  }
                                  onBlur={() =>
                                    setTimeout(
                                      () => setOpenSuggestionMenu(null),
                                      140
                                    )
                                  }
                                  onChange={(e) =>
                                    handleUpdateVariant(
                                      v.id,
                                      "attribute",
                                      e.target.value
                                    )
                                  }
                                  placeholder="M"
                                  className={inputClsR(false, "!py-1.5 !text-xs")}
                                />
                              )}
                              {!rangeState &&
                                openSuggestionMenu?.variantId === v.id &&
                                openSuggestionMenu?.field === "attrValue" &&
                                attributeValueSuggestions.length > 0 && (
                                  <div className="absolute top-full inset-x-0 mt-1 z-30 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] shadow-lg p-1 max-h-40 overflow-y-auto">
                                    {attributeValueSuggestions.map((s) => (
                                      <button
                                        key={s}
                                        type="button"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          handleUpdateVariant(
                                            v.id,
                                            "attribute",
                                            s
                                          );
                                          setOpenSuggestionMenu(null);
                                        }}
                                        className="w-full text-start px-2 py-1 rounded text-xs hover:bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)]"
                                      >
                                        {s}
                                      </button>
                                    ))}
                                  </div>
                                )}
                            </div>

                            {/* Color */}
                            <div className="sm:col-span-2 flex items-center gap-2 flex-wrap">
                              {v.colorRefImage ? (
                                <img
                                  src={v.colorRefImage}
                                  alt="Color ref"
                                  className="w-8 h-8 rounded-full object-cover border border-[var(--color-border-subtle)] shrink-0"
                                />
                              ) : (
                                <input
                                  type="color"
                                  value={v.colorHex || "#0F172A"}
                                  onChange={(e) => {
                                    const hex = e.target.value.toUpperCase();
                                    setVariants((prev) =>
                                      prev.map((item) =>
                                        item.id === v.id
                                          ? {
                                            ...item,
                                            colorHex: hex,
                                            colorRefImage: "",
                                            color:
                                              !item.color ||
                                                item.color.startsWith("#") ||
                                                item.color.includes("(#")
                                                ? hex
                                                : item.color,
                                          }
                                          : item
                                      )
                                    );
                                  }}
                                  className="matager-swatch-circle w-8 h-8 rounded-full cursor-pointer border border-[var(--color-border-subtle)] bg-transparent p-0 shrink-0"
                                />
                              )}
                              <input
                                type="text"
                                value={v.color}
                                onChange={(e) =>
                                  handleUpdateVariant(
                                    v.id,
                                    "color",
                                    e.target.value
                                  )
                                }
                                placeholder={tr("Color", "اللون")}
                                className={`${inputCls} !rounded-lg !py-1.5 !text-xs flex-1 min-w-[110px]`}
                              />
                              {images.map((img, iIdx) => (
                                <button
                                  key={`${v.id}_cref_${iIdx}`}
                                  type="button"
                                  onClick={() =>
                                    handleUseImageAsColorReference(v.id, img)
                                  }
                                  className={`px-1.5 py-1 rounded text-[10px] font-bold border flex items-center gap-1 ${v.colorRefImage === img
                                    ? "border-[var(--color-primary-light)] text-[var(--color-primary-light)]"
                                    : "border-[var(--color-border-subtle)] text-[var(--color-text-muted)]"
                                    }`}
                                >
                                  <img
                                    src={img}
                                    alt=""
                                    className="w-3.5 h-3.5 rounded-full object-cover"
                                  />
                                  <span>#{iIdx + 1}</span>
                                </button>
                              ))}
                            </div>

                            {/* Custom Price */}
                            <div>
                              <button
                                type="button"
                                disabled={hidePrice || askForPrice}
                                onClick={() =>
                                  handleUpdateVariant(
                                    v.id,
                                    "useCustomPrice",
                                    !v.useCustomPrice
                                  )
                                }
                                className={`w-full py-1.5 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-between ${hidePrice || askForPrice
                                  ? "opacity-45 cursor-not-allowed border-[var(--color-border-subtle)]"
                                  : v.useCustomPrice
                                    ? "border-[var(--color-primary-light)] text-[var(--color-primary-light)]"
                                    : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
                                  }`}
                              >
                                <span className="truncate">
                                  {v.useCustomPrice
                                    ? tr("Custom Price", "سعر مخصص")
                                    : tr("Base Price", "السعر الأساسي")}
                                </span>
                                <i
                                  className={`bi ${v.useCustomPrice
                                    ? "bi-check-circle-fill"
                                    : "bi-plus-circle"
                                    } text-xs`}
                                />
                              </button>
                              {!hidePrice && !askForPrice && v.useCustomPrice && (
                                <input
                                  type="number"
                                  min="0"
                                  value={v.price ?? ""}
                                  onChange={(e) =>
                                    handleUpdateVariant(
                                      v.id,
                                      "price",
                                      e.target.value
                                    )
                                  }
                                  placeholder={String(price || "450")}
                                  className={inputClsR(
                                    false,
                                    "!py-1.5 !text-xs mt-1"
                                  )}
                                />
                              )}
                            </div>

                            {/* Stock */}
                            <div>
                              <input
                                type="number"
                                min="0"
                                value={v.stockQty ?? ""}
                                onChange={(e) =>
                                  handleUpdateVariant(
                                    v.id,
                                    "stockQty",
                                    e.target.value === ""
                                      ? ""
                                      : Number(e.target.value)
                                  )
                                }
                                placeholder={tr("Stock", "المخزون")}
                                className={inputClsR(false, "!py-1.5 !text-xs")}
                              />
                            </div>
                          </div>

                          {/* Linked Images */}
                          {images.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {images.map((img, imgIdx) => {
                                const isLinked = linkedImgs.includes(img);
                                const isMain = isLinked && activeMainImg === img;
                                return (
                                  <button
                                    key={`${v.id}_img_${imgIdx}`}
                                    type="button"
                                    onClick={() =>
                                      handleClickVariantImageChip(v.id, img)
                                    }
                                    className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold border ${isMain
                                      ? "border-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)] text-[var(--color-primary-light)]"
                                      : isLinked
                                        ? "border-[var(--color-primary-light)]/60 text-[var(--color-primary-light)]"
                                        : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
                                      }`}
                                  >
                                    <img
                                      src={img}
                                      alt=""
                                      className="w-4 h-4 rounded object-cover"
                                    />
                                    <span>#{imgIdx + 1}</span>
                                    {isMain && (
                                      <span className="text-[8px] uppercase">
                                        {tr("Main", "رئيسية")}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                              {linkedImgs.map((linkedUrl, lIdx) => (
                                <button
                                  key={`${v.id}_un_${lIdx}`}
                                  type="button"
                                  onClick={() =>
                                    handleUnlinkVariantImage(v.id, linkedUrl)
                                  }
                                  className="text-[10px] text-[var(--color-status-red)] hover:underline"
                                >
                                  ×#{images.indexOf(linkedUrl) + 1}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ─── STEP 5: EXTRAS & SUMMARY ─── */}
        {step === 5 && (
          <div
            key="step-5"
            className="wizard-step-enter divide-y divide-[var(--color-border-subtle)]"
          >
            <div className="pb-3">
              <label className="block text-[11px] font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Notes (Auto '-')", "ملاحظات (تلقائي '-')")}
              </label>
              <textarea
                ref={notesTextareaRef}
                rows={3}
                value={notes}
                onChange={handleNotesChange}
                onKeyDown={handleNotesKeyDown}
                placeholder={tr("- Wash at 30°C", "- يُغسل على 30")}
                className={inputClsR(false, "resize-none")}
              />
            </div>

            <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-[var(--color-text-primary)]">
                <i className="bi bi-truck me-2 text-[var(--color-status-green)]" />
                {tr("Free Delivery", "توصيل مجاني")}
              </span>
              <input
                type="checkbox"
                checked={freeDelivery}
                onChange={(e) => setFreeDelivery(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--color-primary-light)] cursor-pointer"
              />
            </label>

            <div className="py-2.5 space-y-2">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-bold text-[var(--color-text-primary)]">
                  <i className="bi bi-box-seam me-2 text-[var(--color-primary-light)]" />
                  {tr("Bundles (Max 3)", "حزم البيع (بحد أقصى ٣)")}
                </span>
                <input
                  type="checkbox"
                  checked={bundlesEnabled}
                  onChange={(e) => setBundlesEnabled(e.target.checked)}
                  className="w-4 h-4 rounded accent-[var(--color-primary-light)] cursor-pointer"
                />
              </label>

              {bundlesEnabled && (
                <div className="divide-y divide-[var(--color-border-subtle)] border-t border-[var(--color-border-subtle)]">
                  {bundles.map((tier, idx) => {
                    const calc = calcBundlePreview(
                      tier.targetVariantId,
                      tier.qty,
                      tier.payAmount
                    );
                    const isPositive = calc && calc.hasPay && calc.pct > 0;
                    return (
                      <div key={tier.id} className="py-2 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-[var(--color-text-muted)]">
                            #{idx + 1}
                          </span>
                          {bundles.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeBundleTier(tier.id)}
                              className="text-[var(--color-status-red)]"
                            >
                              <i className="bi bi-trash3 text-xs" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateBundleTier(tier.id, "targetVariantId", "all")
                            }
                            className={`px-2 py-1 rounded text-[10px] font-bold border ${(tier.targetVariantId || "all") === "all"
                              ? "bg-[var(--color-primary-light)] text-white border-[var(--color-primary-light)]"
                              : "border-[var(--color-border-subtle)]"
                              }`}
                          >
                            {tr("All", "الكل")}
                          </button>
                          {variants.map((vr, vPos) => (
                            <button
                              key={vr.id}
                              type="button"
                              onClick={() =>
                                updateBundleTier(
                                  tier.id,
                                  "targetVariantId",
                                  vr.id
                                )
                              }
                              className={`px-2 py-1 rounded text-[10px] font-bold border ${tier.targetVariantId === vr.id
                                ? "bg-[var(--color-primary-light)] text-white border-[var(--color-primary-light)]"
                                : "border-[var(--color-border-subtle)]"
                                }`}
                            >
                              #{vPos + 1} {vr.attribute || vr.color}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            min="2"
                            value={tier.qty}
                            onChange={(e) =>
                              updateBundleTier(
                                tier.id,
                                "qty",
                                e.target.value === ""
                                  ? ""
                                  : Number(e.target.value)
                              )
                            }
                            placeholder={tr("Qty", "الكمية")}
                            className={inputClsR(false, "!py-1.5 !text-xs")}
                          />
                          <input
                            type="number"
                            min="0"
                            value={tier.payAmount}
                            onChange={(e) =>
                              updateBundleTier(
                                tier.id,
                                "payAmount",
                                e.target.value === ""
                                  ? ""
                                  : Number(e.target.value)
                              )
                            }
                            placeholder={calc ? String(calc.original) : "Pay"}
                            className={inputClsR(false, "!py-1.5 !text-xs")}
                          />
                        </div>
                        {calc && calc.hasPay && (
                          <p
                            className={`text-[10px] font-bold ${isPositive
                              ? "text-[var(--color-status-green)]"
                              : "text-[var(--color-text-muted)]"
                              }`}
                          >
                            {isPositive
                              ? `Buy ${tier.qty} → ${tier.payAmount} EGP (−${Math.round(calc.pct)}%)`
                              : `Original: ${calc.original} EGP`}
                          </p>
                        )}
                        <label className="flex items-center justify-between text-[11px] cursor-pointer">
                          <span>{tr("Free shipping", "شحن مجاني")}</span>
                          <input
                            type="checkbox"
                            checked={tier.freeShipping}
                            onChange={(e) =>
                              updateBundleTier(
                                tier.id,
                                "freeShipping",
                                e.target.checked
                              )
                            }
                            className="w-3.5 h-3.5 accent-[var(--color-status-green)]"
                          />
                        </label>
                      </div>
                    );
                  })}
                  {bundles.length < MAX_BUNDLES && (
                    <button
                      type="button"
                      onClick={addBundleTier}
                      className={`${btnGhost} !rounded-lg w-full !py-1.5 text-xs mt-1`}
                    >
                      + {bundles.length}/{MAX_BUNDLES}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="py-2.5 grid grid-cols-1 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-2">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder={tr("Promo Code", "كود الخصم")}
                className={inputClsR(false, "font-mono")}
              />
              <input
                type="number"
                min="1"
                max="100"
                value={promoDiscountPercent}
                onChange={(e) =>
                  setPromoDiscountPercent(
                    e.target.value === "" ? "" : Number(e.target.value)
                  )
                }
                placeholder={tr("Discount %", "الخصم %")}
                className={inputClsR(false)}
              />
            </div>

            <div className="py-2.5 flex gap-1.5">
              <input
                type="text"
                value={attachedManual}
                onChange={(e) => setAttachedManual(e.target.value)}
                placeholder={tr("Size-Chart.pdf", "دليل-المقاسات.pdf")}
                className={inputClsR(false)}
              />
              <button
                type="button"
                onClick={() => {
                  if (!attachedManual)
                    setAttachedManual("Size-Chart-Standard.pdf");
                }}
                className={`${btnGhost} !rounded-lg shrink-0`}
              >
                <i className="bi bi-paperclip" />
              </button>
            </div>

            <div className="pt-2.5 text-[11px] flex flex-wrap gap-x-4 gap-y-1 text-[var(--color-text-secondary)]">
              <span>
                <strong className="text-[var(--color-text-muted)]">
                  {tr("Channel:", "القناة:")}
                </strong>{" "}
                {sellingChannel}
              </span>
              <span>
                <strong className="text-[var(--color-text-muted)]">
                  {tr("Dropshipping:", "دروب شيبينج:")}
                </strong>{" "}
                {allowDropshipping ? tr("Public", "عام") : tr("Private", "خاص")}
              </span>
              <span>
                <strong className="text-[var(--color-text-muted)]">
                  {tr("Price:", "السعر:")}
                </strong>{" "}
                {hidePrice || askForPrice
                  ? tr("Ask", "اطلب")
                  : `${Number(price) || 0} EGP`}
              </span>
              {profitStats.hasStats && (
                <span className="text-[var(--color-status-green)] font-bold">
                  {tr("Profit:", "الربح:")} {profitStats.netProfit} EGP (
                  {profitStats.marginPct}%)
                </span>
              )}
              <span>
                <strong className="text-[var(--color-text-muted)]">
                  {tr("Cat:", "التصنيف:")}
                </strong>{" "}
                {baseCategory} &gt; {subCategory}
              </span>
              <span>
                <strong className="text-[var(--color-text-muted)]">
                  {tr("Stock:", "المخزون:")}
                </strong>{" "}
                {totalStockQty}
              </span>
              <span>
                <strong className="text-[var(--color-text-muted)]">
                  {tr("Shipping:", "الشحن:")}
                </strong>{" "}
                {bundlesEnabled && freeShippingTierCount > 0
                  ? `${freeShippingTierCount}`
                  : freeDelivery
                    ? tr("Free", "مجاني")
                    : "—"}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ─── COMPACT FOOTER ─── */}
      <div className="px-3 py-2 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)] flex items-center justify-between gap-2 shrink-0 sticky bottom-0 z-20">
        <div className="flex items-center gap-1.5">
          {step === 1 ? (
            <button
              type="button"
              onClick={handleCloseWizard}
              className={`${btnGhost} !rounded-lg !px-2.5 !py-1.5 text-xs`}
            >
              {tr("Cancel", "إلغاء")}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev - 1) as WizardStep)}
              disabled={isSubmitting || isSavingDraft}
              className={`${btnGhost} !rounded-lg !px-2.5 !py-1.5 text-xs`}
            >
              <i
                className={`bi ${isRtl ? "bi-arrow-right" : "bi-arrow-left"}`}
              />
              <span>{tr("Back", "رجوع")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={isSavingDraft || isSubmitting}
            className={`${btnGhost} !rounded-lg !px-2.5 !py-1.5 text-xs`}
          >
            {isSavingDraft ? (
              <i className="bi bi-arrow-repeat animate-spin" />
            ) : (
              <i className="bi bi-file-earmark-check" />
            )}
            <span className="hidden sm:inline">{tr("Draft", "مسودة")}</span>
          </button>
        </div>

        {step < 5 ? (
          <button
            type="button"
            onClick={handleNextStep}
            disabled={isCurrentStepNextDisabled}
            className={`${btnPrimary} !rounded-lg !px-3 !py-1.5 text-xs disabled:opacity-45`}
          >
            <span>{nextStepLabel}</span>
            <i
              className={`bi ${isRtl ? "bi-arrow-left" : "bi-arrow-right"}`}
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinalSubmit}
            disabled={isSubmitting || isSavingDraft}
            className={`${btnPrimary} !rounded-lg !px-3 !py-1.5 text-xs`}
          >
            {isSubmitting ? (
              <i className="bi bi-arrow-repeat animate-spin" />
            ) : (
              <i className="bi bi-check2-circle" />
            )}
            <span>{tr("Publish", "نشر")}</span>
          </button>
        )}
      </div>
    </div>
  );
};