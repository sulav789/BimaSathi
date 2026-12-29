import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createDefaultSettings,
  SETTINGS_ID,
  type AppDatabaseRecords,
  type BackupPayload,
  type BackupSnapshot,
  type BackupStatus,
  type CalculatorRate,
  type Client,
  type DueItem,
  type Payment,
  type Policy,
  type Settings,
  type Target,
} from '../types';
import {
  autoBackupManager,
  createSnapshotNow,
  exportBackupExternally,
} from '../services/backup';
import {
  computeDashboardSummary,
  computeDueItem,
  getTodayAD,
  markPaidTransition,
  undoPaymentTransition,
} from '../services/dueDates';
import { smartMergeRecords } from '../services/merge';
import { syncDueNotifications } from '../services/notifications';
import {
  getAllRecords,
  getAllSnapshots,
  getSettings,
  putRecord,
  replaceAllRecords,
  saveSettings as persistSettings,
  softDeleteRecord,
} from '../services/storage';

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface NotificationSyncStatus {
  scheduled: number;
  native: boolean;
  lastSyncedAt: string | null;
}

export interface UseAppDataReturn {
  loading: boolean;
  error: string | null;
  clients: Client[];
  policies: Policy[];
  payments: Payment[];
  targets: Target[];
  calculatorRates: CalculatorRate[];
  settings: Settings;
  snapshots: BackupSnapshot[];
  backupStatus: BackupStatus;
  notificationStatus: NotificationSyncStatus;
  dueItems: DueItem[];
  summary: ReturnType<typeof computeDashboardSummary>;
  clientsById: Map<string, Client>;
  policiesById: Map<string, Policy>;
  saveClient: (client: Omit<Client, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }) => Promise<Client>;
  deleteClient: (id: string) => Promise<void>;
  restoreClient: (id: string) => Promise<void>;
  savePolicy: (policy: Omit<Policy, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }) => Promise<Policy>;
  deletePolicy: (id: string) => Promise<void>;
  restorePolicy: (id: string) => Promise<void>;
  markPaid: (policy: Policy, options?: { paidDate?: string; lateFee?: number; method?: Payment['method']; referenceNo?: string; notes?: string }) => Promise<{ updatedPolicy: Policy; payment: Payment }>;
  undoPayment: (payment: Payment) => Promise<void>;
  saveTarget: (target: Omit<Target, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }) => Promise<Target>;
  deleteTarget: (id: string) => Promise<void>;
  saveRate: (rate: Omit<CalculatorRate, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }) => Promise<CalculatorRate>;
  deleteRate: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<Settings>;
  backupNow: () => Promise<BackupSnapshot | null>;
  exportBackup: () => Promise<void>;
  importBackup: (payload: BackupPayload, mode: 'merge' | 'replace') => Promise<{ added: number; updated: number; tombstones: number }>;
  reload: () => Promise<void>;
}

export function useAppData(): UseAppDataReturn {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<AppDatabaseRecords>({
    clients: [],
    policies: [],
    payments: [],
    targets: [],
    settings: [],
    calculatorRates: [],
  });
  const [settings, setSettings] = useState<Settings>(() => createDefaultSettings());
  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>([]);
  const [backupStatus, setBackupStatus] = useState<BackupStatus>({
    state: 'idle',
    lastSavedAt: null,
    error: null,
    externalExportOverdue: false,
    daysSinceExternalExport: null,
  });
  const [notificationStatus, setNotificationStatus] = useState<NotificationSyncStatus>({
    scheduled: 0,
    native: false,
    lastSyncedAt: null,
  });

  const hydratedRef = useRef(false);

  const reload = useCallback(async () => {
    try {
      setError(null);
      const [all, currentSettings, allSnaps] = await Promise.all([
        getAllRecords(),
        getSettings(),
        getAllSnapshots(),
      ]);
      setRecords(all);
      setSettings(currentSettings);
      setSnapshots(allSnaps);
      autoBackupManager.setLastExternalExportAt(currentSettings.lastExternalExportAt);
      hydratedRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open local database');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    const unsub = autoBackupManager.subscribe((st) => {
      setBackupStatus(st);
      if (st.state === 'backed_up') {
        void getAllSnapshots().then(setSnapshots).catch(() => {});
      }
    });
    return unsub;
  }, [reload]);

  const activeClients = useMemo(
    () => records.clients.filter((c) => !c.deletedAt),
    [records.clients]
  );

  const activePolicies = useMemo(
    () => records.policies.filter((p) => !p.deletedAt),
    [records.policies]
  );

  const activePayments = useMemo(
    () => records.payments.filter((p) => !p.deletedAt),
    [records.payments]
  );

  const activeTargets = useMemo(
    () => records.targets.filter((t) => !t.deletedAt),
    [records.targets]
  );

  const activeRates = useMemo(
    () => records.calculatorRates.filter((r) => !r.deletedAt),
    [records.calculatorRates]
  );

  const clientsById = useMemo(
    () => new Map(activeClients.map((c) => [c.id, c])),
    [activeClients]
  );

  const policiesById = useMemo(
    () => new Map(activePolicies.map((p) => [p.id, p])),
    [activePolicies]
  );

  // Pick a matching rate's late fee % ONLY if the agent explicitly set one
  const getLateFeeRateForPolicy = useCallback(
    (policy: Policy): number | null => {
      const matched = activeRates.find(
        (r) =>
          r.lateFeeAnnualPercent != null &&
          (r.planName.toLowerCase() === policy.planName.toLowerCase() ||
            (r.planCode && policy.planCode && r.planCode.toLowerCase() === policy.planCode.toLowerCase()))
      );
      if (matched?.lateFeeAnnualPercent != null) return matched.lateFeeAnnualPercent;
      const anyGlobal = activeRates.find((r) => r.lateFeeAnnualPercent != null);
      return anyGlobal?.lateFeeAnnualPercent ?? null;
    },
    [activeRates]
  );

  const dueItems = useMemo<DueItem[]>(() => {
    const today = getTodayAD();
    return activePolicies
      .map((policy) => {
        const client = clientsById.get(policy.clientId);
        if (!client) return null;
        try {
          return computeDueItem(policy, client, {
            today,
            defaultGracePeriodDays: settings.defaultGracePeriodDays,
            dueSoonDays: settings.dueSoonDays,
            dateFormat: settings.dateFormat,
            language: settings.language,
            lateFeeAnnualPercent: getLateFeeRateForPolicy(policy),
          });
        } catch (err) {
          console.error('Skipped invalid policy record in due calculation:', policy.id, err);
          return null;
        }
      })
      .filter((x): x is DueItem => x !== null);
  }, [activePolicies, clientsById, settings, getLateFeeRateForPolicy]);

  const summary = useMemo(
    () =>
      computeDashboardSummary(
        dueItems,
        activePayments,
        activePolicies.length,
        activeClients.length,
        getTodayAD()
      ),
    [dueItems, activePayments, activePolicies.length, activeClients.length]
  );

  // Sync Android local notifications after data/settings change
  useEffect(() => {
    if (!hydratedRef.current) return;
    let active = true;
    void syncDueNotifications(dueItems, {
      enabled: settings.notificationsEnabled,
      reminderTime: settings.reminderTime,
      language: settings.language,
      currencySymbol: settings.currencySymbol,
    }).then((res) => {
      if (active) {
        setNotificationStatus({
          scheduled: res.scheduled,
          native: res.native,
          lastSyncedAt: new Date().toISOString(),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [dueItems, settings.notificationsEnabled, settings.reminderTime, settings.language, settings.currencySymbol]);

  const scheduleBackup = () => {
    autoBackupManager.schedule();
  };

  const saveClient = useCallback<UseAppDataReturn['saveClient']>(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? records.clients.find((c) => c.id === input.id) : undefined;
      const saved: Client = {
        ...input,
        id: existing?.id ?? input.id ?? makeId('cli'),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
      };
      await putRecord('clients', saved);
      setRecords((prev) => ({
        ...prev,
        clients: [...prev.clients.filter((c) => c.id !== saved.id), saved],
      }));
      scheduleBackup();
      return saved;
    },
    [records.clients]
  );

  const deleteClient = useCallback(async (id: string) => {
    const now = new Date().toISOString();
    await softDeleteRecord('clients', id, now);
    setRecords((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === id ? { ...c, deletedAt: now, updatedAt: now } : c)),
    }));
    scheduleBackup();
  }, []);

  const restoreClient = useCallback(
    async (id: string) => {
      const existing = records.clients.find((c) => c.id === id);
      if (!existing) return;
      const restored: Client = { ...existing, deletedAt: null, updatedAt: new Date().toISOString() };
      await putRecord('clients', restored);
      setRecords((prev) => ({
        ...prev,
        clients: prev.clients.map((c) => (c.id === id ? restored : c)),
      }));
      scheduleBackup();
    },
    [records.clients]
  );

  const savePolicy = useCallback<UseAppDataReturn['savePolicy']>(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? records.policies.find((p) => p.id === input.id) : undefined;
      const saved: Policy = {
        ...input,
        id: existing?.id ?? input.id ?? makeId('pol'),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
      };
      await putRecord('policies', saved);
      setRecords((prev) => ({
        ...prev,
        policies: [...prev.policies.filter((p) => p.id !== saved.id), saved],
      }));
      scheduleBackup();
      return saved;
    },
    [records.policies]
  );

  const deletePolicy = useCallback(async (id: string) => {
    const now = new Date().toISOString();
    await softDeleteRecord('policies', id, now);
    setRecords((prev) => ({
      ...prev,
      policies: prev.policies.map((p) => (p.id === id ? { ...p, deletedAt: now, updatedAt: now } : p)),
    }));
    scheduleBackup();
  }, []);

  const restorePolicy = useCallback(
    async (id: string) => {
      const existing = records.policies.find((p) => p.id === id);
      if (!existing) return;
      const restored: Policy = { ...existing, deletedAt: null, updatedAt: new Date().toISOString() };
      await putRecord('policies', restored);
      setRecords((prev) => ({
        ...prev,
        policies: prev.policies.map((p) => (p.id === id ? restored : p)),
      }));
      scheduleBackup();
    },
    [records.policies]
  );

  const markPaid = useCallback<UseAppDataReturn['markPaid']>(
    async (policy, options = {}) => {
      const { updatedPolicy, payment } = markPaidTransition(policy, {
        paymentId: makeId('pay'),
        paidDate: options.paidDate,
        lateFee: options.lateFee,
        method: options.method,
        referenceNo: options.referenceNo,
        notes: options.notes,
        dateFormat: settings.dateFormat,
        language: settings.language,
      });
      await Promise.all([
        putRecord('policies', updatedPolicy),
        putRecord('payments', payment),
      ]);
      setRecords((prev) => ({
        ...prev,
        policies: prev.policies.map((p) => (p.id === updatedPolicy.id ? updatedPolicy : p)),
        payments: [...prev.payments, payment],
      }));
      scheduleBackup();
      return { updatedPolicy, payment };
    },
    [settings.dateFormat, settings.language]
  );

  const undoPayment = useCallback(
    async (payment: Payment) => {
      const policy = records.policies.find((p) => p.id === payment.policyId);
      if (!policy) return;
      const { updatedPolicy, deletedPayment } = undoPaymentTransition(policy, payment);
      await Promise.all([
        putRecord('policies', updatedPolicy),
        putRecord('payments', deletedPayment),
      ]);
      setRecords((prev) => ({
        ...prev,
        policies: prev.policies.map((p) => (p.id === updatedPolicy.id ? updatedPolicy : p)),
        payments: prev.payments.map((pay) => (pay.id === deletedPayment.id ? deletedPayment : pay)),
      }));
      scheduleBackup();
    },
    [records.policies]
  );

  const saveTarget = useCallback<UseAppDataReturn['saveTarget']>(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? records.targets.find((t) => t.id === input.id) : undefined;
      const saved: Target = {
        ...input,
        id: existing?.id ?? input.id ?? makeId('tgt'),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
      };
      await putRecord('targets', saved);
      setRecords((prev) => ({
        ...prev,
        targets: [...prev.targets.filter((t) => t.id !== saved.id), saved],
      }));
      scheduleBackup();
      return saved;
    },
    [records.targets]
  );

  const deleteTarget = useCallback(async (id: string) => {
    const now = new Date().toISOString();
    await softDeleteRecord('targets', id, now);
    setRecords((prev) => ({
      ...prev,
      targets: prev.targets.map((t) => (t.id === id ? { ...t, deletedAt: now, updatedAt: now } : t)),
    }));
    scheduleBackup();
  }, []);

  const saveRate = useCallback<UseAppDataReturn['saveRate']>(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? records.calculatorRates.find((r) => r.id === input.id) : undefined;
      const saved: CalculatorRate = {
        ...input,
        id: existing?.id ?? input.id ?? makeId('rate'),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
      };
      await putRecord('calculatorRates', saved);
      setRecords((prev) => ({
        ...prev,
        calculatorRates: [...prev.calculatorRates.filter((r) => r.id !== saved.id), saved],
      }));
      scheduleBackup();
      return saved;
    },
    [records.calculatorRates]
  );

  const deleteRate = useCallback(async (id: string) => {
    const now = new Date().toISOString();
    await softDeleteRecord('calculatorRates', id, now);
    setRecords((prev) => ({
      ...prev,
      calculatorRates: prev.calculatorRates.map((r) =>
        r.id === id ? { ...r, deletedAt: now, updatedAt: now } : r
      ),
    }));
    scheduleBackup();
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const merged: Settings = {
        ...settings,
        ...patch,
        id: SETTINGS_ID,
      };
      const saved = await persistSettings(merged);
      setSettings(saved);
      autoBackupManager.setLastExternalExportAt(saved.lastExternalExportAt);
      scheduleBackup();
      return saved;
    },
    [settings]
  );

  const backupNow = useCallback(async () => {
    const snap = await autoBackupManager.flush('manual');
    const allSnaps = await getAllSnapshots();
    setSnapshots(allSnaps);
    return snap;
  }, []);

  const exportBackup = useCallback(async () => {
    await exportBackupExternally();
    const now = new Date().toISOString();
    await updateSettings({ lastExternalExportAt: now });
  }, [updateSettings]);

  const importBackup = useCallback(
    async (payload: BackupPayload, mode: 'merge' | 'replace') => {
      // Mandatory safety snapshot before any import
      await createSnapshotNow('pre-import');

      let nextRecords: AppDatabaseRecords;
      let added = 0;
      let updated = 0;
      let tombstones = 0;

      if (mode === 'merge') {
        const result = smartMergeRecords(records, payload.records);
        nextRecords = result.merged;
        added = result.totalAdded;
        updated = result.totalUpdated;
        tombstones = result.totalTombstonesApplied;
      } else {
        nextRecords = payload.records;
        added =
          payload.records.clients.length +
          payload.records.policies.length +
          payload.records.payments.length +
          payload.records.targets.length +
          payload.records.calculatorRates.length;
      }

      await replaceAllRecords(nextRecords);
      await reload();
      await autoBackupManager.flush('manual');
      return { added, updated, tombstones };
    },
    [records, reload]
  );

  return {
    loading,
    error,
    clients: activeClients,
    policies: activePolicies,
    payments: activePayments,
    targets: activeTargets,
    calculatorRates: activeRates,
    settings,
    snapshots,
    backupStatus,
    notificationStatus,
    dueItems,
    summary,
    clientsById,
    policiesById,
    saveClient,
    deleteClient,
    restoreClient,
    savePolicy,
    deletePolicy,
    restorePolicy,
    markPaid,
    undoPayment,
    saveTarget,
    deleteTarget,
    saveRate,
    deleteRate,
    updateSettings,
    backupNow,
    exportBackup,
    importBackup,
    reload,
  };
}
