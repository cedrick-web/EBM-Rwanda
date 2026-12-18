import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeInventoryIntelligence,
  buildInventoryAiDigest,
  runInventoryWhatIfSimulation,
} from './inventoryIntelligence';
import {
  KIGALI_ANOMALY_MOVEMENTS_SEED,
  KIGALI_BRANCHES_SEED,
  KIGALI_CATEGORIES_SEED,
  KIGALI_PRODUCTS_SEED,
  KIGALI_PURCHASES_SEED,
  KIGALI_SALES_TIMELINE,
  KIGALI_SUPPLIERS_SEED,
} from './kigaliSeedData';
import { calculateCheckoutTaxSummary, roundRwf } from './money';
import type {
  Branch,
  Category,
  InventoryBalance,
  InventoryBatch,
  Product,
  Purchase,
  Sale,
  StockMovement,
  Supplier,
} from './types';

function buildSeedWorkspaceInputs(nowIso: string) {
  const nowMs = Date.parse(nowIso);
  const MS_PER_DAY = 86_400_000;
  const bizId = 'biz_kigali_test';
  const prodMap = new Map(KIGALI_PRODUCTS_SEED.map((p) => [p.id, p]));

  const branches: Branch[] = KIGALI_BRANCHES_SEED.map((b) => ({
    ...b,
    businessId: bizId,
    isActive: true,
  }));

  const categories: Category[] = KIGALI_CATEGORIES_SEED.map((c) => ({
    ...c,
    businessId: bizId,
    isActive: true,
  }));

  const products: Product[] = KIGALI_PRODUCTS_SEED.map((p) => ({
    id: p.id,
    businessId: bizId,
    categoryId: p.categoryId,
    name: p.name,
    nameRw: p.nameRw,
    sku: p.sku,
    barcode: p.barcode,
    unit: p.unit,
    unitCost: p.unitCost,
    sellingPrice: p.sellingPrice,
    reorderLevel: p.reorderLevel,
    taxCategory: p.taxCategory,
    isActive: true,
    archivedAt: null,
    updatedAt: nowIso,
    preferredSupplierId: p.preferredSupplierId,
    leadTimeDays: p.leadTimeDays,
    safetyStockDays: p.safetyStockDays,
    targetCoverDays: p.targetCoverDays,
    moq: p.moq,
    trackExpiry: p.trackExpiry,
    fifoFefoPolicy: p.fifoFefoPolicy,
  }));

  const allBranchBalances: InventoryBalance[] = [];
  const allBranchMovements: StockMovement[] = [];
  const openingIso = new Date(nowMs - 36 * MS_PER_DAY).toISOString();

  for (const p of KIGALI_PRODUCTS_SEED) {
    for (const [branchId, qty] of [
      ['br_kigali_hq', p.hqQty],
      ['br_nyabugogo', p.nyaQty],
    ] as const) {
      allBranchBalances.push({
        businessId: bizId,
        branchId,
        productId: p.id,
        quantity: qty,
        updatedAt: nowIso,
      });
      allBranchMovements.push({
        id: `mov_open_${branchId}_${p.id}`,
        businessId: bizId,
        branchId,
        productId: p.id,
        productName: p.nameRw,
        movementType: 'opening',
        quantityDelta: qty,
        balanceAfter: qty,
        unitCostSnapshot: p.unitCost,
        sourceType: 'opening',
        sourceId: bizId,
        reason: 'Opening verified stock count',
        actorUserId: 'usr_owner',
        actorName: 'Owner',
        createdAt: openingIso,
      });
    }
  }

  for (const anom of KIGALI_ANOMALY_MOVEMENTS_SEED) {
    const prod = prodMap.get(anom.productId)!;
    allBranchMovements.push({
      id: anom.id,
      businessId: bizId,
      branchId: anom.branchId,
      productId: prod.id,
      productName: prod.nameRw,
      movementType: anom.movementType,
      quantityDelta: anom.quantityDelta,
      balanceAfter: anom.balanceAfter,
      unitCostSnapshot: prod.unitCost,
      sourceType: 'adjustment',
      sourceId: anom.id,
      reason: anom.reason,
      actorUserId: 'usr_owner',
      actorName: 'Owner',
      createdAt: new Date(nowMs - anom.daysAgo * MS_PER_DAY).toISOString(),
    });
  }

  const allBranchSales: Sale[] = KIGALI_SALES_TIMELINE.map((s) => {
    const createdAt = new Date(nowMs - s.daysAgo * MS_PER_DAY).toISOString();
    const summary = calculateCheckoutTaxSummary({
      items: s.items.map((it) => {
        const prod = prodMap.get(it.productId)!;
        return {
          quantity: it.quantity,
          unitPrice: prod.sellingPrice,
          unitCostSnapshot: prod.unitCost,
          taxCategory: prod.taxCategory,
        };
      }),
      discountTotal: 0,
      taxMode: 'inclusive',
      localLevyRate: 0,
    });
    return {
      id: s.id,
      businessId: bizId,
      branchId: s.branchId,
      branchName: s.branchName,
      customerId: s.customerId,
      customerName: s.customerName,
      customerTin: s.customerTin,
      cashierUserId: 'usr_owner',
      cashierName: 'Owner',
      receiptNumber: `KPR-000${s.receiptCounter}`,
      status: 'paid',
      subtotal: summary.subtotalNet,
      discountTotal: 0,
      taxTotal: summary.vatB18,
      localLevyRate: 0,
      localLevyAmount: 0,
      total: summary.totalPayable,
      cogsTotal: summary.cogsTotal,
      grossProfit: summary.subtotalNet - summary.cogsTotal,
      amountPaid: summary.totalPayable,
      paymentMethod: s.paymentMethod,
      paymentStatus: 'confirmed',
      paymentReference: s.paymentReference,
      idempotencyKey: `seed-${s.id}`,
      items: s.items.map((it, idx) => {
        const prod = prodMap.get(it.productId)!;
        const line = summary.lines[idx];
        return {
          id: `${s.id}_item_${idx}`,
          productId: prod.id,
          productName: prod.nameRw,
          sku: prod.sku,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          unitCostSnapshot: line.unitCostSnapshot,
          discountAmount: 0,
          taxCategory: line.taxCategory,
          taxRate: line.taxRate,
          taxAmount: line.taxAmount,
          lineTotal: line.lineTotal,
        };
      }),
      ebm: {
        ebmVersion: 'EBM v2.1',
        sdcId: 'SDC001048293',
        mrc: 'MRC-RW-004821',
        receiptCounter: s.receiptCounter,
        totalCounter: s.receiptCounter,
        internalData: 'TEST',
        receiptSignature: 'SIG',
        qrPayload: 'QR',
        cisDateTime: createdAt,
        taxpayerTin: '104829310',
        customerTin: s.customerTin,
        taxBreakdown: {
          exemptA: summary.exemptA,
          taxableB: summary.taxableBNet,
          vatB18: summary.vatB18,
          zeroRatedC: summary.zeroRatedC,
          localLevy: 0,
        },
        encryptedPayloadDigest: 'dig',
        syncStatus: 'verified_sandbox',
      },
      voidReason: null,
      voidedByName: null,
      voidedAt: null,
      createdAt,
    };
  });

  const suppliers: Supplier[] = KIGALI_SUPPLIERS_SEED.map((sup) => ({
    ...sup,
    businessId: bizId,
    isActive: true,
  }));

  const allBranchPurchases: Purchase[] = KIGALI_PURCHASES_SEED.map((pur) => {
    const items = pur.items.map((it) => ({
      ...it,
      lineTotal: roundRwf(it.quantity * it.unitCost),
    }));
    const total = items.reduce((a, b) => a + b.lineTotal, 0);
    return {
      id: pur.id,
      businessId: bizId,
      branchId: pur.branchId,
      supplierId: pur.supplierId,
      supplierName: pur.supplierName,
      referenceNumber: pur.referenceNumber,
      status: pur.status,
      subtotal: total,
      total,
      items,
      receivedByName: pur.status === 'received' ? 'Owner' : null,
      receivedAt:
        pur.receivedDaysAgo !== null
          ? new Date(nowMs - pur.receivedDaysAgo * MS_PER_DAY).toISOString()
          : null,
      createdAt: new Date(nowMs - pur.createdDaysAgo * MS_PER_DAY).toISOString(),
    };
  });

  const batches: InventoryBatch[] = [
    {
      id: 'bat_milk_hq_1',
      businessId: bizId,
      branchId: 'br_kigali_hq',
      productId: 'prd_inyange_milk',
      batchNumber: 'INY-2605A',
      quantityReceived: 30,
      quantityRemaining: 14,
      unitCost: 1100,
      receivedAtIso: new Date(nowMs - 14 * MS_PER_DAY).toISOString(),
      expiryDateIso: new Date(nowMs + 10 * MS_PER_DAY).toISOString().slice(0, 10),
      supplierId: 'sup_inyange',
      sourcePurchaseId: 'pur_seed_001',
      status: 'active',
      notes: 'Early expiry',
    },
    {
      id: 'bat_milk_nya_2',
      businessId: bizId,
      branchId: 'br_nyabugogo',
      productId: 'prd_inyange_milk',
      batchNumber: 'INY-2606B',
      quantityReceived: 20,
      quantityRemaining: 5,
      unitCost: 1100,
      receivedAtIso: new Date(nowMs - 3 * MS_PER_DAY).toISOString(),
      expiryDateIso: new Date(nowMs + 35 * MS_PER_DAY).toISOString().slice(0, 10),
      supplierId: 'sup_inyange',
      sourcePurchaseId: 'pur_seed_001',
      status: 'active',
      notes: 'Fresh batch',
    },
    {
      id: 'bat_oil_nya_1',
      businessId: bizId,
      branchId: 'br_nyabugogo',
      productId: 'prd_cooking_oil',
      batchNumber: 'OIL-2601C',
      quantityReceived: 12,
      quantityRemaining: 12,
      unitCost: 4100,
      receivedAtIso: new Date(nowMs - 25 * MS_PER_DAY).toISOString(),
      expiryDateIso: new Date(nowMs + 18 * MS_PER_DAY).toISOString().slice(0, 10),
      supplierId: 'sup_bakhresa',
      sourcePurchaseId: 'pur_seed_002',
      status: 'active',
      notes: 'Monitor rotation',
    },
  ];

  return {
    nowIso,
    lookbackDays: 30,
    branches,
    categories,
    products,
    allBranchBalances,
    allBranchMovements,
    allBranchSales,
    suppliers,
    allBranchPurchases,
    batches,
    alertRecords: [],
    transferRecords: [],
  };
}

test('Kigali 35-day seeded dataset activates all 12 AI Inventory Intelligence modules with sufficient confidence', () => {
  const inputs = buildSeedWorkspaceInputs('2026-12-16T12:00:00.000Z');
  const report = analyzeInventoryIntelligence(inputs);

  assert.equal(report.summary.dataSufficiencyStatus, 'sufficient');
  assert.ok(report.summary.observedHistoryDays >= 32);
  assert.ok(report.summary.stockoutRiskCount >= 1);
  assert.ok(report.overstockItems.length >= 1, 'Expected overstock SKUs like Azam Flour / Sulfo Soap');
  assert.ok(
    report.deadStockItems.some((d) => d.productId === 'prd_hand_sanitizer'),
    'Expected Kigali Care Gel with 0 sales in 36d to trigger dead stock'
  );
  assert.ok(report.anomalies.length >= 2, 'Expected damage & adjustment anomalies');
  assert.ok(report.smartAlerts.length >= 4, 'Expected prioritized alerts');
  assert.ok(
    report.productPerformance.some((p) => p.confidence === 'high'),
    'Expected high-confidence product performance classifications'
  );
  assert.ok(report.expiryRisks.length >= 2, 'Expected FEFO expiry risk batches');
  assert.ok(
    report.warehouseTransfers.some((t) => t.productId === 'prd_solar_lamp'),
    'Expected EcoSolar Home Lantern transfer recommendation from NYB-02 to KGL-HQ'
  );
  assert.equal(report.supplierIntelligence.length, 3);
  assert.ok(report.purchaseRecommendations.length >= 1);

  const digest = buildInventoryAiDigest(report);
  assert.ok(Array.isArray(digest.stockoutRisks));
  assert.ok(digest.stockoutRisks.length >= 1);
  assert.ok(Array.isArray(digest.warehouseTransfers));
  assert.ok(Array.isArray(digest.purchasePlan));
  assert.ok(Array.isArray(digest.performanceHighlights));

  const sim = runInventoryWhatIfSimulation(
    report,
    inputs.products,
    inputs.branches,
    inputs.allBranchBalances,
    {
      salesChangePercent: 30,
      supplierDelayDays: 4,
      budgetCapRwf: 150000,
      priceChangePercent: 5,
      simulatedTransfer: {
        productId: 'prd_solar_lamp',
        fromBranchId: 'br_nyabugogo',
        toBranchId: 'br_kigali_hq',
        quantity: 10,
      },
    }
  );
  assert.ok(sim.simulatedReorderCostRwf >= 0);
  assert.ok(sim.fundedOrderCostRwf <= 150000);
});
