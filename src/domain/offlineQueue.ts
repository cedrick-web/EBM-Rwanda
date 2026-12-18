import {
  calculateCheckoutTaxSummary,
  clampLocalLevyRate,
  formatKigaliDateTime,
  roundRwf,
} from './money';
import type {
  Business,
  InventoryBalance,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  SplitPaymentAllocation,
  UserProfile,
} from './types';

export type NetworkSyncPhase = 'synced' | 'syncing' | 'pending' | 'offline' | 'error';

export interface QueuedSaleItemInput {
  productId: string;
  quantity: number;
}

export interface QueuedSalePayload {
  branchId: string;
  customerId: string | null;
  paymentMethod: PaymentMethod;
  paymentReference: string | null;
  splitPayments?: SplitPaymentAllocation[];
  discountTotal: number;
  localLevyRate: number;
  idempotencyKey: string;
  items: QueuedSaleItemInput[];
}

export interface QueuedOfflineSale {
  id: string;
  businessId: string;
  branchId: string;
  createdAt: string;
  attempts: number;
  lastError: string | null;
  lastAttemptAt: string | null;
  payload: QueuedSalePayload;
  previewSale: Sale;
}

export interface NetworkSyncState {
  online: boolean;
  phase: NetworkSyncPhase;
  pendingCount: number;
  pendingByBusiness: Record<string, number>;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  firestoreCached: boolean;
}

export function isNetworkUnavailableError(err: unknown, isNavigatorOnline?: boolean): boolean {
  if (isNavigatorOnline === false) return true;
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const errCode =
    typeof err === 'object' && err !== null && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const lower = `${errCode} ${raw}`.toLowerCase();

  // Never treat business validation, stock rules, or Firestore RBAC permissions as offline
  const nonOfflineMarkers = [
    'forbidden',
    'insufficient_stock',
    'missing or insufficient permissions',
    'permission-denied',
    'branch_not_found',
    'product_not_found',
    'customer_required_for_credit',
    'invalid_quantity',
    'empty_cart',
    'account_suspended',
  ];
  if (nonOfflineMarkers.some((m) => lower.includes(m))) {
    return false;
  }

  const offlineMarkers = [
    'failed to fetch',
    'networkerror',
    'network request failed',
    'network-request-failed',
    'could not reach cloud firestore backend',
    'the operation could not be completed',
    'the client is offline',
    'client is offline',
    'offline',
    'err_internet_disconnected',
    'load failed',
    'unavailable',
    'deadline-exceeded',
    'fetch_error',
    'timeout',
  ];
  return offlineMarkers.some((m) => lower.includes(m));
}

export function createOfflineQueuedSale(params: {
  business: Business;
  user: UserProfile;
  branchName: string;
  customer: { id: string; name: string; tin: string } | null;
  products: Product[];
  payload: QueuedSalePayload;
  nowIso?: string;
}): QueuedOfflineSale {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const levyRate = clampLocalLevyRate(params.payload.localLevyRate ?? params.business.localLevyRate);

  const lineInputs = params.payload.items.map((req) => {
    const qty = Math.max(0, Number(req.quantity) || 0);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error('INVALID_QUANTITY');
    }
    const product = params.products.find((p) => p.id === req.productId && p.isActive);
    if (!product) {
      throw new Error('PRODUCT_NOT_FOUND');
    }
    return {
      product,
      quantity: qty,
      unitPrice: product.sellingPrice,
      unitCostSnapshot: product.unitCost,
      taxCategory: product.taxCategory,
    };
  });

  const taxSummary = calculateCheckoutTaxSummary({
    items: lineInputs.map((i) => ({
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      unitCostSnapshot: i.unitCostSnapshot,
      taxCategory: i.taxCategory,
    })),
    discountTotal: params.payload.discountTotal,
    taxMode: params.business.taxMode,
    localLevyRate: levyRate,
  });

  const items: SaleItem[] = lineInputs.map((input, idx) => {
    const computed = taxSummary.lines[idx];
    return {
      id: `off_item_${idx + 1}`,
      productId: input.product.id,
      productName: input.product.nameRw,
      sku: input.product.sku,
      quantity: computed.quantity,
      unitPrice: computed.unitPrice,
      unitCostSnapshot: computed.unitCostSnapshot,
      discountAmount: computed.discountAmount,
      taxCategory: computed.taxCategory,
      taxRate: computed.taxRate,
      taxAmount: computed.taxAmount,
      lineTotal: computed.lineTotal,
    };
  });

  const saleId = `off_sal_${params.payload.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`;
  const shortTag = params.payload.idempotencyKey.slice(-6).toUpperCase();
  const tempReceipt = `${params.business.receiptPrefix}-OFF-${shortTag}`;
  const totalBeforeDiscount = taxSummary.totalPayable;
  const grossProfit = roundRwf(taxSummary.subtotalNet - taxSummary.cogsTotal);

  const previewSale: Sale = {
    id: saleId,
    businessId: params.business.id,
    branchId: params.payload.branchId,
    branchName: params.branchName,
    customerId: params.customer?.id ?? null,
    customerName: params.customer?.name ?? null,
    customerTin: params.customer?.tin || null,
    cashierUserId: params.user.id,
    cashierName: params.user.displayName,
    receiptNumber: tempReceipt,
    status: params.payload.paymentMethod === 'credit' ? 'posted' : 'paid',
    subtotal: taxSummary.subtotalNet,
    discountTotal: taxSummary.discountTotal,
    taxTotal: taxSummary.vatB18,
    localLevyRate: taxSummary.localLevyRate,
    localLevyAmount: taxSummary.localLevyAmount,
    total: totalBeforeDiscount,
    cogsTotal: taxSummary.cogsTotal,
    grossProfit,
    amountPaid: params.payload.paymentMethod === 'credit' ? 0 : totalBeforeDiscount,
    paymentMethod: params.payload.paymentMethod,
    paymentStatus: params.payload.paymentMethod === 'credit' ? 'pending' : 'confirmed',
    paymentReference: params.payload.paymentReference?.trim() || null,
    idempotencyKey: params.payload.idempotencyKey,
    items,
    ebm: {
      ebmVersion: 'EBM v2.1',
      sdcId: params.business.ebmSdcId,
      mrc: params.business.ebmMrc,
      receiptCounter: 0,
      totalCounter: 0,
      internalData: 'OFFLINE-QUEUED-PENDING-CLOUD-SIGNING',
      receiptSignature: `QUEUED-${shortTag}`,
      qrPayload: `SMSRWANDA|OFFLINE|${params.business.tin}|${tempReceipt}|${totalBeforeDiscount}`,
      cisDateTime: formatKigaliDateTime(nowIso),
      taxpayerTin: params.business.tin,
      customerTin: params.customer?.tin || null,
      taxBreakdown: {
        exemptA: taxSummary.exemptA,
        taxableB: taxSummary.taxableBNet,
        vatB18: taxSummary.vatB18,
        zeroRatedC: taxSummary.zeroRatedC,
        localLevy: taxSummary.localLevyAmount,
      },
      encryptedPayloadDigest: 'queued_offline',
      syncStatus: 'queued_offline',
      ...(params.payload.splitPayments && params.payload.splitPayments.length > 0
        ? { splitPayments: params.payload.splitPayments }
        : {}),
    },
    voidReason: null,
    voidedByName: null,
    voidedAt: null,
    createdAt: nowIso,
  };

  return {
    id: saleId,
    businessId: params.business.id,
    branchId: params.payload.branchId,
    createdAt: nowIso,
    attempts: 0,
    lastError: null,
    lastAttemptAt: null,
    payload: {
      ...params.payload,
      localLevyRate: levyRate,
    },
    previewSale,
  };
}

export function applyOptimisticSaleToBalances(
  balances: InventoryBalance[],
  branchId: string,
  items: QueuedSaleItemInput[],
  allowNegativeStock: boolean,
  nowIso: string = new Date().toISOString()
): InventoryBalance[] {
  const deductMap = new Map<string, number>();
  for (const item of items) {
    deductMap.set(item.productId, (deductMap.get(item.productId) ?? 0) + item.quantity);
  }

  return balances.map((bal) => {
    if (bal.branchId !== branchId) return bal;
    const deduct = deductMap.get(bal.productId);
    if (!deduct) return bal;
    const nextQty = allowNegativeStock ? bal.quantity - deduct : Math.max(0, bal.quantity - deduct);
    return {
      ...bal,
      quantity: nextQty,
      updatedAt: nowIso,
    };
  });
}

export function computeSyncPhase(params: {
  online: boolean;
  syncing: boolean;
  pendingCount: number;
  lastSyncError: string | null;
}): NetworkSyncPhase {
  if (!params.online) return 'offline';
  if (params.syncing) return 'syncing';
  if (params.lastSyncError && params.pendingCount > 0) return 'error';
  if (params.pendingCount > 0) return 'pending';
  return 'synced';
}

export function markQueueItemRetryFailure(
  item: QueuedOfflineSale,
  errorMessage: string,
  nowIso: string = new Date().toISOString()
): QueuedOfflineSale {
  return {
    ...item,
    attempts: item.attempts + 1,
    lastError: errorMessage,
    lastAttemptAt: nowIso,
  };
}
