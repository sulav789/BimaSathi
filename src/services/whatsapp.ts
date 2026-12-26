import type { Language, MessageTemplates } from '../types';
import { DEFAULT_MESSAGE_TEMPLATES } from '../types';

/**
 * Cleans a phone number for WhatsApp `wa.me` links.
 * Nepal rules:
 * - Strips spaces, dashes, brackets, plus signs, and non-digits.
 * - Drops leading "00" international prefix if present.
 * - 10-digit local Nepal numbers (e.g. 9841234567) get prefixed with "977".
 * - Leading "0" followed by 10 digits (e.g. 09841234567) strips "0" and prefixes "977".
 * - Already prefixed "977..." numbers (13 digits for mobile) are kept as-is.
 */
export function normalizeNepalPhone(rawPhone: string): string {
  let digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (digits.length === 10 && (digits.startsWith('9') || digits.startsWith('1'))) {
    return `977${digits}`;
  }

  if (digits.length === 10) {
    return `977${digits}`;
  }

  return digits;
}

export interface WhatsAppMessageParams {
  name: string;
  policyNumber: string;
  period: string;
  dueDate: string;
  amount: string;
  agentName?: string;
}

export function renderWhatsAppMessage(
  params: WhatsAppMessageParams,
  language: Language = 'en',
  customTemplates?: Partial<MessageTemplates>
): string {
  const template =
    customTemplates?.[language]?.trim() || DEFAULT_MESSAGE_TEMPLATES[language];

  const agentLabel = params.agentName?.trim() || (language === 'ne' ? 'तपाईंको बीमा अभिकर्ता' : 'Your Insurance Agent');

  return template
    .replace(/\{\{\s*name\s*\}\}/g, params.name)
    .replace(/\{\{\s*policyNumber\s*\}\}/g, params.policyNumber)
    .replace(/\{\{\s*period\s*\}\}/g, params.period)
    .replace(/\{\{\s*dueDate\s*\}\}/g, params.dueDate)
    .replace(/\{\{\s*amount\s*\}\}/g, params.amount)
    .replace(/\{\{\s*agentName\s*\}\}/g, agentLabel);
}

/**
 * Builds a `https://wa.me/<phone>?text=<encoded>` link.
 * Returns empty string if phone has no usable digits.
 */
export function buildWhatsAppUrl(
  rawPhone: string,
  params: WhatsAppMessageParams,
  language: Language = 'en',
  customTemplates?: Partial<MessageTemplates>
): string {
  const normalized = normalizeNepalPhone(rawPhone);
  if (!normalized) return '';
  const message = renderWhatsAppMessage(params, language, customTemplates);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
