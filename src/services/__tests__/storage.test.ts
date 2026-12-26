import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  closeAndResetDB,
  getAllRecords,
  putRecord,
  replaceAllRecords,
  softDeleteRecord,
} from '../storage';
import { createEmptyDatabaseRecords } from '../merge';
import type { Client } from '../../types';

afterEach(async () => {
  await closeAndResetDB();
});

describe('storage service (IndexedDB)', () => {
  it('stores and soft-deletes records cleanly', async () => {
    await replaceAllRecords(createEmptyDatabaseRecords());

    const client: Client = {
      id: 'client-test-1',
      createdAt: '2026-12-26T10:00:00.000Z',
      updatedAt: '2026-12-26T10:00:00.000Z',
      deletedAt: null,
      fullName: 'Aarav Gurung',
      phone: '9851001122',
    };

    await putRecord('clients', client);
    let all = await getAllRecords();
    expect(all.clients).toHaveLength(1);
    expect(all.clients[0].deletedAt).toBeNull();

    const ok = await softDeleteRecord('clients', client.id, '2026-12-26T11:00:00.000Z');
    expect(ok).toBe(true);

    all = await getAllRecords();
    expect(all.clients).toHaveLength(1);
    expect(all.clients[0].deletedAt).toBe('2026-12-26T11:00:00.000Z');
  });
});
