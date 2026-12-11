import React, { useEffect, useMemo, useState } from 'react';
import { Archive, ChevronLeft, ChevronRight, Download, Plus, RotateCcw, Search } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language, TaxCategory } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { downloadCsv } from '../utils/csv';

interface ProductsViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onRefresh: () => Promise<void>;
}

const PAGE_SIZE = 25;

export const ProductsView: React.FC<ProductsViewProps> = ({
  workspace,
  language,
  selectedBranchId,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [search, showArchived]);

  const [form, setForm] = useState({
    categoryId: workspace.categories[0]?.id ?? '',
    name: '',
    nameRw: '',
    sku: '',
    barcode: '',
    unit: 'piece',
    unitCost: '0',
    sellingPrice: '0',
    reorderLevel: '5',
    taxCategory: 'B_VAT_18' as TaxCategory,
    initialStock: '0',
  });

  const canManage = hasPermission(workspace.user.role, 'manage_products');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.products.filter((p) => {
      if (!showArchived && !p.isActive) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nameRw.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [workspace.products, search, showArchived]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await cloudApi.createProduct(workspace, {
        categoryId: form.categoryId || workspace.categories[0]?.id,
        name: form.name,
        nameRw: form.nameRw || form.name,
        sku: form.sku,
        barcode: form.barcode,
        unit: form.unit,
        unitCost: Number(form.unitCost),
        sellingPrice: Number(form.sellingPrice),
        reorderLevel: Number(form.reorderLevel),
        taxCategory: form.taxCategory,
        initialStock: Number(form.initialStock),
        branchId: selectedBranchId,
      });
      setModalOpen(false);
      setForm({
        categoryId: workspace.categories[0]?.id ?? '',
        name: '',
        nameRw: '',
        sku: '',
        barcode: '',
        unit: 'piece',
        unitCost: '0',
        sellingPrice: '0',
        reorderLevel: '5',
        taxCategory: 'B_VAT_18',
        initialStock: '0',
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create product');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    downloadCsv(
      'sms-rwanda-products.csv',
      ['SKU', 'Barcode', 'Name (RW)', 'Name (EN)', 'Unit Cost RWF', 'Selling Price RWF', 'Tax Category', 'Active'],
      filtered.map((p) => [
        p.sku,
        p.barcode,
        p.nameRw,
        p.name,
        p.unitCost,
        p.sellingPrice,
        p.taxCategory,
        p.isActive,
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-slate-900">{t.nav.products}</h1>
        <div className="flex flex-wrap items-center gap-2">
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
            onClick={() => setShowArchived((v) => !v)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"
          >
            {showArchived
              ? language === 'rw'
                ? 'Hisha ibyahagaritswe'
                : 'Hide Archived'
              : language === 'rw'
                ? 'Erekana ibyahagaritswe'
                : 'Show Archived'}
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            {t.common.exportCsv}
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              {language === 'rw' ? 'Igicuruzwa Gishya' : 'New Product'}
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">SKU / Barcode</th>
                <th className="py-3 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
                <th className="py-3 px-4">{language === 'rw' ? 'Umusoro' : 'Tax'}</th>
                <th className="py-3 px-4 text-right">{language === 'rw' ? 'Ikiguzi' : 'Cost'}</th>
                <th className="py-3 px-4 text-right">{language === 'rw' ? 'Igiciro' : 'Price'}</th>
                <th className="py-3 px-4 text-right">{language === 'rw' ? 'Ububiko' : 'Stock'}</th>
                <th className="py-3 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {pagedProducts.map((p) => {
                const stock = workspace.inventoryBalances
                  .filter((b) => b.productId === p.id && b.branchId === selectedBranchId)
                  .reduce((acc, b) => acc + b.quantity, 0);
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-slate-700">
                      <div className="font-semibold text-slate-900">{p.sku}</div>
                      <div className="text-[11px] text-slate-500">{p.barcode || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">
                        {language === 'rw' ? p.nameRw : p.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.unit} · {!p.isActive ? 'ARCHIVED' : 'ACTIVE'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{t.taxCategories[p.taxCategory]}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                      {formatRwf(p.unitCost)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatRwf(p.sellingPrice)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <span className={stock <= p.reorderLevel ? 'text-amber-700 font-semibold' : 'text-slate-900'}>
                        {stock}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canManage && (
                        <button
                          type="button"
                          onClick={async () => {
                            await cloudApi.toggleArchiveProduct(workspace, p.id);
                            await onRefresh();
                          }}
                          className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium"
                        >
                          {p.isActive ? <Archive className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                          <span>{p.isActive ? (language === 'rw' ? 'Hagarika' : 'Archive') : (language === 'rw' ? 'Subizaho' : 'Restore')}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              {t.pagination.showing} {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} {t.pagination.of} {filtered.length}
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

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreate}
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Ongeramo Igicuruzwa Gishya' : 'Add New Product'}
            </h2>
            {error && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-xs text-red-700">
                {error}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="prd-name-rw" className="block font-medium text-slate-700 mb-1">
                  Izina (Kinyarwanda)
                </label>
                <input
                  id="prd-name-rw"
                  required
                  value={form.nameRw}
                  onChange={(e) => setForm({ ...form, nameRw: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prd-name-en" className="block font-medium text-slate-700 mb-1">
                  Name (English)
                </label>
                <input
                  id="prd-name-en"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prd-sku" className="block font-medium text-slate-700 mb-1">
                  SKU
                </label>
                <input
                  id="prd-sku"
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="INY-2026"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prd-barcode" className="block font-medium text-slate-700 mb-1">
                  Barcode
                </label>
                <input
                  id="prd-barcode"
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prd-cat" className="block font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  id="prd-cat"
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {workspace.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {language === 'rw' ? c.nameRw : c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prd-tax" className="block font-medium text-slate-700 mb-1">
                  Tax Category
                </label>
                <select
                  id="prd-tax"
                  value={form.taxCategory}
                  onChange={(e) => setForm({ ...form, taxCategory: e.target.value as TaxCategory })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {(['B_VAT_18', 'A_EXEMPT', 'C_ZERO'] as TaxCategory[]).map((tc) => (
                    <option key={tc} value={tc}>
                      {t.taxCategories[tc]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prd-cost" className="block font-medium text-slate-700 mb-1">
                  Unit Cost (RWF)
                </label>
                <input
                  id="prd-cost"
                  type="number"
                  min={0}
                  required
                  value={form.unitCost}
                  onChange={(e) => setForm({ ...form, unitCost: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prd-price" className="block font-medium text-slate-700 mb-1">
                  Selling Price (RWF)
                </label>
                <input
                  id="prd-price"
                  type="number"
                  min={0}
                  required
                  value={form.sellingPrice}
                  onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prd-reorder" className="block font-medium text-slate-700 mb-1">
                  Reorder Level
                </label>
                <input
                  id="prd-reorder"
                  type="number"
                  min={0}
                  value={form.reorderLevel}
                  onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prd-stock" className="block font-medium text-slate-700 mb-1">
                  Opening Stock
                </label>
                <input
                  id="prd-stock"
                  type="number"
                  min={0}
                  value={form.initialStock}
                  onChange={(e) => setForm({ ...form, initialStock: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
