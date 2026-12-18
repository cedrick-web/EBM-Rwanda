import { formatKigaliDateTime, formatRwf, roundRwf } from './money';
import type {
  Branch,
  Business,
  CashSession,
  Expense,
  Language,
  PaymentMethod,
  Product,
  Sale,
  SaleReturnItem,
  SaleReturnRecord,
  SplitPaymentAllocation,
  ZReportSummary,
} from './types';

export interface ValidatedSplitPayments {
  allocations: SplitPaymentAllocation[];
  primaryMethod: PaymentMethod;
  totalAllocated: number;
  changeDue: number;
  cashAppliedToDrawer: number;
  creditAmount: number;
  compactReference: string;
}

const SHORT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Cash',
  mtn_momo: 'MoMo',
  airtel_money: 'Airtel',
  card: 'Card',
  bank_transfer: 'Bank',
  credit: 'Credit',
};

export function formatSplitPaymentReference(allocations: SplitPaymentAllocation[]): string {
  const parts = allocations
    .filter((a) => a.amount > 0)
    .map((a) => {
      const refSuffix = a.reference && a.reference.trim() ? `(${a.reference.trim().slice(0, 14)})` : '';
      return `${SHORT_METHOD_LABEL[a.method]}:${roundRwf(a.amount)}${refSuffix}`;
    });
  const joined = `SPLIT ${parts.join(' + ')}`;
  return joined.slice(0, 80);
}

export function getSalePaymentAllocations(sale: Sale): SplitPaymentAllocation[] {
  const split = sale.ebm?.splitPayments;
  if (Array.isArray(split) && split.length > 0) {
    return split;
  }
  return [
    {
      method: sale.paymentMethod,
      amount: sale.total,
      reference: sale.paymentReference,
    },
  ];
}

export function validateAndSummarizeSplitPayments(params: {
  allocations: SplitPaymentAllocation[];
  totalPayable: number;
  hasCustomer: boolean;
}): ValidatedSplitPayments {
  const totalPayable = Math.max(0, roundRwf(params.totalPayable));
  const cleaned = params.allocations
    .map((a) => ({
      method: a.method,
      amount: roundRwf(Number(a.amount) || 0),
      reference: a.reference?.trim() || null,
    }))
    .filter((a) => a.amount > 0);

  if (cleaned.length === 0) {
    if (totalPayable === 0) {
      return {
        allocations: [{ method: 'cash', amount: 0, reference: null }],
        primaryMethod: 'cash',
        totalAllocated: 0,
        changeDue: 0,
        cashAppliedToDrawer: 0,
        creditAmount: 0,
        compactReference: '',
      };
    }
    throw new Error('SPLIT_PAYMENT_EMPTY');
  }

  // Merge duplicate payment methods cleanly while preserving references
  const mergedMap = new Map<PaymentMethod, SplitPaymentAllocation>();
  for (const row of cleaned) {
    const existing = mergedMap.get(row.method);
    if (existing) {
      existing.amount = roundRwf(existing.amount + row.amount);
      if (row.reference && !existing.reference) {
        existing.reference = row.reference;
      }
    } else {
      mergedMap.set(row.method, { ...row });
    }
  }
  const normalized = Array.from(mergedMap.values());

  const creditRow = normalized.find((a) => a.method === 'credit');
  const creditAmount = creditRow?.amount ?? 0;
  if (creditAmount > 0 && !params.hasCustomer) {
    throw new Error('CUSTOMER_REQUIRED_FOR_CREDIT');
  }

  const totalAllocated = normalized.reduce((sum, a) => sum + a.amount, 0);
  if (totalAllocated < totalPayable) {
    throw new Error(`SPLIT_PAYMENT_SHORTFALL:${totalPayable - totalAllocated}`);
  }

  const nonCashTotal = normalized
    .filter((a) => a.method !== 'cash')
    .reduce((sum, a) => sum + a.amount, 0);
  const cashRaw = normalized
    .filter((a) => a.method === 'cash')
    .reduce((sum, a) => sum + a.amount, 0);

  const changeDue = Math.max(0, totalAllocated - totalPayable);
  if (changeDue > cashRaw) {
    throw new Error('SPLIT_OVERPAYMENT_EXCEEDS_CASH');
  }

  // Store net applied cash in allocation breakdown so sales/reports always balance to totalPayable
  const cashAppliedToDrawer = Math.max(0, cashRaw - changeDue);
  const settledAllocations = normalized
    .map((a) =>
      a.method === 'cash' ? { ...a, amount: cashAppliedToDrawer } : a
    )
    .filter((a) => a.amount > 0 || (totalPayable === 0 && a.method === 'cash'));

  const sortedByAmount = [...settledAllocations].sort((a, b) => b.amount - a.amount);
  const primaryMethod = sortedByAmount[0]?.method ?? normalized[0].method;

  if (nonCashTotal > totalPayable) {
    throw new Error('SPLIT_OVERPAYMENT_EXCEEDS_CASH');
  }

  return {
    allocations: settledAllocations,
    primaryMethod,
    totalAllocated,
    changeDue,
    cashAppliedToDrawer,
    creditAmount,
    compactReference: formatSplitPaymentReference(settledAllocations),
  };
}

export function computeBranchTopProducts(
  products: Product[],
  sales: Sale[],
  branchId: string,
  limitCount: number = 6
): Product[] {
  const active = products.filter((p) => p.isActive);
  const qtyByProduct = new Map<string, number>();

  for (const sale of sales) {
    if (sale.status === 'voided') continue;
    if (branchId && sale.branchId !== branchId) continue;
    for (const item of sale.items) {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) ?? 0) + item.quantity);
    }
  }

  return [...active]
    .sort((a, b) => {
      const diff = (qtyByProduct.get(b.id) ?? 0) - (qtyByProduct.get(a.id) ?? 0);
      if (diff !== 0) return diff;
      return a.nameRw.localeCompare(b.nameRw);
    })
    .slice(0, limitCount);
}

export interface ReturnableLineState {
  productId: string;
  productName: string;
  sku: string;
  soldQuantity: number;
  alreadyReturnedQuantity: number;
  remainingReturnableQuantity: number;
  unitPrice: number;
  unitCostSnapshot: number;
  taxAmountPerUnit: number;
  lineTotalPerUnit: number;
}

export function computeRemainingReturnableItems(
  sale: Sale,
  existingReturns: SaleReturnRecord[]
): ReturnableLineState[] {
  if (sale.status === 'voided') return [];

  const returnedMap = new Map<string, number>();
  for (const ret of existingReturns) {
    if (ret.saleId !== sale.id) continue;
    for (const item of ret.items) {
      returnedMap.set(item.productId, (returnedMap.get(item.productId) ?? 0) + item.quantity);
    }
  }

  return sale.items.map((item) => {
    const alreadyReturned = returnedMap.get(item.productId) ?? 0;
    const remaining = Math.max(0, item.quantity - alreadyReturned);
    return {
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      soldQuantity: item.quantity,
      alreadyReturnedQuantity: alreadyReturned,
      remainingReturnableQuantity: remaining,
      unitPrice: item.unitPrice,
      unitCostSnapshot: item.unitCostSnapshot,
      taxAmountPerUnit: item.quantity > 0 ? item.taxAmount / item.quantity : 0,
      lineTotalPerUnit: item.quantity > 0 ? item.lineTotal / item.quantity : item.unitPrice,
    };
  });
}

export interface PartialReturnCalculation {
  items: SaleReturnItem[];
  refundSubtotal: number;
  refundVat: number;
  refundLevy: number;
  refundTotal: number;
  refundCogs: number;
  isFullRemainingReturn: boolean;
}

export function calculatePartialReturnSummary(
  sale: Sale,
  existingReturns: SaleReturnRecord[],
  requestedQuantities: Record<string, number>
): PartialReturnCalculation {
  if (sale.status === 'voided') {
    throw new Error('CANNOT_RETURN_VOIDED_SALE');
  }

  const returnables = computeRemainingReturnableItems(sale, existingReturns);
  const returnItems: SaleReturnItem[] = [];

  for (const line of returnables) {
    const reqQty = Math.floor(Number(requestedQuantities[line.productId]) || 0);
    if (reqQty <= 0) continue;
    if (reqQty > line.remainingReturnableQuantity) {
      throw new Error(
        `RETURN_QTY_EXCEEDS_REMAINING:${line.productName}:${line.remainingReturnableQuantity}`
      );
    }
    const orig = sale.items.find((i) => i.productId === line.productId)!;
    const lineTotal = roundRwf((orig.lineTotal / orig.quantity) * reqQty);
    const taxAmount = roundRwf((orig.taxAmount / orig.quantity) * reqQty);
    returnItems.push({
      productId: orig.productId,
      productName: orig.productName,
      sku: orig.sku,
      quantity: reqQty,
      unitPrice: orig.unitPrice,
      unitCostSnapshot: orig.unitCostSnapshot,
      taxCategory: orig.taxCategory,
      taxAmount,
      lineTotal,
    });
  }

  if (returnItems.length === 0) {
    throw new Error('RETURN_ITEMS_REQUIRED');
  }

  const origGrossSum = sale.items.reduce((s, i) => s + i.lineTotal, 0);
  const returnGrossSum = returnItems.reduce((s, i) => s + i.lineTotal, 0);
  const ratio = origGrossSum > 0 ? Math.min(1, returnGrossSum / origGrossSum) : 0;

  const priorReturns = existingReturns.filter((r) => r.saleId === sale.id);
  const priorRefundTotal = priorReturns.reduce((s, r) => s + r.refundTotal, 0);
  const priorRefundVat = priorReturns.reduce((s, r) => s + r.refundVat, 0);
  const priorRefundLevy = priorReturns.reduce((s, r) => s + r.refundLevy, 0);
  const priorRefundSubtotal = priorReturns.reduce((s, r) => s + r.refundSubtotal, 0);

  const isFullRemainingReturn = returnables.every(
    (line) => (Math.floor(Number(requestedQuantities[line.productId]) || 0) === line.remainingReturnableQuantity)
  );

  // Snap exact remainder if returning 100% of remaining items so cumulative refunds match sale totals cleanly
  const refundTotal = isFullRemainingReturn
    ? Math.max(0, roundRwf(sale.total - priorRefundTotal))
    : Math.min(Math.max(0, sale.total - priorRefundTotal), roundRwf(sale.total * ratio));
  const refundVat = isFullRemainingReturn
    ? Math.max(0, roundRwf(sale.taxTotal - priorRefundVat))
    : Math.min(Math.max(0, sale.taxTotal - priorRefundVat), roundRwf(sale.taxTotal * ratio));
  const origLevy = sale.localLevyAmount ?? 0;
  const refundLevy = isFullRemainingReturn
    ? Math.max(0, roundRwf(origLevy - priorRefundLevy))
    : Math.min(Math.max(0, origLevy - priorRefundLevy), roundRwf(origLevy * ratio));
  const refundSubtotal = isFullRemainingReturn
    ? Math.max(0, roundRwf(sale.subtotal - priorRefundSubtotal))
    : Math.min(Math.max(0, sale.subtotal - priorRefundSubtotal), roundRwf(sale.subtotal * ratio));
  const refundCogs = returnItems.reduce(
    (sum, item) => sum + roundRwf(item.unitCostSnapshot * item.quantity),
    0
  );

  return {
    items: returnItems,
    refundSubtotal,
    refundVat,
    refundLevy,
    refundTotal,
    refundCogs,
    isFullRemainingReturn,
  };
}

export function buildZReportForSession(params: {
  session: CashSession;
  sales: Sale[];
  saleReturns: SaleReturnRecord[];
  expenses: Expense[];
  branches: Branch[];
  nowIso?: string;
}): ZReportSummary {
  const { session, branches } = params;
  const startMs = Date.parse(session.openedAt);
  const endMs = session.closedAt ? Date.parse(session.closedAt) : Date.parse(params.nowIso ?? new Date().toISOString());

  const inWindow = (iso: string) => {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return false;
    return ms >= startMs - 1000 && ms <= endMs + 1000;
  };

  const branchSales = params.sales.filter(
    (s) => s.branchId === session.branchId && inWindow(s.createdAt)
  );
  const validSales = branchSales.filter((s) => s.status !== 'voided');
  const voidedCount = branchSales.filter((s) => s.status === 'voided').length;

  const branchReturns = params.saleReturns.filter(
    (r) => r.branchId === session.branchId && inWindow(r.createdAt)
  );

  const branchExpenses = params.expenses.filter(
    (e) =>
      e.branchId === session.branchId &&
      e.paymentMethod === 'cash' &&
      inWindow(e.createdAt)
  );

  const paymentTotals: Record<PaymentMethod, number> = {
    cash: 0,
    mtn_momo: 0,
    airtel_money: 0,
    card: 0,
    bank_transfer: 0,
    credit: 0,
  };

  let grossSalesTotal = 0;
  let discountsTotal = 0;
  let vatCollected = 0;
  let localLevyCollected = 0;

  for (const sale of validSales) {
    grossSalesTotal += sale.total + sale.discountTotal;
    discountsTotal += sale.discountTotal;
    vatCollected += sale.taxTotal;
    localLevyCollected += sale.localLevyAmount ?? 0;

    for (const alloc of getSalePaymentAllocations(sale)) {
      paymentTotals[alloc.method] = (paymentTotals[alloc.method] ?? 0) + alloc.amount;
    }
  }

  const returnsTotal = branchReturns.reduce((s, r) => s + r.refundTotal, 0);
  const cashRefundsTotal = branchReturns
    .filter((r) => r.refundMethod === 'cash')
    .reduce((s, r) => s + r.refundTotal, 0);
  const returnsVat = branchReturns.reduce((s, r) => s + r.refundVat, 0);
  const returnsLevy = branchReturns.reduce((s, r) => s + r.refundLevy, 0);

  const netSalesTotal = Math.max(0, grossSalesTotal - discountsTotal - returnsTotal);
  const cashExpensesTotal = Math.max(
    session.cashExpensesTotal,
    branchExpenses.reduce((s, e) => s + e.amount, 0)
  );

  // Use authoritative session cashSalesTotal & expectedClosingAmount while also showing tender breakdown
  const branchName = branches.find((b) => b.id === session.branchId)?.name ?? session.branchId;

  return {
    sessionId: session.id,
    branchId: session.branchId,
    branchName,
    cashierName: session.cashierName,
    status: session.status,
    openedAt: session.openedAt,
    closedAt: session.closedAt,
    openingAmount: session.openingAmount,
    salesCount: validSales.length,
    voidedCount,
    returnsCount: branchReturns.length,
    grossSalesTotal,
    discountsTotal,
    returnsTotal,
    netSalesTotal,
    vatCollected: Math.max(0, vatCollected - returnsVat),
    localLevyCollected: Math.max(0, localLevyCollected - returnsLevy),
    cashExpensesTotal,
    paymentTotals,
    cashRefundsTotal,
    expectedCashDrawer: session.expectedClosingAmount,
    actualCashDrawer: session.actualClosingAmount,
    variance: session.variance,
  };
}

export function formatShareableReceiptText(
  sale: Sale,
  business: Business,
  language: Language,
  saleReturns: SaleReturnRecord[] = []
): string {
  const allocations = getSalePaymentAllocations(sale);
  const linkedReturns = saleReturns.filter((r) => r.saleId === sale.id);
  const lines: string[] = [
    `*${business.name}*`,
    `TIN: ${business.tin} | ${sale.branchName}`,
    `${language === 'rw' ? 'Inyemezabuguzi' : 'Receipt'}: ${sale.receiptNumber}`,
    `${language === 'rw' ? 'Itariki (CIS)' : 'CIS Date'}: ${sale.ebm.cisDateTime}`,
    '--------------------------------',
    ...sale.items.map(
      (it) => `${it.productName} x${it.quantity} = ${formatRwf(it.lineTotal)}`
    ),
    '--------------------------------',
    `${language === 'rw' ? 'Igiteranyo (Excl.)' : 'Subtotal'}: ${formatRwf(sale.subtotal)}`,
    `VAT (18%): ${formatRwf(sale.taxTotal)}`,
  ];

  if ((sale.localLevyAmount ?? 0) > 0) {
    lines.push(
      `${language === 'rw' ? 'Umusoro w’Akarere' : 'Local Levy'}: ${formatRwf(sale.localLevyAmount ?? 0)}`
    );
  }
  if (sale.discountTotal > 0) {
    lines.push(`${language === 'rw' ? 'Igabanuka' : 'Discount'}: -${formatRwf(sale.discountTotal)}`);
  }

  lines.push(`*TOTAL: ${formatRwf(sale.total)}*`);
  lines.push(
    allocations.length > 1
      ? `${language === 'rw' ? 'Kwishyura (Split)' : 'Split Payment'}: ${allocations
          .map((a) => `${SHORT_METHOD_LABEL[a.method]} ${formatRwf(a.amount)}`)
          .join(' + ')}`
      : `${language === 'rw' ? 'Uburyo bwo Kwishyura' : 'Paid via'}: ${SHORT_METHOD_LABEL[sale.paymentMethod]}`
  );

  if (linkedReturns.length > 0) {
    lines.push('--------------------------------');
    for (const ret of linkedReturns) {
      lines.push(
        `${language === 'rw' ? 'Ibyasubijwe' : 'Credit Note'} ${ret.creditNoteNumber} (${formatKigaliDateTime(ret.createdAt)}): -${formatRwf(ret.refundTotal)}`
      );
    }
  }

  lines.push('--------------------------------');
  lines.push(`EBM v2.1 | SDC: ${sale.ebm.sdcId} | MRC: ${sale.ebm.mrc}`);
  lines.push(`Sig: ${sale.ebm.receiptSignature}`);
  if (business.receiptFooter) {
    lines.push(business.receiptFooter);
  }
  return lines.join('\n');
}
