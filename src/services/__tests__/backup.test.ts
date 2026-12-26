import { describe, expect, it } from 'vitest';
import {
  isExternalExportOverdue,
  selectSnapshotsToPrune,
} from '../backup';
import { createEmptyDatabaseRecords } from '../merge';
import { SCHEMA_VERSION, type BackupSnapshot } from '../../types';

function makeSnap(id: string, iso: string): BackupSnapshot {
  return {
    id,
    createdAt: iso,
    reason: 'auto',
    dayKey: iso.slice(0, 10),
    sizeBytes: 100,
    payload: {
      schemaVersion: SCHEMA_VERSION,
      appName: 'BimaSaathi',
      exportedAt: iso,
      records: createEmptyDatabaseRecords(),
    },
  };
}

describe('backup retention & reminder', () => {
  it('keeps the latest 10 snapshots plus 1 per day for 30 days', () => {
    const now = new Date('2026-12-26T12:00:00.000Z');
    const snaps: BackupSnapshot[] = [];

    // 15 snapshots on today
    for (let i = 0; i < 15; i++) {
      const hour = String(i).padStart(2, '0');
      snaps.push(makeSnap(`today-${i}`, `2026-12-26T${hour}:00:00.000Z`));
    }

    // 2 snapshots on day -5 (should keep only newest)
    snaps.push(makeSnap('d5-old', '2026-12-21T08:00:00.000Z'));
    snaps.push(makeSnap('d5-new', '2026-12-21T18:00:00.000Z'));

    // 1 snapshot 40 days ago (should prune)
    snaps.push(makeSnap('d40', '2026-11-10T10:00:00.000Z'));

    const { keepIds, pruneIds } = selectSnapshotsToPrune(snaps, 10, 30, now);

    expect(keepIds.has('today-14')).toBe(true);
    expect(keepIds.has('today-5')).toBe(true);
    expect(keepIds.has('today-4')).toBe(false); // outside top 10 & same day already kept
    expect(keepIds.has('d5-new')).toBe(true);
    expect(keepIds.has('d5-old')).toBe(false);
    expect(keepIds.has('d40')).toBe(false);
    expect(pruneIds).toContain('d40');
    expect(pruneIds).toContain('d5-old');
  });

  it('flags external export reminder after 7 days', () => {
    const now = new Date('2026-12-26T12:00:00.000Z');
    expect(isExternalExportOverdue(null, now).overdue).toBe(true);
    expect(isExternalExportOverdue('2026-12-24T12:00:00.000Z', now)).toEqual({
      overdue: false,
      daysSince: 2,
    });
    expect(isExternalExportOverdue('2026-12-18T12:00:00.000Z', now)).toEqual({
      overdue: true,
      daysSince: 8,
    });
  });
});
