import type { User as FirebaseUser } from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { clampLocalLevyRate, roundRwf } from '../domain/money';
import {
  type QueuedOfflineSale,
  applyOptimisticSaleToBalances,
  createOfflineQueuedSale,
  isNetworkUnavailableError,
} from '../domain/offlineQueue';
import { hasPermission } from '../domain/security';
import type {
  AiMitigationPlan,
  AuditLogEntry,
  AuditVerificationResult,
  Branch,
  Business,
  CashSession,
  Category,
  Customer,
  CustomerLedgerEntry,
  DashboardSummary,
  EBMReceiptData,
  EbmDeviceType,
  EbmVaultSummary,
  Expense,
  InventoryBalance,
  Language,
  MembershipRole,
  PaymentMethod,
  Product,
  Purchase,
  PurchaseItem,
  RiskCaseRecord,
  RiskCategory,
  RiskSeverity,
  RiskStatus,
  Sale,
  SaleItem,
  StockMovement,
  Supplier,
  TaxCategory,
  TaxMode,
  UserProfile,
} from '../domain/types';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import {
  enqueueOfflineSale,
  flushOfflineSalesQueue,
  getQueuedSalesForBusiness,
  loadWorkspaceCache,
  markCloudSyncedNow,
  saveWorkspaceCache,
} from './offlineStorage';

export interface WorkspaceBundle {
  user: UserProfile;
  business: Business;
  branches: Branch[];
  activeBranchId: string | null;
  categories: Category[];
  products: Product[];
  inventoryBalances: InventoryBalance[];
  stockMovements: StockMovement[];
  suppliers: Supplier[];
  purchases: Purchase[];
  customers: Customer[];
  customerLedger: CustomerLedgerEntry[];
  sales: Sale[];
  expenses: Expense[];
  cashSessions: CashSession[];
  riskCases: RiskCaseRecord[];
  team: UserProfile[];
  summary: DashboardSummary;
  ebmVault?: EbmVaultSummary | null;
  loadedFromOfflineCache?: boolean;
}

export interface EbmVerifyPreviewResult {
  verified: boolean;
  tin: string;
  sdcId: string;
  mrc: string;
  branchCode: string;
  receiptPrefix: string;
  deviceType: EbmDeviceType;
  endpointUrl: string;
  apiKeyMasked: string;
  certSerial: string;
  encryptedVaultBlob: string;
  verifiedAt: string;
  sampleSignature: string;
  sampleInternalData: string;
  sampleQrPayload: string;
  cryptoStatus: { encryptionConfigured: boolean; ebmSigningConfigured: boolean };
}

const GENESIS_HASH = 'GENESIS_000000000000000000000000000000000000000000000000000000000000';

function genId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}

function toIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    return new Date(Number((value as { seconds: number }).seconds) * 1000).toISOString();
  }
  return new Date().toISOString();
}

async function callServerCrypto<T>(endpoint: string, payload: unknown): Promise<T> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required for cloud cryptographic operations.');
  }
  const idToken = await currentUser.getIdToken();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string };
  } & T;
  if (!res.ok) {
    throw new Error(json.error?.message || json.error?.code || `HTTP ${res.status}`);
  }
  return json as T;
}

interface SealedAuditResponse {
  sealedEntries: Array<{
    id: string;
    sequence: number;
    businessId: string;
    branchId: string | null;
    actorUserId: string;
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
    createdAtIso: string;
  }>;
  lastSequence: number;
  lastHash: string;
}

interface SealedEbmResponse {
  timestamp: string;
  receiptNumber: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  localLevyRate?: number;
  localLevyAmount?: number;
  total: number;
  cogsTotal: number;
  grossProfit: number;
  items: SaleItem[];
  ebm: EBMReceiptData;
}

export type BootstrapResult =
  | { status: 'ready'; businessId: string; role: MembershipRole; preferredLanguage: Language }
  | { status: 'needs_workspace'; preferredLanguage: Language };

function mapMemberToUserProfile(raw: Record<string, unknown>): UserProfile {
  return {
    id: String(raw.id),
    businessId: String(raw.businessId),
    branchId: typeof raw.branchId === 'string' && raw.branchId ? raw.branchId : null,
    email: String(raw.email ?? ''),
    displayName: String(raw.displayName ?? ''),
    phone: String(raw.phone ?? ''),
    role: (raw.role as MembershipRole) ?? 'cashier',
    status: raw.status === 'suspended' ? 'suspended' : 'active',
    preferredLanguage: raw.preferredLanguage === 'en' ? 'en' : 'rw',
    lastLoginAt: raw.updatedAt ? toIso(raw.updatedAt) : null,
  };
}

function computeSummary(
  activeSales: Sale[],
  branchExpenses: Expense[],
  balances: InventoryBalance[],
  products: Product[],
  customerLedger: CustomerLedgerEntry[]
): DashboardSummary {
  const validSales = activeSales.filter((s) => s.status !== 'voided');

  let grossSales = 0;
  let discountTotal = 0;
  let vatCollected = 0;
  let localLevyCollected = 0;
  let cogsTotal = 0;
  const paymentTotals: Record<PaymentMethod, number> = {
    cash: 0,
    mtn_momo: 0,
    airtel_money: 0,
    card: 0,
    bank_transfer: 0,
    credit: 0,
  };

  for (const sale of validSales) {
    grossSales += sale.total + sale.discountTotal;
    discountTotal += sale.discountTotal;
    vatCollected += sale.taxTotal;
    localLevyCollected += sale.localLevyAmount ?? 0;
    cogsTotal += sale.cogsTotal;
    paymentTotals[sale.paymentMethod] = (paymentTotals[sale.paymentMethod] ?? 0) + sale.total;
  }

  const netSales = validSales.reduce(
    (acc, s) => acc + (s.total - s.taxTotal - (s.localLevyAmount ?? 0)),
    0
  );
  const grossProfit = netSales - cogsTotal;
  const operatingExpenses = branchExpenses.reduce((acc, e) => acc + e.amount, 0);
  const netOperatingIncome = grossProfit - operatingExpenses;

  let stockValuationCost = 0;
  let stockValuationRetail = 0;
  let lowStockCount = 0;

  for (const product of products.filter((p) => p.isActive)) {
    const productQty = balances
      .filter((b) => b.productId === product.id)
      .reduce((acc, b) => acc + b.quantity, 0);
    stockValuationCost += roundRwf(productQty * product.unitCost);
    stockValuationRetail += roundRwf(productQty * product.sellingPrice);
    if (productQty <= product.reorderLevel) {
      lowStockCount += 1;
    }
  }

  const outstandingCredit = customerLedger.reduce(
    (acc, l) => (l.entryType === 'credit_charge' ? acc + l.amount : acc - l.amount),
    0
  );

  return {
    totalSalesCount: validSales.length,
    grossSales,
    discountTotal,
    netSales,
    vatCollected,
    localLevyCollected,
    cogsTotal,
    grossProfit,
    operatingExpenses,
    netOperatingIncome,
    stockValuationCost,
    stockValuationRetail,
    lowStockCount,
    outstandingCredit: Math.max(0, outstandingCredit),
    paymentTotals,
  };
}

async function overlayOfflineQueueOnBundle(bundle: WorkspaceBundle): Promise<WorkspaceBundle> {
  const queued = await getQueuedSalesForBusiness(bundle.business.id);
  if (queued.length === 0) return bundle;

  let balances = bundle.inventoryBalances;
  const visibleQueuedSales: Sale[] = [];
  const existingKeys = new Set(bundle.sales.map((s) => s.idempotencyKey));

  for (const item of queued) {
    if (existingKeys.has(item.payload.idempotencyKey)) continue;
    if (!bundle.activeBranchId || item.branchId === bundle.activeBranchId) {
      visibleQueuedSales.push(item.previewSale);
    }
    balances = applyOptimisticSaleToBalances(
      balances,
      item.branchId,
      item.payload.items,
      bundle.business.allowNegativeStock,
      item.createdAt
    );
  }

  const mergedSales = [...visibleQueuedSales.reverse(), ...bundle.sales];
  const summary = computeSummary(
    mergedSales,
    bundle.expenses,
    balances,
    bundle.products,
    bundle.customerLedger
  );

  return {
    ...bundle,
    inventoryBalances: balances,
    sales: mergedSales,
    summary,
  };
}

export const cloudApi = {
  async ensureUserSession(
    firebaseUser: FirebaseUser,
    fallbackLang: Language = 'rw'
  ): Promise<BootstrapResult> {
    const uid = firebaseUser.uid;
    const email = (firebaseUser.email ?? '').toLowerCase();
    const displayName = (firebaseUser.displayName || email.split('@')[0] || 'User').slice(0, 120);

    const userRef = doc(db, 'users', uid);
    const piiRef = doc(db, 'users', uid, 'private', 'profile');

    let preferredLanguage: Language = fallbackLang;
    let activeBusinessId: string | null = null;

    try {
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const data = userSnap.data();
        preferredLanguage = data.preferredLanguage === 'en' ? 'en' : 'rw';
        activeBusinessId =
          typeof data.activeBusinessId === 'string' && data.activeBusinessId
            ? data.activeBusinessId
            : null;
      } else if (typeof navigator === 'undefined' || navigator.onLine) {
        await setDoc(userRef, {
          uid,
          displayName,
          activeBusinessId: null,
          preferredLanguage,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (typeof navigator === 'undefined' || navigator.onLine) {
        void setDoc(
          piiRef,
          {
            uid,
            email,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {
          // Non-blocking PII sync
        });
      }
    } catch (err) {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem(`sms_rwanda_boot_${uid}`);
        if (saved && isNetworkUnavailableError(err)) {
          try {
            return JSON.parse(saved) as BootstrapResult;
          } catch {
            // Fall through
          }
        }
      }
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    if (activeBusinessId) {
      const bizRef = doc(db, 'businesses', activeBusinessId);
      const memberRef = doc(db, 'businesses', activeBusinessId, 'members', uid);
      try {
        const [bizSnap, memSnap] = await Promise.all([getDoc(bizRef), getDoc(memberRef)]);
        if (bizSnap.exists() && memSnap.exists()) {
          const memData = memSnap.data();
          if (memData.status === 'suspended') {
            throw new Error('ACCOUNT_SUSPENDED: Your account has been suspended by the business owner.');
          }
          const ready: BootstrapResult = {
            status: 'ready',
            businessId: activeBusinessId,
            role: (memData.role as MembershipRole) ?? 'cashier',
            preferredLanguage,
          };
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(`sms_rwanda_boot_${uid}`, JSON.stringify(ready));
          }
          return ready;
        }
        if (bizSnap.exists() && bizSnap.data().ownerUid === uid) {
          const ready: BootstrapResult = {
            status: 'ready',
            businessId: activeBusinessId,
            role: 'owner',
            preferredLanguage,
          };
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(`sms_rwanda_boot_${uid}`, JSON.stringify(ready));
          }
          return ready;
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('ACCOUNT_SUSPENDED')) {
          throw err;
        }
        if (typeof window !== 'undefined' && isNetworkUnavailableError(err)) {
          const saved = window.localStorage.getItem(`sms_rwanda_boot_${uid}`);
          if (saved) {
            try {
              return JSON.parse(saved) as BootstrapResult;
            } catch {
              // Fall through
            }
          }
        }
        handleFirestoreError(err, OperationType.GET, `businesses/${activeBusinessId}/members/${uid}`);
      }
    }

    // Check pending staff invitations for this verified email
    if (email) {
      try {
        const invQuery = query(
          collection(db, 'invitations'),
          where('email', '==', email),
          where('status', '==', 'pending'),
          limit(1)
        );
        const invSnaps = await getDocs(invQuery);
        if (!invSnaps.empty) {
          const invDoc = invSnaps.docs[0];
          const inv = invDoc.data();
          const bizId = String(inv.businessId);
          const role = (inv.role as MembershipRole) ?? 'cashier';

          const batch = writeBatch(db);
          batch.update(invDoc.ref, { status: 'accepted' });
          batch.set(doc(db, 'businesses', bizId, 'members', uid), {
            id: uid,
            businessId: bizId,
            uid,
            branchId: typeof inv.branchId === 'string' && inv.branchId ? inv.branchId : null,
            inviteId: invDoc.id,
            email,
            displayName,
            phone: '',
            role,
            status: 'active',
            preferredLanguage,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.update(userRef, {
            activeBusinessId: bizId,
            displayName,
            preferredLanguage,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();

          return {
            status: 'ready',
            businessId: bizId,
            role,
            preferredLanguage,
          };
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'invitations');
      }
    }

    // Check if user already owns an existing cloud business
    try {
      const ownedQuery = query(
        collection(db, 'businesses'),
        where('ownerUid', '==', uid),
        limit(1)
      );
      const ownedSnaps = await getDocs(ownedQuery);
      if (!ownedSnaps.empty) {
        const bizId = ownedSnaps.docs[0].id;
        await updateDoc(userRef, {
          activeBusinessId: bizId,
          displayName,
          preferredLanguage,
          updatedAt: serverTimestamp(),
        });
        return {
          status: 'ready',
          businessId: bizId,
          role: 'owner',
          preferredLanguage,
        };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'businesses');
    }

    return { status: 'needs_workspace', preferredLanguage };
  },

  async updateUserLanguage(uid: string, preferredLanguage: Language): Promise<void> {
    const userRef = doc(db, 'users', uid);
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) return;
      await updateDoc(userRef, {
        displayName: String(snap.data().displayName ?? 'User'),
        activeBusinessId: snap.data().activeBusinessId ?? null,
        preferredLanguage,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  },

  async createCustomBusiness(params: {
    businessName: string;
    tin: string;
    taxMode?: TaxMode;
    preferredLanguage: Language;
  }): Promise<string> {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Authentication required.');
    const uid = currentUser.uid;
    const email = (currentUser.email ?? '').toLowerCase();
    const displayName = (currentUser.displayName || email.split('@')[0] || 'Owner').slice(0, 120);

    const bizId = genId('biz');
    const branchId = genId('br');
    const catId = genId('cat');
    const cleanTin = (params.tin.trim() || '100000000').replace(/[^0-9A-Za-z-]/g, '').slice(0, 20);
    const cleanName = params.businessName.trim().slice(0, 120);

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: 0,
      initialPreviousHash: GENESIS_HASH,
      entries: [
        {
          businessId: bizId,
          branchId,
          action: 'BUSINESS_CREATED',
          entityType: 'business',
          entityId: bizId,
          severity: 'info',
          summary: `Created cloud business "${cleanName}" (TIN: ${cleanTin})`,
          metadataSafe: { tin: cleanTin, taxMode: params.taxMode ?? 'inclusive', branchId },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId), {
      id: bizId,
      name: cleanName,
      legalName: cleanName,
      tin: cleanTin,
      phone: '',
      email,
      address: 'Kigali, Rwanda',
      currencyCode: 'RWF',
      timezone: 'Africa/Kigali',
      taxMode: params.taxMode ?? 'inclusive',
      localLevyRate: 0,
      ebmMode: 'sandbox_simulation',
      ebmMrc: `MRC-RW-${Math.floor(100000 + Math.random() * 899999)}`,
      ebmSdcId: `SDC${Math.floor(10000000 + Math.random() * 89999999)}`,
      ebmBranchCode: '00',
      ebmCertSerial: null,
      ebmVerifiedAt: null,
      receiptPrefix: 'SMS',
      receiptFooter: 'Murakoze guhaha! Inyemezabuguzi yemejwe na SMS Rwanda EBM.',
      allowNegativeStock: false,
      ownerUid: uid,
      nextReceiptCounter: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'members', uid), {
      id: uid,
      businessId: bizId,
      uid,
      branchId: null,
      inviteId: null,
      email,
      displayName,
      phone: '',
      role: 'owner',
      status: 'active',
      preferredLanguage: params.preferredLanguage,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'branches', branchId), {
      id: branchId,
      businessId: bizId,
      name: 'Main Branch (HQ)',
      code: 'HQ-01',
      phone: '',
      address: 'Kigali, Rwanda',
      isActive: true,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'categories', catId), {
      id: catId,
      businessId: bizId,
      name: 'General Retail',
      nameRw: 'Ibicuruzwa Rusange',
      description: 'Default retail category',
      isActive: true,
      createdAt: serverTimestamp(),
    });

    const supId = genId('sup');
    batch.set(doc(db, 'businesses', bizId, 'suppliers', supId), {
      id: supId,
      businessId: bizId,
      name: 'Kigali Wholesale Supply',
      tin: '',
      phone: '',
      email: '',
      address: 'Kigali, Rwanda',
      isActive: true,
      createdAt: serverTimestamp(),
    });

    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: displayName,
      actorRole: 'owner',
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      id: 'head',
      businessId: bizId,
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid), {
      displayName,
      activeBusinessId: bizId,
      preferredLanguage: params.preferredLanguage,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      return bizId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}`);
    }
  },

  async seedKigaliCloudWorkspace(preferredLanguage: Language = 'rw'): Promise<string> {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Authentication required.');
    const uid = currentUser.uid;
    const email = (currentUser.email ?? '').toLowerCase();
    const displayName = (currentUser.displayName || 'Uwimana Jean Claude').slice(0, 120);

    const bizId = genId('biz');
    const branchHq = 'br_kigali_hq';
    const branchNya = 'br_nyabugogo';
    const tin = '104829310';
    const sdcId = 'SDC001048293';
    const mrc = 'MRC-RW-004821';

    const productsSeed: Array<{
      id: string;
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
      hqQty: number;
      nyaQty: number;
    }> = [
      { id: 'prd_inyange_milk', categoryId: 'cat_beverages', name: 'Inyange Fresh Milk 1L', nameRw: 'Amata ya Inyange 1L', sku: 'INY-1001', barcode: '6161100140011', unit: 'pack', unitCost: 1100, sellingPrice: 1500, reorderLevel: 20, taxCategory: 'A_EXEMPT', hqQty: 51, nyaQty: 28 },
      { id: 'prd_gorilla_coffee', categoryId: 'cat_beverages', name: 'Gorilla Highland Coffee 250g', nameRw: 'Ikawa ya Gorilla 250g', sku: 'GOR-2004', barcode: '6161100250048', unit: 'bag', unitCost: 4200, sellingPrice: 6500, reorderLevel: 12, taxCategory: 'B_VAT_18', hqQty: 23, nyaQty: 14 },
      { id: 'prd_azam_flour', categoryId: 'cat_groceries', name: 'Azam Wheat Flour 2kg', nameRw: 'Ifarini ya Azam 2kg', sku: 'AZM-3002', barcode: '6161100300201', unit: 'bag', unitCost: 2300, sellingPrice: 3000, reorderLevel: 18, taxCategory: 'A_EXEMPT', hqQty: 40, nyaQty: 22 },
      { id: 'prd_basmati_rice', categoryId: 'cat_groceries', name: 'Kigali Gold Rice 5kg', nameRw: 'Umuceri wa Kigali Gold 5kg', sku: 'RIC-3015', barcode: '6161100301505', unit: 'sack', unitCost: 6800, sellingPrice: 8800, reorderLevel: 15, taxCategory: 'A_EXEMPT', hqQty: 31, nyaQty: 16 },
      { id: 'prd_cooking_oil', categoryId: 'cat_groceries', name: 'Sunflower Cooking Oil 2L', nameRw: 'Amavuta yo guteka 2L', sku: 'OIL-3044', barcode: '6161100304401', unit: 'bottle', unitCost: 4100, sellingPrice: 5500, reorderLevel: 14, taxCategory: 'B_VAT_18', hqQty: 22, nyaQty: 12 },
      { id: 'prd_inyange_water', categoryId: 'cat_beverages', name: 'Inyange Mineral Water 1.5L', nameRw: 'Amazi ya Inyange 1.5L', sku: 'WAT-1015', barcode: '6161100101500', unit: 'bottle', unitCost: 450, sellingPrice: 700, reorderLevel: 30, taxCategory: 'B_VAT_18', hqQty: 91, nyaQty: 48 },
      { id: 'prd_solar_lamp', categoryId: 'cat_hardware', name: 'EcoSolar Home Lantern', nameRw: 'Itara rya Solar Eco', sku: 'SOL-5008', barcode: '6161100500802', unit: 'unit', unitCost: 11500, sellingPrice: 16500, reorderLevel: 6, taxCategory: 'C_ZERO', hqQty: 4, nyaQty: 9 },
      { id: 'prd_extension_cord', categoryId: 'cat_hardware', name: 'Surge Protected Power Strip 4-Way', nameRw: 'Rallonge y’Amashanyarazi 4-Way', sku: 'ELC-5021', barcode: '6161100502103', unit: 'unit', unitCost: 6200, sellingPrice: 9500, reorderLevel: 8, taxCategory: 'B_VAT_18', hqQty: 7, nyaQty: 10 },
      { id: 'prd_sulfo_soap', categoryId: 'cat_cosmetics', name: 'Sulfo Family Soap Pack (4x)', nameRw: 'Isabune ya Sulfo (4)', sku: 'SLF-4010', barcode: '6161100401009', unit: 'pack', unitCost: 1800, sellingPrice: 2600, reorderLevel: 20, taxCategory: 'B_VAT_18', hqQty: 35, nyaQty: 20 },
      { id: 'prd_hand_sanitizer', categoryId: 'cat_cosmetics', name: 'Kigali Care Gel 500ml', nameRw: 'Umuti w’Intoki 500ml', sku: 'HYG-4022', barcode: '6161100402204', unit: 'bottle', unitCost: 2200, sellingPrice: 3500, reorderLevel: 10, taxCategory: 'B_VAT_18', hqQty: 18, nyaQty: 15 },
    ];

    // Seal 2 EBM sales via server crypto endpoints
    const [sale1Sealed, sale2Sealed] = await Promise.all([
      callServerCrypto<SealedEbmResponse>('/api/crypto/seal-ebm', {
        businessId: bizId,
        tin,
        sdcId,
        mrc,
        receiptPrefix: 'KPR',
        receiptCounter: 101,
        taxMode: 'inclusive',
        customerTin: '105441209',
        discountTotal: 0,
        role: 'owner',
        items: [
          {
            productId: 'prd_gorilla_coffee',
            productName: 'Ikawa ya Gorilla 250g',
            sku: 'GOR-2004',
            quantity: 3,
            unitPrice: 6500,
            unitCostSnapshot: 4200,
            taxCategory: 'B_VAT_18',
          },
          {
            productId: 'prd_inyange_milk',
            productName: 'Amata ya Inyange 1L',
            sku: 'INY-1001',
            quantity: 3,
            unitPrice: 1500,
            unitCostSnapshot: 1100,
            taxCategory: 'A_EXEMPT',
          },
        ],
      }),
      callServerCrypto<SealedEbmResponse>('/api/crypto/seal-ebm', {
        businessId: bizId,
        tin,
        sdcId,
        mrc,
        receiptPrefix: 'KPR',
        receiptCounter: 102,
        taxMode: 'inclusive',
        customerTin: null,
        discountTotal: 0,
        role: 'owner',
        items: [
          {
            productId: 'prd_cooking_oil',
            productName: 'Amavuta yo guteka 2L',
            sku: 'OIL-3044',
            quantity: 2,
            unitPrice: 5500,
            unitCostSnapshot: 4100,
            taxCategory: 'B_VAT_18',
          },
          {
            productId: 'prd_basmati_rice',
            productName: 'Umuceri wa Kigali Gold 5kg',
            sku: 'RIC-3015',
            quantity: 1,
            unitPrice: 8800,
            unitCostSnapshot: 6800,
            taxCategory: 'A_EXEMPT',
          },
          {
            productId: 'prd_inyange_water',
            productName: 'Amazi ya Inyange 1.5L',
            sku: 'WAT-1015',
            quantity: 5,
            unitPrice: 700,
            unitCostSnapshot: 450,
            taxCategory: 'B_VAT_18',
          },
        ],
      }),
    ]);

    const sale1Id = genId('sal');
    const sale2Id = genId('sal');

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: 0,
      initialPreviousHash: GENESIS_HASH,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: 'SECURITY_POLICY_INITIALIZED',
          entityType: 'business',
          entityId: bizId,
          severity: 'info',
          summary: 'Initialized Cloud Firestore, Firebase Auth, AES-256-GCM encryption, and SHA-256 audit chain',
          metadataSafe: { tin, taxMode: 'inclusive', ebmMode: 'sandbox_simulation' },
        },
        {
          businessId: bizId,
          branchId: branchHq,
          action: 'SALE_FINALIZED',
          entityType: 'sale',
          entityId: sale1Id,
          severity: 'info',
          summary: `Issued EBM receipt ${sale1Sealed.receiptNumber} (${sale1Sealed.total} RWF via mtn_momo)`,
          metadataSafe: {
            receiptNumber: sale1Sealed.receiptNumber,
            totalRwf: sale1Sealed.total,
            taxRwf: sale1Sealed.taxTotal,
            paymentMethod: 'mtn_momo',
            ebmSignature: sale1Sealed.ebm.receiptSignature,
          },
        },
        {
          businessId: bizId,
          branchId: branchHq,
          action: 'SALE_FINALIZED',
          entityType: 'sale',
          entityId: sale2Id,
          severity: 'info',
          summary: `Issued EBM receipt ${sale2Sealed.receiptNumber} (${sale2Sealed.total} RWF via cash)`,
          metadataSafe: {
            receiptNumber: sale2Sealed.receiptNumber,
            totalRwf: sale2Sealed.total,
            taxRwf: sale2Sealed.taxTotal,
            paymentMethod: 'cash',
            ebmSignature: sale2Sealed.ebm.receiptSignature,
          },
        },
      ],
    });

    const batch = writeBatch(db);

    batch.set(doc(db, 'businesses', bizId), {
      id: bizId,
      name: 'Kigali Prime Retail Ltd',
      legalName: 'Kigali Prime Retail & Distribution Ltd',
      tin,
      phone: '+250 788 310 450',
      email: 'finance@kigaliprime.rw',
      address: 'KN 78 St, Kigali Heights, Gasabo, Kigali',
      currencyCode: 'RWF',
      timezone: 'Africa/Kigali',
      taxMode: 'inclusive',
      localLevyRate: 0,
      ebmMode: 'sandbox_simulation',
      ebmMrc: mrc,
      ebmSdcId: sdcId,
      ebmBranchCode: '00',
      ebmCertSerial: null,
      ebmVerifiedAt: null,
      receiptPrefix: 'KPR',
      receiptFooter: 'Murakoze guhaha! Inyemezabuguzi yemejwe na RRA EBM v2.1.',
      allowNegativeStock: false,
      ownerUid: uid,
      nextReceiptCounter: 103,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'members', uid), {
      id: uid,
      businessId: bizId,
      uid,
      branchId: null,
      inviteId: null,
      email,
      displayName,
      phone: '+250 788 310 451',
      role: 'owner',
      status: 'active',
      preferredLanguage,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'branches', branchHq), {
      id: branchHq,
      businessId: bizId,
      name: 'Kigali Heights (HQ)',
      code: 'KGL-HQ',
      phone: '+250 788 310 450',
      address: 'Kigali Heights, Kimihurura',
      isActive: true,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'branches', branchNya), {
      id: branchNya,
      businessId: bizId,
      name: 'Nyabugogo Trade Hub',
      code: 'NYB-02',
      phone: '+250 788 310 499',
      address: 'Nyabugogo Market Rd, Nyarugenge',
      isActive: true,
      createdAt: serverTimestamp(),
    });

    const categoriesSeed = [
      { id: 'cat_beverages', name: 'Beverages & Dairy', nameRw: 'Ibinyobwa n’Amata', description: 'Inyange, Bralirwa, coffee and tea' },
      { id: 'cat_groceries', name: 'Staple Groceries', nameRw: 'Ibiribwa by’Ibanze', description: 'Flour, rice, cooking oil, sugar' },
      { id: 'cat_hardware', name: 'Hardware & Home', nameRw: 'Ibikoresho by’Inzu', description: 'Solar lamps, tools, electrical' },
      { id: 'cat_cosmetics', name: 'Personal Care', nameRw: 'Isuku n’Ubuzima', description: 'Soaps, lotions, hygiene' },
    ];
    for (const c of categoriesSeed) {
      batch.set(doc(db, 'businesses', bizId, 'categories', c.id), {
        ...c,
        businessId: bizId,
        isActive: true,
        createdAt: serverTimestamp(),
      });
    }

    for (const p of productsSeed) {
      batch.set(doc(db, 'businesses', bizId, 'products', p.id), {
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const [bId, qty] of [
        [branchHq, p.hqQty],
        [branchNya, p.nyaQty],
      ] as const) {
        const balId = `${bId}__${p.id}`;
        batch.set(doc(db, 'businesses', bizId, 'inventoryBalances', balId), {
          id: balId,
          businessId: bizId,
          branchId: bId,
          productId: p.id,
          quantity: qty,
          updatedAt: serverTimestamp(),
        });

        const movId = genId('mov');
        batch.set(doc(db, 'businesses', bizId, 'stockMovements', movId), {
          id: movId,
          businessId: bizId,
          branchId: bId,
          productId: p.id,
          productName: p.nameRw,
          movementType: 'opening',
          quantityDelta: qty,
          balanceAfter: qty,
          unitCostSnapshot: p.unitCost,
          sourceType: 'opening',
          sourceId: bizId,
          reason: 'Opening verified physical stock count',
          actorUserId: uid,
          actorName: displayName,
          createdAt: serverTimestamp(),
        });
      }
    }

    const suppliersSeed = [
      { id: 'sup_inyange', name: 'Inyange Industries Ltd', tin: '100024891', phone: '+250 788 301 900', email: 'orders@inyange.rw', address: 'Masaka, Kicukiro, Kigali' },
      { id: 'sup_bakhresa', name: 'Bakhresa Grain Milling Rwanda', tin: '102994012', phone: '+250 788 308 112', email: 'sales@bakhresa.rw', address: 'Kigali Special Economic Zone' },
      { id: 'sup_sulfo', name: 'Sulfo Rwanda Industries', tin: '100001824', phone: '+250 788 300 410', email: 'supply@sulfo.rw', address: 'Nyarugenge, Kigali' },
    ];
    for (const sup of suppliersSeed) {
      batch.set(doc(db, 'businesses', bizId, 'suppliers', sup.id), {
        ...sup,
        businessId: bizId,
        isActive: true,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'businesses', bizId, 'purchases', 'pur_seed_001'), {
      id: 'pur_seed_001',
      businessId: bizId,
      branchId: branchHq,
      supplierId: 'sup_inyange',
      supplierName: 'Inyange Industries Ltd',
      referenceNumber: 'PO-2026-1101',
      status: 'received',
      subtotal: 120000,
      total: 120000,
      items: [
        { id: 'pi_1', productId: 'prd_inyange_milk', productName: 'Amata ya Inyange 1L', quantity: 60, unitCost: 1100, lineTotal: 66000 },
        { id: 'pi_2', productId: 'prd_inyange_water', productName: 'Amazi ya Inyange 1.5L', quantity: 120, unitCost: 450, lineTotal: 54000 },
      ],
      receivedByName: displayName,
      receivedAt: new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const customersSeed = [
      { id: 'cus_horizon', name: 'Horizon Hospitality Group', tin: '105441209', phone: '+250 788 400 912', email: 'procurement@horizon.rw', address: 'Kimihurura, Kigali' },
      { id: 'cus_umucyo', name: 'Umucyo Cooperative', tin: '108931044', phone: '+250 788 712 304', email: 'finance@umucyo.rw', address: 'Remera, Gasabo' },
      { id: 'cus_gasana', name: 'Gasana Olivier', tin: '', phone: '+250 783 220 981', email: 'gasana@gmail.com', address: 'Kacyiru, Kigali' },
    ];
    for (const c of customersSeed) {
      batch.set(doc(db, 'businesses', bizId, 'customers', c.id), {
        ...c,
        businessId: bizId,
        isActive: true,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'businesses', bizId, 'customerLedger', 'cld_1'), {
      id: 'cld_1',
      businessId: bizId,
      customerId: 'cus_horizon',
      branchId: branchHq,
      entryType: 'credit_charge',
      amount: 49500,
      reference: 'KPR-000100',
      actorName: displayName,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', bizId, 'customerLedger', 'cld_2'), {
      id: 'cld_2',
      businessId: bizId,
      customerId: 'cus_horizon',
      branchId: branchHq,
      entryType: 'repayment',
      amount: 20000,
      reference: 'MOMO-REC-8812',
      paymentMethod: 'mtn_momo',
      actorName: displayName,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'expenses', 'exp_1'), {
      id: 'exp_1',
      businessId: bizId,
      branchId: branchHq,
      category: 'Uburyo bw’Amashanyarazi (REG)',
      description: 'Cashpower electricity top-up for Kigali Heights shop',
      payee: 'Rwanda Energy Group (REG)',
      amount: 35000,
      paymentMethod: 'mtn_momo',
      expenseDate: new Date().toISOString().slice(0, 10),
      referenceNumber: 'REG-994012',
      createdByName: displayName,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', bizId, 'expenses', 'exp_2'), {
      id: 'exp_2',
      businessId: bizId,
      branchId: branchHq,
      category: 'Internet & POS Fiber',
      description: 'Monthly fiber connectivity for EBM & POS terminals',
      payee: 'MTN Rwanda Business',
      amount: 28000,
      paymentMethod: 'bank_transfer',
      expenseDate: new Date().toISOString().slice(0, 10),
      referenceNumber: 'MTN-FBR-4410',
      createdByName: displayName,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'cashSessions', 'csh_1'), {
      id: 'csh_1',
      businessId: bizId,
      branchId: branchHq,
      cashierUserId: uid,
      cashierName: displayName,
      openingAmount: 50000,
      cashSalesTotal: sale2Sealed.total,
      cashExpensesTotal: 0,
      expectedClosingAmount: 50000 + sale2Sealed.total,
      actualClosingAmount: null,
      variance: null,
      status: 'open',
      openedAt: new Date().toISOString(),
      closedAt: null,
      notes: 'Morning shift Kigali Heights counter 1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'sales', sale1Id), {
      id: sale1Id,
      businessId: bizId,
      branchId: branchHq,
      branchName: 'Kigali Heights (HQ)',
      customerId: 'cus_horizon',
      customerName: 'Horizon Hospitality Group',
      customerTin: '105441209',
      cashierUserId: uid,
      cashierName: displayName,
      receiptNumber: sale1Sealed.receiptNumber,
      status: 'paid',
      subtotal: sale1Sealed.subtotal,
      discountTotal: sale1Sealed.discountTotal,
      taxTotal: sale1Sealed.taxTotal,
      localLevyRate: sale1Sealed.localLevyRate ?? 0,
      localLevyAmount: sale1Sealed.localLevyAmount ?? 0,
      total: sale1Sealed.total,
      cogsTotal: sale1Sealed.cogsTotal,
      grossProfit: sale1Sealed.grossProfit,
      amountPaid: sale1Sealed.total,
      paymentMethod: 'mtn_momo',
      paymentStatus: 'confirmed',
      paymentReference: 'MOMO-261128-0041',
      idempotencyKey: 'seed-sale-001',
      items: sale1Sealed.items,
      ebm: sale1Sealed.ebm,
      voidReason: null,
      voidedByName: null,
      voidedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'sales', sale2Id), {
      id: sale2Id,
      businessId: bizId,
      branchId: branchHq,
      branchName: 'Kigali Heights (HQ)',
      customerId: null,
      customerName: null,
      customerTin: null,
      cashierUserId: uid,
      cashierName: displayName,
      receiptNumber: sale2Sealed.receiptNumber,
      status: 'paid',
      subtotal: sale2Sealed.subtotal,
      discountTotal: sale2Sealed.discountTotal,
      taxTotal: sale2Sealed.taxTotal,
      localLevyRate: sale2Sealed.localLevyRate ?? 0,
      localLevyAmount: sale2Sealed.localLevyAmount ?? 0,
      total: sale2Sealed.total,
      cogsTotal: sale2Sealed.cogsTotal,
      grossProfit: sale2Sealed.grossProfit,
      amountPaid: sale2Sealed.total,
      paymentMethod: 'cash',
      paymentStatus: 'confirmed',
      paymentReference: null,
      idempotencyKey: 'seed-sale-002',
      items: sale2Sealed.items,
      ebm: sale2Sealed.ebm,
      voidReason: null,
      voidedByName: null,
      voidedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const auditItem of sealedAudit.sealedEntries) {
      batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
        ...auditItem,
        actorName: displayName,
        actorRole: 'owner',
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      id: 'head',
      businessId: bizId,
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid), {
      displayName,
      activeBusinessId: bizId,
      preferredLanguage,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      return bizId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}`);
    }
  },

  async getWorkspace(businessId: string, branchFilter?: string | null): Promise<WorkspaceBundle> {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Authentication required.');
    const uid = currentUser.uid;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const cached = await loadWorkspaceCache<WorkspaceBundle>(businessId, branchFilter);
      if (cached) {
        return overlayOfflineQueueOnBundle({
          ...cached.bundle,
          loadedFromOfflineCache: true,
        });
      }
    }

    let businessSnap;
    try {
      businessSnap = await getDoc(doc(db, 'businesses', businessId));
    } catch (err) {
      if (isNetworkUnavailableError(err)) {
        const cached = await loadWorkspaceCache<WorkspaceBundle>(businessId, branchFilter);
        if (cached) {
          return overlayOfflineQueueOnBundle({
            ...cached.bundle,
            loadedFromOfflineCache: true,
          });
        }
      }
      handleFirestoreError(err, OperationType.GET, `businesses/${businessId}`);
    }
    if (!businessSnap.exists()) {
      throw new Error('BUSINESS_NOT_FOUND');
    }
    const rawBiz = businessSnap.data();
    const business: Business = {
      id: businessSnap.id,
      name: String(rawBiz.name),
      legalName: String(rawBiz.legalName),
      tin: String(rawBiz.tin),
      phone: String(rawBiz.phone ?? ''),
      email: String(rawBiz.email ?? ''),
      address: String(rawBiz.address ?? ''),
      currencyCode: 'RWF',
      timezone: 'Africa/Kigali',
      taxMode: rawBiz.taxMode === 'exclusive' ? 'exclusive' : 'inclusive',
      localLevyRate: clampLocalLevyRate(typeof rawBiz.localLevyRate === 'number' ? rawBiz.localLevyRate : 0),
      ebmMode: rawBiz.ebmMode === 'production_verified' ? 'production_verified' : 'sandbox_simulation',
      ebmMrc: String(rawBiz.ebmMrc),
      ebmSdcId: String(rawBiz.ebmSdcId),
      ebmBranchCode: typeof rawBiz.ebmBranchCode === 'string' && rawBiz.ebmBranchCode ? rawBiz.ebmBranchCode : '00',
      ebmCertSerial: typeof rawBiz.ebmCertSerial === 'string' && rawBiz.ebmCertSerial ? rawBiz.ebmCertSerial : null,
      ebmVerifiedAt: typeof rawBiz.ebmVerifiedAt === 'string' && rawBiz.ebmVerifiedAt ? rawBiz.ebmVerifiedAt : null,
      ebmEndpointUrl: typeof rawBiz.ebmEndpointUrl === 'string' && rawBiz.ebmEndpointUrl ? rawBiz.ebmEndpointUrl : null,
      ebmKeyPreview: typeof rawBiz.ebmKeyPreview === 'string' && rawBiz.ebmKeyPreview ? rawBiz.ebmKeyPreview : null,
      ebmDeviceType: rawBiz.ebmDeviceType === 'hardware_sdc' ? 'hardware_sdc' : 'vsdc_cloud',
      receiptPrefix: String(rawBiz.receiptPrefix),
      receiptFooter: String(rawBiz.receiptFooter ?? ''),
      allowNegativeStock: Boolean(rawBiz.allowNegativeStock),
    };

    try {
      const [
        memberSnaps,
        branchSnaps,
        catSnaps,
        prodSnaps,
        balSnaps,
        movSnaps,
        supSnaps,
        purSnaps,
        cusSnaps,
        ledgerSnaps,
        saleSnaps,
        expSnaps,
        sessSnaps,
        riskCaseSnaps,
      ] = await Promise.all([
        getDocs(query(collection(db, 'businesses', businessId, 'members'), limit(100))),
        getDocs(query(collection(db, 'businesses', businessId, 'branches'), limit(50))),
        getDocs(query(collection(db, 'businesses', businessId, 'categories'), limit(100))),
        getDocs(query(collection(db, 'businesses', businessId, 'products'), limit(300))),
        getDocs(query(collection(db, 'businesses', businessId, 'inventoryBalances'), limit(500))),
        getDocs(
          query(
            collection(db, 'businesses', businessId, 'stockMovements'),
            orderBy('createdAt', 'desc'),
            limit(150)
          )
        ),
        getDocs(query(collection(db, 'businesses', businessId, 'suppliers'), limit(100))),
        getDocs(
          query(
            collection(db, 'businesses', businessId, 'purchases'),
            orderBy('createdAt', 'desc'),
            limit(100)
          )
        ),
        getDocs(query(collection(db, 'businesses', businessId, 'customers'), limit(200))),
        getDocs(
          query(
            collection(db, 'businesses', businessId, 'customerLedger'),
            orderBy('createdAt', 'desc'),
            limit(150)
          )
        ),
        getDocs(
          query(
            collection(db, 'businesses', businessId, 'sales'),
            orderBy('createdAt', 'desc'),
            limit(150)
          )
        ),
        getDocs(
          query(
            collection(db, 'businesses', businessId, 'expenses'),
            orderBy('createdAt', 'desc'),
            limit(150)
          )
        ),
        getDocs(
          query(
            collection(db, 'businesses', businessId, 'cashSessions'),
            orderBy('createdAt', 'desc'),
            limit(60)
          )
        ),
        getDocs(
          query(
            collection(db, 'businesses', businessId, 'riskCases'),
            orderBy('updatedAt', 'desc'),
            limit(200)
          )
        ),
      ]);

      const rawMembers = memberSnaps.docs.map((d) => d.data());
      const teamAll = rawMembers.map(mapMemberToUserProfile);
      // Prefer uid-bound profile if an email has both an invite placeholder and accepted uid doc
      const dedupedByEmail = new Map<string, UserProfile>();
      for (const m of teamAll) {
        const key = m.email.toLowerCase();
        const existing = dedupedByEmail.get(key);
        if (!existing || m.id === uid || (!existing.id.startsWith('inv_') ? false : true)) {
          dedupedByEmail.set(key, m);
        }
      }
      const team = Array.from(dedupedByEmail.values());

      const user =
        teamAll.find((m) => m.id === uid) ?? {
          id: uid,
          businessId,
          branchId: null,
          email: currentUser.email ?? '',
          displayName: currentUser.displayName ?? 'Owner',
          phone: '',
          role: 'owner' as MembershipRole,
          status: 'active' as const,
          preferredLanguage: 'rw' as Language,
          lastLoginAt: null,
        };

      const allBranches: Branch[] = branchSnaps.docs.map((d) => {
        const b = d.data();
        return {
          id: d.id,
          businessId,
          name: String(b.name),
          code: String(b.code),
          phone: String(b.phone ?? ''),
          address: String(b.address ?? ''),
          isActive: Boolean(b.isActive),
        };
      });

      const accessibleBranches =
        user.branchId === null
          ? allBranches
          : allBranches.filter((b) => b.id === user.branchId);

      const activeBranchId =
        branchFilter && accessibleBranches.some((b) => b.id === branchFilter)
          ? branchFilter
          : user.branchId ?? null;

      const filterBranch = <T extends { branchId: string }>(arr: T[]) =>
        activeBranchId
          ? arr.filter((item) => item.branchId === activeBranchId)
          : arr.filter((item) => accessibleBranches.some((b) => b.id === item.branchId));

      const categories: Category[] = catSnaps.docs.map((d) => {
        const c = d.data();
        return {
          id: d.id,
          businessId,
          name: String(c.name),
          nameRw: String(c.nameRw),
          description: String(c.description ?? ''),
          isActive: Boolean(c.isActive),
        };
      });

      const products: Product[] = prodSnaps.docs.map((d) => {
        const p = d.data();
        return {
          id: d.id,
          businessId,
          categoryId: String(p.categoryId),
          name: String(p.name),
          nameRw: String(p.nameRw),
          sku: String(p.sku),
          barcode: String(p.barcode ?? ''),
          unit: String(p.unit),
          unitCost: Number(p.unitCost),
          sellingPrice: Number(p.sellingPrice),
          reorderLevel: Number(p.reorderLevel),
          taxCategory: (p.taxCategory as TaxCategory) ?? 'B_VAT_18',
          isActive: Boolean(p.isActive),
          archivedAt: typeof p.archivedAt === 'string' ? p.archivedAt : null,
          updatedAt: toIso(p.updatedAt),
        };
      });

      const inventoryBalances = filterBranch(
        balSnaps.docs.map((d) => {
          const b = d.data();
          return {
            businessId,
            branchId: String(b.branchId),
            productId: String(b.productId),
            quantity: Number(b.quantity),
            updatedAt: toIso(b.updatedAt),
          };
        })
      );

      const stockMovements = filterBranch(
        movSnaps.docs.map((d) => {
          const m = d.data();
          return {
            id: d.id,
            businessId,
            branchId: String(m.branchId),
            productId: String(m.productId),
            productName: String(m.productName),
            movementType: m.movementType,
            quantityDelta: Number(m.quantityDelta),
            balanceAfter: Number(m.balanceAfter),
            unitCostSnapshot: Number(m.unitCostSnapshot),
            sourceType: m.sourceType,
            sourceId: String(m.sourceId),
            reason: String(m.reason),
            actorUserId: String(m.actorUserId),
            actorName: String(m.actorName),
            createdAt: toIso(m.createdAt),
          } as StockMovement;
        })
      );

      const suppliers: Supplier[] = supSnaps.docs.map((d) => {
        const s = d.data();
        return {
          id: d.id,
          businessId,
          name: String(s.name),
          tin: String(s.tin ?? ''),
          phone: String(s.phone ?? ''),
          email: String(s.email ?? ''),
          address: String(s.address ?? ''),
          isActive: Boolean(s.isActive),
        };
      });

      const purchases = filterBranch(
        purSnaps.docs.map((d) => {
          const p = d.data();
          return {
            id: d.id,
            businessId,
            branchId: String(p.branchId),
            supplierId: String(p.supplierId),
            supplierName: String(p.supplierName),
            referenceNumber: String(p.referenceNumber),
            status: p.status,
            subtotal: Number(p.subtotal),
            total: Number(p.total),
            items: (p.items as PurchaseItem[]) ?? [],
            receivedByName: typeof p.receivedByName === 'string' ? p.receivedByName : null,
            receivedAt: typeof p.receivedAt === 'string' ? p.receivedAt : null,
            createdAt: toIso(p.createdAt),
          } as Purchase;
        })
      );

      const customers: Customer[] = cusSnaps.docs.map((d) => {
        const c = d.data();
        return {
          id: d.id,
          businessId,
          name: String(c.name),
          tin: String(c.tin ?? ''),
          phone: String(c.phone ?? ''),
          email: String(c.email ?? ''),
          address: String(c.address ?? ''),
          isActive: Boolean(c.isActive),
        };
      });

      const customerLedger: CustomerLedgerEntry[] = ledgerSnaps.docs.map((d) => {
        const l = d.data();
        return {
          id: d.id,
          businessId,
          customerId: String(l.customerId),
          branchId: String(l.branchId),
          entryType: l.entryType,
          amount: Number(l.amount),
          reference: String(l.reference),
          paymentMethod: l.paymentMethod as PaymentMethod | undefined,
          actorName: String(l.actorName),
          createdAt: toIso(l.createdAt),
        };
      });

      const sales = filterBranch(
        saleSnaps.docs.map((d) => {
          const s = d.data();
          return {
            id: d.id,
            businessId,
            branchId: String(s.branchId),
            branchName: String(s.branchName),
            customerId: typeof s.customerId === 'string' ? s.customerId : null,
            customerName: typeof s.customerName === 'string' ? s.customerName : null,
            customerTin: typeof s.customerTin === 'string' ? s.customerTin : null,
            cashierUserId: String(s.cashierUserId),
            cashierName: String(s.cashierName),
            receiptNumber: String(s.receiptNumber),
            status: s.status,
            subtotal: Number(s.subtotal),
            discountTotal: Number(s.discountTotal),
            taxTotal: Number(s.taxTotal),
            localLevyRate: typeof s.localLevyRate === 'number' ? s.localLevyRate : 0,
            localLevyAmount: typeof s.localLevyAmount === 'number' ? s.localLevyAmount : 0,
            total: Number(s.total),
            cogsTotal: Number(s.cogsTotal),
            grossProfit: Number(s.grossProfit),
            amountPaid: Number(s.amountPaid),
            paymentMethod: s.paymentMethod,
            paymentStatus: s.paymentStatus,
            paymentReference: typeof s.paymentReference === 'string' ? s.paymentReference : null,
            idempotencyKey: String(s.idempotencyKey),
            items: (s.items as SaleItem[]) ?? [],
            ebm: s.ebm as EBMReceiptData,
            voidReason: typeof s.voidReason === 'string' ? s.voidReason : null,
            voidedByName: typeof s.voidedByName === 'string' ? s.voidedByName : null,
            voidedAt: typeof s.voidedAt === 'string' ? s.voidedAt : null,
            createdAt: toIso(s.createdAt),
          } as Sale;
        })
      );

      const expenses = filterBranch(
        expSnaps.docs.map((d) => {
          const e = d.data();
          return {
            id: d.id,
            businessId,
            branchId: String(e.branchId),
            category: String(e.category),
            description: String(e.description ?? ''),
            payee: String(e.payee),
            amount: Number(e.amount),
            paymentMethod: e.paymentMethod,
            expenseDate: String(e.expenseDate),
            referenceNumber: String(e.referenceNumber ?? ''),
            createdByName: String(e.createdByName),
            createdAt: toIso(e.createdAt),
          } as Expense;
        })
      );

      const cashSessions = filterBranch(
        sessSnaps.docs.map((d) => {
          const c = d.data();
          return {
            id: d.id,
            businessId,
            branchId: String(c.branchId),
            cashierUserId: String(c.cashierUserId),
            cashierName: String(c.cashierName),
            openingAmount: Number(c.openingAmount),
            cashSalesTotal: Number(c.cashSalesTotal),
            cashExpensesTotal: Number(c.cashExpensesTotal),
            expectedClosingAmount: Number(c.expectedClosingAmount),
            actualClosingAmount:
              typeof c.actualClosingAmount === 'number' ? c.actualClosingAmount : null,
            variance: typeof c.variance === 'number' ? c.variance : null,
            status: c.status,
            openedAt: String(c.openedAt),
            closedAt: typeof c.closedAt === 'string' ? c.closedAt : null,
            notes: String(c.notes ?? ''),
          } as CashSession;
        })
      );

      const riskCases: RiskCaseRecord[] = riskCaseSnaps.docs.map((d) => {
        const r = d.data();
        return {
          id: d.id,
          businessId,
          riskId: String(r.riskKey ?? d.id),
          title: String(r.title),
          category: (r.category as RiskCategory) ?? 'fiscal',
          severity: (r.severity as RiskSeverity) ?? 'medium',
          status: (r.status as RiskStatus) ?? 'open',
          mitigationNotes: typeof r.mitigationNotes === 'string' ? r.mitigationNotes : '',
          aiPlanSummary: typeof r.aiPlanSummary === 'string' ? r.aiPlanSummary : '',
          actorUserId: String(r.actorUserId ?? ''),
          actorName: String(r.actorName ?? ''),
          updatedAt: String(r.updatedAtIso ?? toIso(r.updatedAt)),
        };
      });

      const summary = computeSummary(sales, expenses, inventoryBalances, products, customerLedger);

      let ebmVault: EbmVaultSummary | null = null;
      if (hasPermission(user.role, 'manage_settings')) {
        try {
          const vaultSnap = await getDoc(doc(db, 'businesses', businessId, 'ebmCredentials', 'active'));
          if (vaultSnap.exists()) {
            const v = vaultSnap.data();
            ebmVault = {
              id: vaultSnap.id,
              businessId,
              status: v.status === 'revoked' ? 'revoked' : 'active',
              deviceType: v.deviceType === 'hardware_sdc' ? 'hardware_sdc' : 'vsdc_cloud',
              endpointUrl: String(v.endpointUrl ?? ''),
              apiKeyMasked: String(v.apiKeyMasked ?? ''),
              certFingerprint: String(v.certFingerprint ?? ''),
              verifiedAt: String(v.verifiedAt ?? ''),
              updatedByUid: String(v.updatedByUid ?? ''),
              updatedAt: toIso(v.updatedAt),
            };
          }
        } catch {
          // Owner-only vault fetch is non-blocking offline or if absent
        }
      }

      const bundle: WorkspaceBundle = {
        user,
        business,
        branches: accessibleBranches,
        activeBranchId,
        categories,
        products,
        inventoryBalances,
        stockMovements,
        suppliers,
        purchases,
        customers,
        customerLedger,
        sales,
        expenses,
        cashSessions,
        riskCases,
        team,
        summary,
        ebmVault,
        loadedFromOfflineCache: false,
      };

      await saveWorkspaceCache(businessId, branchFilter, bundle);
      markCloudSyncedNow();

      return overlayOfflineQueueOnBundle(bundle);
    } catch (err) {
      if (isNetworkUnavailableError(err)) {
        const cached = await loadWorkspaceCache<WorkspaceBundle>(businessId, branchFilter);
        if (cached) {
          return overlayOfflineQueueOnBundle({
            ...cached.bundle,
            loadedFromOfflineCache: true,
          });
        }
      }
      handleFirestoreError(err, OperationType.LIST, `businesses/${businessId}`);
    }
  },

  async finalizeSale(
    workspace: WorkspaceBundle,
    payload: {
      branchId: string;
      customerId: string | null;
      paymentMethod: PaymentMethod;
      paymentReference: string | null;
      discountTotal: number;
      localLevyRate?: number;
      idempotencyKey: string;
      items: Array<{ productId: string; quantity: number }>;
    }
  ): Promise<{ sale: Sale; deduplicated: boolean; queuedOffline?: boolean }> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'pos_sell')) {
      throw new Error('FORBIDDEN: Your role cannot complete POS sales.');
    }

    const branch = workspace.branches.find((b) => b.id === payload.branchId);
    if (!branch) throw new Error('BRANCH_NOT_FOUND');
    if (payload.items.length === 0) throw new Error('EMPTY_CART');

    const customer = payload.customerId
      ? workspace.customers.find((c) => c.id === payload.customerId) ?? null
      : null;
    if (payload.paymentMethod === 'credit' && !customer) {
      throw new Error('CUSTOMER_REQUIRED_FOR_CREDIT');
    }

    const queueSaleLocally = async (): Promise<{
      sale: Sale;
      deduplicated: boolean;
      queuedOffline: boolean;
    }> => {
      if (!workspace.business.allowNegativeStock) {
        for (const reqItem of payload.items) {
          const bal = workspace.inventoryBalances.find(
            (b) => b.branchId === branch.id && b.productId === reqItem.productId
          );
          const avail = bal?.quantity ?? 0;
          if (avail < reqItem.quantity) {
            const prod = workspace.products.find((p) => p.id === reqItem.productId);
            throw new Error(`INSUFFICIENT_STOCK:${prod?.nameRw ?? reqItem.productId}:${avail}`);
          }
        }
      }
      const queuedItem = createOfflineQueuedSale({
        business: workspace.business,
        user,
        branchName: branch.name,
        customer: customer ? { id: customer.id, name: customer.name, tin: customer.tin } : null,
        products: workspace.products,
        payload: {
          branchId: branch.id,
          customerId: payload.customerId,
          paymentMethod: payload.paymentMethod,
          paymentReference: payload.paymentReference,
          discountTotal: payload.discountTotal,
          localLevyRate: clampLocalLevyRate(
            payload.localLevyRate ?? workspace.business.localLevyRate
          ),
          idempotencyKey: payload.idempotencyKey,
          items: payload.items,
        },
      });
      await enqueueOfflineSale(queuedItem);
      return {
        sale: queuedItem.previewSale,
        deduplicated: false,
        queuedOffline: true,
      };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueSaleLocally();
    }

    // Idempotency check in Cloud Firestore
    try {
      const existingQuery = query(
        collection(db, 'businesses', bizId, 'sales'),
        where('idempotencyKey', '==', payload.idempotencyKey),
        limit(1)
      );
      const existingSnap = await getDocs(existingQuery);
      if (!existingSnap.empty) {
        const d = existingSnap.docs[0];
        const s = d.data();
        return {
          deduplicated: true,
          sale: {
            ...(s as unknown as Sale),
            id: d.id,
            createdAt: toIso(s.createdAt),
          },
        };
      }
    } catch (err) {
      if (isNetworkUnavailableError(err)) {
        return queueSaleLocally();
      }
      handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/sales`);
    }

    const ebmItems = payload.items.map((reqItem) => {
      const qty = Number(reqItem.quantity);
      if (!Number.isFinite(qty) || qty <= 0) throw new Error('INVALID_QUANTITY');
      const prod = workspace.products.find((p) => p.id === reqItem.productId && p.isActive);
      if (!prod) throw new Error('PRODUCT_NOT_FOUND');
      return {
        productId: prod.id,
        productName: prod.nameRw,
        sku: prod.sku,
        quantity: qty,
        unitPrice: prod.sellingPrice,
        unitCostSnapshot: prod.unitCost,
        taxCategory: prod.taxCategory,
      };
    });

    const openSessionQuery = query(
      collection(db, 'businesses', bizId, 'cashSessions'),
      where('branchId', '==', branch.id),
      where('status', '==', 'open'),
      limit(1)
    );
    const openSessionSnaps = await getDocs(openSessionQuery);
    const openSessionDocId = openSessionSnaps.empty ? null : openSessionSnaps.docs[0].id;

    // Retry loop if concurrent counter or audit sequence changes mid-flight
    for (let attempt = 0; attempt < 2; attempt++) {
      let bizSnap;
      let headSnap;
      let sealedEbm: SealedEbmResponse;
      let saleId: string;
      let sealedAudit: SealedAuditResponse;

      try {
        bizSnap = await getDoc(doc(db, 'businesses', bizId));
        headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
        if (!bizSnap.exists()) throw new Error('BUSINESS_NOT_FOUND');

        const expectedCounter = Number(bizSnap.data().nextReceiptCounter ?? 1);
        const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
        const lastHash = headSnap.exists()
          ? String(headSnap.data().lastHash ?? GENESIS_HASH)
          : GENESIS_HASH;

        const liveBizData = bizSnap.data();
        const liveEbmMode =
          liveBizData.ebmMode === 'production_verified'
            ? 'production_verified'
            : 'sandbox_simulation';

        sealedEbm = await callServerCrypto<SealedEbmResponse>('/api/crypto/seal-ebm', {
          businessId: bizId,
          tin: String(liveBizData.tin ?? workspace.business.tin),
          sdcId: String(liveBizData.ebmSdcId ?? workspace.business.ebmSdcId),
          mrc: String(liveBizData.ebmMrc ?? workspace.business.ebmMrc),
          ebmMode: liveEbmMode,
          receiptPrefix: String(liveBizData.receiptPrefix ?? workspace.business.receiptPrefix),
          receiptCounter: expectedCounter,
          taxMode: workspace.business.taxMode,
          localLevyRate: clampLocalLevyRate(payload.localLevyRate ?? workspace.business.localLevyRate),
          customerTin: customer?.tin || null,
          discountTotal: payload.discountTotal,
          role: user.role,
          items: ebmItems,
        });

        saleId = genId('sal');
        sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
          initialSequence: lastSeq,
          initialPreviousHash: lastHash,
          entries: [
            {
              businessId: bizId,
              branchId: branch.id,
              action: 'SALE_FINALIZED',
              entityType: 'sale',
              entityId: saleId,
              severity: 'info',
              summary: `Issued EBM receipt ${sealedEbm.receiptNumber} (${sealedEbm.total} RWF via ${payload.paymentMethod})`,
              metadataSafe: {
                receiptNumber: sealedEbm.receiptNumber,
                totalRwf: sealedEbm.total,
                taxRwf: sealedEbm.taxTotal,
                localLevyRwf: sealedEbm.localLevyAmount ?? 0,
                paymentMethod: payload.paymentMethod,
                ebmSignature: sealedEbm.ebm.receiptSignature,
              },
            },
          ],
        });

        const committedSale = await runTransaction(db, async (tx) => {
          const bizRef = doc(db, 'businesses', bizId);
          const headRef = doc(db, 'businesses', bizId, 'auditHead', 'head');
          const txBiz = await tx.get(bizRef);
          const txHead = await tx.get(headRef);
          const currentCounter = Number(txBiz.data()?.nextReceiptCounter ?? 1);
          const currentSeq = txHead.exists() ? Number(txHead.data().lastSequence ?? 0) : 0;
          if (currentCounter !== expectedCounter || currentSeq !== lastSeq) {
            throw new Error('RETRY_CONCURRENT');
          }

          // Read all inventory balances before writes
          const balReads = await Promise.all(
            ebmItems.map(async (item) => {
              const balId = `${branch.id}__${item.productId}`;
              const balRef = doc(db, 'businesses', bizId, 'inventoryBalances', balId);
              const snap = await tx.get(balRef);
              return { item, balId, balRef, snap };
            })
          );

          let txSessionData: Record<string, unknown> | null = null;
          const sessionRef = openSessionDocId
            ? doc(db, 'businesses', bizId, 'cashSessions', openSessionDocId)
            : null;
          if (payload.paymentMethod === 'cash' && sessionRef) {
            const sessSnap = await tx.get(sessionRef);
            if (sessSnap.exists() && sessSnap.data().status === 'open') {
              txSessionData = sessSnap.data();
            }
          }

          for (const { item, balId, balRef, snap } of balReads) {
            const prevQty = snap.exists() ? Number(snap.data().quantity ?? 0) : 0;
            if (!workspace.business.allowNegativeStock && prevQty < item.quantity) {
              throw new Error(`INSUFFICIENT_STOCK:${item.productName}:${prevQty}`);
            }
            const nextQty = prevQty - item.quantity;
            if (snap.exists()) {
              tx.update(balRef, { quantity: nextQty, updatedAt: serverTimestamp() });
            } else {
              tx.set(balRef, {
                id: balId,
                businessId: bizId,
                branchId: branch.id,
                productId: item.productId,
                quantity: nextQty,
                updatedAt: serverTimestamp(),
              });
            }

            const movId = genId('mov');
            tx.set(doc(db, 'businesses', bizId, 'stockMovements', movId), {
              id: movId,
              businessId: bizId,
              branchId: branch.id,
              productId: item.productId,
              productName: item.productName,
              movementType: 'sale',
              quantityDelta: -item.quantity,
              balanceAfter: nextQty,
              unitCostSnapshot: item.unitCostSnapshot,
              sourceType: 'sale',
              sourceId: saleId,
              reason: `POS Sale ${sealedEbm.receiptNumber}`,
              actorUserId: user.id,
              actorName: user.displayName,
              createdAt: serverTimestamp(),
            });
          }

          if (payload.paymentMethod === 'credit' && customer) {
            const cldId = genId('cld');
            tx.set(doc(db, 'businesses', bizId, 'customerLedger', cldId), {
              id: cldId,
              businessId: bizId,
              customerId: customer.id,
              branchId: branch.id,
              entryType: 'credit_charge',
              amount: sealedEbm.total,
              reference: sealedEbm.receiptNumber,
              paymentMethod: 'credit',
              actorName: user.displayName,
              createdAt: serverTimestamp(),
            });
          }

          if (payload.paymentMethod === 'cash' && sessionRef && txSessionData) {
            const nextCashSales = Number(txSessionData.cashSalesTotal ?? 0) + sealedEbm.total;
            const opening = Number(txSessionData.openingAmount ?? 0);
            const cashExp = Number(txSessionData.cashExpensesTotal ?? 0);
            tx.update(sessionRef, {
              cashSalesTotal: nextCashSales,
              expectedClosingAmount: opening + nextCashSales - cashExp,
              updatedAt: serverTimestamp(),
            });
          }

          const saleDoc: Omit<Sale, 'createdAt'> = {
            id: saleId,
            businessId: bizId,
            branchId: branch.id,
            branchName: branch.name,
            customerId: customer?.id ?? null,
            customerName: customer?.name ?? null,
            customerTin: customer?.tin || null,
            cashierUserId: user.id,
            cashierName: user.displayName,
            receiptNumber: sealedEbm.receiptNumber,
            status: payload.paymentMethod === 'credit' ? 'posted' : 'paid',
            subtotal: sealedEbm.subtotal,
            discountTotal: sealedEbm.discountTotal,
            taxTotal: sealedEbm.taxTotal,
            localLevyRate: sealedEbm.localLevyRate ?? 0,
            localLevyAmount: sealedEbm.localLevyAmount ?? 0,
            total: sealedEbm.total,
            cogsTotal: sealedEbm.cogsTotal,
            grossProfit: sealedEbm.grossProfit,
            amountPaid: payload.paymentMethod === 'credit' ? 0 : sealedEbm.total,
            paymentMethod: payload.paymentMethod,
            paymentStatus: payload.paymentMethod === 'credit' ? 'pending' : 'confirmed',
            paymentReference: payload.paymentReference?.trim() || null,
            idempotencyKey: payload.idempotencyKey,
            items: sealedEbm.items,
            ebm: sealedEbm.ebm,
            voidReason: null,
            voidedByName: null,
            voidedAt: null,
          };

          tx.set(doc(db, 'businesses', bizId, 'sales', saleId), {
            ...saleDoc,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.update(bizRef, {
            nextReceiptCounter: expectedCounter + 1,
            updatedAt: serverTimestamp(),
          });

          const auditItem = sealedAudit.sealedEntries[0];
          tx.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
            ...auditItem,
            actorName: user.displayName,
            actorRole: user.role,
            createdAt: serverTimestamp(),
          });
          if (txHead.exists()) {
            tx.update(headRef, {
              lastSequence: sealedAudit.lastSequence,
              lastHash: sealedAudit.lastHash,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(headRef, {
              id: 'head',
              businessId: bizId,
              lastSequence: sealedAudit.lastSequence,
              lastHash: sealedAudit.lastHash,
              updatedAt: serverTimestamp(),
            });
          }

          return {
            ...saleDoc,
            createdAt: sealedEbm.timestamp,
          } satisfies Sale;
        });

        markCloudSyncedNow();
        return { sale: committedSale, deduplicated: false, queuedOffline: false };
      } catch (err) {
        if (err instanceof Error && err.message === 'RETRY_CONCURRENT' && attempt === 0) {
          continue;
        }
        if (err instanceof Error && err.message.startsWith('INSUFFICIENT_STOCK:')) {
          throw err;
        }
        if (isNetworkUnavailableError(err)) {
          return queueSaleLocally();
        }
        handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/sales`);
      }
    }

    throw new Error('SALE_RETRY_EXHAUSTED');
  },

  async syncOfflineQueue(
    workspace: WorkspaceBundle
  ): Promise<{ syncedCount: number; failedCount: number }> {
    return flushOfflineSalesQueue(workspace.business.id, async (queuedItem: QueuedOfflineSale) => {
      const res = await cloudApi.finalizeSale(workspace, queuedItem.payload);
      if (res.queuedOffline) {
        throw new Error('Connection dropped before server EBM confirmation');
      }
    });
  },

  async voidSale(workspace: WorkspaceBundle, saleId: string, reason: string): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'void_sale')) {
      throw new Error('FORBIDDEN: Role cannot void sales.');
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      throw new Error('VOID_REASON_REQUIRED');
    }

    const sale = workspace.sales.find((s) => s.id === saleId);
    if (!sale) throw new Error('SALE_NOT_FOUND');
    if (sale.status === 'voided') throw new Error('SALE_ALREADY_VOIDED');

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: sale.branchId,
          action: 'SALE_VOIDED',
          entityType: 'sale',
          entityId: sale.id,
          severity: 'critical',
          summary: `Voided EBM receipt ${sale.receiptNumber} (${sale.total} RWF). Reason: ${cleanReason}`,
          metadataSafe: {
            receiptNumber: sale.receiptNumber,
            totalRwf: sale.total,
            reason: cleanReason,
          },
        },
      ],
    });

    const voidIso = new Date().toISOString();

    try {
      await runTransaction(db, async (tx) => {
        const saleRef = doc(db, 'businesses', bizId, 'sales', sale.id);
        const headRef = doc(db, 'businesses', bizId, 'auditHead', 'head');
        const txSale = await tx.get(saleRef);
        const txHead = await tx.get(headRef);
        if (!txSale.exists()) throw new Error('SALE_NOT_FOUND');
        if (txSale.data().status === 'voided') throw new Error('SALE_ALREADY_VOIDED');

        const balReads = await Promise.all(
          sale.items.map(async (item) => {
            const balId = `${sale.branchId}__${item.productId}`;
            const balRef = doc(db, 'businesses', bizId, 'inventoryBalances', balId);
            const snap = await tx.get(balRef);
            return { item, balId, balRef, snap };
          })
        );

        for (const { item, balId, balRef, snap } of balReads) {
          const prevQty = snap.exists() ? Number(snap.data().quantity ?? 0) : 0;
          const nextQty = prevQty + item.quantity;
          if (snap.exists()) {
            tx.update(balRef, { quantity: nextQty, updatedAt: serverTimestamp() });
          } else {
            tx.set(balRef, {
              id: balId,
              businessId: bizId,
              branchId: sale.branchId,
              productId: item.productId,
              quantity: nextQty,
              updatedAt: serverTimestamp(),
            });
          }

          const movId = genId('mov');
          tx.set(doc(db, 'businesses', bizId, 'stockMovements', movId), {
            id: movId,
            businessId: bizId,
            branchId: sale.branchId,
            productId: item.productId,
            productName: item.productName,
            movementType: 'sale_return',
            quantityDelta: item.quantity,
            balanceAfter: nextQty,
            unitCostSnapshot: item.unitCostSnapshot,
            sourceType: 'void',
            sourceId: sale.id,
            reason: `Void ${sale.receiptNumber}: ${cleanReason}`,
            actorUserId: user.id,
            actorName: user.displayName,
            createdAt: serverTimestamp(),
          });
        }

        tx.update(saleRef, {
          status: 'voided',
          paymentStatus: 'reversed',
          voidReason: cleanReason,
          voidedByName: user.displayName,
          voidedAt: voidIso,
          updatedAt: serverTimestamp(),
        });

        const auditItem = sealedAudit.sealedEntries[0];
        tx.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
          ...auditItem,
          actorName: user.displayName,
          actorRole: user.role,
          createdAt: serverTimestamp(),
        });
        if (txHead.exists()) {
          tx.update(headRef, {
            lastSequence: sealedAudit.lastSequence,
            lastHash: sealedAudit.lastHash,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/sales/${saleId}`);
    }
  },

  async createProduct(
    workspace: WorkspaceBundle,
    payload: {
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
      initialStock: number;
      branchId: string;
    }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_products')) {
      throw new Error('FORBIDDEN: Role cannot create products.');
    }

    const productId = genId('prd');
    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: payload.branchId || null,
          action: 'PRODUCT_CREATED',
          entityType: 'product',
          entityId: productId,
          severity: 'info',
          summary: `Created SKU ${payload.sku.trim()} (${payload.nameRw.trim()}) at ${roundRwf(payload.sellingPrice)} RWF`,
          metadataSafe: {
            sku: payload.sku.trim(),
            taxCategory: payload.taxCategory,
            sellingPrice: roundRwf(payload.sellingPrice),
          },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId, 'products', productId), {
      id: productId,
      businessId: bizId,
      categoryId: payload.categoryId,
      name: payload.name.trim(),
      nameRw: (payload.nameRw || payload.name).trim(),
      sku: payload.sku.trim().toUpperCase(),
      barcode: payload.barcode.trim(),
      unit: payload.unit.trim() || 'piece',
      unitCost: Math.max(0, roundRwf(payload.unitCost)),
      sellingPrice: Math.max(0, roundRwf(payload.sellingPrice)),
      reorderLevel: Math.max(0, Math.round(payload.reorderLevel)),
      taxCategory: payload.taxCategory,
      isActive: true,
      archivedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const initialQty = Math.max(0, Math.round(payload.initialStock));
    for (const branch of workspace.branches) {
      const qty = branch.id === payload.branchId ? initialQty : 0;
      const balId = `${branch.id}__${productId}`;
      batch.set(doc(db, 'businesses', bizId, 'inventoryBalances', balId), {
        id: balId,
        businessId: bizId,
        branchId: branch.id,
        productId,
        quantity: qty,
        updatedAt: serverTimestamp(),
      });
      if (qty > 0) {
        const movId = genId('mov');
        batch.set(doc(db, 'businesses', bizId, 'stockMovements', movId), {
          id: movId,
          businessId: bizId,
          branchId: branch.id,
          productId,
          productName: (payload.nameRw || payload.name).trim(),
          movementType: 'opening',
          quantityDelta: qty,
          balanceAfter: qty,
          unitCostSnapshot: Math.max(0, roundRwf(payload.unitCost)),
          sourceType: 'opening',
          sourceId: productId,
          reason: 'Initial opening stock upon product creation',
          actorUserId: user.id,
          actorName: user.displayName,
          createdAt: serverTimestamp(),
        });
      }
    }

    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/products/${productId}`);
    }
  },

  async toggleArchiveProduct(workspace: WorkspaceBundle, productId: string): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_products')) {
      throw new Error('FORBIDDEN: Role cannot archive products.');
    }
    const product = workspace.products.find((p) => p.id === productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const nextActive = !product.isActive;
    const archivedAt = nextActive ? null : new Date().toISOString();

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: nextActive ? 'PRODUCT_RESTORED' : 'PRODUCT_ARCHIVED',
          entityType: 'product',
          entityId: product.id,
          severity: 'info',
          summary: `${nextActive ? 'Restored' : 'Archived'} product ${product.nameRw} (${product.sku})`,
          metadataSafe: { sku: product.sku, isActive: nextActive },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', bizId, 'products', product.id), {
      isActive: nextActive,
      archivedAt,
      updatedAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/products/${productId}`);
    }
  },

  async updateProduct(
    workspace: WorkspaceBundle,
    productId: string,
    payload: {
      name: string;
      nameRw: string;
      unitCost: number;
      sellingPrice: number;
      reorderLevel: number;
    }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_products')) {
      throw new Error('FORBIDDEN: Role cannot update products.');
    }
    const product = workspace.products.find((p) => p.id === productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const cleanName = payload.name.trim().slice(0, 160);
    const cleanNameRw = (payload.nameRw.trim() || cleanName).slice(0, 160);
    if (cleanName.length < 1) throw new Error('PRODUCT_NAME_REQUIRED');

    const nextCost = Math.max(0, roundRwf(payload.unitCost));
    const nextPrice = Math.max(0, roundRwf(payload.sellingPrice));
    const nextReorder = Math.max(0, Math.round(payload.reorderLevel));

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: 'PRODUCT_UPDATED',
          entityType: 'product',
          entityId: product.id,
          severity: nextPrice !== product.sellingPrice || nextCost !== product.unitCost ? 'warning' : 'info',
          summary: `Updated ${product.sku} (${cleanNameRw}): Cost ${nextCost} RWF, Price ${nextPrice} RWF`,
          metadataSafe: {
            sku: product.sku,
            prevPrice: product.sellingPrice,
            newPrice: nextPrice,
            prevCost: product.unitCost,
            newCost: nextCost,
            reorderLevel: nextReorder,
          },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', bizId, 'products', product.id), {
      name: cleanName,
      nameRw: cleanNameRw,
      unitCost: nextCost,
      sellingPrice: nextPrice,
      reorderLevel: nextReorder,
      updatedAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/products/${productId}`);
    }
  },

  async createCategory(
    workspace: WorkspaceBundle,
    payload: { name: string; nameRw: string; description?: string }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_products')) {
      throw new Error('FORBIDDEN: Role cannot create categories.');
    }

    const cleanName = payload.name.trim().slice(0, 100);
    const cleanNameRw = (payload.nameRw.trim() || cleanName).slice(0, 100);
    if (cleanName.length < 1) throw new Error('CATEGORY_NAME_REQUIRED');

    const categoryId = genId('cat');
    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: 'CATEGORY_CREATED',
          entityType: 'category',
          entityId: categoryId,
          severity: 'info',
          summary: `Created product category ${cleanNameRw} (${cleanName})`,
          metadataSafe: { name: cleanName, nameRw: cleanNameRw },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId, 'categories', categoryId), {
      id: categoryId,
      businessId: bizId,
      name: cleanName,
      nameRw: cleanNameRw,
      description: (payload.description ?? '').trim().slice(0, 240),
      isActive: true,
      createdAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/categories/${categoryId}`);
    }
  },

  async adjustStock(
    workspace: WorkspaceBundle,
    payload: {
      branchId: string;
      productId: string;
      quantityDelta: number;
      movementType: 'adjustment' | 'damage' | 'sale_return';
      reason: string;
    }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'adjust_stock')) {
      throw new Error('FORBIDDEN: Role cannot adjust stock.');
    }
    const product = workspace.products.find((p) => p.id === payload.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const cleanReason = payload.reason.trim();
    if (cleanReason.length < 3) throw new Error('ADJUSTMENT_REASON_REQUIRED');

    const delta = Math.round(payload.quantityDelta);
    if (delta === 0) throw new Error('INVALID_DELTA');

    const balId = `${payload.branchId}__${payload.productId}`;
    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: payload.branchId,
          action: 'STOCK_ADJUSTED',
          entityType: 'inventory',
          entityId: product.id,
          severity: delta < 0 ? 'warning' : 'info',
          summary: `Adjusted ${product.nameRw} by ${delta > 0 ? `+${delta}` : delta} (${payload.movementType}): ${cleanReason}`,
          metadataSafe: { productId: product.id, delta, movementType: payload.movementType },
        },
      ],
    });

    try {
      await runTransaction(db, async (tx) => {
        const balRef = doc(db, 'businesses', bizId, 'inventoryBalances', balId);
        const headRef = doc(db, 'businesses', bizId, 'auditHead', 'head');
        const balSnap = await tx.get(balRef);
        const txHead = await tx.get(headRef);
        const currentQty = balSnap.exists() ? Number(balSnap.data().quantity ?? 0) : 0;
        const nextQty = currentQty + delta;
        if (!workspace.business.allowNegativeStock && nextQty < 0) {
          throw new Error('NEGATIVE_STOCK_NOT_ALLOWED');
        }

        if (balSnap.exists()) {
          tx.update(balRef, { quantity: nextQty, updatedAt: serverTimestamp() });
        } else {
          tx.set(balRef, {
            id: balId,
            businessId: bizId,
            branchId: payload.branchId,
            productId: product.id,
            quantity: nextQty,
            updatedAt: serverTimestamp(),
          });
        }

        const movId = genId('mov');
        tx.set(doc(db, 'businesses', bizId, 'stockMovements', movId), {
          id: movId,
          businessId: bizId,
          branchId: payload.branchId,
          productId: product.id,
          productName: product.nameRw,
          movementType: payload.movementType,
          quantityDelta: delta,
          balanceAfter: nextQty,
          unitCostSnapshot: product.unitCost,
          sourceType: 'adjustment',
          sourceId: movId,
          reason: cleanReason,
          actorUserId: user.id,
          actorName: user.displayName,
          createdAt: serverTimestamp(),
        });

        const auditItem = sealedAudit.sealedEntries[0];
        tx.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
          ...auditItem,
          actorName: user.displayName,
          actorRole: user.role,
          createdAt: serverTimestamp(),
        });
        if (txHead.exists()) {
          tx.update(headRef, {
            lastSequence: sealedAudit.lastSequence,
            lastHash: sealedAudit.lastHash,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'NEGATIVE_STOCK_NOT_ALLOWED') throw err;
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/inventoryBalances/${balId}`);
    }
  },

  async createSupplier(
    workspace: WorkspaceBundle,
    payload: { name: string; tin: string; phone: string; email: string; address: string }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'receive_purchase')) {
      throw new Error('FORBIDDEN: Role cannot register suppliers.');
    }

    const cleanName = payload.name.trim().slice(0, 140);
    if (cleanName.length < 2) throw new Error('SUPPLIER_NAME_REQUIRED');

    const supplierId = genId('sup');
    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: 'SUPPLIER_CREATED',
          entityType: 'supplier',
          entityId: supplierId,
          severity: 'info',
          summary: `Registered supplier ${cleanName}`,
          metadataSafe: { tin: payload.tin.trim() || null },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId, 'suppliers', supplierId), {
      id: supplierId,
      businessId: bizId,
      name: cleanName,
      tin: payload.tin.trim().slice(0, 24),
      phone: payload.phone.trim().slice(0, 40),
      email: payload.email.trim().slice(0, 200),
      address: payload.address.trim().slice(0, 240),
      isActive: true,
      createdAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/suppliers/${supplierId}`);
    }
  },

  async createPurchase(
    workspace: WorkspaceBundle,
    payload: {
      branchId: string;
      supplierId: string;
      referenceNumber: string;
      status: 'draft' | 'received';
      items: Array<{ productId: string; quantity: number; unitCost: number }>;
    }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'receive_purchase')) {
      throw new Error('FORBIDDEN: Role cannot create or receive purchases.');
    }
    const supplier = workspace.suppliers.find((s) => s.id === payload.supplierId);
    if (!supplier) throw new Error('SUPPLIER_NOT_FOUND');

    const purchaseId = genId('pur');
    const items: PurchaseItem[] = payload.items.map((raw) => {
      const prod = workspace.products.find((p) => p.id === raw.productId);
      if (!prod) throw new Error('PRODUCT_NOT_FOUND');
      const qty = Math.max(1, Math.round(raw.quantity));
      const cost = Math.max(0, roundRwf(raw.unitCost));
      return {
        id: genId('pi'),
        productId: prod.id,
        productName: prod.nameRw,
        quantity: qty,
        unitCost: cost,
        lineTotal: qty * cost,
      };
    });
    const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
    const refNum = payload.referenceNumber.trim() || `PO-${Date.now().toString().slice(-6)}`;

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: payload.branchId,
          action: payload.status === 'received' ? 'PURCHASE_RECEIVED' : 'PURCHASE_CREATED',
          entityType: 'purchase',
          entityId: purchaseId,
          severity: 'info',
          summary: `${payload.status === 'received' ? 'Received' : 'Created draft'} purchase ${refNum} from ${supplier.name} (${subtotal} RWF)`,
          metadataSafe: { referenceNumber: refNum, totalRwf: subtotal, status: payload.status },
        },
      ],
    });

    try {
      await runTransaction(db, async (tx) => {
        const headRef = doc(db, 'businesses', bizId, 'auditHead', 'head');
        const txHead = await tx.get(headRef);

        const balReads =
          payload.status === 'received'
            ? await Promise.all(
                items.map(async (item) => {
                  const balId = `${payload.branchId}__${item.productId}`;
                  const balRef = doc(db, 'businesses', bizId, 'inventoryBalances', balId);
                  const snap = await tx.get(balRef);
                  return { item, balId, balRef, snap };
                })
              )
            : [];

        tx.set(doc(db, 'businesses', bizId, 'purchases', purchaseId), {
          id: purchaseId,
          businessId: bizId,
          branchId: payload.branchId,
          supplierId: supplier.id,
          supplierName: supplier.name,
          referenceNumber: refNum,
          status: payload.status,
          subtotal,
          total: subtotal,
          items,
          receivedByName: payload.status === 'received' ? user.displayName : null,
          receivedAt: payload.status === 'received' ? new Date().toISOString() : null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (const { item, balId, balRef, snap } of balReads) {
          const prevQty = snap.exists() ? Number(snap.data().quantity ?? 0) : 0;
          const nextQty = prevQty + item.quantity;
          if (snap.exists()) {
            tx.update(balRef, { quantity: nextQty, updatedAt: serverTimestamp() });
          } else {
            tx.set(balRef, {
              id: balId,
              businessId: bizId,
              branchId: payload.branchId,
              productId: item.productId,
              quantity: nextQty,
              updatedAt: serverTimestamp(),
            });
          }

          const movId = genId('mov');
          tx.set(doc(db, 'businesses', bizId, 'stockMovements', movId), {
            id: movId,
            businessId: bizId,
            branchId: payload.branchId,
            productId: item.productId,
            productName: item.productName,
            movementType: 'purchase_receipt',
            quantityDelta: item.quantity,
            balanceAfter: nextQty,
            unitCostSnapshot: item.unitCost,
            sourceType: 'purchase',
            sourceId: purchaseId,
            reason: `Goods received ${refNum} (${supplier.name})`,
            actorUserId: user.id,
            actorName: user.displayName,
            createdAt: serverTimestamp(),
          });
        }

        const auditItem = sealedAudit.sealedEntries[0];
        tx.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
          ...auditItem,
          actorName: user.displayName,
          actorRole: user.role,
          createdAt: serverTimestamp(),
        });
        if (txHead.exists()) {
          tx.update(headRef, {
            lastSequence: sealedAudit.lastSequence,
            lastHash: sealedAudit.lastHash,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/purchases/${purchaseId}`);
    }
  },

  async receiveDraftPurchase(workspace: WorkspaceBundle, purchaseId: string): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'receive_purchase')) {
      throw new Error('FORBIDDEN: Role cannot receive purchases.');
    }
    const purchase = workspace.purchases.find((p) => p.id === purchaseId);
    if (!purchase) throw new Error('PURCHASE_NOT_FOUND');
    if (purchase.status !== 'draft') throw new Error('PURCHASE_NOT_DRAFT');

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: purchase.branchId,
          action: 'PURCHASE_RECEIVED',
          entityType: 'purchase',
          entityId: purchase.id,
          severity: 'info',
          summary: `Posted draft purchase ${purchase.referenceNumber} into stock`,
          metadataSafe: { referenceNumber: purchase.referenceNumber, totalRwf: purchase.total },
        },
      ],
    });

    try {
      await runTransaction(db, async (tx) => {
        const purRef = doc(db, 'businesses', bizId, 'purchases', purchase.id);
        const headRef = doc(db, 'businesses', bizId, 'auditHead', 'head');
        const txPur = await tx.get(purRef);
        const txHead = await tx.get(headRef);
        if (!txPur.exists() || txPur.data().status !== 'draft') throw new Error('PURCHASE_NOT_DRAFT');

        const balReads = await Promise.all(
          purchase.items.map(async (item) => {
            const balId = `${purchase.branchId}__${item.productId}`;
            const balRef = doc(db, 'businesses', bizId, 'inventoryBalances', balId);
            const snap = await tx.get(balRef);
            return { item, balId, balRef, snap };
          })
        );

        for (const { item, balId, balRef, snap } of balReads) {
          const prevQty = snap.exists() ? Number(snap.data().quantity ?? 0) : 0;
          const nextQty = prevQty + item.quantity;
          if (snap.exists()) {
            tx.update(balRef, { quantity: nextQty, updatedAt: serverTimestamp() });
          } else {
            tx.set(balRef, {
              id: balId,
              businessId: bizId,
              branchId: purchase.branchId,
              productId: item.productId,
              quantity: nextQty,
              updatedAt: serverTimestamp(),
            });
          }

          const movId = genId('mov');
          tx.set(doc(db, 'businesses', bizId, 'stockMovements', movId), {
            id: movId,
            businessId: bizId,
            branchId: purchase.branchId,
            productId: item.productId,
            productName: item.productName,
            movementType: 'purchase_receipt',
            quantityDelta: item.quantity,
            balanceAfter: nextQty,
            unitCostSnapshot: item.unitCost,
            sourceType: 'purchase',
            sourceId: purchase.id,
            reason: `Goods received ${purchase.referenceNumber}`,
            actorUserId: user.id,
            actorName: user.displayName,
            createdAt: serverTimestamp(),
          });
        }

        tx.update(purRef, {
          status: 'received',
          receivedByName: user.displayName,
          receivedAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });

        const auditItem = sealedAudit.sealedEntries[0];
        tx.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
          ...auditItem,
          actorName: user.displayName,
          actorRole: user.role,
          createdAt: serverTimestamp(),
        });
        if (txHead.exists()) {
          tx.update(headRef, {
            lastSequence: sealedAudit.lastSequence,
            lastHash: sealedAudit.lastHash,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/purchases/${purchaseId}`);
    }
  },

  async createCustomer(
    workspace: WorkspaceBundle,
    payload: { name: string; tin: string; phone: string; email: string; address: string }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_customers')) {
      throw new Error('FORBIDDEN: Role cannot create customers.');
    }

    const customerId = genId('cus');
    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: 'CUSTOMER_CREATED',
          entityType: 'customer',
          entityId: customerId,
          severity: 'info',
          summary: `Added customer ${payload.name.trim()}`,
          metadataSafe: { tin: payload.tin.trim() || null },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId, 'customers', customerId), {
      id: customerId,
      businessId: bizId,
      name: payload.name.trim(),
      tin: payload.tin.trim(),
      phone: payload.phone.trim(),
      email: payload.email.trim(),
      address: payload.address.trim(),
      isActive: true,
      createdAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/customers/${customerId}`);
    }
  },

  async recordRepayment(
    workspace: WorkspaceBundle,
    customerId: string,
    payload: { branchId: string; amount: number; paymentMethod: PaymentMethod; reference: string }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_customers')) {
      throw new Error('FORBIDDEN: Role cannot record repayments.');
    }
    const customer = workspace.customers.find((c) => c.id === customerId);
    if (!customer) throw new Error('CUSTOMER_NOT_FOUND');

    const amount = Math.max(0, roundRwf(payload.amount));
    if (amount <= 0) throw new Error('INVALID_REPAYMENT_AMOUNT');

    const entryId = genId('cld');
    const refText = payload.reference.trim() || `REP-${Date.now().toString().slice(-6)}`;

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: payload.branchId,
          action: 'CREDIT_REPAYMENT',
          entityType: 'customer',
          entityId: customer.id,
          severity: 'info',
          summary: `Recorded credit repayment of ${amount} RWF from ${customer.name}`,
          metadataSafe: { amountRwf: amount, paymentMethod: payload.paymentMethod, reference: refText },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId, 'customerLedger', entryId), {
      id: entryId,
      businessId: bizId,
      customerId: customer.id,
      branchId: payload.branchId,
      entryType: 'repayment',
      amount,
      reference: refText,
      paymentMethod: payload.paymentMethod,
      actorName: user.displayName,
      createdAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/customerLedger/${entryId}`);
    }
  },

  async recordExpense(
    workspace: WorkspaceBundle,
    payload: {
      branchId: string;
      category: string;
      description: string;
      payee: string;
      amount: number;
      paymentMethod: PaymentMethod;
      expenseDate: string;
      referenceNumber: string;
    }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_expenses')) {
      throw new Error('FORBIDDEN: Role cannot record expenses.');
    }

    const amount = Math.max(0, roundRwf(payload.amount));
    if (amount <= 0) throw new Error('INVALID_EXPENSE_AMOUNT');

    const expenseId = genId('exp');
    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: payload.branchId,
          action: 'EXPENSE_RECORDED',
          entityType: 'expense',
          entityId: expenseId,
          severity: 'info',
          summary: `Recorded expense "${payload.category.trim()}" of ${amount} RWF to ${payload.payee.trim()}`,
          metadataSafe: { amountRwf: amount, category: payload.category.trim(), method: payload.paymentMethod },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId, 'expenses', expenseId), {
      id: expenseId,
      businessId: bizId,
      branchId: payload.branchId,
      category: payload.category.trim(),
      description: payload.description.trim(),
      payee: payload.payee.trim() || 'Supplier',
      amount,
      paymentMethod: payload.paymentMethod,
      expenseDate: payload.expenseDate || new Date().toISOString().slice(0, 10),
      referenceNumber: payload.referenceNumber.trim(),
      createdByName: user.displayName,
      createdAt: serverTimestamp(),
    });

    if (payload.paymentMethod === 'cash') {
      const openSession = workspace.cashSessions.find(
        (c) => c.branchId === payload.branchId && c.status === 'open'
      );
      if (openSession) {
        const nextCashExp = openSession.cashExpensesTotal + amount;
        batch.update(doc(db, 'businesses', bizId, 'cashSessions', openSession.id), {
          cashExpensesTotal: nextCashExp,
          expectedClosingAmount: openSession.openingAmount + openSession.cashSalesTotal - nextCashExp,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/expenses/${expenseId}`);
    }
  },

  async openCashSession(
    workspace: WorkspaceBundle,
    payload: { branchId: string; openingAmount: number; notes: string }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_cash_sessions')) {
      throw new Error('FORBIDDEN: Role cannot open cash sessions.');
    }

    const existingOpen = workspace.cashSessions.find(
      (c) => c.branchId === payload.branchId && c.status === 'open'
    );
    if (existingOpen) throw new Error('SESSION_ALREADY_OPEN');

    const opening = Math.max(0, roundRwf(payload.openingAmount));
    const sessionId = genId('csh');

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: payload.branchId,
          action: 'CASH_SESSION_OPENED',
          entityType: 'cash_session',
          entityId: sessionId,
          severity: 'info',
          summary: `Opened cash session with ${opening} RWF`,
          metadataSafe: { openingAmount: opening },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId, 'cashSessions', sessionId), {
      id: sessionId,
      businessId: bizId,
      branchId: payload.branchId,
      cashierUserId: user.id,
      cashierName: user.displayName,
      openingAmount: opening,
      cashSalesTotal: 0,
      cashExpensesTotal: 0,
      expectedClosingAmount: opening,
      actualClosingAmount: null,
      variance: null,
      status: 'open',
      openedAt: new Date().toISOString(),
      closedAt: null,
      notes: payload.notes.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/cashSessions/${sessionId}`);
    }
  },

  async closeCashSession(
    workspace: WorkspaceBundle,
    sessionId: string,
    actualClosingAmount: number,
    notes: string
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_cash_sessions')) {
      throw new Error('FORBIDDEN: Role cannot close cash sessions.');
    }

    const session = workspace.cashSessions.find((c) => c.id === sessionId);
    if (!session) throw new Error('SESSION_NOT_FOUND');
    if (session.status !== 'open') throw new Error('SESSION_ALREADY_CLOSED');

    const actual = Math.max(0, roundRwf(actualClosingAmount));
    const variance = actual - session.expectedClosingAmount;

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: session.branchId,
          action: 'CASH_SESSION_CLOSED',
          entityType: 'cash_session',
          entityId: session.id,
          severity: variance !== 0 ? 'warning' : 'info',
          summary: `Closed cash session. Expected ${session.expectedClosingAmount} RWF, actual ${actual} RWF (variance ${variance} RWF)`,
          metadataSafe: {
            expected: session.expectedClosingAmount,
            actual,
            variance,
          },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', bizId, 'cashSessions', session.id), {
      status: 'closed',
      actualClosingAmount: actual,
      variance,
      closedAt: new Date().toISOString(),
      notes: notes.trim() || session.notes,
      updatedAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/cashSessions/${sessionId}`);
    }
  },

  async getAuditLogs(
    businessId: string
  ): Promise<{ logs: AuditLogEntry[]; verification: AuditVerificationResult }> {
    try {
      const snaps = await getDocs(
        query(
          collection(db, 'businesses', businessId, 'auditLogs'),
          orderBy('sequence', 'desc'),
          limit(250)
        )
      );
      const logs: AuditLogEntry[] = snaps.docs.map((d) => {
        const a = d.data();
        return {
          id: d.id,
          sequence: Number(a.sequence),
          businessId,
          branchId: typeof a.branchId === 'string' ? a.branchId : null,
          actorUserId: String(a.actorUserId),
          actorName: String(a.actorName),
          actorRole: a.actorRole,
          action: String(a.action),
          entityType: String(a.entityType),
          entityId: String(a.entityId),
          severity: a.severity,
          requestId: String(a.requestId),
          summary: String(a.summary),
          metadataEncrypted: Boolean(a.metadataEncrypted),
          metadataCipherPreview: String(a.metadataCipherPreview),
          metadataSafe: (a.metadataSafe as Record<string, string | number | boolean | null>) ?? {},
          previousHash: String(a.previousHash),
          entryHash: String(a.entryHash),
          createdAt: String(a.createdAtIso ?? toIso(a.createdAt)),
        };
      });
      const res = await callServerCrypto<{ verification: AuditVerificationResult }>(
        '/api/crypto/verify-audit',
        { logs }
      );
      return { logs, verification: res.verification };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `businesses/${businessId}/auditLogs`);
    }
  },

  async verifyAuditChain(logs: AuditLogEntry[]): Promise<AuditVerificationResult> {
    const res = await callServerCrypto<{ verification: AuditVerificationResult }>(
      '/api/crypto/verify-audit',
      { logs }
    );
    return res.verification;
  },

  async updateSettings(
    workspace: WorkspaceBundle,
    payload: Partial<
      Pick<
        Business,
        'name' | 'tin' | 'phone' | 'address' | 'taxMode' | 'localLevyRate' | 'receiptFooter' | 'allowNegativeStock'
      >
    >
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_settings')) {
      throw new Error('FORBIDDEN: Role cannot update settings.');
    }

    const updatedBiz = {
      name: payload.name?.trim() || workspace.business.name,
      legalName: workspace.business.legalName,
      tin: payload.tin?.trim() || workspace.business.tin,
      phone: payload.phone !== undefined ? payload.phone.trim() : workspace.business.phone,
      address: payload.address !== undefined ? payload.address.trim() : workspace.business.address,
      taxMode: payload.taxMode ?? workspace.business.taxMode,
      localLevyRate: clampLocalLevyRate(
        payload.localLevyRate !== undefined ? payload.localLevyRate : workspace.business.localLevyRate
      ),
      receiptFooter:
        payload.receiptFooter !== undefined
          ? payload.receiptFooter.trim()
          : workspace.business.receiptFooter,
      allowNegativeStock:
        payload.allowNegativeStock !== undefined
          ? payload.allowNegativeStock
          : workspace.business.allowNegativeStock,
      updatedAt: serverTimestamp(),
    };

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: 'SETTINGS_UPDATED',
          entityType: 'business',
          entityId: bizId,
          severity: 'warning',
          summary: `Updated business compliance & tax configuration (Tax mode: ${updatedBiz.taxMode}, Levy: ${(updatedBiz.localLevyRate * 100).toFixed(1)}%)`,
          metadataSafe: {
            taxMode: updatedBiz.taxMode,
            localLevyRate: updatedBiz.localLevyRate,
            allowNegativeStock: updatedBiz.allowNegativeStock,
            tin: updatedBiz.tin,
          },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', bizId), updatedBiz);
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}`);
    }
  },

  async verifyEbmCredentialsPreview(
    workspace: WorkspaceBundle,
    payload: {
      tin: string;
      sdcId: string;
      mrc: string;
      branchCode: string;
      receiptPrefix: string;
      certInput: string;
      deviceType: EbmDeviceType;
      endpointUrl: string;
      apiKey: string;
      apiSecret: string;
      certPassphrase: string;
      pemFingerprint?: string;
      lang: Language;
    }
  ): Promise<EbmVerifyPreviewResult> {
    if (!hasPermission(workspace.user.role, 'manage_settings')) {
      throw new Error('FORBIDDEN: Only the business owner can verify RRA production credentials.');
    }
    return callServerCrypto('/api/ebm/verify-credentials', {
      businessId: workspace.business.id,
      ...payload,
    });
  },

  async configureEbmProduction(
    workspace: WorkspaceBundle,
    payload: {
      tin: string;
      sdcId: string;
      mrc: string;
      branchCode: string;
      receiptPrefix: string;
      certInput: string;
      deviceType?: EbmDeviceType;
      endpointUrl?: string;
      apiKey?: string;
      apiSecret?: string;
      certPassphrase?: string;
      pemFingerprint?: string;
      lang: Language;
    }
  ): Promise<{
    certSerial: string;
    verifiedAt: string;
    sampleSignature: string;
    sampleQrPayload: string;
    apiKeyMasked: string;
  }> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_settings')) {
      throw new Error('FORBIDDEN: Only the business owner can configure RRA production credentials.');
    }

    const verified = await callServerCrypto<{
      verified: boolean;
      tin: string;
      sdcId: string;
      mrc: string;
      branchCode: string;
      receiptPrefix: string;
      deviceType: EbmDeviceType;
      endpointUrl: string;
      apiKeyMasked: string;
      certSerial: string;
      encryptedVaultBlob: string;
      verifiedAt: string;
      sampleSignature: string;
      sampleQrPayload: string;
    }>('/api/ebm/verify-credentials', {
      businessId: bizId,
      tin: payload.tin,
      sdcId: payload.sdcId,
      mrc: payload.mrc,
      branchCode: payload.branchCode,
      receiptPrefix: payload.receiptPrefix,
      certInput: payload.certInput,
      deviceType: payload.deviceType,
      endpointUrl: payload.endpointUrl,
      apiKey: payload.apiKey,
      apiSecret: payload.apiSecret,
      certPassphrase: payload.certPassphrase,
      pemFingerprint: payload.pemFingerprint,
      lang: payload.lang,
    });

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: 'EBM_CERT_VAULT_PROVISIONED',
          entityType: 'business',
          entityId: bizId,
          severity: 'warning',
          summary: `Sealed RRA EBM v2.1 SDC vault (${verified.deviceType}, SDC: ${verified.sdcId}, MRC: ${verified.mrc}, Cert: ${verified.certSerial}) and activated Production mode`,
          metadataSafe: {
            tin: verified.tin,
            sdcId: verified.sdcId,
            mrc: verified.mrc,
            branchCode: verified.branchCode,
            deviceType: verified.deviceType,
            certSerial: verified.certSerial,
            apiKeyMasked: verified.apiKeyMasked,
            ebmMode: 'production_verified',
          },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', bizId), {
      tin: verified.tin,
      ebmSdcId: verified.sdcId,
      ebmMrc: verified.mrc,
      ebmBranchCode: verified.branchCode,
      receiptPrefix: verified.receiptPrefix,
      ebmCertSerial: verified.certSerial,
      ebmVerifiedAt: verified.verifiedAt,
      ebmEndpointUrl: verified.endpointUrl,
      ebmKeyPreview: verified.apiKeyMasked,
      ebmDeviceType: verified.deviceType,
      ebmMode: 'production_verified',
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'ebmCredentials', 'active'), {
      id: 'active',
      businessId: bizId,
      status: 'active',
      deviceType: verified.deviceType,
      endpointUrl: verified.endpointUrl,
      apiKeyMasked: verified.apiKeyMasked,
      certFingerprint: verified.certSerial,
      encryptedPayload: verified.encryptedVaultBlob,
      verifiedAt: verified.verifiedAt,
      updatedByUid: user.id,
      updatedAt: serverTimestamp(),
    });

    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      return {
        certSerial: verified.certSerial,
        verifiedAt: verified.verifiedAt,
        sampleSignature: verified.sampleSignature,
        sampleQrPayload: verified.sampleQrPayload,
        apiKeyMasked: verified.apiKeyMasked,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}`);
    }
  },

  async revokeEbmCredentials(workspace: WorkspaceBundle): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_settings')) {
      throw new Error('FORBIDDEN: Only the business owner can revoke RRA credentials.');
    }

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: 'EBM_CREDENTIALS_REVOKED',
          entityType: 'business',
          entityId: bizId,
          severity: 'critical',
          summary: `Revoked active RRA SDC certificate vault and reverted workspace to Sandbox Simulation mode`,
          metadataSafe: {
            previousCert: workspace.business.ebmCertSerial ?? null,
            ebmMode: 'sandbox_simulation',
          },
        },
      ],
    });

    const vaultRef = doc(db, 'businesses', bizId, 'ebmCredentials', 'active');
    const vaultSnap = await getDoc(vaultRef);

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', bizId), {
      ebmMode: 'sandbox_simulation',
      ebmCertSerial: null,
      ebmVerifiedAt: null,
      ebmKeyPreview: null,
      updatedAt: serverTimestamp(),
    });
    if (vaultSnap.exists()) {
      batch.update(vaultRef, {
        status: 'revoked',
        updatedByUid: user.id,
        updatedAt: serverTimestamp(),
      });
    }
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/ebmCredentials/active`);
    }
  },

  async switchEbmMode(
    workspace: WorkspaceBundle,
    nextMode: 'sandbox_simulation' | 'production_verified'
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_settings')) {
      throw new Error('FORBIDDEN: Only the business owner can switch EBM mode.');
    }
    if (
      nextMode === 'production_verified' &&
      (!workspace.business.ebmCertSerial || workspace.business.ebmCertSerial.trim().length < 6)
    ) {
      throw new Error('EBM_CERT_REQUIRED: Verify RRA SDC credentials first before activating production mode.');
    }

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: null,
          action: 'EBM_MODE_CHANGED',
          entityType: 'business',
          entityId: bizId,
          severity: 'warning',
          summary: `Switched RRA EBM v2.1 mode to ${nextMode}`,
          metadataSafe: {
            ebmMode: nextMode,
            sdcId: workspace.business.ebmSdcId,
            certSerial: workspace.business.ebmCertSerial ?? null,
          },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', bizId), {
      ebmMode: nextMode,
      updatedAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}`);
    }
  },

  async inviteTeamMember(
    workspace: WorkspaceBundle,
    payload: {
      displayName: string;
      email: string;
      phone: string;
      role: MembershipRole;
      branchId: string | null;
    }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_team')) {
      throw new Error('FORBIDDEN: Role cannot invite team members.');
    }

    const email = payload.email.trim().toLowerCase();
    if (workspace.team.some((m) => m.email.toLowerCase() === email)) {
      throw new Error('EMAIL_EXISTS');
    }

    const inviteId = genId('inv');
    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: payload.branchId || null,
          action: 'TEAM_MEMBER_INVITED',
          entityType: 'user',
          entityId: inviteId,
          severity: 'warning',
          summary: `Invited staff member ${payload.displayName.trim()} (${email}) with role ${payload.role}`,
          metadataSafe: { assignedRole: payload.role, branchId: payload.branchId || null },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'invitations', inviteId), {
      id: inviteId,
      businessId: bizId,
      branchId: payload.branchId || null,
      email,
      displayName: payload.displayName.trim(),
      role: payload.role,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', bizId, 'members', inviteId), {
      id: inviteId,
      businessId: bizId,
      uid: null,
      branchId: payload.branchId || null,
      inviteId,
      email,
      displayName: payload.displayName.trim(),
      phone: payload.phone.trim(),
      role: payload.role,
      status: 'active',
      preferredLanguage: 'rw',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `invitations/${inviteId}`);
    }
  },

  async toggleMemberStatus(workspace: WorkspaceBundle, memberId: string): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_team')) {
      throw new Error('FORBIDDEN: Role cannot update team members.');
    }
    if (memberId === user.id) throw new Error('CANNOT_DISABLE_SELF');

    const target = workspace.team.find((m) => m.id === memberId);
    if (!target) throw new Error('USER_NOT_FOUND');
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: target.branchId,
          action: nextStatus === 'active' ? 'USER_ACTIVATED' : 'USER_SUSPENDED',
          entityType: 'user',
          entityId: target.id,
          severity: 'critical',
          summary: `Set staff account ${target.displayName} status to ${nextStatus}`,
          metadataSafe: { targetRole: target.role, newStatus: nextStatus },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', bizId, 'members', target.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/members/${memberId}`);
    }
  },

  async createBranch(
    workspace: WorkspaceBundle,
    payload: { name: string; code: string; phone: string; address: string }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_settings')) {
      throw new Error('FORBIDDEN: Only the business owner can create branches.');
    }

    const cleanName = payload.name.trim().slice(0, 120);
    const cleanCode = payload.code.trim().toUpperCase().replace(/[^0-9A-Z_-]/g, '').slice(0, 24);
    if (cleanName.length < 2 || cleanCode.length < 2) {
      throw new Error('INVALID_BRANCH_DETAILS');
    }

    const branchId = genId('br');
    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId,
          action: 'BRANCH_CREATED',
          entityType: 'branch',
          entityId: branchId,
          severity: 'info',
          summary: `Created branch ${cleanName} (${cleanCode})`,
          metadataSafe: { name: cleanName, code: cleanCode },
        },
      ],
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId, 'branches', branchId), {
      id: branchId,
      businessId: bizId,
      name: cleanName,
      code: cleanCode,
      phone: payload.phone.trim().slice(0, 40),
      address: payload.address.trim().slice(0, 240),
      isActive: true,
      createdAt: serverTimestamp(),
    });

    for (const product of workspace.products.slice(0, 400)) {
      const balId = `${branchId}__${product.id}`;
      batch.set(doc(db, 'businesses', bizId, 'inventoryBalances', balId), {
        id: balId,
        businessId: bizId,
        branchId,
        productId: product.id,
        quantity: 0,
        updatedAt: serverTimestamp(),
      });
    }

    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/branches/${branchId}`);
    }
  },

  async upsertRiskCase(
    workspace: WorkspaceBundle,
    payload: {
      riskKey: string;
      title: string;
      category: RiskCategory;
      severity: RiskSeverity;
      status: RiskStatus;
      mitigationNotes?: string;
      aiPlanSummary?: string;
    }
  ): Promise<void> {
    const bizId = workspace.business.id;
    const user = workspace.user;
    if (!hasPermission(user.role, 'manage_risks')) {
      throw new Error('FORBIDDEN: Role cannot update risk mitigation cases.');
    }

    const cleanKey = payload.riskKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110);
    const caseId = `rc_${cleanKey}`;
    const caseRef = doc(db, 'businesses', bizId, 'riskCases', caseId);
    const existingSnap = await getDoc(caseRef);

    const headSnap = await getDoc(doc(db, 'businesses', bizId, 'auditHead', 'head'));
    const lastSeq = headSnap.exists() ? Number(headSnap.data().lastSequence ?? 0) : 0;
    const lastHash = headSnap.exists() ? String(headSnap.data().lastHash ?? GENESIS_HASH) : GENESIS_HASH;

    const sealedAudit = await callServerCrypto<SealedAuditResponse>('/api/crypto/seal-audit', {
      initialSequence: lastSeq,
      initialPreviousHash: lastHash,
      entries: [
        {
          businessId: bizId,
          branchId: workspace.activeBranchId,
          action: 'RISK_CASE_UPDATED',
          entityType: 'risk_case',
          entityId: caseId,
          severity: payload.severity === 'critical' ? 'warning' : 'info',
          summary: `Risk case "${payload.title.slice(0, 80)}" marked ${payload.status}`,
          metadataSafe: {
            riskKey: payload.riskKey.slice(0, 80),
            status: payload.status,
            severity: payload.severity,
          },
        },
      ],
    });

    const updatedAtIso = new Date().toISOString();
    const batch = writeBatch(db);
    if (existingSnap.exists()) {
      batch.update(caseRef, {
        title: payload.title.slice(0, 200),
        category: payload.category,
        severity: payload.severity,
        status: payload.status,
        mitigationNotes: (payload.mitigationNotes ?? '').slice(0, 1500),
        aiPlanSummary: payload.aiPlanSummary ? payload.aiPlanSummary.slice(0, 2000) : null,
        actorUserId: user.id,
        actorName: user.displayName.slice(0, 120),
        updatedAtIso,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(caseRef, {
        id: caseId,
        businessId: bizId,
        riskKey: payload.riskKey.slice(0, 128),
        title: payload.title.slice(0, 200),
        category: payload.category,
        severity: payload.severity,
        status: payload.status,
        mitigationNotes: (payload.mitigationNotes ?? '').slice(0, 1500),
        aiPlanSummary: payload.aiPlanSummary ? payload.aiPlanSummary.slice(0, 2000) : null,
        actorUserId: user.id,
        actorName: user.displayName.slice(0, 120),
        updatedAtIso,
        updatedAt: serverTimestamp(),
      });
    }

    const auditItem = sealedAudit.sealedEntries[0];
    batch.set(doc(db, 'businesses', bizId, 'auditLogs', auditItem.id), {
      ...auditItem,
      actorName: user.displayName,
      actorRole: user.role,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', bizId, 'auditHead', 'head'), {
      lastSequence: sealedAudit.lastSequence,
      lastHash: sealedAudit.lastHash,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/riskCases/${caseId}`);
    }
  },

  async askAiAssistant(
    workspace: WorkspaceBundle,
    payload: {
      lang: Language;
      question: string;
      activeView: string;
      activeError?: string | null;
      topRisks?: Array<{ title: string; severity: string; category: string; description: string }>;
    }
  ): Promise<{
    answer: string;
    diagnosis: string;
    recommendedSteps: string[];
    suggestedView: string;
    model: string;
  }> {
    if (!hasPermission(workspace.user.role, 'use_ai_assistant')) {
      throw new Error('FORBIDDEN: Role cannot access AI assistant.');
    }
    const res = await callServerCrypto<{
      reply: {
        answer: string;
        diagnosis: string;
        recommendedSteps: string[];
        suggestedView: string;
        model: string;
      };
    }>('/api/ai/assistant', {
      lang: payload.lang,
      question: payload.question,
      activeView: payload.activeView,
      activeError: payload.activeError ?? null,
      businessName: workspace.business.name,
      taxMode: workspace.business.taxMode,
      localLevyRate: workspace.business.localLevyRate ?? 0,
      ebmMode: workspace.business.ebmMode,
      summary: {
        totalSalesCount: workspace.summary.totalSalesCount,
        grossSales: workspace.summary.grossSales,
        vatCollected: workspace.summary.vatCollected,
        localLevyCollected: workspace.summary.localLevyCollected ?? 0,
        lowStockCount: workspace.summary.lowStockCount,
        outstandingCredit: workspace.summary.outstandingCredit,
      },
      topRisks: payload.topRisks ?? [],
    });
    return res.reply;
  },

  async solveRiskWithAi(
    workspace: WorkspaceBundle,
    payload: {
      lang: Language;
      risk: {
        key: string;
        category: RiskCategory;
        severity: RiskSeverity;
        title: string;
        description: string;
        exposureRwf?: number;
        recommendedModule: string;
      };
    }
  ): Promise<AiMitigationPlan> {
    if (!hasPermission(workspace.user.role, 'use_ai_assistant')) {
      throw new Error('FORBIDDEN: Role cannot invoke AI risk solver.');
    }
    const res = await callServerCrypto<{ plan: AiMitigationPlan }>('/api/ai/risk-mitigate', {
      lang: payload.lang,
      risk: payload.risk,
      businessContext: {
        name: workspace.business.name,
        taxMode: workspace.business.taxMode,
        localLevyRate: workspace.business.localLevyRate ?? 0,
        ebmMode: workspace.business.ebmMode,
        allowNegativeStock: workspace.business.allowNegativeStock,
        summary: {
          totalSalesCount: workspace.summary.totalSalesCount,
          vatCollected: workspace.summary.vatCollected,
          lowStockCount: workspace.summary.lowStockCount,
          outstandingCredit: workspace.summary.outstandingCredit,
        },
      },
    });
    return res.plan;
  },
};
