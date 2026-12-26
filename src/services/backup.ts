import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  SCHEMA_VERSION,
  type AppDatabaseRecords,
  type BackupPayload,
  type BackupSnapshot,
  type BackupStatus,
} from '../types';
import { getTodayAD } from './dueDates';
import {
  deleteSnapshotsById,
  getAllRecords,
  getAllSnapshots,
  putSnapshot,
} from './storage';

export const AUTO_BACKUP_FILENAME = 'insurance-auto-backup.json';
export const AUTO_BACKUP_DEBOUNCE_MS = 600;
export const MAX_RECENT_SNAPSHOTS = 10;
export const MAX_DAILY_SNAPSHOT_DAYS = 30;
export const EXTERNAL_EXPORT_REMINDER_DAYS = 7;

export function buildBackupPayload(
  records: AppDatabaseRecords,
  exportedAt = new Date().toISOString()
): BackupPayload {
  return {
    schemaVersion: SCHEMA_VERSION,
    appName: 'BimaSaathi',
    exportedAt,
    records,
  };
}

/**
 * Pure retention policy:
 * Keep the latest 10 snapshots PLUS 1 snapshot per calendar day for the last 30 days.
 * Returns IDs to keep and IDs to prune.
 */
export function selectSnapshotsToPrune(
  snapshots: BackupSnapshot[],
  maxRecent = MAX_RECENT_SNAPSHOTS,
  maxDailyDays = MAX_DAILY_SNAPSHOT_DAYS,
  now: Date = new Date()
): { keepIds: Set<string>; pruneIds: string[] } {
  const sorted = [...snapshots].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );

  const keepIds = new Set<string>();
  const cutoffMs = now.getTime() - maxDailyDays * 86_400_000;

  // 1. Always keep the most recent N snapshots
  for (let i = 0; i < Math.min(maxRecent, sorted.length); i++) {
    keepIds.add(sorted[i].id);
  }

  // 2. Keep the newest snapshot per day for the last maxDailyDays days
  const keptDays = new Set<string>();
  for (const snap of sorted) {
    const snapMs = Date.parse(snap.createdAt);
    if (snapMs < cutoffMs) continue;
    if (!keptDays.has(snap.dayKey)) {
      keptDays.add(snap.dayKey);
      keepIds.add(snap.id);
    }
  }

  const pruneIds = sorted.filter((s) => !keepIds.has(s.id)).map((s) => s.id);
  return { keepIds, pruneIds };
}

export function isExternalExportOverdue(
  lastExternalExportAt: string | null,
  now: Date = new Date()
): { overdue: boolean; daysSince: number | null } {
  if (!lastExternalExportAt) {
    return { overdue: true, daysSince: null };
  }
  const ms = Date.parse(lastExternalExportAt);
  if (Number.isNaN(ms)) {
    return { overdue: true, daysSince: null };
  }
  const daysSince = Math.floor((now.getTime() - ms) / 86_400_000);
  return { overdue: daysSince >= EXTERNAL_EXPORT_REMINDER_DAYS, daysSince };
}

/** Write auto-backup JSON to Android scoped storage when running natively. */
async function writeNativeBackupFile(json: string, filename: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await Filesystem.writeFile({
    path: filename,
    data: json,
    directory: Directory.Data,
    encoding: Encoding.UTF8,
    recursive: true,
  });
}

export async function createSnapshotNow(
  reason: BackupSnapshot['reason'] = 'auto',
  now: Date = new Date()
): Promise<BackupSnapshot> {
  const records = await getAllRecords();
  const iso = now.toISOString();
  const payload = buildBackupPayload(records, iso);
  const json = JSON.stringify(payload);
  const snapshot: BackupSnapshot = {
    id: `snap-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: iso,
    reason,
    dayKey: getTodayAD(now),
    sizeBytes: new Blob([json]).size,
    payload,
  };

  await putSnapshot(snapshot);
  await writeNativeBackupFile(json, AUTO_BACKUP_FILENAME);

  const all = await getAllSnapshots();
  const { pruneIds } = selectSnapshotsToPrune(all, MAX_RECENT_SNAPSHOTS, MAX_DAILY_SNAPSHOT_DAYS, now);
  if (pruneIds.length > 0) {
    await deleteSnapshotsById(pruneIds);
  }

  return snapshot;
}

export function downloadJsonFile(json: string, filename: string): void {
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Shares or downloads the latest backup JSON file cleanly on Android or Web. */
export async function exportBackupExternally(
  filename = `bima-saathi-backup-${getTodayAD()}.json`
): Promise<BackupPayload> {
  const records = await getAllRecords();
  const payload = buildBackupPayload(records);
  const json = JSON.stringify(payload, null, 2);

  if (Capacitor.isNativePlatform()) {
    const result = await Filesystem.writeFile({
      path: filename,
      data: json,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    await Share.share({
      title: 'BimaSaathi Backup',
      text: 'Life insurance client and policy backup file',
      url: result.uri,
      dialogTitle: 'Export Backup JSON',
    });
  } else {
    downloadJsonFile(json, filename);
  }

  return payload;
}

type StatusListener = (status: BackupStatus) => void;

class AutoBackupManager {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<StatusListener>();
  private lastExternalExportAt: string | null = null;
  private status: BackupStatus = {
    state: 'idle',
    lastSavedAt: null,
    error: null,
    externalExportOverdue: false,
    daysSinceExternalExport: null,
  };

  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => this.listeners.delete(listener);
  }

  setLastExternalExportAt(iso: string | null): void {
    this.lastExternalExportAt = iso;
    this.emit({ ...this.status });
  }

  private emit(next: BackupStatus): void {
    const reminder = isExternalExportOverdue(this.lastExternalExportAt);
    this.status = {
      ...next,
      externalExportOverdue: reminder.overdue,
      daysSinceExternalExport: reminder.daysSince,
    };
    this.listeners.forEach((fn) => fn(this.status));
  }

  schedule(): void {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.emit({ ...this.status, state: 'saving', error: null });
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush('auto');
    }, AUTO_BACKUP_DEBOUNCE_MS);
  }

  async flush(reason: BackupSnapshot['reason'] = 'manual'): Promise<BackupSnapshot | null> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.emit({ ...this.status, state: 'saving', error: null });
    try {
      const snap = await createSnapshotNow(reason);
      this.emit({
        ...this.status,
        state: 'backed_up',
        lastSavedAt: snap.createdAt,
        error: null,
      });
      return snap;
    } catch (err) {
      this.emit({
        ...this.status,
        state: 'failed',
        error: err instanceof Error ? err.message : 'Backup failed',
      });
      return null;
    }
  }
}

export const autoBackupManager = new AutoBackupManager();
