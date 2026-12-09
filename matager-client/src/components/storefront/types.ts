"use client";

import type { ProductColor } from "@/lib/store-registry";

export interface StorefrontProductVariant {
  id?: string;
  attributeName?: string;
  attribute?: string;
  color?: string;
  colorHex?: string;
  price?: number | string;
  stockQty?: number | string;
  mainImage?: string;
  imageUrl?: string;
  imageUrls?: string[];
}

export interface StorefrontProduct {
  id: string;
  title: string;
  sku?: string;
  brand?: string;
  category: string;
  description?: string;
  storeId: string;
  storeName: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  stock: number;
  image: string;
  gallery: string[];
  currency: string;
  badge?: string;
  sizes?: string[];
  colors?: ProductColor[];
  variants?: StorefrontProductVariant[];
  freeDelivery?: boolean;
  hidePrice?: boolean;
  askForPrice?: boolean;
  createdAt?: string;
}

export interface StorefrontStore {
  id: string;
  legacyId?: string;
  name: string;
  subdomain?: string;
  tagline?: string;
  taglineAr?: string;
  category?: string;
  currency: string;
  phone?: string;
  email?: string;
  logoUrl?: string;
  bannerUrl?: string;
  status?: string;
  products: StorefrontProduct[];
  isLiveBackend: boolean;
  storefrontFeatures?: Record<string, boolean>;
}

export interface StorefrontDirectoryItem {
  id: string;
  legacyId?: string;
  name: string;
  subdomain?: string;
  category?: string;
  currency: string;
  logoUrl?: string;
  status?: string;
}

export interface StorefrontCartItem {
  id: string;
  sku: string;
  title: string;
  price: number;
  image: string;
  qty: number;
  maxStock: number;
  size?: string;
  color?: string;
  currency: string;
}

export interface StorefrontCartGroup {
  name: string;
  currency: string;
  items: StorefrontCartItem[];
  subtotal: number;
}

export type UniversalCart = Record<string, StorefrontCartGroup>;

export interface StorefrontOrder {
  id: string;
  orderNumber: string;
  date: string;
  status: string;
  itemsCount: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  paymentMethod: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  storeId: string;
  storeName: string;
  items: Array<{
    id: string;
    title: string;
    qty: number;
    price: number;
    size?: string;
    color?: string;
  }>;
}

export type StorefrontSortOption = "featured" | "price_asc" | "price_desc" | "sale";
