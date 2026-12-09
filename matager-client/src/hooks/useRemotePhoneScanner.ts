"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  barcodeApi,
  type PairingSessionCreated,
  type RemoteStreamEvent,
  type ScanContext,
} from "../lib/barcode-api";
import { playScanFeedbackTone } from "../lib/barcode-client-utils";

export interface RemoteScanEventPayload {
  eventId: string;
  clientEventId: string;
  rawValue: string;
  normalizedValue: string;
  detectedFormat: string;
  found: boolean;
  status: string;
  entityType?: string | null;
  entityId?: string | null;
  label?: string | null;
  warnings?: string[];
  error?: string | null;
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
  order?: {
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number;
  } | null;
  deviceName?: string;
}

export interface UseRemotePhoneScannerOptions {
  storeId: string | null;
  context: ScanContext;
  branchId?: string | null;
  terminalId?: string | null;
  soundEnabled?: boolean;
  onRemoteScan: (scan: RemoteScanEventPayload) => void;
}

/**
 * Manages the desktop side of the Smartphone Wireless Barcode Scanner:
 * - Creates a temporary pairing QR session
 * - Streams real-time pairing & scan events over authenticated SSE
 * - Automatically acknowledges received scans
 * - Supports revoking/disconnecting the paired smartphone
 */
export function useRemotePhoneScanner({
  storeId,
  context,
  branchId,
  terminalId,
  soundEnabled = true,
  onRemoteScan,
}: UseRemotePhoneScannerOptions) {
  const [session, setSession] = useState<PairingSessionCreated | null>(null);
  const [status, setStatus] = useState<
    "IDLE" | "PENDING" | "PAIRED" | "DISCONNECTED" | "REVOKED" | "EXPIRED"
  >("IDLE");
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [scanCount, setScanCount] = useState(0);
  const [lastScan, setLastScan] = useState<RemoteScanEventPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);

  const unsubRef = useRef<(() => void) | null>(null);
  const processedEventsRef = useRef<Set<string>>(new Set());
  const onRemoteScanRef = useRef(onRemoteScan);
  onRemoteScanRef.current = onRemoteScan;

  const stopStream = useCallback(() => {
    if (unsubRef.current) {
      unsubRef.current();
      unsubRef.current = null;
    }
    setStreamConnected(false);
  }, []);

  const startPairing = useCallback(async () => {
    if (!storeId) return null;
    setLoading(true);
    setError(null);
    stopStream();

    try {
      const appOrigin = typeof window !== "undefined" ? window.location.origin : undefined;
      const created = await barcodeApi.createPairingSession(storeId, {
        context,
        branchId: branchId || undefined,
        terminalId: terminalId || undefined,
        appOrigin,
      });

      setSession(created);
      setStatus("PENDING");
      setDeviceName(null);
      setScanCount(0);
      setLastScan(null);
      processedEventsRef.current.clear();

      unsubRef.current = barcodeApi.subscribeToSessionStream(storeId, created.sessionId, {
        onOpen: () => setStreamConnected(true),
        onError: () => setStreamConnected(false),
        onEvent: (evt: RemoteStreamEvent) => {
          if (evt.type === "session_paired") {
            setStatus("PAIRED");
            setDeviceName(String(evt.payload?.deviceName || "Smartphone"));
            if (soundEnabled) playScanFeedbackTone("paired");
          } else if (evt.type === "session_disconnected") {
            setStatus("DISCONNECTED");
          } else if (evt.type === "session_revoked") {
            setStatus("REVOKED");
            stopStream();
          } else if (evt.type === "session_state" && evt.payload) {
            const st = String(evt.payload.status || "PENDING") as typeof status;
            setStatus(st);
            if (evt.payload.deviceName) setDeviceName(String(evt.payload.deviceName));
          } else if (evt.type === "scan" && evt.payload) {
            const payload = evt.payload as unknown as RemoteScanEventPayload;
            if (payload.eventId && processedEventsRef.current.has(payload.eventId)) {
              return;
            }
            if (payload.eventId) {
              processedEventsRef.current.add(payload.eventId);
              if (processedEventsRef.current.size > 300) {
                const first = processedEventsRef.current.values().next().value;
                if (first) processedEventsRef.current.delete(first);
              }
            }
            setStatus("PAIRED");
            setScanCount((c) => c + 1);
            setLastScan(payload);
            if (soundEnabled) {
              playScanFeedbackTone(payload.found ? "success" : "error");
            }
            onRemoteScanRef.current(payload);
            // Acknowledge receipt back to server
            if (payload.eventId) {
              barcodeApi
                .acknowledgeEvent(storeId, created.sessionId, payload.eventId)
                .catch(() => null);
            }
          }
        },
      });

      return created;
    } catch (err) {
      setError((err as Error).message || "Failed to start pairing session.");
      setStatus("IDLE");
      return null;
    } finally {
      setLoading(false);
    }
  }, [storeId, context, branchId, terminalId, soundEnabled, stopStream]);

  const revokePairing = useCallback(async () => {
    if (!storeId || !session) return;
    try {
      await barcodeApi.revokeSession(storeId, session.sessionId);
    } catch {
      // Ignore if already revoked
    } finally {
      stopStream();
      setStatus("REVOKED");
      setSession(null);
      setDeviceName(null);
    }
  }, [storeId, session, stopStream]);

  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  return {
    session,
    status,
    deviceName,
    scanCount,
    lastScan,
    loading,
    error,
    streamConnected,
    isPaired: status === "PAIRED",
    startPairing,
    revokePairing,
  };
}
