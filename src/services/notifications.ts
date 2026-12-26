import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { DueItem, Language } from '../types';
import { formatCurrency } from './i18n';

function parseReminderHourMinute(reminderTime: string): { hour: number; minute: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(reminderTime.trim());
  if (!match) return { hour: 9, minute: 0 };
  return {
    hour: Math.min(23, Math.max(0, Number(match[1]))),
    minute: Math.min(59, Math.max(0, Number(match[2]))),
  };
}

/**
 * Reconciles Android local notifications for upcoming and overdue premiums.
 * On web, local notifications are a graceful no-op (in-app reminders are shown instead).
 */
export async function syncDueNotifications(
  dueItems: DueItem[],
  options: {
    enabled: boolean;
    reminderTime: string;
    language: Language;
    currencySymbol: string;
  }
): Promise<{ scheduled: number; native: boolean }> {
  if (!Capacitor.isNativePlatform()) {
    return { scheduled: 0, native: false };
  }

  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') {
      return { scheduled: 0, native: true };
    }

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    if (!options.enabled) {
      return { scheduled: 0, native: true };
    }

    const { hour, minute } = parseReminderHourMinute(options.reminderTime);
    const now = new Date();
    const notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date };
    }> = [];

    let nextId = 1001;

    // 1. Overdue summary reminder for next occurrence of reminderTime
    const overdueCount = dueItems.filter(
      (i) => i.status === 'overdue' || i.status === 'grace' || i.status === 'due_today'
    ).length;

    if (overdueCount > 0) {
      const at = new Date(now);
      at.setHours(hour, minute, 0, 0);
      if (at.getTime() <= now.getTime()) {
        at.setDate(at.getDate() + 1);
      }
      notifications.push({
        id: nextId++,
        title: options.language === 'ne' ? 'बीमासाथी: किस्ता स्मरणपत्र' : 'BimaSaathi: Due Reminder',
        body:
          options.language === 'ne'
            ? `${overdueCount} वटा पोलिसीको किस्ता आज वा म्याद नाघेको छ।`
            : `${overdueCount} policy premium(s) are due today or overdue.`,
        schedule: { at },
      });
    }

    // 2. Individual upcoming due reminders within 30 days
    for (const item of dueItems) {
      if (item.daysUntilDue < 1 || item.daysUntilDue > 30) continue;
      if (notifications.length >= 40) break;

      const [y, m, d] = item.dueDate.split('-').map(Number);
      const at = new Date(y, m - 1, d, hour, minute, 0, 0);
      if (at.getTime() <= now.getTime()) continue;

      const clientName =
        options.language === 'ne' && item.client.fullNameNe
          ? item.client.fullNameNe
          : item.client.fullName;

      notifications.push({
        id: nextId++,
        title:
          options.language === 'ne'
            ? `किस्ता म्याद: ${clientName}`
            : `Premium Due: ${clientName}`,
        body: `${item.policy.policyNumber} · ${formatCurrency(item.amount, options.currencySymbol)}`,
        schedule: { at },
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }

    return { scheduled: notifications.length, native: true };
  } catch {
    return { scheduled: 0, native: true };
  }
}
