import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppUrl,
  normalizeNepalPhone,
  renderWhatsAppMessage,
} from '../whatsapp';

describe('whatsapp service', () => {
  it('cleans and prefixes 10-digit Nepal phone numbers with 977', () => {
    expect(normalizeNepalPhone('9841234567')).toBe('9779841234567');
    expect(normalizeNepalPhone('9841-234 567')).toBe('9779841234567');
    expect(normalizeNepalPhone('+977 9841234567')).toBe('9779841234567');
    expect(normalizeNepalPhone('00977-9841234567')).toBe('9779841234567');
    expect(normalizeNepalPhone('09841234567')).toBe('9779841234567');
    expect(normalizeNepalPhone('')).toBe('');
  });

  it('renders English and Nepali messages with required placeholders', () => {
    const params = {
      name: 'Ram Bahadur Thapa',
      policyNumber: 'LICN-554433',
      period: 'Poush 2083',
      dueDate: 'Poush 15, 2083 BS',
      amount: 'Rs. 15,000',
      agentName: 'Suman Shrestha',
    };

    const en = renderWhatsAppMessage(params, 'en');
    expect(en).toContain('Ram Bahadur Thapa');
    expect(en).toContain('LICN-554433');
    expect(en).toContain('Poush 2083');
    expect(en).toContain('Rs. 15,000');
    expect(en).toContain('Suman Shrestha');

    const ne = renderWhatsAppMessage(params, 'ne');
    expect(ne).toContain('नमस्ते Ram Bahadur Thapa');
    expect(ne).toContain('LICN-554433');
    expect(ne).toContain('Rs. 15,000');
  });

  it('builds valid wa.me URL with encoded text', () => {
    const url = buildWhatsAppUrl(
      '9801122334',
      {
        name: 'Hari KC',
        policyNumber: 'NL-9901',
        period: 'Dec 2026',
        dueDate: 'Dec 28, 2026',
        amount: 'Rs. 8,500',
      },
      'en'
    );

    expect(url.startsWith('https://wa.me/9779801122334?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('NL-9901');
  });
});
