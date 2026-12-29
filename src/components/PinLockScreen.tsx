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
    <div className="pin-screen">
      <form onSubmit={handleSubmit} className="pin-card">
        <div className="pin-logo">
          <img src={bimaSaathiLogo} alt="BimaSaathi" style={{ width: 42, height: 42, objectFit: 'contain' }} />
        </div>
        <h1 className="page-title" style={{ fontSize: '1.25rem' }}>
          {language === 'ne' ? 'बीमासाथी लक गरिएको छ' : 'BimaSaathi is Locked'}
        </h1>
        <p className="kpi-meta" style={{ marginTop: 6 }}>
          {language === 'ne' ? 'अगाडि बढ्न आफ्नो पिन हाल्नुहोस्।' : 'Enter your PIN to access client records.'}
        </p>

        <div style={{ margin: '18px 0 12px' }}>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={entry}
            onChange={(e) => setEntry(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            className="input pin-input"
            aria-label="Enter PIN"
            autoFocus
          />
        </div>

        {error && (
          <div className="form-error" style={{ marginBottom: 12 }}>
            {error}
          </div>
        )}

        <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={checking}>
          <Lock size={17} />
          <span>{checking ? '...' : language === 'ne' ? 'अनलक गर्नुहोस्' : 'Unlock'}</span>
        </button>

        <div className="alert-box" style={{ marginTop: 18, textAlign: 'left', fontSize: '0.76rem' }}>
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
