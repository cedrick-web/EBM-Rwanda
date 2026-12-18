import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Minus,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Undo2,
} from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import {
  calculatePartialReturnSummary,
  computeRemainingReturnableItems,
  getSalePaymentAllocations,
} from '../domain/posAdvanced';
import { hasPermission } from '../domain/security';
import type { Language, PaymentMethod, Sale, SaleReturnRecord } from '../domain/types';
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
  const [returnTarget, setReturnTarget] = useState<Sale | null>(null);
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>('cash');
  const [returnReason, setReturnReason] = useState('');
  const [returnError, setReturnError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canVoid = hasPermission(workspace.user.role, 'void_sale');
  const saleReturns = workspace.saleReturns ?? [];

  const returnsBySale = useMemo(() => {
    const map = new Map<string, SaleReturnRecord[]>();
    for (const ret of saleReturns) {
      const list = map.get(ret.saleId) ?? [];
      list.push(ret);
      map.set(ret.saleId, list);
    }
    return map;
  }, [saleReturns]);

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

  const returnableLines = useMemo(() => {
    if (!returnTarget) return [];
    return computeRemainingReturnableItems(returnTarget, saleReturns);
  }, [returnTarget, saleReturns]);

  const returnPreview = useMemo(() => {
    if (!returnTarget) return null;
    try {
      return calculatePartialReturnSummary(returnTarget, saleReturns, returnQtys);
    } catch {
      return null;
    }
  }, [returnTarget, saleReturns, returnQtys]);

  const openReturnModal = (sale: Sale) => {
    const lines = computeRemainingReturnableItems(sale, saleReturns);
    const initialQtys: Record<string, number> = {};
    for (const line of lines) {
      initialQtys[line.productId] = 0;
    }
    setReturnTarget(sale);
    setReturnQtys(initialQtys);
    setRefundMethod(sale.paymentMethod === 'credit' && sale.customerId ? 'credit' : 'cash');
    setReturnReason('');
    setReturnError(null);
  };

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

  const handleConfirmPartialReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    setReturnError(null);
    setSubmitting(true);
    try {
      await cloudApi.processPartialReturn(workspace, {
        saleId: returnTarget.id,
        requestedQuantities: returnQtys,
        refundMethod,
        reason: returnReason,
      });
      setReturnTarget(null);
      setReturnReason('');
      await onRefresh();
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : 'Unable to process credit note');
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
                pagedSales.map((sale) => {
                  const allocations = getSalePaymentAllocations(sale);
                  const linked = returnsBySale.get(sale.id) ?? [];
                  const refundedTotal = linked.reduce((sum, r) => sum + r.refundTotal, 0);
                  const hasReturnableItems =
                    sale.status !== 'voided' &&
                    computeRemainingReturnableItems(sale, saleReturns).some(
                      (line) => line.remainingReturnableQuantity > 0
                    );

                  return (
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
                        {allocations.length > 1 ? (
                          <div>
                            <span className="font-semibold text-emerald-800">
                              {t.posAdvanced.paymentModeSplit}
                            </span>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {allocations
                                .map((a) => `${t.paymentMethods[a.method]}: ${formatRwf(a.amount)}`)
                                .join(' + ')}
                            </div>
                          </div>
                        ) : (
                          t.paymentMethods[sale.paymentMethod]
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                        {formatRwf(sale.taxTotal)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatRwf(sale.total)}
                        {refundedTotal > 0 && (
                          <div className="text-[11px] font-normal text-rose-700">
                            CRN -{formatRwf(refundedTotal)}
                          </div>
                        )}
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
                        {canVoid && hasReturnableItems && (
                          <button
                            type="button"
                            onClick={() => openReturnModal(sale)}
                            className="inline-flex items-center gap-1 text-amber-700 hover:text-amber-800 font-medium"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                            <span>{t.posAdvanced.returnAction}</span>
                          </button>
                        )}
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
                  );
                })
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

      {/* Void Entire Receipt Modal */}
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

      {/* Partial Item Return & EBM Credit Note Modal */}
      {returnTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmPartialReturn}
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 my-auto"
          >
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {t.posAdvanced.partialReturnTitle} · {returnTarget.receiptNumber}
              </h2>
              <p className="mt-1 text-xs text-slate-600">{t.posAdvanced.partialReturnDesc}</p>
            </div>

            {returnError && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-xs text-red-700">
                {returnError}
              </div>
            )}

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3">Product</th>
                    <th className="py-2 px-3 text-right">{t.posAdvanced.remainingCol}</th>
                    <th className="py-2 px-3 text-right">{t.posAdvanced.returnQtyCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {returnableLines.map((line) => {
                    const currentVal = returnQtys[line.productId] ?? 0;
                    const maxVal = line.remainingReturnableQuantity;
                    return (
                      <tr key={line.productId}>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{line.productName}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {formatRwf(line.unitPrice)} · {line.sku}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {maxVal > 0 ? `${maxVal} / ${line.soldQuantity}` : t.posAdvanced.fullyReturnedLabel}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={currentVal <= 0}
                              onClick={() =>
                                setReturnQtys((prev) => ({
                                  ...prev,
                                  [line.productId]: Math.max(0, (prev[line.productId] ?? 0) - 1),
                                }))
                              }
                              className="w-6 h-6 rounded border border-slate-300 flex items-center justify-center disabled:opacity-40"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={maxVal}
                              disabled={maxVal <= 0}
                              value={currentVal}
                              onChange={(e) => {
                                const parsed = Math.max(
                                  0,
                                  Math.min(maxVal, Math.floor(Number(e.target.value) || 0))
                                );
                                setReturnQtys((prev) => ({ ...prev, [line.productId]: parsed }));
                              }}
                              className="w-12 px-1 py-1 text-center font-mono border border-slate-300 rounded"
                            />
                            <button
                              type="button"
                              disabled={currentVal >= maxVal}
                              onClick={() =>
                                setReturnQtys((prev) => ({
                                  ...prev,
                                  [line.productId]: Math.min(maxVal, (prev[line.productId] ?? 0) + 1),
                                }))
                              }
                              className="w-6 h-6 rounded border border-slate-300 flex items-center justify-center disabled:opacity-40"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="return-refund-method" className="block font-medium text-slate-700 mb-1">
                  {t.posAdvanced.refundMethodLabel}
                </label>
                <select
                  id="return-refund-method"
                  value={refundMethod}
                  onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="cash">{t.paymentMethods.cash}</option>
                  <option value="mtn_momo">{t.paymentMethods.mtn_momo}</option>
                  <option value="airtel_money">{t.paymentMethods.airtel_money}</option>
                  <option value="bank_transfer">{t.paymentMethods.bank_transfer}</option>
                  {returnTarget.customerId && (
                    <option value="credit">{t.paymentMethods.credit}</option>
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="return-reason" className="block font-medium text-slate-700 mb-1">
                  {t.common.reason}
                </label>
                <input
                  id="return-reason"
                  type="text"
                  required
                  minLength={3}
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder={t.posAdvanced.returnReasonPlaceholder}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {returnPreview && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>{t.common.subtotal}</span>
                  <span className="font-mono">-{formatRwf(returnPreview.refundSubtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{t.common.vat}</span>
                  <span className="font-mono">-{formatRwf(returnPreview.refundVat)}</span>
                </div>
                {returnPreview.refundLevy > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{t.posTax.localLevy}</span>
                    <span className="font-mono">-{formatRwf(returnPreview.refundLevy)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-amber-200">
                  <span>{t.posAdvanced.estimatedRefund}</span>
                  <span className="font-mono text-rose-700">-{formatRwf(returnPreview.refundTotal)}</span>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setReturnTarget(null);
                  setReturnError(null);
                }}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting || !returnPreview || returnPreview.refundTotal <= 0}
                className="px-4 py-2 text-xs font-semibold bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg"
              >
                {submitting ? t.posAdvanced.submittingCreditNote : t.posAdvanced.submitCreditNote}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
