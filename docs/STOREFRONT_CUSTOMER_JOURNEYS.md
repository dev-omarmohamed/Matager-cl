# Matager EG — Customer Storefront Journeys

## Journey 1: Store Discovery & Multi-Tenant Resolution
1. Customer visits `merchant.matager.eg`, `merchant-domain.com`, `/store/merchant`, or legacy `/storefront?storeId=merchant`.
2. Next.js middleware resolves subdomain/custom domain and rewrites to `/store/:slug`.
3. Backend `StorefrontResolverService` resolves the tenant, verifies `status` is `ACTIVE`/`TRIAL` and `storefront.enabled !== false`, and returns sanitized store branding, theme tokens, navigation, policies, and homepage sections.
4. Customer sees a branded store in Arabic (RTL) or English (LTR) with merchant colors, logo, hero banner, featured categories, and live products.

## Journey 2: Product Discovery, Filtering & Arabic Search
1. Customer clicks a category in the header/mega-menu or navigates to `/store/:slug/products`.
2. Customer types an Arabic or English query (e.g., `تيشيرت`, `تيشرت`, `iphone`, or SKU) into the search bar.
3. Autocomplete displays matching products with thumbnails and prices.
4. On the PLP, customer filters by Category, Brand, Price Range, In Stock, or On Sale, and sorts by Featured, Newest, Price Low-High, Price High-Low, or Discount.
5. Filters sync to the URL so browser back/forward and shared links preserve exact results.

## Journey 3: Product Evaluation & Variant Selection (PDP)
1. Customer opens `/store/:slug/product/:productId`.
2. Page renders server-side SEO metadata (`title`, `description`, `og:image`, canonical URL, JSON-LD `Product` & `Offer`).
3. Customer inspects gallery images (with fullscreen zoom) and selects real product variants (e.g., Size + Color or Storage Capacity).
4. Price, SKU, image, and available stock update dynamically per selected variant. Out-of-stock variants cannot be added to cart; instead, customer can subscribe to a Back-in-Stock alert.
5. Customer reads verified customer reviews, asks a product question, checks delivery/return policies, or chats with the store via WhatsApp (using the store's actual configured phone number).

## Journey 4: Shopping Cart & Coupon Application
1. Customer adds items to cart (opens Cart Drawer or visits `/store/:slug/cart`).
2. Cart is scoped strictly to the current store (never mixing items from different merchants during checkout).
3. Cart revalidates live product availability and current prices before checkout, alerting the customer if any item changed price or went out of stock.
4. Customer enters a promo code (`PERCENTAGE`, `FIXED_AMOUNT`, or `FREE_SHIPPING`), validated server-side against store rules and minimum order amount.
5. If a guest logs in, guest cart items merge safely with their saved customer cart.

## Journey 5: Egyptian Conversion-Focused Checkout & Payment
1. Customer proceeds to `/store/:slug/checkout` (as guest when enabled, or signed-in customer with prefilled saved address).
2. Customer enters/selects Egyptian delivery details: Full Name, Egyptian Mobile (`01[0125]XXXXXXXX`), Governorate (all 27 Egyptian governorates), City/District, Street, Building, Floor, Apartment, Landmark, and Delivery Notes.
3. System fetches live shipping quote (`GET /storefront/:storeKey/shipping/quote`) showing exact delivery fee, free-shipping threshold progress, estimated delivery window, and optional branch pickup.
4. Customer chooses from merchant-enabled payment methods only:
   - **Cash on Delivery (COD)**: Enforces merchant COD cap, zone eligibility, and optional COD fee.
   - **Online Payment (Kashier — Cards & Mobile Wallets)**: Creates `PENDING_PAYMENT` order with `Idempotency-Key`, initiates Kashier HPP session, redirects customer while preserving cart recovery until payment is verified.
   - **Manual Transfer (InstaPay / Bank Transfer)**: Displays merchant transfer instructions, accepts customer transfer reference & optional receipt note, creates order with `PENDING_VERIFICATION` payment status (never auto-marked paid).
5. Backend computes final subtotal, promo discount, shipping fee, COD fee, tax (respecting `taxExempt`/`taxRateOverride`/`taxInclusive`), and total inside an atomic Firestore transaction, decrementing stock and logging `InventoryMovement`.

## Journey 6: Confirmation, Payment Recovery & Live Order Tracking
1. Customer lands on `/store/:slug/order-confirmation?order=...`.
2. For Kashier returns, page verifies payment status directly from backend (never trusting query params alone). If `FAILED` or `CANCELLED`, customer can retry online payment, switch to COD, or return to cart without losing items.
3. Customer tracks order anytime at `/store/:slug/track` by entering Order Number + Phone Number, viewing the real backend fulfillment timeline (`Pending` -> `Confirmed` -> `Preparing` -> `Shipped` -> `Delivered`).

## Journey 7: Customer Account, Self-Service Cancellation & Returns
1. Customer signs in or registers at `/store/:slug/account`.
2. Customer manages profile, saved Egyptian delivery addresses, synced wishlist, and full order history.
3. For eligible orders (`PENDING` / `CONFIRMED` before shipping), customer can request self-service cancellation (restocks inventory and writes `InventoryMovement`).
4. For `DELIVERED` orders, customer can submit a Return Request (selecting items, quantities, reason, and notes), which flows directly into the merchant's order/return management workflow.
