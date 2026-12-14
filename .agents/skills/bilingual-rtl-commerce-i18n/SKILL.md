---
name: bilingual-rtl-commerce-i18n
description: >-
  Enforces 100% English/Arabic (EN/AR) translation parity, SSR-safe RTL
  mirroring, Arabic typography rules, and Arabic-safe PDF/email/barcode
  rendering across matager-client and matager-backend. Use when adding user-facing
  copy, forms, validation messages, storefront/dashboard labels, transactional
  emails, or PDF/Excel/thermal receipt exports.
---

# Goal

Deliver seamless, native-grade English (LTR) and Arabic (RTL) experiences across every Matager EG touchpoint—web surfaces, validation messages, transactional emails, and printable receipts/PDF reports—with zero missing keys, layout-shift glitches, or broken Arabic glyph rendering.

# Instructions

1. **Keep All Frontend Translation Dictionaries in 100% EN/AR Parity**
   - Route user-facing copy through the appropriate dictionary instead of hardcoding strings:
     - Dashboard & merchant console: `matager-client/src/lib/i18n.ts` (`dashboardTranslations`)
     - Customer storefront: `matager-client/src/lib/storefront-i18n.ts` (`storefrontTranslations`)
     - Shared / landing localization: `matager-client/src/i18n/translations.ts` & `LanguageContext.tsx`
     - Form validation & regional data: `matager-client/src/lib/validation.ts` & `src/data/arab-countries.json` (22 Arab countries)
   - Whenever adding, renaming, or removing a key in `en`, make the exact mirror update in `ar` in the same edit.
   - Immediately run `npm test` in `matager-client/` (executes `scripts/test-i18n-keys.js`) to verify 100% key-set parity across `dashboardTranslations` and `storefrontTranslations`.

2. **Preserve SSR RTL Hydration & Logical CSS Layout**
   - Root layout (`matager-client/src/app/layout.tsx`) reads the `matager-locale` cookie on SSR to emit `<html lang="ar" dir="rtl">` or `<html lang="en" dir="ltr">`. Never assume `dir="ltr"` during SSR or hardcode `left`/`right` positioning.
   - Use Tailwind logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`, `rounded-s-*`, `rounded-e-*`) so sidebars, drawers, badges, and chevrons mirror automatically in RTL.
   - Explicitly flip directional icons (arrows, chevrons, back buttons) with `rtl:rotate-180` where semantically directional, while keeping universal icons (checkmarks, clocks, barcodes, phone numbers) unflipped.
   - Wrap phone numbers, SKUs, order numbers, and currency/IBAN strings in `dir="ltr"` / `unicode-bidi: isolate` when embedded inside Arabic sentences so punctuation and signs render cleanly.

3. **Respect Arabic Typography & Regional Formatting**
   - Use `IBM Plex Sans Arabic` (already bound to `[lang="ar"]` and `[dir="rtl"]` in `matager-client/src/theme/tokens.css`).
   - Never apply negative `letter-spacing` (`tracking-tight`, `tracking-tighter`, negative `em`) to Arabic text—cursive ligatures break when compressed.
   - Format MENA currencies (`EGP`, `SAR`, `AED`, `OMR`, `BHD`, `KWD`, `QAR`) and VAT displays cleanly for both `en` and `ar` locales.

4. **Handle Arabic Properly in Backend Emails & Printable Documents**
   - **Transactional Emails (`matager-backend/src/modules/mail/`):** Use `MailTemplates` for bilingual EN/AR RTL HTML + plain-text templates, escape all dynamic user fields against HTML XSS, and pass a `dedupKey` (`mail:dedup:<key>`).
   - **PDF Reports, Receipts & Barcodes (`matager-backend/src/modules/reports/`, `barcode/`):** When rendering Arabic text with `pdfkit`, always process strings through `arabic-persian-reshaper` and `bidi-js` and embed an Arabic-capable font so glyphs connect and read right-to-left instead of rendering disconnected or reversed.

# Constraints

- **No Parity Failures:** Never finish a frontend task while `npm test` (`scripts/test-i18n-keys.js`) fails in `matager-client/`.
- **No Hardcoded Visible Copy:** Never leave untranslated English placeholders, button labels, toast messages, or empty states in JSX.
- **No Raw Arabic Strings in PDFKit:** Never pass unreshaped Arabic strings directly into `pdfkit` text calls.
- **No Directional CSS Leaks:** Avoid `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*` on asymmetric layouts unless intentionally pinned regardless of locale.
