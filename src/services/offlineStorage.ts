import {
  type NetworkSyncState,
  type QueuedOfflineSale,
  computeSyncPhase,
  markQueueItemRetryFailure,
} from '../domain/offlineQueue';

const DB_NAME = 'sms_rwanda_offline_db';
const DB_VERSION = 1;
const STORE_WORKSPACE = 'workspace_cache';
const STORE_QUEUE = 'offline_queue';
const LAST_SYNC_STORAGE_KEY = 'sms_rwanda_last_synced_at';

export interface CachedWorkspaceRecord {
  cacheKey: string;
  businessId: string;
  branchId: string;
  cachedAt: string;
  bundle: unknown;
}

type SyncListener = (state: NetworkSyncState) => void;

const listeners = new Set<SyncListener>();
let initializedListeners = false;
let currentSyncing = false;
let currentLastError: string | null = null;
let currentQueueItems: QueuedOfflineSale[] = [];
let currentFirestoreCached = false;
let currentLastSyncedAt: string | null =
  typeof window !== 'undefined' ? window.localStorage.getItem(LAST_SYNC_STORAGE_KEY) : null;

function buildPendingByBusiness(items: QueuedOfflineSale[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    counts[item.businessId] = (counts[item.businessId] ?? 0) + 1;
  }
  return counts;
}

export function getSyncStateSnapshot(): NetworkSyncState {
  const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const pendingCount = currentQueueItems.length;
  return {
    online,
    phase: computeSyncPhase({
      online,
      syncing: currentSyncing,
      pendingCount,
      lastSyncError: currentLastError,
    }),
    pendingCount,
    pendingByBusiness: buildPendingByBusiness(currentQueueItems),
    lastSyncedAt: currentLastSyncedAt,
    lastSyncError: currentLastError,
    firestoreCached: currentFirestoreCached,
  };
}

function emitSyncState(): void {
  const snap = getSyncStateSnapshot();
  listeners.forEach((cb) => {
    try {
      cb(snap);
    } catch {
      // Isolate listener exceptions
    }
  });
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_WORKSPACE)) {
        db.createObjectStore(STORE_WORKSPACE, { keyPath: 'cacheKey' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        const store = db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
        store.createIndex('businessId', 'businessId', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function readAllQueueItemsFromIdb(): Promise<QueuedOfflineSale[]> {
  try {
    const idb = await openOfflineDb();
    return await new Promise<QueuedOfflineSale[]>((resolve, reject) => {
      const tx = idb.transaction(STORE_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_QUEUE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as QueuedOfflineSale[]) ?? [];
        rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return currentQueueItems;
  }
}

export async function refreshOfflineQueueSnapshot(): Promise<QueuedOfflineSale[]> {
  currentQueueItems = await readAllQueueItemsFromIdb();
  emitSyncState();
  return currentQueueItems;
}

export function ensureNetworkListeners(): void {
  if (initializedListeners || typeof window === 'undefined') return;
  initializedListeners = true;
  window.addEventListener('online', () => {
    currentLastError = null;
    emitSyncState();
  });
  window.addEventListener('offline', () => {
    emitSyncState();
  });
  void refreshOfflineQueueSnapshot();
}

export function subscribeSyncState(listener: SyncListener): () => void {
  ensureNetworkListeners();
  listeners.add(listener);
  listener(getSyncStateSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function markFirestorePersistentReady(enabled: boolean): void {
  currentFirestoreCached = enabled;
  emitSyncState();
}

export function markCloudSyncedNow(): void {
  currentLastSyncedAt = new Date().toISOString();
  currentLastError = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LAST_SYNC_STORAGE_KEY, currentLastSyncedAt);
    } catch {
      // Ignore storage quota errors
    }
  }
  emitSyncState();
}

export async function saveWorkspaceCache<T>(
  businessId: string,
  branchFilter: string | null | undefined,
  bundle: T
): Promise<void> {
  const key = `${businessId}::${branchFilter ?? 'default'}`;
  const record: CachedWorkspaceRecord = {
    cacheKey: key,
    businessId,
    branchId: branchFilter ?? 'default',
    cachedAt: new Date().toISOString(),
    bundle,
  };
  try {
    const idb = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_WORKSPACE, 'readwrite');
      tx.objectStore(STORE_WORKSPACE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-blocking cache save
  }
}

export async function loadWorkspaceCache<T>(
  businessId: string,
  branchFilter: string | null | undefined
): Promise<CachedWorkspaceRecord & { bundle: T } | null> {
  const exactKey = `${businessId}::${branchFilter ?? 'default'}`;
  const fallbackKey = `${businessId}::default`;
  try {
    const idb = await openOfflineDb();
    const record = await new Promise<CachedWorkspaceRecord | undefined>((resolve, reject) => {
      const tx = idb.transaction(STORE_WORKSPACE, 'readonly');
      const store = tx.objectStore(STORE_WORKSPACE);
      const req = store.get(exactKey);
      req.onsuccess = () => {
        if (req.result) {
          resolve(req.result as CachedWorkspaceRecord);
        } else if (exactKey !== fallbackKey) {
          const req2 = store.get(fallbackKey);
          req2.onsuccess = () => resolve(req2.result as CachedWorkspaceRecord | undefined);
          req2.onerror = () => reject(req2.error);
        } else {
          resolve(undefined);
        }
      };
      req.onerror = () => reject(req.error);
    });
    if (!record) return null;
    return record as CachedWorkspaceRecord & { bundle: T };
  } catch {
    return null;
  }
}

export async function enqueueOfflineSale(item: QueuedOfflineSale): Promise<void> {
  try {
    const idb = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback to in-memory list for current tab if IndexedDB is blocked
  }
  const existingIdx = currentQueueItems.findIndex((q) => q.id === item.id);
  if (existingIdx >= 0) {
    currentQueueItems[existingIdx] = item;
  } else {
    currentQueueItems = [...currentQueueItems, item];
  }
  emitSyncState();
}

export async function updateOfflineSale(item: QueuedOfflineSale): Promise<void> {
  try {
    const idb = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-blocking
  }
  currentQueueItems = currentQueueItems.map((q) => (q.id === item.id ? item : q));
  emitSyncState();
}

export async function removeOfflineSale(id: string): Promise<void> {
  try {
    const idb = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-blocking
  }
  currentQueueItems = currentQueueItems.filter((q) => q.id !== id);
  emitSyncState();
}

export async function getQueuedSalesForBusiness(businessId: string): Promise<QueuedOfflineSale[]> {
  const all = await refreshOfflineQueueSnapshot();
  return all.filter((item) => item.businessId === businessId);
}

let activeFlushPromise: Promise<{ syncedCount: number; failedCount: number }> | null = null;

export async function flushOfflineSalesQueue(
  businessId: string,
  replayFn: (item: QueuedOfflineSale) => Promise<void>
): Promise<{ syncedCount: number; failedCount: number }> {
  if (activeFlushPromise) return activeFlushPromise;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { syncedCount: 0, failedCount: 0 };
  }

  activeFlushPromise = (async () => {
    const items = (await getQueuedSalesForBusiness(businessId)).slice();
    if (items.length === 0) {
      return { syncedCount: 0, failedCount: 0 };
    }

    currentSyncing = true;
    currentLastError = null;
    emitSyncState();

    let syncedCount = 0;
    let failedCount = 0;

    try {
      for (const item of items) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          break;
        }
        try {
          await replayFn(item);
          await removeOfflineSale(item.id);
          syncedCount += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Sync failed';
          const updated = markQueueItemRetryFailure(item, msg);
          await updateOfflineSale(updated);
          currentLastError = msg;
          failedCount += 1;
          // Stop flushing further items if network dropped again
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            break;
          }
        }
      }

      if (syncedCount > 0 && failedCount === 0) {
        markCloudSyncedNow();
      }
      return { syncedCount, failedCount };
    } finally {
      currentSyncing = false;
      emitSyncState();
      activeFlushPromise = null;
    }
  })();

  return activeFlushPromise;
}
