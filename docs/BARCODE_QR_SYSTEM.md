# Matager EG — Centralized Barcode & QR Code System

## 1. Architecture Overview

The Matager EG Barcode & QR Management System is a unified, multi-tenant infrastructure spanning `matager-backend` (NestJS 10.4 + Cloud Firestore + Redis) and `matager-client` (Next.js 14 + React + TypeScript + Tailwind CSS).

Every scanning channel — **Desktop/Laptop Webcam**, **Wireless Smartphone Scanner**, **USB/Bluetooth HID Keyboard-Wedge Scanner**, and **Manual Entry** — feeds into one centralized backend lookup and validation pipeline (`POST /api/v1/stores/:storeId/barcode/scan`).

---

## 2. Supported Formats

### 1D Barcodes
| Format | Use Case | Checksum / Validation |
|---|---|---|
| **EAN-13** | Standard retail products (in-store prefix `200`–`299` for auto-generated) | 13 digits + GS1 Mod-10 check digit |
| **EAN-8** | Compact retail items (prefix `20`–`29`) | 8 digits + GS1 Mod-10 check digit |
| **UPC-A** | North American / global retail GTIN-12 | 12 digits + GS1 Mod-10 check digit |
| **UPC-E** | Zero-suppressed compact UPC | 8 digits expanded to UPC-A + Mod-10 check digit |
| **Code 128** | Internal merchant SKUs, alphanumeric labels | 1–80 printable ASCII characters |
| **Code 39** | Industrial / warehouse tags | 1–48 uppercase alphanumeric + `- . $ / + %` |
| **ITF-14** | Outer cartons / shipping cases | 14 digits + GS1 Mod-10 check digit |
| **GS1-128** | Supply chain / batch / lot (`(01)...(10)...`) | Valid GS1 Application Identifiers + GTIN-14 check digit |

### QR Codes
- **Customer Storefront Shareable QR (`STOREFRONT_URL`)**: Encodes `/store/:storeSlug/products/:productId` (with optional `?variant=...`) or `/store/:storeSlug`.
- **Internal Signed Verifiable QR (`SIGNED_TOKEN`)**: Encodes compact HMAC-SHA256 signed payload `MTG1.<base64url>.<sig>` bound to `storeId`, `entityType`, `entityId`, and optional `exp`. Used for Products, Variants, Inventory, Orders, Shipments, and Returns without exposing sensitive credentials or customer PII.

---

## 3. Smartphone-to-Desktop Wireless Scanner

Merchants can turn any personal smartphone into a wireless barcode/QR scanner with **no native app install** and **no same-Wi-Fi requirement** (works over 4G/5G or any separate Wi-Fi network):

1. Open **POS (`/cashier`)** or **Inventory Scan Operations** on desktop and click **Connect Phone Scanner**.
2. The backend generates a 256-bit cryptographically random one-time pairing token (5-minute TTL) + 6-character fallback code, storing only its SHA-256 hash in Firestore (`ScannerPairingSession`).
3. Scan the pairing QR with the phone's camera (opens `/scanner/pair?sid=...&tok=...`) or open `/scanner` and enter the 6-character code.
4. The backend atomically consumes the one-time token and issues a revocable, session-scoped `X-Scanner-Device-Token` (8-hour max TTL).
5. Every barcode/QR scanned by the phone is sent to `POST /api/v1/scanner/remote/scan`, validated server-side against the paired tenant, deduplicated by `clientEventId`, rate-limited (90 scans/min), and broadcast immediately to the desktop over an authenticated **Server-Sent Events (SSE)** stream (backed by **Redis Pub/Sub** across instances, with in-process `EventEmitter` fallback).
6. Desktop processes the scan through the unified handler and acknowledges receipt (`POST .../events/:eventId/ack`). Desktop operators can revoke/disconnect the device at any instant.

---

## 4. Physical USB & Bluetooth Scanners

Handled by the centralized `useKeyboardWedgeScanner` hook:
- Detects rapid hardware keystrokes (`< 80ms` default interval) terminated by `Enter`, `Tab`, or both.
- Automatically ignores typing inside `<input>`, `<textarea>`, `<select>`, and `contentEditable` elements.
- Configurable per store in **Dashboard → Settings → Cashier Policy → Barcode & Scanner Configuration**.

---

## 5. Module Integration Matrix

| Module | Barcode / QR Capabilities | Files |
|---|---|---|
| **Products & Variants** | Auto-generate (8 formats), manual assign with checksum & duplicate validation, per-variant barcodes, Storefront & Signed QR, PNG/SVG download, audit history, scan-to-find | `InventoryPanel.tsx`, `ProductBarcodeManagerModal.tsx` |
| **Inventory & Receiving** | Scan-driven Receiving (with expected qty comparison), Stock Count / Cycle Count, Stock Adjustments, Damaged/Quarantine, Inter-Branch Transfers via authoritative `PosInventoryService` | `InventoryScanOperationsModal.tsx`, `pos-inventory.service.ts` |
| **POS Cashier** | Camera scanner, Wireless Phone Scanner (live paired status), USB/Bluetooth HID, Manual entry, variant & unit barcode matching, real QR code on printed receipts | `PosCashierWorkspace.tsx`, `PosReceiptModal.tsx` |
| **Sales & Returns** | Scan receipt QR or product barcode to look up transactions and process returns under existing authorization & manager PIN rules | `PosTransactionsModal.tsx` |
| **Orders & Fulfillment** | Signed Order/Shipment QR (zero PII), Scan-Order-QR lookup, Scan-to-Pick-and-Pack item verification | `OrderDetailsModal.tsx`, `RecentOrders.tsx` |
| **Customer Storefront** | Shareable Product QR modal with PNG download respecting tenant routing | `ProductDetailPageClient.tsx` |
| **Settings** | Store-wide scanner defaults (method, format, sound, vibration, continuous mode, HID terminator) | `CashierPolicyTab.tsx` |
| **Labels & Printing** | 7 built-in presets (Thermal 38×25, 50×30, 100×60, QR-only, Barcode-only, A4 24-up, A4 40-up) + custom templates, live preview, single & bulk print | `LabelPrintModal.tsx`, `label-template.service.ts` |

---

## 6. HTTPS, Browser Permissions & Environment Variables

### Camera Permissions & HTTPS
- Browser `navigator.mediaDevices.getUserMedia` requires a **Secure Context** (`https://` in production, or `http://localhost` during local development).
- `matager-client/src/middleware.ts` sets `Permissions-Policy: camera=(self), microphone=(), geolocation=()` so same-origin camera scanning is allowed while blocking third-party iframes.
- Mobile iOS Safari and Android Chrome require explicit user gesture to activate camera and Web Audio feedback (handled cleanly on `/scanner`).

### Optional Environment Variables (`matager-backend`)
- `QR_SIGNING_SECRET` — Dedicated HMAC-SHA256 secret for internal signed QR tokens (defaults to `JWT_ACCESS_SECRET` if unset).
- `FRONTEND_URL` — Public HTTPS origin of `matager-client` used to construct pairing and storefront QR URLs.
- `REDIS_URL` & `REDIS_ENABLED=true` — Enables multi-instance Redis Pub/Sub for wireless phone scanner real-time delivery (automatically degrades to in-process `EventEmitter` when Redis is disabled).

---

## 7. API Endpoints Reference

### Store-Scoped Authenticated Endpoints (`/api/v1/stores/:storeId/barcode/*`)
- `GET /identifiers` — List barcode & QR identifiers
- `POST /generate` — Auto-generate unique valid barcode for product/variant/unit
- `POST /qr/generate` — Generate signed or storefront URL QR (reuses active valid QR unless `forceRegenerate`)
- `POST /assign` — Manually assign & validate barcode (enforces tenant uniqueness)
- `PATCH /identifiers/:identifierId` — Update code, format, or primary flag
- `DELETE /identifiers/:identifierId` — Soft-deactivate identifier & sync `Product`
- `GET /history/:entityId` — Identifier lifecycle & audit history
- `GET /render?code=...&format=...&output=png|svg` — Server-side `bwip-js` PNG/SVG rendering
- `POST /scan` — Unified Scan Processing Engine
- `POST /scanner/sessions` — Create smartphone pairing QR session
- `GET /scanner/sessions` — List active/recent pairing sessions
- `GET /scanner/sessions/:sessionId/stream` — Authenticated SSE real-time stream
- `POST /scanner/sessions/:sessionId/events/:eventId/ack` — Acknowledge received scan
- `DELETE /scanner/sessions/:sessionId` — Revoke paired smartphone session
- `GET /labels/templates`, `POST /labels/templates`, `DELETE /labels/templates/:id` — Label templates
- `GET /settings`, `PATCH /settings` — Store scanner settings

### Remote Smartphone Endpoints (`/api/v1/scanner/remote/*`)
- `POST /claim` — Claim pairing session via one-time QR token or 6-char code
- `POST /scan` — Submit scanned code (`X-Scanner-Device-Token` header)
- `POST /heartbeat` — Keep session alive & verify active status
- `POST /disconnect` — Gracefully disconnect smartphone

### Authoritative Inventory Operations (`/api/v1/stores/:storeId/pos/inventory/operations`)
- `POST /operations` — Transactional `RECEIVING`, `STOCK_COUNT`, `ADJUSTMENT`, `DAMAGED`, `QUARANTINE`, `TRANSFER`
