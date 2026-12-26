import {
  AlertTriangle,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  MessageCircle,
  Plus,
  ShieldCheck,
  Target as TargetIcon,
} from 'lucide-react';
import type {
  DashboardSummary,
  DateFormatMode,
  DueItem,
  Language,
  Target,
} from '../types';
import { formatDisplayDate, getTodayAD } from '../services/dueDates';
import { formatCurrency, formatPolicyCount, t } from '../services/i18n';
import { buildWhatsAppUrl } from '../services/whatsapp';
import { StatusBadge } from '../components/StatusBadge';

interface DashboardPreviewProps {
  summary: DashboardSummary;
  urgentItems: DueItem[];
  target: Target;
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

export function DashboardPreview({
  summary,
  urgentItems,
  target,
  language,
  dateFormat,
  externalExportOverdue,
  onNavigateDueTracker,
  onMarkPaid,
  onQuickAction,
}: DashboardPreviewProps) {
  const premiumPct =
    target.premiumTarget > 0
      ? Math.min(100, Math.round((summary.collectedThisMonth / target.premiumTarget) * 100))
      : 0;
  const completedPolicies = summary.activePoliciesCount;
  const policyPct =
    target.policyCountTarget > 0
      ? Math.min(100, Math.round((completedPolicies / target.policyCountTarget) * 100))
      : 0;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t(language, 'navDashboard')}</h1>
          <div className="page-subtitle">
            <span>{formatDisplayDate(getTodayAD(), dateFormat, language)}</span>
          </div>
        </div>
      </div>

      {/* Hero Collection Summary Card */}
      <section className="hero-card" aria-label="Monthly collection summary">
        <div className="hero-top">
          <div>
            <div className="hero-eyebrow">{t(language, 'collectedMonth')}</div>
            <div className="hero-amount tabular-nums">
              {formatCurrency(summary.collectedThisMonth)}
            </div>
          </div>
          <span className="hero-badge">
            <ShieldCheck size={14} aria-hidden="true" />
            {formatPolicyCount(summary.activePoliciesCount, language)}
          </span>
        </div>

        <div className="hero-progress-wrap">
          <div className="hero-progress-meta">
            <span>
              {t(language, 'monthlyTarget')}:{' '}
              <strong className="tabular-nums">{formatCurrency(target.premiumTarget)}</strong>
            </span>
            <strong className="tabular-nums">{premiumPct}%</strong>
          </div>
          <div className="hero-track">
            <div className="hero-fill" style={{ width: `${premiumPct}%` }} />
          </div>
        </div>

        <div className="hero-actions">
          <button
            type="button"
            className="hero-btn-primary"
            onClick={() => onQuickAction(t(language, 'addPolicy'))}
          >
            <Plus size={18} aria-hidden="true" />
            <span>{t(language, 'addPolicy')}</span>
          </button>
          <button
            type="button"
            className="hero-btn-ghost"
            onClick={() => onQuickAction(t(language, 'openCalculator'))}
          >
            <Calculator size={16} aria-hidden="true" />
            <span>{t(language, 'openCalculator')}</span>
          </button>
          <button
            type="button"
            className="hero-btn-ghost"
            onClick={() => onQuickAction(t(language, 'exportDueList'))}
          >
            <Download size={16} aria-hidden="true" />
            <span>{t(language, 'exportDueList')}</span>
          </button>
        </div>
      </section>

      {/* Urgency Tiles */}
      <section className="urgency-grid" aria-label="Upcoming and overdue premiums">
        <button type="button" className="urgency-tile" onClick={onNavigateDueTracker}>
          <div className="tile-icon overdue">
            <AlertTriangle size={22} aria-hidden="true" />
          </div>
          <div className="tile-body">
            <div className="tile-label">{t(language, 'overdueGrace')}</div>
            <div className="tile-amount tabular-nums">
              {formatCurrency(summary.overdueGraceTotal)}
            </div>
          </div>
          <span className="tile-pill tabular-nums">
            {formatPolicyCount(summary.overdueGraceCount, language)}
          </span>
        </button>

        <button type="button" className="urgency-tile" onClick={onNavigateDueTracker}>
          <div className="tile-icon today">
            <CalendarClock size={22} aria-hidden="true" />
          </div>
          <div className="tile-body">
            <div className="tile-label">{t(language, 'dueToday')}</div>
            <div className="tile-amount tabular-nums">
              {formatCurrency(summary.dueTodayTotal)}
            </div>
          </div>
          <span className="tile-pill tabular-nums">
            {formatPolicyCount(summary.dueTodayCount, language)}
          </span>
        </button>

        <button type="button" className="urgency-tile" onClick={onNavigateDueTracker}>
          <div className="tile-icon soon">
            <Clock size={22} aria-hidden="true" />
          </div>
          <div className="tile-body">
            <div className="tile-label">{t(language, 'dueIn7Days')}</div>
            <div className="tile-amount tabular-nums">
              {formatCurrency(summary.dueIn7DaysTotal)}
            </div>
          </div>
          <span className="tile-pill tabular-nums">
            {formatPolicyCount(summary.dueIn7DaysCount, language)}
          </span>
        </button>
      </section>

      {/* Split: Most Urgent Dues (first!) + Target Breakdown */}
      <section className="dashboard-split">
        <article className="card">
          <div className="section-head">
            <h2 className="section-title">{t(language, 'urgentDues')}</h2>
            <button type="button" className="link-btn" onClick={onNavigateDueTracker}>
              {t(language, 'viewAllDues')}
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>

          <div className="urgent-list">
            {urgentItems.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 12px' }}>
                {language === 'ne'
                  ? 'अहिले कुनै अति जरुरी किस्ता छैन।'
                  : 'No overdue or due-today policies right now.'}
              </div>
            ) : (
              urgentItems.map((item) => {
              const displayName =
                language === 'ne' && item.client.fullNameNe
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
                  agentName: language === 'ne' ? 'बीमासाथी अभिकर्ता' : 'BimaSaathi Agent',
                },
                language
              );
              return (
                <div key={item.policy.id} className="urgent-row">
                  <div className="urgent-row-top">
                    <div className={`avatar ${item.status}`}>
                      {getInitials(item.client.fullName)}
                    </div>
                    <div className="urgent-row-info">
                      <div className="due-client">{displayName}</div>
                      <div className="due-policy">
                        {item.policy.policyNumber} · {item.policy.planName}
                      </div>
                    </div>
                    <StatusBadge status={item.status} language={language} />
                  </div>

                  <div className="urgent-row-bottom">
                    <div>
                      <div className="due-amount-val tabular-nums" style={{ fontSize: '1.1rem' }}>
                        {formatCurrency(item.amount)}
                      </div>
                      <div className="kpi-meta">
                        {formatDisplayDate(item.dueDate, dateFormat, language)}
                      </div>
                    </div>
                    <div className="urgent-row-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onMarkPaid(item)}
                      >
                        <Check size={15} aria-hidden="true" />
                        {t(language, 'markPaid')}
                      </button>
                      <a
                        className="btn btn-whatsapp btn-icon"
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${t(language, 'whatsapp')} ${displayName}`}
                      >
                        <MessageCircle size={17} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })
            )}
          </div>
        </article>

        <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h2 className="section-title">
              <TargetIcon size={18} color="var(--accent)" aria-hidden="true" />
              {t(language, 'monthlyTarget')}
            </h2>
            <span className="kpi-meta">{target.title}</span>
          </div>

          <div className="target-block">
            <div className="target-row">
              <span className="kpi-meta">{t(language, 'collectedMonth')}</span>
              <strong className="tabular-nums">
                {formatCurrency(summary.collectedThisMonth)} / {formatCurrency(target.premiumTarget)}
              </strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill amber" style={{ width: `${premiumPct}%` }} />
            </div>
            <div className="kpi-meta tabular-nums">
              {premiumPct}% {t(language, 'ofTarget')}
            </div>
          </div>

          <div className="target-block">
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
            <div className="reminder-bar" role="status" style={{ marginTop: 'auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={17} color="var(--accent)" aria-hidden="true" />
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
      </section>
    </>
  );
}
