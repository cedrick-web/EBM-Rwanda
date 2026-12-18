import assert from 'node:assert/strict';
import test from 'node:test';
import { createOfflineQueuedSale } from '../domain/offlineQueue';
import type { Business, Product, UserProfile } from '../domain/types';
import {
  enqueueOfflineSale,
  flushOfflineSalesQueue,
  getQueuedSalesForBusiness,
  getSyncStateSnapshot,
  removeOfflineSale,
  subscribeSyncState,
} from './offlineStorage';

const biz: Business = {
  id: 'biz_offline_test',
  name: 'Kigali Offline Store',
  legalName: 'Kigali Offline Store Ltd',
  tin: '104829310',
  phone: '+250788310450',
  email: 'pos@kigalioffline.rw',
  address: 'Kigali',
  currencyCode: 'RWF',
  timezone: 'Africa/Kigali',
  taxMode: 'inclusive',
  localLevyRate: 0,
  ebmMode: 'sandbox_simulation',
  ebmMrc: 'MRC-RW-001',
  ebmSdcId: 'SDC001',
  receiptPrefix: 'KOS',
  receiptFooter: 'Murakoze!',
  allowNegativeStock: false,
};

const user: UserProfile = {
  id: 'u_cashier',
  businessId: biz.id,
  branchId: 'br_hq',
  email: 'cashier@kigalioffline.rw',
  displayName: 'Grace Uwase',
  phone: '+250788000111',
  role: 'cashier',
  status: 'active',
  preferredLanguage: 'rw',
  lastLoginAt: null,
};

const products: Product[] = [
  {
    id: 'prd_1',
    businessId: biz.id,
    categoryId: 'cat_1',
    name: 'Inyange Fresh Milk 1L',
    nameRw: 'Amata ya Inyange 1L',
    sku: 'INY-1001',
    barcode: '6161100140011',
    unit: 'pack',
    unitCost: 1100,
    sellingPrice: 1500,
    reorderLevel: 10,
    taxCategory: 'A_EXEMPT',
    isActive: true,
    archivedAt: null,
    updatedAt: '2026-12-16T00:00:00Z',
  },
];

test('offline POS sales queue, track retry error, and flush cleanly when connectivity returns', async () => {
  const events: string[] = [];
  const unsub = subscribeSyncState((s) => {
    events.push(`${s.phase}:${s.pendingCount}`);
  });

  const sale1 = createOfflineQueuedSale({
    business: biz,
    user,
    branchName: 'Kigali HQ',
    customer: null,
    products,
    nowIso: '2026-12-16T10:00:00.000Z',
    payload: {
      branchId: 'br_hq',
      customerId: null,
      paymentMethod: 'cash',
      paymentReference: null,
      discountTotal: 0,
      localLevyRate: 0,
      idempotencyKey: 'off-pos-key-001',
      items: [{ productId: 'prd_1', quantity: 2 }],
    },
  });

  const sale2 = createOfflineQueuedSale({
    business: biz,
    user,
    branchName: 'Kigali HQ',
    customer: null,
    products,
    nowIso: '2026-12-16T10:01:00.000Z',
    payload: {
      branchId: 'br_hq',
      customerId: null,
      paymentMethod: 'mtn_momo',
      paymentReference: 'MOMO-OFF-99',
      discountTotal: 0,
      localLevyRate: 0,
      idempotencyKey: 'off-pos-key-002',
      items: [{ productId: 'prd_1', quantity: 1 }],
    },
  });

  try {
    await enqueueOfflineSale(sale1);
    await enqueueOfflineSale(sale2);

    const pending = await getQueuedSalesForBusiness(biz.id);
    assert.equal(pending.length, 2);
    assert.equal(getSyncStateSnapshot().pendingByBusiness[biz.id], 2);

    // 1. First flush attempt sees transient failure on 2nd sale while 1st succeeds
    let attempts = 0;
    const partialRes = await flushOfflineSalesQueue(biz.id, async (item) => {
      attempts += 1;
      if (item.id === sale2.id && attempts === 2) {
        throw new Error('Transient reconnect timeout');
      }
    });
    assert.equal(partialRes.syncedCount, 1);
    assert.equal(partialRes.failedCount, 1);
    assert.equal(getSyncStateSnapshot().phase, 'error');
    const remaining = await getQueuedSalesForBusiness(biz.id);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].attempts, 1);

    // 2. Retry flush once backend stabilizes -> remaining sale syncs & queue empties
    const finalRes = await flushOfflineSalesQueue(biz.id, async () => {
      // Succeeded against Firestore + EBM signing
    });
    assert.equal(finalRes.syncedCount, 1);
    assert.equal(finalRes.failedCount, 0);
    assert.equal((await getQueuedSalesForBusiness(biz.id)).length, 0);
    assert.equal(getSyncStateSnapshot().phase, 'synced');
    assert.ok(getSyncStateSnapshot().lastSyncedAt !== null);
    assert.ok(events.some((e) => e === 'pending:2'));
    assert.ok(events.includes('synced:0'));
  } finally {
    unsub();
    await removeOfflineSale(sale1.id);
    await removeOfflineSale(sale2.id);
  }
});
