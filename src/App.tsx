import { useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  Bell,
  Calculator,
  CalendarClock,
  CheckCircle2,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings as SettingsIcon,
  Sun,
  Target,
  Users,
  WifiOff,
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
import { WelcomeFlow } from './components/WelcomeFlow';
import { closeTopModal } from './components/ModalPortal';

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [onboarded, setOnboarded] = useState(() => {
    try {
      return localStorage.getItem('bimasaathi-onboarded') === '1';
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
  const [openAddPolicySignal, setOpenAddPolicySignal] = useState(0);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const initialLockCheckedRef = useRef(false);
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

  // Apply theme & sync mobile/Android status bar + theme-color meta
  useEffect(() => {
    const resolved =
      settings.theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : settings.theme;
    document.documentElement.setAttribute('data-theme', resolved);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#0D1713' : '#F4F6F2');
    }
    (window as unknown as { BimaStatusBar?: { setTheme: (isDark: boolean) => void } })
      .BimaStatusBar?.setTheme(resolved === 'dark');
  }, [settings.theme]);

  // Initial lock ONLY on cold start if PIN is enabled (never immediately after enabling in Settings)
  useEffect(() => {
    if (!data.loading && !initialLockCheckedRef.current) {
      initialLockCheckedRef.current = true;
      if (settings.pin.enabled) {
        setLocked(true);
      }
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

  // Android hardware back button handling: close open modal/sheet first
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle: { remove: () => void } | null = null;
    void CapApp.addListener('backButton', ({ canGoBack }) => {
      if (closeTopModal()) {
        return;
      }
      if (notifOpen) {
        setNotifOpen(false);
      } else if (drawerOpen) {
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
  }, [drawerOpen, notifOpen, screen]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  // Track online/offline state for field agents
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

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
      setOpenAddPolicySignal((n) => n + 1);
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
      <div className="content" style={{ maxWidth: 1120, paddingTop: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img src={bimaSaathiLogo} alt="BimaSaathi" style={{ width: 38, height: 38, objectFit: 'contain' }} />
          <div>
            <div className="skeleton" style={{ width: 160, height: 22 }} />
            <div className="skeleton" style={{ width: 110, height: 14, marginTop: 6 }} />
          </div>
        </div>
        <div className="skeleton" style={{ width: '100%', height: 200 }} />
        <div className="bento-grid">
          <div className="skeleton" style={{ width: '100%', height: 240 }} />
          <div className="skeleton" style={{ width: '100%', height: 240 }} />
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
        onUnlock={(detectedLength) => {
          lastActivityRef.current = Date.now();
          setLocked(false);
          if (detectedLength && !settings.pin.length) {
            void data.updateSettings({
              pin: { ...settings.pin, length: detectedLength },
            });
          }
        }}
      />
    );
  }

  const showWelcome =
    !onboarded && data.clients.length === 0 && !settings.agentName.trim();

  if (showWelcome) {
    return (
      <WelcomeFlow
        settings={settings}
        onUpdateSettings={data.updateSettings}
        onSaveTarget={data.saveTarget}
        onSaveClient={data.saveClient}
        onDone={() => {
          try {
            localStorage.setItem('bimasaathi-onboarded', '1');
          } catch {
            /* ignore */
          }
          setOnboarded(true);
        }}
      />
    );
  }

  const primaryNav: { id: ScreenId; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: t(settings.language, 'navDashboard'), icon: LayoutDashboard },
    { id: 'due', label: t(settings.language, 'navDueTracker'), icon: CalendarClock },
    { id: 'clients', label: t(settings.language, 'navClients'), icon: Users },
  ];

  const secondaryNav: { id: ScreenId; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'calculator', label: t(settings.language, 'navCalculator'), icon: Calculator },
    { id: 'targets', label: t(settings.language, 'navTargets'), icon: Target },
    { id: 'settings', label: t(settings.language, 'navSettings'), icon: SettingsIcon },
  ];

  const navItems = [...primaryNav, ...secondaryNav];

  const isMoreActive =
    screen === 'calculator' || screen === 'targets' || screen === 'settings';

  const bottomSlotIndex =
    screen === 'dashboard' ? 0 : screen === 'due' ? 1 : screen === 'clients' ? 3 : 4;

  const toggleTheme = () => {
    void data.updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  const backupPillLabel =
    data.backupStatus.state === 'saving'
      ? t(settings.language, 'backupSaving')
      : data.backupStatus.state === 'failed'
        ? t(settings.language, 'backupFailed')
        : t(settings.language, 'backupBackedUp');

  return (
    <div className="app-shell">
      {/* Desktop Collapsible Sidebar */}
      <aside className={`sidebar ${sidebarCollapsed ? 'is-collapsed' : ''}`} aria-label="Main navigation">
        <div className="brand-card">
          <div className="brand-logo-wrap">
            <img src={bimaSaathiLogo} alt="BimaSaathi logo" className="brand-logo-img" />
          </div>
          <div className="brand-text" style={{ minWidth: 0 }}>
            <div className="brand-title">{t(settings.language, 'appName')}</div>
            <div className="brand-sub">{t(settings.language, 'tagline')}</div>
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>

        <nav className="nav-list">
          <div className="nav-section-label">
            {settings.language === 'ne' ? 'कार्यस्थल' : 'Workspace'}
          </div>
          {primaryNav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${screen === item.id ? 'active' : ''}`}
                onClick={() => navigateTo(item.id)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="nav-section-label" style={{ marginTop: 10 }}>
            {settings.language === 'ne' ? 'उपकरण र प्रणाली' : 'Tools & System'}
          </div>
          {secondaryNav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${screen === item.id ? 'active' : ''}`}
                onClick={() => navigateTo(item.id)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {settings.agentName && (
            <div className="sidebar-profile">
              <div className="avatar due_soon" style={{ width: 32, height: 32, fontSize: '0.72rem' }}>
                {settings.agentName.slice(0, 2).toUpperCase()}
              </div>
              <div className="sidebar-profile-text" style={{ minWidth: 0 }}>
                <div className="due-client" style={{ fontSize: '0.84rem' }}>
                  {settings.agentName}
                </div>
                <div className="kpi-meta" style={{ fontSize: '0.72rem' }}>
                  {settings.companyName || (settings.language === 'ne' ? 'बीमा अभिकर्ता' : 'Insurance Advisor')}
                </div>
              </div>
            </div>
          )}
          <div className="sidebar-backup-note">
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>{backupPillLabel}</span>
          </div>
          <button type="button" className="sidebar-theme-btn" onClick={toggleTheme}>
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
            {!isOnline && (
              <span
                className="status-badge due_today"
                title={settings.language === 'ne' ? 'अफलाइन मोड सक्रिय' : 'Working offline — all data saved locally'}
              >
                <WifiOff size={13} aria-hidden="true" />
                <span>{settings.language === 'ne' ? 'अफलाइन' : 'Offline'}</span>
              </span>
            )}
            <div className="notif-wrap">
              <button
                type="button"
                className="chip-btn"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                style={{ padding: '0 9px' }}
              >
                <Bell size={15} aria-hidden="true" />
                {urgentItems.length > 0 && <span className="notif-dot" aria-hidden="true" />}
              </button>
              {notifOpen && (
                <div className="notif-popover" role="dialog" aria-label="Reminders & Alerts">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.88rem' }}>
                      {settings.language === 'ne' ? 'सूचना र स्मरणपत्र' : 'Alerts & Reminders'}
                    </strong>
                    <button
                      type="button"
                      className="chip-btn"
                      style={{ minHeight: 28, padding: '0 6px' }}
                      onClick={() => setNotifOpen(false)}
                      aria-label="Close notifications"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  {urgentItems.length === 0 ? (
                    <div className="kpi-meta">
                      {settings.language === 'ne'
                        ? 'अहिले कुनै अति जरुरी किस्ता छैन।'
                        : 'All caught up — no overdue or due-today premiums.'}
                    </div>
                  ) : (
                    <div className="ledger-list">
                      {urgentItems.map((item) => (
                        <div key={item.policy.id} className="ledger-row" style={{ padding: '7px 0' }}>
                          <div style={{ minWidth: 0 }}>
                            <div className="due-client" style={{ fontSize: '0.82rem' }}>
                              {item.client.fullName}
                            </div>
                            <div className="kpi-meta" style={{ fontSize: '0.73rem' }}>
                              {item.policy.policyNumber} · {item.dueDate}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => {
                              setNotifOpen(false);
                              navigateTo('due');
                            }}
                          >
                            View
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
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
              payments={data.payments}
              clients={data.clients}
              target={currentTarget}
              agentName={settings.agentName}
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
              payments={data.payments}
              clients={data.clients}
              policies={data.policies}
              settings={settings}
              language={settings.language}
              dateFormat={settings.dateFormat}
              searchQuery={searchQuery}
              onMarkPaid={(item) => void handleMarkPaidItem(item)}
              onNavigateClients={(q) => {
                if (q) setSearchQuery(q);
                navigateTo('clients');
              }}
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
              openAddPolicySignal={openAddPolicySignal}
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
              notificationStatus={data.notificationStatus}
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

      {/* Mobile 5-Slot Docked Bottom Nav (Integrated Center Action, No Floating FAB) */}
      <nav className="bottom-nav" aria-label="Bottom navigation">
        <div
          className="bottom-nav-indicator"
          style={{ transform: `translateX(${bottomSlotIndex * 100}%)` }}
          aria-hidden="true"
        />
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
          <span>{settings.language === 'ne' ? 'किस्ता' : 'Dues'}</span>
        </button>
        <button
          type="button"
          className="bottom-nav-add"
          onClick={() => {
            navigateTo('clients');
            setOpenAddPolicySignal((n) => n + 1);
          }}
          aria-label={t(settings.language, 'addPolicy')}
        >
          <span className="bottom-nav-add-circle">
            <Plus size={22} strokeWidth={2.4} aria-hidden="true" />
          </span>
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
        <button
          type="button"
          className={`bottom-nav-btn ${isMoreActive ? 'active' : ''}`}
          onClick={openDrawer}
          aria-expanded={drawerOpen}
        >
          <span className="bottom-nav-pill">
            <Menu size={20} aria-hidden="true" />
          </span>
          <span>{t(settings.language, 'navMore')}</span>
        </button>
      </nav>

      {/* Mobile Android Bottom Sheet Menu */}
      {drawerOpen && (
        <div
          className={`sheet-backdrop ${drawerClosing ? 'closing' : ''}`}
          role="dialog"
          aria-modal="true"
          onClick={closeDrawer}
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" aria-hidden="true" />
            <div className="section-head" style={{ marginBottom: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="mobile-logo-badge">
                  <img src={bimaSaathiLogo} alt="BimaSaathi logo" />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                    {t(settings.language, 'appName')}
                  </div>
                  <div className="kpi-meta">{t(settings.language, 'tagline')}</div>
                </div>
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

            <div className="divider" />

            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sheet-nav-btn ${screen === item.id ? 'active' : ''}`}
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

            <div className="divider" />
            <SidebarSocialFooter language={settings.language} />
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
