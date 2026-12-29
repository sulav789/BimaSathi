import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calculator,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Plus,
  Printer,
  Save,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BackupPayload,
  BackupSnapshot,
  BackupStatus,
  CalculatorRate,
  Client,
  DateFormatMode,
  DueItem,
  Language,
  Payment,
  Policy,
  Settings,
  ThemeMode,
} from '../types';
import { downloadJsonFile } from '../services/backup';
import {
  exportClientsCsv,
  exportDueListExcel,
  printClientSummaryReport,
  printCollectionReport,
  printDueList,
} from '../services/exports';
import type { NotificationSyncStatus } from '../hooks/useAppData';
import { validateBackupPayload } from '../services/merge';
import { createPinCredentials, isValidPinFormat } from '../services/pin';
import {
  extractPresetBonusRate,
  NEPAL_OTHER_INSURERS,
  NEPAL_PRESET_NOTE,
  NEPAL_PRESET_PLANS,
  presetToCalculatorRate,
} from '../services/ratePresets';
import { t } from '../services/i18n';

interface BackupSettingsScreenProps {
  settings: Settings;
  backupStatus: BackupStatus;
  notificationStatus: NotificationSyncStatus;
  snapshots: BackupSnapshot[];
  clients: Client[];
  policies: Policy[];
  payments: Payment[];
  dueItems: DueItem[];
  rates: CalculatorRate[];
  onUpdateSettings: (patch: Partial<Settings>) => Promise<Settings>;
  onBackupNow: () => Promise<BackupSnapshot | null>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (
    payload: BackupPayload,
    mode: 'merge' | 'replace'
  ) => Promise<{ added: number; updated: number; tombstones: number }>;
  onSaveRate: (
    rate: Omit<CalculatorRate, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
  ) => Promise<CalculatorRate>;
  onDeleteRate: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function BackupSettingsScreen({
  settings,
  backupStatus,
  notificationStatus,
  snapshots,
  clients,
  policies,
  payments,
  dueItems,
  rates,
  onUpdateSettings,
  onBackupNow,
  onExportBackup,
  onImportBackup,
  onSaveRate,
  onDeleteRate,
  onNotify,
}: BackupSettingsScreenProps) {
  const isNe = settings.language === 'ne';
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [section, setSection] = useState<'backup' | 'preferences' | 'security' | 'rates'>('backup');

  const [pendingImport, setPendingImport] = useState<BackupPayload | null>(null);
  const [importError, setImportError] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  // PIN form state
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState('');

  // Add rate table state
  const [showRateForm, setShowRateForm] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(NEPAL_PRESET_PLANS[0]?.id ?? '');
  const [rateForm, setRateForm] = useState({
    planName: '',
    companyName: '',
    monthlyFactor: '0.089',
    quarterlyFactor: '0.26',
    halfYearlyFactor: '0.51',
    yearlyFactor: '1',
    bonusRatePer1000: '',
    loanPercentOfSurrender: '',
    lateFeeAnnualPercent: '',
    tabularEntries: '30-15:68.5\n15:68.5',
    surrenderEntries: '3:30\n5:50',
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    try {
      const text = await file.text();
      const validation = validateBackupPayload(text);
      if (!validation.valid || !validation.payload) {
        setImportError(validation.errors.join(' '));
        setPendingImport(null);
      } else {
        setPendingImport(validation.payload);
      }
    } catch {
      setImportError('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    const summary = await onImportBackup(pendingImport, importMode);
    setPendingImport(null);
    onNotify(
      `Import complete: ${summary.added} added, ${summary.updated} updated, ${summary.tombstones} deletions preserved.`
    );
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    if (!isValidPinFormat(newPin)) {
      setPinError(isNe ? 'पिन ४ देखि ६ अंकको हुनुपर्छ।' : 'PIN must be 4 to 6 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError(isNe ? 'पिन मिलेन।' : 'PINs do not match.');
      return;
    }
    const creds = await createPinCredentials(newPin);
    await onUpdateSettings({
      pin: {
        ...settings.pin,
        enabled: true,
        salt: creds.salt,
        hash: creds.hash,
        length: newPin.length,
      },
    });
    setNewPin('');
    setConfirmPin('');
    onNotify(isNe ? 'पिन लक सक्षम गरियो।' : 'PIN lock enabled.');
  };

  const handleDisablePin = async () => {
    await onUpdateSettings({
      pin: { ...settings.pin, enabled: false, salt: '', hash: '', length: undefined },
    });
    onNotify(isNe ? 'पिन लक हटाइयो।' : 'PIN lock disabled.');
  };

  const parseKeyValueMap = (raw: string): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const line of raw.split('\n')) {
      const [k, v] = line.split(':').map((s) => s?.trim());
      if (!k || !v) continue;
      const num = Number(v);
      if (!Number.isNaN(num) && num >= 0) out[k] = num;
    }
    return out;
  };

  const handleSaveRateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rateForm.planName.trim()) return;
    await onSaveRate({
      planName: rateForm.planName.trim(),
      companyName: rateForm.companyName.trim() || undefined,
      minAge: 18,
      maxAge: 65,
      minTerm: 5,
      maxTerm: 40,
      tabularRatesPer1000: parseKeyValueMap(rateForm.tabularEntries),
      modalFactors: {
        monthly: rateForm.monthlyFactor ? Number(rateForm.monthlyFactor) : undefined,
        quarterly: rateForm.quarterlyFactor ? Number(rateForm.quarterlyFactor) : undefined,
        halfYearly: rateForm.halfYearlyFactor ? Number(rateForm.halfYearlyFactor) : undefined,
        yearly: rateForm.yearlyFactor ? Number(rateForm.yearlyFactor) : 1,
      },
      bonusRatePer1000: rateForm.bonusRatePer1000 ? Number(rateForm.bonusRatePer1000) : undefined,
      loanPercentOfSurrender: rateForm.loanPercentOfSurrender
        ? Number(rateForm.loanPercentOfSurrender)
        : undefined,
      surrenderFactorByYear: parseKeyValueMap(rateForm.surrenderEntries),
      lateFeeAnnualPercent: rateForm.lateFeeAnnualPercent
        ? Number(rateForm.lateFeeAnnualPercent)
        : undefined,
    });
    setShowRateForm(false);
    setRateForm({ ...rateForm, planName: '', companyName: '' });
    onNotify(isNe ? 'दर तालिका सुरक्षित भयो।' : 'Rate table saved.');
  };

  const statusLabel =
    backupStatus.state === 'saving'
      ? t(settings.language, 'backupSaving')
      : backupStatus.state === 'failed'
        ? t(settings.language, 'backupFailed')
        : t(settings.language, 'backupBackedUp');

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t(settings.language, 'navSettings')}</h1>
          <div className="page-subtitle">
            {isNe ? 'ब्याकअप, भाषा, पिन लक र दर तालिका' : 'Backups, preferences, PIN lock, and rate tables'}
          </div>
        </div>
        <span className="pill-info">
          <CheckCircle2 size={14} />
          {statusLabel}
        </span>
      </div>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings categories">
          <button
            type="button"
            className={`settings-nav-btn ${section === 'backup' ? 'active' : ''}`}
            onClick={() => setSection('backup')}
          >
            <Database size={16} aria-hidden="true" />
            <span>{isNe ? 'ब्याकअप र निर्यात' : 'Backup & Exports'}</span>
          </button>
          <button
            type="button"
            className={`settings-nav-btn ${section === 'preferences' ? 'active' : ''}`}
            onClick={() => setSection('preferences')}
          >
            <Sliders size={16} aria-hidden="true" />
            <span>{isNe ? 'प्राथमिकताहरू' : 'Preferences'}</span>
          </button>
          <button
            type="button"
            className={`settings-nav-btn ${section === 'security' ? 'active' : ''}`}
            onClick={() => setSection('security')}
          >
            <Lock size={16} aria-hidden="true" />
            <span>{isNe ? 'पिन सुरक्षा' : 'PIN Security'}</span>
          </button>
          <button
            type="button"
            className={`settings-nav-btn ${section === 'rates' ? 'active' : ''}`}
            onClick={() => setSection('rates')}
          >
            <Calculator size={16} aria-hidden="true" />
            <span>{isNe ? 'दर तालिका' : 'Rate Tables'}</span>
          </button>
        </nav>

        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Backup & Export Section */}
      {section === 'backup' && (
      <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="settings-header">
          <h2 className="section-title">{isNe ? 'ब्याकअप र निर्यात' : 'Backup & Export'}</h2>
          <div className="kpi-meta">
            Auto-backup runs 600ms after any change (keeps last 10 snapshots + 1/day for 30 days).
            {backupStatus.lastSavedAt && (
              <> Last saved: {new Date(backupStatus.lastSavedAt).toLocaleString()}</>
            )}
          </div>
        </div>
        {backupStatus.externalExportOverdue && (
          <div className="alert-box">
            <AlertTriangle size={18} color="var(--accent)" style={{ flexShrink: 0 }} />
            <span>{t(settings.language, 'backupExportReminder')}</span>
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void onBackupNow()}>
            <Save size={15} />
            Save Now
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void onExportBackup()}>
            <Download size={15} />
            Export / Share JSON
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={15} />
            Import JSON
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const fn = await exportDueListExcel(dueItems, policies, payments, clients, settings);
              onNotify(`Exported ${fn}`);
            }}
          >
            <FileSpreadsheet size={15} />
            Export Excel (.xlsx)
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => printDueList(dueItems, settings, 'Due List')}
          >
            <Printer size={15} />
            Print Due List
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => printCollectionReport(payments, clients, policies, settings)}
          >
            <FileText size={15} />
            Monthly Collection PDF
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => printClientSummaryReport(clients, policies, settings)}
          >
            <FileText size={15} />
            Client Summary PDF
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const fn = await exportClientsCsv(clients, policies);
              onNotify(`Exported ${fn}`);
            }}
          >
            <Download size={15} />
            Export Clients CSV
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={(e) => void handleFileChange(e)}
          />
        </div>

        {importError && <div className="alert-box danger">{importError}</div>}

        {pendingImport && (
          <div className="target-block">
            <strong>Backup validated!</strong>
            <div className="kpi-meta" style={{ marginTop: 4 }}>
              Exported: {new Date(pendingImport.exportedAt).toLocaleString()} · Clients:{' '}
              {pendingImport.records.clients.length}, Policies:{' '}
              {pendingImport.records.policies.length}, Payments:{' '}
              {pendingImport.records.payments.length}
            </div>
            <div style={{ display: 'flex', gap: 12, marginTop: 10, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.86rem' }}>
                <input
                  type="radio"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                />
                Smart Merge (newest by id)
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.86rem' }}>
                <input
                  type="radio"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                />
                Full Replace
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleConfirmImport()}>
                Confirm Import (snapshot saved first)
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPendingImport(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {snapshots.length > 0 && (
          <div>
            <div className="form-label" style={{ marginBottom: 6 }}>
              Recent Snapshots ({snapshots.length})
            </div>
            <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', maxHeight: 200, overflowY: 'auto' }}>
              {snapshots.slice(0, 8).map((snap) => (
                <div key={snap.id} className="snapshot-row">
                  <span>
                    <strong>{snap.reason}</strong> · {new Date(snap.createdAt).toLocaleString()}
                  </span>
                  <button
                    type="button"
                    className="chip-btn"
                    style={{ minHeight: 30 }}
                    onClick={() =>
                      downloadJsonFile(
                        JSON.stringify(snap.payload, null, 2),
                        `bimasaathi-snapshot-${snap.dayKey}.json`
                      )
                    }
                  >
                    <Download size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </article>
      )}

      {/* General Settings */}
      {section === 'preferences' && (
      <article className="card">
        <h2 className="section-title" style={{ marginBottom: 14 }}>
          {isNe ? 'सामान्य सेटिङहरू' : 'General Preferences'}
        </h2>
        <div className="form-grid cols-2">
          <label className="form-field">
            <span className="form-label">Agent Name</span>
            <input
              className="input"
              value={settings.agentName}
              onChange={(e) => void onUpdateSettings({ agentName: e.target.value })}
              placeholder="Your name for receipts & WhatsApp"
            />
          </label>
          <label className="form-field">
            <span className="form-label">Agent Phone</span>
            <input
              className="input"
              type="tel"
              value={settings.agentPhone}
              onChange={(e) => void onUpdateSettings({ agentPhone: e.target.value })}
              placeholder="9841XXXXXX"
            />
          </label>
          <label className="form-field">
            <span className="form-label">Language</span>
            <select
              className="select"
              value={settings.language}
              onChange={(e) => void onUpdateSettings({ language: e.target.value as Language })}
            >
              <option value="en">English</option>
              <option value="ne">नेपाली (Nepali)</option>
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">Date Format</span>
            <select
              className="select"
              value={settings.dateFormat}
              onChange={(e) =>
                void onUpdateSettings({ dateFormat: e.target.value as DateFormatMode })
              }
            >
              <option value="BS">Nepali BS</option>
              <option value="AD">English AD</option>
              <option value="BOTH">Both BS + AD</option>
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">Theme</span>
            <select
              className="select"
              value={settings.theme}
              onChange={(e) => void onUpdateSettings({ theme: e.target.value as ThemeMode })}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">Currency Symbol</span>
            <input
              className="input"
              value={settings.currencySymbol}
              onChange={(e) => void onUpdateSettings({ currencySymbol: e.target.value })}
            />
          </label>
          <label className="form-field">
            <span className="form-label">Default Grace Period (Days)</span>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min="0"
              value={settings.defaultGracePeriodDays}
              onChange={(e) =>
                void onUpdateSettings({
                  defaultGracePeriodDays: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
          </label>
          <label className="form-field">
            <span className="form-label">Reminder Time (Android)</span>
            <input
              className="input"
              type="time"
              value={settings.reminderTime}
              onChange={(e) => void onUpdateSettings({ reminderTime: e.target.value })}
            />
          </label>
          <label className="form-field" style={{ gridColumn: '1 / -1' }}>
            <span className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Bell size={14} aria-hidden="true" />
              {isNe ? 'किस्ता स्मरणपत्र (Reminders)' : 'Due Date Reminders'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--surface-muted)', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={settings.notificationsEnabled}
                  onChange={(e) => void onUpdateSettings({ notificationsEnabled: e.target.checked })}
                />
                <span>
                  {isNe
                    ? 'Android स्थानीय सूचनाहरू सक्षम गर्नुहोस्'
                    : 'Enable Android local reminders'}
                </span>
              </label>
              <span className="kpi-meta">
                {notificationStatus.native
                  ? settings.notificationsEnabled
                    ? `${notificationStatus.scheduled} ${isNe ? 'सूचना तालिकाबद्ध' : 'notifications scheduled'}`
                    : isNe ? 'निष्क्रिय' : 'Disabled'
                  : isNe
                    ? 'वेबमा इन-एप स्मरणपत्र देखाइन्छ (Android APK मा स्थानीय अलर्ट)'
                    : 'Web uses in-app reminders (native alerts run in Android APK)'}
              </span>
            </div>
          </label>
        </div>

        <div className="divider" style={{ margin: '16px 0' }} />
        <div className="form-grid">
          <label className="form-field">
            <span className="form-label">
              WhatsApp Template (English) — {'{{name}} {{policyNumber}} {{period}} {{dueDate}} {{amount}} {{agentName}}'}
            </span>
            <textarea
              className="textarea"
              value={settings.messageTemplates.en}
              onChange={(e) =>
                void onUpdateSettings({
                  messageTemplates: { ...settings.messageTemplates, en: e.target.value },
                })
              }
            />
          </label>
          <label className="form-field">
            <span className="form-label">WhatsApp Template (नेपाली)</span>
            <textarea
              className="textarea"
              value={settings.messageTemplates.ne}
              onChange={(e) =>
                void onUpdateSettings({
                  messageTemplates: { ...settings.messageTemplates, ne: e.target.value },
                })
              }
            />
          </label>
        </div>
      </article>
      )}

      {/* PIN Lock */}
      {section === 'security' && (
      <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 className="section-title">
          <Lock size={18} color="var(--primary)" />
          {isNe ? 'पिन लक (PIN Lock)' : 'PIN Lock Security'}
        </h2>
        <div className="alert-box">
          <AlertTriangle size={18} color="var(--accent)" style={{ flexShrink: 0 }} />
          <span>
            {isNe
              ? 'केवल Salted SHA-256 ह्यास मात्र सुरक्षित हुन्छ। यदि पिन बिर्सनुभयो भने रिसेट गर्ने कुनै उपाय छैन — पहिले ब्याकअप निर्यात राख्नुहोस्।'
              : 'Only a salted SHA-256 hash is stored locally. If you forget your PIN, there is no cloud reset — always keep an exported JSON backup outside the device.'}
          </span>
        </div>

        {settings.pin.enabled ? (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="status-badge paid">PIN Lock Active</span>
            <label className="form-field" style={{ maxWidth: 200 }}>
              <select
                className="select"
                value={settings.pin.autoLockMinutes}
                onChange={(e) =>
                  void onUpdateSettings({
                    pin: { ...settings.pin, autoLockMinutes: Number(e.target.value) },
                  })
                }
              >
                <option value={1}>Auto-lock: 1 min</option>
                <option value={5}>Auto-lock: 5 min</option>
                <option value={15}>Auto-lock: 15 min</option>
                <option value={30}>Auto-lock: 30 min</option>
              </select>
            </label>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleDisablePin()}>
              Disable PIN
            </button>
          </div>
        ) : (
          <form onSubmit={handleSetPin} className="form-grid cols-2">
            <label className="form-field">
              <span className="form-label">New PIN (4–6 digits)</span>
              <input
                className="input"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              />
            </label>
            <label className="form-field">
              <span className="form-label">Confirm PIN</span>
              <input
                className="input"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
              />
            </label>
            {pinError && <div className="form-error">{pinError}</div>}
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn btn-primary btn-sm">
                <Lock size={15} />
                Enable PIN Lock
              </button>
            </div>
          </form>
        )}
      </article>
      )}

      {/* Editable Calculator Rates */}
      {section === 'rates' && (
      <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="section-head" style={{ marginBottom: 0 }}>
          <h2 className="section-title">
            {isNe ? 'क्याल्कुलेटर दर तालिका' : 'Calculator Rate Tables'}
          </h2>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowRateForm((v) => !v)}
          >
            <Plus size={15} />
            Add Rate Table
          </button>
        </div>
        <div className="kpi-meta">
          Enter official rates from your insurer brochure. No default tabular rates are invented.
        </div>

        {/* Nepal Insurer Presets (from verified FY 2081/82 public notices) */}
        <div className="target-block" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
            {isNe
              ? 'नेपाल बीमा योजना प्रिसेट (FY 2081/82)'
              : 'Nepal Plan Presets (Verified FY 2081/82 Bonus & Loan %)'}
          </div>
          <div className="kpi-meta">{NEPAL_PRESET_NOTE}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="select"
              style={{ flex: 1, minWidth: 220 }}
              value={selectedPresetId}
              onChange={(e) => setSelectedPresetId(e.target.value)}
            >
              {NEPAL_PRESET_PLANS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.company} — {p.planName}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                const preset = NEPAL_PRESET_PLANS.find((p) => p.id === selectedPresetId);
                if (!preset) return;
                const bonus = extractPresetBonusRate(preset);
                setRateForm({
                  planName: preset.planName,
                  companyName: preset.company,
                  monthlyFactor: preset.monthlyFactor != null ? String(preset.monthlyFactor) : '',
                  quarterlyFactor:
                    preset.quarterlyFactor != null ? String(preset.quarterlyFactor) : '',
                  halfYearlyFactor:
                    preset.halfYearlyFactor != null ? String(preset.halfYearlyFactor) : '',
                  yearlyFactor: '1',
                  bonusRatePer1000: bonus != null ? String(bonus) : '',
                  loanPercentOfSurrender:
                    preset.loanPercentOfSurrender != null
                      ? String(preset.loanPercentOfSurrender)
                      : '',
                  lateFeeAnnualPercent:
                    preset.lateFeeAnnualPercent != null ? String(preset.lateFeeAnnualPercent) : '',
                  tabularEntries: '',
                  surrenderEntries: '',
                });
                setShowRateForm(true);
                onNotify(`Loaded "${preset.planName}" into form — add age-term rates if needed.`);
              }}
            >
              Fill Form
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={async () => {
                const existingNames = new Set(rates.map((r) => r.planName.toLowerCase()));
                let addedCount = 0;
                for (const preset of NEPAL_PRESET_PLANS) {
                  if (existingNames.has(preset.planName.toLowerCase())) continue;
                  await onSaveRate(presetToCalculatorRate(preset));
                  addedCount++;
                }
                onNotify(
                  addedCount > 0
                    ? `Added ${addedCount} Nepal insurer presets.`
                    : 'All presets are already in your Rate Tables.'
                );
              }}
            >
              Load All {NEPAL_PRESET_PLANS.length} Presets
            </button>
          </div>
          <details style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
              Other Nepal Insurers Bonus Reference ({NEPAL_OTHER_INSURERS.length} companies)
            </summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
              {NEPAL_OTHER_INSURERS.map((ins) => (
                <div key={ins.company}>
                  <strong>{ins.company}</strong> ({ins.sourceFiscalYear}): Rs.{' '}
                  {ins.bonusPer1000Range.min}–{ins.bonusPer1000Range.max}/1,000 — {ins.notes}
                </div>
              ))}
            </div>
          </details>
        </div>

        {showRateForm && (
          <form onSubmit={handleSaveRateSubmit} className="target-block form-grid cols-2">
            <label className="form-field">
              <span className="form-label">Plan Name *</span>
              <input
                className="input"
                value={rateForm.planName}
                onChange={(e) => setRateForm({ ...rateForm, planName: e.target.value })}
                placeholder="e.g. Surakshit Jeevan"
                required
              />
            </label>
            <label className="form-field">
              <span className="form-label">Company</span>
              <input
                className="input"
                value={rateForm.companyName}
                onChange={(e) => setRateForm({ ...rateForm, companyName: e.target.value })}
                placeholder="e.g. Nepal Life"
              />
            </label>
            <label className="form-field">
              <span className="form-label">Monthly Factor</span>
              <input
                className="input"
                type="number"
                step="0.001"
                value={rateForm.monthlyFactor}
                onChange={(e) => setRateForm({ ...rateForm, monthlyFactor: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span className="form-label">Quarterly Factor</span>
              <input
                className="input"
                type="number"
                step="0.001"
                value={rateForm.quarterlyFactor}
                onChange={(e) => setRateForm({ ...rateForm, quarterlyFactor: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span className="form-label">Half-Yearly Factor</span>
              <input
                className="input"
                type="number"
                step="0.001"
                value={rateForm.halfYearlyFactor}
                onChange={(e) => setRateForm({ ...rateForm, halfYearlyFactor: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span className="form-label">Bonus per 1,000/yr (optional)</span>
              <input
                className="input"
                type="number"
                step="0.1"
                value={rateForm.bonusRatePer1000}
                onChange={(e) => setRateForm({ ...rateForm, bonusRatePer1000: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span className="form-label">Loan % of Surrender (optional)</span>
              <input
                className="input"
                type="number"
                step="0.1"
                value={rateForm.loanPercentOfSurrender}
                onChange={(e) =>
                  setRateForm({ ...rateForm, loanPercentOfSurrender: e.target.value })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">Late Fee Annual % (optional)</span>
              <input
                className="input"
                type="number"
                step="0.1"
                value={rateForm.lateFeeAnnualPercent}
                onChange={(e) =>
                  setRateForm({ ...rateForm, lateFeeAnnualPercent: e.target.value })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">Tabular Rates per 1,000 (one per line: age-term:rate or term:rate)</span>
              <textarea
                className="textarea"
                value={rateForm.tabularEntries}
                onChange={(e) => setRateForm({ ...rateForm, tabularEntries: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span className="form-label">Surrender % by Completed Year (year:percent)</span>
              <textarea
                className="textarea"
                value={rateForm.surrenderEntries}
                onChange={(e) => setRateForm({ ...rateForm, surrenderEntries: e.target.value })}
              />
            </label>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-primary btn-sm">
                Save Rate Table
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowRateForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}

        {rates.length === 0 ? (
          <div className="kpi-meta">{t(settings.language, 'rateNotSet')}</div>
        ) : (
          <div className="ledger-list">
            {rates.map((r) => (
              <div key={r.id} className="ledger-row">
                <div>
                  <div style={{ fontWeight: 600 }}>{r.planName}</div>
                  <div className="kpi-meta">
                    {r.companyName || 'Custom'} · {Object.keys(r.tabularRatesPer1000).length} rate keys
                    {r.lateFeeAnnualPercent != null ? ` · Late fee ${r.lateFeeAnnualPercent}%/yr` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-icon"
                  onClick={() => void onDeleteRate(r.id)}
                >
                  <Trash2 size={15} color="var(--status-overdue)" />
                </button>
              </div>
            ))}
          </div>
        )}
      </article>
      )}
        </div>
      </div>
    </>
  );
}
