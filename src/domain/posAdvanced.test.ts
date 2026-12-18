import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildZReportForSession,
  calculatePartialReturnSummary,
  computeBranchTopProducts,
  computeRemainingReturnableItems,
  formatShareableReceiptText,
  validateAndSummarizeSplitPayments,
} from './posAdvanced';
import type { Branch, Business, CashSession, Expense, Product, Sale, SaleReturnRecord } from './types';

const sampleBusiness: Business = {
  id: 'biz_1',
  name: 'Kigali Prime Retail',
  legalName: 'Kigali Prime Retail Ltd',
  tin: '104829510',
  phone: '+250788000111',
  email: 'sales@kigaliprime.rw',
  address: 'Kigali',
  currencyCode: 'RWF',
  timezone: 'Africa/Kigali',
  taxMode: 'inclusive',
  ebmMode: 'sandbox_simulation',
  ebmMrc: 'MRC-01',
  ebmSdcId: 'SDC-01',
  receiptPrefix: 'KGL',
  receiptFooter: 'Murakoze!',
  allowNegativeStock: false,
};

const sampleBranches: Branch[] = [
  { id: 'br_1', businessId: 'biz_1', name: 'Kigali HQ', code: 'HQ', phone: '', address: '', isActive: true },
];

const sampleSale: Sale = {
  id: 'sal_1',
  businessId: 'biz_1',
  branchId: 'br_1',
  branchName: 'Kigali HQ',
  customerId: 'cus_1',
  customerName: 'Aline Mukamana',
  customerTin: '109999001',
  cashierUserId: 'usr_1',
  cashierName: 'Cashier One',
  receiptNumber: 'KGL-101',
  status: 'paid',
  subtotal: 25424,
  discountTotal: 0,
  taxTotal: 4576,
  localLevyRate: 0,
  localLevyAmount: 0,
  total: 30000,
  cogsTotal: 18000,
  grossProfit: 7424,
  amountPaid: 30000,
  paymentMethod: 'cash',
  paymentStatus: 'confirmed',
  paymentReference: 'SPLIT Cash:20000 + MoMo:10000',
  idempotencyKey: 'idem_1',
  items: [
    {
      id: 'it_1',
      productId: 'prd_a',
      productName: 'Rice 5kg',
      sku: 'RICE-5',
      quantity: 2,
      unitPrice: 10000,
      unitCostSnapshot: 7000,
      discountAmount: 0,
      taxCategory: 'B_VAT_18',
      taxRate: 0.18,
      taxAmount: 3051,
      lineTotal: 20000,
    },
    {
      id: 'it_2',
      productId: 'prd_b',
      productName: 'Milk 1L',
      sku: 'MILK-1',
      quantity: 5,
      unitPrice: 2000,
      unitCostSnapshot: 800,
      discountAmount: 0,
      taxCategory: 'B_VAT_18',
      taxRate: 0.18,
      taxAmount: 1525,
      lineTotal: 10000,
    },
  ],
  ebm: {
    ebmVersion: 'EBM v2.1',
    sdcId: 'SDC-01',
    mrc: 'MRC-01',
    receiptCounter: 101,
    totalCounter: 101,
    internalData: 'INT-101',
    receiptSignature: 'SIG-101',
    qrPayload: 'QR-101',
    cisDateTime: '2026-12-17 10:00:00',
    taxpayerTin: '104829510',
    customerTin: '109999001',
    taxBreakdown: { exemptA: 0, taxableB: 25424, vatB18: 4576, zeroRatedC: 0 },
    encryptedPayloadDigest: 'dig',
    syncStatus: 'verified_sandbox',
    splitPayments: [
      { method: 'cash', amount: 20000, reference: null },
      { method: 'mtn_momo', amount: 10000, reference: 'MOMO-55' },
    ],
  },
  voidReason: null,
  voidedByName: null,
  voidedAt: null,
  createdAt: '2026-12-17T08:00:00.000Z',
};

test('validateAndSummarizeSplitPayments handles mixed Cash + MoMo + change due and rejects credit without customer', () => {
  const res = validateAndSummarizeSplitPayments({
    allocations: [
      { method: 'cash', amount: 25000 },
      { method: 'mtn_momo', amount: 10000, reference: 'TX99' },
    ],
    totalPayable: 30000,
    hasCustomer: false,
  });

  assert.equal(res.totalAllocated, 35000);
  assert.equal(res.changeDue, 5000);
  assert.equal(res.cashAppliedToDrawer, 20000);
  assert.equal(res.creditAmount, 0);
  assert.equal(res.primaryMethod, 'cash');
  assert.deepEqual(
    res.allocations.map((a) => [a.method, a.amount]),
    [
      ['cash', 20000],
      ['mtn_momo', 10000],
    ]
  );

  assert.throws(
    () =>
      validateAndSummarizeSplitPayments({
        allocations: [{ method: 'credit', amount: 30000 }],
        totalPayable: 30000,
        hasCustomer: false,
      }),
    /CUSTOMER_REQUIRED_FOR_CREDIT/
  );

  assert.throws(
    () =>
      validateAndSummarizeSplitPayments({
        allocations: [{ method: 'cash', amount: 15000 }],
        totalPayable: 30000,
        hasCustomer: false,
      }),
    /SPLIT_PAYMENT_SHORTFALL:15000/
  );
});

test('calculatePartialReturnSummary supports staged partial returns and blocks over-returning', () => {
  const firstReturnCalc = calculatePartialReturnSummary(sampleSale, [], { prd_a: 1 });
  assert.equal(firstReturnCalc.refundTotal, 10000);
  assert.equal(firstReturnCalc.refundCogs, 7000);
  assert.equal(firstReturnCalc.isFullRemainingReturn, false);

  const firstRecord: SaleReturnRecord = {
    id: 'ret_1',
    businessId: 'biz_1',
    branchId: 'br_1',
    saleId: sampleSale.id,
    originalReceiptNumber: sampleSale.receiptNumber,
    creditNoteNumber: 'CRN-1',
    customerId: sampleSale.customerId,
    customerName: sampleSale.customerName,
    refundMethod: 'cash',
    refundSubtotal: firstReturnCalc.refundSubtotal,
    refundVat: firstReturnCalc.refundVat,
    refundLevy: firstReturnCalc.refundLevy,
    refundTotal: firstReturnCalc.refundTotal,
    refundCogs: firstReturnCalc.refundCogs,
    reason: 'Damaged bag',
    items: firstReturnCalc.items,
    ebmSignature: 'SIG-CRN-1',
    ebmInternalData: 'INT-CRN-1',
    qrPayload: 'QR-CRN-1',
    actorUserId: 'usr_1',
    actorName: 'Manager',
    createdAt: '2026-12-17T09:00:00.000Z',
  };

  const remainingAfterFirst = computeRemainingReturnableItems(sampleSale, [firstRecord]);
  assert.equal(remainingAfterFirst[0].remainingReturnableQuantity, 1);
  assert.equal(remainingAfterFirst[1].remainingReturnableQuantity, 5);

  assert.throws(
    () => calculatePartialReturnSummary(sampleSale, [firstRecord], { prd_a: 2 }),
    /RETURN_QTY_EXCEEDS_REMAINING/
  );

  // Returning the entire remaining balance snaps cumulative refund exactly to original total
  const finalReturnCalc = calculatePartialReturnSummary(sampleSale, [firstRecord], {
    prd_a: 1,
    prd_b: 5,
  });
  assert.equal(finalReturnCalc.isFullRemainingReturn, true);
  assert.equal(firstReturnCalc.refundTotal + finalReturnCalc.refundTotal, sampleSale.total);
  assert.equal(firstReturnCalc.refundVat + finalReturnCalc.refundVat, sampleSale.taxTotal);
});

test('buildZReportForSession aggregates split-payment totals, cash refunds, expenses, and shareable receipt text', () => {
  const session: CashSession = {
    id: 'ses_1',
    businessId: 'biz_1',
    branchId: 'br_1',
    cashierUserId: 'usr_1',
    cashierName: 'Cashier One',
    openingAmount: 50000,
    cashSalesTotal: 20000,
    cashExpensesTotal: 5000,
    expectedClosingAmount: 61000,
    actualClosingAmount: 61000,
    variance: 0,
    status: 'closed',
    openedAt: '2026-12-17T07:00:00.000Z',
    closedAt: '2026-12-17T18:00:00.000Z',
    notes: '',
  };

  const saleReturn: SaleReturnRecord = {
    id: 'ret_1',
    businessId: 'biz_1',
    branchId: 'br_1',
    saleId: sampleSale.id,
    originalReceiptNumber: sampleSale.receiptNumber,
    creditNoteNumber: 'CRN-10',
    customerId: null,
    customerName: null,
    refundMethod: 'cash',
    refundSubtotal: 3390,
    refundVat: 610,
    refundLevy: 0,
    refundTotal: 4000,
    refundCogs: 1600,
    reason: 'Returned 2 milk',
    items: [],
    ebmSignature: 'SIG-CRN-10',
    ebmInternalData: 'INT-CRN-10',
    qrPayload: 'QR-CRN-10',
    actorUserId: 'usr_1',
    actorName: 'Manager',
    createdAt: '2026-12-17T11:00:00.000Z',
  };

  const expense: Expense = {
    id: 'exp_1',
    businessId: 'biz_1',
    branchId: 'br_1',
    category: 'Supplies',
    description: 'Receipt paper',
    payee: 'Stationery Shop',
    amount: 5000,
    paymentMethod: 'cash',
    expenseDate: '2026-12-17',
    referenceNumber: 'EXP-1',
    createdByName: 'Cashier One',
    createdAt: '2026-12-17T12:00:00.000Z',
  };

  const z = buildZReportForSession({
    session,
    sales: [sampleSale],
    saleReturns: [saleReturn],
    expenses: [expense],
    branches: sampleBranches,
  });

  assert.equal(z.salesCount, 1);
  assert.equal(z.returnsCount, 1);
  assert.equal(z.paymentTotals.cash, 20000);
  assert.equal(z.paymentTotals.mtn_momo, 10000);
  assert.equal(z.cashRefundsTotal, 4000);
  assert.equal(z.netSalesTotal, 26000);
  assert.equal(z.expectedCashDrawer, 61000);
  assert.equal(z.variance, 0);

  const receiptText = formatShareableReceiptText(sampleSale, sampleBusiness, 'en', [saleReturn]);
  assert.ok(receiptText.includes('Kigali Prime Retail'));
  assert.ok(receiptText.includes('Split Payment: Cash 20,000 RWF + MoMo 10,000 RWF'));
  assert.ok(receiptText.includes('Credit Note CRN-10'));
});

test('computeBranchTopProducts ranks fastest-selling SKUs at the branch first', () => {
  const products: Product[] = [
    {
      id: 'prd_a',
      businessId: 'biz_1',
      categoryId: 'cat_1',
      name: 'Rice 5kg',
      nameRw: 'Umuceri 5kg',
      sku: 'RICE-5',
      barcode: '111',
      unit: 'bag',
      unitCost: 7000,
      sellingPrice: 10000,
      reorderLevel: 5,
      taxCategory: 'B_VAT_18',
      isActive: true,
      archivedAt: null,
      updatedAt: '2026-12-17T00:00:00.000Z',
    },
    {
      id: 'prd_b',
      businessId: 'biz_1',
      categoryId: 'cat_1',
      name: 'Milk 1L',
      nameRw: 'Amata 1L',
      sku: 'MILK-1',
      barcode: '222',
      unit: 'pcs',
      unitCost: 800,
      sellingPrice: 2000,
      reorderLevel: 10,
      taxCategory: 'B_VAT_18',
      isActive: true,
      archivedAt: null,
      updatedAt: '2026-12-17T00:00:00.000Z',
    },
  ];
  const top = computeBranchTopProducts(products, [sampleSale], 'br_1', 2);
  assert.equal(top[0].id, 'prd_b'); // 5 units sold vs 2
  assert.equal(top[1].id, 'prd_a');
});
