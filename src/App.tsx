import { useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  Calculator,
  CalendarClock,
  CheckCircle2,
  Globe,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Search,
  Settings as SettingsIcon,
  Sun,
  Target,
  Users,
  X,
} from 'lucide-react';
import bimaSaathiLogo from './assets/bimasaathi-logo.png';
import { useAppData } from './hooks/useAppData';
import type { DueItem, Payment, Policy } from './types';
import { getTodayAD } from './services/dueDates';
import { exportDueListExcel } from './services/exports';
import { t } from './services/i18n';
import { DashboardPreview } from './screens/DashboardPreview';
import { DueTrackerPreview } from './screens/DueTrackerPreview';
import { ClientsPoliciesScreen } from './screens/ClientsPoliciesScreen';
import { CalculatorScreen } from './screens/CalculatorScreen';
import { TargetsScreen } from './screens/TargetsScreen';
import { BackupSettingsScreen } from './screens/BackupSettingsScreen';
import { PinLockScreen } from './components/PinLockScreen';
import { SidebarSocialFooter } from './components/SidebarSocialFooter';

type ScreenId = 'dashboard' | 'due' | 'clients' | 'calculator' | 'targets' | 'settings';

const SCREEN_ORDER: ScreenId[] = [
  'dashboard',
  'due',
  'clients',
  'calculator',
  'targets',
  'settings',
];

export function App() {
  const data = useAppData();
  const { settings } = data;

  const [screen, setScreen] = useState<ScreenId>('dashboard');
  const [navDirection, setNavDirection] = useState<'forward' | 'back'>('forward');
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerClosing, setDrawerClosing] = useState(false);
  const [locked, setLocked] = useState(false);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const navigateTo = (next: ScreenId) => {
    if (next === screen) return;
    const prevIdx = SCREEN_ORDER.indexOf(screen);
    const nextIdx = SCREEN_ORDER.indexOf(next);
    setNavDirection(nextIdx >= prevIdx ? 'forward' : 'back');
    setScreen(next);
  };

  const openDrawer = () => {
    setDrawerClosing(false);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    if (!drawerOpen || drawerClosing) return;
    setDrawerClosing(true);
    window.setTimeout(() => {
      setDrawerOpen(false);
      setDrawerClosing(false);
    }, 185);
  };

  // Optional horizontal swipe between main screens on touch devices
  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('.tabs, .due-table-wrap, input, textarea, select, [data-no-swipe]')) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || drawerOpen) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    // Trigger only on clear horizontal swipe
    if (Math.abs(dx) < 75 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const idx = SCREEN_ORDER.indexOf(screen);
    if (dx < 0 && idx < 2) {
      navigateTo(SCREEN_ORDER[idx + 1]);
    } else if (dx > 0 && idx > 0 && idx <= 2) {
      navigateTo(SCREEN_ORDER[idx - 1]);
    }
  };

  // Apply theme
  useEffect(() => {
    const resolved =
      settings.theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : settings.theme;
    document.documentElement.setAttribute('data-theme', resolved);
  }, [settings.theme]);

  // Initial lock if PIN enabled
  useEffect(() => {
    if (!data.loading && settings.pin.enabled) {
      setLocked(true);
    }
  }, [data.loading, settings.pin.enabled]);

  // Auto-lock timer
  useEffect(() => {
    if (!settings.pin.enabled || locked) return;
    const markActivity = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity, { passive: true });
    const interval = setInterval(() => {
      const limitMs = Math.max(1, settings.pin.autoLockMinutes) * 60_000;
      if (Date.now() - lastActivityRef.current >= limitMs) {
        setLocked(true);
      }
    }, 15_000);
    return () => {
      window.removeEventListener('pointerdown', markActivity);
      window.removeEventListener('keydown', markActivity);
      clearInterval(interval);
    };
  }, [settings.pin.enabled, settings.pin.autoLockMinutes, locked]);

  // Android hardware back button handling
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle: { remove: () => void } | null = null;
    void CapApp.addListener('backButton', ({ canGoBack }) => {
      if (drawerOpen) {
        closeDrawer();
      } else if (screen !== 'dashboard') {
        navigateTo('dashboard');
      } else if (!canGoBack) {
        void CapApp.exitApp();
      }
    }).then((h) => {
      handle = h;
    });
    return () => handle?.remove();
  }, [drawerOpen, screen]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const showToast = (message: string, undo?: () => void) => {
    setToast({ message, undo });
  };

  const urgentItems = useMemo(() => {
    return data.dueItems
      .filter((i) => i.status === 'overdue' || i.status === 'grace' || i.status === 'due_today')
      .sort((a, b) => a.daysUntilDue - b.daysUntilDue)
      .slice(0, 4);
  }, [data.dueItems]);

  const currentTarget = useMemo(() => {
    const ym = getTodayAD().slice(0, 7);
    const active = data.targets.find((tgt) => tgt.startMonth <= ym && tgt.endMonth >= ym);
    return (
      active ??
      data.targets[0] ?? {
        id: 'default-target',
        createdAt: '',
        updatedAt: '',
        deletedAt: null,
        title: ym,
        periodType: 'single_month' as const,
        startMonth: ym,
        endMonth: ym,
        policyCountTarget: 0,
        premiumTarget: 1,
      }
    );
  }, [data.targets]);

  const handleMarkPaidItem = async (item: DueItem) => {
    await handleMarkPaidPolicy(item.policy, item.client.fullName);
  };

  const handleMarkPaidPolicy = async (policy: Policy, label?: string) => {
    const { payment } = await data.markPaid(policy);
    showToast(
      `${t(settings.language, 'paymentRecorded')} ${label ?? policy.policyNumber}`,
      () => {
        void data.undoPayment(payment as Payment);
        setToast(null);
      }
    );
  };

  const handleQuickAction = async (action: string) => {
    if (action === t(settings.language, 'addPolicy')) {
      navigateTo('clients');
    } else if (action === t(settings.language, 'openCalculator')) {
      navigateTo('calculator');
    } else if (action === t(settings.language, 'exportDueList')) {
      const fn = await exportDueListExcel(
        data.dueItems,
        data.policies,
        data.payments,
        data.clients,
        settings
      );
      showToast(`Exported ${fn}`);
    } else if (action === t(settings.language, 'navSettings')) {
      navigateTo('settings');
    }
  };

  if (data.loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--bg)' }}>
        <div style={{ textAlign: 'center' }}>
          <img src={bimaSaathiLogo} alt="BimaSaathi" style={{ width: 72, height: 72, objectFit: 'contain' }} />
          <p className="kpi-meta">Loading offline workspace...</p>
        </div>
      </div>
    );
  }

  if (data.error) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <div className="card" style={{ maxWidth: 420 }}>
          <h2 className="modal-title">Database Error</h2>
          <p className="form-error">{data.error}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void data.reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (locked && settings.pin.enabled) {
    return (
      <PinLockScreen
        pin={settings.pin}
        language={settings.language}
        onUnlock={() => {
          lastActivityRef.current = Date.now();
          setLocked(false);
        }}
      />
    );
  }

  const navItems: { id: ScreenId; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: t(settings.language, 'navDashboard'), icon: LayoutDashboard },
    { id: 'due', label: t(settings.language, 'navDueTracker'), icon: CalendarClock },
    { id: 'clients', label: t(settings.language, 'navClients'), icon: Users },
    { id: 'calculator', label: t(settings.language, 'navCalculator'), icon: Calculator },
    { id: 'targets', label: t(settings.language, 'navTargets'), icon: Target },
    { id: 'settings', label: t(settings.language, 'navSettings'), icon: SettingsIcon },
  ];

  const toggleDateFormat = () => {
    const next = settings.dateFormat === 'BS' ? 'AD' : settings.dateFormat === 'AD' ? 'BOTH' : 'BS';
    void data.updateSettings({ dateFormat: next });
  };

  const toggleTheme = () => {
    void data.updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  const toggleLanguage = () => {
    void data.updateSettings({ language: settings.language === 'en' ? 'ne' : 'en' });
  };

  const backupPillLabel =
    data.backupStatus.state === 'saving'
      ? t(settings.language, 'backupSaving')
      : data.backupStatus.state === 'failed'
        ? t(settings.language, 'backupFailed')
        : t(settings.language, 'backupBackedUp');

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand-card">
          <div className="brand-logo-wrap">
            <img src={bimaSaathiLogo} alt="BimaSaathi logo" className="brand-logo-img" />
          </div>
          <div>
            <div className="brand-title">{t(settings.language, 'appName')}</div>
            <div className="brand-sub">{t(settings.language, 'tagline')}</div>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${screen === item.id ? 'active' : ''}`}
                onClick={() => navigateTo(item.id)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-backup-note">
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>{backupPillLabel}</span>
          </div>
          <button type="button" className="chip-btn" style={{ width: '100%' }} onClick={toggleTheme}>
            {settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            <span>
              {settings.theme === 'dark'
                ? t(settings.language, 'lightMode')
                : t(settings.language, 'darkMode')}
            </span>
          </button>
          <SidebarSocialFooter language={settings.language} />
        </div>
      </aside>

      {/* Main Column */}
      <div className="main-col">
        <header className="topbar">
          <div className="topbar-brand-mobile">
            <div className="mobile-logo-badge">
              <img src={bimaSaathiLogo} alt="BimaSaathi logo" />
            </div>
            <span>{t(settings.language, 'appName')}</span>
          </div>

          <div className="topbar-search">
            <Search size={16} className="topbar-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(settings.language, 'searchPlaceholder')}
              aria-label={t(settings.language, 'searchPlaceholder')}
            />
          </div>

          <div className="topbar-controls">
            <button type="button" className="chip-btn" onClick={toggleDateFormat} title="AD / BS">
              {settings.dateFormat}
            </button>
            <button type="button" className="chip-btn" onClick={toggleLanguage} aria-label="Language">
              <Globe size={15} aria-hidden="true" />
              <span>{settings.language === 'en' ? 'नेपाली' : 'EN'}</span>
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={toggleTheme}
              aria-label="Theme"
              style={{ padding: '0 9px' }}
            >
              {settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>

        <main
          className="content"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div
            key={screen}
            className={`screen-stage ${navDirection === 'forward' ? 'slide-forward' : 'slide-back'}`}
          >
          {screen === 'dashboard' && (
            <DashboardPreview
              summary={data.summary}
              urgentItems={urgentItems}
              target={currentTarget}
              language={settings.language}
              dateFormat={settings.dateFormat}
              externalExportOverdue={data.backupStatus.externalExportOverdue}
              onNavigateDueTracker={() => navigateTo('due')}
              onMarkPaid={(item) => void handleMarkPaidItem(item)}
              onQuickAction={(action) => void handleQuickAction(action)}
            />
          )}

          {screen === 'due' && (
            <DueTrackerPreview
              items={data.dueItems}
              language={settings.language}
              dateFormat={settings.dateFormat}
              searchQuery={searchQuery}
              onMarkPaid={(item) => void handleMarkPaidItem(item)}
            />
          )}

          {screen === 'clients' && (
            <ClientsPoliciesScreen
              clients={data.clients}
              policies={data.policies}
              payments={data.payments}
              dueItems={data.dueItems}
              settings={settings}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSaveClient={data.saveClient}
              onDeleteClient={data.deleteClient}
              onRestoreClient={data.restoreClient}
              onSavePolicy={data.savePolicy}
              onDeletePolicy={data.deletePolicy}
              onRestorePolicy={data.restorePolicy}
              onMarkPaid={(policy) => handleMarkPaidPolicy(policy)}
              onNotify={showToast}
            />
          )}

          {screen === 'calculator' && (
            <CalculatorScreen
              rates={data.calculatorRates}
              settings={settings}
              onGoToSettings={() => navigateTo('settings')}
            />
          )}

          {screen === 'targets' && (
            <TargetsScreen
              targets={data.targets}
              policies={data.policies}
              payments={data.payments}
              settings={settings}
              onSaveTarget={data.saveTarget}
              onDeleteTarget={data.deleteTarget}
              onNotify={showToast}
            />
          )}

          {screen === 'settings' && (
            <BackupSettingsScreen
              settings={settings}
              backupStatus={data.backupStatus}
              snapshots={data.snapshots}
              clients={data.clients}
              policies={data.policies}
              payments={data.payments}
              dueItems={data.dueItems}
              rates={data.calculatorRates}
              onUpdateSettings={data.updateSettings}
              onBackupNow={data.backupNow}
              onExportBackup={data.exportBackup}
              onImportBackup={data.importBackup}
              onSaveRate={data.saveRate}
              onDeleteRate={data.deleteRate}
              onNotify={showToast}
            />
          )}
          </div>
        </main>
      </div>

      {/* Mobile FAB */}
      <button
        type="button"
        className="fab"
        onClick={() => navigateTo('clients')}
        aria-label={t(settings.language, 'addPolicy')}
      >
        <Plus size={26} strokeWidth={2.5} aria-hidden="true" />
      </button>

      {/* Mobile Bottom Nav */}
      <nav className="bottom-nav" aria-label="Bottom navigation">
        <button
          type="button"
          className={`bottom-nav-btn ${screen === 'dashboard' ? 'active' : ''}`}
          onClick={() => navigateTo('dashboard')}
        >
          <span className="bottom-nav-pill">
            <LayoutDashboard size={20} aria-hidden="true" />
          </span>
          <span>{t(settings.language, 'navDashboard')}</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${screen === 'due' ? 'active' : ''}`}
          onClick={() => navigateTo('due')}
        >
          <span className="bottom-nav-pill">
            <CalendarClock size={20} aria-hidden="true" />
          </span>
          <span>{t(settings.language, 'navDueTracker')}</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${screen === 'clients' ? 'active' : ''}`}
          onClick={() => navigateTo('clients')}
        >
          <span className="bottom-nav-pill">
            <Users size={20} aria-hidden="true" />
          </span>
          <span>{settings.language === 'ne' ? 'ग्राहक' : 'Clients'}</span>
        </button>
        <button type="button" className="bottom-nav-btn" onClick={openDrawer}>
          <span className="bottom-nav-pill">
            <Menu size={20} aria-hidden="true" />
          </span>
          <span>{t(settings.language, 'navMore')}</span>
        </button>
      </nav>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div
          className={`drawer-backdrop ${drawerClosing ? 'closing' : ''}`}
          role="dialog"
          aria-modal="true"
          onClick={closeDrawer}
        >
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="brand-card" style={{ paddingTop: 0, marginBottom: 12 }}>
              <div className="brand-logo-wrap" style={{ width: 44, height: 44 }}>
                <img
                  src={bimaSaathiLogo}
                  alt="BimaSaathi logo"
                  className="brand-logo-img"
                  style={{ width: 38, height: 38 }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <div className="brand-title">{t(settings.language, 'appName')}</div>
                <div className="brand-sub">{t(settings.language, 'tagline')}</div>
              </div>
              <button
                type="button"
                className="chip-btn"
                onClick={closeDrawer}
                aria-label="Close menu"
                style={{ padding: '0 8px' }}
              >
                <X size={16} />
              </button>
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${screen === item.id ? 'active' : ''}`}
                  onClick={() => {
                    navigateTo(item.id);
                    closeDrawer();
                  }}
                >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
            <div style={{ marginTop: 'auto' }}>
              <SidebarSocialFooter language={settings.language} />
            </div>
          </div>
        </div>
      )}

      {/* Toast with Undo */}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.undo && (
            <button type="button" onClick={toast.undo}>
              {t(settings.language, 'undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
