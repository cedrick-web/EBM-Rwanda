import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Building2,
  Camera,
  CreditCard,
  FileCheck2,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import {
  LOCAL_LEVY_PRESETS,
  calculateCheckoutTaxSummary,
  clampLocalLevyRate,
  formatRwf,
  roundRwf,
} from '../domain/money';
import {
  computeBranchTopProducts,
  validateAndSummarizeSplitPayments,
  type ValidatedSplitPayments,
} from '../domain/posAdvanced';
import type { Language, PaymentMethod, Product, Sale } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { InfoTooltip } from './InfoTooltip';

interface PosViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onSaleCompleted: (sale: Sale) => void;
  onAskAiAboutError?: (errorText: string) => void;
}

interface CartLine {
  product: Product;
  quantity: number;
}

interface HeldCart {
  id: string;
  createdAt: string;
  customerId: string;
  discountInput: string;
  items: Array<{ productId: string; quantity: number }>;
  totalEstimate: number;
}

interface SplitRow {
  id: string;
  method: PaymentMethod;
  amount: string;
  reference: string;
}

function getHeldCartStorageKey(businessId: string, branchId: string): string {
  return `sms_rwanda_held_carts_${businessId}_${branchId}`;
}

function loadHeldCarts(businessId: string, branchId: string): HeldCart[] {
  try {
    const raw = window.localStorage.getItem(getHeldCartStorageKey(businessId, branchId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHeldCarts(businessId: string, branchId: string, carts: HeldCart[]): void {
  try {
    window.localStorage.setItem(getHeldCartStorageKey(businessId, branchId), JSON.stringify(carts));
  } catch {
    // Ignore storage quota errors
  }
}

const PAYMENT_OPTIONS: Array<{
  method: PaymentMethod;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { method: 'cash', icon: Banknote },
  { method: 'mtn_momo', icon: Smartphone },
  { method: 'airtel_money', icon: Smartphone },
  { method: 'card', icon: CreditCard },
  { method: 'bank_transfer', icon: Building2 },
  { method: 'credit', icon: FileCheck2 },
];

export const PosView: React.FC<PosViewProps> = ({
  workspace,
  language,
  selectedBranchId,
  onSaleCompleted,
  onAskAiAboutError,
}) => {
  const t = getTranslations(language);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<'single' | 'split'>('single');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [splitRows, setSplitRows] = useState<SplitRow[]>([
    { id: 'sp_1', method: 'cash', amount: '', reference: '' },
    { id: 'sp_2', method: 'mtn_momo', amount: '', reference: '' },
  ]);
  const [discountInput, setDiscountInput] = useState('0');
  const [localLevyRate, setLocalLevyRate] = useState<number>(() =>
    clampLocalLevyRate(workspace.business.localLevyRate)
  );
  const [amountTendered, setAmountTendered] = useState('');
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>(() =>
    loadHeldCarts(workspace.business.id, selectedBranchId)
  );
  const [scannerOpen, setScannerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHeldCarts(loadHeldCarts(workspace.business.id, selectedBranchId));
  }, [workspace.business.id, selectedBranchId]);

  useEffect(() => {
    setLocalLevyRate(clampLocalLevyRate(workspace.business.localLevyRate));
  }, [workspace.business.localLevyRate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && cart.length > 0 && !submitting) {
        e.preventDefault();
        void handleCheckout();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '/' || e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const stockMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const bal of workspace.inventoryBalances) {
      if (bal.branchId === selectedBranchId) {
        map.set(bal.productId, bal.quantity);
      }
    }
    return map;
  }, [workspace.inventoryBalances, selectedBranchId]);

  const topFavorites = useMemo(
    () =>
      computeBranchTopProducts(
        workspace.products,
        workspace.allBranchSales ?? workspace.sales,
        selectedBranchId,
        6
      ),
    [workspace.products, workspace.allBranchSales, workspace.sales, selectedBranchId]
  );

  const activeProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.products.filter((p) => {
      if (!p.isActive) return false;
      if (categoryId !== 'all' && p.categoryId !== categoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nameRw.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [workspace.products, categoryId, search]);

  const addToCart = (product: Product) => {
    setError(null);
    const available = stockMap.get(product.id) ?? 0;
    if (!workspace.business.allowNegativeStock && available <= 0) {
      setError(`${product.nameRw}: ${t.pos.outOfStock}`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((line) => line.product.id === product.id);
      if (existing) {
        if (!workspace.business.allowNegativeStock && existing.quantity + 1 > available) {
          setError(`${product.nameRw}: max ${available} ${product.unit}`);
          return prev;
        }
        return prev.map((line) =>
          line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleDetectedBarcode = (rawCode: string) => {
    const q = rawCode.trim().toLowerCase();
    if (!q) return;
    const exact = workspace.products.find(
      (p) => p.isActive && (p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q)
    );
    if (exact) {
      addToCart(exact);
    } else {
      setSearch(rawCode);
      setError(
        language === 'rw'
          ? `Nta gicuruzwa gifite barcode/SKU "${rawCode}".`
          : `No active product matches barcode/SKU "${rawCode}".`
      );
    }
  };

  const updateQty = (productId: string, delta: number) => {
    setError(null);
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.product.id !== productId) return line;
          const nextQty = line.quantity + delta;
          const available = stockMap.get(productId) ?? 0;
          if (!workspace.business.allowNegativeStock && nextQty > available) {
            setError(`${line.product.nameRw}: max ${available}`);
            return line;
          }
          return { ...line, quantity: nextQty };
        })
        .filter((line) => line.quantity > 0)
    );
  };

  const handleBarcodeKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && search) {
      e.preventDefault();
      setSearch('');
      return;
    }
    if (e.key === 'Enter' && search.trim()) {
      e.preventDefault();
      const q = search.trim().toLowerCase();
      const exact = workspace.products.find(
        (p) => p.isActive && (p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q)
      );
      if (exact) {
        addToCart(exact);
        setSearch('');
      }
    }
  };

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      map.set(line.product.id, line.quantity);
    }
    return map;
  }, [cart]);

  const preview = useMemo(() => {
    return calculateCheckoutTaxSummary({
      items: cart.map((line) => ({
        quantity: line.quantity,
        unitPrice: line.product.sellingPrice,
        unitCostSnapshot: line.product.unitCost,
        taxCategory: line.product.taxCategory,
      })),
      discountTotal: Number(discountInput) || 0,
      taxMode: workspace.business.taxMode,
      localLevyRate,
    });
  }, [cart, discountInput, workspace.business.taxMode, localLevyRate]);

  const splitEvaluation = useMemo<{
    valid: ValidatedSplitPayments | null;
    errorText: string | null;
    enteredTotal: number;
    remainingDue: number;
  }>(() => {
    if (paymentMode !== 'split') {
      return { valid: null, errorText: null, enteredTotal: 0, remainingDue: 0 };
    }
    const allocations = splitRows.map((row) => ({
      method: row.method,
      amount: roundRwf(Number(row.amount) || 0),
      reference: row.reference.trim() || null,
    }));
    const enteredTotal = allocations.reduce((s, r) => s + Math.max(0, r.amount), 0);
    const remainingDue = Math.max(0, preview.totalPayable - enteredTotal);
    try {
      const valid = validateAndSummarizeSplitPayments({
        allocations,
        totalPayable: preview.totalPayable,
        hasCustomer: Boolean(customerId),
      });
      return { valid, errorText: null, enteredTotal, remainingDue: 0 };
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      let errorText = t.posAdvanced.splitRemainingDue;
      if (code === 'CUSTOMER_REQUIRED_FOR_CREDIT') {
        errorText = t.posAdvanced.splitCreditRequiresCustomer;
      } else if (code === 'SPLIT_OVERPAYMENT_EXCEEDS_CASH') {
        errorText = t.posAdvanced.splitInvalidNonCashOverpay;
      } else if (code.startsWith('SPLIT_PAYMENT_SHORTFALL:')) {
        const diff = Number(code.split(':')[1] ?? 0);
        errorText = `${t.posAdvanced.splitRemainingDue}: ${formatRwf(diff)}`;
      } else if (code === 'SPLIT_PAYMENT_EMPTY') {
        errorText = `${t.posAdvanced.splitRemainingDue}: ${formatRwf(preview.totalPayable)}`;
      }
      return { valid: null, errorText, enteredTotal, remainingDue };
    }
  }, [paymentMode, splitRows, preview.totalPayable, customerId, t]);

  const handleHoldCurrentCart = () => {
    if (cart.length === 0) return;
    const held: HeldCart = {
      id: `hold-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      customerId,
      discountInput,
      items: cart.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
      totalEstimate: preview.totalPayable,
    };
    const next = [held, ...heldCarts].slice(0, 8);
    setHeldCarts(next);
    saveHeldCarts(workspace.business.id, selectedBranchId, next);
    setCart([]);
    setCustomerId('');
    setDiscountInput('0');
    setPaymentReference('');
    setAmountTendered('');
    setError(null);
  };

  const handleRecallCart = (heldId: string) => {
    const target = heldCarts.find((h) => h.id === heldId);
    if (!target) return;
    const restored: CartLine[] = [];
    for (const item of target.items) {
      const prod = workspace.products.find((p) => p.id === item.productId && p.isActive);
      if (prod) {
        restored.push({ product: prod, quantity: item.quantity });
      }
    }
    setCart(restored);
    setCustomerId(target.customerId);
    setDiscountInput(target.discountInput);
    const remaining = heldCarts.filter((h) => h.id !== heldId);
    setHeldCarts(remaining);
    saveHeldCarts(workspace.business.id, selectedBranchId, remaining);
    setError(null);
  };

  const handleDeleteHeldCart = (heldId: string) => {
    const remaining = heldCarts.filter((h) => h.id !== heldId);
    setHeldCarts(remaining);
    saveHeldCarts(workspace.business.id, selectedBranchId, remaining);
  };

  const selectedLevyPreset = useMemo(
    () =>
      LOCAL_LEVY_PRESETS.find((preset) => Math.abs(preset.rate - localLevyRate) < 0.0001) ??
      LOCAL_LEVY_PRESETS[0],
    [localLevyRate]
  );

  const tenderedNumeric = Math.max(0, roundRwf(Number(amountTendered) || 0));
  const changeDue = Math.max(0, tenderedNumeric - preview.totalPayable);
  const cashShortfall =
    paymentMode === 'single' &&
    paymentMethod === 'cash' &&
    tenderedNumeric > 0 &&
    preview.totalPayable > 0 &&
    tenderedNumeric < preview.totalPayable;

  const switchToSplitMode = () => {
    setPaymentMode('split');
    const entered = splitRows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    if (entered === 0 && preview.totalPayable > 0) {
      const half = roundRwf(preview.totalPayable / 2);
      const rest = Math.max(0, preview.totalPayable - half);
      setSplitRows([
        { id: 'sp_1', method: 'cash', amount: String(half), reference: '' },
        { id: 'sp_2', method: 'mtn_momo', amount: String(rest), reference: '' },
      ]);
    }
  };

  const handleAddSplitRow = () => {
    const used = new Set(splitRows.map((r) => r.method));
    const nextMethod = PAYMENT_OPTIONS.find((o) => !used.has(o.method))?.method ?? 'cash';
    const rem = splitEvaluation.remainingDue;
    setSplitRows((prev) => [
      ...prev,
      {
        id: `sp_${Date.now().toString(36)}`,
        method: nextMethod,
        amount: rem > 0 ? String(rem) : '',
        reference: '',
      },
    ]);
  };

  const handleUpdateSplitRow = (id: string, patch: Partial<SplitRow>) => {
    setSplitRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleRemoveSplitRow = (id: string) => {
    setSplitRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== id)));
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (paymentMode === 'split' && !splitEvaluation.valid) {
      setError(splitEvaluation.errorText ?? t.posAdvanced.splitRemainingDue);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const idempotencyKey = `pos-${crypto.randomUUID()}`;
      const res = await cloudApi.finalizeSale(workspace, {
        branchId: selectedBranchId,
        customerId: customerId || null,
        paymentMethod:
          paymentMode === 'split' && splitEvaluation.valid
            ? splitEvaluation.valid.primaryMethod
            : paymentMethod,
        paymentReference:
          paymentMode === 'split' && splitEvaluation.valid
            ? splitEvaluation.valid.compactReference
            : paymentReference.trim() || null,
        splitPayments:
          paymentMode === 'split' && splitEvaluation.valid
            ? splitEvaluation.valid.allocations
            : undefined,
        discountTotal: preview.discountTotal,
        localLevyRate,
        idempotencyKey,
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
      });
      setCart([]);
      setDiscountInput('0');
      setPaymentReference('');
      setAmountTendered('');
      setSplitRows([
        { id: 'sp_1', method: 'cash', amount: '', reference: '' },
        { id: 'sp_2', method: 'mtn_momo', amount: '', reference: '' },
      ]);
      setPaymentMode('single');
      onSaleCompleted(res.sale);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Product Picker */}
      <section className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-bold text-slate-900">{t.pos.title}</h1>
            <p className="text-[11px] text-slate-500 mt-0.5">{t.posTax.shortcutHint}</p>
          </div>
          <div className="flex items-center gap-2 flex-1 max-w-lg">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="search"
                aria-label={t.pos.searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleBarcodeKeyDown}
                placeholder={t.pos.searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="px-3 py-2 text-xs font-medium border border-emerald-600/40 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title={t.posAdvanced.scanBarcodeBtn}
            >
              <Camera className="w-4 h-4" />
              <span className="hidden sm:inline">{t.posAdvanced.scanBarcodeBtn}</span>
            </button>
          </div>
        </div>

        {/* Branch Top Sellers Quick-Tap Favorites */}
        {topFavorites.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700 inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-amber-600" />
                <span>{t.posAdvanced.quickFavoritesTitle}</span>
              </span>
              <span className="text-slate-500">{t.posAdvanced.quickFavoritesHint}</span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {topFavorites.map((fav) => {
                const qty = stockMap.get(fav.id) ?? 0;
                const disabled = !workspace.business.allowNegativeStock && qty <= 0;
                return (
                  <button
                    key={fav.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => addToCart(fav)}
                    className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:border-emerald-600 hover:bg-emerald-50/40 disabled:opacity-50 text-left shrink-0 transition-colors"
                  >
                    <div className="text-[11px] font-semibold text-slate-900 max-w-[140px] truncate">
                      {language === 'rw' ? fav.nameRw : fav.name}
                    </div>
                    <div className="text-[10px] font-mono text-emerald-700 tabular-nums">
                      {formatRwf(fav.sellingPrice)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryId('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              categoryId === 'all'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t.pos.allCategories}
          </button>
          {workspace.categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryId(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                categoryId === cat.id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {language === 'rw' ? cat.nameRw : cat.name}
            </button>
          ))}
        </div>

        {activeProducts.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-xs text-slate-600">
            {search.trim()
              ? language === 'rw'
                ? 'Nta gicuruzwa cyahuye n’ibyo ushakisha.'
                : 'No products match your search or category filter.'
              : language === 'rw'
                ? 'Nta bicuruzwa biraboneka muri iri shami. Bikore muri "Ibicuruzwa" cyangwa wakire ibicuruzwa muri "Ibyaguzwe".'
                : 'No active products found yet. Add products in the Products tab or receive inventory in Purchases.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {activeProducts.map((product) => {
              const qty = stockMap.get(product.id) ?? 0;
              const inCartQty = cartQtyMap.get(product.id) ?? 0;
              const outOfStock = !workspace.business.allowNegativeStock && qty <= 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(product)}
                  className={`text-left p-3.5 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    outOfStock
                      ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                      : inCartQty > 0
                        ? 'border-emerald-600 bg-emerald-50/40'
                        : 'border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/30 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {language === 'rw' ? product.nameRw : product.name}
                    </div>
                    {inCartQty > 0 && (
                      <span className="font-mono text-xs font-bold text-emerald-700 shrink-0 tabular-nums">
                        ×{inCartQty}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 font-mono">
                    {product.sku} · {t.taxCategories[product.taxCategory]}
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                      {formatRwf(product.sellingPrice)}
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        qty <= product.reorderLevel ? 'text-amber-700 font-semibold' : 'text-slate-600'
                      }`}
                    >
                      {qty > 0 ? `${qty} ${product.unit}` : t.pos.outOfStock}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: Cart & Rwanda VAT / Local Levy Checkout Summary */}
      <aside className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 sticky top-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 gap-2">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <ShoppingCart className="w-4 h-4 text-emerald-700" />
            <span>{t.pos.cartTitle}</span>
          </div>
          <div className="flex items-center gap-2">
            {cart.length > 0 && (
              <button
                type="button"
                onClick={handleHoldCurrentCart}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                title={t.posExtra.holdCart}
              >
                <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                <span>{t.posExtra.holdCart}</span>
              </button>
            )}
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {cart.reduce((s, l) => s + l.quantity, 0)}{' '}
              {language === 'rw' ? 'ibicuruzwa' : 'items'}
            </span>
          </div>
        </div>

        {heldCarts.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 space-y-1.5 text-xs">
            <div className="font-semibold text-amber-900 text-[11px]">
              {t.posExtra.heldOrders} ({heldCarts.length})
            </div>
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {heldCarts.map((held) => (
                <div
                  key={held.id}
                  className="flex items-center justify-between gap-2 bg-white border border-amber-200/80 rounded px-2 py-1"
                >
                  <span className="font-mono text-[11px] text-slate-700 truncate tabular-nums">
                    {held.items.reduce((s, i) => s + i.quantity, 0)} items · {formatRwf(held.totalEstimate)}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRecallCart(held.id)}
                      className="inline-flex items-center gap-0.5 text-emerald-700 hover:text-emerald-800 font-semibold text-[11px]"
                    >
                      <PlayCircle className="w-3 h-3" />
                      <span>{t.posExtra.recallCart}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHeldCart(held.id)}
                      className="text-slate-400 hover:text-red-600 text-[11px]"
                      aria-label={t.posExtra.deleteHeld}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 font-medium flex items-start justify-between gap-2"
          >
            <span>{error}</span>
            {onAskAiAboutError && (
              <button
                type="button"
                onClick={() => onAskAiAboutError(error)}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-red-200 text-red-800 hover:bg-red-100 font-semibold whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                {language === 'rw' ? 'Baza AI' : 'Ask AI'}
              </button>
            )}
          </div>
        )}

        {cart.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">{t.pos.emptyCart}</div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
            {cart.map((line) => (
              <div key={line.product.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {language === 'rw' ? line.product.nameRw : line.product.name}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {formatRwf(line.product.sellingPrice)} · {t.taxCategories[line.product.taxCategory]}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Decrease quantity for ${line.product.nameRw}`}
                    onClick={() => updateQty(line.product.id, -1)}
                    className="w-7 h-7 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums">
                    {line.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase quantity for ${line.product.nameRw}`}
                    onClick={() => updateQty(line.product.id, 1)}
                    className="w-7 h-7 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${line.product.nameRw}`}
                    onClick={() => updateQty(line.product.id, -line.quantity)}
                    className="w-7 h-7 rounded text-slate-400 hover:text-red-600 flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-3 pt-2 border-t border-slate-200 text-xs">
          <div>
            <label htmlFor="pos-customer" className="block font-medium text-slate-700 mb-1">
              {t.pos.selectCustomer}
            </label>
            <select
              id="pos-customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="">{t.pos.walkInCustomer}</option>
              {workspace.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.tin ? `(TIN: ${c.tin})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-700">{t.pos.paymentMethod}</span>
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setPaymentMode('single')}
                  className={`px-2 py-1 rounded-md transition-colors ${
                    paymentMode === 'single' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {t.posAdvanced.paymentModeSingle}
                </button>
                <button
                  type="button"
                  onClick={switchToSplitMode}
                  className={`px-2 py-1 rounded-md transition-colors ${
                    paymentMode === 'split' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {t.posAdvanced.paymentModeSplit}
                </button>
              </div>
            </div>

            {paymentMode === 'single' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {PAYMENT_OPTIONS.map(({ method, icon: Icon }) => {
                  const selected = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`px-2 py-2 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition-colors text-left ${
                        selected
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.paymentMethods[method]}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
                {splitRows.map((row) => (
                  <div key={row.id} className="space-y-1.5 bg-white border border-slate-200 rounded-md p-2">
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={t.pos.paymentMethod}
                        value={row.method}
                        onChange={(e) =>
                          handleUpdateSplitRow(row.id, { method: e.target.value as PaymentMethod })
                        }
                        className="flex-1 min-w-0 px-2 py-1.5 text-[11px] bg-white border border-slate-300 rounded-md"
                      >
                        {PAYMENT_OPTIONS.map((opt) => (
                          <option key={opt.method} value={opt.method}>
                            {t.paymentMethods[opt.method]}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        aria-label={t.common.amount}
                        value={row.amount}
                        onChange={(e) => handleUpdateSplitRow(row.id, { amount: e.target.value })}
                        placeholder="0"
                        className="w-24 px-2 py-1.5 text-[11px] font-mono border border-slate-300 rounded-md text-right"
                      />
                      {splitRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSplitRow(row.id)}
                          aria-label={t.posExtra.deleteHeld}
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {row.method !== 'cash' && row.method !== 'credit' && (
                      <input
                        type="text"
                        value={row.reference}
                        onChange={(e) => handleUpdateSplitRow(row.id, { reference: e.target.value })}
                        placeholder={t.pos.paymentRef}
                        className="w-full px-2 py-1 text-[11px] font-mono border border-slate-200 rounded"
                      />
                    )}
                  </div>
                ))}

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleAddSplitRow}
                    className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    {t.posAdvanced.addSplitRow}
                  </button>
                  {splitEvaluation.valid ? (
                    <span className="text-[11px] font-mono font-semibold text-emerald-700 tabular-nums">
                      {splitEvaluation.valid.changeDue > 0
                        ? `${t.posAdvanced.splitOverpaidCashChange}: ${formatRwf(splitEvaluation.valid.changeDue)}`
                        : t.posAdvanced.splitBalanced}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-amber-700 text-right">
                      {splitEvaluation.errorText}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="pos-discount" className="block font-medium text-slate-700 mb-1">
                {t.pos.discountLabel}
              </label>
              <input
                id="pos-discount"
                type="number"
                min={0}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-full px-2.5 py-2 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <div className="flex items-center gap-1 mb-1">
                <label htmlFor="pos-local-levy" className="font-medium text-slate-700 truncate">
                  {t.posTax.localLevySelector}
                </label>
                <InfoTooltip
                  label={t.posTax.localLevy}
                  text={t.posTax.localLevyTip}
                  align="right"
                />
              </div>
              <select
                id="pos-local-levy"
                value={localLevyRate}
                onChange={(e) => setLocalLevyRate(Number(e.target.value))}
                className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {LOCAL_LEVY_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.rate}>
                    {language === 'rw' ? preset.labelRw : preset.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {paymentMode === 'single' && paymentMethod === 'cash' && (
            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pos-tendered" className="font-medium text-slate-700">
                  {t.posTax.amountTendered}
                </label>
                <div className="flex items-center gap-1 flex-wrap justify-end">
                  <button
                    type="button"
                    onClick={() => setAmountTendered(String(preview.totalPayable))}
                    className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded"
                  >
                    {t.posTax.exactAmount}
                  </button>
                  {[5000, 10000, 20000, 50000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountTendered(String(amt))}
                      className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 hover:bg-slate-200 text-slate-700 rounded tabular-nums"
                    >
                      {amt / 1000}k
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="pos-tendered"
                type="number"
                min={0}
                value={amountTendered}
                onChange={(e) => setAmountTendered(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {tenderedNumeric > 0 && (
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-600">{t.posTax.changeDue}</span>
                  <span
                    className={`font-mono font-bold ${
                      cashShortfall ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {cashShortfall
                      ? `-${formatRwf(preview.totalPayable - tenderedNumeric)}`
                      : formatRwf(changeDue)}
                  </span>
                </div>
              )}
            </div>
          )}

          {paymentMode === 'single' &&
            (paymentMethod === 'mtn_momo' ||
              paymentMethod === 'airtel_money' ||
              paymentMethod === 'bank_transfer' ||
              paymentMethod === 'card') && (
              <div>
                <label htmlFor="pos-pay-ref" className="block font-medium text-slate-700 mb-1">
                  {t.pos.paymentRef}
                </label>
                <input
                  id="pos-pay-ref"
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="MOMO-TXN-..."
                  className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            )}
        </div>

        {/* Rwanda VAT 18% & Local Levy Breakdown with Kinyarwanda/English Tooltips */}
        <div className="pt-3 border-t border-slate-200 space-y-2 text-xs tabular-nums">
          <div className="flex items-center justify-between gap-2 pb-1">
            <span className="font-semibold text-slate-900">{t.posTax.breakdownTitle}</span>
            <span className="text-[11px] font-medium text-slate-500">
              {workspace.business.taxMode === 'inclusive'
                ? t.posTax.taxModeInclusive
                : t.posTax.taxModeExclusive}
            </span>
          </div>

          <div className="flex items-center justify-between text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span>{t.posTax.exemptA}</span>
              <InfoTooltip label={t.posTax.exemptA} text={t.posTax.exemptATip} />
            </span>
            <span className="font-mono">{formatRwf(preview.exemptA)}</span>
          </div>

          <div className="flex items-center justify-between text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span>{t.posTax.taxableB}</span>
              <InfoTooltip label={t.posTax.taxableB} text={t.posTax.taxableBTip} />
            </span>
            <span className="font-mono">{formatRwf(preview.taxableBNet)}</span>
          </div>

          <div className="flex items-center justify-between text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span>{t.posTax.zeroC}</span>
              <InfoTooltip label={t.posTax.zeroC} text={t.posTax.zeroCTip} />
            </span>
            <span className="font-mono">{formatRwf(preview.zeroRatedC)}</span>
          </div>

          <div className="flex items-center justify-between text-slate-800 font-medium">
            <span className="inline-flex items-center gap-1">
              <span>{t.posTax.vat18}</span>
              <InfoTooltip label={t.posTax.vat18} text={t.posTax.vat18Tip} />
            </span>
            <span className="font-mono text-emerald-700">{formatRwf(preview.vatB18)}</span>
          </div>

          <div className="flex items-center justify-between text-slate-800 font-medium">
            <span className="inline-flex items-center gap-1">
              <span>
                {t.posTax.localLevy} ({(preview.localLevyRate * 100).toFixed(0)}%)
              </span>
              <InfoTooltip
                label={t.posTax.localLevy}
                text={`${language === 'rw' ? selectedLevyPreset.tooltipRw : selectedLevyPreset.tooltipEn} — ${t.posTax.localLevyTip}`}
              />
            </span>
            <span className="font-mono">{formatRwf(preview.localLevyAmount)}</span>
          </div>

          {preview.discountTotal > 0 && (
            <div className="flex items-center justify-between text-emerald-700">
              <span>{t.common.discount}</span>
              <span className="font-mono">-{formatRwf(preview.discountTotal)}</span>
            </div>
          )}

          <div className="flex items-center justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
            <span>{t.common.total}</span>
            <span className="font-mono">{formatRwf(preview.totalPayable)}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={
            cart.length === 0 || submitting || (paymentMode === 'split' && !splitEvaluation.valid)
          }
          onClick={handleCheckout}
          className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
        >
          {submitting ? t.pos.completing : t.pos.completeSale}
        </button>
        <p className="text-center text-[11px] text-slate-400">{t.posExtra.shortcutCheckout}</p>
      </aside>

      {scannerOpen && (
        <BarcodeScannerModal
          language={language}
          onDetected={handleDetectedBarcode}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
};
