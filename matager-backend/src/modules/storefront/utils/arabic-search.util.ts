/**
 * Safe Arabic & Bilingual Search Normalization Utilities
 *
 * Normalizes common Arabic orthographic variants without altering word meanings:
 * - Strips diacritics (tashkeel) and tatweel (kashida)
 * - Unifies Alef variants (أ / إ / آ -> ا)
 * - Unifies Alef Maksura (ى -> ي)
 * - Unifies Teh Marbuta (ة -> ه)
 * - Converts Eastern Arabic-Indic digits (٠-٩) to Western ASCII digits (0-9)
 */

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u0640]/g;
const EASTERN_DIGITS_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function normalizeSearchText(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => EASTERN_DIGITS_MAP[d] ?? d)
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeSearchQuery(query: string): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  return normalized.split(' ').filter((t) => t.length > 0);
}

/**
 * Scores a product against a normalized bilingual query.
 * Returns 0 when no match; higher scores indicate stronger relevance.
 */
export function scoreProductMatch(product: Record<string, any>, rawQuery: string): number {
  const query = normalizeSearchText(rawQuery);
  if (!query) return 1;

  const tokens = tokenizeSearchQuery(query);
  const name = normalizeSearchText(product.name || product.title);
  const nameAr = normalizeSearchText(product.nameAr);
  const sku = normalizeSearchText(product.sku);
  const barcode = normalizeSearchText(product.barcode);
  const brand = normalizeSearchText(product.brand);
  const category = normalizeSearchText(
    `${product.category || ''} ${product.subCategory || ''} ${product.baseCategory || ''}`,
  );
  const description = normalizeSearchText(product.description);

  const combined = `${name} ${nameAr} ${sku} ${barcode} ${brand} ${category} ${description}`;

  // Every query token must match somewhere in the searchable fields
  for (const token of tokens) {
    if (!combined.includes(token)) {
      return 0;
    }
  }

  let score = 10;
  if (sku === query || barcode === query) score += 120;
  else if (sku.startsWith(query)) score += 70;

  if (name === query || nameAr === query) score += 100;
  else if (name.startsWith(query) || nameAr.startsWith(query)) score += 60;
  else if (name.includes(query) || nameAr.includes(query)) score += 40;

  if (brand && brand.includes(query)) score += 25;
  if (category && category.includes(query)) score += 20;
  if (description && description.includes(query)) score += 5;

  // Prefer in-stock products slightly in tie-breakers
  if (Number(product.stockQty ?? product.stock ?? 0) > 0) {
    score += 3;
  }

  return score;
}
