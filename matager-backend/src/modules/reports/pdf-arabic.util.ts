import * as fs from 'fs';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bidiFactory = require('bidi-js');

const bidi = bidiFactory();

const ARABIC_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
// Fallback check matching characters whose Unicode Script is Arabic (which fontkit lays out RTL),
// excluding Common-script punctuation such as Arabic comma (U+060C), semicolon (U+061B), question mark (U+061F).
const ARABIC_RTL_SCRIPT_REGEX =
  /[\u0610-\u061A\u0620-\u065F\u0660-\u0669\u066E-\u06D5\u06EE-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
// Keep ISO dates/timestamps and international phone numbers strictly LTR inside RTL paragraphs
const LTR_ISOLATE_PATTERN =
  /\b\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?\b|\+\d[\d\s-]{6,}\d/g;
const BIDI_ISOLATE_CHARS = /[\u2066\u2069]/g;

export function containsArabic(text: string): boolean {
  return ARABIC_REGEX.test(text);
}

export interface PdfVisualRun {
  /** Exact text to pass to PDFKit with `{ features: [] }` so fontkit shapes and orders glyphs properly. */
  text: string;
  /** Logical bidi direction of this run. */
  direction: 'ltr' | 'rtl';
}

export interface PdfTextDrawOptions {
  width: number;
  align?: 'left' | 'right' | 'center';
  baseDirection?: 'ltr' | 'rtl';
  ellipsis?: boolean;
  lineBreak?: boolean;
  lineGap?: number;
}

interface FontkitLike {
  layout(str: string, features?: string[]): { direction?: string };
}

function getFontkitFont(doc: PDFKit.PDFDocument): FontkitLike | null {
  const internal = doc as unknown as { _font?: { font?: FontkitLike } };
  return internal?._font?.font ?? null;
}

function willFontkitLayoutRtl(text: string, fontkitFont?: FontkitLike | null): boolean {
  if (!text) return false;
  if (fontkitFont && typeof fontkitFont.layout === 'function') {
    try {
      return fontkitFont.layout(text, []).direction === 'rtl';
    } catch {
      // fall through to regex fallback
    }
  }
  return ARABIC_RTL_SCRIPT_REGEX.test(text);
}

function mirrorCharForRtl(ch: string): string {
  const mirrored: string | null = bidi.getMirroredCharacter(ch);
  return mirrored || ch;
}

/**
 * Splits a single logical line into visual left-to-right runs ready for PDFKit + fontkit.
 *
 * Key insight:
 * - Modern Arabic TTF fonts (including bundled Tajawal) use OpenType GSUB/GPOS tables
 *   (`init`, `medi`, `fina`, `rlig`, `liga`, `mark`) on standard Unicode Arabic (U+0600-U+06FF)
 *   and do NOT contain all isolated Presentation Forms-B codepoints (e.g. U+FE8D, U+FED1 -> .notdef).
 * - Furthermore, fontkit automatically shapes AND reverses any RTL-script run into visual LTR order.
 * - PDFKit's default `layout()` splits strings on spaces and concatenates words LTR, which scrambles
 *   multi-word Arabic sentences and misplaces spaces. Passing `features: []` bypasses PDFKit's
 *   space-splitting cache while preserving all default OpenType Arabic shaping features.
 * - Therefore, we run the Unicode Bidirectional Algorithm (UAX #9 via `bidi-js`) to split each line
 *   into pure same-level visual runs, mirror brackets in RTL runs, and hand each run to PDFKit in
 *   the exact order fontkit expects so every Arabic word, ligature, number, date, and punctuation mark
 *   renders with zero `.notdef` boxes and exact visual order.
 */
export function splitLineIntoVisualRuns(
  line: string,
  baseDirection: 'ltr' | 'rtl' = 'ltr',
  fontkitFont?: FontkitLike | null,
): PdfVisualRun[] {
  const str = String(line ?? '');
  if (!str) return [];

  if (baseDirection === 'ltr' && !containsArabic(str)) {
    return [{ text: str, direction: 'ltr' }];
  }

  const embedDir: 'ltr' | 'rtl' = baseDirection === 'rtl' || containsArabic(str) ? 'rtl' : 'ltr';
  const prepared =
    embedDir === 'rtl' ? str.replace(LTR_ISOLATE_PATTERN, (m) => `\u2066${m}\u2069`) : str;
  const levelsResult = bidi.getEmbeddingLevels(prepared, embedDir);
  const indices: number[] = bidi.getReorderedIndices(prepared, levelsResult);
  const levels: Uint8Array | number[] = levelsResult.levels;

  const runs: PdfVisualRun[] = [];
  let i = 0;

  while (i < indices.length) {
    const startLevel = levels[indices[i]] ?? 0;
    const isRtl = startLevel % 2 === 1;
    const groupIndices: number[] = [];

    while (i < indices.length && (levels[indices[i]] ?? 0) === startLevel) {
      groupIndices.push(indices[i]);
      i++;
    }

    if (isRtl) {
      // `groupIndices` are in visual LTR order (descending logical indices).
      // Reverse to recover logical order for fontkit's OpenType RTL shaping.
      const logicalText = [...groupIndices]
        .reverse()
        .map((idx) => mirrorCharForRtl(prepared[idx] ?? ''))
        .join('')
        .replace(BIDI_ISOLATE_CHARS, '');

      if (!logicalText) continue;

      if (willFontkitLayoutRtl(logicalText, fontkitFont)) {
        runs.push({ text: logicalText, direction: 'rtl' });
      } else {
        // Pure neutral/punctuation RTL run (e.g. " — ", ": ", "، ") — fontkit lays it out LTR,
        // so pass it already in visual LTR order with mirrored brackets.
        const visualText = groupIndices
          .map((idx) => mirrorCharForRtl(prepared[idx] ?? ''))
          .join('')
          .replace(BIDI_ISOLATE_CHARS, '');
        if (visualText) {
          runs.push({ text: visualText, direction: 'rtl' });
        }
      }
    } else {
      // Even level (LTR) — `groupIndices` are in ascending logical order.
      const logicalText = groupIndices
        .map((idx) => prepared[idx] ?? '')
        .join('')
        .replace(BIDI_ISOLATE_CHARS, '');

      if (!logicalText) continue;

      if (willFontkitLayoutRtl(logicalText, fontkitFont)) {
        // Arabic-Indic digits (٠-٩) have LTR bidi level but Arabic Unicode script, so fontkit
        // reverses them. Reverse upfront so fontkit's reversal restores exact LTR digit order.
        const preReversed = Array.from(logicalText).reverse().join('');
        runs.push({ text: preReversed, direction: 'ltr' });
      } else {
        runs.push({ text: logicalText, direction: 'ltr' });
      }
    }
  }

  return runs;
}

function measureRunWidth(doc: PDFKit.PDFDocument, runText: string): number {
  if (!runText) return 0;
  return doc.widthOfString(runText, { features: [] } as PDFKit.Mixins.TextOptions);
}

export function measurePdfLineWidth(
  doc: PDFKit.PDFDocument,
  line: string,
  baseDirection: 'ltr' | 'rtl' = 'ltr',
): number {
  const runs = splitLineIntoVisualRuns(line, baseDirection, getFontkitFont(doc));
  let total = 0;
  for (const run of runs) {
    total += measureRunWidth(doc, run.text);
  }
  return total;
}

function truncateLogicalLineToWidth(
  doc: PDFKit.PDFDocument,
  line: string,
  maxWidth: number,
  baseDirection: 'ltr' | 'rtl',
): string {
  if (measurePdfLineWidth(doc, line, baseDirection) <= maxWidth) {
    return line;
  }

  const ellipsisChar = '…';
  const chars = Array.from(line);
  let low = 0;
  let high = chars.length;
  let best = '';

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const candidate = `${chars.slice(0, mid).join('').trimEnd()}${ellipsisChar}`;
    if (measurePdfLineWidth(doc, candidate, baseDirection) <= maxWidth) {
      best = candidate;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return best || ellipsisChar;
}

function wrapLogicalParagraph(
  doc: PDFKit.PDFDocument,
  paragraph: string,
  maxWidth: number,
  baseDirection: 'ltr' | 'rtl',
): string[] {
  if (!paragraph) return [''];
  if (measurePdfLineWidth(doc, paragraph, baseDirection) <= maxWidth) {
    return [paragraph];
  }

  const words = paragraph.split(/(\s+)/).filter((part) => part.length > 0);
  const lines: string[] = [];
  let current = '';

  for (const part of words) {
    const isWhitespace = /^\s+$/.test(part);
    if (!current && isWhitespace) continue;

    const candidate = current + part;
    if (measurePdfLineWidth(doc, candidate.trimEnd(), baseDirection) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current.trimEnd()) {
      lines.push(current.trimEnd());
      current = '';
    }

    if (isWhitespace) continue;

    if (measurePdfLineWidth(doc, part, baseDirection) <= maxWidth) {
      current = part;
    } else {
      // Single word wider than maxWidth: break by characters
      let chunk = '';
      for (const ch of Array.from(part)) {
        if (measurePdfLineWidth(doc, chunk + ch, baseDirection) <= maxWidth) {
          chunk += ch;
        } else {
          if (chunk) lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    }
  }

  if (current.trimEnd()) {
    lines.push(current.trimEnd());
  }

  return lines.length > 0 ? lines : [''];
}

/**
 * Draws single-line or multi-line Arabic/Latin/mixed bidi text cleanly in PDFKit
 * using native OpenType font shaping (no Presentation Forms-B hacks) and UAX #9 bidi runs.
 * Returns the bottom Y coordinate after drawing.
 */
export function drawPdfText(
  doc: PDFKit.PDFDocument,
  input: unknown,
  x: number,
  y: number,
  options: PdfTextDrawOptions,
): number {
  const raw = String(input ?? '');
  const baseDirection: 'ltr' | 'rtl' =
    options.baseDirection ?? (containsArabic(raw) ? 'rtl' : 'ltr');
  const align = options.align ?? (baseDirection === 'rtl' ? 'right' : 'left');
  const lineHeight = doc.currentLineHeight(true) + (options.lineGap ?? 0);

  if (!raw) return y + lineHeight;

  const fontkitFont = getFontkitFont(doc);
  const singleLine = options.lineBreak === false || (options.ellipsis === true && !raw.includes('\n'));

  const lines: string[] = [];
  if (singleLine) {
    const firstLine = raw.split('\n')[0] ?? '';
    lines.push(
      options.ellipsis
        ? truncateLogicalLineToWidth(doc, firstLine, options.width, baseDirection)
        : firstLine,
    );
  } else {
    for (const para of raw.split('\n')) {
      lines.push(...wrapLogicalParagraph(doc, para, options.width, baseDirection));
    }
  }

  let curY = y;
  for (const line of lines) {
    if (line) {
      const runs = splitLineIntoVisualRuns(line, baseDirection, fontkitFont);
      const measured = runs.map((run) => ({
        text: run.text,
        width: measureRunWidth(doc, run.text),
      }));
      const totalWidth = measured.reduce((sum, r) => sum + r.width, 0);

      let curX = x;
      if (align === 'right') {
        curX = x + Math.max(0, options.width - totalWidth);
      } else if (align === 'center') {
        curX = x + Math.max(0, (options.width - totalWidth) / 2);
      }

      for (const run of measured) {
        if (!run.text) continue;
        doc.text(run.text, curX, curY, {
          lineBreak: false,
          features: [],
        } as PDFKit.Mixins.TextOptions);
        curX += run.width;
      }
    }
    curY += lineHeight;
  }

  return curY;
}

export interface PdfFontPaths {
  regular: string | null;
  bold: string | null;
}

function findFirstExisting(candidates: string[]): string | null {
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // ignore
    }
  }
  return null;
}

export function resolvePdfArabicFonts(): PdfFontPaths {
  const regular = findFirstExisting([
    path.resolve(__dirname, '../../../../assets/fonts/Tajawal-Regular.ttf'),
    path.resolve(__dirname, '../../../assets/fonts/Tajawal-Regular.ttf'),
    path.resolve(process.cwd(), 'assets/fonts/Tajawal-Regular.ttf'),
    path.resolve(process.cwd(), 'matager-backend/assets/fonts/Tajawal-Regular.ttf'),
    'C:\\Windows\\Fonts\\tahoma.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  ]);

  const bold = findFirstExisting([
    path.resolve(__dirname, '../../../../assets/fonts/Tajawal-Bold.ttf'),
    path.resolve(__dirname, '../../../assets/fonts/Tajawal-Bold.ttf'),
    path.resolve(process.cwd(), 'assets/fonts/Tajawal-Bold.ttf'),
    path.resolve(process.cwd(), 'matager-backend/assets/fonts/Tajawal-Bold.ttf'),
    'C:\\Windows\\Fonts\\tahomabd.ttf',
    'C:\\Windows\\Fonts\\arialbd.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  ]);

  return { regular, bold: bold || regular };
}
