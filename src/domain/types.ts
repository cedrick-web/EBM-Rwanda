export type Language = 'rw' | 'en';

export type MembershipRole =
  | 'owner'
  | 'manager'
  | 'accountant'
  | 'cashier'
  | 'stock_manager'
  | 'auditor';

export type Permission =
  | 'view_dashboard'
  | 'pos_sell'
  | 'pos_discount_high'
  | 'void_sale'
  | 'manage_products'
  | 'adjust_stock'
  | 'receive_purchase'
  | 'manage_customers'
  | 'manage_suppliers'
  | 'manage_expenses'
  | 'manage_cash_sessions'
  | 'view_financial_reports'
  | 'view_ebm'
  | 'view_audit_logs'
  | 'verify_security'
  | 'manage_team'
  | 'manage_settings'
  | 'manage_risks'
  | 'use_ai_assistant';

export type TaxCategory = 'B_VAT_18' | 'A_EXEMPT' | 'C_ZERO';
export type TaxMode = 'inclusive' | 'exclusive';

export type PaymentMethod =
  | 'cash'
  | 'mtn_momo'
  | 'airtel_money'
  | 'card'
  | 'bank_transfer'
  | 'credit';

export type PaymentStatus = 'pending' | 'confirmed' | 'failed' | 'reversed' | 'refunded';

export type SaleStatus = 'posted' | 'partially_paid' | 'paid' | 'voided' | 'refunded';

export type StockMovementType =
  | 'opening'
  | 'purchase_receipt'
  | 'sale'
  | 'sale_return'
  | 'damage'
  | 'adjustment'
  | 'transfer_in'
  | 'transfer_out';

export type EbmDeviceType = 'vsdc_cloud' | 'hardware_sdc';

export interface EbmVaultSummary {
  id: string;
  businessId: string;
  status: 'active' | 'revoked';
  deviceType: EbmDeviceType;
  endpointUrl: string;
  apiKeyMasked: string;
  certFingerprint: string;
  verifiedAt: string;
  updatedByUid: string;
  updatedAt: string;
}

export interface Business {
  id: string;
  name: string;
  legalName: string;
  tin: string;
  phone: string;
  email: string;
  address: string;
  currencyCode: 'RWF';
  timezone: 'Africa/Kigali';
  taxMode: TaxMode;
  localLevyRate?: number;
  ebmMode: 'sandbox_simulation' | 'production_verified';
  ebmMrc: string;
  ebmSdcId: string;
  ebmBranchCode?: string;
  ebmCertSerial?: string | null;
  ebmVerifiedAt?: string | null;
  ebmEndpointUrl?: string | null;
  ebmKeyPreview?: string | null;
  ebmDeviceType?: EbmDeviceType;
  receiptPrefix: string;
  receiptFooter: string;
  allowNegativeStock: boolean;
}

export interface Branch {
  id: string;
  businessId: string;
  name: string;
  code: string;
  phone: string;
  address: string;
  isActive: boolean;
}

export interface UserProfile {
  id: string;
  businessId: string;
  branchId: string | null;
  email: string;
  displayName: string;
  phone: string;
  role: MembershipRole;
  status: 'active' | 'suspended';
  preferredLanguage: Language;
  lastLoginAt: string | null;
}

export interface Category {
  id: string;
  businessId: string;
  name: string;
  nameRw: string;
  description: string;
  isActive: boolean;
}

export interface Product {
  id: string;
  businessId: string;
  categoryId: string;
  name: string;
  nameRw: string;
  sku: string;
  barcode: string;
  unit: string;
  unitCost: number;
  sellingPrice: number;
  reorderLevel: number;
  taxCategory: TaxCategory;
  isActive: boolean;
  archivedAt: string | null;
  updatedAt: string;
  preferredSupplierId?: string | null;
  leadTimeDays?: number;
  safetyStockDays?: number;
  targetCoverDays?: number;
  moq?: number;
  trackExpiry?: boolean;
  fifoFefoPolicy?: 'fifo' | 'fefo';
}

export interface InventoryBalance {
  businessId: string;
  branchId: string;
  productId: string;
  quantity: number;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  businessId: string;
  branchId: string;
  productId: string;
  productName: string;
  movementType: StockMovementType;
  quantityDelta: number;
  balanceAfter: number;
  unitCostSnapshot: number;
  sourceType: 'sale' | 'purchase' | 'adjustment' | 'void' | 'opening' | 'transfer';
  sourceId: string;
  reason: string;
  actorUserId: string;
  actorName: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  businessId: string;
  name: string;
  tin: string;
  phone: string;
  email: string;
  address: string;
  isActive: boolean;
  leadTimeDays?: number;
  reliabilityScore?: number;
  qualityRating?: number;
  moqDefault?: number;
  paymentTerms?: string;
}

export interface PurchaseItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface Purchase {
  id: string;
  businessId: string;
  branchId: string;
  supplierId: string;
  supplierName: string;
  referenceNumber: string;
  status: 'draft' | 'received' | 'cancelled';
  subtotal: number;
  total: number;
  items: PurchaseItem[];
  receivedByName: string | null;
  receivedAt: string | null;
  createdAt: string;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  tin: string;
  phone: string;
  email: string;
  address: string;
  isActive: boolean;
}

export interface CustomerLedgerEntry {
  id: string;
  businessId: string;
  customerId: string;
  branchId: string;
  entryType: 'credit_charge' | 'repayment';
  amount: number;
  reference: string;
  paymentMethod?: PaymentMethod;
  actorName: string;
  createdAt: string;
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  unitCostSnapshot: number;
  discountAmount: number;
  taxCategory: TaxCategory;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface SplitPaymentAllocation {
  method: PaymentMethod;
  amount: number;
  reference?: string | null;
}

export interface EBMReceiptData {
  ebmVersion: 'EBM v2.1';
  sdcId: string;
  mrc: string;
  receiptCounter: number;
  totalCounter: number;
  internalData: string;
  receiptSignature: string;
  qrPayload: string;
  cisDateTime: string;
  taxpayerTin: string;
  customerTin: string | null;
  taxBreakdown: {
    exemptA: number;
    taxableB: number;
    vatB18: number;
    zeroRatedC: number;
    localLevy?: number;
  };
  encryptedPayloadDigest: string;
  syncStatus: 'verified_sandbox' | 'verified_production' | 'queued_offline';
  splitPayments?: SplitPaymentAllocation[];
}

export interface Sale {
  id: string;
  businessId: string;
  branchId: string;
  branchName: string;
  customerId: string | null;
  customerName: string | null;
  customerTin: string | null;
  cashierUserId: string;
  cashierName: string;
  receiptNumber: string;
  status: SaleStatus;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  localLevyRate?: number;
  localLevyAmount?: number;
  total: number;
  cogsTotal: number;
  grossProfit: number;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string | null;
  idempotencyKey: string;
  items: SaleItem[];
  ebm: EBMReceiptData;
  voidReason: string | null;
  voidedByName: string | null;
  voidedAt: string | null;
  createdAt: string;
}

export interface Expense {
  id: string;
  businessId: string;
  branchId: string;
  category: string;
  description: string;
  payee: string;
  amount: number;
  paymentMethod: PaymentMethod;
  expenseDate: string;
  referenceNumber: string;
  createdByName: string;
  createdAt: string;
}

export interface CashSession {
  id: string;
  businessId: string;
  branchId: string;
  cashierUserId: string;
  cashierName: string;
  openingAmount: number;
  cashSalesTotal: number;
  cashExpensesTotal: number;
  expectedClosingAmount: number;
  actualClosingAmount: number | null;
  variance: number | null;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt: string | null;
  notes: string;
}

export interface AuditLogEntry {
  id: string;
  sequence: number;
  businessId: string;
  branchId: string | null;
  actorUserId: string;
  actorName: string;
  actorRole: MembershipRole;
  action: string;
  entityType: string;
  entityId: string;
  severity: 'info' | 'warning' | 'critical';
  requestId: string;
  summary: string;
  metadataEncrypted: boolean;
  metadataCipherPreview: string;
  metadataSafe: Record<string, string | number | boolean | null>;
  previousHash: string;
  entryHash: string;
  createdAt: string;
}

export interface AuditVerificationResult {
  valid: boolean;
  totalEntries: number;
  verifiedCount: number;
  brokenSequence: number | null;
  checkedAt: string;
}

export interface DashboardSummary {
  totalSalesCount: number;
  grossSales: number;
  discountTotal: number;
  netSales: number;
  vatCollected: number;
  localLevyCollected?: number;
  cogsTotal: number;
  grossProfit: number;
  operatingExpenses: number;
  netOperatingIncome: number;
  stockValuationCost: number;
  stockValuationRetail: number;
  lowStockCount: number;
  outstandingCredit: number;
  paymentTotals: Record<PaymentMethod, number>;
}

export type RiskCategory = 'inventory' | 'pricing' | 'cash' | 'credit' | 'fiscal' | 'security';
export type RiskSeverity = 'critical' | 'high' | 'medium' | 'low';
export type RiskStatus = 'open' | 'mitigating' | 'resolved';

export interface DetectedRisk {
  id: string;
  category: RiskCategory;
  severity: RiskSeverity;
  titleRw: string;
  titleEn: string;
  descriptionRw: string;
  descriptionEn: string;
  impactRwf: number;
  recommendedActionTab:
    | 'inventory'
    | 'purchases'
    | 'products'
    | 'finance'
    | 'customers'
    | 'ebm'
    | 'auditSecurity'
    | 'teamSettings';
  actionLabelRw: string;
  actionLabelEn: string;
  metadata: Record<string, string | number | boolean | null>;
}

export interface AiMitigationPlan {
  rootCause: string;
  immediateSteps: string[];
  preventiveControl: string;
  impactEstimate?: string;
  targetTab: string;
  generatedAt: string;
  model: string;
}

export interface RiskCaseRecord {
  id: string;
  businessId: string;
  riskId: string;
  category: RiskCategory;
  severity: RiskSeverity;
  status: RiskStatus;
  title: string;
  mitigationNotes: string;
  aiPlanSummary: string;
  actorUserId: string;
  actorName: string;
  updatedAt: string;
}

export type InventoryBatchStatus = 'active' | 'exhausted' | 'expired' | 'disposed';

export interface InventoryBatch {
  id: string;
  businessId: string;
  branchId: string;
  productId: string;
  batchNumber: string;
  quantityReceived: number;
  quantityRemaining: number;
  unitCost: number;
  receivedAtIso: string;
  expiryDateIso: string | null;
  supplierId: string | null;
  sourcePurchaseId: string | null;
  status: InventoryBatchStatus;
  notes: string;
}

export type InventoryAlertType =
  | 'low_stock'
  | 'stockout_predicted'
  | 'overstock'
  | 'dead_stock'
  | 'expiry_risk'
  | 'movement_anomaly';

export type InventoryAlertPriority = 'critical' | 'high' | 'medium' | 'low';
export type InventoryAlertStatus = 'open' | 'acknowledged' | 'resolved';

export interface InventoryAlertRecord {
  id: string;
  businessId: string;
  alertKey: string;
  alertType: InventoryAlertType;
  priority: InventoryAlertPriority;
  status: InventoryAlertStatus;
  productId: string | null;
  branchId: string | null;
  title: string;
  summary: string;
  metricValueRwf: number;
  actionNotes: string;
  actorUserId: string;
  actorName: string;
  updatedAt: string;
}

export type StockTransferStatus = 'suggested' | 'approved' | 'completed' | 'cancelled';

export interface StockTransferRecord {
  id: string;
  businessId: string;
  fromBranchId: string;
  toBranchId: string;
  productId: string;
  productName: string;
  quantity: number;
  estimatedTransferCostRwf: number;
  netSavingsRwf: number;
  status: StockTransferStatus;
  reason: string;
  requestedByUid: string;
  requestedByName: string;
  approvedByName: string | null;
  completedAtIso: string | null;
  createdAt: string;
}

export interface SaleReturnItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  unitCostSnapshot: number;
  taxCategory: TaxCategory;
  taxAmount: number;
  lineTotal: number;
}

export interface SaleReturnRecord {
  id: string;
  businessId: string;
  branchId: string;
  saleId: string;
  originalReceiptNumber: string;
  creditNoteNumber: string;
  customerId: string | null;
  customerName: string | null;
  refundMethod: PaymentMethod;
  refundSubtotal: number;
  refundVat: number;
  refundLevy: number;
  refundTotal: number;
  refundCogs: number;
  reason: string;
  items: SaleReturnItem[];
  ebmSignature: string;
  ebmInternalData: string;
  qrPayload: string;
  actorUserId: string;
  actorName: string;
  createdAt: string;
}

export interface ZReportSummary {
  sessionId: string;
  branchId: string;
  branchName: string;
  cashierName: string;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt: string | null;
  openingAmount: number;
  salesCount: number;
  voidedCount: number;
  returnsCount: number;
  grossSalesTotal: number;
  discountsTotal: number;
  returnsTotal: number;
  netSalesTotal: number;
  vatCollected: number;
  localLevyCollected: number;
  cashExpensesTotal: number;
  paymentTotals: Record<PaymentMethod, number>;
  cashRefundsTotal: number;
  expectedCashDrawer: number;
  actualCashDrawer: number | null;
  variance: number | null;
}

