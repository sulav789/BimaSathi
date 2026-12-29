import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  MessageCircle,
  Plus,
  Receipt,
  ShieldCheck,
  Target as TargetIcon,
} from 'lucide-react';
import type {
  Client,
  DashboardSummary,
  DateFormatMode,
  DueItem,
  Language,
  Payment,
  Target,
} from '../types';
import { formatDisplayDate, getTodayAD } from '../services/dueDates';
import { formatCurrency, formatPolicyCount, t } from '../services/i18n';
import { buildWhatsAppUrl } from '../services/whatsapp';
import { StatusBadge } from '../components/StatusBadge';

interface DashboardPreviewProps {
  summary: DashboardSummary;
  urgentItems: DueItem[];
  payments: Payment[];
  clients: Client[];
  target: Target;
  agentName?: string;
  language: Language;
  dateFormat: DateFormatMode;
  externalExportOverdue: boolean;
  onNavigateDueTracker: () => void;
  onMarkPaid: (item: DueItem) => void;
  onQuickAction: (action: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function useCountUp(target: number, enabled: boolean): number {
  const [display, setDisplay] = useState(target);
  useEffect(() => {
    if (!enabled || target <= 0) {
      setDisplay(target);
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 260;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, enabled]);
  return display;
}

export function DashboardPreview({
  summary,
  urgentItems,
  payments,
  clients,
  target,
  agentName,
  language,
  dateFormat,
  externalExportOverdue,
  onNavigateDueTracker,
  onMarkPaid,
  onQuickAction,
}: DashboardPreviewProps) {
  const isNe = language === 'ne';

  const premiumPct =
    target.premiumTarget > 0
      ? Math.min(100, Math.round((summary.collectedThisMonth / target.premiumTarget) * 100))
      : 0;
  const completedPolicies = summary.activePoliciesCount;
  const policyPct =
    target.policyCountTarget > 0
      ? Math.min(100, Math.round((completedPolicies / target.policyCountTarget) * 100))
      : 0;
  const remainingTarget = Math.max(0, target.premiumTarget - summary.collectedThisMonth);

  const allTimeCollected = useMemo(
    () => payments.reduce((sum, p) => sum + p.totalPaid, 0),
    [payments]
  );

  const outstandingNearTerm =
    summary.overdueGraceTotal + summary.dueTodayTotal + summary.dueIn7DaysTotal;

  const hasData = summary.activePoliciesCount > 0 || payments.length > 0;
  const animatedMonth = useCountUp(summary.collectedThisMonth, hasData);
  const animatedTotal = useCountUp(allTimeCollected, hasData);

  // Real 6-month collection trend computed from actual payments
  const trendData = useMemo(() => {
    const today = getTodayAD();
    const [yearStr, monthStr] = today.split('-');
    const baseYear = Number(yearStr);
    const baseMonth = Number(monthStr) - 1;

    const months: { ym: string; label: string; total: number; isCurrent: boolean }[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(baseYear, baseMonth - offset, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        ym,
        label: MONTH_SHORT[d.getMonth()],
        total: 0,
        isCurrent: offset === 0,
      });
    }

    const byMonth = new Map(months.map((m) => [m.ym, m]));
    for (const pay of payments) {
      const ym = pay.paidDate.slice(0, 7);
      const bucket = byMonth.get(ym);
      if (bucket) bucket.total += pay.totalPaid;
    }

    const maxTotal = Math.max(1, ...months.map((m) => m.total));
    return { months, maxTotal };
  }, [payments]);

  const [hoveredIdx, setHoveredIdx] = useState<number>(5);
  const activePoint = trendData.months[hoveredIdx] ?? trendData.months[5];

  // Build SVG coordinates in a 300 x 120 viewBox
  const chartGeom = useMemo(() => {
    const w = 300;
    const h = 112;
    const padX = 16;
    const padTop = 14;
    const padBot = 10;
    const usableW = w - padX * 2;
    const usableH = h - padTop - padBot;

    const pts = trendData.months.map((m, i) => {
      const x = padX + (i / 5) * usableW;
      const ratio = m.total / trendData.maxTotal;
      const y = padTop + usableH * (1 - ratio);
      return { x, y, ...m };
    });

    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(h - padBot).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(h - padBot).toFixed(1)} Z`;
    return { pts, linePath, areaPath, w, h, baseline: h - padBot };
  }, [trendData]);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const recentPayments = useMemo(
    () => [...payments].sort((a, b) => b.paidDate.localeCompare(a.paidDate)).slice(0, 5),
    [payments]
  );

  const greetingTitle = agentName?.trim()
    ? isNe
      ? `नमस्ते, ${agentName.trim()}`
      : `Command Centre · ${agentName.trim()}`
    : isNe
      ? 'वित्तीय कमान्ड सेन्टर'
      : 'Financial Command Centre';

  return (
    <>
      {/* 1. Workspace Welcome Header */}
      <header className="dash-welcome">
        <div>
          <h1 className="page-title">{greetingTitle}</h1>
          <div className="page-subtitle">
            <span>{formatDisplayDate(getTodayAD(), dateFormat, language)}</span>
            <span aria-hidden="true">·</span>
            <span className="pill-info">
              <ShieldCheck size={13} aria-hidden="true" />
              {formatPolicyCount(summary.activePoliciesCount, language)}
            </span>
          </div>
        </div>

        <div className="dash-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onQuickAction(t(language, 'addPolicy'))}
          >
            <Plus size={16} aria-hidden="true" />
            <span>{t(language, 'addPolicy')}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onQuickAction(t(language, 'openCalculator'))}
          >
            <Calculator size={15} aria-hidden="true" />
            <span>{t(language, 'openCalculator')}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onQuickAction(t(language, 'exportDueList'))}
          >
            <Download size={15} aria-hidden="true" />
            <span>{t(language, 'exportDueList')}</span>
          </button>
        </div>
      </header>

      {/* 2. Get Started Card when no policies exist, otherwise Financial Command Band */}
      {summary.activePoliciesCount === 0 ? (
        <section className="card stagger-1" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="pill-info" style={{ alignSelf: 'flex-start' }}>
              {isNe ? 'सुरुवात गर्नुहोस्' : 'Get Started'}
            </span>
            <h2 className="section-title" style={{ fontSize: '1.22rem' }}>
              {isNe
                ? 'तपाईंको बीमा कार्यस्थल तयार छ'
                : 'Your advisory workspace is ready'}
            </h2>
            <p className="kpi-meta" style={{ maxWidth: 560, margin: 0 }}>
              {isNe
                ? 'पहिलो ग्राहक र पोलिसी थप्नुहोस्, वा पहिलेको ब्याकअप JSON आयात गर्नुहोस्। सबै डाटा तपाईंको डिभाइसमा सुरक्षित रहन्छ।'
                : 'Add your first client and policy to track due dates, collections, and targets — or import an existing backup JSON. All records stay offline on your device.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onQuickAction(t(language, 'addPolicy'))}
            >
              <Plus size={16} aria-hidden="true" />
              <span>{t(language, 'addPolicy')}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onQuickAction(t(language, 'openCalculator'))}
            >
              <Calculator size={16} aria-hidden="true" />
              <span>{t(language, 'openCalculator')}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onQuickAction(t(language, 'navSettings'))}
            >
              <span>{isNe ? 'ब्याकअप आयात / सेटिङ' : 'Import Backup / Settings'}</span>
            </button>
          </div>
        </section>
      ) : (
      <section className="overview-band stagger-1" aria-label="Financial overview">
        <div className="overview-hero">
          <div>
            <div className="overview-eyebrow">{t(language, 'collectedMonth')}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
              <div className="overview-figure tabular-nums">
                {formatCurrency(animatedMonth)}
              </div>
              <span className="pill-info tabular-nums">
                {premiumPct}% {t(language, 'ofTarget')}
              </span>
            </div>
            <div className="kpi-meta tabular-nums" style={{ marginTop: 6, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <span>
                {isNe ? 'कुल संकलन:' : 'Total collected:'}{' '}
                <strong style={{ color: 'var(--text)' }}>{formatCurrency(animatedTotal)}</strong>
              </span>
              <span>
                {isNe ? 'बाँकी (७ दिन/ढिला):' : 'Outstanding (7d + overdue):'}{' '}
                <strong style={{ color: 'var(--status-overdue)' }}>{formatCurrency(outstandingNearTerm)}</strong>
              </span>
            </div>
          </div>

          {/* Interactive 6-Month SVG Area Trend Chart */}
          <div className="chart-container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
              <span className="kpi-meta" style={{ fontWeight: 600 }}>
                {isNe ? '६ महिनाको संकलन प्रवृत्ति' : '6-Month Collection Trend'}
              </span>
              <span className="tabular-nums" style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--accent)' }}>
                {activePoint?.label}: {formatCurrency(activePoint?.total ?? 0)}
              </span>
            </div>

            <svg
              className="chart-svg"
              viewBox={`0 0 ${chartGeom.w} ${chartGeom.h}`}
              role="img"
              aria-label="6-month collection trend chart"
            >
              <defs>
                <linearGradient id="bimaChartGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <line x1="0" y1="24" x2={chartGeom.w} y2="24" className="chart-grid-line" />
              <line x1="0" y1="64" x2={chartGeom.w} y2="64" className="chart-grid-line" />
              <line x1="0" y1={chartGeom.baseline} x2={chartGeom.w} y2={chartGeom.baseline} className="chart-grid-line" />
              <path d={chartGeom.areaPath} className="chart-area" />
              <path d={chartGeom.linePath} className="chart-line" />
              {chartGeom.pts.map((pt, idx) => (
                <circle
                  key={pt.ym}
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === idx ? 5.5 : 3.8}
                  className={`chart-point ${hoveredIdx === idx ? 'is-active' : ''}`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onClick={() => setHoveredIdx(idx)}
                />
              ))}
            </svg>

            <div className="chart-x-labels">
              {trendData.months.map((m, idx) => (
                <button
                  key={m.ym}
                  type="button"
                  onClick={() => setHoveredIdx(idx)}
                  style={{
                    border: 0,
                    background: 'transparent',
                    cursor: 'pointer',
                    color: hoveredIdx === idx ? 'var(--primary)' : 'var(--text-subtle)',
                    fontWeight: hoveredIdx === idx ? 700 : 500,
                    fontSize: '0.75rem',
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Hairline-Divided 2x2 Financial Obligations Grid */}
        <div className="metrics-open-grid">
          <button type="button" className="metric-cell is-clickable" onClick={onNavigateDueTracker}>
            <div className="metric-label">
              <span className="pulse-dot overdue" aria-hidden="true" />
              <span>{t(language, 'overdueGrace')}</span>
              <ArrowUpRight size={14} style={{ marginLeft: 'auto' }} aria-hidden="true" />
            </div>
            <div className="metric-value tabular-nums">
              {formatCurrency(summary.overdueGraceTotal)}
            </div>
            <div className="metric-foot tabular-nums">
              {formatPolicyCount(summary.overdueGraceCount, language)}
            </div>
          </button>

          <button type="button" className="metric-cell is-clickable" onClick={onNavigateDueTracker}>
            <div className="metric-label">
              <span className="pulse-dot today" aria-hidden="true" />
              <span>{t(language, 'dueToday')}</span>
              <ArrowUpRight size={14} style={{ marginLeft: 'auto' }} aria-hidden="true" />
            </div>
            <div className="metric-value tabular-nums">
              {formatCurrency(summary.dueTodayTotal)}
            </div>
            <div className="metric-foot tabular-nums">
              {formatPolicyCount(summary.dueTodayCount, language)}
            </div>
          </button>

          <button type="button" className="metric-cell is-clickable" onClick={onNavigateDueTracker}>
            <div className="metric-label">
              <span className="pulse-dot primary" aria-hidden="true" />
              <span>{t(language, 'dueIn7Days')}</span>
              <ArrowUpRight size={14} style={{ marginLeft: 'auto' }} aria-hidden="true" />
            </div>
            <div className="metric-value tabular-nums">
              {formatCurrency(summary.dueIn7DaysTotal)}
            </div>
            <div className="metric-foot tabular-nums">
              {formatPolicyCount(summary.dueIn7DaysCount, language)}
            </div>
          </button>

          <div className="metric-cell">
            <div className="metric-label">
              <span className="pulse-dot paid" aria-hidden="true" />
              <span>{isNe ? 'सक्रिय ग्राहक' : 'Active Clients'}</span>
            </div>
            <div className="metric-value tabular-nums">{summary.activeClientsCount}</div>
            <div className="metric-foot tabular-nums">
              {formatPolicyCount(summary.activePoliciesCount, language)}
            </div>
          </div>
        </div>
      </section>
      )}

      {/* 3. Lower Workspace: Priority Dues Queue + Target Benchmark & Recent Collections */}
      <section className="bento-grid stagger-2">
        <div className="bento-main">
          <div className="open-section">
            <div className="open-section-head">
              <h2 className="section-title">{t(language, 'urgentDues')}</h2>
              <button type="button" className="link-btn" onClick={onNavigateDueTracker}>
                {t(language, 'viewAllDues')}
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>

            {urgentItems.length === 0 ? (
              <div className="card empty-state" style={{ padding: '28px 16px' }}>
                {isNe
                  ? 'अहिले कुनै अति जरुरी किस्ता छैन।'
                  : 'No overdue or due-today policies right now.'}
              </div>
            ) : (
              <div className="queue-list">
                {urgentItems.map((item) => {
                  const displayName =
                    isNe && item.client.fullNameNe
                      ? item.client.fullNameNe
                      : item.client.fullName;
                  const waUrl = buildWhatsAppUrl(
                    item.client.phone,
                    {
                      name: displayName,
                      policyNumber: item.policy.policyNumber,
                      period: item.billingPeriodLabel,
                      dueDate: formatDisplayDate(item.dueDate, dateFormat, language),
                      amount: formatCurrency(item.amount),
                      agentName: isNe ? 'बीमासाथी अभिकर्ता' : 'BimaSaathi Agent',
                    },
                    language
                  );
                  return (
                    <div key={item.policy.id} className={`queue-row ${item.status}`}>
                      <div className="queue-row-top">
                        <div className={`avatar ${item.status}`}>
                          {getInitials(item.client.fullName)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="due-client">{displayName}</div>
                          <div className="due-policy">
                            {item.policy.policyNumber} · {item.policy.planName}
                          </div>
                        </div>
                        <StatusBadge status={item.status} language={language} />
                      </div>

                      <div className="queue-row-bottom">
                        <div>
                          <div className="due-amount-val tabular-nums" style={{ fontSize: '1.08rem' }}>
                            {formatCurrency(item.amount)}
                          </div>
                          <div className="kpi-meta">
                            {formatDisplayDate(item.dueDate, dateFormat, language)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onMarkPaid(item)}
                          >
                            <Check size={14} aria-hidden="true" />
                            {t(language, 'markPaid')}
                          </button>
                          <a
                            className="btn btn-whatsapp btn-icon"
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${t(language, 'whatsapp')} ${displayName}`}
                          >
                            <MessageCircle size={16} aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="bento-side">
          {/* Monthly Target Benchmark (Clean Bars, No Decorative Rings) */}
          <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="section-head" style={{ marginBottom: 0 }}>
              <h2 className="section-title">
                <TargetIcon size={17} color="var(--accent)" aria-hidden="true" />
                {t(language, 'monthlyTarget')}
              </h2>
              <span className="pill-info">{target.title}</span>
            </div>

            <div className="target-block" style={{ marginTop: 0 }}>
              <div className="target-row">
                <span className="kpi-meta">{t(language, 'collectedMonth')}</span>
                <strong className="tabular-nums">
                  {formatCurrency(summary.collectedThisMonth)} / {formatCurrency(target.premiumTarget)}
                </strong>
              </div>
              <div className="progress-track">
                <div className="progress-fill amber" style={{ width: `${premiumPct}%` }} />
              </div>
              <div className="target-row kpi-meta tabular-nums">
                <span>
                  {premiumPct}% {t(language, 'ofTarget')}
                </span>
                <span>
                  {remainingTarget > 0
                    ? `${formatCurrency(remainingTarget)} ${isNe ? 'बाँकी' : 'remaining'}`
                    : isNe
                      ? 'लक्ष्य पूरा!'
                      : 'Target met'}
                </span>
              </div>
            </div>

            <div className="target-block" style={{ marginTop: 0 }}>
              <div className="target-row">
                <span className="kpi-meta">{t(language, 'navClients')}</span>
                <strong className="tabular-nums">
                  {completedPolicies} / {target.policyCountTarget} {t(language, 'policiesCount')}
                </strong>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${policyPct}%` }} />
              </div>
              <div className="kpi-meta tabular-nums">
                {policyPct}% {t(language, 'ofTarget')}
              </div>
            </div>

            {externalExportOverdue && (
              <div className="reminder-bar" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 size={16} color="var(--accent)" aria-hidden="true" />
                  <span>{t(language, 'backupExportReminder')}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onQuickAction(t(language, 'navSettings'))}
                >
                  {t(language, 'navSettings')}
                </button>
              </div>
            )}
          </article>

          {/* Recent Collections Open Section */}
          <div className="open-section">
            <div className="open-section-head">
              <h2 className="section-title">
                <Receipt size={16} color="var(--primary)" aria-hidden="true" />
                {isNe ? 'हालैका भुक्तानीहरू' : 'Recent Collections'}
              </h2>
              <span className="kpi-meta tabular-nums">{payments.length}</span>
            </div>

            {recentPayments.length === 0 ? (
              <div className="kpi-meta" style={{ padding: '8px 0' }}>
                {isNe
                  ? 'अहिलेसम्म कुनै भुक्तानी दर्ता भएको छैन।'
                  : 'No payments recorded yet.'}
              </div>
            ) : (
              <div className="card" style={{ padding: '4px 16px' }}>
                <div className="ledger-list">
                  {recentPayments.map((pay) => {
                    const client = clientMap.get(pay.clientId);
                    const name =
                      isNe && client?.fullNameNe
                        ? client.fullNameNe
                        : client?.fullName ?? 'Client';
                    return (
                      <div key={pay.id} className="ledger-row">
                        <div style={{ minWidth: 0 }}>
                          <div className="due-client" style={{ fontSize: '0.88rem' }}>
                            {name}
                          </div>
                          <div className="kpi-meta" style={{ fontSize: '0.76rem' }}>
                            {pay.receiptNumber} ·{' '}
                            {formatDisplayDate(pay.paidDate, dateFormat, language)}
                          </div>
                        </div>
                        <strong className="tabular-nums" style={{ color: 'var(--status-paid)', fontSize: '0.9rem' }}>
                          +{formatCurrency(pay.totalPaid)}
                        </strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
