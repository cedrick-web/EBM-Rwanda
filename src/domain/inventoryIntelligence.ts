import { roundRwf } from './money';
import type {
  Branch,
  Category,
  InventoryAlertPriority,
  InventoryAlertRecord,
  InventoryAlertStatus,
  InventoryAlertType,
  InventoryBalance,
  InventoryBatch,
  Product,
  Purchase,
  Sale,
  StockMovement,
  StockTransferRecord,
  Supplier,
} from './types';

export type DataConfidence = 'high' | 'medium' | 'insufficient_data';

export type StockoutRiskLevel =
  | 'out_of_stock'
  | 'critical'
  | 'warning'
  | 'healthy'
  | 'insufficient_data';

export interface StockoutPrediction {
  productId: string;
  sku: string;
  productName: string;
  productNameEn: string;
  categoryId: string;
  unit: string;
  currentStock: number;
  reorderLevel: number;
  dailyVelocity: number;
  unitsSoldWindow: number;
  recentUnits7d: number;
  leadTimeDays: number;
  safetyStockUnits: number;
  reorderPointUnits: number;
  daysOfCover: number | null;
  predictedStockoutDateIso: string | null;
  riskLevel: StockoutRiskLevel;
  confidence: DataConfidence;
  saleEventsCount: number;
  historyDaysSpan: number;
  explanationRw: string;
  explanationEn: string;
}

export interface OverstockItem {
  productId: string;
  sku: string;
  productName: string;
  productNameEn: string;
  categoryId: string;
  unit: string;
  currentStock: number;
  recommendedMaxUnits: number;
  excessUnits: number;
  daysOfCover: number | null;
  excessValueRwf: number;
  dailyVelocity: number;
  recommendationRw: string;
  recommendationEn: string;
}

export interface DeadStockItem {
  productId: string;
  sku: string;
  productName: string;
  productNameEn: string;
  categoryId: string;
  unit: string;
  currentStock: number;
  daysSinceLastSale: number;
  lastSaleAtIso: string | null;
  tiedUpCapitalRwf: number;
  potentialRetailValueRwf: number;
  unitsSoldWindow: number;
  recommendationRw: string;
  recommendationEn: string;
}

export type StockAnomalyType =
  | 'unexpected_loss'
  | 'suspicious_adjustment'
  | 'abnormal_returns'
  | 'sales_spike';

export interface StockAnomaly {
  id: string;
  anomalyType: StockAnomalyType;
  severity: InventoryAlertPriority;
  productId: string;
  productName: string;
  branchId: string;
  branchName: string;
  detectedAtIso: string;
  quantityDelta: number;
  impactRwf: number;
  actorName: string;
  titleRw: string;
  titleEn: string;
  explanationRw: string;
  explanationEn: string;
  investigationReasonRw: string;
  investigationReasonEn: string;
}

export interface SmartStockAlert {
  alertKey: string;
  alertType: InventoryAlertType;
  priority: InventoryAlertPriority;
  status: InventoryAlertStatus;
  productId: string | null;
  branchId: string | null;
  titleRw: string;
  titleEn: string;
  summaryRw: string;
  summaryEn: string;
  explanationRw: string;
  explanationEn: string;
  metricValueRwf: number;
  actionNotes: string;
  actorName: string;
  updatedAt: string | null;
}

export type PerformanceClass =
  | 'high_performing'
  | 'fast_moving'
  | 'seasonal'
  | 'slow_moving'
  | 'declining'
  | 'insufficient_data';

export interface ProductPerformanceItem {
  productId: string;
  sku: string;
  productName: string;
  productNameEn: string;
  categoryId: string;
  classification: PerformanceClass;
  unitsSold: number;
  revenueRwf: number;
  cogsRwf: number;
  grossProfitRwf: number;
  marginPct: number;
  growthPct: number | null;
  dailyVelocity: number;
  currentStock: number;
  confidence: DataConfidence;
  reasonRw: string;
  reasonEn: string;
}

export type ExpiryRiskLevel = 'expired' | 'critical' | 'high' | 'medium' | 'healthy';

export interface ExpiryRiskItem {
  batchId: string;
  batchNumber: string;
  productId: string;
  sku: string;
  productName: string;
  productNameEn: string;
  branchId: string;
  branchName: string;
  quantityRemaining: number;
  unitCost: number;
  receivedAtIso: string;
  expiryDateIso: string | null;
  daysToExpiry: number | null;
  dailyVelocity: number;
  projectedSoldBeforeExpiry: number;
  atRiskExpiringUnits: number;
  atRiskValueRwf: number;
  policy: 'fifo' | 'fefo';
  fifoRank: number;
  fefoRank: number;
  riskLevel: ExpiryRiskLevel;
  recommendationRw: string;
  recommendationEn: string;
}

export interface WarehouseTransferRecommendation {
  key: string;
  productId: string;
  sku: string;
  productName: string;
  productNameEn: string;
  fromBranchId: string;
  fromBranchName: string;
  toBranchId: string;
  toBranchName: string;
  fromBranchStock: number;
  toBranchStock: number;
  recommendedQty: number;
  unitCost: number;
  avoidedPurchaseCostRwf: number;
  estimatedTransferCostRwf: number;
  netSavingsRwf: number;
  reasonRw: string;
  reasonEn: string;
}

export interface SupplierIntelligenceItem {
  supplierId: string;
  supplierName: string;
  tin: string;
  phone: string;
  totalOrders: number;
  receivedOrders: number;
  draftOrders: number;
  cancelledOrders: number;
  totalSpendRwf: number;
  avgLeadTimeDays: number;
  fulfillmentRatePct: number;
  qualityRating: number;
  priceCompetitivenessPct: number;
  overallScore: number;
  uniqueSkusSupplied: number;
  recommendationRw: string;
  recommendationEn: string;
}

export interface PurchaseRecommendationItem {
  productId: string;
  sku: string;
  productName: string;
  productNameEn: string;
  categoryId: string;
  unit: string;
  currentStock: number;
  dailyVelocity: number;
  daysOfCover: number | null;
  recommendedQty: number;
  moq: number;
  supplierId: string | null;
  supplierName: string;
  supplierLeadTimeDays: number;
  estimatedUnitCostRwf: number;
  estimatedTotalCostRwf: number;
  priority: InventoryAlertPriority;
  includedInBudget: boolean;
  confidence: DataConfidence;
  reasonRw: string;
  reasonEn: string;
}

export interface InventoryIntelligenceSummary {
  totalActiveSkus: number;
  totalStockUnits: number;
  totalStockValueRwf: number;
  stockoutRiskCount: number;
  overstockCount: number;
  overstockValueRwf: number;
  deadStockCount: number;
  deadStockCapitalRwf: number;
  anomalyCount: number;
  expiryRiskCount: number;
  expiryAtRiskValueRwf: number;
  transferOpportunityCount: number;
  transferPotentialSavingsRwf: number;
  recommendedPurchaseSpendRwf: number;
  openAlertsCount: number;
  criticalAlertsCount: number;
  dataSufficiencyStatus: 'sufficient' | 'partial' | 'insufficient';
  observedHistoryDays: number;
  validSalesCount: number;
}

export interface InventoryIntelligenceReport {
  generatedAtIso: string;
  lookbackDays: number;
  branchFilterId: string | null;
  summary: InventoryIntelligenceSummary;
  stockoutPredictions: StockoutPrediction[];
  overstockItems: OverstockItem[];
  deadStockItems: DeadStockItem[];
  anomalies: StockAnomaly[];
  smartAlerts: SmartStockAlert[];
  productPerformance: ProductPerformanceItem[];
  expiryRisks: ExpiryRiskItem[];
  warehouseTransfers: WarehouseTransferRecommendation[];
  supplierIntelligence: SupplierIntelligenceItem[];
  purchaseRecommendations: PurchaseRecommendationItem[];
  existingTransfers: StockTransferRecord[];
}

export interface InventoryIntelligenceInput {
  nowIso?: string;
  lookbackDays?: number;
  branchFilterId?: string | null;
  categoryFilterId?: string | null;
  purchasingBudgetRwf?: number | null;
  deadStockDaysThreshold?: number;
  overstockCoverDaysThreshold?: number;
  branches: Branch[];
  categories: Category[];
  products: Product[];
  allBranchBalances: InventoryBalance[];
  allBranchMovements: StockMovement[];
  allBranchSales: Sale[];
  suppliers: Supplier[];
  allBranchPurchases: Purchase[];
  batches: InventoryBatch[];
  alertRecords: InventoryAlertRecord[];
  transferRecords: StockTransferRecord[];
}

export interface WhatIfScenarioInput {
  salesChangePercent: number;
  supplierDelayDays: number;
  budgetCapRwf: number | null;
  priceChangePercent: number;
  simulatedTransfer?: {
    productId: string;
    fromBranchId: string;
    toBranchId: string;
    quantity: number;
  } | null;
}

export interface WhatIfProductImpact {
  productId: string;
  sku: string;
  productName: string;
  productNameEn: string;
  currentStock: number;
  simulatedStock: number;
  baselineVelocity: number;
  simulatedVelocity: number;
  baselineDaysOfCover: number | null;
  simulatedDaysOfCover: number | null;
  baselineRisk: StockoutRiskLevel;
  simulatedRisk: StockoutRiskLevel;
  recommendedOrderQty: number;
  estimatedOrderCostRwf: number;
  fundedWithinBudget: boolean;
}

export interface WhatIfSimulationResult {
  baselineStockoutRiskCount: number;
  simulatedStockoutRiskCount: number;
  baselineAvgCoverDays: number | null;
  simulatedAvgCoverDays: number | null;
  baselineReorderCostRwf: number;
  simulatedReorderCostRwf: number;
  budgetCapRwf: number | null;
  fundedOrderCostRwf: number;
  budgetShortfallRwf: number;
  projectedMonthlyRevenueBaselineRwf: number;
  projectedMonthlyRevenueSimulatedRwf: number;
  projectedMonthlyProfitBaselineRwf: number;
  projectedMonthlyProfitSimulatedRwf: number;
  transferNote: string | null;
  impacts: WhatIfProductImpact[];
}

const MS_PER_DAY = 86_400_000;

function parseTimeMs(iso: string | null | undefined, fallbackMs: number): number {
  if (!iso) return fallbackMs;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : fallbackMs;
}

function addDaysIso(baseMs: number, days: number): string {
  return new Date(baseMs + Math.max(0, Math.round(days)) * MS_PER_DAY).toISOString();
}

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function priorityRank(p: InventoryAlertPriority): number {
  switch (p) {
    case 'critical':
      return 0;
    case 'high':
      return 1;
    case 'medium':
      return 2;
    case 'low':
      return 3;
  }
}

export function analyzeInventoryIntelligence(
  input: InventoryIntelligenceInput
): InventoryIntelligenceReport {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const nowMs = parseTimeMs(nowIso, Date.now());
  const lookbackDays = Math.max(7, Math.min(180, Math.round(input.lookbackDays ?? 30)));
  const branchFilterId = input.branchFilterId || null;
  const categoryFilterId = input.categoryFilterId || null;
  const deadStockDaysThreshold = Math.max(7, Math.round(input.deadStockDaysThreshold ?? 30));
  const overstockCoverDaysThreshold = Math.max(14, Math.round(input.overstockCoverDaysThreshold ?? 60));

  const windowStartMs = nowMs - lookbackDays * MS_PER_DAY;
  const recent7dStartMs = nowMs - Math.min(7, lookbackDays) * MS_PER_DAY;
  const halfWindowMs = nowMs - (lookbackDays / 2) * MS_PER_DAY;

  const activeBranches = input.branches.filter((b) => b.isActive);
  const branchMap = new Map(input.branches.map((b) => [b.id, b]));
  const activeProducts = input.products.filter(
    (p) => p.isActive && (!categoryFilterId || p.categoryId === categoryFilterId)
  );
  const productMap = new Map(input.products.map((p) => [p.id, p]));

  const validSalesAllBranches = input.allBranchSales.filter((s) => s.status !== 'voided');
  const scopedSales = branchFilterId
    ? validSalesAllBranches.filter((s) => s.branchId === branchFilterId)
    : validSalesAllBranches;
  const scopedBalances = branchFilterId
    ? input.allBranchBalances.filter((b) => b.branchId === branchFilterId)
    : input.allBranchBalances;
  const scopedMovements = branchFilterId
    ? input.allBranchMovements.filter((m) => m.branchId === branchFilterId)
    : input.allBranchMovements;
  const scopedBatches = branchFilterId
    ? input.batches.filter((b) => b.branchId === branchFilterId)
    : input.batches;

  // Store-wide observed history span from sales + movements
  let earliestMs = nowMs;
  for (const s of validSalesAllBranches) {
    const t = parseTimeMs(s.createdAt, nowMs);
    if (t < earliestMs) earliestMs = t;
  }
  for (const m of input.allBranchMovements) {
    const t = parseTimeMs(m.createdAt, nowMs);
    if (t < earliestMs) earliestMs = t;
  }
  const observedHistoryDays = Math.max(0, Math.floor((nowMs - earliestMs) / MS_PER_DAY));
  const effectiveWindowDays = Math.max(1, Math.min(lookbackDays, Math.max(1, observedHistoryDays || 1)));

  // Pre-aggregate sales metrics per product (scoped) and per (branchId, productId)
  interface ProductSaleAgg {
    unitsWindow: number;
    recentUnits7d: number;
    firstHalfUnits: number;
    secondHalfUnits: number;
    revenueWindow: number;
    cogsWindow: number;
    saleEvents: number;
    saleDays: Set<string>;
    dailyBuckets: Map<string, number>;
    lastSaleMs: number | null;
    lastSaleIso: string | null;
  }

  const prodAggMap = new Map<string, ProductSaleAgg>();
  const branchProdUnitsMap = new Map<string, number>();

  const ensureAgg = (productId: string): ProductSaleAgg => {
    let agg = prodAggMap.get(productId);
    if (!agg) {
      agg = {
        unitsWindow: 0,
        recentUnits7d: 0,
        firstHalfUnits: 0,
        secondHalfUnits: 0,
        revenueWindow: 0,
        cogsWindow: 0,
        saleEvents: 0,
        saleDays: new Set<string>(),
        dailyBuckets: new Map<string, number>(),
        lastSaleMs: null,
        lastSaleIso: null,
      };
      prodAggMap.set(productId, agg);
    }
    return agg;
  };

  for (const sale of validSalesAllBranches) {
    const saleMs = parseTimeMs(sale.createdAt, nowMs);
    const dk = dayKey(sale.createdAt);
    for (const item of sale.items) {
      if (saleMs >= windowStartMs && saleMs <= nowMs) {
        const bpKey = `${sale.branchId}__${item.productId}`;
        branchProdUnitsMap.set(bpKey, (branchProdUnitsMap.get(bpKey) ?? 0) + item.quantity);
      }
      if (branchFilterId && sale.branchId !== branchFilterId) continue;

      const agg = ensureAgg(item.productId);
      if (agg.lastSaleMs === null || saleMs > agg.lastSaleMs) {
        agg.lastSaleMs = saleMs;
        agg.lastSaleIso = sale.createdAt;
      }
      if (saleMs >= windowStartMs && saleMs <= nowMs) {
        agg.unitsWindow += item.quantity;
        agg.revenueWindow += item.lineTotal;
        agg.cogsWindow += roundRwf(item.quantity * item.unitCostSnapshot);
        agg.saleEvents += 1;
        agg.saleDays.add(dk);
        agg.dailyBuckets.set(dk, (agg.dailyBuckets.get(dk) ?? 0) + item.quantity);
        if (saleMs >= recent7dStartMs) {
          agg.recentUnits7d += item.quantity;
        }
        if (saleMs >= halfWindowMs) {
          agg.secondHalfUnits += item.quantity;
        } else {
          agg.firstHalfUnits += item.quantity;
        }
      }
    }
  }

  // Track earliest arrival / receipt per product for dead-stock age check
  const earliestArrivalMap = new Map<string, number>();
  for (const mov of scopedMovements) {
    if (mov.quantityDelta > 0) {
      const t = parseTimeMs(mov.createdAt, nowMs);
      const prev = earliestArrivalMap.get(mov.productId);
      if (prev === undefined || t < prev) {
        earliestArrivalMap.set(mov.productId, t);
      }
    }
  }

  // 9. Supplier Intelligence (computed first so product lead times & procurement can use it)
  const activeSuppliers = input.suppliers.filter((s) => s.isActive);
  const supplierSkusMap = new Map<string, Set<string>>();
  const productLastSupplierMap = new Map<string, { supplierId: string; unitCost: number }>();

  const supplierIntelligence: SupplierIntelligenceItem[] = activeSuppliers
    .map((sup) => {
      const supPurchases = input.allBranchPurchases.filter((p) => p.supplierId === sup.id);
      const received = supPurchases.filter((p) => p.status === 'received');
      const drafts = supPurchases.filter((p) => p.status === 'draft');
      const cancelled = supPurchases.filter((p) => p.status === 'cancelled');
      const totalSpendRwf = received.reduce((acc, p) => acc + p.total, 0);

      const skuSet = new Set<string>();
      const leadTimes: number[] = [];
      const priceRatios: number[] = [];

      for (const pur of supPurchases) {
        for (const item of pur.items) {
          skuSet.add(item.productId);
          const prod = productMap.get(item.productId);
          if (prod && prod.unitCost > 0) {
            priceRatios.push(item.unitCost / prod.unitCost);
          }
          if (!productLastSupplierMap.has(item.productId)) {
            productLastSupplierMap.set(item.productId, {
              supplierId: sup.id,
              unitCost: item.unitCost,
            });
          }
        }
        if (pur.status === 'received' && pur.receivedAt) {
          const createdMs = parseTimeMs(pur.createdAt, nowMs);
          const recMs = parseTimeMs(pur.receivedAt, createdMs);
          const days = (recMs - createdMs) / MS_PER_DAY;
          if (days >= 0.05 && days <= 90) {
            leadTimes.push(days);
          }
        }
      }
      supplierSkusMap.set(sup.id, skuSet);

      const avgLeadTimeDays =
        leadTimes.length > 0
          ? Number((leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length).toFixed(1))
          : sup.leadTimeDays ?? 3;

      const decidedCount = received.length + cancelled.length;
      const fulfillmentRatePct =
        decidedCount > 0
          ? Math.round((received.length / decidedCount) * 100)
          : sup.reliabilityScore ?? 85;

      const qualityRating = Math.min(5, Math.max(1, sup.qualityRating ?? 4.3));
      const avgRatio =
        priceRatios.length > 0
          ? priceRatios.reduce((a, b) => a + b, 0) / priceRatios.length
          : 1;
      // 100 = matching baseline cost, >100 = cheaper than baseline, <100 = more expensive
      const priceCompetitivenessPct = Math.max(
        40,
        Math.min(130, Math.round((2 - avgRatio) * 100))
      );

      const leadTimeScore = Math.max(20, Math.min(100, Math.round(100 - (avgLeadTimeDays - 1) * 7)));
      const qualityScore = Math.round((qualityRating / 5) * 100);
      const priceScore = Math.max(0, Math.min(100, priceCompetitivenessPct));

      const overallScore = Math.round(
        fulfillmentRatePct * 0.35 + leadTimeScore * 0.25 + priceScore * 0.25 + qualityScore * 0.15
      );

      let recommendationRw = `Ugemura wizewe ku kigero cya ${overallScore}/100 (amatariki yo gutanga: iminsi ${avgLeadTimeDays}).`;
      let recommendationEn = `Reliable supplier (${overallScore}/100 composite score, avg lead time ${avgLeadTimeDays}d).`;
      if (supPurchases.length === 0) {
        recommendationRw = 'Nta mateka yo kuranguza araboneka; ugerageze itumiza rito mbere yo gutanga isoko rinini.';
        recommendationEn = 'No purchase history recorded yet; run a small test order to benchmark delivery speed.';
      } else if (fulfillmentRatePct < 75) {
        recommendationRw = 'Umubare w’ibyo atanga ku gihe uri hasi; tegura undi mugemura wunganira.';
        recommendationEn = 'Fulfillment reliability is below 75%; maintain a backup supplier for critical SKUs.';
      } else if (overallScore >= 85) {
        recommendationRw = 'Ugemura wa mbere watoranywa ku bicuruzwa byihuta kubera ibiciro n’umuvuduko.';
        recommendationEn = 'Top-ranked supplier for priority replenishment based on delivery speed and cost.';
      }

      return {
        supplierId: sup.id,
        supplierName: sup.name,
        tin: sup.tin,
        phone: sup.phone,
        totalOrders: supPurchases.length,
        receivedOrders: received.length,
        draftOrders: drafts.length,
        cancelledOrders: cancelled.length,
        totalSpendRwf,
        avgLeadTimeDays,
        fulfillmentRatePct,
        qualityRating,
        priceCompetitivenessPct,
        overallScore,
        uniqueSkusSupplied: skuSet.size,
        recommendationRw,
        recommendationEn,
      };
    })
    .sort((a, b) => b.overallScore - a.overallScore);

  const supplierIntelMap = new Map(supplierIntelligence.map((s) => [s.supplierId, s]));

  // Balance map per product (scoped)
  const productStockMap = new Map<string, number>();
  for (const p of activeProducts) {
    const qty = scopedBalances
      .filter((b) => b.productId === p.id)
      .reduce((acc, b) => acc + b.quantity, 0);
    productStockMap.set(p.id, qty);
  }

  // 1. Stockout Predictions + 2. Overstock + 3. Dead Stock + 6. Product Performance
  const stockoutPredictions: StockoutPrediction[] = [];
  const overstockItems: OverstockItem[] = [];
  const deadStockItems: DeadStockItem[] = [];
  const productPerformance: ProductPerformanceItem[] = [];

  for (const product of activeProducts) {
    const currentStock = productStockMap.get(product.id) ?? 0;
    const agg = ensureAgg(product.id);

    const preferredSupId =
      product.preferredSupplierId ?? productLastSupplierMap.get(product.id)?.supplierId ?? null;
    const supIntel = preferredSupId ? supplierIntelMap.get(preferredSupId) : undefined;
    const leadTimeDays = product.leadTimeDays ?? supIntel?.avgLeadTimeDays ?? 3;

    // Determine confidence honestly
    let confidence: DataConfidence = 'insufficient_data';
    if (agg.saleEvents >= 3 && observedHistoryDays >= 14) {
      confidence = 'high';
    } else if (agg.saleEvents >= 2 && (observedHistoryDays >= 3 || agg.saleDays.size >= 2)) {
      confidence = 'medium';
    }

    // Blended daily velocity: 60% full window, 40% recent 7d
    const windowVelocity = agg.unitsWindow / effectiveWindowDays;
    const recentDaysDiv = Math.max(1, Math.min(7, effectiveWindowDays));
    const recentVelocity = agg.recentUnits7d / recentDaysDiv;
    const dailyVelocity =
      agg.unitsWindow > 0 ? Number((windowVelocity * 0.6 + recentVelocity * 0.4).toFixed(2)) : 0;

    const safetyStockUnits = Math.max(
      product.reorderLevel,
      Math.ceil(dailyVelocity * (product.safetyStockDays ?? 4))
    );
    const reorderPointUnits = Math.ceil(dailyVelocity * leadTimeDays) + safetyStockUnits;
    const daysOfCover =
      dailyVelocity > 0 ? Number((Math.max(0, currentStock) / dailyVelocity).toFixed(1)) : null;

    let riskLevel: StockoutRiskLevel = 'healthy';
    if (currentStock <= 0) {
      riskLevel = 'out_of_stock';
    } else if (confidence === 'insufficient_data') {
      riskLevel = currentStock <= product.reorderLevel ? 'warning' : 'insufficient_data';
    } else if (daysOfCover !== null && daysOfCover <= leadTimeDays) {
      riskLevel = 'critical';
    } else if (
      (daysOfCover !== null && daysOfCover <= leadTimeDays + 7) ||
      currentStock <= reorderPointUnits
    ) {
      riskLevel = 'warning';
    }

    const predictedStockoutDateIso =
      currentStock <= 0
        ? nowIso
        : confidence !== 'insufficient_data' && daysOfCover !== null
          ? addDaysIso(nowMs, daysOfCover)
          : null;

    let explanationRw = '';
    let explanationEn = '';
    if (currentStock <= 0) {
      explanationRw = `Ububiko bwarashize (0 ${product.unit}). Hakenewe gutumiza ako kanya.`;
      explanationEn = `Out of stock (0 ${product.unit}). Immediate replenishment required.`;
    } else if (confidence === 'insufficient_data') {
      explanationRw = `Amakuru y’igurisha ntahagije (${agg.saleEvents} inshuro). Hakenewe byibura igurisha 2 mu minsi 3+ kugira ngo igihe cyo gushira kigenwe neza.`;
      explanationEn = `Insufficient sales history (${agg.saleEvents} sale events). Need at least 2 sales over 3+ days for reliable stockout date forecasting.`;
    } else if (riskLevel === 'critical') {
      explanationRw = `Hasigaye iminsi ${daysOfCover} yo kugurisha (${dailyVelocity}/umunsi), ari munsi y’iminsi ${leadTimeDays} ugemura afata.`;
      explanationEn = `Only ${daysOfCover} days of cover at ${dailyVelocity}/day velocity, below the ${leadTimeDays}-day supplier lead time.`;
    } else if (riskLevel === 'warning') {
      explanationRw = `Hasigaye ibicuruzwa ${currentStock} ${product.unit} (munsi y’urugero rwo gutumiza rwa ${reorderPointUnits}).`;
      explanationEn = `On-hand stock (${currentStock} ${product.unit}) is near/below reorder point (${reorderPointUnits}) with ${daysOfCover}d cover.`;
    } else {
      explanationRw = `Ububiko burahagije (${daysOfCover} iminsi y’ububiko ku muvuduko wa ${dailyVelocity}/umunsi).`;
      explanationEn = `Stock cover is healthy at ${daysOfCover} days (${dailyVelocity}/day velocity).`;
    }

    stockoutPredictions.push({
      productId: product.id,
      sku: product.sku,
      productName: product.nameRw,
      productNameEn: product.name,
      categoryId: product.categoryId,
      unit: product.unit,
      currentStock,
      reorderLevel: product.reorderLevel,
      dailyVelocity,
      unitsSoldWindow: agg.unitsWindow,
      recentUnits7d: agg.recentUnits7d,
      leadTimeDays,
      safetyStockUnits,
      reorderPointUnits,
      daysOfCover,
      predictedStockoutDateIso,
      riskLevel,
      confidence,
      saleEventsCount: agg.saleEvents,
      historyDaysSpan: observedHistoryDays,
      explanationRw,
      explanationEn,
    });

    // 2. Overstock Detection
    const targetCover = product.targetCoverDays ?? overstockCoverDaysThreshold;
    const recommendedMaxUnits =
      dailyVelocity > 0 && confidence !== 'insufficient_data'
        ? Math.max(product.reorderLevel * 2, Math.ceil(dailyVelocity * targetCover))
        : Math.max(product.reorderLevel * 5, 45);

    const hasEnoughAgeForNoVelocityOverstock = observedHistoryDays >= 14;
    if (
      currentStock > recommendedMaxUnits &&
      ((dailyVelocity > 0 && confidence !== 'insufficient_data') || hasEnoughAgeForNoVelocityOverstock)
    ) {
      const excessUnits = currentStock - recommendedMaxUnits;
      const excessValueRwf = roundRwf(excessUnits * product.unitCost);
      overstockItems.push({
        productId: product.id,
        sku: product.sku,
        productName: product.nameRw,
        productNameEn: product.name,
        categoryId: product.categoryId,
        unit: product.unit,
        currentStock,
        recommendedMaxUnits,
        excessUnits,
        daysOfCover,
        excessValueRwf,
        dailyVelocity,
        recommendationRw:
          dailyVelocity > 0
            ? `Hagarika gutumiza kugeza ibigera kuri ${excessUnits} ${product.unit} birenga bigurishijwe cyangwa wohereze mu rindi shami.`
            : `Nta gurisha ryihuta rihari; gabanya itumiza wamamaze cyangwa wohereze ${excessUnits} ${product.unit} aho bikenewe.`,
        recommendationEn:
          dailyVelocity > 0
            ? `Pause reorders and promote/transfer ${excessUnits} excess ${product.unit} (~${daysOfCover}d cover vs ${targetCover}d target).`
            : `Slow demand relative to stock (${currentStock} vs ${recommendedMaxUnits} max); bundle or rebalance across branches.`,
      });
    }

    // 3. Dead Stock Detection
    if (currentStock > 0) {
      const arrivalMs = earliestArrivalMap.get(product.id) ?? earliestMs;
      const stockAgeDays = Math.max(0, Math.floor((nowMs - arrivalMs) / MS_PER_DAY));
      const daysSinceLastSale =
        agg.lastSaleMs !== null
          ? Math.max(0, Math.floor((nowMs - agg.lastSaleMs) / MS_PER_DAY))
          : stockAgeDays;

      const isDeadByTime = daysSinceLastSale >= deadStockDaysThreshold;
      const isUltraSlow =
        stockAgeDays >= deadStockDaysThreshold &&
        agg.unitsWindow <= 1 &&
        currentStock > Math.max(3, product.reorderLevel);

      if (isDeadByTime || isUltraSlow) {
        const tiedUpCapitalRwf = roundRwf(currentStock * product.unitCost);
        const potentialRetailValueRwf = roundRwf(currentStock * product.sellingPrice);
        deadStockItems.push({
          productId: product.id,
          sku: product.sku,
          productName: product.nameRw,
          productNameEn: product.name,
          categoryId: product.categoryId,
          unit: product.unit,
          currentStock,
          daysSinceLastSale,
          lastSaleAtIso: agg.lastSaleIso,
          tiedUpCapitalRwf,
          potentialRetailValueRwf,
          unitsSoldWindow: agg.unitsWindow,
          recommendationRw: `Imari ya ${tiedUpCapitalRwf.toLocaleString()} RWF ifungiwe mu bubiko imaze iminsi ${daysSinceLastSale} itagurwa; shyiraho igabanyirizwa cyangwa uhuze n’ibindi.`,
          recommendationEn: `${tiedUpCapitalRwf.toLocaleString()} RWF tied up with ${daysSinceLastSale} days since last sale; run clearance discount or bundle promotion.`,
        });
      }
    }

    // 6. Product Performance Intelligence
    const revenueRwf = roundRwf(agg.revenueWindow);
    const cogsRwf = roundRwf(agg.cogsWindow);
    const grossProfitRwf = revenueRwf - cogsRwf;
    const marginPct = revenueRwf > 0 ? Math.round((grossProfitRwf / revenueRwf) * 100) : 0;
    const growthPct =
      agg.firstHalfUnits > 0
        ? Math.round(((agg.secondHalfUnits - agg.firstHalfUnits) / agg.firstHalfUnits) * 100)
        : null;

    // Daily coefficient of variation for seasonal/spiky detection
    const dailyValues = Array.from(agg.dailyBuckets.values());
    let cv = 0;
    if (dailyValues.length >= 4) {
      const mean = dailyValues.reduce((a, b) => a + b, 0) / dailyValues.length;
      if (mean > 0) {
        const variance =
          dailyValues.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / dailyValues.length;
        cv = Math.sqrt(variance) / mean;
      }
    }

    let classification: PerformanceClass = 'insufficient_data';
    let reasonRw = 'Amakuru y’igurisha ntahagije kugira ngo isesengura ryuzuye rikorwe.';
    let reasonEn = 'Insufficient historical sales transactions to classify reliably.';

    if (confidence !== 'insufficient_data' && agg.unitsWindow > 0) {
      if (growthPct !== null && growthPct <= -25) {
        classification = 'declining';
        reasonRw = `Igurisha ryagabanutseho ${Math.abs(growthPct)}% ugereranyije n’igice cya mbere cy’igihe.`;
        reasonEn = `Sales volume declined ${Math.abs(growthPct)}% in the second half of the ${lookbackDays}d period.`;
      } else if (dailyValues.length >= 4 && cv >= 0.85) {
        classification = 'seasonal';
        reasonRw = `Igurisha rihindagurika cyane ku minsi imwe n’imwe (CV ${cv.toFixed(2)}).`;
        reasonEn = `Spiky/seasonal demand pattern detected across active days (CV ${cv.toFixed(2)}).`;
      } else if (grossProfitRwf > 0 && marginPct >= 25 && dailyVelocity >= 0.5) {
        classification = 'high_performing';
        reasonRw = `Inyungu iri hejuru (${marginPct}%) hamwe n’umuvuduko mwiza (${dailyVelocity}/umunsi).`;
        reasonEn = `Strong gross margin (${marginPct}%) combined with steady daily demand (${dailyVelocity}/day).`;
      } else if (dailyVelocity >= 1) {
        classification = 'fast_moving';
        reasonRw = `Bigurishwa vuba cyane (${dailyVelocity} ku munsi; ${agg.unitsWindow} byose).`;
        reasonEn = `High turnover rate at ${dailyVelocity} units/day (${agg.unitsWindow} total sold).`;
      } else {
        classification = 'slow_moving';
        reasonRw = `Umuvuduko wo kugurisha uri hasi (${dailyVelocity}/umunsi).`;
        reasonEn = `Low turnover rate (${dailyVelocity} units/day over ${lookbackDays} days).`;
      }
    } else if (observedHistoryDays >= 14 && agg.unitsWindow === 0) {
      classification = 'slow_moving';
      reasonRw = `Nta gicuruzwa cyagurishijwe mu minsi ${lookbackDays} ishize.`;
      reasonEn = `Zero sales recorded over the last ${lookbackDays} days.`;
    }

    productPerformance.push({
      productId: product.id,
      sku: product.sku,
      productName: product.nameRw,
      productNameEn: product.name,
      categoryId: product.categoryId,
      classification,
      unitsSold: agg.unitsWindow,
      revenueRwf,
      cogsRwf,
      grossProfitRwf,
      marginPct,
      growthPct,
      dailyVelocity,
      currentStock,
      confidence,
      reasonRw,
      reasonEn,
    });
  }

  // Sort predictions by urgency
  const riskOrder: Record<StockoutRiskLevel, number> = {
    out_of_stock: 0,
    critical: 1,
    warning: 2,
    healthy: 3,
    insufficient_data: 4,
  };
  stockoutPredictions.sort((a, b) => {
    const d = riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
    if (d !== 0) return d;
    return (a.daysOfCover ?? 9999) - (b.daysOfCover ?? 9999);
  });
  overstockItems.sort((a, b) => b.excessValueRwf - a.excessValueRwf);
  deadStockItems.sort((a, b) => b.tiedUpCapitalRwf - a.tiedUpCapitalRwf);
  productPerformance.sort((a, b) => b.revenueRwf - a.revenueRwf);

  // 4. Stock Movement Anomaly Detection
  const anomalies: StockAnomaly[] = [];
  const negativeAdjCountByProduct = new Map<string, number>();

  for (const mov of scopedMovements) {
    if (categoryFilterId) {
      const prod = productMap.get(mov.productId);
      if (prod && prod.categoryId !== categoryFilterId) continue;
    }
    const movMs = parseTimeMs(mov.createdAt, nowMs);
    if (movMs < windowStartMs) continue;

    const branchName = branchMap.get(mov.branchId)?.name ?? mov.branchId;
    const prevBalance = Math.max(1, mov.balanceAfter - mov.quantityDelta);
    const absDelta = Math.abs(mov.quantityDelta);
    const impactRwf = roundRwf(absDelta * mov.unitCostSnapshot);

    if (mov.movementType === 'damage' && (absDelta >= 3 || impactRwf >= 10000)) {
      anomalies.push({
        id: `anom_dmg_${mov.id}`,
        anomalyType: 'unexpected_loss',
        severity: impactRwf >= 40000 || absDelta >= 10 ? 'critical' : 'high',
        productId: mov.productId,
        productName: mov.productName,
        branchId: mov.branchId,
        branchName,
        detectedAtIso: mov.createdAt,
        quantityDelta: mov.quantityDelta,
        impactRwf,
        actorName: mov.actorName,
        titleRw: `Igihombo gikabije cy’ibyangiritse: ${mov.productName}`,
        titleEn: `Unexpected damage loss: ${mov.productName}`,
        explanationRw: `Habaruwe ibyangiritse bingana na ${absDelta} (${impactRwf.toLocaleString()} RWF) byakozwe na ${mov.actorName}.`,
        explanationEn: `Recorded ${absDelta} damaged units (${impactRwf.toLocaleString()} RWF) logged by ${mov.actorName}.`,
        investigationReasonRw: `Impamvu: "${mov.reason}". Ibi bihwanye na ${Math.round((absDelta / prevBalance) * 100)}% by’ububiko bwari buhari.`,
        investigationReasonEn: `Reason: "${mov.reason}". Represents ${Math.round((absDelta / prevBalance) * 100)}% of branch balance before adjustment.`,
      });
    } else if (mov.movementType === 'adjustment' && mov.quantityDelta < 0) {
      negativeAdjCountByProduct.set(
        mov.productId,
        (negativeAdjCountByProduct.get(mov.productId) ?? 0) + 1
      );
      const pctDrop = absDelta / prevBalance;
      if (absDelta >= 5 || pctDrop >= 0.2 || impactRwf >= 20000) {
        anomalies.push({
          id: `anom_adj_${mov.id}`,
          anomalyType: 'suspicious_adjustment',
          severity: pctDrop >= 0.35 || impactRwf >= 50000 ? 'critical' : 'high',
          productId: mov.productId,
          productName: mov.productName,
          branchId: mov.branchId,
          branchName,
          detectedAtIso: mov.createdAt,
          quantityDelta: mov.quantityDelta,
          impactRwf,
          actorName: mov.actorName,
          titleRw: `Igabanyuka ridasanzwe ry’ububiko: ${mov.productName}`,
          titleEn: `Suspicious negative stock adjustment: ${mov.productName}`,
          explanationRw: `Ububiko bwagabanyijweho ${absDelta} (-${Math.round(pctDrop * 100)}%) na ${mov.actorName}.`,
          explanationEn: `Manual downward adjustment of ${absDelta} units (-${Math.round(pctDrop * 100)}%) by ${mov.actorName}.`,
          investigationReasonRw: `Impamvu yanditswe: "${mov.reason}". Genzura inyandiko yo kubara ububiko.`,
          investigationReasonEn: `Logged reason: "${mov.reason}". Verify against signed physical stock-count sheet.`,
        });
      }
    }
  }

  // Abnormal returns / voids per SKU
  const returnStatsByProd = new Map<string, { returnedUnits: number; impactRwf: number; lastIso: string; actor: string; branchId: string; name: string }>();
  for (const mov of scopedMovements) {
    if (mov.movementType === 'sale_return' && parseTimeMs(mov.createdAt, nowMs) >= windowStartMs) {
      const existing = returnStatsByProd.get(mov.productId) ?? {
        returnedUnits: 0,
        impactRwf: 0,
        lastIso: mov.createdAt,
        actor: mov.actorName,
        branchId: mov.branchId,
        name: mov.productName,
      };
      existing.returnedUnits += Math.abs(mov.quantityDelta);
      existing.impactRwf += roundRwf(Math.abs(mov.quantityDelta) * mov.unitCostSnapshot);
      returnStatsByProd.set(mov.productId, existing);
    }
  }
  for (const [productId, stat] of returnStatsByProd.entries()) {
    const sold = prodAggMap.get(productId)?.unitsWindow ?? 0;
    const returnRate = sold > 0 ? stat.returnedUnits / (sold + stat.returnedUnits) : 1;
    if (stat.returnedUnits >= 2 && returnRate >= 0.2) {
      anomalies.push({
        id: `anom_ret_${productId}`,
        anomalyType: 'abnormal_returns',
        severity: returnRate >= 0.4 ? 'high' : 'medium',
        productId,
        productName: stat.name,
        branchId: stat.branchId,
        branchName: branchMap.get(stat.branchId)?.name ?? stat.branchId,
        detectedAtIso: stat.lastIso,
        quantityDelta: stat.returnedUnits,
        impactRwf: stat.impactRwf,
        actorName: stat.actor,
        titleRw: `Isubizwa ridasanzwe ry’ibicuruzwa: ${stat.name}`,
        titleEn: `Abnormal return/void rate: ${stat.name}`,
        explanationRw: `Ibicuruzwa ${stat.returnedUnits} byarasubijwe (${Math.round(returnRate * 100)}% ugereranyije n’ibyagurishijwe).`,
        explanationEn: `${stat.returnedUnits} units returned/voided (${Math.round(returnRate * 100)}% of total volume).`,
        investigationReasonRw: `Genzura ireme ry’igicuruzwa cyangwa impamvu abakashiye basubiza fagitire.`,
        investigationReasonEn: `Investigate product quality complaints or cashier void/refund patterns.`,
      });
    }
  }

  // Daily sales spike detection (mean + 2.5 * stdDev)
  for (const pred of stockoutPredictions) {
    const agg = prodAggMap.get(pred.productId);
    if (!agg || agg.dailyBuckets.size < 4) continue;
    const entries = Array.from(agg.dailyBuckets.entries());
    const vals = entries.map(([, v]) => v);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const std = Math.sqrt(vals.reduce((a, v) => a + Math.pow(v - mean, 2), 0) / vals.length);
    for (const [dateStr, qty] of entries) {
      if (qty >= Math.max(6, mean * 2.5) && (std === 0 || qty > mean + 2.5 * std)) {
        const prod = productMap.get(pred.productId);
        anomalies.push({
          id: `anom_spike_${pred.productId}_${dateStr}`,
          anomalyType: 'sales_spike',
          severity: 'medium',
          productId: pred.productId,
          productName: pred.productName,
          branchId: branchFilterId ?? activeBranches[0]?.id ?? '',
          branchName: branchFilterId
            ? branchMap.get(branchFilterId)?.name ?? branchFilterId
            : 'All Branches',
          detectedAtIso: `${dateStr}T12:00:00.000Z`,
          quantityDelta: -qty,
          impactRwf: roundRwf(qty * (prod?.sellingPrice ?? 0)),
          actorName: 'POS Velocity Monitor',
          titleRw: `Izamuka ridasanzwe ry’igurisha: ${pred.productName}`,
          titleEn: `Unusual sales spike: ${pred.productName}`,
          explanationRw: `Ku wa ${dateStr} hagurishijwe ${qty} ${pred.unit} ugereranyije n’ikigereranyo cya ${mean.toFixed(1)}/umunsi.`,
          explanationEn: `Sold ${qty} ${pred.unit} on ${dateStr} vs ${mean.toFixed(1)}/day baseline average.`,
          investigationReasonRw: `Emeza ko atari igurisha rya B2B ridasanzwe cyangwa kwibeshya ku mubare muri POS.`,
          investigationReasonEn: `Confirm whether driven by bulk B2B demand or cashier quantity entry error; adjust reorder target if sustained.`,
        });
      }
    }
  }

  anomalies.sort((a, b) => {
    const p = priorityRank(a.severity) - priorityRank(b.severity);
    if (p !== 0) return p;
    return parseTimeMs(b.detectedAtIso, 0) - parseTimeMs(a.detectedAtIso, 0);
  });

  // 7. Expiry Risk Prediction & FIFO / FEFO
  const predMap = new Map(stockoutPredictions.map((p) => [p.productId, p]));
  const batchesByProduct = new Map<string, InventoryBatch[]>();
  for (const batch of scopedBatches) {
    if (categoryFilterId) {
      const p = productMap.get(batch.productId);
      if (p && p.categoryId !== categoryFilterId) continue;
    }
    if (batch.status === 'disposed' || batch.status === 'exhausted' || batch.quantityRemaining <= 0) {
      continue;
    }
    const arr = batchesByProduct.get(batch.productId) ?? [];
    arr.push(batch);
    batchesByProduct.set(batch.productId, arr);
  }

  const expiryRisks: ExpiryRiskItem[] = [];
  for (const [productId, list] of batchesByProduct.entries()) {
    const product = productMap.get(productId);
    if (!product) continue;
    const pred = predMap.get(productId);
    const dailyVelocity = pred?.dailyVelocity ?? 0;

    const fifoSorted = [...list].sort(
      (a, b) => parseTimeMs(a.receivedAtIso, nowMs) - parseTimeMs(b.receivedAtIso, nowMs)
    );
    const fefoSorted = [...list].sort((a, b) => {
      if (!a.expiryDateIso && !b.expiryDateIso) {
        return parseTimeMs(a.receivedAtIso, nowMs) - parseTimeMs(b.receivedAtIso, nowMs);
      }
      if (!a.expiryDateIso) return 1;
      if (!b.expiryDateIso) return -1;
      return parseTimeMs(a.expiryDateIso, nowMs) - parseTimeMs(b.expiryDateIso, nowMs);
    });

    const fifoRankMap = new Map(fifoSorted.map((b, i) => [b.id, i + 1]));
    const fefoRankMap = new Map(fefoSorted.map((b, i) => [b.id, i + 1]));
    const policy = product.fifoFefoPolicy ?? (list.some((b) => b.expiryDateIso) ? 'fefo' : 'fifo');

    for (const batch of fefoSorted) {
      const daysToExpiry = batch.expiryDateIso
        ? Math.ceil((parseTimeMs(batch.expiryDateIso, nowMs) - nowMs) / MS_PER_DAY)
        : null;
      const projectedSoldBeforeExpiry =
        daysToExpiry !== null && daysToExpiry > 0
          ? Math.floor(dailyVelocity * daysToExpiry)
          : 0;
      const atRiskExpiringUnits =
        daysToExpiry === null
          ? 0
          : daysToExpiry <= 0
            ? batch.quantityRemaining
            : Math.max(0, batch.quantityRemaining - projectedSoldBeforeExpiry);
      const atRiskValueRwf = roundRwf(atRiskExpiringUnits * batch.unitCost);

      let riskLevel: ExpiryRiskLevel = 'healthy';
      if (daysToExpiry !== null) {
        if (daysToExpiry <= 0 || batch.status === 'expired') {
          riskLevel = 'expired';
        } else if (daysToExpiry <= 7 || (daysToExpiry <= 14 && atRiskExpiringUnits > 0)) {
          riskLevel = 'critical';
        } else if (daysToExpiry <= 21 || (daysToExpiry <= 45 && atRiskExpiringUnits > 0)) {
          riskLevel = 'high';
        } else if (daysToExpiry <= 45) {
          riskLevel = 'medium';
        }
      }

      let recommendationRw = `Kurikiza ${policy.toUpperCase()} usohore ibicuruzwa ku murongo (#${policy === 'fefo' ? fefoRankMap.get(batch.id) : fifoRankMap.get(batch.id)}).`;
      let recommendationEn = `Dispatch via ${policy.toUpperCase()} priority (#${policy === 'fefo' ? fefoRankMap.get(batch.id) : fifoRankMap.get(batch.id)} in queue).`;

      if (riskLevel === 'expired') {
        recommendationRw = `Iyi loti yararengeje igihe! Hagarika kugurisha, wemeze kuyikura mu bubiko (Dispose).`;
        recommendationEn = `Batch is expired. Quarantine immediately and log authorized batch disposal.`;
      } else if (riskLevel === 'critical' || riskLevel === 'high') {
        recommendationRw = `Ibipimo ${atRiskExpiringUnits} bishobora kurangira bitaragurishwa mu minsi ${daysToExpiry}. Shyira imbere mu isoko (FEFO) ugabanye igiciro.`;
        recommendationEn = `${atRiskExpiringUnits} units projected unsold before expiry in ${daysToExpiry}d. Prioritize FEFO sale and apply promotional markdown.`;
      }

      expiryRisks.push({
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        productId: product.id,
        sku: product.sku,
        productName: product.nameRw,
        productNameEn: product.name,
        branchId: batch.branchId,
        branchName: branchMap.get(batch.branchId)?.name ?? batch.branchId,
        quantityRemaining: batch.quantityRemaining,
        unitCost: batch.unitCost,
        receivedAtIso: batch.receivedAtIso,
        expiryDateIso: batch.expiryDateIso,
        daysToExpiry,
        dailyVelocity,
        projectedSoldBeforeExpiry,
        atRiskExpiringUnits,
        atRiskValueRwf,
        policy,
        fifoRank: fifoRankMap.get(batch.id) ?? 1,
        fefoRank: fefoRankMap.get(batch.id) ?? 1,
        riskLevel,
        recommendationRw,
        recommendationEn,
      });
    }
  }
  const expiryOrder: Record<ExpiryRiskLevel, number> = {
    expired: 0,
    critical: 1,
    high: 2,
    medium: 3,
    healthy: 4,
  };
  expiryRisks.sort((a, b) => {
    const d = expiryOrder[a.riskLevel] - expiryOrder[b.riskLevel];
    if (d !== 0) return d;
    return (a.daysToExpiry ?? 9999) - (b.daysToExpiry ?? 9999);
  });

  // 8. Intelligent Multi-Warehouse Optimization (always evaluates across all active branches)
  const warehouseTransfers: WarehouseTransferRecommendation[] = [];
  if (activeBranches.length >= 2) {
    for (const product of activeProducts) {
      interface BranchNode {
        branch: Branch;
        stock: number;
        velocity: number;
        surplus: number;
        deficit: number;
      }
      const nodes: BranchNode[] = activeBranches.map((br) => {
        const stock = input.allBranchBalances
          .filter((b) => b.branchId === br.id && b.productId === product.id)
          .reduce((acc, b) => acc + b.quantity, 0);
        const branchUnitsSold = branchProdUnitsMap.get(`${br.id}__${product.id}`) ?? 0;
        const velocity = branchUnitsSold > 0 ? branchUnitsSold / effectiveWindowDays : 0;

        const neededFor14Days = Math.max(product.reorderLevel, Math.ceil(velocity * 14));
        const safeRetainThreshold = Math.max(
          Math.ceil(product.reorderLevel * 1.5),
          Math.ceil(velocity * 25)
        );
        const deficit = Math.max(0, neededFor14Days - stock);
        const surplus = Math.max(0, stock - safeRetainThreshold);
        return { branch: br, stock, velocity, surplus, deficit };
      });

      const donors = nodes.filter((n) => n.surplus >= 2).sort((a, b) => b.surplus - a.surplus);
      const receivers = nodes.filter((n) => n.deficit >= 1).sort((a, b) => b.deficit - a.deficit);

      for (const rec of receivers) {
        let remainingDeficit = rec.deficit;
        for (const don of donors) {
          if (remainingDeficit <= 0 || don.branch.id === rec.branch.id || don.surplus <= 0) continue;
          const qty = Math.min(don.surplus, remainingDeficit);
          if (qty < 1) continue;

          const avoidedPurchaseCostRwf = roundRwf(qty * product.unitCost);
          // Transfer logistics cost model: 2,500 RWF dispatch fee + 5% handling/transport
          const estimatedTransferCostRwf = roundRwf(2500 + avoidedPurchaseCostRwf * 0.05);
          const netSavingsRwf = avoidedPurchaseCostRwf - estimatedTransferCostRwf;

          if (netSavingsRwf > 0) {
            warehouseTransfers.push({
              key: `trf_${product.id}_${don.branch.id}_${rec.branch.id}`,
              productId: product.id,
              sku: product.sku,
              productName: product.nameRw,
              productNameEn: product.name,
              fromBranchId: don.branch.id,
              fromBranchName: don.branch.name,
              toBranchId: rec.branch.id,
              toBranchName: rec.branch.name,
              fromBranchStock: don.stock,
              toBranchStock: rec.stock,
              recommendedQty: qty,
              unitCost: product.unitCost,
              avoidedPurchaseCostRwf,
              estimatedTransferCostRwf,
              netSavingsRwf,
              reasonRw: `${don.branch.name} ifite ibirenga (${don.stock}), mu gihe ${rec.branch.name} isigaranye ${rec.stock}. Kwimura ${qty} bizigama ${netSavingsRwf.toLocaleString()} RWF ugereranyije no kurangura bishya.`,
              reasonEn: `${don.branch.name} holds surplus stock (${don.stock}) while ${rec.branch.name} is low (${rec.stock}). Transferring ${qty} saves ${netSavingsRwf.toLocaleString()} RWF vs new procurement.`,
            });
            don.surplus -= qty;
            remainingDeficit -= qty;
          }
        }
      }
    }
  }
  warehouseTransfers.sort((a, b) => b.netSavingsRwf - a.netSavingsRwf);

  // 10. Predictive Purchasing Optimization
  const rawPurchases: Array<Omit<PurchaseRecommendationItem, 'includedInBudget'>> = [];
  for (const pred of stockoutPredictions) {
    const product = productMap.get(pred.productId);
    if (!product) continue;

    // Only recommend purchase if stock <= reorderPointUnits OR out_of_stock/critical/warning
    const needsReorder =
      pred.riskLevel === 'out_of_stock' ||
      pred.riskLevel === 'critical' ||
      pred.riskLevel === 'warning' ||
      pred.currentStock <= pred.reorderPointUnits;

    if (!needsReorder) continue;

    const targetStock = Math.max(
      product.reorderLevel * 2,
      Math.ceil(pred.dailyVelocity * 30) + pred.safetyStockUnits
    );
    const rawNeeded = Math.max(1, targetStock - Math.max(0, pred.currentStock));

    // Resolve supplier
    const preferredSupId =
      product.preferredSupplierId ??
      productLastSupplierMap.get(product.id)?.supplierId ??
      supplierIntelligence[0]?.supplierId ??
      null;
    const supIntel = preferredSupId ? supplierIntelMap.get(preferredSupId) : undefined;
    const supObj = preferredSupId ? activeSuppliers.find((s) => s.id === preferredSupId) : undefined;

    const moq = Math.max(1, product.moq ?? supObj?.moqDefault ?? 1);
    const recommendedQty = Math.max(moq, rawNeeded);
    const estimatedUnitCostRwf = product.unitCost;
    const estimatedTotalCostRwf = roundRwf(recommendedQty * estimatedUnitCostRwf);

    let priority: InventoryAlertPriority = 'medium';
    if (pred.riskLevel === 'out_of_stock' || pred.riskLevel === 'critical') {
      priority = 'critical';
    } else if (pred.riskLevel === 'warning') {
      priority = 'high';
    } else {
      priority = 'low';
    }

    rawPurchases.push({
      productId: product.id,
      sku: product.sku,
      productName: product.nameRw,
      productNameEn: product.name,
      categoryId: product.categoryId,
      unit: product.unit,
      currentStock: pred.currentStock,
      dailyVelocity: pred.dailyVelocity,
      daysOfCover: pred.daysOfCover,
      recommendedQty,
      moq,
      supplierId: preferredSupId,
      supplierName: supIntel?.supplierName ?? 'Select Supplier',
      supplierLeadTimeDays: supIntel?.avgLeadTimeDays ?? pred.leadTimeDays,
      estimatedUnitCostRwf,
      estimatedTotalCostRwf,
      priority,
      confidence: pred.confidence,
      reasonRw: `Igihe cyo gutanga ni iminsi ${supIntel?.avgLeadTimeDays ?? pred.leadTimeDays}, MOQ: ${moq}. Umuvuduko: ${pred.dailyVelocity}/umunsi; bizahaza iminsi 30.`,
      reasonEn: `Targets 30d demand cover at ${pred.dailyVelocity}/day (lead time ${supIntel?.avgLeadTimeDays ?? pred.leadTimeDays}d, MOQ ${moq}).`,
    });
  }

  rawPurchases.sort((a, b) => {
    const p = priorityRank(a.priority) - priorityRank(b.priority);
    if (p !== 0) return p;
    return (a.daysOfCover ?? 9999) - (b.daysOfCover ?? 9999);
  });

  let remainingBudget =
    input.purchasingBudgetRwf !== null &&
    input.purchasingBudgetRwf !== undefined &&
    Number.isFinite(input.purchasingBudgetRwf) &&
    input.purchasingBudgetRwf >= 0
      ? input.purchasingBudgetRwf
      : Number.POSITIVE_INFINITY;

  const purchaseRecommendations: PurchaseRecommendationItem[] = rawPurchases.map((rec) => {
    const fits = rec.estimatedTotalCostRwf <= remainingBudget;
    if (fits && Number.isFinite(remainingBudget)) {
      remainingBudget -= rec.estimatedTotalCostRwf;
    }
    return {
      ...rec,
      includedInBudget: fits,
    };
  });

  // 5. Smart Stock Alerts Synthesizer (merged with persisted InventoryAlertRecord lifecycle)
  const alertRecordMap = new Map(input.alertRecords.map((a) => [a.alertKey, a]));
  const smartAlerts: SmartStockAlert[] = [];

  const pushAlert = (entry: Omit<SmartStockAlert, 'status' | 'actionNotes' | 'actorName' | 'updatedAt'>) => {
    const persisted = alertRecordMap.get(entry.alertKey);
    smartAlerts.push({
      ...entry,
      status: persisted?.status ?? 'open',
      actionNotes: persisted?.actionNotes ?? '',
      actorName: persisted?.actorName ?? '',
      updatedAt: persisted?.updatedAt ?? null,
    });
  };

  for (const pred of stockoutPredictions) {
    if (pred.riskLevel === 'out_of_stock' || pred.riskLevel === 'critical') {
      pushAlert({
        alertKey: `stockout_${pred.productId}`,
        alertType: pred.currentStock <= 0 ? 'low_stock' : 'stockout_predicted',
        priority: pred.currentStock <= 0 ? 'critical' : 'high',
        productId: pred.productId,
        branchId: branchFilterId,
        titleRw:
          pred.currentStock <= 0
            ? `${pred.productName} cyashize mu bubiko`
            : `${pred.productName} kigiye gushira mu minsi ${pred.daysOfCover}`,
        titleEn:
          pred.currentStock <= 0
            ? `${pred.productNameEn} is out of stock`
            : `${pred.productNameEn} predicted stockout in ${pred.daysOfCover}d`,
        summaryRw: pred.explanationRw,
        summaryEn: pred.explanationEn,
        explanationRw: `Umuvuduko: ${pred.dailyVelocity}/umunsi · Igihe ugemura afata: iminsi ${pred.leadTimeDays} · Urugero rwo gutumiza: ${pred.reorderPointUnits}.`,
        explanationEn: `Velocity: ${pred.dailyVelocity}/day · Lead time: ${pred.leadTimeDays}d · Reorder point: ${pred.reorderPointUnits}.`,
        metricValueRwf: roundRwf(
          (productMap.get(pred.productId)?.sellingPrice ?? 0) * Math.max(1, pred.reorderPointUnits)
        ),
      });
    } else if (pred.riskLevel === 'warning') {
      pushAlert({
        alertKey: `low_stock_${pred.productId}`,
        alertType: 'low_stock',
        priority: 'medium',
        productId: pred.productId,
        branchId: branchFilterId,
        titleRw: `Ububiko buri hasi: ${pred.productName}`,
        titleEn: `Low stock threshold: ${pred.productNameEn}`,
        summaryRw: pred.explanationRw,
        summaryEn: pred.explanationEn,
        explanationRw: `Hasigaye ${pred.currentStock} ${pred.unit} (umubare wo gutabaza: ${pred.reorderLevel}).`,
        explanationEn: `Remaining ${pred.currentStock} ${pred.unit} (reorder threshold: ${pred.reorderLevel}).`,
        metricValueRwf: roundRwf(
          (productMap.get(pred.productId)?.unitCost ?? 0) * Math.max(1, pred.reorderLevel)
        ),
      });
    }
  }

  for (const exp of expiryRisks) {
    if (exp.riskLevel === 'expired' || exp.riskLevel === 'critical' || exp.riskLevel === 'high') {
      pushAlert({
        alertKey: `expiry_${exp.batchId}`,
        alertType: 'expiry_risk',
        priority: exp.riskLevel === 'expired' || exp.riskLevel === 'critical' ? 'critical' : 'high',
        productId: exp.productId,
        branchId: exp.branchId,
        titleRw:
          exp.riskLevel === 'expired'
            ? `Loti yararengeje igihe: ${exp.productName} (${exp.batchNumber})`
            : `Ibicuruzwa bigiye kurangira: ${exp.productName} (${exp.daysToExpiry} iminsi)`,
        titleEn:
          exp.riskLevel === 'expired'
            ? `Expired batch: ${exp.productNameEn} (${exp.batchNumber})`
            : `Expiry risk in ${exp.daysToExpiry}d: ${exp.productNameEn} (${exp.batchNumber})`,
        summaryRw: exp.recommendationRw,
        summaryEn: exp.recommendationEn,
        explanationRw: `Hasigaye ${exp.quantityRemaining} mu bubiko · Agaciro kari mu kaga: ${exp.atRiskValueRwf.toLocaleString()} RWF.`,
        explanationEn: `${exp.quantityRemaining} units in batch · ${exp.atRiskValueRwf.toLocaleString()} RWF value at expiry risk.`,
        metricValueRwf: exp.atRiskValueRwf,
      });
    }
  }

  for (const ov of overstockItems.slice(0, 12)) {
    pushAlert({
      alertKey: `overstock_${ov.productId}`,
      alertType: 'overstock',
      priority: ov.excessValueRwf >= 100000 ? 'medium' : 'low',
      productId: ov.productId,
      branchId: branchFilterId,
      titleRw: `Ububiko burenze ikenewe: ${ov.productName}`,
      titleEn: `Overstock detected: ${ov.productNameEn}`,
      summaryRw: ov.recommendationRw,
      summaryEn: ov.recommendationEn,
      explanationRw: `Hari ibirenga ${ov.excessUnits} ${ov.unit} bifite agaciro ka ${ov.excessValueRwf.toLocaleString()} RWF.`,
      explanationEn: `${ov.excessUnits} excess ${ov.unit} valued at ${ov.excessValueRwf.toLocaleString()} RWF above optimal cover.`,
      metricValueRwf: ov.excessValueRwf,
    });
  }

  for (const ds of deadStockItems.slice(0, 12)) {
    pushAlert({
      alertKey: `dead_stock_${ds.productId}`,
      alertType: 'dead_stock',
      priority: ds.tiedUpCapitalRwf >= 50000 ? 'medium' : 'low',
      productId: ds.productId,
      branchId: branchFilterId,
      titleRw: `Ibimaze iminsi ${ds.daysSinceLastSale} bitagurwa: ${ds.productName}`,
      titleEn: `Dead stock (${ds.daysSinceLastSale}d unsold): ${ds.productNameEn}`,
      summaryRw: ds.recommendationRw,
      summaryEn: ds.recommendationEn,
      explanationRw: `Imari ifungiwe ni ${ds.tiedUpCapitalRwf.toLocaleString()} RWF (${ds.currentStock} ${ds.unit}).`,
      explanationEn: `${ds.tiedUpCapitalRwf.toLocaleString()} RWF tied up across ${ds.currentStock} ${ds.unit}.`,
      metricValueRwf: ds.tiedUpCapitalRwf,
    });
  }

  for (const anom of anomalies.slice(0, 15)) {
    pushAlert({
      alertKey: anom.id,
      alertType: 'movement_anomaly',
      priority: anom.severity,
      productId: anom.productId,
      branchId: anom.branchId,
      titleRw: anom.titleRw,
      titleEn: anom.titleEn,
      summaryRw: anom.explanationRw,
      summaryEn: anom.explanationEn,
      explanationRw: anom.investigationReasonRw,
      explanationEn: anom.investigationReasonEn,
      metricValueRwf: anom.impactRwf,
    });
  }

  const alertStatusOrder: Record<InventoryAlertStatus, number> = {
    open: 0,
    acknowledged: 1,
    resolved: 2,
  };
  smartAlerts.sort((a, b) => {
    const s = alertStatusOrder[a.status] - alertStatusOrder[b.status];
    if (s !== 0) return s;
    const p = priorityRank(a.priority) - priorityRank(b.priority);
    if (p !== 0) return p;
    return b.metricValueRwf - a.metricValueRwf;
  });

  const totalStockUnits = activeProducts.reduce(
    (acc, p) => acc + Math.max(0, productStockMap.get(p.id) ?? 0),
    0
  );
  const totalStockValueRwf = activeProducts.reduce(
    (acc, p) => acc + roundRwf(Math.max(0, productStockMap.get(p.id) ?? 0) * p.unitCost),
    0
  );
  const openAlerts = smartAlerts.filter((a) => a.status !== 'resolved');
  const criticalAlerts = openAlerts.filter((a) => a.priority === 'critical');

  const highConfCount = stockoutPredictions.filter((p) => p.confidence === 'high').length;
  const medConfCount = stockoutPredictions.filter((p) => p.confidence === 'medium').length;
  const dataSufficiencyStatus: InventoryIntelligenceSummary['dataSufficiencyStatus'] =
    highConfCount >= Math.max(1, Math.floor(activeProducts.length * 0.3))
      ? 'sufficient'
      : medConfCount > 0 || validSalesAllBranches.length >= 2
        ? 'partial'
        : 'insufficient';

  return {
    generatedAtIso: nowIso,
    lookbackDays,
    branchFilterId,
    summary: {
      totalActiveSkus: activeProducts.length,
      totalStockUnits,
      totalStockValueRwf,
      stockoutRiskCount: stockoutPredictions.filter(
        (p) => p.riskLevel === 'out_of_stock' || p.riskLevel === 'critical' || p.riskLevel === 'warning'
      ).length,
      overstockCount: overstockItems.length,
      overstockValueRwf: overstockItems.reduce((a, i) => a + i.excessValueRwf, 0),
      deadStockCount: deadStockItems.length,
      deadStockCapitalRwf: deadStockItems.reduce((a, i) => a + i.tiedUpCapitalRwf, 0),
      anomalyCount: anomalies.length,
      expiryRiskCount: expiryRisks.filter((e) => e.riskLevel !== 'healthy').length,
      expiryAtRiskValueRwf: expiryRisks.reduce((a, e) => a + e.atRiskValueRwf, 0),
      transferOpportunityCount: warehouseTransfers.length,
      transferPotentialSavingsRwf: warehouseTransfers.reduce((a, t) => a + t.netSavingsRwf, 0),
      recommendedPurchaseSpendRwf: purchaseRecommendations
        .filter((p) => p.includedInBudget)
        .reduce((a, p) => a + p.estimatedTotalCostRwf, 0),
      openAlertsCount: openAlerts.length,
      criticalAlertsCount: criticalAlerts.length,
      dataSufficiencyStatus,
      observedHistoryDays,
      validSalesCount: scopedSales.length,
    },
    stockoutPredictions,
    overstockItems,
    deadStockItems,
    anomalies,
    smartAlerts,
    productPerformance,
    expiryRisks,
    warehouseTransfers,
    supplierIntelligence,
    purchaseRecommendations,
    existingTransfers: input.transferRecords,
  };
}

// 12. Predictive What-If Simulator (Strictly Non-Mutating)
export function runInventoryWhatIfSimulation(
  report: InventoryIntelligenceReport,
  products: Product[],
  branches: Branch[],
  allBranchBalances: InventoryBalance[],
  scenario: WhatIfScenarioInput
): WhatIfSimulationResult {
  const salesMult = Math.max(0.2, 1 + scenario.salesChangePercent / 100);
  const priceMult = Math.max(0.4, 1 + scenario.priceChangePercent / 100);
  const delayDays = Math.max(0, Math.round(scenario.supplierDelayDays));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const branchMap = new Map(branches.map((b) => [b.id, b]));

  // Optional simulated transfer delta for selected scope
  const transferDeltaByProd = new Map<string, number>();
  let transferNote: string | null = null;
  if (
    scenario.simulatedTransfer &&
    scenario.simulatedTransfer.quantity > 0 &&
    scenario.simulatedTransfer.fromBranchId !== scenario.simulatedTransfer.toBranchId
  ) {
    const tr = scenario.simulatedTransfer;
    const prod = productMap.get(tr.productId);
    const fromBal = allBranchBalances
      .filter((b) => b.branchId === tr.fromBranchId && b.productId === tr.productId)
      .reduce((a, b) => a + b.quantity, 0);
    const movable = Math.min(fromBal, Math.max(0, Math.round(tr.quantity)));
    if (report.branchFilterId === tr.toBranchId) {
      transferDeltaByProd.set(tr.productId, movable);
    } else if (report.branchFilterId === tr.fromBranchId) {
      transferDeltaByProd.set(tr.productId, -movable);
    }
    const fromName = branchMap.get(tr.fromBranchId)?.name ?? tr.fromBranchId;
    const toName = branchMap.get(tr.toBranchId)?.name ?? tr.toBranchId;
    transferNote = `${prod?.nameRw ?? tr.productId}: ${movable} units simulated from ${fromName} to ${toName} (live balances untouched).`;
  }

  let baselineStockoutRiskCount = 0;
  let simulatedStockoutRiskCount = 0;
  const baselineCovers: number[] = [];
  const simulatedCovers: number[] = [];
  let baselineReorderCostRwf = 0;
  let simulatedReorderCostRwf = 0;
  let projectedMonthlyRevenueBaselineRwf = 0;
  let projectedMonthlyRevenueSimulatedRwf = 0;
  let projectedMonthlyProfitBaselineRwf = 0;
  let projectedMonthlyProfitSimulatedRwf = 0;

  interface DraftImpact {
    productId: string;
    sku: string;
    productName: string;
    productNameEn: string;
    currentStock: number;
    simulatedStock: number;
    baselineVelocity: number;
    simulatedVelocity: number;
    baselineDaysOfCover: number | null;
    simulatedDaysOfCover: number | null;
    baselineRisk: StockoutRiskLevel;
    simulatedRisk: StockoutRiskLevel;
    recommendedOrderQty: number;
    estimatedOrderCostRwf: number;
    priorityScore: number;
  }

  const draftImpacts: DraftImpact[] = [];

  for (const pred of report.stockoutPredictions) {
    const prod = productMap.get(pred.productId);
    if (!prod) continue;

    if (
      pred.riskLevel === 'out_of_stock' ||
      pred.riskLevel === 'critical' ||
      pred.riskLevel === 'warning'
    ) {
      baselineStockoutRiskCount += 1;
    }
    if (pred.daysOfCover !== null) baselineCovers.push(pred.daysOfCover);

    const baseTargetOrder =
      pred.currentStock <= pred.reorderPointUnits
        ? Math.max(1, Math.ceil(pred.dailyVelocity * 30 + pred.safetyStockUnits - pred.currentStock))
        : 0;
    baselineReorderCostRwf += roundRwf(baseTargetOrder * prod.unitCost);

    const simStock = Math.max(0, pred.currentStock + (transferDeltaByProd.get(pred.productId) ?? 0));
    const simVelocity = Number((pred.dailyVelocity * salesMult).toFixed(2));
    const simLeadTime = pred.leadTimeDays + delayDays;
    const simDaysOfCover =
      simVelocity > 0 ? Number((simStock / simVelocity).toFixed(1)) : null;
    if (simDaysOfCover !== null) simulatedCovers.push(simDaysOfCover);

    const simSafety = Math.max(prod.reorderLevel, Math.ceil(simVelocity * (prod.safetyStockDays ?? 4)));
    const simReorderPoint = Math.ceil(simVelocity * simLeadTime) + simSafety;

    let simRisk: StockoutRiskLevel = 'healthy';
    if (simStock <= 0) {
      simRisk = 'out_of_stock';
    } else if (pred.confidence === 'insufficient_data' && simVelocity === 0) {
      simRisk = simStock <= prod.reorderLevel ? 'warning' : 'insufficient_data';
    } else if (simDaysOfCover !== null && simDaysOfCover <= simLeadTime) {
      simRisk = 'critical';
    } else if (
      (simDaysOfCover !== null && simDaysOfCover <= simLeadTime + 7) ||
      simStock <= simReorderPoint
    ) {
      simRisk = 'warning';
    }

    if (simRisk === 'out_of_stock' || simRisk === 'critical' || simRisk === 'warning') {
      simulatedStockoutRiskCount += 1;
    }

    const needOrder =
      simRisk !== 'healthy' && simRisk !== 'insufficient_data'
        ? Math.max(
            prod.moq ?? 1,
            Math.ceil(simVelocity * (30 + delayDays * 0.5) + simSafety - simStock)
          )
        : 0;
    const orderCost = roundRwf(needOrder * prod.unitCost);
    simulatedReorderCostRwf += orderCost;

    // 30-day revenue & profit projection
    const monthlyUnitsBase = pred.dailyVelocity * 30;
    const monthlyUnitsSim = simVelocity * 30;
    const simSellingPrice = roundRwf(prod.sellingPrice * priceMult);
    projectedMonthlyRevenueBaselineRwf += roundRwf(monthlyUnitsBase * prod.sellingPrice);
    projectedMonthlyRevenueSimulatedRwf += roundRwf(monthlyUnitsSim * simSellingPrice);
    projectedMonthlyProfitBaselineRwf += roundRwf(
      monthlyUnitsBase * (prod.sellingPrice - prod.unitCost)
    );
    projectedMonthlyProfitSimulatedRwf += roundRwf(
      monthlyUnitsSim * (simSellingPrice - prod.unitCost)
    );

    const priorityScore =
      simRisk === 'out_of_stock'
        ? 0
        : simRisk === 'critical'
          ? 1
          : simRisk === 'warning'
            ? 2
            : 3;

    draftImpacts.push({
      productId: pred.productId,
      sku: pred.sku,
      productName: pred.productName,
      productNameEn: pred.productNameEn,
      currentStock: pred.currentStock,
      simulatedStock: simStock,
      baselineVelocity: pred.dailyVelocity,
      simulatedVelocity: simVelocity,
      baselineDaysOfCover: pred.daysOfCover,
      simulatedDaysOfCover: simDaysOfCover,
      baselineRisk: pred.riskLevel,
      simulatedRisk: simRisk,
      recommendedOrderQty: needOrder,
      estimatedOrderCostRwf: orderCost,
      priorityScore,
    });
  }

  draftImpacts.sort((a, b) => {
    if (a.priorityScore !== b.priorityScore) return a.priorityScore - b.priorityScore;
    return (a.simulatedDaysOfCover ?? 9999) - (b.simulatedDaysOfCover ?? 9999);
  });

  let remainingBudget =
    scenario.budgetCapRwf !== null &&
    Number.isFinite(scenario.budgetCapRwf) &&
    scenario.budgetCapRwf >= 0
      ? scenario.budgetCapRwf
      : Number.POSITIVE_INFINITY;
  let fundedOrderCostRwf = 0;

  const impacts: WhatIfProductImpact[] = draftImpacts.map(({ priorityScore: _p, ...item }) => {
    const funded =
      item.estimatedOrderCostRwf === 0 || item.estimatedOrderCostRwf <= remainingBudget;
    if (funded && item.estimatedOrderCostRwf > 0) {
      if (Number.isFinite(remainingBudget)) remainingBudget -= item.estimatedOrderCostRwf;
      fundedOrderCostRwf += item.estimatedOrderCostRwf;
    }
    return {
      ...item,
      fundedWithinBudget: funded,
    };
  });

  const avg = (nums: number[]) =>
    nums.length > 0 ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1)) : null;

  return {
    baselineStockoutRiskCount,
    simulatedStockoutRiskCount,
    baselineAvgCoverDays: avg(baselineCovers),
    simulatedAvgCoverDays: avg(simulatedCovers),
    baselineReorderCostRwf,
    simulatedReorderCostRwf,
    budgetCapRwf: scenario.budgetCapRwf,
    fundedOrderCostRwf,
    budgetShortfallRwf: Math.max(0, simulatedReorderCostRwf - fundedOrderCostRwf),
    projectedMonthlyRevenueBaselineRwf,
    projectedMonthlyRevenueSimulatedRwf,
    projectedMonthlyProfitBaselineRwf,
    projectedMonthlyProfitSimulatedRwf,
    transferNote,
    impacts,
  };
}

// 11. Strictly Single-Tenant Factual Context Digest for Grounded AI Assistant
export function buildInventoryAiDigest(report: InventoryIntelligenceReport) {
  return {
    generatedAtIso: report.generatedAtIso,
    lookbackDays: report.lookbackDays,
    summary: report.summary,
    stockoutRisks: report.stockoutPredictions
      .filter((p) => p.riskLevel !== 'healthy')
      .slice(0, 10)
      .map((p) => ({
        sku: p.sku,
        name: p.productName,
        nameEn: p.productNameEn,
        stock: p.currentStock,
        dailyVelocity: p.dailyVelocity,
        daysOfCover: p.daysOfCover,
        predictedStockoutDate: p.predictedStockoutDateIso?.slice(0, 10) ?? null,
        riskLevel: p.riskLevel,
        confidence: p.confidence,
      })),
    overstock: report.overstockItems.slice(0, 8).map((o) => ({
      sku: o.sku,
      name: o.productName,
      stock: o.currentStock,
      excessUnits: o.excessUnits,
      excessValueRwf: o.excessValueRwf,
    })),
    deadStock: report.deadStockItems.slice(0, 8).map((d) => ({
      sku: d.sku,
      name: d.productName,
      daysSinceLastSale: d.daysSinceLastSale,
      remainingQty: d.currentStock,
      tiedUpCapitalRwf: d.tiedUpCapitalRwf,
    })),
    anomalies: report.anomalies.slice(0, 8).map((a) => ({
      type: a.anomalyType,
      severity: a.severity,
      product: a.productName,
      branch: a.branchName,
      delta: a.quantityDelta,
      impactRwf: a.impactRwf,
      when: a.detectedAtIso.slice(0, 16),
      reason: a.explanationEn,
    })),
    expiryRisks: report.expiryRisks
      .filter((e) => e.riskLevel !== 'healthy')
      .slice(0, 8)
      .map((e) => ({
        batchNumber: e.batchNumber,
        product: e.productName,
        branch: e.branchName,
        qty: e.quantityRemaining,
        expiryDate: e.expiryDateIso?.slice(0, 10) ?? null,
        daysToExpiry: e.daysToExpiry,
        atRiskUnits: e.atRiskExpiringUnits,
        atRiskValueRwf: e.atRiskValueRwf,
        policy: e.policy,
      })),
    warehouseTransfers: report.warehouseTransfers.slice(0, 6).map((t) => ({
      product: t.productName,
      from: t.fromBranchName,
      to: t.toBranchName,
      qty: t.recommendedQty,
      netSavingsRwf: t.netSavingsRwf,
    })),
    suppliers: report.supplierIntelligence.slice(0, 6).map((s) => ({
      name: s.supplierName,
      score: s.overallScore,
      avgLeadTimeDays: s.avgLeadTimeDays,
      fulfillmentRatePct: s.fulfillmentRatePct,
      totalSpendRwf: s.totalSpendRwf,
    })),
    purchasePlan: report.purchaseRecommendations.slice(0, 8).map((p) => ({
      sku: p.sku,
      name: p.productName,
      priority: p.priority,
      qty: p.recommendedQty,
      supplier: p.supplierName,
      estimatedCostRwf: p.estimatedTotalCostRwf,
      includedInBudget: p.includedInBudget,
    })),
    performanceHighlights: report.productPerformance.slice(0, 8).map((p) => ({
      sku: p.sku,
      name: p.productName,
      class: p.classification,
      unitsSold: p.unitsSold,
      revenueRwf: p.revenueRwf,
      grossProfitRwf: p.grossProfitRwf,
      marginPct: p.marginPct,
    })),
  };
}

export interface LocalInventoryAnswer {
  answer: string;
  highlights: string[];
  recommendedActions: string[];
  suggestedSection:
    | 'alerts'
    | 'predictions'
    | 'performance'
    | 'expiry'
    | 'warehouses'
    | 'suppliers'
    | 'purchasing'
    | 'simulator';
  dataCaveat: string;
}

// Offline & unconfigured-API-key deterministic Q&A engine strictly grounded in real workspace records
export function answerInventoryQuestionLocally(
  report: InventoryIntelligenceReport,
  question: string,
  language: 'rw' | 'en'
): LocalInventoryAnswer {
  const q = question.toLowerCase();
  const rw = language === 'rw';
  const caveat =
    report.summary.dataSufficiencyStatus !== 'sufficient'
      ? rw
        ? `Icyitonderwa: Amakuru y’igurisha arahagije mu gice (iminsi ${report.summary.observedHistoryDays}); igisubizo gishingiye ku mibare nyakuri ibonetse ubu.`
        : `Offline/deterministic digest summary (${report.summary.validSalesCount} sales across ${report.summary.observedHistoryDays} day(s)); SKUs without history remain marked Low Data.`
      : rw
        ? 'Igisubizo gishingiye ku isesengura ry’imbere mu bubiko bwawe (Offline/Deterministic Engine).'
        : 'Answered directly from your live local workspace digest (deterministic engine).';

  const atRisk = report.stockoutPredictions.filter(
    (p) => p.riskLevel === 'out_of_stock' || p.riskLevel === 'critical' || p.riskLevel === 'warning'
  );

  if (q.includes('run out') || q.includes('stockout') || q.includes('gushira')) {
    return {
      answer:
        atRisk.length === 0
          ? rw
            ? 'Nta bicuruzwa biragaragaza ibyago byo gushira vuba ubu.'
            : 'No active SKUs are currently projected to stock out within their supplier lead windows.'
          : rw
            ? `Hari ibicuruzwa ${atRisk.length} bishobora gushira vuba. Ibyihutirwa birimo ${atRisk
                .slice(0, 3)
                .map((p) => `${p.productName} (${p.currentStock} ${p.unit}, ${p.daysOfCover ?? 0}d)`)
                .join(', ')}.`
            : `${atRisk.length} SKU(s) are at risk of stocking out soon, led by ${atRisk
                .slice(0, 3)
                .map((p) => `${p.productNameEn} (${p.currentStock} ${p.unit}, ${p.daysOfCover ?? '—'}d cover)`)
                .join(', ')}.`,
      highlights: atRisk
        .slice(0, 4)
        .map((p) =>
          rw
            ? `${p.productName} (${p.sku}): hasigaye ${p.currentStock} ${p.unit}, umuvuduko ${p.dailyVelocity}/umunsi.`
            : `${p.productNameEn} (${p.sku}): ${p.currentStock} ${p.unit} left · ${p.dailyVelocity}/day · est. ${p.predictedStockoutDateIso?.slice(0, 10) ?? 'Low Data'}`
        ),
      recommendedActions: [
        rw
          ? 'Reba inama zo kurangura (Draft PO) cyangwa wimure ububiko buva ku rindi shami.'
          : 'Review prioritized Draft PO lines or check inter-branch transfers before creating new orders.',
      ],
      suggestedSection: 'predictions',
      dataCaveat: caveat,
    };
  }

  if (q.includes('overstock') || q.includes('excess') || q.includes('umurengera') || q.includes('warehouse') || q.includes('shami')) {
    if (q.includes('warehouse') || q.includes('branch') || q.includes('shami')) {
      const transfers = report.warehouseTransfers;
      return {
        answer:
          transfers.length === 0
            ? rw
              ? 'Ububiko hagati y’amashami buraringaniye ubu cyangwa hari ishami rimwe gusa.'
              : 'No profitable inter-branch transfers detected across your active branches right now.'
            : rw
              ? `Hari amahirwe ${transfers.length} yo kwimura ububiko hagati y’amashami, bizigama ${formatRwfInline(
                  report.summary.transferPotentialSavingsRwf
                )}.`
              : `${transfers.length} branch rebalancing transfer(s) found, saving up to ${formatRwfInline(
                  report.summary.transferPotentialSavingsRwf
                )} vs new purchasing.`,
        highlights: transfers.slice(0, 4).map((tr) =>
          rw
            ? `${tr.productName}: imura ${tr.recommendedQty} kuva ${tr.fromBranchName} → ${tr.toBranchName} (inyungu ${formatRwfInline(tr.netSavingsRwf)})`
            : `${tr.productNameEn}: transfer ${tr.recommendedQty} from ${tr.fromBranchName} → ${tr.toBranchName} (saves ${formatRwfInline(tr.netSavingsRwf)})`
        ),
        recommendedActions: [
          rw
            ? 'Fungura igice cya "Amashami, Abagemura & PO" wemeze kwimura.'
            : 'Open Branches, Suppliers & POs to review and approve branch transfers.',
        ],
        suggestedSection: 'warehouses',
        dataCaveat: caveat,
      };
    }

    return {
      answer:
        report.overstockItems.length === 0
          ? rw
            ? 'Nta bicuruzwa bifite umurengera urenze urugero byagaragaye.'
            : 'No overstocked SKUs detected above target cover days.'
          : rw
            ? `Hari ibicuruzwa ${report.overstockItems.length} bifite ububiko burenze ibikenewe, bifite agaciro k’umurengera ka ${formatRwfInline(
                report.summary.overstockValueRwf
              )}.`
            : `${report.overstockItems.length} SKU(s) are overstocked, holding ${formatRwfInline(
                report.summary.overstockValueRwf
              )} in excess inventory value.`,
      highlights: report.overstockItems.slice(0, 4).map((o) =>
        rw
          ? `${o.productName}: ${o.excessUnits} ${o.unit} zirenga (${formatRwfInline(o.excessValueRwf)})`
          : `${o.productNameEn}: +${o.excessUnits} excess ${o.unit} (${formatRwfInline(o.excessValueRwf)})`
      ),
      recommendedActions: [
        rw
          ? 'Hagarika gutumiza ibi bicuruzwa kugeza ibirenga bigurishijwe.'
          : 'Pause reorders on overstocked SKUs and run bundle promotions or branch transfers.',
      ],
      suggestedSection: 'alerts',
      dataCaveat: caveat,
    };
  }

  if (q.includes('purchase') || q.includes('order') || q.includes('buy') || q.includes('kurangura')) {
    const pos = report.purchaseRecommendations;
    return {
      answer:
        pos.length === 0
          ? rw
            ? 'Ububiko buhagije ubu; nta Draft PO yihutirwa isabwa.'
            : 'All active SKUs currently have adequate stock cover; no urgent purchase orders suggested.'
          : rw
            ? `Harasabwa gutegura Draft PO z’ibicuruzwa ${pos.length} zifite agaciro ka ${formatRwfInline(
                report.summary.recommendedPurchaseSpendRwf
              )}.`
            : `${pos.length} SKU(s) are prioritized for replenishment today totaling ${formatRwfInline(
                report.summary.recommendedPurchaseSpendRwf
              )}.`,
      highlights: pos.slice(0, 4).map((p) =>
        rw
          ? `${p.productName}: ${p.recommendedQty} muri ${p.supplierName} (${formatRwfInline(p.estimatedTotalCostRwf)})`
          : `${p.productNameEn}: order ${p.recommendedQty} via ${p.supplierName} (${formatRwfInline(p.estimatedTotalCostRwf)})`
      ),
      recommendedActions: [
        rw
          ? 'Kora Draft PO mu gice cyo kurangura maze uyisuzume mbere yo kuyemeza.'
          : 'Generate Draft POs in the Purchasing tab and review quantities before receiving stock.',
      ],
      suggestedSection: 'purchasing',
      dataCaveat: caveat,
    };
  }

  if (q.includes('not selling') || q.includes('dead') || q.includes('money') || q.includes('capital') || q.includes('bitagurishwa') || q.includes('amafaranga')) {
    const dead = report.deadStockItems;
    return {
      answer:
        dead.length === 0
          ? rw
            ? 'Nta bicuruzwa bihejeje amafaranga igihe kirekire mu bubiko.'
            : 'No stagnant dead stock is currently tying up working capital.'
          : rw
            ? `Hari ibicuruzwa ${dead.length} bitagurishwa bihejeje imari ya ${formatRwfInline(
                report.summary.deadStockCapitalRwf
              )}.`
            : `${dead.length} slow/stagnant SKU(s) are tying up ${formatRwfInline(
                report.summary.deadStockCapitalRwf
              )} in working capital.`,
      highlights: dead.slice(0, 4).map((d) =>
        rw
          ? `${d.productName}: iminsi ${d.daysSinceLastSale} itagurwa (${formatRwfInline(d.tiedUpCapitalRwf)})`
          : `${d.productNameEn}: ${d.daysSinceLastSale}d idle · ${d.currentStock} ${d.unit} (${formatRwfInline(d.tiedUpCapitalRwf)})`
      ),
      recommendedActions: [
        rw
          ? 'Shyiraho igabanyirizwa cyangwa uhuze ibi bicuruzwa n’ibicuruzwa bigenda cyane.'
          : 'Run clearance markdowns or bundle stagnant items with fast-moving products.',
      ],
      suggestedSection: 'alerts',
      dataCaveat: caveat,
    };
  }

  if (q.includes('supplier') || q.includes('mugemura') || q.includes('abagemura')) {
    const sups = report.supplierIntelligence;
    return {
      answer:
        sups.length === 0
          ? rw
            ? 'Nta mugemura urandikwa mu bubiko.'
            : 'No suppliers are currently registered in this workspace.'
          : rw
            ? `Ugemura uyoboye amanota ni ${sups[0].supplierName} (${sups[0].overallScore}/100, iminsi yo gutanga ${sups[0].avgLeadTimeDays}d).`
            : `Top-performing supplier is ${sups[0].supplierName} with a ${sups[0].overallScore}/100 score (${sups[0].avgLeadTimeDays}d avg lead time, ${sups[0].fulfillmentRatePct}% fulfillment).`,
      highlights: sups.slice(0, 4).map((s) =>
        rw
          ? `${s.supplierName}: ${s.overallScore}/100 · kubahiriza ${s.fulfillmentRatePct}% · ${formatRwfInline(s.totalSpendRwf)}`
          : `${s.supplierName}: ${s.overallScore}/100 · ${s.fulfillmentRatePct}% fulfillment · ${formatRwfInline(s.totalSpendRwf)} spend`
      ),
      recommendedActions: [
        rw
          ? 'Koresha ugemura ufite amanota meza ku bicuruzwa byihutirwa.'
          : 'Prioritize top-scoring suppliers for fast-moving and critical SKUs.',
      ],
      suggestedSection: 'suppliers',
      dataCaveat: caveat,
    };
  }

  // General problem / attention summary
  return {
    answer: rw
      ? `Incamake y’ububiko: imburo ${report.summary.openAlertsCount} zifunguye (${report.summary.criticalAlertsCount} zikomeye), ibicuruzwa ${atRisk.length} bishobora gushira, ${report.anomalies.length} impinduka zidasanzwe, na batch ${report.summary.expiryRiskCount} zegereje kurangira.`
      : `Inventory summary: ${report.summary.openAlertsCount} open alerts (${report.summary.criticalAlertsCount} critical), ${atRisk.length} stockout risks, ${report.anomalies.length} movement anomalies, and ${report.summary.expiryRiskCount} expiry-risk batch(es).`,
    highlights: [
      rw
        ? `Imari iri mu murengera n’ibidacuruzwa: ${formatRwfInline(
            report.summary.overstockValueRwf + report.summary.deadStockCapitalRwf
          )}`
        : `Excess & dead capital: ${formatRwfInline(
            report.summary.overstockValueRwf + report.summary.deadStockCapitalRwf
          )}`,
      rw
        ? `Agaciro k’ibiribwa/batch bifite ibyago byo kurangira: ${formatRwfInline(report.summary.expiryAtRiskValueRwf)}`
        : `Expiry-at-risk value: ${formatRwfInline(report.summary.expiryAtRiskValueRwf)}`,
      rw
        ? `Ikiguzi cyo kurangura byihutirwa: ${formatRwfInline(report.summary.recommendedPurchaseSpendRwf)}`
        : `Suggested PO replenishment spend: ${formatRwfInline(report.summary.recommendedPurchaseSpendRwf)}`,
    ],
    recommendedActions: [
      rw
        ? 'Banza ukemure imburo zikomeye, usuzume FEFO batch, maze wemeze Draft PO zikenewe.'
        : 'Triage critical alerts first, dispatch soonest FEFO batches, and review suggested Draft POs.',
    ],
    suggestedSection: 'alerts',
    dataCaveat: caveat,
  };
}

function formatRwfInline(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} RWF`;
}
