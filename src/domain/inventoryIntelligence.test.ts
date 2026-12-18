import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeInventoryIntelligence,
  answerInventoryQuestionLocally,
  buildInventoryAiDigest,
  runInventoryWhatIfSimulation,
} from './inventoryIntelligence';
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

const nowIso = '2026-06-15T12:00:00.000Z';
const daysAgoIso = (days: number) =>
  new Date(Date.parse(nowIso) - days * 86_400_000).toISOString();
const daysAheadIso = (days: number) =>
  new Date(Date.parse(nowIso) + days * 86_400_000).toISOString();

const branches: Branch[] = [
  { id: 'br_hq', businessId: 'biz_1', name: 'Kigali HQ', code: 'HQ', phone: '', address: 'Kigali', isActive: true },
  { id: 'br_nyb', businessId: 'biz_1', name: 'Nyabugogo', code: 'NYB', phone: '', address: 'Nyabugogo', isActive: true },
];

const categories: Category[] = [
  { id: 'cat_1', businessId: 'biz_1', name: 'Beverages', nameRw: 'Ibinyobwa', description: '', isActive: true },
];

const suppliers: Supplier[] = [
  {
    id: 'sup_fast',
    businessId: 'biz_1',
    name: 'Fast Kigali Supply',
    tin: '100111222',
    phone: '+250788000001',
    email: '',
    address: 'Kigali',
    isActive: true,
    leadTimeDays: 2,
    reliabilityScore: 95,
    qualityRating: 4.8,
  },
  {
    id: 'sup_slow',
    businessId: 'biz_1',
    name: 'Slow Regional Co',
    tin: '100333444',
    phone: '+250788000002',
    email: '',
    address: 'Musanze',
    isActive: true,
    leadTimeDays: 9,
    reliabilityScore: 60,
    qualityRating: 3.1,
  },
];

const products: Product[] = [
  {
    id: 'prd_milk',
    businessId: 'biz_1',
    categoryId: 'cat_1',
    name: 'Fresh Milk 1L',
    nameRw: 'Amata 1L',
    sku: 'MLK-01',
    barcode: '',
    unit: 'pack',
    unitCost: 1000,
    sellingPrice: 1500,
    reorderLevel: 10,
    taxCategory: 'A_EXEMPT',
    isActive: true,
    archivedAt: null,
    updatedAt: nowIso,
    preferredSupplierId: 'sup_fast',
    leadTimeDays: 2,
    trackExpiry: true,
    fifoFefoPolicy: 'fefo',
  },
  {
    id: 'prd_overstock',
    businessId: 'biz_1',
    categoryId: 'cat_1',
    name: 'Ceramic Kettle',
    nameRw: 'Brika',
    sku: 'KTL-02',
    barcode: '',
    unit: 'unit',
    unitCost: 5000,
    sellingPrice: 7500,
    reorderLevel: 5,
    taxCategory: 'B_VAT_18',
    isActive: true,
    archivedAt: null,
    updatedAt: nowIso,
  },
  {
    id: 'prd_dead',
    businessId: 'biz_1',
    categoryId: 'cat_1',
    name: 'Vintage Wall Clock',
    nameRw: 'Isaha yo ku rukuta',
    sku: 'CLK-03',
    barcode: '',
    unit: 'unit',
    unitCost: 8000,
    sellingPrice: 12000,
    reorderLevel: 3,
    taxCategory: 'B_VAT_18',
    isActive: true,
    archivedAt: null,
    updatedAt: nowIso,
  },
  {
    id: 'prd_new',
    businessId: 'biz_1',
    categoryId: 'cat_1',
    name: 'New Launch Tea',
    nameRw: 'Icyayi Gishya',
    sku: 'TEA-04',
    barcode: '',
    unit: 'box',
    unitCost: 2000,
    sellingPrice: 3200,
    reorderLevel: 5,
    taxCategory: 'B_VAT_18',
    isActive: true,
    archivedAt: null,
    updatedAt: nowIso,
  },
];

const balances: InventoryBalance[] = [
  // Milk: low in HQ (4 packs), surplus in Nyabugogo (90 packs) -> transfer opportunity + stockout in HQ filter
  { businessId: 'biz_1', branchId: 'br_hq', productId: 'prd_milk', quantity: 4, updatedAt: nowIso },
  { businessId: 'biz_1', branchId: 'br_nyb', productId: 'prd_milk', quantity: 90, updatedAt: nowIso },
  // Overstock kettle: 120 units in HQ vs ~1/day velocity
  { businessId: 'biz_1', branchId: 'br_hq', productId: 'prd_overstock', quantity: 120, updatedAt: nowIso },
  { businessId: 'biz_1', branchId: 'br_nyb', productId: 'prd_overstock', quantity: 5, updatedAt: nowIso },
  // Dead stock clock: 10 units unsold for 40 days
  { businessId: 'biz_1', branchId: 'br_hq', productId: 'prd_dead', quantity: 10, updatedAt: nowIso },
  // New product: 15 units, only 1 sale -> insufficient_data
  { businessId: 'biz_1', branchId: 'br_hq', productId: 'prd_new', quantity: 15, updatedAt: nowIso },
];

const makeSale = (
  id: string,
  branchId: string,
  daysAgo: number,
  productId: string,
  qty: number,
  unitPrice: number,
  unitCost: number,
  status: 'paid' | 'voided' = 'paid'
): Sale => ({
  id,
  businessId: 'biz_1',
  branchId,
  branchName: branchId === 'br_hq' ? 'Kigali HQ' : 'Nyabugogo',
  customerId: null,
  customerName: null,
  customerTin: null,
  cashierUserId: 'u_1',
  cashierName: 'Alice',
  receiptNumber: `KPR-${id}`,
  status,
  subtotal: qty * unitPrice,
  discountTotal: 0,
  taxTotal: 0,
  total: qty * unitPrice,
  cogsTotal: qty * unitCost,
  grossProfit: qty * (unitPrice - unitCost),
  amountPaid: qty * unitPrice,
  paymentMethod: 'cash',
  paymentStatus: status === 'voided' ? 'reversed' : 'confirmed',
  paymentReference: null,
  idempotencyKey: `idem-${id}`,
  items: [
    {
      id: `si_${id}`,
      productId,
      productName: productId,
      sku: productId,
      quantity: qty,
      unitPrice,
      unitCostSnapshot: unitCost,
      discountAmount: 0,
      taxCategory: 'B_VAT_18',
      taxRate: 0,
      taxAmount: 0,
      lineTotal: qty * unitPrice,
    },
  ],
  ebm: {
    ebmVersion: 'EBM v2.1',
    sdcId: 'SDC1',
    mrc: 'MRC1',
    receiptCounter: 1,
    totalCounter: 1,
    internalData: 'INT',
    receiptSignature: 'SIG',
    qrPayload: 'QR',
    cisDateTime: daysAgoIso(daysAgo),
    taxpayerTin: '100000000',
    customerTin: null,
    taxBreakdown: { exemptA: 0, taxableB: 0, vatB18: 0, zeroRatedC: 0 },
    encryptedPayloadDigest: 'DIG',
    syncStatus: 'verified_sandbox',
  },
  voidReason: null,
  voidedByName: null,
  voidedAt: null,
  createdAt: daysAgoIso(daysAgo),
});

const sales: Sale[] = [
  // Milk: steady strong sales in HQ over 25 days (~4/day) + 1 voided sale that MUST be ignored!
  makeSale('1', 'br_hq', 25, 'prd_milk', 25, 1500, 1000),
  makeSale('2', 'br_hq', 14, 'prd_milk', 30, 1500, 1000),
  makeSale('3', 'br_hq', 5, 'prd_milk', 20, 1500, 1000),
  makeSale('4', 'br_hq', 2, 'prd_milk', 15, 1500, 1000),
  makeSale('void1', 'br_hq', 1, 'prd_milk', 500, 1500, 1000, 'voided'),
  // Kettle: very slow (2 units in 25 days)
  makeSale('5', 'br_hq', 20, 'prd_overstock', 1, 7500, 5000),
  makeSale('6', 'br_hq', 6, 'prd_overstock', 1, 7500, 5000),
  // Clock: sold 42 days ago (outside 30d window -> dead stock)
  makeSale('7', 'br_hq', 42, 'prd_dead', 1, 12000, 8000),
  // New Tea: only 1 sale ever -> insufficient_data
  makeSale('8', 'br_hq', 1, 'prd_new', 2, 3200, 2000),
];

const movements: StockMovement[] = [
  {
    id: 'mov_open_dead',
    businessId: 'biz_1',
    branchId: 'br_hq',
    productId: 'prd_dead',
    productName: 'Isaha yo ku rukuta',
    movementType: 'opening',
    quantityDelta: 11,
    balanceAfter: 11,
    unitCostSnapshot: 8000,
    sourceType: 'opening',
    sourceId: 'open_1',
    reason: 'Opening stock',
    actorUserId: 'u_1',
    actorName: 'Alice',
    createdAt: daysAgoIso(45),
  },
  {
    id: 'mov_dmg_1',
    businessId: 'biz_1',
    branchId: 'br_hq',
    productId: 'prd_overstock',
    productName: 'Brika',
    movementType: 'damage',
    quantityDelta: -8,
    balanceAfter: 120,
    unitCostSnapshot: 5000,
    sourceType: 'adjustment',
    sourceId: 'adj_1',
    reason: 'Broken cartons during night shift',
    actorUserId: 'u_2',
    actorName: 'Jean',
    createdAt: daysAgoIso(3),
  },
];

const purchases: Purchase[] = [
  {
    id: 'pur_1',
    businessId: 'biz_1',
    branchId: 'br_hq',
    supplierId: 'sup_fast',
    supplierName: 'Fast Kigali Supply',
    referenceNumber: 'PO-1',
    status: 'received',
    subtotal: 100000,
    total: 100000,
    items: [{ id: 'pi_1', productId: 'prd_milk', productName: 'Amata 1L', quantity: 100, unitCost: 1000, lineTotal: 100000 }],
    receivedByName: 'Alice',
    receivedAt: daysAgoIso(8),
    createdAt: daysAgoIso(10),
  },
  {
    id: 'pur_2',
    businessId: 'biz_1',
    branchId: 'br_hq',
    supplierId: 'sup_slow',
    supplierName: 'Slow Regional Co',
    referenceNumber: 'PO-2',
    status: 'cancelled',
    subtotal: 50000,
    total: 50000,
    items: [{ id: 'pi_2', productId: 'prd_milk', productName: 'Amata 1L', quantity: 50, unitCost: 1100, lineTotal: 50000 }],
    receivedByName: null,
    receivedAt: null,
    createdAt: daysAgoIso(15),
  },
];

const batches: InventoryBatch[] = [
  {
    id: 'bat_milk_1',
    businessId: 'biz_1',
    branchId: 'br_nyb',
    productId: 'prd_milk',
    batchNumber: 'LOT-EARLY-EXP',
    quantityReceived: 40,
    quantityRemaining: 40,
    unitCost: 1000,
    receivedAtIso: daysAgoIso(5),
    expiryDateIso: daysAheadIso(6),
    supplierId: 'sup_fast',
    sourcePurchaseId: 'pur_1',
    status: 'active',
    notes: '',
  },
  {
    id: 'bat_milk_2',
    businessId: 'biz_1',
    branchId: 'br_nyb',
    productId: 'prd_milk',
    batchNumber: 'LOT-LATER-EXP',
    quantityReceived: 50,
    quantityRemaining: 50,
    unitCost: 1000,
    receivedAtIso: daysAgoIso(10),
    expiryDateIso: daysAheadIso(60),
    supplierId: 'sup_fast',
    sourcePurchaseId: 'pur_1',
    status: 'active',
    notes: '',
  },
];

test('analyzeInventoryIntelligence computes all 12 core signals honestly from real workspace records', () => {
  const report = analyzeInventoryIntelligence({
    nowIso,
    lookbackDays: 30,
    branchFilterId: 'br_hq',
    purchasingBudgetRwf: 150000,
    branches,
    categories,
    products,
    allBranchBalances: balances,
    allBranchMovements: movements,
    allBranchSales: sales,
    suppliers,
    allBranchPurchases: purchases,
    batches,
    alertRecords: [
      {
        id: 'al_1',
        businessId: 'biz_1',
        alertKey: 'stockout_prd_milk',
        alertType: 'stockout_predicted',
        priority: 'high',
        status: 'acknowledged',
        productId: 'prd_milk',
        branchId: 'br_hq',
        title: 'Milk alert',
        summary: 'Ack',
        metricValueRwf: 50000,
        actionNotes: 'Requested transfer from Nyabugogo',
        actorUserId: 'u_1',
        actorName: 'Alice',
        updatedAt: nowIso,
      },
    ],
    transferRecords: [],
  });

  // 1. Stockout prediction excludes voided 500-unit sale and flags milk as critical in HQ
  const milkPred = report.stockoutPredictions.find((p) => p.productId === 'prd_milk');
  assert.ok(milkPred);
  assert.equal(milkPred.unitsSoldWindow, 90); // 25+30+20+15, NOT +500 voided
  assert.equal(milkPred.riskLevel, 'critical');
  assert.ok(milkPred.daysOfCover !== null && milkPred.daysOfCover <= 2);

  // Insufficient data honesty: prd_new has only 1 sale
  const newTeaPred = report.stockoutPredictions.find((p) => p.productId === 'prd_new');
  assert.ok(newTeaPred);
  assert.equal(newTeaPred.confidence, 'insufficient_data');
  assert.equal(newTeaPred.predictedStockoutDateIso, null);

  // 2. Overstock detection flags Kettle (120 units vs low velocity)
  const overstockKettle = report.overstockItems.find((o) => o.productId === 'prd_overstock');
  assert.ok(overstockKettle);
  assert.ok(overstockKettle.excessUnits > 50);
  assert.equal(overstockKettle.excessValueRwf, overstockKettle.excessUnits * 5000);

  // 3. Dead stock flags Clock (42 days since last sale, 10 units * 8,000 RWF = 80,000 RWF)
  const deadClock = report.deadStockItems.find((d) => d.productId === 'prd_dead');
  assert.ok(deadClock);
  assert.equal(deadClock.daysSinceLastSale, 42);
  assert.equal(deadClock.tiedUpCapitalRwf, 80000);

  // 4. Anomaly detection flags 8-unit damage loss on Kettle (40,000 RWF)
  assert.ok(report.anomalies.some((a) => a.productId === 'prd_overstock' && a.anomalyType === 'unexpected_loss'));

  // 5. Smart alert merges persisted acknowledged status
  const milkAlert = report.smartAlerts.find((a) => a.alertKey === 'stockout_prd_milk');
  assert.ok(milkAlert);
  assert.equal(milkAlert.status, 'acknowledged');
  assert.equal(milkAlert.actionNotes, 'Requested transfer from Nyabugogo');

  // 6. Product performance classifies milk properly
  const milkPerf = report.productPerformance.find((p) => p.productId === 'prd_milk');
  assert.ok(milkPerf);
  assert.equal(milkPerf.revenueRwf, 135000);
  assert.equal(milkPerf.grossProfitRwf, 45000);
  assert.ok(['high_performing', 'fast_moving'].includes(milkPerf.classification));

  // 8. Multi-warehouse optimization sees Nyabugogo surplus (90 packs) vs HQ deficit (4 packs) EVEN when branchFilterId='br_hq'!
  assert.ok(report.warehouseTransfers.length >= 1);
  const milkTransfer = report.warehouseTransfers.find((t) => t.productId === 'prd_milk');
  assert.ok(milkTransfer);
  assert.equal(milkTransfer.fromBranchId, 'br_nyb');
  assert.equal(milkTransfer.toBranchId, 'br_hq');
  assert.ok(milkTransfer.netSavingsRwf > 0);

  // 9. Supplier intelligence ranks Fast Kigali Supply above Slow Regional Co
  assert.equal(report.supplierIntelligence[0].supplierId, 'sup_fast');
  assert.ok(report.supplierIntelligence[0].overallScore > report.supplierIntelligence[1].overallScore);

  // 10. Predictive purchasing recommends Milk for HQ within budget
  const milkBuy = report.purchaseRecommendations.find((r) => r.productId === 'prd_milk');
  assert.ok(milkBuy);
  assert.equal(milkBuy.includedInBudget, true);

  // 11. AI digest exports concise grounded context
  const digest = buildInventoryAiDigest(report);
  assert.equal(digest.summary.deadStockCount, 1);
});

test('FEFO ranks earlier expiry ahead of FIFO arrival and What-If Simulator models non-mutating scenarios', () => {
  const report = analyzeInventoryIntelligence({
    nowIso,
    lookbackDays: 30,
    branchFilterId: null,
    branches,
    categories,
    products,
    allBranchBalances: balances,
    allBranchMovements: movements,
    allBranchSales: sales,
    suppliers,
    allBranchPurchases: purchases,
    batches,
    alertRecords: [],
    transferRecords: [],
  });

  // 7. Expiry risk: LOT-EARLY-EXP (received 5d ago, expires in 6d) must have fefoRank=1 while LOT-LATER-EXP (received 10d ago, expires in 60d) has fifoRank=1
  const earlyBatch = report.expiryRisks.find((e) => e.batchId === 'bat_milk_1');
  const laterBatch = report.expiryRisks.find((e) => e.batchId === 'bat_milk_2');
  assert.ok(earlyBatch && laterBatch);
  assert.equal(earlyBatch.fefoRank, 1);
  assert.equal(earlyBatch.fifoRank, 2);
  assert.equal(laterBatch.fifoRank, 1);
  assert.equal(earlyBatch.riskLevel, 'critical');

  // 12. What-If simulation: +50% sales & +5d supplier delay increases reorder cost & cuts days of cover without mutating balances
  const sim = runInventoryWhatIfSimulation(report, products, branches, balances, {
    salesChangePercent: 50,
    supplierDelayDays: 5,
    budgetCapRwf: 100000,
    priceChangePercent: 10,
    simulatedTransfer: {
      productId: 'prd_milk',
      fromBranchId: 'br_nyb',
      toBranchId: 'br_hq',
      quantity: 20,
    },
  });
  assert.ok(sim.simulatedAvgCoverDays !== null && sim.baselineAvgCoverDays !== null);
  assert.ok(sim.simulatedAvgCoverDays < sim.baselineAvgCoverDays);
  assert.ok(sim.projectedMonthlyRevenueSimulatedRwf > sim.projectedMonthlyRevenueBaselineRwf);
  assert.ok(sim.transferNote && sim.transferNote.includes('Nyabugogo'));
});

test('answerInventoryQuestionLocally answers all 8 business intents cleanly in EN & RW with honest low-data caveat', () => {
  const report = analyzeInventoryIntelligence({
    nowIso,
    lookbackDays: 30,
    branchFilterId: 'br_hq',
    purchasingBudgetRwf: 150000,
    branches,
    categories,
    products,
    allBranchBalances: balances,
    allBranchMovements: movements,
    allBranchSales: sales,
    suppliers,
    allBranchPurchases: purchases,
    batches,
    alertRecords: [],
    transferRecords: [],
  });

  const stockoutAns = answerInventoryQuestionLocally(report, 'Which products might run out soon?', 'en');
  assert.equal(stockoutAns.suggestedSection, 'predictions');
  assert.ok(stockoutAns.answer.includes('Fresh Milk 1L'));
  assert.ok(stockoutAns.highlights.some((h) => h.includes('MLK-01')));

  const overstockAns = answerInventoryQuestionLocally(report, 'Which products are overstocked?', 'en');
  assert.equal(overstockAns.suggestedSection, 'alerts');
  assert.ok(overstockAns.answer.includes('RWF'));

  const warehouseAns = answerInventoryQuestionLocally(report, 'Which warehouse has excess stock?', 'en');
  assert.equal(warehouseAns.suggestedSection, 'warehouses');
  assert.ok(warehouseAns.highlights.some((h) => h.includes('Nyabugogo')));

  const purchaseAns = answerInventoryQuestionLocally(report, 'What should I purchase today?', 'en');
  assert.equal(purchaseAns.suggestedSection, 'purchasing');
  assert.ok(purchaseAns.highlights.length >= 1);

  const deadAns = answerInventoryQuestionLocally(report, 'Which products are tying up my money?', 'en');
  assert.equal(deadAns.suggestedSection, 'alerts');
  assert.ok(deadAns.answer.includes('80,000 RWF'));

  const supplierAnsRw = answerInventoryQuestionLocally(report, 'Ni uwuhe mugemura ukora neza kurusha abandi?', 'rw');
  assert.equal(supplierAnsRw.suggestedSection, 'suppliers');
  assert.ok(supplierAnsRw.answer.includes('Fast Kigali Supply'));

  const generalAns = answerInventoryQuestionLocally(report, 'What inventory problems need attention?', 'en');
  assert.equal(generalAns.suggestedSection, 'alerts');
  assert.ok(generalAns.highlights.length === 3);

  // Sparse / single-SKU low-data report must surface honest Low Data / partial history caveat
  const lowDataReport = analyzeInventoryIntelligence({
    nowIso,
    lookbackDays: 30,
    branchFilterId: null,
    branches,
    categories,
    products: [products[3]], // prd_new only (1 sale)
    allBranchBalances: [balances[5]],
    allBranchMovements: [],
    allBranchSales: [sales[7]],
    suppliers,
    allBranchPurchases: [],
    batches: [],
    alertRecords: [],
    transferRecords: [],
  });
  assert.notEqual(lowDataReport.summary.dataSufficiencyStatus, 'sufficient');
  const lowAns = answerInventoryQuestionLocally(lowDataReport, 'What inventory problems need attention?', 'en');
  assert.ok(lowAns.dataCaveat.includes('Low Data'));
});

