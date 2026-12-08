# Matager EG — Storage & CDN Architecture

## Backend-Managed File Storage (`matager-backend/src/modules/storage`)
- Implements `StorageProvider` (`upload`, `delete`, `getPublicUrl`, `getSignedUrl`).
- **Security Controls:**
  - Enforces allowed MIME types (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`).
  - Validates file **magic bytes** (never trusts file extensions alone).
  - Enforces `MAX_UPLOAD_SIZE_MB` size limit.
  - Generates sanitized, path-traversal-safe object keys (`<tenant>/<folder>/<timestamp>-<random><ext>`).
  - Tracks file ownership in PostgreSQL (`StoredFile`).
- **CDN Delivery:**
  - Public assets are served via `CDN_BASE_URL` with `Cache-Control: public, max-age=31536000, immutable`.
  - Private assets use HMAC-SHA256 time-limited signed URLs (`GET /api/v1/uploads/:fileId/signed-url`).
