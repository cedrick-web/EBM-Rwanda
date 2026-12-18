import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyOptimisticSaleToBalances,
  computeSyncPhase,
  createOfflineQueuedSale,
  isNetworkUnavailableError,
  markQueueItemRetryFailure,
} from './offlineQueue';
import type { Business, InventoryBalance, Product, UserProfile } from './types';

const mockBusiness: Business = {
  id: 'biz_1',
  name: 'Kigali Prime Retail',
  legalName: 'Kigali Prime Retail Ltd',
  tin: '104829310',
  phone: '+250788310450',
  email: 'finance@kigaliprime.rw',
  address: 'Kigali',
  currencyCode: 'RWF',
  timezone: 'Africa/Kigali',
  taxMode: 'inclusive',
  localLevyRate: 0,
  ebmMode: 'sandbox_simulation',
  ebmMrc: 'MRC-RW-004821',
  ebmSdcId: 'SDC001048293',
  receiptPrefix: 'KPR',
  receiptFooter: 'Murakoze!',
  allowNegativeStock: false,
};

const mockUser: UserProfile = {
  id: 'usr_1',
  businessId: 'biz_1',
  branchId: null,
  email: 'cashier@kigaliprime.rw',
  displayName: 'Aline Mukamana',
  phone: '+250788000001',
  role: 'cashier',
  status: 'active',
  preferredLanguage: 'rw',
  lastLoginAt: null,
};

const mockProducts: Product[] = [
  {
    id: 'prd_coffee',
    businessId: 'biz_1',
    categoryId: 'cat_1',
    name: 'Gorilla Coffee',
    nameRw: 'Ikawa ya Gorilla',
    sku: 'GOR-1',
    barcode: '123456',
    unit: 'bag',
    unitCost: 4000,
    sellingPrice: 5900,
    reorderLevel: 5,
    taxCategory: 'B_VAT_18',
    isActive: true,
    archivedAt: null,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'prd_milk',
    businessId: 'biz_1',
    categoryId: 'cat_1',
    name: 'Inyange Milk',
    nameRw: 'Amata ya Inyange',
    sku: 'INY-1',
    barcode: '654321',
    unit: 'pack',
    unitCost: 1100,
    sellingPrice: 1500,
    reorderLevel: 10,
    taxCategory: 'A_EXEMPT',
    isActive: true,
    archivedAt: null,
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

test('createOfflineQueuedSale produces queued_offline EBM receipt with Rwanda VAT 18% and levy', () => {
  const queued = createOfflineQueuedSale({
    business: mockBusiness,
    user: mockUser,
    branchName: 'Kigali Heights',
    customer: { id: 'cus_1', name: 'Horizon', tin: '105441209' },
    products: mockProducts,
    nowIso: '2026-12-11T08:00:00.000Z',
    payload: {
      branchId: 'br_hq',
      customerId: 'cus_1',
      paymentMethod: 'mtn_momo',
      paymentReference: 'MOMO-OFF-1',
      discountTotal: 0,
      localLevyRate: 0.01,
      idempotencyKey: 'pos-abc12345',
      items: [
        { productId: 'prd_coffee', quantity: 2 },
        { productId: 'prd_milk', quantity: 1 },
      ],
    },
  });

  assert.equal(queued.previewSale.ebm.syncStatus, 'queued_offline');
  assert.equal(queued.previewSale.taxTotal, 1800); // 11800 * 18 / 118 = 1800
  assert.equal(queued.previewSale.ebm.taxBreakdown.exemptA, 1500);
  assert.equal(queued.previewSale.ebm.taxBreakdown.taxableB, 10000);
  assert.equal(queued.previewSale.localLevyAmount, 115); // 1% of (10000 + 1500) = 115
  assert.equal(queued.previewSale.total, 13415); // 11800 + 1500 + 115
  assert.match(queued.previewSale.receiptNumber, /^KPR-OFF-/);
});

test('applyOptimisticSaleToBalances deducts stock only for matching branch', () => {
  const balances: InventoryBalance[] = [
    { businessId: 'biz_1', branchId: 'br_hq', productId: 'prd_coffee', quantity: 10, updatedAt: '' },
    { businessId: 'biz_1', branchId: 'br_nyab', productId: 'prd_coffee', quantity: 8, updatedAt: '' },
  ];
  const updated = applyOptimisticSaleToBalances(
    balances,
    'br_hq',
    [{ productId: 'prd_coffee', quantity: 3 }],
    false,
    '2026-12-11T08:00:00.000Z'
  );
  assert.equal(updated[0].quantity, 7);
  assert.equal(updated[1].quantity, 8);
});

test('isNetworkUnavailableError distinguishes offline outages from RBAC and stock errors', () => {
  assert.equal(isNetworkUnavailableError(new TypeError('Failed to fetch'), true), true);
  assert.equal(isNetworkUnavailableError(new Error('auth/network-request-failed'), true), true);
  assert.equal(
    isNetworkUnavailableError(
      Object.assign(new Error('The operation could not be completed'), { code: 'unavailable' }),
      true
    ),
    true
  );
  assert.equal(
    isNetworkUnavailableError(
      new Error('Could not reach Cloud Firestore backend. Connection failed 1 times.'),
      true
    ),
    true
  );
  assert.equal(isNetworkUnavailableError(new Error('Any error'), false), true);
  assert.equal(
    isNetworkUnavailableError(new Error('INSUFFICIENT_STOCK:Ikawa ya Gorilla:2'), true),
    false
  );
  assert.equal(
    isNetworkUnavailableError(new Error('FORBIDDEN: Your role cannot complete POS sales.'), true),
    false
  );
  assert.equal(
    isNetworkUnavailableError(new Error('Missing or insufficient permissions.'), true),
    false
  );
  assert.equal(
    isNetworkUnavailableError(
      Object.assign(new Error('The operation could not be completed'), { code: 'permission-denied' }),
      true
    ),
    false
  );
});

test('computeSyncPhase and markQueueItemRetryFailure track lifecycle accurately', () => {
  assert.equal(
    computeSyncPhase({ online: false, syncing: false, pendingCount: 2, lastSyncError: null }),
    'offline'
  );
  assert.equal(
    computeSyncPhase({ online: true, syncing: true, pendingCount: 2, lastSyncError: null }),
    'syncing'
  );
  assert.equal(
    computeSyncPhase({ online: true, syncing: false, pendingCount: 2, lastSyncError: 'timeout' }),
    'error'
  );
  assert.equal(
    computeSyncPhase({ online: true, syncing: false, pendingCount: 2, lastSyncError: null }),
    'pending'
  );
  assert.equal(
    computeSyncPhase({ online: true, syncing: false, pendingCount: 0, lastSyncError: null }),
    'synced'
  );

  const queued = createOfflineQueuedSale({
    business: mockBusiness,
    user: mockUser,
    branchName: 'HQ',
    customer: null,
    products: mockProducts,
    payload: {
      branchId: 'br_hq',
      customerId: null,
      paymentMethod: 'cash',
      paymentReference: null,
      discountTotal: 0,
      localLevyRate: 0,
      idempotencyKey: 'pos-retry-01',
      items: [{ productId: 'prd_milk', quantity: 1 }],
    },
  });
  const retried = markQueueItemRetryFailure(queued, 'Network timeout', '2026-12-11T08:05:00.000Z');
  assert.equal(retried.attempts, 1);
  assert.equal(retried.lastError, 'Network timeout');
});
