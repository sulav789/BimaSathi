import {
  COLLECTION_NAMES,
  SCHEMA_VERSION,
  type AppDatabaseRecords,
  type BackupPayload,
  type BaseRecord,
  type CollectionName,
  type MergeResult,
  type MergeSummary,
} from '../types';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  payload?: BackupPayload;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidBaseRecord(item: unknown): item is BaseRecord {
  if (!isPlainObject(item)) return false;
  if (typeof item.id !== 'string' || item.id.trim().length === 0) return false;
  if (typeof item.createdAt !== 'string' || Number.isNaN(Date.parse(item.createdAt))) return false;
  if (typeof item.updatedAt !== 'string' || Number.isNaN(Date.parse(item.updatedAt))) return false;
  if (item.deletedAt !== null && item.deletedAt !== undefined) {
    if (typeof item.deletedAt !== 'string' || Number.isNaN(Date.parse(item.deletedAt))) {
      return false;
    }
  }
  return true;
}

/**
 * Validates an imported JSON backup object (or raw JSON string).
 * Checks schemaVersion, exportedAt, and every collection's records.
 */
export function validateBackupPayload(input: unknown): ValidationResult {
  const errors: string[] = [];
  let data: unknown = input;

  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      return { valid: false, errors: ['File is not valid JSON.'] };
    }
  }

  if (!isPlainObject(data)) {
    return { valid: false, errors: ['Backup root must be a JSON object.'] };
  }

  if (typeof data.schemaVersion !== 'number' || !Number.isInteger(data.schemaVersion)) {
    errors.push('Missing or invalid schemaVersion.');
  } else if (data.schemaVersion < 1 || data.schemaVersion > SCHEMA_VERSION) {
    errors.push(
      `Unsupported schemaVersion ${data.schemaVersion}. Supported version: 1..${SCHEMA_VERSION}.`
    );
  }

  if (typeof data.exportedAt !== 'string' || Number.isNaN(Date.parse(data.exportedAt))) {
    errors.push('Missing or invalid exportedAt timestamp.');
  }

  if (!isPlainObject(data.records)) {
    errors.push('Missing or invalid records object.');
  } else {
    for (const collection of COLLECTION_NAMES) {
      const items = data.records[collection];
      if (!Array.isArray(items)) {
        errors.push(`Collection "${collection}" must be an array.`);
        continue;
      }
      for (let i = 0; i < items.length; i++) {
        if (!isValidBaseRecord(items[i])) {
          errors.push(`Invalid record in "${collection}" at index ${i} (missing id or timestamps).`);
          break;
        }
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Normalize missing deletedAt to null
  const rawRecords = data.records as Record<string, BaseRecord[]>;
  const normalizedRecords = {} as AppDatabaseRecords;
  for (const collection of COLLECTION_NAMES) {
    (normalizedRecords as Record<CollectionName, BaseRecord[]>)[collection] =
      rawRecords[collection].map((r) => ({
        ...r,
        deletedAt: r.deletedAt ?? null,
      }));
  }

  return {
    valid: true,
    errors: [],
    payload: {
      schemaVersion: data.schemaVersion as number,
      appName: typeof data.appName === 'string' ? data.appName : 'BimaSaathi',
      exportedAt: data.exportedAt as string,
      records: normalizedRecords,
    },
  };
}

function getEffectiveTimestampMs(record: BaseRecord): number {
  const updated = Date.parse(record.updatedAt);
  const deleted = record.deletedAt ? Date.parse(record.deletedAt) : 0;
  return Math.max(Number.isNaN(updated) ? 0 : updated, Number.isNaN(deleted) ? 0 : deleted);
}

/**
 * Merges two arrays of BaseRecord by `id` using Last-Write-Wins on updatedAt/deletedAt.
 * Soft-deleted tombstones are preserved and win whenever their timestamp is >= the active record's timestamp,
 * so merging an old backup will NEVER resurrect a deleted record.
 */
function mergeCollection<T extends BaseRecord>(
  local: T[],
  incoming: T[],
  collection: CollectionName
): { items: T[]; summary: MergeSummary } {
  const map = new Map<string, T>();
  for (const rec of local) {
    map.set(rec.id, rec);
  }

  let added = 0;
  let updated = 0;
  let keptLocal = 0;
  let tombstonesApplied = 0;
  let unchanged = 0;

  for (const inc of incoming) {
    const existing = map.get(inc.id);
    if (!existing) {
      map.set(inc.id, { ...inc, deletedAt: inc.deletedAt ?? null });
      added++;
      if (inc.deletedAt) tombstonesApplied++;
      continue;
    }

    const localMs = getEffectiveTimestampMs(existing);
    const incMs = getEffectiveTimestampMs(inc);

    if (incMs === localMs) {
      // Tie-breaker: tombstone wins so deletions are never accidentally reverted
      if (inc.deletedAt && !existing.deletedAt) {
        map.set(inc.id, { ...inc, deletedAt: inc.deletedAt });
        updated++;
        tombstonesApplied++;
      } else {
        unchanged++;
      }
      continue;
    }

    if (incMs > localMs) {
      map.set(inc.id, { ...inc, deletedAt: inc.deletedAt ?? null });
      updated++;
      if (inc.deletedAt && !existing.deletedAt) {
        tombstonesApplied++;
      }
    } else {
      keptLocal++;
    }
  }

  return {
    items: Array.from(map.values()),
    summary: {
      collection,
      added,
      updated,
      keptLocal,
      tombstonesApplied,
      unchanged,
    },
  };
}

/**
 * Smart Merge: combines local and incoming backup records newest-by-id while respecting tombstones.
 */
export function smartMergeRecords(
  local: AppDatabaseRecords,
  incoming: AppDatabaseRecords
): MergeResult {
  const merged = {} as AppDatabaseRecords;
  const summaries: MergeSummary[] = [];
  let totalAdded = 0;
  let totalUpdated = 0;
  let totalTombstonesApplied = 0;

  for (const collection of COLLECTION_NAMES) {
    const result = mergeCollection(
      local[collection] as BaseRecord[],
      incoming[collection] as BaseRecord[],
      collection
    );
    (merged as Record<CollectionName, BaseRecord[]>)[collection] = result.items;
    summaries.push(result.summary);
    totalAdded += result.summary.added;
    totalUpdated += result.summary.updated;
    totalTombstonesApplied += result.summary.tombstonesApplied;
  }

  return {
    merged,
    summaries,
    totalAdded,
    totalUpdated,
    totalTombstonesApplied,
  };
}

export function createEmptyDatabaseRecords(): AppDatabaseRecords {
  return {
    clients: [],
    policies: [],
    payments: [],
    targets: [],
    settings: [],
    calculatorRates: [],
  };
}
