import React, { useMemo } from 'react';
import { AlertTriangle, ArrowUpRight, Receipt, ShieldAlert } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { evaluateWorkspaceRisks } from '../domain/riskEngine';
import type { Language, PaymentMethod, Sale } from '../domain/types';
import type { WorkspaceBundle } from '../services/cloudCommerce';

interface OverviewViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  onNavigate: (tab: string) => void;
  onSelectReceipt: (sale: Sale) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  workspace,
  language,
  onNavigate,
  onSelectReceipt,
}) => {
  const t = getTranslations(language);
  const { summary, sales, products, inventoryBalances } = workspace;

  const riskEval = useMemo(
    () =>
      evaluateWorkspaceRisks({
        business: workspace.business,
        products: workspace.products,
        inventoryBalances: workspace.inventoryBalances,
        sales: workspace.sales,
        cashSessions: workspace.cashSessions,
        customers: workspace.customers,
        customerLedger: workspace.customerLedger,
      }),
    [
      workspace.business,
      workspace.products,
      workspace.inventoryBalances,
      workspace.sales,
      workspace.cashSessions,
      workspace.customers,
      workspace.customerLedger,
    ]
  );

  const lowStockProducts = products
    .filter((p) => p.isActive)
    .map((p) => {
      const qty = inventoryBalances
        .filter((b) => b.productId === p.id)
        .reduce((acc, b) => acc + b.quantity, 0);
      return { product: p, qty };
    })
    .filter((entry) => entry.qty <= entry.product.reorderLevel);

  const paymentKeys: PaymentMethod[] = [
    'cash',
    'mtn_momo',
    'airtel_money',
    'card',
    'bank_transfer',
    'credit',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{t.overview.title}</h1>
          <p className="mt-1 text-sm text-slate-600">{t.overview.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('pos')}
          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span>{t.nav.pos}</span>
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.overview.netSales}</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatRwf(summary.netSales)}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {summary.totalSalesCount} {language === 'rw' ? 'inyemezabuguzi' : 'receipts'} · {t.overview.grossSales}: {formatRwf(summary.grossSales)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.overview.grossProfit}</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {formatRwf(summary.grossProfit)}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            COGS: {formatRwf(summary.cogsTotal)} · {t.overview.vatCollected}: {formatRwf(summary.vatCollected)}
            {(summary.localLevyCollected ?? 0) > 0 && (
              <> · {t.posTax.localLevy}: {formatRwf(summary.localLevyCollected ?? 0)}</>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.overview.operatingExpenses}</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatRwf(summary.operatingExpenses)}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {t.overview.netOperatingIncome}: {formatRwf(summary.netOperatingIncome)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.overview.stockValuation}</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatRwf(summary.stockValuationCost)}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {t.overview.lowStockItems}: <span className={summary.lowStockCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-700'}>{summary.lowStockCount}</span> · {t.overview.customerCredit}: {formatRwf(summary.outstandingCredit)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {t.overview.recentSales}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              {language === 'rw' ? 'Reba byose' : 'View all'}
            </button>
          </div>
          {sales.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t.common.noData}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Receipt</th>
                    <th className="py-2.5 px-4">{t.common.date}</th>
                    <th className="py-2.5 px-4">{t.pos.paymentMethod}</th>
                    <th className="py-2.5 px-4 text-right">{t.common.amount}</th>
                    <th className="py-2.5 px-4 text-right">EBM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {sales.slice(0, 6).map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                        {sale.receiptNumber}
                        {sale.status === 'voided' && (
                          <span className="ml-2 text-red-700 font-sans font-semibold">VOID</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {formatKigaliDateTime(sale.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {t.paymentMethods[sale.paymentMethod]}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatRwf(sale.total)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectReceipt(sale)}
                          aria-label={`View receipt ${sale.receiptNumber}`}
                          className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-medium"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>
                            {sale.ebm.syncStatus === 'verified_production'
                              ? 'EBM LIVE'
                              : sale.ebm.syncStatus === 'queued_offline'
                                ? 'QUEUED'
                                : 'EBM'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 mb-4">
              {t.overview.paymentBreakdown}
            </h2>
            <div className="space-y-3">
              {paymentKeys.map((method) => {
                const amount = summary.paymentTotals[method] ?? 0;
                const pct =
                  summary.grossSales > 0 ? Math.round((amount / summary.grossSales) * 100) : 0;
                return (
                  <div key={method} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-700 font-medium">{t.paymentMethods[method]}</span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {formatRwf(amount)} · {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-700 rounded-full"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                {t.overview.lowStockAlert}
              </h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('inventoryIntelligence')}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  {t.nav.inventoryIntelligence}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  {t.nav.inventory}
                </button>
              </div>
            </div>
            {lowStockProducts.length === 0 ? (
              <p className="text-xs text-slate-500">
                {language === 'rw'
                  ? 'Ibicuruzwa byose biri ku rugero rwiza.'
                  : 'All active products are above reorder thresholds.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {lowStockProducts.map(({ product, qty }) => (
                  <li key={product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="font-medium text-slate-800 truncate">{product.nameRw}</span>
                    </div>
                    <span className="font-mono text-amber-700 font-semibold tabular-nums shrink-0">
                      {qty} / {product.reorderLevel} {product.unit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {riskEval.metrics.totalRisks > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-700" />
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    {t.nav.riskAi}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('riskAi')}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  {t.riskAi.analyzeWithAi}
                </button>
              </div>
              <div className="text-xs text-slate-600 tabular-nums">
                {riskEval.metrics.criticalCount} {t.riskAi.criticalRisks} · {riskEval.metrics.highCount} {t.riskAi.highRisks} · {t.riskAi.totalExposure}: {formatRwf(riskEval.metrics.totalExposureRwf)}
              </div>
              <ul className="divide-y divide-slate-100 text-xs">
                {riskEval.risks.slice(0, 3).map((r) => (
                  <li key={r.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-800 truncate">
                      {language === 'rw' ? r.titleRw : r.titleEn}
                    </span>
                    <span className="font-mono text-[11px] uppercase text-amber-700 shrink-0">
                      {r.severity}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
