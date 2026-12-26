import { useState } from 'react';
import { Lock, AlertTriangle } from 'lucide-react';
import bimaSaathiLogo from '../assets/bimasaathi-logo.png';
import { verifyPin } from '../services/pin';
import type { Language, PinConfig } from '../types';

interface PinLockScreenProps {
  pin: PinConfig;
  language: Language;
  onUnlock: () => void;
}

export function PinLockScreen({ pin, language, onUnlock }: PinLockScreenProps) {
  const [entry, setEntry] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (entry.length < 4) {
      setError(language === 'ne' ? 'कृपया ४-६ अंकको पिन प्रविष्ट गर्नुहोस्।' : 'Enter your 4–6 digit PIN.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const ok = await verifyPin(entry, pin.salt, pin.hash);
      if (ok) {
        onUnlock();
      } else {
        setError(language === 'ne' ? 'गलत पिन। फेरि प्रयास गर्नुहोस्।' : 'Incorrect PIN. Try again.');
        setEntry('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        background: 'var(--bg)',
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="card"
        style={{ width: '100%', maxWidth: 360, textAlign: 'center', padding: 28 }}
      >
        <div
          style={{
            width: 68,
            height: 68,
            borderRadius: 18,
            background: '#ffffff',
            border: '1px solid var(--border)',
            margin: '0 auto 14px',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <img src={bimaSaathiLogo} alt="BimaSaathi" style={{ width: 54, height: 54, objectFit: 'contain' }} />
        </div>
        <h1 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--text)' }}>
          {language === 'ne' ? 'बीमासाथी लक गरिएको छ' : 'BimaSaathi is Locked'}
        </h1>
        <p className="kpi-meta" style={{ marginTop: 6 }}>
          {language === 'ne' ? 'अगाडि बढ्न आफ्नो पिन हाल्नुहोस्।' : 'Enter your PIN to access client records.'}
        </p>

        <div style={{ margin: '20px 0 12px' }}>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={entry}
            onChange={(e) => setEntry(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            className="input"
            style={{
              textAlign: 'center',
              fontSize: '1.5rem',
              letterSpacing: '0.45em',
              fontWeight: 700,
              minHeight: 54,
            }}
            aria-label="Enter PIN"
            autoFocus
          />
        </div>

        {error && (
          <div style={{ color: 'var(--status-overdue)', fontSize: '0.84rem', fontWeight: 600, marginBottom: 12 }}>
            {error}
          </div>
        )}

        <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={checking}>
          <Lock size={17} />
          <span>{checking ? '...' : language === 'ne' ? 'अनलक गर्नुहोस्' : 'Unlock'}</span>
        </button>

        <div
          style={{
            marginTop: 18,
            padding: '10px 12px',
            borderRadius: 10,
            background: 'var(--accent-soft)',
            color: 'var(--text-muted)',
            fontSize: '0.75rem',
            textAlign: 'left',
            display: 'flex',
            gap: 8,
          }}
        >
          <AlertTriangle size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            {language === 'ne'
              ? 'पिन बिर्सेमा रिसेट गर्न सकिँदैन। स्थानीय डाटा केवल सुरक्षित ब्याकअप JSON बाट मात्र पुनर्स्थापना गर्न सकिन्छ।'
              : 'Forgotten PIN cannot be recovered because there is no server. You can only restore data from an exported backup JSON after clearing app storage.'}
          </span>
        </div>
      </form>
    </div>
  );
}
