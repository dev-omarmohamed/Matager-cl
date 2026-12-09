/**
 * Centralized HTTP API Client for Matager Backend (/api/v1/*)
 *
 * - Holds the short-lived JWT access token strictly in memory (never localStorage).
 * - Sends HTTP-only refresh cookies via `credentials: "include"`.
 * - Performs single-flight silent token refresh on HTTP 401 responses.
 * - Unwraps the standardized NestJS `{ success, data, meta }` response envelope.
 */

const RAW_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, "");

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code = "API_ERROR", details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface RefreshSessionMeta {
  familyId: string;
  rememberDevice: boolean;
  expiresAt: string;
  deviceSummary?: string;
  deviceLabel?: string | null;
  surface?: string;
}

export interface UploadedAssetResponse {
  id: string;
  objectKey: string;
  publicUrl: string;
  url?: string;
  mimeType: string;
  sizeBytes: number;
}

let memoryAccessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let authExpiredHandler: (() => void) | null = null;
let sessionMetaHandler: ((meta: RefreshSessionMeta | null) => void) | null = null;

export function setAuthExpiredHandler(handler: (() => void) | null): void {
  authExpiredHandler = handler;
}

export function setSessionMetaHandler(handler: ((meta: RefreshSessionMeta | null) => void) | null): void {
  sessionMetaHandler = handler;
}

export function setAccessToken(token: string | null): void {
  memoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return memoryAccessToken;
}

async function tryRefreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        memoryAccessToken = null;
        return null;
      }
      const json = await res.json().catch(() => null);
      const payload = json?.data || json || null;
      const token = payload?.accessToken || null;
      memoryAccessToken = token;
      if (payload?.session) {
        sessionMetaHandler?.(payload.session as RefreshSessionMeta);
      }
      return token;
    } catch {
      memoryAccessToken = null;
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface RequestOptions {
  headers?: Record<string, string>;
  skipAuth?: boolean;
  skipRefreshRetry?: boolean;
  signal?: AbortSignal;
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await res.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }
  const errObj = (payload?.error as Record<string, unknown> | undefined) || payload || {};
  const rawMessage = errObj.message;
  const message = Array.isArray(rawMessage)
    ? String(rawMessage[0] || res.statusText || "Request failed")
    : String(rawMessage || res.statusText || "Request failed");
  const code = String(errObj.code || `HTTP_${res.status}`);
  return new ApiError(message, res.status, code, errObj.details);
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  opts: RequestOptions = {},
): Promise<T> {
  const url = path.startsWith("http")
    ? path
    : `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(opts.headers || {}),
  };

  if (!opts.skipAuth && memoryAccessToken) {
    headers.Authorization = `Bearer ${memoryAccessToken}`;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: "include",
      headers,
      body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
      signal: opts.signal,
    });
  } catch (networkErr) {
    throw new ApiError(
      networkErr instanceof Error ? networkErr.message : "Network error — backend unreachable",
      0,
      "NETWORK_ERROR",
    );
  }

  // Attempt single-flight refresh once on 401 for authenticated endpoints
  if (
    res.status === 401 &&
    !opts.skipAuth &&
    !opts.skipRefreshRetry &&
    !path.includes("/auth/login") &&
    !path.includes("/auth/refresh") &&
    !path.includes("/auth/register")
  ) {
    const refreshed = await tryRefreshAccessToken();
    if (refreshed) {
      return request<T>(method, path, body, { ...opts, skipRefreshRetry: true });
    }
    authExpiredHandler?.();
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (res.status === 204) {
    return undefined as unknown as T;
  }

  const json = await res.json().catch(() => null);
  if (json && typeof json === "object" && "success" in json && "data" in json) {
    return json.data as T;
  }
  return json as T;
}

export const apiClient = {
  get: <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, undefined, opts),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    request<T>("POST", path, body, opts),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    request<T>("PATCH", path, body, opts),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    request<T>("PUT", path, body, opts),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, undefined, opts),
  upload: <T = UploadedAssetResponse>(
    file: File,
    params?: { storeId?: string; folder?: string },
    opts?: RequestOptions,
  ) => {
    const form = new FormData();
    form.append("file", file);
    const qs = new URLSearchParams();
    if (params?.storeId) qs.set("storeId", params.storeId);
    if (params?.folder) qs.set("folder", params.folder);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<T>("POST", `/uploads${suffix}`, form, opts);
  },
  downloadBlob: async (
    path: string,
    body?: unknown,
    opts: RequestOptions = {},
  ): Promise<{ blob: Blob; filename: string | null }> => {
    const url = path.startsWith("http") ? path : `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
    const execute = async (skipRetry: boolean): Promise<{ blob: Blob; filename: string | null }> => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(opts.headers || {}),
      };
      if (!opts.skipAuth && memoryAccessToken) {
        headers["Authorization"] = `Bearer ${memoryAccessToken}`;
      }
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: opts.signal,
      });
      if (res.status === 401 && !opts.skipAuth && !skipRetry) {
        const refreshed = await tryRefreshAccessToken();
        if (refreshed) return execute(true);
        authExpiredHandler?.();
      }
      if (!res.ok) {
        throw await parseErrorResponse(res);
      }
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = /filename="?([^";\n]+)"?/i.exec(disposition);
      const blob = await res.blob();
      return { blob, filename: match ? match[1] : null };
    };
    return execute(Boolean(opts.skipRefreshRetry));
  },
  refreshAccessToken: tryRefreshAccessToken,
};
