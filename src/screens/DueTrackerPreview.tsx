import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Check, ChevronLeft, ChevronRight, FileText, List, MessageCircle } from 'lucide-react';
import type { Client, DateFormatMode, DueItem, Language, Payment, Policy, Settings } from '../types';
import { formatDisplayDate, getTodayAD } from '../services/dueDates';
import { printPaymentAcknowledgement } from '../services/exports';
import { formatCurrency, formatPolicyCount, t } from '../services/i18n';
import { buildWhatsAppUrl } from '../services/whatsapp';
import { StatusBadge } from '../components/StatusBadge';

type DueTab = 'overdue' | 'week' | 'next30' | 'lapsed' | 'paid';

interface DueTrackerPreviewProps {
  items: DueItem[];
  payments: Payment[];
  clients: Client[];
  policies: Policy[];
  settings: Settings;
  language: Language;
  dateFormat: DateFormatMode;
  searchQuery: string;
  onMarkPaid: (item: DueItem) => void;
  onNavigateClients?: (search?: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function DueTrackerPreview({
  items,
  payments,
  clients,
  policies,
  settings,
  language,
  dateFormat,
  searchQuery,
  onMarkPaid,
  onNavigateClients,
}: DueTrackerPreviewProps) {
  const isNe = language === 'ne';
  const [activeTab, setActiveTab] = useState<DueTab>('overdue');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');

  const today = getTodayAD();
  const [calMonth, setCalMonth] = useState(() => today.slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const policyMap = useMemo(() => new Map(policies.map((p) => [p.id, p])), [policies]);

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

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...payments].sort((a, b) => b.paidDate.localeCompare(a.paidDate));
    if (!q) return sorted;
    return sorted.filter((pay) => {
      const cli = clientMap.get(pay.clientId);
      const pol = policyMap.get(pay.policyId);
      return (
        pay.receiptNumber.toLowerCase().includes(q) ||
        (cli?.fullName.toLowerCase().includes(q) ?? false) ||
        (cli?.fullNameNe?.includes(q) ?? false) ||
        (pol?.policyNumber.toLowerCase().includes(q) ?? false)
      );
    });
  }, [payments, searchQuery, clientMap, policyMap]);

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

  const activeItems = activeTab === 'paid' ? [] : buckets[activeTab];
  const activeTotalAmount = useMemo(
    () =>
      activeTab === 'paid'
        ? filteredPayments.reduce((sum, p) => sum + p.totalPaid, 0)
        : activeItems.reduce((sum, item) => sum + item.amount, 0),
    [activeTab, activeItems, filteredPayments]
  );

  // Calendar grid computation for `calMonth` (YYYY-MM)
  const calendarDays = useMemo(() => {
    const [y, m] = calMonth.split('-').map(Number);
    const firstDow = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();

    const byDate = new Map<string, DueItem[]>();
    for (const item of filteredBySearch) {
      if (item.dueDate.startsWith(calMonth)) {
        const list = byDate.get(item.dueDate) ?? [];
        list.push(item);
        byDate.set(item.dueDate, list);
      }
    }

    const cells: Array<{ date: string | null; day: number | null; dues: DueItem[] }> = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push({ date: null, day: null, dues: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calMonth}-${String(d).padStart(2, '0')}`;
      cells.push({ date: dateStr, day: d, dues: byDate.get(dateStr) ?? [] });
    }
    return cells;
  }, [calMonth, filteredBySearch]);

  const shiftMonth = (delta: number) => {
    const [y, m] = calMonth.split('-').map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setCalMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
    setSelectedDay(null);
  };

  const selectedDayItems = useMemo(() => {
    if (!selectedDay) return filteredBySearch.filter((i) => i.dueDate.startsWith(calMonth));
    return filteredBySearch.filter((i) => i.dueDate === selectedDay);
  }, [selectedDay, calMonth, filteredBySearch]);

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
            <span>
              {activeTab === 'paid'
                ? `${filteredPayments.length} ${isNe ? 'भुक्तानीहरू' : 'payments'}`
                : formatPolicyCount(activeItems.length, language)}
            </span>
            <span aria-hidden="true">·</span>
            <strong className="tabular-nums" style={{ color: 'var(--text)' }}>
              {formatCurrency(activeTotalAmount)}
            </strong>
          </div>
        </div>

        <div className="tabs" role="tablist" aria-label="Due view mode">
          <button
            type="button"
            className={`tab-btn ${viewMode === 'list' ? 'active' : ''}`}
            onClick={() => setViewMode('list')}
          >
            <List size={15} aria-hidden="true" />
            <span>{isNe ? 'सूची' : 'List'}</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${viewMode === 'calendar' ? 'active' : ''}`}
            onClick={() => setViewMode('calendar')}
          >
            <CalendarIcon size={15} aria-hidden="true" />
            <span>{isNe ? 'पात्रो' : 'Calendar'}</span>
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <section className="bento-grid">
          <article className="card">
            <div className="section-head">
              <h2 className="section-title">{calMonth}</h2>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-secondary btn-icon" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                  <ChevronLeft size={16} />
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setCalMonth(today.slice(0, 7)); setSelectedDay(null); }}>
                  {isNe ? 'यो महिना' : 'This Month'}
                </button>
                <button type="button" className="btn btn-secondary btn-icon" onClick={() => shiftMonth(1)} aria-label="Next month">
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="cal-grid">
              {DOW.map((d) => (
                <div key={d} className="cal-dow">{d}</div>
              ))}
              {calendarDays.map((cell, idx) =>
                cell.date === null ? (
                  <div key={`empty-${idx}`} className="cal-day is-empty" />
                ) : (
                  <button
                    key={cell.date}
                    type="button"
                    className={`cal-day ${selectedDay === cell.date ? 'is-selected' : ''}`}
                    onClick={() => setSelectedDay(selectedDay === cell.date ? null : cell.date)}
                  >
                    <span className="tabular-nums" style={{ fontSize: '0.78rem', fontWeight: cell.date === today ? 700 : 500, color: cell.date === today ? 'var(--primary)' : 'var(--text)' }}>
                      {cell.day}
                    </span>
                    {cell.dues.length > 0 && (
                      <div className="cal-dot-row">
                        {cell.dues.slice(0, 4).map((d) => (
                          <span
                            key={d.policy.id}
                            className={`pulse-dot ${d.status === 'overdue' || d.status === 'grace' ? 'overdue' : d.status === 'due_today' ? 'today' : 'primary'}`}
                          />
                        ))}
                      </div>
                    )}
                  </button>
                )
              )}
            </div>
          </article>

          <article className="card">
            <div className="section-head">
              <h2 className="section-title">
                {selectedDay
                  ? formatDisplayDate(selectedDay, dateFormat, language)
                  : `${calMonth} ${isNe ? 'किस्ताहरू' : 'Dues'}`}
              </h2>
              <span className="pill-info tabular-nums">{selectedDayItems.length}</span>
            </div>
            {selectedDayItems.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 12px' }}>
                {t(language, 'emptyDues')}
              </div>
            ) : (
              <div className="ledger-list">
                {selectedDayItems.map((item) => {
                  const name = isNe && item.client.fullNameNe ? item.client.fullNameNe : item.client.fullName;
                  return (
                    <div key={item.policy.id} className="ledger-row" style={{ alignItems: 'center' }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="due-client">{name}</div>
                        <div className="due-policy">
                          {item.policy.policyNumber} · {formatDisplayDate(item.dueDate, dateFormat, language)}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong className="tabular-nums">{formatCurrency(item.amount)}</strong>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onMarkPaid(item)}>
                          <Check size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </section>
      ) : (
        <>
          {/* Bucket Tabs including Paid */}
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
            <button
              type="button"
              className={`tab-btn ${activeTab === 'paid' ? 'active' : ''}`}
              onClick={() => setActiveTab('paid')}
            >
              {t(language, 'statusPaid')}
              <span className="tab-count tabular-nums">{filteredPayments.length}</span>
            </button>
          </nav>

          {activeTab === 'paid' ? (
            filteredPayments.length === 0 ? (
              <div className="card empty-state">
                {isNe ? 'अहिलेसम्म कुनै भुक्तानी दर्ता भएको छैन।' : 'No payments recorded yet.'}
              </div>
            ) : (
              <div className="card" style={{ padding: '4px 16px' }}>
                <div className="ledger-list">
                  {filteredPayments.map((pay) => {
                    const cli = clientMap.get(pay.clientId);
                    const pol = policyMap.get(pay.policyId);
                    const name = isNe && cli?.fullNameNe ? cli.fullNameNe : cli?.fullName ?? 'Client';
                    return (
                      <div key={pay.id} className="ledger-row" style={{ alignItems: 'center' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="due-client">{name}</div>
                          <div className="due-policy">
                            {pay.receiptNumber} · {pol?.policyNumber ?? '-'} ·{' '}
                            {formatDisplayDate(pay.paidDate, dateFormat, language)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <strong className="tabular-nums" style={{ color: 'var(--status-paid)' }}>
                            {formatCurrency(pay.totalPaid, settings.currencySymbol)}
                          </strong>
                          {cli && pol && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => printPaymentAcknowledgement(pay, cli, pol, settings)}
                            >
                              <FileText size={14} />
                              PDF
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          ) : activeItems.length === 0 ? (
            <div className="card empty-state">{t(language, 'emptyDues')}</div>
          ) : (
            <>
              {/* Mobile / Tablet Card List */}
              <div className="due-cards table-on-desktop">
                {activeItems.map((item) => {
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
                      agentName: settings.agentName || (isNe ? 'बीमासाथी अभिकर्ता' : 'BimaSaathi Agent'),
                    },
                    language,
                    settings.messageTemplates
                  );

                  return (
                    <article key={item.policy.id} className="due-card">
                      <div className="due-card-top">
                        <div className={`avatar ${item.status}`}>
                          {getInitials(item.client.fullName)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <button
                            type="button"
                            onClick={() => onNavigateClients?.(item.client.fullName)}
                            style={{ border: 0, background: 'transparent', padding: 0, textAlign: 'left', cursor: 'pointer', width: '100%' }}
                          >
                            <div className="due-client">{displayName}</div>
                            <div className="due-policy">
                              {item.policy.policyNumber} · {item.policy.planName}
                            </div>
                          </button>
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
                      <th style={{ textAlign: 'right' }}>{isNe ? 'रकम' : 'Amount'}</th>
                      <th style={{ textAlign: 'right' }}>{t(language, 'lateFee')}</th>
                      <th>{isNe ? 'अवस्था' : 'Status'}</th>
                      <th style={{ textAlign: 'right' }}>{isNe ? 'कार्य' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeItems.map((item) => {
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
                          agentName: settings.agentName || (isNe ? 'बीमासाथी अभिकर्ता' : 'BimaSaathi Agent'),
                        },
                        language,
                        settings.messageTemplates
                      );
                      return (
                        <tr key={item.policy.id}>
                          <td>
                            <button
                              type="button"
                              className="table-client-cell"
                              onClick={() => onNavigateClients?.(item.client.fullName)}
                              style={{ border: 0, background: 'transparent', padding: 0, textAlign: 'left', cursor: 'pointer' }}
                            >
                              <div className={`avatar ${item.status}`} style={{ width: 38, height: 38 }}>
                                {getInitials(item.client.fullName)}
                              </div>
                              <div>
                                <div className="due-client">{displayName}</div>
                                <div className="due-policy">
                                  {item.policy.policyNumber} · {item.policy.planName}
                                </div>
                              </div>
                            </button>
                          </td>
                          <td>{item.billingPeriodLabel}</td>
                          <td className="tabular-nums">#{item.installmentNumber}</td>
                          <td>
                            <div style={{ fontWeight: 600 }}>
                              {formatDisplayDate(item.dueDate, dateFormat, language)}
                            </div>
                            <div className="kpi-meta">{daysLabel(item)}</div>
                          </td>
                          <td style={{ textAlign: 'right' }} className="tabular-nums due-amount-val">
                            <span style={{ fontSize: '0.94rem' }}>{formatCurrency(item.amount)}</span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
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
      )}
    </>
  );
}
