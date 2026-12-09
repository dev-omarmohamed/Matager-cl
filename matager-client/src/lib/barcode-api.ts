import { apiClient, getAccessToken } from "./api-client";

export type BarcodeFormat =
  | "EAN13"
  | "EAN8"
  | "UPCA"
  | "UPCE"
  | "CODE128"
  | "CODE39"
  | "ITF14"
  | "GS1_128"
  | "QR";

export type OneDBarcodeFormat = Exclude<BarcodeFormat, "QR">;

export type BarcodeEntityType =
  | "PRODUCT"
  | "VARIANT"
  | "UNIT_CONVERSION"
  | "INVENTORY"
  | "ORDER"
  | "SHIPMENT"
  | "STORE"
  | "RECEIVING"
  | "RETURN";

export type ScanSource = "CAMERA" | "PHONE_REMOTE" | "KEYBOARD_WEDGE" | "MANUAL";

export type ScanContext =
  | "POS"
  | "INVENTORY"
  | "RECEIVING"
  | "STOCK_COUNT"
  | "TRANSFER"
  | "ORDER"
  | "FULFILLMENT"
  | "RETURN"
  | "PRODUCT"
  | "GENERAL";

export interface BarcodeIdentifier {
  id: string;
  storeId: string;
  code: string;
  normalizedCode: string;
  kind: "BARCODE" | "QR";
  format: BarcodeFormat;
  source: "GENERATED" | "MANUAL" | "EXTERNAL";
  entityType: BarcodeEntityType;
  entityId: string;
  productId?: string | null;
  variantId?: string | null;
  unitOfMeasure?: string | null;
  isPrimary: boolean;
  status: "ACTIVE" | "INACTIVE" | "REVOKED";
  qrPayload?: string | null;
  qrMode?: "SIGNED_TOKEN" | "STOREFRONT_URL" | null;
  expiresAt?: string | null;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScanResolutionResult {
  eventId: string;
  clientEventId: string;
  found: boolean;
  status: "RESOLVED" | "NOT_FOUND" | "INVALID" | "DUPLICATE_IGNORED";
  rawValue: string;
  normalizedValue: string;
  detectedFormat: BarcodeFormat | "UNKNOWN";
  context: ScanContext;
  source: ScanSource;
  entityType?: BarcodeEntityType;
  entityId?: string;
  label?: string;
  warnings: string[];
  error?: string;
  product?: Record<string, unknown> | null;
  matchedVariant?: Record<string, unknown> | null;
  matchedUnit?: string | null;
  order?: Record<string, unknown> | null;
  store?: Record<string, unknown> | null;
  posCartPreview?: {
    productId: string;
    variantId: string | null;
    name: string;
    nameAr: string;
    sku: string;
    barcode: string;
    unitOfMeasure: string;
    unitPrice: number;
    availableQty: number;
    isActive: boolean;
    sellingChannel: string;
  } | null;
}

export interface PairingSessionCreated {
  sessionId: string;
  status: "PENDING" | "PAIRED" | "DISCONNECTED" | "EXPIRED" | "REVOKED";
  context: ScanContext;
  pairingCode: string;
  pairingUrl: string;
  qrPayload: string;
  pairingExpiresAt: string;
  expiresAt: string;
}

export interface PairingSessionStatus {
  sessionId: string;
  storeId: string;
  storeName: string;
  context: ScanContext;
  status: "PENDING" | "PAIRED" | "DISCONNECTED" | "EXPIRED" | "REVOKED";
  deviceId: string | null;
  deviceName: string | null;
  pairedAt: string | null;
  lastHeartbeatAt: string | null;
  pairingExpiresAt: string;
  expiresAt: string;
  revokedAt: string | null;
  scanCount: number;
  createdAt: string;
}

export interface ClaimedPhoneSession {
  sessionId: string;
  storeId: string;
  storeName: string;
  context: ScanContext;
  deviceId: string;
  deviceName: string;
  deviceToken: string;
  expiresAt: string;
}

export interface LabelTemplate {
  id: string;
  storeId: string;
  presetKey?: string | null;
  name: string;
  nameAr: string;
  widthMm: number;
  heightMm: number;
  pageFormat: "THERMAL" | "A4" | "LETTER";
  columns: number;
  rows: number;
  gapMm: number;
  marginMm: number;
  fontSizePt: number;
  showStoreLogo: boolean;
  showProductName: boolean;
  showVariantName: boolean;
  showSku: boolean;
  showBarcode: boolean;
  showQrCode: boolean;
  showPrice: boolean;
  showCurrency: boolean;
  barcodeFormat: BarcodeFormat;
  customFooter?: string | null;
  isDefault: boolean;
  isSystemPreset?: boolean;
}

export interface ScannerSettings {
  defaultMethod: "CAMERA" | "PHONE_REMOTE" | "KEYBOARD_WEDGE" | "MANUAL";
  enabledFormats: BarcodeFormat[];
  soundFeedback: boolean;
  vibrationFeedback: boolean;
  continuousScanning: boolean;
  duplicateScanBehavior: "INCREMENT_QUANTITY" | "IGNORE_WITHIN_COOLDOWN" | "PROMPT";
  duplicateCooldownMs: number;
  keyboardWedgeEnabled: boolean;
  keyboardWedgeTerminator: "ENTER" | "TAB" | "BOTH";
  keyboardWedgeMaxCharIntervalMs: number;
  phoneAutoReconnect: boolean;
  defaultLabelTemplateId: string;
  defaultBarcodeFormat: OneDBarcodeFormat;
}

export interface RemoteStreamEvent {
  type:
    | "session_state"
    | "session_paired"
    | "scan"
    | "scan_ack"
    | "heartbeat"
    | "session_disconnected"
    | "session_revoked"
    | "ping";
  sessionId: string;
  timestamp: string;
  payload?: Record<string, unknown>;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

export const barcodeApi = {
  // ── Identifiers ──
  listIdentifiers(
    storeId: string,
    params?: { entityType?: BarcodeEntityType; entityId?: string; productId?: string; status?: string; kind?: string },
  ) {
    const qs = new URLSearchParams();
    if (params?.entityType) qs.set("entityType", params.entityType);
    if (params?.entityId) qs.set("entityId", params.entityId);
    if (params?.productId) qs.set("productId", params.productId);
    if (params?.status) qs.set("status", params.status);
    if (params?.kind) qs.set("kind", params.kind);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiClient.get<BarcodeIdentifier[]>(`/stores/${storeId}/barcode/identifiers${suffix}`);
  },

  generateBarcode(
    storeId: string,
    payload: {
      format: OneDBarcodeFormat;
      entityType: BarcodeEntityType;
      entityId: string;
      productId?: string;
      variantId?: string;
      unitOfMeasure?: string;
      prefix?: string;
      setPrimary?: boolean;
    },
  ) {
    return apiClient.post<BarcodeIdentifier>(`/stores/${storeId}/barcode/generate`, payload);
  },

  generateQr(
    storeId: string,
    payload: {
      entityType: BarcodeEntityType;
      entityId: string;
      productId?: string;
      variantId?: string;
      mode?: "SIGNED_TOKEN" | "STOREFRONT_URL";
      expiresInSeconds?: number;
      forceRegenerate?: boolean;
    },
  ) {
    return apiClient.post<BarcodeIdentifier>(`/stores/${storeId}/barcode/qr/generate`, payload);
  },

  assignBarcode(
    storeId: string,
    payload: {
      code: string;
      format: BarcodeFormat;
      entityType: BarcodeEntityType;
      entityId: string;
      productId?: string;
      variantId?: string;
      unitOfMeasure?: string;
      source?: "GENERATED" | "MANUAL" | "EXTERNAL";
      setPrimary?: boolean;
    },
  ) {
    return apiClient.post<BarcodeIdentifier>(`/stores/${storeId}/barcode/assign`, payload);
  },

  updateIdentifier(
    storeId: string,
    identifierId: string,
    payload: { code?: string; format?: BarcodeFormat; isPrimary?: boolean; reason?: string },
  ) {
    return apiClient.patch<BarcodeIdentifier>(
      `/stores/${storeId}/barcode/identifiers/${identifierId}`,
      payload,
    );
  },

  deactivateIdentifier(storeId: string, identifierId: string, _reason?: string) {
    return apiClient.delete<BarcodeIdentifier>(
      `/stores/${storeId}/barcode/identifiers/${identifierId}`,
    );
  },

  getHistory(storeId: string, entityId: string) {
    return apiClient.get<{ identifiers: BarcodeIdentifier[]; history: Array<Record<string, unknown>> }>(
      `/stores/${storeId}/barcode/history/${entityId}`,
    );
  },

  async downloadRenderedCode(
    storeId: string,
    params: { code: string; format: BarcodeFormat; output: "png" | "svg"; scale?: number; height?: number },
  ): Promise<Blob> {
    const qs = new URLSearchParams({
      code: params.code,
      format: params.format,
      output: params.output,
      ...(params.scale ? { scale: String(params.scale) } : {}),
      ...(params.height ? { height: String(params.height) } : {}),
    });
    const token = getAccessToken();
    const res = await fetch(`${API_BASE}/stores/${storeId}/barcode/render?${qs.toString()}`, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error("Failed to render barcode image");
    return res.blob();
  },

  // ── Unified Scan Engine ──
  processScan(
    storeId: string,
    payload: {
      rawValue: string;
      source?: ScanSource;
      context?: ScanContext;
      branchId?: string;
      clientEventId?: string;
      sessionId?: string;
    },
  ) {
    return apiClient.post<ScanResolutionResult>(`/stores/${storeId}/barcode/scan`, payload);
  },

  // ── Desktop Smartphone Pairing ──
  createPairingSession(
    storeId: string,
    payload: { context?: ScanContext; branchId?: string; terminalId?: string; appOrigin?: string },
  ) {
    return apiClient.post<PairingSessionCreated>(`/stores/${storeId}/barcode/scanner/sessions`, payload);
  },

  listSessions(storeId: string) {
    return apiClient.get<PairingSessionStatus[]>(`/stores/${storeId}/barcode/scanner/sessions`);
  },

  getSessionStatus(storeId: string, sessionId: string) {
    return apiClient.get<PairingSessionStatus>(
      `/stores/${storeId}/barcode/scanner/sessions/${sessionId}`,
    );
  },

  acknowledgeEvent(storeId: string, sessionId: string, eventId: string) {
    return apiClient.post<{ acknowledged: boolean }>(
      `/stores/${storeId}/barcode/scanner/sessions/${sessionId}/events/${eventId}/ack`,
      {},
    );
  },

  revokeSession(storeId: string, sessionId: string) {
    return apiClient.delete<{ revoked: boolean }>(
      `/stores/${storeId}/barcode/scanner/sessions/${sessionId}`,
    );
  },

  /**
   * Opens an authenticated SSE stream to receive real-time phone pairing & scan events.
   * Sends Bearer JWT in headers (never in URL) and returns an unsubscribe cleanup function.
   */
  subscribeToSessionStream(
    storeId: string,
    sessionId: string,
    handlers: {
      onEvent: (event: RemoteStreamEvent) => void;
      onError?: (err: Error) => void;
      onOpen?: () => void;
    },
  ): () => void {
    const controller = new AbortController();
    let closed = false;

    const connect = async () => {
      let attempt = 0;
      while (!closed) {
        try {
          const token = getAccessToken();
          const res = await fetch(
            `${API_BASE}/stores/${storeId}/barcode/scanner/sessions/${sessionId}/stream`,
            {
              method: "GET",
              credentials: "include",
              headers: {
                Accept: "text/event-stream",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              signal: controller.signal,
            },
          );

          if (!res.ok || !res.body) {
            throw new Error(`Stream connection failed (${res.status})`);
          }

          attempt = 0;
          handlers.onOpen?.();

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (!closed) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const chunks = buffer.split("\n\n");
            buffer = chunks.pop() || "";

            for (const chunk of chunks) {
              const dataLines = chunk
                .split("\n")
                .filter((line) => line.startsWith("data:"))
                .map((line) => line.slice(5).trim());
              if (dataLines.length === 0) continue;
              const rawJson = dataLines.join("\n");
              try {
                const parsed = JSON.parse(rawJson) as RemoteStreamEvent;
                handlers.onEvent(parsed);
              } catch {
                // Ignore non-JSON comments/keepalives
              }
            }
          }
        } catch (err) {
          if (closed || controller.signal.aborted) break;
          handlers.onError?.(err as Error);
        }

        if (!closed) {
          attempt = Math.min(attempt + 1, 5);
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
          await new Promise((r) => setTimeout(r, delay));
        }
      }
    };

    void connect();

    return () => {
      closed = true;
      controller.abort();
    };
  },

  // ── Smartphone Remote Endpoints (Device-Token Authenticated) ──
  claimPhoneSession(payload: {
    sessionId?: string;
    pairingToken?: string;
    pairingCode?: string;
    deviceName?: string;
  }) {
    return apiClient.post<ClaimedPhoneSession>("/scanner/remote/claim", payload, {
      skipAuth: true,
    });
  },

  submitRemoteScan(
    deviceToken: string,
    payload: { rawValue: string; clientEventId: string; detectedFormat?: string },
  ) {
    return apiClient.post<{
      accepted: boolean;
      duplicate?: boolean;
      eventId: string;
      resolution: ScanResolutionResult;
    }>("/scanner/remote/scan", payload, {
      skipAuth: true,
      headers: { "X-Scanner-Device-Token": deviceToken },
    });
  },

  heartbeatPhone(deviceToken: string) {
    return apiClient.post<{
      sessionId: string;
      storeId: string;
      storeName: string;
      context: ScanContext;
      status: string;
      deviceName: string;
      scanCount: number;
      expiresAt: string;
    }>("/scanner/remote/heartbeat", {}, {
      skipAuth: true,
      headers: { "X-Scanner-Device-Token": deviceToken },
    });
  },

  disconnectPhone(deviceToken: string) {
    return apiClient.post<{ disconnected: boolean }>("/scanner/remote/disconnect", {}, {
      skipAuth: true,
      headers: { "X-Scanner-Device-Token": deviceToken },
    });
  },

  // ── Label Templates & Scanner Settings ──
  listLabelTemplates(storeId: string) {
    return apiClient.get<LabelTemplate[]>(`/stores/${storeId}/barcode/labels/templates`);
  },

  createLabelTemplate(storeId: string, payload: Omit<LabelTemplate, "id" | "storeId" | "isSystemPreset">) {
    return apiClient.post<LabelTemplate>(`/stores/${storeId}/barcode/labels/templates`, payload);
  },

  deleteLabelTemplate(storeId: string, templateId: string) {
    return apiClient.delete<{ deleted: boolean }>(
      `/stores/${storeId}/barcode/labels/templates/${templateId}`,
    );
  },

  getScannerSettings(storeId: string) {
    return apiClient.get<ScannerSettings>(`/stores/${storeId}/barcode/settings`);
  },

  updateScannerSettings(storeId: string, payload: Partial<ScannerSettings>) {
    return apiClient.patch<ScannerSettings>(`/stores/${storeId}/barcode/settings`, payload);
  },

  // ── Authoritative Scan-Driven Inventory Operations ──
  executeInventoryOperation(
    storeId: string,
    payload: {
      operation: "ADJUSTMENT" | "DAMAGED" | "QUARANTINE" | "RECEIVING" | "STOCK_COUNT" | "TRANSFER";
      items: Array<{
        productId: string;
        variantId?: string | null;
        quantity: number;
        expectedQuantity?: number;
      }>;
      branchId?: string | null;
      destinationBranchId?: string | null;
      referenceId?: string;
      reason?: string;
    },
  ) {
    return apiClient.post<{
      referenceId: string;
      operation: string;
      items: Array<{
        productId: string;
        variantId: string | null;
        qtyBefore: number;
        qtyAfter: number;
        delta: number;
        variance?: number;
      }>;
      processedAt: string;
    }>(`/stores/${storeId}/pos/inventory/operations`, payload);
  },
};
