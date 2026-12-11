import { roundRwf } from './money';
import type {
  Business,
  CashSession,
  Customer,
  CustomerLedgerEntry,
  DetectedRisk,
  InventoryBalance,
  Product,
  RiskSeverity,
  Sale,
} from './types';

const SEVERITY_ORDER: Record<RiskSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export interface RiskEvaluationInput {
  business: Business;
  products: Product[];
  inventoryBalances: InventoryBalance[];
  sales: Sale[];
  cashSessions: CashSession[];
  customers: Customer[];
  customerLedger: CustomerLedgerEntry[];
  auditValid?: boolean;
}

export interface RiskSummaryMetrics {
  totalRisks: number;
  criticalCount: number;
  highCount: number;
  totalExposureRwf: number;
}

/**
 * Pure deterministic risk detector for Rwanda retail & EBM operations.
 * Inspects live Cloud Firestore state for stockout, pricing margin, cash drawer variance,
 * credit exposure, fiscal governance, and security risks.
 */
export function evaluateWorkspaceRisks(input: RiskEvaluationInput): {
  risks: DetectedRisk[];
  metrics: RiskSummaryMetrics;
} {
  const risks: DetectedRisk[] = [];

  // 1. Security & Fiscal Policy checks
  if (input.auditValid === false) {
    risks.push({
      id: 'risk_audit_chain_integrity',
      category: 'security',
      severity: 'critical',
      titleRw: 'Umurongo w’Ubugenzuzi bwa SHA-256 Ukeneye Isuzuma',
      titleEn: 'SHA-256 Audit Chain Integrity Warning',
      descriptionRw: 'Hari itandukaniro ryabonetse mu gitabo cy’ubugenzuzi. Genzura ako kanya umenye impamvu.',
      descriptionEn: 'An audit hash-chain mismatch was detected. Run server verification immediately.',
      impactRwf: 0,
      recommendedActionTab: 'auditSecurity',
      actionLabelRw: 'Genzura Igitabo cya SHA-256',
      actionLabelEn: 'Verify SHA-256 Ledger',
      metadata: { check: 'audit_chain' },
    });
  }

  if (input.business.allowNegativeStock) {
    risks.push({
      id: 'risk_negative_stock_enabled',
      category: 'security',
      severity: 'high',
      titleRw: 'Kugurisha Ububiko Bwagiye Munsi ya Zero Biremewe',
      titleEn: 'Negative Stock Sales Enabled',
      descriptionRw:
        'Kwemerera kugurisha ibicuruzwa bitari mu bubiko bishobora gutera ikinyuranyo cy’imisoro n’imari.',
      descriptionEn:
        'Allowing sales when inventory is zero can create inventory shrinkage and EBM reconciliation mismatches.',
      impactRwf: 0,
      recommendedActionTab: 'teamSettings',
      actionLabelRw: 'Funga mu Igenamiterere',
      actionLabelEn: 'Disable in Settings',
      metadata: { allowNegativeStock: true },
    });
  }

  if (input.business.ebmMode === 'sandbox_simulation') {
    risks.push({
      id: 'risk_ebm_sandbox_mode',
      category: 'fiscal',
      severity: 'low',
      titleRw: 'EBM Iri mu Buryo bw’Icyitegererezo (Sandbox)',
      titleEn: 'EBM Running in Sandbox Mode',
      descriptionRw:
        'Inyemezabuguzi za EBM v2.1 zirasinywa mu buryo bw’icyitegererezo. Injiza ibyangombwa bya RRA VSDC/SDC muri "EBM & Imisoro (RRA)" kugira ngo utangire imirimo yemewe.',
      descriptionEn:
        'Receipts are signed in sandbox mode. Open EBM & Tax Compliance to connect certified RRA VSDC/SDC credentials and activate Production Mode.',
      impactRwf: 0,
      recommendedActionTab: 'ebm',
      actionLabelRw: 'Huza na RRA / Tangiza EBM',
      actionLabelEn: 'Connect RRA Credentials',
      metadata: { sdcId: input.business.ebmSdcId, tin: input.business.tin },
    });
  }

  // 2. Inventory stockout & reorder risk
  for (const product of input.products) {
    if (!product.isActive) continue;
    const totalQty = input.inventoryBalances
      .filter((b) => b.productId === product.id)
      .reduce((sum, b) => sum + b.quantity, 0);

    if (totalQty <= 0) {
      const estExposure = roundRwf(Math.max(1, product.reorderLevel) * product.sellingPrice);
      risks.push({
        id: `risk_stockout_${product.id}`,
        category: 'inventory',
        severity: 'critical',
        titleRw: `Ububiko bwashize: ${product.nameRw}`,
        titleEn: `Out of Stock: ${product.name}`,
        descriptionRw: `Igicuruzwa ${product.sku} cyashize mu bubiko (0 ${product.unit}). Ongera ububiko vuba kugira ngo utabura abakiriya.`,
        descriptionEn: `SKU ${product.sku} has 0 ${product.unit} on hand. Issue a replenishment purchase order immediately.`,
        impactRwf: estExposure,
        recommendedActionTab: 'purchases',
        actionLabelRw: 'Tumiza Ibicuruzwa',
        actionLabelEn: 'Create Purchase Order',
        metadata: { sku: product.sku, currentQty: totalQty, reorderLevel: product.reorderLevel },
      });
    } else if (totalQty <= product.reorderLevel) {
      const gap = Math.max(1, product.reorderLevel * 2 - totalQty);
      const estExposure = roundRwf(gap * product.sellingPrice);
      risks.push({
        id: `risk_lowstock_${product.id}`,
        category: 'inventory',
        severity: 'medium',
        titleRw: `Ububiko buri hasi: ${product.nameRw} (${totalQty} ${product.unit})`,
        titleEn: `Low Stock: ${product.name} (${totalQty} ${product.unit})`,
        descriptionRw: `Hasigaye ${totalQty} gusa munsi y’urugero rwo gutumiza (${product.reorderLevel}).`,
        descriptionEn: `On-hand quantity (${totalQty}) is at or below reorder threshold (${product.reorderLevel}).`,
        impactRwf: estExposure,
        recommendedActionTab: 'purchases',
        actionLabelRw: 'Ongera Ububiko',
        actionLabelEn: 'Replenish Stock',
        metadata: { sku: product.sku, currentQty: totalQty, reorderLevel: product.reorderLevel },
      });
    }

    // 3. Pricing / Margin erosion risk (accounting for inclusive VAT)
    const netSelling =
      product.taxCategory === 'B_VAT_18' && input.business.taxMode === 'inclusive'
        ? roundRwf(product.sellingPrice / 1.18)
        : product.sellingPrice;
    if (netSelling <= product.unitCost) {
      const lossPerUnit = product.unitCost - netSelling;
      risks.push({
        id: `risk_margin_${product.id}`,
        category: 'pricing',
        severity: 'high',
        titleRw: `Igihombo ku giciro: ${product.nameRw}`,
        titleEn: `Negative Margin Pricing: ${product.name}`,
        descriptionRw: `Igiciro nyakuri (hatarimo TVA) ni ${netSelling.toLocaleString()} RWF mu gihe ikiguzi ari ${product.unitCost.toLocaleString()} RWF.`,
        descriptionEn: `Net selling price (${netSelling.toLocaleString()} RWF) is at or below unit cost (${product.unitCost.toLocaleString()} RWF).`,
        impactRwf: roundRwf(lossPerUnit * Math.max(1, totalQty)),
        recommendedActionTab: 'products',
        actionLabelRw: 'Kosora Igiciro',
        actionLabelEn: 'Review Pricing',
        metadata: { sku: product.sku, netSelling, unitCost: product.unitCost },
      });
    }
  }

  // 4. Cash variance & unclosed shift risks
  for (const session of input.cashSessions) {
    if (session.status === 'closed' && session.variance !== null && session.variance !== 0) {
      const absVar = Math.abs(session.variance);
      risks.push({
        id: `risk_cash_var_${session.id}`,
        category: 'cash',
        severity: absVar >= 5000 ? 'high' : 'medium',
        titleRw: `Ikinyuranyo mu Isanduku (${session.cashierName})`,
        titleEn: `Cash Drawer Variance (${session.cashierName})`,
        descriptionRw: `Isanduku yafunzwe ifite ikinyuranyo cya ${session.variance.toLocaleString()} RWF ugereranyije n’amafaranga yari ateganyijwe.`,
        descriptionEn: `Closed shift recorded a cash variance of ${session.variance.toLocaleString()} RWF versus expected drawer balance.`,
        impactRwf: absVar,
        recommendedActionTab: 'finance',
        actionLabelRw: 'Reba Isanduku',
        actionLabelEn: 'Inspect Cash Shift',
        metadata: { sessionId: session.id, variance: session.variance, cashier: session.cashierName },
      });
    }
  }

  // 5. Customer Credit Risk
  const balanceByCustomer = new Map<string, number>();
  for (const entry of input.customerLedger) {
    const delta = entry.entryType === 'credit_charge' ? entry.amount : -entry.amount;
    balanceByCustomer.set(entry.customerId, (balanceByCustomer.get(entry.customerId) ?? 0) + delta);
  }
  for (const customer of input.customers) {
    const balance = balanceByCustomer.get(customer.id) ?? 0;
    if (balance >= 25000) {
      risks.push({
        id: `risk_credit_${customer.id}`,
        category: 'credit',
        severity: balance >= 100000 ? 'high' : 'medium',
        titleRw: `Ideni ry’Umukiriya: ${customer.name}`,
        titleEn: `Outstanding Customer Credit: ${customer.name}`,
        descriptionRw: `Umukiriya ${customer.name} afite ideni rya ${balance.toLocaleString()} RWF ritarishyurwa.`,
        descriptionEn: `${customer.name} carries an unpaid balance of ${balance.toLocaleString()} RWF.`,
        impactRwf: balance,
        recommendedActionTab: 'customers',
        actionLabelRw: 'Andika Ubwishyu',
        actionLabelEn: 'Collect Repayment',
        metadata: { customerId: customer.id, balanceRwf: balance, tin: customer.tin },
      });
    }
  }

  // 6. High-discount or voided sale anomaly review
  for (const sale of input.sales.slice(0, 40)) {
    if (sale.status === 'voided') {
      risks.push({
        id: `risk_void_${sale.id}`,
        category: 'fiscal',
        severity: 'medium',
        titleRw: `Inyemezabuguzi Yahagaritswe: ${sale.receiptNumber}`,
        titleEn: `Voided EBM Receipt: ${sale.receiptNumber}`,
        descriptionRw: `Yateshejwe agaciro na ${sale.voidedByName ?? 'Manager'}: ${sale.voidReason ?? 'Nta mpamvu'}.`,
        descriptionEn: `Receipt voided by ${sale.voidedByName ?? 'Manager'}: ${sale.voidReason ?? 'No reason recorded'}.`,
        impactRwf: sale.total,
        recommendedActionTab: 'ebm',
        actionLabelRw: 'Reba EBM Z-Report',
        actionLabelEn: 'Verify EBM Ledger',
        metadata: { receiptNumber: sale.receiptNumber, totalRwf: sale.total },
      });
    } else if (sale.discountTotal > 0 && sale.total + sale.discountTotal > 0) {
      const ratio = sale.discountTotal / (sale.total + sale.discountTotal);
      if (ratio > 0.1) {
        risks.push({
          id: `risk_disc_${sale.id}`,
          category: 'fiscal',
          severity: 'medium',
          titleRw: `Igabanyirizwa Rinini (${Math.round(ratio * 100)}%): ${sale.receiptNumber}`,
          titleEn: `High Discount (${Math.round(ratio * 100)}%): ${sale.receiptNumber}`,
          descriptionRw: `Hatanzwe igabanyirizwa rya ${sale.discountTotal.toLocaleString()} RWF kuri ${sale.receiptNumber}.`,
          descriptionEn: `Discount of ${sale.discountTotal.toLocaleString()} RWF exceeded 10% review threshold.`,
          impactRwf: sale.discountTotal,
          recommendedActionTab: 'auditSecurity',
          actionLabelRw: 'Genzura mu Bugenzuzi',
          actionLabelEn: 'Review in Audit',
          metadata: { receiptNumber: sale.receiptNumber, discountRwf: sale.discountTotal },
        });
      }
    }
  }

  risks.sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return b.impactRwf - a.impactRwf;
  });

  const metrics: RiskSummaryMetrics = {
    totalRisks: risks.length,
    criticalCount: risks.filter((r) => r.severity === 'critical').length,
    highCount: risks.filter((r) => r.severity === 'high').length,
    totalExposureRwf: risks.reduce((sum, r) => sum + r.impactRwf, 0),
  };

  return { risks, metrics };
}
