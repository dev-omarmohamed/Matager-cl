"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { apiClient, ApiError } from "@/lib/api-client";
import { type LiveAdPixel } from "@/lib/storeowner-service";
import { useDashboardModal } from "@/components/dashboard/DashboardModalContext";
import { StatusPill } from "@/components/ui/StatusPill";
import { useDash } from "@/lib/useDash";
import { EmptyState } from "../ui/EmptyState";
import { Switch } from "../ui/Switch";
import { AD_PLATFORMS, AdTrackingModal } from "../AdTrackingModal";
import { btnGhost, btnIconDanger, btnPrimary, divider, eyebrow } from "../ui/styles";

interface BackendTrackingPixel extends LiveAdPixel {
  hasAccessToken?: boolean;
}

export const AdTrackingTab: React.FC = () => {
  const { t, tr } = useDash();
  const { storeId } = useStoreOwnerData();
  const { openCrudModal, closeCrudModal } = useDashboardModal();

  const [pixels, setPixels] = useState<BackendTrackingPixel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPixels = useCallback(async () => {
    if (!storeId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<BackendTrackingPixel[]>(
        `/stores/${encodeURIComponent(storeId)}/tracking`,
      );
      setPixels(Array.isArray(res) ? res : []);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : tr("Unable to load tracking pixels.", "تعذّر تحميل بيكسلات التتبع.");
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [storeId, tr]);

  useEffect(() => {
    void loadPixels();
  }, [loadPixels]);

  const handleToggleEnabled = async (px: BackendTrackingPixel, next: boolean) => {
    if (!storeId) return;
    setPixels((prev) => prev.map((item) => (item.id === px.id ? { ...item, enabled: next } : item)));
    try {
      await apiClient.patch(
        `/stores/${encodeURIComponent(storeId)}/tracking/${encodeURIComponent(px.id)}`,
        { enabled: next },
      );
    } catch {
      void loadPixels();
    }
  };

  const openAddPixel = (presetPlatform?: LiveAdPixel["platform"]) => {
    if (!storeId) return;
    openCrudModal({
      mode: "create",
      entity: "tracking",
      title: tr("Add Tracking Pixel", "إضافة بيكسل تتبع"),
      description: tr(
        "CAPI access tokens are encrypted server-side with AES-256-GCM.",
        "يتم تشفير رموز CAPI على الخادم بتقنية AES-256-GCM.",
      ),
      hideFooter: true,
      children: (
        <AdTrackingModal
          initialData={presetPlatform ? { platform: presetPlatform } : undefined}
          onCancel={closeCrudModal}
          onSave={async (payload) => {
            await apiClient.post(`/stores/${encodeURIComponent(storeId)}/tracking`, {
              platform: payload.platform,
              name: payload.name,
              pixelId: payload.pixelId,
              enabled: payload.enabled,
              serverSideEnabled: payload.serverSideEnabled,
              ...(payload.accessToken ? { accessToken: payload.accessToken } : {}),
              ...(payload.testEventCode ? { testEventCode: payload.testEventCode } : {}),
              events: payload.events,
              parameters: payload.parameters,
              advancedMatching: payload.advancedMatching,
            });
            await loadPixels();
          }}
        />
      ),
    });
  };

  const openEditPixel = (pixel: BackendTrackingPixel) => {
    if (!storeId) return;
    openCrudModal({
      mode: "edit",
      entity: "tracking",
      title: tr(`Edit ${pixel.name}`, `تعديل ${pixel.name}`),
      description: pixel.pixelId,
      hideFooter: true,
      children: (
        <AdTrackingModal
          initialData={pixel}
          onCancel={closeCrudModal}
          onSave={async (payload) => {
            await apiClient.patch(
              `/stores/${encodeURIComponent(storeId)}/tracking/${encodeURIComponent(pixel.id)}`,
              {
                platform: payload.platform,
                name: payload.name,
                pixelId: payload.pixelId,
                enabled: payload.enabled,
                serverSideEnabled: payload.serverSideEnabled,
                ...(payload.accessToken ? { accessToken: payload.accessToken } : {}),
                ...(payload.testEventCode ? { testEventCode: payload.testEventCode } : {}),
                events: payload.events,
                parameters: payload.parameters,
                advancedMatching: payload.advancedMatching,
              },
            );
            await loadPixels();
          }}
        />
      ),
    });
  };

  const openDeletePixel = (pixel: BackendTrackingPixel) => {
    if (!storeId) return;
    openCrudModal({
      mode: "delete",
      entity: "tracking",
      title: tr(`Remove ${pixel.name}`, `حذف ${pixel.name}`),
      initialData: { id: pixel.pixelId || pixel.id, name: pixel.name },
      onDelete: async () => {
        await apiClient.delete(
          `/stores/${encodeURIComponent(storeId)}/tracking/${encodeURIComponent(pixel.id)}`,
        );
        await loadPixels();
      },
    });
  };

  const activeCount = pixels.filter((p) => p.enabled).length;

  return (
    <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] overflow-hidden">
      <div className={`px-4 py-3 border-b ${divider} flex flex-wrap items-center justify-between gap-2`}>
        <div>
          <p className={eyebrow}>{t.adTracking.title}</p>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {tr(
              `${activeCount} active of ${pixels.length} pixel(s) · Server-side CAPI tokens encrypted via AES-256-GCM.`,
              `${activeCount} نشط من ${pixels.length} بيكسل · رموز CAPI مشفّرة بالكامل على الخادم.`,
            )}
          </p>
        </div>
        <button type="button" onClick={() => openAddPixel()} className={btnPrimary}>
          <i className="bi bi-plus-lg" aria-hidden="true" />
          <span>{tr("Add Tracking Pixel", "إضافة بيكسل")}</span>
        </button>
      </div>

      <div className="p-4 space-y-3">
        {error && (
          <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-xs text-[var(--color-status-red)]">
            {error}
          </div>
        )}

        {loading && pixels.length === 0 ? (
          <p className="text-xs text-[var(--color-text-muted)] py-6 text-center">
            {tr("Loading tracking pixels...", "جاري تحميل بيكسلات التتبع...")}
          </p>
        ) : pixels.length === 0 ? (
          <div className="space-y-3">
            <EmptyState
              icon="bi-bullseye"
              title={tr("No ad tracking pixels configured yet", "لم تتم إضافة أي بيكسل تتبع بعد")}
            />
            <div className="flex flex-wrap items-center justify-center gap-2">
              {AD_PLATFORMS.slice(0, 4).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openAddPixel(p.id)}
                  className={btnGhost}
                >
                  <i className={`bi ${p.icon}`} aria-hidden="true" />
                  <span>{tr(p.label, p.arLabel)}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className={`rounded-xl border ${divider} divide-y ${divider} overflow-hidden`}>
            {pixels.map((px) => {
              const meta = AD_PLATFORMS.find((p) => p.id === px.platform) || AD_PLATFORMS[0];
              return (
                <li
                  key={px.id}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-4 py-3 bg-[var(--color-surface)]"
                >
                  <span className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-primary-light)]">
                    <i className={`bi ${meta.icon}`} aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                        {px.name}
                      </p>
                      {px.serverSideEnabled && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)] text-[var(--color-primary-light)] border border-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)]">
                          CAPI {px.hasAccessToken ? "· Encrypted" : ""}
                        </span>
                      )}
                    </div>
                    <p dir="ltr" className="text-[10px] font-mono text-[var(--color-text-muted)] truncate text-start">
                      {px.pixelId} · {px.events?.length || 0} events · {px.parameters?.length || 0} params
                    </p>
                  </div>

                  <StatusPill variant={px.enabled ? "success" : "neutral"}>
                    {px.enabled ? t.adTracking.connected : tr("Paused", "متوقف")}
                  </StatusPill>

                  <Switch
                    checked={Boolean(px.enabled)}
                    onChange={(next) => void handleToggleEnabled(px, next)}
                    label={px.name}
                  />

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button type="button" onClick={() => openEditPixel(px)} className={btnGhost}>
                      <i className="bi bi-pencil" aria-hidden="true" />
                      <span>{t.adTracking.editBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeletePixel(px)}
                      className={btnIconDanger}
                      aria-label={tr("Delete pixel", "حذف البيكسل")}
                    >
                      <i className="bi bi-trash3" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
