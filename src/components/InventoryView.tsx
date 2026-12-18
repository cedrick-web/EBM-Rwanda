import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus, Search, TrendingUp } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { downloadCsv } from '../utils/csv';

interface InventoryViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onNavigate?: (tab: string) => void;
  onRefresh: () => Promise<void>;
}

const PAGE_SIZE = 25;

export const InventoryView: React.FC<InventoryViewProps> = ({
  workspace,
  language,
  selectedBranchId,
  onNavigate,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const canAdjust = hasPermission(workspace.user.role, 'adjust_stock');
  const [modalOpen, setModalOpen] = useState(false);
  const [productId, setProductId] = useState(workspace.products[0]?.id ?? '');
  const [movementType, setMovementType] = useState<'adjustment' | 'damage' | 'sale_return'>('adjustment');
  const [quantityDelta, setQuantityDelta] = useState('1');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [ledgerSearch, setLedgerSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [ledgerSearch, typeFilter]);

  useEffect(() => {
    if (!productId && workspace.products[0]?.id) {
      setProductId(workspace.products[0].id);
    }
  }, [workspace.products, productId]);

  const activeProducts = useMemo(
    () => workspace.products.filter((p) => p.isActive),
    [workspace.products]
  );

  const filteredMovements = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return workspace.stockMovements.filter((mov) => {
      if (typeFilter !== 'all' && mov.movementType !== typeFilter) return false;
      if (!q) return true;
      return (
        mov.productName.toLowerCase().includes(q) ||
        mov.reason.toLowerCase().includes(q) ||
        mov.actorName.toLowerCase().includes(q) ||
        mov.movementType.toLowerCase().includes(q)
      );
    });
  }, [workspace.stockMovements, ledgerSearch, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredMovements.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedMovements = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredMovements.slice(start, start + PAGE_SIZE);
  }, [filteredMovements, safePage]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!(productId || workspace.products[0]?.id)) {
      setError(language === 'rw' ? 'Nta gicuruzwa gihari.' : 'No product available.');
      return;
    }
    setSubmitting(true);
    try {
      await cloudApi.adjustStock(workspace, {
        branchId: selectedBranchId,
        productId: productId || workspace.products[0].id,
        quantityDelta: Number(quantityDelta),
        movementType,
        reason,
      });
      setModalOpen(false);
      setReason('');
      setQuantityDelta('1');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : language === 'rw' ? 'Guhindura ububiko byanze.' : 'Adjustment failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportMovements = () => {
    downloadCsv(
      'sms-rwanda-stock-movements.csv',
      ['Date', 'Product', 'Movement Type', 'Delta', 'Balance After', 'Reason', 'Actor'],
      filteredMovements.map((mov) => [
        mov.createdAt,
        mov.productName,
        mov.movementType,
        mov.quantityDelta,
        mov.balanceAfter,
        mov.reason,
        mov.actorName,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{t.nav.inventory}</h1>
          <p className="mt-1 text-xs text-slate-600">
            {language === 'rw'
              ? 'Buri mpinduka mu bubiko ikora inyandiko idahinduka (append-only ledger) hamwe n’impamvu yayo.'
              : 'Every stock change creates an immutable movement entry with actor, branch, and reason.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('inventoryIntelligence')}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg flex items-center gap-1.5"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
              <span>{t.nav.inventoryIntelligence}</span>
            </button>
          )}
          {canAdjust && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setModalOpen(true);
              }}
              className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              {language === 'rw' ? 'Hindura Ububiko' : 'Adjust Stock'}
            </button>
          )}
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Imibare y’Ububiko mu Ishami' : 'Branch On-Hand Balances'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">SKU</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Bihari' : 'On Hand'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Icyo kugereranyaho' : 'Reorder Level'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Agaciro (Ikiguzi)' : 'Cost Value'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {activeProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                activeProducts.map((p) => {
                  const qty = workspace.inventoryBalances
                    .filter((b) => b.productId === p.id && b.branchId === selectedBranchId)
                    .reduce((acc, b) => acc + b.quantity, 0);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-600">{p.sku}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {language === 'rw' ? p.nameRw : p.name}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        <span className={qty <= p.reorderLevel ? 'text-amber-700' : 'text-slate-900'}>
                          {qty} {p.unit}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-500 tabular-nums">
                        {p.reorderLevel}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                        {formatRwf(qty * p.unitCost)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Igitabo cy’Impinduka z’Ububiko' : 'Immutable Stock Movement Ledger'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label={t.common.search}
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder={t.common.search}
                className="pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <select
              aria-label={language === 'rw' ? 'Ubwoko' : 'Movement Type'}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="all">{language === 'rw' ? 'Byose' : 'All Types'}</option>
              <option value="sale">{language === 'rw' ? 'Ibyagurishijwe' : 'Sale'}</option>
              <option value="purchase_receipt">{language === 'rw' ? 'Ibyinjiye (Purchase)' : 'Purchase Receipt'}</option>
              <option value="adjustment">{language === 'rw' ? 'Icyahinduwe' : 'Adjustment'}</option>
              <option value="damage">{language === 'rw' ? 'Ibyangiritse' : 'Damage'}</option>
              <option value="sale_return">{language === 'rw' ? 'Ibyagaruwe' : 'Sale Return'}</option>
              <option value="opening">{language === 'rw' ? 'Ububiko bw’Ibanze' : 'Opening'}</option>
            </select>
            <button
              type="button"
              onClick={handleExportMovements}
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.common.exportCsv}</span>
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{t.common.date}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Ubwoko' : 'Type'}</th>
                <th className="py-2.5 px-4 text-right">Delta</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Byasigaye' : 'Balance'}</th>
                <th className="py-2.5 px-4">{t.common.reason}</th>
                <th className="py-2.5 px-4">{t.common.actor}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {pagedMovements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                pagedMovements.map((mov) => (
                  <tr key={mov.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">
                      {formatKigaliDateTime(mov.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{mov.productName}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{mov.movementType}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                        mov.quantityDelta > 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {mov.quantityDelta > 0 ? `+${mov.quantityDelta}` : mov.quantityDelta}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-800 tabular-nums">
                      {mov.balanceAfter}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{mov.reason}</td>
                    <td className="py-2.5 px-4 text-slate-700">{mov.actorName}</td>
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
              {Math.min(safePage * PAGE_SIZE, filteredMovements.length)} {t.pagination.of} {filteredMovements.length}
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
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAdjust}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Hindura Ububiko (Stock Adjustment)' : 'Stock Adjustment'}
            </h2>
            {error && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>
            )}
            <div>
              <label htmlFor="adj-prod" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Igicuruzwa' : 'Product'}
              </label>
              <select
                id="adj-prod"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {workspace.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {language === 'rw' ? p.nameRw : p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="adj-type" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Ubwoko bw’Impinduka' : 'Movement Type'}
                </label>
                <select
                  id="adj-type"
                  value={movementType}
                  onChange={(e) =>
                    setMovementType(e.target.value as 'adjustment' | 'damage' | 'sale_return')
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="adjustment">{language === 'rw' ? 'Kosora Ububiko (adjustment)' : 'adjustment'}</option>
                  <option value="damage">{language === 'rw' ? 'Ibyangiritse (damage)' : 'damage'}</option>
                  <option value="sale_return">{language === 'rw' ? 'Ibyagaruwe (sale_return)' : 'sale_return'}</option>
                </select>
              </div>
              <div>
                <label htmlFor="adj-delta" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Umubare wiyongera / ugabanuka (+/-)' : 'Quantity Delta (+/-)'}
                </label>
                <input
                  id="adj-delta"
                  type="number"
                  required
                  value={quantityDelta}
                  onChange={(e) => setQuantityDelta(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="adj-reason" className="block font-medium text-slate-700 mb-1">
                {t.common.reason}
              </label>
              <input
                id="adj-reason"
                type="text"
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={language === 'rw' ? 'Kubara ububiko mu ishami' : 'Physical stock count reconciliation'}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting || workspace.products.length === 0}
                className="px-4 py-2 font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg disabled:opacity-50"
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
