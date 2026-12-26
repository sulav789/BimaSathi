import { useMemo, useState } from 'react';
import { Check, MessageCircle } from 'lucide-react';
import type { DateFormatMode, DueItem, Language } from '../types';
import { formatDisplayDate } from '../services/dueDates';
import { formatCurrency, formatPolicyCount, t } from '../services/i18n';
import { buildWhatsAppUrl } from '../services/whatsapp';
import { StatusBadge } from '../components/StatusBadge';

type DueTab = 'overdue' | 'week' | 'next30' | 'lapsed';

interface DueTrackerPreviewProps {
  items: DueItem[];
  language: Language;
  dateFormat: DateFormatMode;
  searchQuery: string;
  onMarkPaid: (item: DueItem) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DueTrackerPreview({
  items,
  language,
  dateFormat,
  searchQuery,
  onMarkPaid,
}: DueTrackerPreviewProps) {
  const [activeTab, setActiveTab] = useState<DueTab>('overdue');

  const filteredBySearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.client.fullName.toLowerCase().includes(q) ||
        (i.client.fullNameNe && i.client.fullNameNe.includes(q)) ||
        i.client.phone.includes(q) ||
        i.policy.policyNumber.toLowerCase().includes(q) ||
        i.policy.planName.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const buckets = useMemo(() => {
    return {
      overdue: filteredBySearch
        .filter((i) => i.status === 'overdue' || i.status === 'grace')
        .sort((a, b) => a.daysUntilDue - b.daysUntilDue),
      week: filteredBySearch
        .filter((i) => i.status === 'due_today' || i.status === 'due_soon')
        .sort((a, b) => a.daysUntilDue - b.daysUntilDue),
      next30: filteredBySearch
        .filter((i) => i.daysUntilDue > 7 && i.daysUntilDue <= 30 && i.status !== 'lapsed')
        .sort((a, b) => a.daysUntilDue - b.daysUntilDue),
      lapsed: filteredBySearch
        .filter((i) => i.status === 'lapsed')
        .sort((a, b) => a.daysUntilDue - b.daysUntilDue),
    };
  }, [filteredBySearch]);

  const activeItems = buckets[activeTab];

  const daysLabel = (item: DueItem) => {
    if (item.status === 'lapsed') {
      return `${item.daysPastGrace} ${t(language, 'pastGrace')}`;
    }
    if (item.daysUntilDue < 0) {
      return `${Math.abs(item.daysUntilDue)} ${t(language, 'daysOverdue')}`;
    }
    if (item.daysUntilDue === 0) {
      return t(language, 'today');
    }
    return `${item.daysUntilDue} ${t(language, 'daysLeft')}`;
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t(language, 'navDueTracker')}</h1>
          <div className="page-subtitle">
            <span>{formatPolicyCount(activeItems.length, language)}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <nav className="tabs" aria-label="Due buckets">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'overdue' ? 'active' : ''}`}
          onClick={() => setActiveTab('overdue')}
        >
          {t(language, 'tabOverdueGrace')}
          <span className="tab-count tabular-nums">{buckets.overdue.length}</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'week' ? 'active' : ''}`}
          onClick={() => setActiveTab('week')}
        >
          {t(language, 'tabTodayWeek')}
          <span className="tab-count tabular-nums">{buckets.week.length}</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'next30' ? 'active' : ''}`}
          onClick={() => setActiveTab('next30')}
        >
          {t(language, 'tabNext30')}
          <span className="tab-count tabular-nums">{buckets.next30.length}</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'lapsed' ? 'active' : ''}`}
          onClick={() => setActiveTab('lapsed')}
        >
          {t(language, 'tabLapsed')}
          <span className="tab-count tabular-nums">{buckets.lapsed.length}</span>
        </button>
      </nav>

      {activeItems.length === 0 ? (
        <div className="card empty-state">{t(language, 'emptyDues')}</div>
      ) : (
        <>
          {/* Mobile / Tablet Card List */}
          <div className="due-cards table-on-desktop">
            {activeItems.map((item) => {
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
                <article key={item.policy.id} className="due-card">
                  <div className="due-card-top">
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

                  <div className="due-meta-grid">
                    <div>
                      <div className="meta-label">{t(language, 'period')}</div>
                      <div className="meta-value">{item.billingPeriodLabel}</div>
                    </div>
                    <div>
                      <div className="meta-label">{t(language, 'installment')}</div>
                      <div className="meta-value tabular-nums">#{item.installmentNumber}</div>
                    </div>
                    <div>
                      <div className="meta-label">{t(language, 'dueDate')}</div>
                      <div className="meta-value">
                        {formatDisplayDate(item.dueDate, dateFormat, language)}
                      </div>
                    </div>
                    <div>
                      <div className="meta-label">{t(language, 'lateFee')}</div>
                      <div className="meta-value">
                        {item.lateFee === null
                          ? t(language, 'rateNotSet')
                          : formatCurrency(item.lateFee)}
                      </div>
                    </div>
                  </div>

                  <div className="due-amount-row">
                    <div className="due-amount-val tabular-nums">
                      {formatCurrency(item.amount)}
                    </div>
                    <div className="kpi-meta">{daysLabel(item)}</div>
                  </div>

                  <div className="due-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onMarkPaid(item)}
                    >
                      <Check size={17} aria-hidden="true" />
                      {t(language, 'markPaid')}
                    </button>
                    <a
                      className="btn btn-whatsapp"
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle size={17} aria-hidden="true" />
                      {t(language, 'whatsapp')}
                    </a>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="due-table-wrap">
            <table className="due-table">
              <thead>
                <tr>
                  <th>{t(language, 'navClients')}</th>
                  <th>{t(language, 'period')}</th>
                  <th>{t(language, 'installment')}</th>
                  <th>{t(language, 'dueDate')}</th>
                  <th>Amount</th>
                  <th>{t(language, 'lateFee')}</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {activeItems.map((item) => {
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
                    <tr key={item.policy.id}>
                      <td>
                        <div className="table-client-cell">
                          <div className={`avatar ${item.status}`} style={{ width: 38, height: 38, borderRadius: 12 }}>
                            {getInitials(item.client.fullName)}
                          </div>
                          <div>
                            <div className="due-client">{displayName}</div>
                            <div className="due-policy">
                              {item.policy.policyNumber} · {item.policy.planName}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{item.billingPeriodLabel}</td>
                      <td className="tabular-nums">#{item.installmentNumber}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {formatDisplayDate(item.dueDate, dateFormat, language)}
                        </div>
                        <div className="kpi-meta">{daysLabel(item)}</div>
                      </td>
                      <td className="tabular-nums due-amount-val" style={{ fontSize: '0.96rem' }}>
                        {formatCurrency(item.amount)}
                      </td>
                      <td>
                        {item.lateFee === null ? (
                          <span className="kpi-meta">{t(language, 'rateNotSet')}</span>
                        ) : (
                          <span className="tabular-nums">{formatCurrency(item.lateFee)}</span>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={item.status} language={language} />
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onMarkPaid(item)}
                          >
                            <Check size={15} aria-hidden="true" />
                            {t(language, 'markPaid')}
                          </button>
                          <a
                            className="btn btn-whatsapp btn-sm"
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <MessageCircle size={15} aria-hidden="true" />
                            {t(language, 'whatsapp')}
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
