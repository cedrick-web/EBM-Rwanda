import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Receipt, Search, Users, X, Package } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatRwf } from '../domain/money';
import type { Language, Sale } from '../domain/types';
import type { WorkspaceBundle } from '../services/cloudCommerce';

export interface QuickJumpNavItem {
  id: string;
  label: string;
}

interface QuickJumpModalProps {
  open: boolean;
  onClose: () => void;
  workspace: WorkspaceBundle;
  language: Language;
  navItems: QuickJumpNavItem[];
  onNavigate: (tabId: string) => void;
  onSelectReceipt: (sale: Sale) => void;
}

export const QuickJumpModal: React.FC<QuickJumpModalProps> = ({
  open,
  onClose,
  workspace,
  language,
  navItems,
  onNavigate,
  onSelectReceipt,
}) => {
  const t = getTranslations(language);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedViews = navItems.filter((item) =>
      !q ? true : item.label.toLowerCase().includes(q)
    );
    const matchedProducts = q
      ? workspace.products
          .filter(
            (p) =>
              p.isActive &&
              (p.name.toLowerCase().includes(q) ||
                p.nameRw.toLowerCase().includes(q) ||
                p.sku.toLowerCase().includes(q) ||
                p.barcode.toLowerCase().includes(q))
          )
          .slice(0, 5)
      : [];
    const matchedSales = q
      ? workspace.sales
          .filter(
            (s) =>
              s.receiptNumber.toLowerCase().includes(q) ||
              (s.customerName ?? '').toLowerCase().includes(q)
          )
          .slice(0, 5)
      : [];
    const matchedCustomers = q
      ? workspace.customers
          .filter(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              (c.tin ?? '').toLowerCase().includes(q) ||
              c.phone.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];

    return { matchedViews, matchedProducts, matchedSales, matchedCustomers };
  }, [query, navItems, workspace.products, workspace.sales, workspace.customers]);

  if (!open) return null;

  const hasAny =
    results.matchedViews.length > 0 ||
    results.matchedProducts.length > 0 ||
    results.matchedSales.length > 0 ||
    results.matchedCustomers.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center p-4 pt-16 sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label={t.quickJump.buttonLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden shadow-xl">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2.5">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'Enter' && results.matchedViews.length > 0 && !query.trim()) {
                onNavigate(results.matchedViews[0].id);
                onClose();
              }
            }}
            placeholder={t.quickJump.placeholder}
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="p-1 rounded text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-3 text-xs">
          {!hasAny && (
            <div className="py-8 text-center text-slate-500">{t.quickJump.noResults}</div>
          )}

          {results.matchedViews.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t.quickJump.viewsHeading}
              </div>
              {results.matchedViews.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    onClose();
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-emerald-50 text-left flex items-center justify-between text-slate-800 font-medium"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              ))}
            </div>
          )}

          {results.matchedProducts.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t.quickJump.productsHeading}
              </div>
              {results.matchedProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onNavigate('products');
                    onClose();
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-slate-50 text-left flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Package className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="font-medium text-slate-900 truncate">
                      {language === 'rw' ? p.nameRw : p.name}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">{p.sku}</span>
                  </span>
                  <span className="font-mono text-slate-700 shrink-0 tabular-nums">
                    {formatRwf(p.sellingPrice)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.matchedSales.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t.quickJump.salesHeading}
              </div>
              {results.matchedSales.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSelectReceipt(s);
                    onClose();
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-slate-50 text-left flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Receipt className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="font-mono font-semibold text-slate-900">{s.receiptNumber}</span>
                    <span className="text-slate-500 truncate">{s.customerName ?? 'Walk-in'}</span>
                  </span>
                  <span className="font-mono text-slate-700 shrink-0 tabular-nums">
                    {formatRwf(s.total)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.matchedCustomers.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t.quickJump.customersHeading}
              </div>
              {results.matchedCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onNavigate('customers');
                    onClose();
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-slate-50 text-left flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Users className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="font-medium text-slate-900 truncate">{c.name}</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0">
                    {c.tin || c.phone}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
