import React, { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Search } from 'lucide-react';
import {
  analyzeInventoryIntelligence,
  type InventoryIntelligenceReport,
  type SmartStockAlert,
  type WarehouseTransferRecommendation,
} from '../domain/inventoryIntelligence';
import { getTranslations } from '../domain/i18n';
import { formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { InventoryAlertStatus, Language } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { downloadCsv } from '../utils/csv';
import { AlertsAndPredictionsPanel } from './inventory-ai/AlertsAndPredictionsPanel';
import { AssistantAndSimulatorPanel } from './inventory-ai/AssistantAndSimulatorPanel';
import { OptimizationAndPurchasingPanel } from './inventory-ai/OptimizationAndPurchasingPanel';
import { PerformanceAndExpiryPanel } from './inventory-ai/PerformanceAndExpiryPanel';

interface InventoryIntelligenceViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onNavigate: (tab: string) => void;
  onRefresh: () => Promise<void>;
}

type SubTabId = 'alerts' | 'performance' | 'purchasing' | 'assistant';

export const InventoryIntelligenceView: React.FC<InventoryIntelligenceViewProps> = ({
  workspace,
  language,
  selectedBranchId,
  onNavigate,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const [subTab, setSubTab] = useState<SubTabId>('alerts');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [lookbackDays, setLookbackDays] = useState<number>(30);
  const [search, setSearch] = useState('');
  const [budgetCapRwf, setBudgetCapRwf] = useState<number | null>(null);
  const [report, setReport] = useState<InventoryIntelligenceReport | null>(null);
  const [computing, setComputing] = useState<boolean>(true);
  const [actionError, setActionError] = useState<string | null>(null);

  const canManageAlerts =
    hasPermission(workspace.user.role, 'manage_risks') ||
    hasPermission(workspace.user.role, 'adjust_stock');
  const canAdjustStock = hasPermission(workspace.user.role, 'adjust_stock');
  const canCreateDraftPo = hasPermission(workspace.user.role, 'receive_purchase');
  const canUseAssistant = hasPermission(workspace.user.role, 'use_ai_assistant');

  // Schedule intelligence computation off the critical checkout/render frame
  useEffect(() => {
    let cancelled = false;
    setComputing(true);

    const runAnalysis = () => {
      if (cancelled) return;
      const next = analyzeInventoryIntelligence({
        lookbackDays,
        branchFilterId: branchFilter === 'all' ? null : branchFilter,
        categoryFilterId: categoryFilter === 'all' ? null : categoryFilter,
        purchasingBudgetRwf: budgetCapRwf,
        branches: workspace.branches,
        categories: workspace.categories,
        products: workspace.products,
        allBranchBalances: workspace.allBranchBalances ?? workspace.inventoryBalances,
        allBranchMovements: workspace.allBranchStockMovements ?? workspace.stockMovements,
        allBranchSales: workspace.allBranchSales ?? workspace.sales,
        suppliers: workspace.suppliers,
        allBranchPurchases: workspace.allBranchPurchases ?? workspace.purchases,
        batches: workspace.inventoryBatches ?? [],
        alertRecords: workspace.inventoryAlerts ?? [],
        transferRecords: workspace.stockTransfers ?? [],
      });
      if (!cancelled) {
        setReport(next);
        setComputing(false);
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(runAnalysis, { timeout: 120 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(idleId);
      };
    }
    const timer = window.setTimeout(runAnalysis, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    workspace,
    lookbackDays,
    branchFilter,
    categoryFilter,
    budgetCapRwf,
  ]);

  // Apply live search filter across SKU/product/branch/supplier names without re-running statistical models
  const filteredReport = useMemo<InventoryIntelligenceReport | null>(() => {
    if (!report) return null;
    const q = search.trim().toLowerCase();
    if (!q) return report;

    const matchName = (name: string, nameEn = '', sku = '') =>
      name.toLowerCase().includes(q) ||
      nameEn.toLowerCase().includes(q) ||
      sku.toLowerCase().includes(q);

    return {
      ...report,
      stockoutPredictions: report.stockoutPredictions.filter((p) =>
        matchName(p.productName, p.productNameEn, p.sku)
      ),
      overstockItems: report.overstockItems.filter((o) =>
        matchName(o.productName, o.productNameEn, o.sku)
      ),
      deadStockItems: report.deadStockItems.filter((d) =>
        matchName(d.productName, d.productNameEn, d.sku)
      ),
      anomalies: report.anomalies.filter(
        (a) =>
          matchName(a.productName, a.titleEn, a.titleRw) ||
          a.branchName.toLowerCase().includes(q)
      ),
      smartAlerts: report.smartAlerts.filter(
        (al) =>
          al.titleRw.toLowerCase().includes(q) ||
          al.titleEn.toLowerCase().includes(q) ||
          al.summaryEn.toLowerCase().includes(q) ||
          al.summaryRw.toLowerCase().includes(q)
      ),
      productPerformance: report.productPerformance.filter((p) =>
        matchName(p.productName, p.productNameEn, p.sku)
      ),
      expiryRisks: report.expiryRisks.filter(
        (e) =>
          matchName(e.productName, e.productNameEn, e.sku) ||
          e.batchNumber.toLowerCase().includes(q)
      ),
      warehouseTransfers: report.warehouseTransfers.filter(
        (tr) =>
          matchName(tr.productName, tr.productNameEn, tr.sku) ||
          tr.fromBranchName.toLowerCase().includes(q) ||
          tr.toBranchName.toLowerCase().includes(q)
      ),
      supplierIntelligence: report.supplierIntelligence.filter(
        (s) => s.supplierName.toLowerCase().includes(q) || s.tin.toLowerCase().includes(q)
      ),
      purchaseRecommendations: report.purchaseRecommendations.filter(
        (pr) =>
          matchName(pr.productName, pr.productNameEn, pr.sku) ||
          pr.supplierName.toLowerCase().includes(q)
      ),
    };
  }, [report, search]);

  const handleExportReport = () => {
    if (!filteredReport) return;
    downloadCsv(
      'sms-rwanda-inventory-intelligence.csv',
      [
        'SKU',
        'Product',
        'Current Stock',
        'Daily Velocity',
        'Days of Cover',
        'Predicted Stockout Date',
        'Risk Level',
        'Confidence',
        'Recommended PO Qty',
      ],
      filteredReport.stockoutPredictions.map((p) => {
        const po = filteredReport.purchaseRecommendations.find((r) => r.productId === p.productId);
        return [
          p.sku,
          language === 'rw' ? p.productName : p.productNameEn,
          p.currentStock,
          p.dailyVelocity,
          p.daysOfCover ?? '',
          p.predictedStockoutDateIso?.slice(0, 10) ?? '',
          p.riskLevel,
          p.confidence,
          po?.recommendedQty ?? 0,
        ];
      })
    );
  };

  const handleUpdateAlertStatus = async (
    alert: SmartStockAlert,
    nextStatus: InventoryAlertStatus,
    notes: string
  ) => {
    setActionError(null);
    try {
      await cloudApi.upsertInventoryAlertState(workspace, {
        alertKey: alert.alertKey,
        alertType: alert.alertType,
        priority: alert.priority,
        status: nextStatus,
        productId: alert.productId,
        branchId: alert.branchId,
        title: language === 'rw' ? alert.titleRw : alert.titleEn,
        summary: language === 'rw' ? alert.summaryRw : alert.summaryEn,
        metricValueRwf: alert.metricValueRwf,
        actionNotes: notes,
      });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update alert state');
    }
  };

  const handleApproveTransfer = async (rec: WarehouseTransferRecommendation) => {
    setActionError(null);
    try {
      await cloudApi.executeApprovedBranchTransfer(workspace, {
        fromBranchId: rec.fromBranchId,
        toBranchId: rec.toBranchId,
        productId: rec.productId,
        quantity: rec.recommendedQty,
        estimatedTransferCostRwf: rec.estimatedTransferCostRwf,
        netSavingsRwf: rec.netSavingsRwf,
        reason: language === 'rw' ? rec.reasonRw : rec.reasonEn,
      });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Transfer execution failed');
    }
  };

  const branchScopeLabel =
    branchFilter === 'all'
      ? t.allBranches
      : workspace.branches.find((b) => b.id === branchFilter)?.name ?? t.allBranches;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {t.nav.inventoryIntelligence}
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            {language === 'rw'
              ? 'Isesengura rishyize hamwe ibyago byo gushira, ububiko bw’umurengera, amashami, itariki yo kurangira, abagemura n’umufasha wa AI.'
              : 'Demand forecasting, anomaly detection, FEFO batch tracking, multi-branch rebalancing, supplier scoring, and budget-aware purchasing.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={computing}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${computing ? 'animate-spin' : ''}`} />
            <span>{language === 'rw' ? 'Vugurura' : 'Refresh Data'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            disabled={!filteredReport}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.common.exportCsv}</span>
          </button>
        </div>
      </div>

      {/* Unified Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label={t.common.search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              language === 'rw'
                ? 'Shakisha igicuruzwa, SKU, batch cyangwa ugemura...'
                : 'Filter by product, SKU, batch, branch, or supplier...'
            }
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="ai-branch-filter" className="sr-only">
            {t.branchLabel}
          </label>
          <select
            id="ai-branch-filter"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-700"
          >
            <option value="all">{t.allBranches}</option>
            {workspace.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <label htmlFor="ai-cat-filter" className="sr-only">
            {language === 'rw' ? 'Icyiciro' : 'Category'}
          </label>
          <select
            id="ai-cat-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-700"
          >
            <option value="all">{t.pos.allCategories}</option>
            {workspace.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {language === 'rw' ? c.nameRw : c.name}
              </option>
            ))}
          </select>

          <label htmlFor="ai-window-filter" className="sr-only">
            {language === 'rw' ? 'Igihe cy’Isesengura' : 'Lookback Window'}
          </label>
          <select
            id="ai-window-filter"
            value={lookbackDays}
            onChange={(e) => setLookbackDays(Number(e.target.value))}
            className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-700 font-mono"
          >
            <option value={14}>14d</option>
            <option value={30}>30d</option>
            <option value={60}>60d</option>
            <option value={90}>90d</option>
          </select>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-medium"
        >
          {actionError}
        </div>
      )}

      {/* Honest Data Sufficiency & Low-Data Readiness Breakdown */}
      {filteredReport &&
        (filteredReport.summary.dataSufficiencyStatus !== 'sufficient' ||
          filteredReport.stockoutPredictions.some((p) => p.confidence === 'insufficient_data')) && (
          <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-950 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-semibold">
                {language === 'rw'
                  ? `Isuzuma ry’Amakuru: ${filteredReport.stockoutPredictions.filter((p) => p.confidence !== 'insufficient_data').length}/${filteredReport.stockoutPredictions.length} by’ibicuruzwa bifite amakuru ahagije`
                  : `Data Readiness: ${filteredReport.stockoutPredictions.filter((p) => p.confidence !== 'insufficient_data').length}/${filteredReport.stockoutPredictions.length} SKUs have sufficient sales velocity (${filteredReport.summary.observedHistoryDays}d history)`}
              </div>
              <p className="text-amber-900/90">
                {language === 'rw'
                  ? `Ibicuruzwa bishya cyangwa bifite inyemezabuguzi nkeya (${filteredReport.summary.validSalesCount} zose) biguma byitwa "Amakuru make" kugeza ubwo amateka y’iminsi myinshi y’igurisha, ibyaguzwe ku bagemura n’amabatch yanditswe.`
                  : 'Newly added SKUs or items without multi-day sales stay marked honestly as Low Data until multiple days of POS sales, supplier purchase receipts, and batch expiry dates are recorded.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 font-medium hover:bg-amber-100 whitespace-nowrap"
              >
                {language === 'rw' ? 'Kora Igurisha (POS)' : 'Record Sale (POS)'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('purchases')}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 font-medium hover:bg-amber-100 whitespace-nowrap"
              >
                {language === 'rw' ? 'Akira PO y’Ugemura' : 'Receive Purchase'}
              </button>
              <button
                type="button"
                onClick={() => setSubTab('performance')}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 font-medium hover:bg-amber-100 whitespace-nowrap"
              >
                {language === 'rw' ? 'Andika Batch Expiry' : 'Register Batch Expiry'}
              </button>
            </div>
          </div>
        )}

      {/* Loading Skeleton or KPI Strip */}
      {!filteredReport ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-busy="true">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 animate-pulse"
            >
              <div className="h-3 w-24 bg-slate-200 rounded" />
              <div className="h-7 w-32 bg-slate-200 rounded" />
              <div className="h-3 w-40 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {language === 'rw' ? 'Ibishira & Imburo Zifunguye' : 'Stockout Risk & Open Alerts'}
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {filteredReport.summary.stockoutRiskCount} SKUs
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                {filteredReport.summary.openAlertsCount}{' '}
                {language === 'rw' ? 'imburo zifunguye' : 'open alerts'} ·{' '}
                <span className={filteredReport.summary.criticalAlertsCount > 0 ? 'text-red-700 font-semibold' : ''}>
                  {filteredReport.summary.criticalAlertsCount}{' '}
                  {language === 'rw' ? 'zikomeye' : 'critical'}
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {language === 'rw' ? 'Imari Iheze & Umurengera' : 'Overstock & Dead Capital'}
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                {formatRwf(
                  filteredReport.summary.overstockValueRwf +
                    filteredReport.summary.deadStockCapitalRwf
                )}
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                {filteredReport.summary.overstockCount} overstock ·{' '}
                {filteredReport.summary.deadStockCount} dead stock
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {language === 'rw' ? 'Itariki yo Kurangira & Impinduka' : 'Expiry Risk & Anomalies'}
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatRwf(filteredReport.summary.expiryAtRiskValueRwf)}
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                {filteredReport.summary.expiryRiskCount}{' '}
                {language === 'rw' ? 'batch zifite ibyago' : 'batches at risk'} ·{' '}
                {filteredReport.summary.anomalyCount}{' '}
                {language === 'rw' ? 'impinduka' : 'anomalies'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {language === 'rw' ? 'Kurangura & Inyungu y’Amashami' : 'Suggested PO & Transfer Savings'}
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {formatRwf(filteredReport.summary.recommendedPurchaseSpendRwf)}
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                {filteredReport.summary.transferOpportunityCount}{' '}
                {language === 'rw' ? 'inyama yo kwimura' : 'transfers'} ·{' '}
                {formatRwf(filteredReport.summary.transferPotentialSavingsRwf)}{' '}
                {language === 'rw' ? 'inyungu' : 'saved'}
              </div>
            </div>
          </div>

          {/* Segmented Sub-Navigation Covering All 12 Intelligence Modules */}
          <div
            role="tablist"
            aria-label="Inventory Intelligence Sections"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit max-w-full"
          >
            {(
              [
                {
                  id: 'alerts',
                  rw: 'Imburo & Iteganya (1–5)',
                  en: 'Alerts & Stock Health (1–5)',
                },
                {
                  id: 'performance',
                  rw: 'Imikorere & Batch Expiry (6–7)',
                  en: 'Performance & Expiry (6–7)',
                },
                {
                  id: 'purchasing',
                  rw: 'Amashami, Abagemura & PO (8–10)',
                  en: 'Branches, Suppliers & POs (8–10)',
                },
                {
                  id: 'assistant',
                  rw: 'Umufasha wa AI & What-If (11–12)',
                  en: 'AI Assistant & What-If (11–12)',
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={subTab === tab.id}
                onClick={() => setSubTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {language === 'rw' ? tab.rw : tab.en}
              </button>
            ))}
          </div>

          {subTab === 'alerts' && (
            <AlertsAndPredictionsPanel
              report={filteredReport}
              language={language}
              canManageAlerts={canManageAlerts}
              onUpdateAlertStatus={handleUpdateAlertStatus}
            />
          )}

          {subTab === 'performance' && (
            <PerformanceAndExpiryPanel
              report={filteredReport}
              language={language}
              products={workspace.products}
              suppliers={workspace.suppliers}
              branches={workspace.branches}
              defaultBranchId={selectedBranchId}
              canAdjustStock={canAdjustStock}
              onCreateBatch={async (payload) => {
                setActionError(null);
                await cloudApi.createInventoryBatch(workspace, payload);
                await onRefresh();
              }}
              onDisposeBatch={async (batchId, reason) => {
                setActionError(null);
                await cloudApi.disposeInventoryBatch(workspace, batchId, reason);
                await onRefresh();
              }}
            />
          )}

          {subTab === 'purchasing' && (
            <OptimizationAndPurchasingPanel
              report={filteredReport}
              language={language}
              branches={workspace.branches}
              suppliers={workspace.suppliers}
              selectedBranchId={selectedBranchId}
              budgetCapRwf={budgetCapRwf}
              onBudgetCapChange={setBudgetCapRwf}
              canApproveTransfers={canAdjustStock}
              canCreateDraftPo={canCreateDraftPo}
              onApproveTransfer={handleApproveTransfer}
              onCreateDraftPo={async (payload) => {
                setActionError(null);
                await cloudApi.createDraftPurchaseOrderFromAi(workspace, payload);
                await onRefresh();
              }}
              onNavigateToPurchases={() => onNavigate('purchases')}
            />
          )}

          {subTab === 'assistant' && (
            <AssistantAndSimulatorPanel
              report={filteredReport}
              language={language}
              products={workspace.products}
              branches={workspace.branches}
              allBranchBalances={workspace.allBranchBalances ?? workspace.inventoryBalances}
              canUseAssistant={canUseAssistant}
              onAskAi={async ({ question, inventoryDigest, history }) => {
                return cloudApi.askInventoryAiAssistant(workspace, {
                  lang: language,
                  question,
                  branchScopeLabel,
                  inventoryDigest,
                  history,
                });
              }}
            />
          )}
        </>
      )}
    </div>
  );
};
