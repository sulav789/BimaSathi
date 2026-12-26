import { AlertCircle, CheckCircle2, Clock, PauseCircle, CalendarClock } from 'lucide-react';
import type { DueStatus, Language } from '../types';
import { t } from '../services/i18n';

interface StatusBadgeProps {
  status: DueStatus;
  language: Language;
}

export function StatusBadge({ status, language }: StatusBadgeProps) {
  switch (status) {
    case 'overdue':
      return (
        <span className="status-badge overdue">
          <AlertCircle size={13} aria-hidden="true" />
          {t(language, 'statusOverdue')}
        </span>
      );
    case 'grace':
      return (
        <span className="status-badge grace">
          <AlertCircle size={13} aria-hidden="true" />
          {t(language, 'statusGrace')}
        </span>
      );
    case 'due_today':
      return (
        <span className="status-badge due_today">
          <CalendarClock size={13} aria-hidden="true" />
          {t(language, 'statusDueToday')}
        </span>
      );
    case 'due_soon':
      return (
        <span className="status-badge due_soon">
          <Clock size={13} aria-hidden="true" />
          {t(language, 'statusDueSoon')}
        </span>
      );
    case 'paid':
      return (
        <span className="status-badge paid">
          <CheckCircle2 size={13} aria-hidden="true" />
          {t(language, 'statusPaid')}
        </span>
      );
    case 'lapsed':
      return (
        <span className="status-badge lapsed">
          <PauseCircle size={13} aria-hidden="true" />
          {t(language, 'statusLapsed')}
        </span>
      );
    default:
      return (
        <span className="status-badge lapsed">
          <Clock size={13} aria-hidden="true" />
          {t(language, 'statusDueSoon')}
        </span>
      );
  }
}
