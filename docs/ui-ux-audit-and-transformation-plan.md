# Matager EG UI/UX audit and transformation plan

## Audit snapshot

The frontend is a Next.js 14 App Router application in `matager-client`. It already has route families for the landing page, merchant dashboard, POS, public store discovery and per-store storefronts, wholesale marketplace, platform administration, scanner pairing, and account recovery/verification. Shared state is handled through Auth, StoreOwnerData, feature configuration, report center, theme, and language contexts. RTL is emitted on the server from the locale cookie; theme tokens are centralized under `src/theme` and `src/styles`.

The backend is a separate NestJS application in `matager-backend`. It owns authentication, tenant-scoped store access, POS checkout/returns/shifts, orders, catalog, storefront, marketplace/RFQ, payments through Kashier, subscriptions and admin governance. Subscription plans and calculations are exposed publicly by `GET /subscriptions/plans` and `POST /subscriptions/calculate`; those endpoints must remain the pricing authority.

## Existing experience and risks

- The route surface is broad and business functionality is already distributed across dedicated areas. Replacing it with a single generic shell would weaken workflows. Admin has a permission-aware shell; merchant operations use a sectioned workspace and a feature-aware top navigation; POS and storefront are separate surfaces.
- The design system already includes dual-theme semantic tokens, Arabic/English fonts, motion utilities, and reusable dashboard/admin components. The principal architecture opportunity is consolidation and consistent application of these foundations, not adding a second palette or component library.
- Marketing content includes a staging testimonial dataset that explicitly says it must be replaced with verified customer stories. The landing page also lists payment, shipping, ERP, and commerce integrations without evidence that those connectors exist, and contains sample operational figures that can be mistaken for Matager metrics.
- Several Arabic labels in older components appear as mojibake in source, which can surface as unreadable copy. This affects shared navigation, pricing, marketing, and admin strings and needs a dictionary-led repair pass.
- The landing page has a rich, interactive section system and existing account/signup flows. The pricing calculator currently reads a client-side plan catalog even though the backend exposes authoritative plan data and calculations.
- The public marketing page and authenticated operational screens share root providers. Storefronts are dynamically rendered by tenant slug and should retain store-configured presentation rather than inherit a merchant-console shell.

## Information architecture to preserve and refine

| Surface | Current route family | UX emphasis |
| --- | --- | --- |
| Public marketing and account entry | `/`, `/landing`, auth modal, reset and verification routes | Explain the connected commerce product, verified capabilities, signup and plan discovery |
| Merchant workspace | `/dashboard` | Daily overview, orders, catalog/inventory, finance, customers, storefront, reports and settings |
| POS | `/cashier` | Product lookup, scanner input, cart, checkout, shift and receipt flows |
| Customer storefront | `/store/[storeSlug]` | Store identity, discovery, product detail, account, tracking and shopping |
| Wholesale marketplace | `/marketplace`, `/wholesaler` | Supplier/catalog discovery, cart, orders, RFQ and seller management |
| Platform operations | `/admin` and nested routes | Permission-aware merchant, commerce, finance, subscription, security and health operations |

## Design direction

The new visual direction is **Cairo Modernist**: warm limestone surfaces, deep teal interaction color, restrained copper emphasis, quiet dividers, dense editorial typography, and clear data hierarchy. Tokens continue to use the existing semantic theme contract so light/dark parity remains global. Layouts should be workspace-oriented, with compact persistent navigation for merchant operations and task-specific canvases for POS, shopping, wholesale, and platform governance. Marketing previews are illustrative, labeled as sample data, and separated from account data.

## Controlled implementation sequence

1. **Implemented:** Add a bilingual `/design-system` gallery for color, typography, controls, data density, and states. Refine semantic theme tokens for both modes.
2. **Implemented:** Rebuild the marketing plan calculator around public `GET /subscriptions/plans` and `POST /subscriptions/calculate`; no client-side price catalog is used for displayed totals.
3. **Implemented:** Replace unsupported hero, footer, and demo claims with grounded copy; label showcase cards and figures as illustrative sample previews.
4. **Implemented:** Add a collapsible merchant navigation rail with active/permission-aware sections, collapsed tooltips, and compact store context while preserving section behavior.
5. **Remaining:** Apply the new architecture consistently to all POS, storefront, marketplace, and admin screens; repair legacy bilingual copy throughout those modules.
6. **Remaining:** Verify authenticated business workflows against seeded accounts and live backend services, plus responsive browser review across all module shells.

## Known constraints

This is a large cross-surface product program. The interface has been inspected in the browser for the public page and design-system gallery, but the full application has not been audited against seeded roles across all routes. Actual third-party customer connectors, customer testimonials, and live business metrics were not verified in source; they must not be advertised as available. No backend contract changes were made.

## Verification for the first implementation tranche

- `npm test`: passed; dashboard and storefront dictionaries each have matching English/Arabic key sets.
- `npm run typecheck`: passed.
- `npm run build`: compilation and type validation completed, but page-data collection failed with Next.js `PageNotFoundError` (`/admin/marketplace`, then `/_document`) while development servers were sharing the `.next` output. A clean production build still needs to be run with the dev server stopped.
- `npm run lint`: could not run non-interactively because this checkout has no ESLint configuration; `next lint` opened the first-run setup prompt.
- Public landing page rendered in Arabic and English; Arabic layout and plan totals from the live local API were observed on port 3000. The local API CORS configuration rejects the separate visual-review port 3001, so plan fetches there correctly show a recoverable unavailable state. Authenticated workflows, payment callbacks, and every module’s responsive behavior remain unverified.

