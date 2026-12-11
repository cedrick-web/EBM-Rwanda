import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Receipt, RotateCcw, Search } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language, Sale } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { downloadCsv } from '../utils/csv';

interface SalesViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  onSelectReceipt: (sale: Sale) => void;
  onRefresh: () => Promise<void>;
}

const PAGE_SIZE = 25;

export const SalesView: React.FC<SalesViewProps> = ({
  workspace,
  language,
  onSelectReceipt,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [voidTarget, setVoidTarget] = useState<Sale | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canVoid = hasPermission(workspace.user.role, 'void_sale');

  useEffect(() => {
    setPage(1);
  }, [search]);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workspace.sales;
    return workspace.sales.filter(
      (s) =>
        s.receiptNumber.toLowerCase().includes(q) ||
        s.cashierName.toLowerCase().includes(q) ||
        (s.customerName ?? '').toLowerCase().includes(q) ||
        s.ebm.receiptSignature.toLowerCase().includes(q)
    );
  }, [workspace.sales, search]);

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedSales = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSales.slice(start, start + PAGE_SIZE);
  }, [filteredSales, safePage]);

  const handleExport = () => {
    downloadCsv(
      `sms-rwanda-sales-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Receipt',
        'Kigali Date',
        'Branch',
        'Cashier',
        'Customer',
        'Customer TIN',
        'Payment Method',
        'Status',
        'Subtotal RWF',
        'Discount RWF',
        'VAT RWF',
        'Total RWF',
        'EBM Signature',
      ],
      filteredSales.map((s) => [
        s.receiptNumber,
        formatKigaliDateTime(s.createdAt),
        s.branchName,
        s.cashierName,
        s.customerName ?? 'Walk-in',
        s.customerTin ?? '',
        s.paymentMethod,
        s.status,
        s.subtotal,
        s.discountTotal,
        s.taxTotal,
        s.total,
        s.ebm.receiptSignature,
      ])
    );
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    setVoidError(null);
    setSubmitting(true);
    try {
      await cloudApi.voidSale(workspace, voidTarget.id, voidReason);
      setVoidTarget(null);
      setVoidReason('');
      await onRefresh();
    } catch (err) {
      setVoidError(err instanceof Error ? err.message : 'Unable to void sale');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-slate-900">{t.nav.sales}</h1>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label={t.common.search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {t.common.exportCsv}
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Receipt</th>
                <th className="py-3 px-4">{t.common.date}</th>
                <th className="py-3 px-4">{t.pos.selectCustomer}</th>
                <th className="py-3 px-4">{t.pos.paymentMethod}</th>
                <th className="py-3 px-4 text-right">{t.common.vat}</th>
                <th className="py-3 px-4 text-right">{t.common.total}</th>
                <th className="py-3 px-4">{t.common.status}</th>
                <th className="py-3 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {pagedSales.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                pagedSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {sale.receiptNumber}
                      <div className="text-[11px] font-normal text-slate-500">{sale.cashierName}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                      {formatKigaliDateTime(sale.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {sale.customerName ?? t.pos.walkInCustomer}
                      {sale.customerTin && (
                        <div className="text-[11px] font-mono text-slate-500">TIN: {sale.customerTin}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {t.paymentMethods[sale.paymentMethod]}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                      {formatRwf(sale.taxTotal)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatRwf(sale.total)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            sale.status === 'voided' ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {sale.status.toUpperCase()}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                            sale.ebm.syncStatus === 'verified_production'
                              ? 'text-emerald-800'
                              : sale.ebm.syncStatus === 'queued_offline'
                                ? 'text-slate-600'
                                : 'text-amber-800'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              sale.ebm.syncStatus === 'verified_production'
                                ? 'bg-emerald-600'
                                : sale.ebm.syncStatus === 'queued_offline'
                                  ? 'bg-slate-400'
                                  : 'bg-amber-500'
                            }`}
                          />
                          <span>
                            {sale.ebm.syncStatus === 'verified_production'
                              ? 'RRA Live'
                              : sale.ebm.syncStatus === 'queued_offline'
                                ? 'Queued'
                                : 'Sandbox'}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectReceipt(sale)}
                        className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-medium"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>EBM</span>
                      </button>
                      {canVoid && sale.status !== 'voided' && (
                        <button
                          type="button"
                          onClick={() => setVoidTarget(sale)}
                          className="inline-flex items-center gap-1 text-red-700 hover:text-red-800 font-medium"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Void</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              {t.pagination.showing} {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredSales.length)} {t.pagination.of}{' '}
              {filteredSales.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{t.pagination.prev}</span>
              </button>
              <span className="font-mono tabular-nums">
                {t.pagination.page} {safePage}/{totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <span>{t.pagination.next}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {voidTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmVoid}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Hagarika Inyemezabuguzi' : 'Void Fiscal Receipt'} · {voidTarget.receiptNumber}
            </h2>
            <p className="text-xs text-slate-600">
              {language === 'rw'
                ? 'Ibi bizasubiza ibicuruzwa mu bubiko kandi byandikwe mu gitabo cy’ubugenzuzi (SHA-256).'
                : 'Voiding reverses stock movements and records a critical entry in the SHA-256 audit log.'}
            </p>
            {voidError && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-xs text-red-700">
                {voidError}
              </div>
            )}
            <div>
              <label htmlFor="void-reason" className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.reason}
              </label>
              <input
                id="void-reason"
                type="text"
                required
                minLength={4}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Customer returned wrong item"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setVoidTarget(null);
                  setVoidReason('');
                  setVoidError(null);
                }}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium bg-red-700 hover:bg-red-800 text-white rounded-lg"
              >
                {t.common.confirm}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
