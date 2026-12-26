import { describe, expect, it } from 'vitest';
import {
  createEmptyDatabaseRecords,
  smartMergeRecords,
  validateBackupPayload,
} from '../merge';
import { SCHEMA_VERSION, type Client } from '../../types';

function makeClient(overrides: Partial<Client> & { id: string }): Client {
  return {
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
    fullName: 'Test Client',
    phone: '9841000000',
    ...overrides,
  };
}

describe('merge service', () => {
  it('validates a well-formed backup payload', () => {
    const valid = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: '2026-12-26T10:00:00.000Z',
      records: createEmptyDatabaseRecords(),
    };
    const res = validateBackupPayload(JSON.stringify(valid));
    expect(res.valid).toBe(true);
    expect(res.errors).toHaveLength(0);
  });

  it('rejects invalid schemaVersion, missing exportedAt, or malformed records', () => {
    expect(validateBackupPayload('not-json').valid).toBe(false);
    expect(
      validateBackupPayload({
        schemaVersion: 99,
        exportedAt: '2026-12-26T10:00:00.000Z',
        records: createEmptyDatabaseRecords(),
      }).valid
    ).toBe(false);
    expect(
      validateBackupPayload({
        schemaVersion: 1,
        exportedAt: 'invalid-date',
        records: createEmptyDatabaseRecords(),
      }).valid
    ).toBe(false);
    expect(
      validateBackupPayload({
        schemaVersion: 1,
        exportedAt: '2026-12-26T10:00:00.000Z',
        records: { ...createEmptyDatabaseRecords(), clients: [{ bad: true }] },
      }).valid
    ).toBe(false);
  });

  it('does NOT resurrect a soft-deleted record when merging an older backup', () => {
    const local = createEmptyDatabaseRecords();
    local.clients = [
      makeClient({
        id: 'c-1',
        fullName: 'Deleted Client',
        updatedAt: '2026-12-20T12:00:00.000Z',
        deletedAt: '2026-12-20T12:00:00.000Z',
      }),
    ];

    const oldBackup = createEmptyDatabaseRecords();
    oldBackup.clients = [
      makeClient({
        id: 'c-1',
        fullName: 'Old Active Version',
        updatedAt: '2026-12-10T12:00:00.000Z',
        deletedAt: null,
      }),
    ];

    const result = smartMergeRecords(local, oldBackup);
    expect(result.merged.clients).toHaveLength(1);
    expect(result.merged.clients[0].deletedAt).toBe('2026-12-20T12:00:00.000Z');
    expect(result.merged.clients[0].fullName).toBe('Deleted Client');
  });

  it('applies newer records and tombstones from incoming backup', () => {
    const local = createEmptyDatabaseRecords();
    local.clients = [
      makeClient({ id: 'c-1', fullName: 'Old Name', updatedAt: '2026-01-01T00:00:00.000Z' }),
      makeClient({ id: 'c-2', fullName: 'To Delete', updatedAt: '2026-01-01T00:00:00.000Z' }),
    ];

    const incoming = createEmptyDatabaseRecords();
    incoming.clients = [
      makeClient({ id: 'c-1', fullName: 'New Name', updatedAt: '2026-06-01T00:00:00.000Z' }),
      makeClient({
        id: 'c-2',
        fullName: 'To Delete',
        updatedAt: '2026-06-01T00:00:00.000Z',
        deletedAt: '2026-06-01T00:00:00.000Z',
      }),
      makeClient({ id: 'c-3', fullName: 'Brand New', updatedAt: '2026-06-01T00:00:00.000Z' }),
    ];

    const result = smartMergeRecords(local, incoming);
    expect(result.totalAdded).toBe(1);
    expect(result.totalUpdated).toBe(2);
    expect(result.totalTombstonesApplied).toBe(1);

    const byId = new Map(result.merged.clients.map((c) => [c.id, c]));
    expect(byId.get('c-1')?.fullName).toBe('New Name');
    expect(byId.get('c-2')?.deletedAt).toBe('2026-06-01T00:00:00.000Z');
    expect(byId.get('c-3')?.fullName).toBe('Brand New');
  });

  it('prefers tombstone on identical timestamp tie', () => {
    const ts = '2026-06-01T00:00:00.000Z';
    const local = createEmptyDatabaseRecords();
    local.clients = [makeClient({ id: 'c-1', updatedAt: ts, deletedAt: null })];

    const incoming = createEmptyDatabaseRecords();
    incoming.clients = [makeClient({ id: 'c-1', updatedAt: ts, deletedAt: ts })];

    const result = smartMergeRecords(local, incoming);
    expect(result.merged.clients[0].deletedAt).toBe(ts);
  });
});
