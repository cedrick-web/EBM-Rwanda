import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { calculateCheckoutTaxSummary, calculateSaleLine, formatRwf, roundRwf } from './money';
import { evaluateWorkspaceRisks } from './riskEngine';
import { canonicalizeAuditPayload, hasPermission, verifyAuditChain } from './security';
import type { AuditLogEntry, Business, Product } from './types';

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

test('calculateSaleLine computes Rwanda VAT 18% inclusive accurately in integer RWF', () => {
  // 11,800 RWF inclusive of 18% VAT => net = 10,000, vat = 1,800
  const line = calculateSaleLine({
    quantity: 2,
    unitPrice: 5900,
    unitCostSnapshot: 4000,
    discountAmount: 0,
    taxCategory: 'B_VAT_18',
    taxMode: 'inclusive',
  });

  assert.equal(line.lineTotal, 11800);
  assert.equal(line.taxAmount, 1800);
  assert.equal(line.netAmount, 10000);
  assert.equal(line.lineCogs, 8000);
});

test('calculateSaleLine computes VAT 18% exclusive and respects discounts', () => {
  const line = calculateSaleLine({
    quantity: 1,
    unitPrice: 12000,
    unitCostSnapshot: 7000,
    discountAmount: 2000,
    taxCategory: 'B_VAT_18',
    taxMode: 'exclusive',
  });

  assert.equal(line.netAmount, 10000);
  assert.equal(line.taxAmount, 1800);
  assert.equal(line.lineTotal, 11800);
  assert.equal(line.lineCogs, 7000);
});

test('calculateSaleLine handles exempt (A_EXEMPT) and zero-rated (C_ZERO) items with 0 tax', () => {
  const exempt = calculateSaleLine({
    quantity: 3,
    unitPrice: 1500,
    unitCostSnapshot: 1100,
    taxCategory: 'A_EXEMPT',
    taxMode: 'inclusive',
  });
  assert.equal(exempt.taxAmount, 0);
  assert.equal(exempt.lineTotal, 4500);
  assert.equal(exempt.netAmount, 4500);

  const zero = calculateSaleLine({
    quantity: 1,
    unitPrice: 5000,
    unitCostSnapshot: 3500,
    taxCategory: 'C_ZERO',
    taxMode: 'exclusive',
  });
  assert.equal(zero.taxAmount, 0);
  assert.equal(zero.lineTotal, 5000);
});

test('calculateCheckoutTaxSummary computes mixed A-EX, B-18%, C-0% and local levy accurately', () => {
  const summary = calculateCheckoutTaxSummary({
    items: [
      { quantity: 1, unitPrice: 11800, unitCostSnapshot: 8000, taxCategory: 'B_VAT_18' },
      { quantity: 2, unitPrice: 1500, unitCostSnapshot: 1100, taxCategory: 'A_EXEMPT' },
    ],
    discountTotal: 0,
    taxMode: 'inclusive',
    localLevyRate: 0.01,
  });

  assert.equal(summary.taxableBNet, 10000);
  assert.equal(summary.vatB18, 1800);
  assert.equal(summary.exemptA, 3000);
  assert.equal(summary.subtotalNet, 13000);
  assert.equal(summary.localLevyAmount, 130);
  assert.equal(summary.totalPayable, 14930);
});

test('formatRwf and roundRwf handle numeric boundaries safely', () => {
  assert.equal(roundRwf(1250.6), 1251);
  assert.equal(roundRwf(Number.NaN), 0);
  assert.equal(formatRwf(25000), '25,000 RWF');
});

test('RBAC permissions enforce strict separation of duties', () => {
  assert.equal(hasPermission('cashier', 'pos_sell'), true);
  assert.equal(hasPermission('cashier', 'adjust_stock'), false);
  assert.equal(hasPermission('cashier', 'void_sale'), false);
  assert.equal(hasPermission('cashier', 'view_audit_logs'), false);
  assert.equal(hasPermission('cashier', 'use_ai_assistant'), true);
  assert.equal(hasPermission('cashier', 'manage_risks'), false);

  assert.equal(hasPermission('stock_manager', 'adjust_stock'), true);
  assert.equal(hasPermission('stock_manager', 'receive_purchase'), true);
  assert.equal(hasPermission('stock_manager', 'view_financial_reports'), false);

  assert.equal(hasPermission('auditor', 'view_audit_logs'), true);
  assert.equal(hasPermission('auditor', 'verify_security'), true);
  assert.equal(hasPermission('auditor', 'manage_risks'), true);
  assert.equal(hasPermission('auditor', 'pos_sell'), false);
  assert.equal(hasPermission('owner', 'manage_settings'), true);
});

test('evaluateWorkspaceRisks detects stockout, negative margin, and cash variance deterministically', () => {
  const business: Business = {
    id: 'biz_1',
    name: 'Test Shop',
    legalName: 'Test Shop Ltd',
    tin: '104829310',
    phone: '',
    email: '',
    address: 'Kigali',
    currencyCode: 'RWF',
    timezone: 'Africa/Kigali',
    taxMode: 'inclusive',
    ebmMode: 'production_verified',
    ebmMrc: 'MRC-1',
    ebmSdcId: 'SDC-1',
    receiptPrefix: 'TST',
    receiptFooter: '',
    allowNegativeStock: false,
  };
  const products: Product[] = [
    {
      id: 'p1',
      businessId: 'biz_1',
      categoryId: 'c1',
      name: 'Coffee',
      nameRw: 'Ikawa',
      sku: 'COF-1',
      barcode: '123',
      unit: 'bag',
      unitCost: 5000,
      sellingPrice: 5500, // 5500 / 1.18 = 4661 < 5000 cost!
      reorderLevel: 5,
      taxCategory: 'B_VAT_18',
      isActive: true,
      archivedAt: null,
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];
  const { risks, metrics } = evaluateWorkspaceRisks({
    business,
    products,
    inventoryBalances: [{ businessId: 'biz_1', branchId: 'br_1', productId: 'p1', quantity: 0, updatedAt: '2026-12-01T00:00:00Z' }],
    sales: [],
    cashSessions: [
      {
        id: 'csh_1',
        businessId: 'biz_1',
        branchId: 'br_1',
        cashierUserId: 'u1',
        cashierName: 'Alice',
        openingAmount: 10000,
        cashSalesTotal: 5000,
        cashExpensesTotal: 0,
        expectedClosingAmount: 15000,
        actualClosingAmount: 9000,
        variance: -6000,
        status: 'closed',
        openedAt: '2026-12-01T08:00:00Z',
        closedAt: '2026-12-01T18:00:00Z',
        notes: '',
      },
    ],
    customers: [],
    customerLedger: [],
    auditValid: true,
  });

  assert.ok(risks.some((r) => r.id === 'risk_stockout_p1' && r.severity === 'critical'));
  assert.ok(risks.some((r) => r.id === 'risk_margin_p1' && r.severity === 'high'));
  assert.ok(risks.some((r) => r.id === 'risk_cash_var_csh_1' && r.severity === 'high'));
  assert.equal(metrics.criticalCount, 1);
  assert.equal(metrics.highCount, 2);
});

test('verifyAuditChain passes for intact chain and detects tampering immediately', () => {
  const genesis = 'GENESIS_000000000000000000000000000000000000000000000000000000000000';
  const entry1Base = {
    sequence: 1,
    businessId: 'biz-1',
    branchId: 'branch-1',
    actorUserId: 'user-1',
    action: 'SALE_FINALIZED',
    entityType: 'sale',
    entityId: 'sale-1',
    createdAt: '2026-11-28T09:00:00.000Z',
    previousHash: genesis,
    metadataSafe: { totalRwf: 11800, receipt: 'KGL-0001' },
  };
  const hash1 = sha256(canonicalizeAuditPayload(entry1Base));

  const entry2Base = {
    sequence: 2,
    businessId: 'biz-1',
    branchId: 'branch-1',
    actorUserId: 'user-1',
    action: 'STOCK_ADJUSTED',
    entityType: 'stock_movement',
    entityId: 'mov-1',
    createdAt: '2026-11-28T09:05:00.000Z',
    previousHash: hash1,
    metadataSafe: { delta: -2, reason: 'Damaged' },
  };
  const hash2 = sha256(canonicalizeAuditPayload(entry2Base));

  const logs: AuditLogEntry[] = [
    {
      ...entry1Base,
      id: 'log-1',
      actorName: 'Jean Paul',
      actorRole: 'cashier',
      severity: 'info',
      requestId: 'req-1',
      summary: 'Sale finalized',
      metadataEncrypted: true,
      metadataCipherPreview: 'aes256gcm:...',
      entryHash: hash1,
    },
    {
      ...entry2Base,
      id: 'log-2',
      actorName: 'Jean Paul',
      actorRole: 'stock_manager',
      severity: 'warning',
      requestId: 'req-2',
      summary: 'Stock adjusted',
      metadataEncrypted: true,
      metadataCipherPreview: 'aes256gcm:...',
      entryHash: hash2,
    },
  ];

  const validResult = verifyAuditChain(logs, sha256);
  assert.equal(validResult.valid, true);
  assert.equal(validResult.verifiedCount, 2);
  assert.equal(validResult.brokenSequence, null);

  // Tamper with entry 1 metadata
  const tampered: AuditLogEntry[] = [
    {
      ...logs[0],
      metadataSafe: { totalRwf: 100, receipt: 'KGL-0001' },
    },
    logs[1],
  ];
  const brokenResult = verifyAuditChain(tampered, sha256);
  assert.equal(brokenResult.valid, false);
  assert.equal(brokenResult.brokenSequence, 1);
});
