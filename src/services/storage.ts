import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  COLLECTION_NAMES,
  SETTINGS_ID,
  createDefaultSettings,
  type AppDatabaseRecords,
  type BackupSnapshot,
  type CalculatorRate,
  type Client,
  type CollectionName,
  type Payment,
  type Policy,
  type Settings,
  type Target,
} from '../types';

export const DB_NAME = 'bima-saathi-nepal-db';
export const DB_VERSION = 1;

interface BimaSaathiDBSchema extends DBSchema {
  clients: { key: string; value: Client; indexes: { 'by-updated': string } };
  policies: {
    key: string;
    value: Policy;
    indexes: { 'by-client': string; 'by-due': string; 'by-updated': string };
  };
  payments: {
    key: string;
    value: Payment;
    indexes: { 'by-policy': string; 'by-client': string; 'by-date': string };
  };
  targets: { key: string; value: Target; indexes: { 'by-updated': string } };
  settings: { key: string; value: Settings };
  calculatorRates: { key: string; value: CalculatorRate; indexes: { 'by-updated': string } };
  snapshots: {
    key: string;
    value: BackupSnapshot;
    indexes: { 'by-created': string; 'by-day': string };
  };
}

let dbPromise: Promise<IDBPDatabase<BimaSaathiDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<BimaSaathiDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<BimaSaathiDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('clients')) {
          const store = db.createObjectStore('clients', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('policies')) {
          const store = db.createObjectStore('policies', { keyPath: 'id' });
          store.createIndex('by-client', 'clientId');
          store.createIndex('by-due', 'nextDueDate');
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('payments')) {
          const store = db.createObjectStore('payments', { keyPath: 'id' });
          store.createIndex('by-policy', 'policyId');
          store.createIndex('by-client', 'clientId');
          store.createIndex('by-date', 'paidDate');
        }
        if (!db.objectStoreNames.contains('targets')) {
          const store = db.createObjectStore('targets', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('calculatorRates')) {
          const store = db.createObjectStore('calculatorRates', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('snapshots')) {
          const store = db.createObjectStore('snapshots', { keyPath: 'id' });
          store.createIndex('by-created', 'createdAt');
          store.createIndex('by-day', 'dayKey');
        }
      },
    });
  }
  return dbPromise;
}

/** Used in tests to reset connection cleanly. */
export async function closeAndResetDB(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

export async function getAllRecords(): Promise<AppDatabaseRecords> {
  const db = await getDB();
  const [clients, policies, payments, targets, settings, calculatorRates] = await Promise.all([
    db.getAll('clients'),
    db.getAll('policies'),
    db.getAll('payments'),
    db.getAll('targets'),
    db.getAll('settings'),
    db.getAll('calculatorRates'),
  ]);
  return { clients, policies, payments, targets, settings, calculatorRates };
}

export async function getSettings(): Promise<Settings> {
  const db = await getDB();
  const existing = await db.get('settings', SETTINGS_ID);
  if (existing && !existing.deletedAt) return existing;
  const defaults = createDefaultSettings();
  await db.put('settings', defaults);
  return defaults;
}

export async function saveSettings(settings: Settings): Promise<Settings> {
  const db = await getDB();
  const updated: Settings = {
    ...settings,
    id: SETTINGS_ID,
    updatedAt: new Date().toISOString(),
    deletedAt: null,
  };
  await db.put('settings', updated);
  return updated;
}

export async function putRecord<K extends CollectionName>(
  collection: K,
  record: AppDatabaseRecords[K][number]
): Promise<void> {
  const db = await getDB();
  await db.put(collection, record as never);
}

/** Soft-delete by setting deletedAt and updatedAt tombstones. */
export async function softDeleteRecord<K extends CollectionName>(
  collection: K,
  id: string,
  now = new Date().toISOString()
): Promise<boolean> {
  const db = await getDB();
  const existing = await db.get(collection, id);
  if (!existing) return false;
  await db.put(collection, {
    ...existing,
    deletedAt: now,
    updatedAt: now,
  } as never);
  return true;
}

/** Atomically replaces all 6 collections inside a single IndexedDB transaction. */
export async function replaceAllRecords(records: AppDatabaseRecords): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(COLLECTION_NAMES, 'readwrite');
  await Promise.all(
    COLLECTION_NAMES.map(async (name) => {
      const store = tx.objectStore(name);
      await store.clear();
      for (const item of records[name]) {
        await store.put(item as never);
      }
    })
  );
  await tx.done;
}

export async function putSnapshot(snapshot: BackupSnapshot): Promise<void> {
  const db = await getDB();
  await db.put('snapshots', snapshot);
}

export async function getAllSnapshots(): Promise<BackupSnapshot[]> {
  const db = await getDB();
  const list = await db.getAll('snapshots');
  return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function deleteSnapshotsById(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDB();
  const tx = db.transaction('snapshots', 'readwrite');
  await Promise.all(ids.map((id) => tx.store.delete(id)));
  await tx.done;
}

/** Permanently erases all local IndexedDB stores (used after explicit ERASE confirmation). */
export async function eraseAllLocalData(): Promise<void> {
  const db = await getDB();
  const stores = [...COLLECTION_NAMES, 'snapshots'] as const;
  const tx = db.transaction(stores, 'readwrite');
  await Promise.all(stores.map((name) => tx.objectStore(name).clear()));
  await tx.done;
}
