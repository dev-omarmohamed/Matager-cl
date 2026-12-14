---
name: bespoke-ui-architect
description: >-
  Guides anti-generic, precision UI design and implementation in matager-client
  (Next.js 14 App Router, Tailwind CSS 3.4, CSS design tokens, Framer Motion,
  GSAP, and Lenis). Use when creating or redesigning pages, components, modals,
  drawers, dashboards, POS screens, storefronts, or marketing sections, or when
  auditing visual hierarchy, typography, micro-interactions, theme parity, and
  empty/loading/error states.
---

# Goal

Produce distinctive, surface-appropriate interfaces for Matager EG that feel like a crafted precision commerce platform rather than a generic AI-generated template. Every component must honor Matager's dual-theme Executive Slate / Dark-Obsidian token system, bilingual EN/AR typography, and surface-specific ergonomics across `/landing`, `/dashboard`, `/cashier`, `/storefront`, `/wholesaler`, and `/admin`.

# Instructions

1. **Identify the Target Surface & Visual Grammar**
   Before writing JSX or CSS, align layout density and hierarchy to the surface:
   - **`/landing` (Editorial Marketing & Onboarding):** Use asymmetrical splits, layered device showcases, restrained atmospheric radials (`--gradient-atmospheric`), and high-contrast display typography. Avoid generic centered-hero + 3-equal-card icon rows.
   - **`/dashboard` & `/admin` (Precision Data Console):** Use crisp hairline borders (`--color-border-subtle`, `--border-default`), scannable KPI strips (`KpiCard`), sticky hash-synced navigation, and compact tabular data density with tabular numerals (`tabular-nums`).
   - **`/cashier` (High-Speed POS Terminal):** Prioritize large tactile hit targets, keyboard-wedge barcode focus states, high-contrast payment/change math, zero-latency cart updates, and clean `@media print` thermal receipt output.
   - **`/storefront` (Multi-Tenant Customer Commerce):** Respect store-configured themes via `StorefrontThemeShell`, smooth draggable carousels, clear price/promo hierarchy, and thumb-friendly dock/drawer navigation.
   - **`/wholesaler` (B2B Sourcing Console):** Emphasize MOQ badges, tiered volume pricing ladders, and clear inquiry status progression (`NEW` → `QUOTED` → `ACCEPTED` / `DECLINED`).

2. **Bind Strictly to Matager Design Tokens & Dual-Theme Parity**
   - Read and reuse tokens from `matager-client/src/theme/tokens.css`, `matager-client/src/styles/design-tokens.css`, and `matager-client/tailwind.config.ts`.
   - Use semantic CSS variables (`--color-canvas`, `--color-surface`, `--color-surface-elevated`, `--color-text-primary`, `--color-text-secondary`, `--color-border`, `--color-status-*`) or Tailwind theme aliases (`bg-canvas`, `bg-surface`, `border-line`, `text-brand-blue`) instead of raw hex colors or default Tailwind gray/indigo palettes.
   - Verify visual legibility and contrast in both `[data-theme="dark"]` and `[data-theme="light"]` without relying on flash-prone client-only theme hacks (`noFlashScript.ts` handles first paint).

3. **Enforce Intentional Bilingual Typography & Hierarchy**
   - Pair `Plus Jakarta Sans` (`--font-heading` / `--font-display`) with `Inter` (`--font-ui` / `--font-body`) for Latin (`en`), and `IBM Plex Sans Arabic` for Arabic (`ar` / `[dir="rtl"]`).
   - Establish a clear 3-level visual hierarchy on every view (primary anchor metric/title, secondary contextual metadata, tertiary muted controls) using the project's `--text-*` and `--leading-*` scales.
   - Preserve `0px` letter-spacing (`--tracking-*`) and elevated line-heights in `[dir="rtl"]` so Arabic cursive glyphs never break or collide.

4. **Craft Purposeful Micro-Interactions & Reduced-Motion Safety**
   - Use the existing motion stack (`framer-motion`, `gsap` / `@gsap/react`, `lenis`) with custom easing tokens (`--ease-spring`, `--ease-expo`, `--duration-fast` / `--duration-base`).
   - Animate state transitions that communicate cause-and-effect (drawer entry, cart item addition, tab indicator slide, filter transitions) rather than decorative bounce or spin loops.
   - Respect `prefers-reduced-motion` and integrate `matager-client/src/hooks/useReducedMotion.ts` for any JS-driven animation.

5. **Design Complete Empty, Loading, and Error States**
   Every async view, table, drawer, or modal must ship with all four states styled to match the surface:
   - **Loading:** Structural skeletons matching final layout geometry (avoid generic centered spinning circles alone).
   - **Empty:** Contextual icon (`lucide-react`), concise bilingual copy explaining *why* it is empty, and a direct primary action CTA.
   - **Error:** Clear recovery messaging mapped from `ApiError` (`src/lib/api-client.ts`) with a non-destructive retry action.
   - **Populated / Active:** Clear focus rings, hover elevation (`--shadow-card-hover`), and disabled/in-flight button states to prevent double-submission.

6. **Validate Layout, RTL, and Build Integrity**
   - Use CSS logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`) so layouts mirror cleanly in RTL.
   - Run `npm run typecheck` and `npm run lint` in `matager-client/` after UI changes.

# Constraints

- **No Generic AI Clichés:** Never generate default purple-to-pink gradients, unprompted glassmorphism blobs, boilerplate 3-column feature cards with stock emojis, or flat unstyled HTML tables.
- **No Hardcoded Palette Drift:** Do not introduce arbitrary Tailwind color families (e.g., `bg-indigo-600`, `bg-slate-900`) when a Matager semantic token or `tokens.css` variable exists.
- **No Unlocalized Strings:** Never hardcode visible English-only or Arabic-only UI labels; route copy through `LanguageContext` / `dashboardTranslations` / `storefrontTranslations`.
- **No Client-Side Auth or Secret Leaks:** Keep UI components purely presentational over `api-client.ts` and `AuthContext`; never read tokens from `localStorage` or embed private keys.
- **No Motion Accessibility Regressions:** Never ship mandatory continuous animations that ignore `prefers-reduced-motion`.
