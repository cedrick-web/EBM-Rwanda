import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  KIGALI_ANOMALY_MOVEMENTS_SEED,
  KIGALI_BRANCHES_SEED,
  KIGALI_CATEGORIES_SEED,
  KIGALI_PRODUCTS_SEED,
  KIGALI_PURCHASES_SEED,
  KIGALI_SALES_TIMELINE,
  KIGALI_SUPPLIERS_SEED,
} from '../domain/kigaliSeedData';
import { analyzeInventoryIntelligence } from '../domain/inventoryIntelligence';
import type {
  Branch,
  Business,
  Category,
  Customer,
  Expense,
  InventoryBalance,
  InventoryBatch,
  Product,
  Purchase,
  Sale,
  StockMovement,
  Supplier,
  UserProfile,
} from '../domain/types';
import type { WorkspaceBundle } from '../services/cloudCommerce';

import { OverviewView } from './OverviewView';
import { PosView } from './PosView';
import { SalesView } from './SalesView';
import { ProductsView } from './ProductsView';
import { InventoryView } from './InventoryView';
import { InventoryIntelligenceView } from './InventoryIntelligenceView';
import { PurchasesView } from './PurchasesView';
import { CustomersView } from './CustomersView';
import { FinanceView } from './FinanceView';
import { EbmComplianceView } from './EbmComplianceView';
import { RiskAiCenterView } from './RiskAiCenterView';
import { AuditSecurityView } from './AuditSecurityView';
import { TeamSettingsView } from './TeamSettingsView';
import { SpecAnalysisView } from './SpecAnalysisView';
import { EbmReceiptModal } from './EbmReceiptModal';
import { AlertsAndPredictionsPanel } from './inventory-ai/AlertsAndPredictionsPanel';
import { PerformanceAndExpiryPanel } from './inventory-ai/PerformanceAndExpiryPanel';
import { OptimizationAndPurchasingPanel } from './inventory-ai/OptimizationAndPurchasingPanel';
import { AssistantAndSimulatorPanel } from './inventory-ai/AssistantAndSimulatorPanel';

const nowIso = '2026-12-16T12:00:00.000Z';
const daysAgoIso = (days: number) =>
  new Date(Date.parse(nowIso) - days * 86_400_000).toISOString();
const daysAheadIso = (days: number) =>
  new Date(Date.parse(nowIso) + days * 86_400_000).toISOString();

function buildFixtureWorkspace(): WorkspaceBundle {
  const businessId = 'biz_kigali_demo';
  const business: Business = {
    id: businessId,
    name: 'Kigali Heights Retail & Supply Ltd',
    legalName: 'Kigali Heights Retail & Supply Ltd',
    tin: '104829510',
    phone: '+250 788 310 450',
    email: 'info@kigaliheightsretail.rw',
    address: 'Kigali Heights, Kimihurura, Kigali',
    currencyCode: 'RWF',
    timezone: 'Africa/Kigali',
    taxMode: 'inclusive',
    localLevyRate: 0,
    ebmMode: 'sandbox_simulation',
    ebmMrc: 'MRC-KGL-001',
    ebmSdcId: 'SDC-KGL-001',
    ebmBranchCode: '00',
    receiptPrefix: 'KGL',
    receiptFooter: 'Murakoze kugura iwacu!',
    allowNegativeStock: false,
  };

  const user: UserProfile = {
    id: 'uid_owner_1',
    businessId,
    branchId: null,
    email: 'owner@kigaliheightsretail.rw',
    displayName: 'Jean Bosco Habimana',
    phone: '+250 788 310 450',
    role: 'owner',
    status: 'active',
    preferredLanguage: 'en',
    lastLoginAt: nowIso,
  };

  const branches: Branch[] = KIGALI_BRANCHES_SEED.map((b) => ({
    ...b,
    businessId,
    isActive: true,
  }));

  const categories: Category[] = KIGALI_CATEGORIES_SEED.map((c) => ({
    ...c,
    businessId,
    isActive: true,
  }));

  const suppliers: Supplier[] = KIGALI_SUPPLIERS_SEED.map((s) => ({
    ...s,
    businessId,
    isActive: true,
  }));

  const products: Product[] = KIGALI_PRODUCTS_SEED.map((p) => ({
    id: p.id,
    businessId,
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

  const productMap = new Map(products.map((p) => [p.id, p]));

  const allBranchBalances: InventoryBalance[] = [];
  for (const p of KIGALI_PRODUCTS_SEED) {
    allBranchBalances.push(
      { businessId, branchId: 'br_kigali_hq', productId: p.id, quantity: p.hqQty, updatedAt: nowIso },
      { businessId, branchId: 'br_nyabugogo', productId: p.id, quantity: p.nyaQty, updatedAt: nowIso }
    );
  }

  const allBranchSales: Sale[] = KIGALI_SALES_TIMELINE.map((s) => {
    const items = s.items.map((it, idx) => {
      const prod = productMap.get(it.productId)!;
      const lineTotal = prod.sellingPrice * it.quantity;
      const taxRate = prod.taxCategory === 'B_VAT_18' ? 0.18 : 0;
      const taxAmount = taxRate > 0 ? Math.round((lineTotal * 18) / 118) : 0;
      return {
        id: `${s.id}_item_${idx}`,
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        quantity: it.quantity,
        unitPrice: prod.sellingPrice,
        unitCostSnapshot: prod.unitCost,
        discountAmount: 0,
        taxCategory: prod.taxCategory,
        taxRate,
        taxAmount,
        lineTotal,
      };
    });
    const total = items.reduce((a, i) => a + i.lineTotal, 0);
    const taxTotal = items.reduce((a, i) => a + i.taxAmount, 0);
    const cogsTotal = items.reduce((a, i) => a + i.unitCostSnapshot * i.quantity, 0);
    return {
      id: s.id,
      businessId,
      branchId: s.branchId,
      branchName: s.branchName,
      customerId: s.customerId,
      customerName: s.customerName,
      customerTin: s.customerTin,
      cashierUserId: user.id,
      cashierName: user.displayName,
      receiptNumber: `KGL-${s.receiptCounter}`,
      status: 'paid',
      subtotal: total - taxTotal,
      discountTotal: 0,
      taxTotal,
      total,
      cogsTotal,
      grossProfit: total - taxTotal - cogsTotal,
      amountPaid: total,
      paymentMethod: s.paymentMethod,
      paymentStatus: 'confirmed',
      paymentReference: s.paymentReference,
      idempotencyKey: `idem_${s.id}`,
      items,
      ebm: {
        ebmVersion: 'EBM v2.1',
        sdcId: business.ebmSdcId,
        mrc: business.ebmMrc,
        receiptCounter: s.receiptCounter,
        totalCounter: s.receiptCounter,
        internalData: 'INT-DATA-SAMPLE',
        receiptSignature: 'SIG-SAMPLE',
        qrPayload: 'https://ebm.rra.gov.rw/qr/sample',
        cisDateTime: daysAgoIso(s.daysAgo),
        taxpayerTin: business.tin,
        customerTin: s.customerTin,
        taxBreakdown: { exemptA: 0, taxableB: total - taxTotal, vatB18: taxTotal, zeroRatedC: 0 },
        encryptedPayloadDigest: 'DIGEST-SAMPLE',
        syncStatus: 'verified_sandbox',
      },
      voidReason: null,
      voidedByName: null,
      voidedAt: null,
      createdAt: daysAgoIso(s.daysAgo),
    };
  });

  const allBranchStockMovements: StockMovement[] = KIGALI_ANOMALY_MOVEMENTS_SEED.map((m) => ({
    id: m.id,
    businessId,
    branchId: m.branchId,
    productId: m.productId,
    productName: productMap.get(m.productId)!.name,
    movementType: m.movementType,
    quantityDelta: m.quantityDelta,
    balanceAfter: m.balanceAfter,
    unitCostSnapshot: productMap.get(m.productId)!.unitCost,
    sourceType: 'adjustment',
    sourceId: m.id,
    reason: m.reason,
    actorUserId: user.id,
    actorName: user.displayName,
    createdAt: daysAgoIso(m.daysAgo),
  }));

  const allBranchPurchases: Purchase[] = KIGALI_PURCHASES_SEED.map((p) => {
    const subtotal = p.items.reduce((a, i) => a + i.quantity * i.unitCost, 0);
    return {
      id: p.id,
      businessId,
      branchId: p.branchId,
      supplierId: p.supplierId,
      supplierName: p.supplierName,
      referenceNumber: p.referenceNumber,
      status: p.status,
      subtotal,
      total: subtotal,
      items: p.items.map((i) => ({ ...i, lineTotal: i.quantity * i.unitCost })),
      receivedByName: p.status === 'received' ? user.displayName : null,
      receivedAt: p.receivedDaysAgo !== null ? daysAgoIso(p.receivedDaysAgo) : null,
      createdAt: daysAgoIso(p.createdDaysAgo),
    };
  });

  const inventoryBatches: InventoryBatch[] = [
    {
      id: 'bat_milk_1',
      businessId,
      branchId: 'br_kigali_hq',
      productId: 'prd_inyange_milk',
      batchNumber: 'INY-LOT-01',
      quantityReceived: 30,
      quantityRemaining: 14,
      unitCost: 1100,
      receivedAtIso: daysAgoIso(6),
      expiryDateIso: daysAheadIso(5),
      supplierId: 'sup_inyange',
      sourcePurchaseId: 'pur_seed_001',
      status: 'active',
      notes: 'FEFO priority lot',
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cus_horizon',
      businessId,
      name: 'Horizon Hospitality Group',
      tin: '105441209',
      phone: '+250 788 220 110',
      email: 'procurement@horizon.rw',
      address: 'Kigali',
      isActive: true,
    },
  ];

  const expenses: Expense[] = [
    {
      id: 'exp_rent_1',
      businessId,
      branchId: 'br_kigali_hq',
      category: 'Rent',
      description: 'Kigali Heights store lease',
      payee: 'Kigali Heights Property Ltd',
      amount: 350000,
      paymentMethod: 'bank_transfer',
      expenseDate: daysAgoIso(5).slice(0, 10),
      referenceNumber: 'EXP-2026-001',
      createdByName: user.displayName,
      createdAt: daysAgoIso(5),
    },
  ];

  return {
    user,
    business,
    branches,
    activeBranchId: null,
    categories,
    products,
    inventoryBalances: allBranchBalances,
    allBranchBalances,
    stockMovements: allBranchStockMovements,
    allBranchStockMovements,
    suppliers,
    purchases: allBranchPurchases,
    allBranchPurchases,
    customers,
    customerLedger: [],
    sales: allBranchSales,
    allBranchSales,
    expenses,
    cashSessions: [
      {
        id: 'cs_test_1',
        businessId,
        branchId: 'br_kigali_hq',
        cashierUserId: user.id,
        cashierName: user.displayName,
        openingAmount: 50000,
        cashSalesTotal: 150000,
        cashExpensesTotal: 10000,
        expectedClosingAmount: 190000,
        actualClosingAmount: null,
        variance: null,
        status: 'open',
        openedAt: daysAgoIso(1),
        closedAt: null,
        notes: 'Morning shift',
      },
    ],
    riskCases: [],
    inventoryBatches,
    inventoryAlerts: [],
    stockTransfers: [],
    team: [user],
    summary: {
      totalSalesCount: allBranchSales.length,
      grossSales: allBranchSales.reduce((a, s) => a + s.total, 0),
      discountTotal: 0,
      netSales: allBranchSales.reduce((a, s) => a + s.total - s.taxTotal, 0),
      vatCollected: allBranchSales.reduce((a, s) => a + s.taxTotal, 0),
      localLevyCollected: 0,
      cogsTotal: allBranchSales.reduce((a, s) => a + s.cogsTotal, 0),
      grossProfit: allBranchSales.reduce((a, s) => a + s.grossProfit, 0),
      operatingExpenses: 350000,
      netOperatingIncome: allBranchSales.reduce((a, s) => a + s.grossProfit, 0) - 350000,
      stockValuationCost: 2450000,
      stockValuationRetail: 3400000,
      lowStockCount: 3,
      outstandingCredit: 45000,
      paymentTotals: {
        cash: 150000,
        mtn_momo: 320000,
        airtel_money: 60000,
        card: 0,
        bank_transfer: 110000,
        credit: 0,
      },
    },
    ebmVault: null,
  };
}

test('All 14 authenticated views render cleanly in both English and Kinyarwanda without runtime errors', () => {
  const workspace = buildFixtureWorkspace();
  const noop = async () => {};
  const noopNav = () => {};
  const noopReceipt = () => {};

  for (const language of ['en', 'rw'] as const) {
    const viewHtmls = [
      renderToStaticMarkup(
        <OverviewView
          workspace={workspace}
          language={language}
          onNavigate={noopNav}
          onSelectReceipt={noopReceipt}
        />
      ),
      renderToStaticMarkup(
        <PosView
          workspace={workspace}
          language={language}
          selectedBranchId="br_kigali_hq"
          onSaleCompleted={noop}
          onAskAiAboutError={() => {}}
        />
      ),
      renderToStaticMarkup(
        <SalesView
          workspace={workspace}
          language={language}
          onSelectReceipt={noopReceipt}
          onRefresh={noop}
        />
      ),
      renderToStaticMarkup(
        <ProductsView
          workspace={workspace}
          language={language}
          selectedBranchId="br_kigali_hq"
          onRefresh={noop}
        />
      ),
      renderToStaticMarkup(
        <InventoryView
          workspace={workspace}
          language={language}
          selectedBranchId="br_kigali_hq"
          onNavigate={noopNav}
          onRefresh={noop}
        />
      ),
      renderToStaticMarkup(
        <InventoryIntelligenceView
          workspace={workspace}
          language={language}
          selectedBranchId="br_kigali_hq"
          onNavigate={noopNav}
          onRefresh={noop}
        />
      ),
      renderToStaticMarkup(
        <PurchasesView
          workspace={workspace}
          language={language}
          selectedBranchId="br_kigali_hq"
          onRefresh={noop}
        />
      ),
      renderToStaticMarkup(
        <CustomersView
          workspace={workspace}
          language={language}
          selectedBranchId="br_kigali_hq"
          onRefresh={noop}
        />
      ),
      renderToStaticMarkup(
        <FinanceView
          workspace={workspace}
          language={language}
          selectedBranchId="br_kigali_hq"
          onRefresh={noop}
        />
      ),
      renderToStaticMarkup(
        <EbmComplianceView
          workspace={workspace}
          language={language}
          onSelectReceipt={noopReceipt}
          onRefresh={noop}
        />
      ),
      renderToStaticMarkup(
        <RiskAiCenterView
          workspace={workspace}
          language={language}
          onNavigate={noopNav}
          onRefresh={noop}
        />
      ),
      renderToStaticMarkup(<AuditSecurityView workspace={workspace} language={language} />),
      renderToStaticMarkup(
        <TeamSettingsView workspace={workspace} language={language} onRefresh={noop} />
      ),
      renderToStaticMarkup(<SpecAnalysisView language={language} onNavigate={noopNav} />),
    ];

    assert.equal(viewHtmls.length, 14);
    for (const html of viewHtmls) {
      assert.ok(html.length > 100);
    }

    // Verify key Kigali domain elements rendered
    assert.ok(viewHtmls[1].includes('Inyange Fresh Milk 1L') || viewHtmls[1].includes('Amata ya Inyange 1L'));
    assert.ok(viewHtmls[9].includes('EBM v2.1'));
  }
});

test('All 4 AI Inventory Intelligence sub-panels render all 12 features cleanly including Low Data readiness', () => {
  const workspace = buildFixtureWorkspace();
  // Add one brand-new SKU with zero sales to verify Low Data transparency renders cleanly
  const newProduct: Product = {
    ...workspace.products[0],
    id: 'prd_new_sku',
    name: 'Brand New Spice Jar',
    nameRw: 'Ikirungo Gishya',
    sku: 'SPC-999',
    archivedAt: null,
  };
  const report = analyzeInventoryIntelligence({
    nowIso,
    lookbackDays: 30,
    branchFilterId: 'br_kigali_hq',
    purchasingBudgetRwf: 250000,
    branches: workspace.branches,
    categories: workspace.categories,
    products: [...workspace.products, newProduct],
    allBranchBalances: [
      ...workspace.allBranchBalances,
      { businessId: workspace.business.id, branchId: 'br_kigali_hq', productId: newProduct.id, quantity: 10, updatedAt: nowIso },
    ],
    allBranchMovements: workspace.allBranchStockMovements,
    allBranchSales: workspace.allBranchSales,
    suppliers: workspace.suppliers,
    allBranchPurchases: workspace.allBranchPurchases,
    batches: workspace.inventoryBatches,
    alertRecords: workspace.inventoryAlerts,
    transferRecords: workspace.stockTransfers,
  });

  const alertsHtml = renderToStaticMarkup(
    <AlertsAndPredictionsPanel
      report={report}
      language="en"
      canManageAlerts={true}
      onUpdateAlertStatus={async () => {}}
    />
  );
  assert.ok(alertsHtml.includes('Inyange Fresh Milk 1L'));
  assert.ok(alertsHtml.includes('SPC-999'));
  assert.ok(alertsHtml.includes('Low Data'));

  const perfHtml = renderToStaticMarkup(
    <PerformanceAndExpiryPanel
      report={report}
      language="en"
      products={workspace.products}
      suppliers={workspace.suppliers}
      branches={workspace.branches}
      defaultBranchId="br_kigali_hq"
      canAdjustStock={true}
      onCreateBatch={async () => {}}
      onDisposeBatch={async () => {}}
    />
  );
  assert.ok(perfHtml.includes('INY-LOT-01'));
  assert.ok(perfHtml.includes('FEFO'));

  const optHtml = renderToStaticMarkup(
    <OptimizationAndPurchasingPanel
      report={report}
      language="en"
      branches={workspace.branches}
      suppliers={workspace.suppliers}
      selectedBranchId="br_kigali_hq"
      budgetCapRwf={250000}
      onBudgetCapChange={() => {}}
      canApproveTransfers={true}
      canCreateDraftPo={true}
      onApproveTransfer={async () => {}}
      onCreateDraftPo={async () => {}}
      onNavigateToPurchases={() => {}}
    />
  );
  assert.ok(optHtml.includes('Inyange Industries Ltd'));
  assert.ok(optHtml.includes('EcoSolar Home Lantern') || optHtml.includes('Nyabugogo Trade Hub'));

  const assistantHtml = renderToStaticMarkup(
    <AssistantAndSimulatorPanel
      report={report}
      language="en"
      products={workspace.products}
      branches={workspace.branches}
      allBranchBalances={workspace.allBranchBalances}
      canUseAssistant={true}
      onAskAi={async () => ({
        answer: 'ok',
        highlights: [],
        recommendedActions: [],
        suggestedSection: 'alerts',
        dataCaveat: '',
      })}
    />
  );
  assert.ok(assistantHtml.includes('Which products might run out soon?'));
  assert.ok(assistantHtml.includes('What-If'));
});

test('EbmReceiptModal and POS/Sales advanced controls render cleanly with split payments and credit notes', () => {
  const workspace = buildFixtureWorkspace();
  const baseSale = workspace.sales[0];
  const splitSale: Sale = {
    ...baseSale,
    paymentReference: 'SPLIT Cash:10000 + MoMo:5000',
    ebm: {
      ...baseSale.ebm,
      splitPayments: [
        { method: 'cash', amount: baseSale.total - 5000, reference: null },
        { method: 'mtn_momo', amount: 5000, reference: 'MOMO-8821' },
      ],
    },
  };
  const creditNote = {
    id: 'ret_test_1',
    businessId: workspace.business.id,
    branchId: splitSale.branchId,
    saleId: splitSale.id,
    originalReceiptNumber: splitSale.receiptNumber,
    creditNoteNumber: `CRN-${splitSale.receiptNumber}-1`,
    customerId: splitSale.customerId,
    customerName: splitSale.customerName,
    refundMethod: 'cash' as const,
    refundSubtotal: 1000,
    refundVat: 180,
    refundLevy: 0,
    refundTotal: 1180,
    refundCogs: 700,
    reason: 'Damaged bottle',
    ebmSignature: 'SIG-CRN-1234',
    ebmInternalData: 'INT-CRN-1',
    qrPayload: 'SMSRWANDA|CRN|TEST',
    actorUserId: workspace.user.id,
    actorName: workspace.user.displayName,
    items: [
      {
        productId: splitSale.items[0].productId,
        productName: splitSale.items[0].productName,
        sku: splitSale.items[0].sku,
        quantity: 1,
        unitPrice: splitSale.items[0].unitPrice,
        unitCostSnapshot: splitSale.items[0].unitCostSnapshot,
        taxCategory: splitSale.items[0].taxCategory,
        taxAmount: 180,
        lineTotal: 1180,
      },
    ],
    createdAt: nowIso,
  };

  for (const language of ['en', 'rw'] as const) {
    const receiptHtml = renderToStaticMarkup(
      <EbmReceiptModal
        sale={splitSale}
        business={workspace.business}
        language={language}
        saleReturns={[creditNote]}
        onClose={() => {}}
      />
    );
    assert.ok(receiptHtml.includes('80mm Thermal'));
    assert.ok(receiptHtml.includes('58mm Thermal'));
    assert.ok(receiptHtml.includes('https://wa.me/?text='));
    assert.ok(receiptHtml.includes('MOMO-8821'));
    assert.ok(receiptHtml.includes(creditNote.creditNoteNumber));

    const posHtml = renderToStaticMarkup(
      <PosView
        workspace={workspace}
        language={language}
        selectedBranchId="br_kigali_hq"
        onSaleCompleted={() => {}}
      />
    );
    assert.ok(posHtml.includes('Barcode'));
    assert.ok(posHtml.includes('Split') || posHtml.includes('Kwishyura Uburyo Bwinshi'));
  }
});

