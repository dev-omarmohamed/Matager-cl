"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Package,
  Settings,
  XCircle,
} from "lucide-react";
import {
  formatEgp,
  marketplaceApi,
  MarketplaceProduct,
  SupplierSummary,
  WholesaleDisputeDto,
  WholesaleOrderDto,
} from "@/lib/marketplace-api";

export function MarketplaceGovernancePanel() {
  const [subTab, setSubTab] = useState<"suppliers" | "products" | "disputes" | "config">("suppliers");
  const [overview, setOverview] = useState<{
    suppliers: { total: number; verified: number; pendingVerification: number; suspended: number };
    products: { total: number; published: number; pendingReview: number };
    orders: { total: number; gmv: number; platformCommission: number };
    rfqs: { total: number; active: number };
    disputes: { total: number; open: number };
  } | null>(null);
  const [suppliers, setSuppliers] = useState<
    Array<SupplierSummary & { status: string; crNumber?: string; taxNumber?: string; commissionRateOverride?: number | null }>
  >([]);
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [disputes, setDisputes] = useState<WholesaleDisputeDto[]>([]);
  const [orders, setOrders] = useState<WholesaleOrderDto[]>([]);
  const [config, setConfig] = useState<{
    defaultCommissionRate: number;
    defaultVatRate: number;
    vatEnabled: boolean;
    requireProductModeration: boolean;
    requireSupplierVerificationToPublish: boolean;
  }>({
    defaultCommissionRate: 3.5,
    defaultVatRate: 14,
    vatEnabled: false,
    requireProductModeration: false,
    requireSupplierVerificationToPublish: false,
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [ov, sups, prods, dsps, ords, cfg] = await Promise.all([
        marketplaceApi.adminOverview(),
        marketplaceApi.adminListSuppliers(),
        marketplaceApi.adminListProducts(),
        marketplaceApi.adminListDisputes(),
        marketplaceApi.adminListOrders(),
        marketplaceApi.adminGetConfig(),
      ]);
      setOverview(ov);
      setSuppliers(sups || []);
      setProducts(prods || []);
      setDisputes(dsps || []);
      setOrders(ords || []);
      setConfig({
        defaultCommissionRate: Number(cfg.defaultCommissionRate ?? 3.5),
        defaultVatRate: Number(cfg.defaultVatRate ?? 14),
        vatEnabled: Boolean(cfg.vatEnabled),
        requireProductModeration: Boolean(cfg.requireProductModeration),
        requireSupplierVerificationToPublish: Boolean(cfg.requireSupplierVerificationToPublish),
      });
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  return (
    <div className="space-y-6 text-slate-100">
      {/* KPI Strip */}
      {overview && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="text-[11px] text-slate-400">Suppliers (Verified)</div>
            <div className="mt-1 text-xl font-extrabold">
              {overview.suppliers.total} <span className="text-xs text-emerald-400">({overview.suppliers.verified})</span>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="text-[11px] text-slate-400">Pending Verification</div>
            <div className="mt-1 text-xl font-extrabold text-amber-400">{overview.suppliers.pendingVerification}</div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="text-[11px] text-slate-400">B2B GMV ({overview.orders.total} orders)</div>
            <div className="mt-1 text-xl font-extrabold text-blue-400">{formatEgp(overview.orders.gmv)}</div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="text-[11px] text-slate-400">Platform Commission</div>
            <div className="mt-1 text-xl font-extrabold text-emerald-400">{formatEgp(overview.orders.platformCommission)}</div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="text-[11px] text-slate-400">Open Disputes / Active RFQs</div>
            <div className="mt-1 text-xl font-extrabold">
              <span className="text-red-400">{overview.disputes.open}</span> / {overview.rfqs.active}
            </div>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-emerald-800 bg-emerald-950/50 px-4 py-2.5 text-xs font-semibold text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "suppliers" as const, label: `Suppliers & Verification (${suppliers.length})`, icon: Building2 },
          { id: "products" as const, label: `Product Moderation (${products.length})`, icon: Package },
          { id: "disputes" as const, label: `Disputes & Orders (${disputes.length} / ${orders.length})`, icon: AlertTriangle },
          { id: "config" as const, label: "Commission & Policy Config", icon: Settings },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                subTab === t.id
                  ? "bg-blue-600 text-white"
                  : "border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Suppliers Table */}
      {subTab === "suppliers" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="p-3">Supplier</th>
                <th className="p-3">CR / Tax</th>
                <th className="p-3">Verification</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td className="p-3 font-bold">
                    <div className="flex items-center gap-1.5">
                      {s.name}
                      {s.verificationStatus === "APPROVED" && <BadgeCheck className="h-4 w-4 text-emerald-400" />}
                    </div>
                  </td>
                  <td className="p-3 text-slate-400">{s.crNumber || "—"} / {s.taxNumber || "—"}</td>
                  <td className="p-3">{s.verificationStatus || "NOT_SUBMITTED"}</td>
                  <td className="p-3">{s.status}</td>
                  <td className="p-3 text-right">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await marketplaceApi.adminReviewSupplier(s.id, {
                            verificationStatus: "APPROVED",
                            featured: true,
                          });
                          setStatusMsg(`Approved & verified ${s.name}`);
                          await loadAll();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/20 px-2.5 py-1 font-semibold text-emerald-300 hover:bg-emerald-600/30"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const reason = window.prompt("Rejection / suspension reason:") || "Incomplete documentation";
                          await marketplaceApi.adminReviewSupplier(s.id, {
                            verificationStatus: "REJECTED",
                            rejectionReason: reason,
                          });
                          setStatusMsg(`Rejected ${s.name}`);
                          await loadAll();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600/20 px-2.5 py-1 font-semibold text-red-300 hover:bg-red-600/30"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Product Moderation */}
      {subTab === "products" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="p-3">SKU</th>
                <th className="p-3">Product</th>
                <th className="p-3">Price</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="p-3 font-mono">{p.sku}</td>
                  <td className="p-3 font-bold">{p.name}</td>
                  <td className="p-3">{formatEgp(p.basePrice)}</td>
                  <td className="p-3">{p.status}</td>
                  <td className="p-3 text-right">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await marketplaceApi.adminModerateProduct(p.id, { status: "active" });
                          setStatusMsg(`Approved product ${p.sku}`);
                          await loadAll();
                        }}
                        className="rounded-lg bg-emerald-600/20 px-2.5 py-1 font-semibold text-emerald-300"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await marketplaceApi.adminModerateProduct(p.id, {
                            status: "rejected",
                            moderationNotes: "Removed by admin moderation",
                          });
                          setStatusMsg(`Rejected product ${p.sku}`);
                          await loadAll();
                        }}
                        className="rounded-lg bg-red-600/20 px-2.5 py-1 font-semibold text-red-300"
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Disputes */}
      {subTab === "disputes" && (
        <div className="space-y-3">
          {disputes.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
              No B2B disputes reported.
            </div>
          ) : (
            disputes.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 text-xs">
                <div>
                  <div className="font-bold">
                    {d.disputeNumber} • Order {d.orderNumber} • <span className="text-amber-400">{d.status}</span>
                  </div>
                  <div className="mt-1 text-slate-400">{d.category}: {d.description}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const notes = window.prompt("Enter resolution notes:") || "Resolved by marketplace admin";
                    await marketplaceApi.adminResolveDispute(d.id, {
                      status: "RESOLVED",
                      resolutionNotes: notes,
                    });
                    setStatusMsg(`Resolved dispute ${d.disputeNumber}`);
                    await loadAll();
                  }}
                  className="rounded-xl bg-blue-600 px-3.5 py-2 font-bold text-white hover:bg-blue-500"
                >
                  Resolve Dispute
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Config */}
      {subTab === "config" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await marketplaceApi.adminUpdateConfig(config);
            setStatusMsg("Marketplace configuration saved and audit-logged.");
          }}
          className="max-w-xl space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 text-xs"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-slate-400">Default Platform Commission (%)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={50}
                value={config.defaultCommissionRate}
                onChange={(e) => setConfig({ ...config, defaultCommissionRate: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">Default Egypt VAT Rate (%)</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={30}
                value={config.defaultVatRate}
                onChange={(e) => setConfig({ ...config, defaultVatRate: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-white"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.vatEnabled}
                onChange={(e) => setConfig({ ...config, vatEnabled: e.target.checked })}
              />
              <span>Enable VAT calculation on wholesale orders</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.requireProductModeration}
                onChange={(e) => setConfig({ ...config, requireProductModeration: e.target.checked })}
              />
              <span>Require Super Admin approval before new supplier products publish</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.requireSupplierVerificationToPublish}
                onChange={(e) => setConfig({ ...config, requireSupplierVerificationToPublish: e.target.checked })}
              />
              <span>Require supplier business verification before publishing catalog</span>
            </label>
          </div>

          <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2.5 font-bold text-white hover:bg-blue-500">
            Save Marketplace Configuration
          </button>
        </form>
      )}
    </div>
  );
}
