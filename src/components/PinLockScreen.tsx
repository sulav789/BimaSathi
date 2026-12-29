import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Delete, Trash2, X } from 'lucide-react';
import { verifyPin } from '../services/pin';
import { eraseAllLocalData } from '../services/storage';
import type { Language, PinConfig } from '../types';

interface PinLockScreenProps {
  pin: PinConfig;
  language: Language;
  onUnlock: (detectedLength?: number) => void;
}

const LOCKOUT_STORAGE_KEY = 'bimasaathi-pin-lockout';
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

interface LockoutState {
  attempts: number;
  lockoutUntil: number;
}

function readLockoutState(): LockoutState {
  try {
    const raw = localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return { attempts: 0, lockoutUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    return {
      attempts: typeof parsed.attempts === 'number' ? parsed.attempts : 0,
      lockoutUntil: typeof parsed.lockoutUntil === 'number' ? parsed.lockoutUntil : 0,
    };
  } catch {
    return { attempts: 0, lockoutUntil: 0 };
  }
}

function writeLockoutState(state: LockoutState): void {
  try {
    localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    /* ignore */
  }
}

export function PinLockScreen({ pin, language, onUnlock }: PinLockScreenProps) {
  const isNe = language === 'ne';
  const hasKnownLength = typeof pin.length === 'number' && pin.length >= 4 && pin.length <= 6;
  const maxDigits = hasKnownLength ? pin.length! : 6;

  const [entry, setEntry] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [eraseText, setEraseText] = useState('');
  const [erasing, setErasing] = useState(false);

  const [lockState, setLockState] = useState<LockoutState>(() => readLockoutState());
  const [secondsLeft, setSecondsLeft] = useState(() => {
    const st = readLockoutState();
    return st.lockoutUntil > Date.now() ? Math.ceil((st.lockoutUntil - Date.now()) / 1000) : 0;
  });

  useEffect(() => {
    if (lockState.lockoutUntil <= Date.now()) {
      setSecondsLeft(0);
      return;
    }
    const update = () => {
      const rem = Math.ceil((lockState.lockoutUntil - Date.now()) / 1000);
      if (rem <= 0) {
        setSecondsLeft(0);
        const reset: LockoutState = { attempts: 0, lockoutUntil: 0 };
        setLockState(reset);
        writeLockoutState(reset);
        setError('');
      } else {
        setSecondsLeft(rem);
      }
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [lockState.lockoutUntil]);

  const submitPin = useCallback(
    async (code: string) => {
      if (checking || unlocking || secondsLeft > 0) return;
      if (code.length < 4) {
        setError(isNe ? 'कम्तीमा ४ अंक हाल्नुहोस्।' : 'Enter at least 4 digits.');
        return;
      }
      setChecking(true);
      setError('');
      try {
        const ok = await verifyPin(code, pin.salt, pin.hash);
        if (ok) {
          triggerHaptic(12);
          const reset: LockoutState = { attempts: 0, lockoutUntil: 0 };
          setLockState(reset);
          writeLockoutState(reset);
          setUnlocking(true);
          window.setTimeout(() => {
            onUnlock(hasKnownLength ? undefined : code.length);
          }, 180);
        } else {
          triggerHaptic([18, 28, 18]);
          const nextAttempts = lockState.attempts + 1;
          if (nextAttempts >= MAX_ATTEMPTS) {
            const nextState: LockoutState = {
              attempts: nextAttempts,
              lockoutUntil: Date.now() + LOCKOUT_MS,
            };
            setLockState(nextState);
            writeLockoutState(nextState);
            setError(
              isNe
                ? 'धेरै गलत प्रयास। ३० सेकेन्ड पर्खनुहोस्।'
                : 'Too many wrong attempts. Wait 30 seconds.'
            );
          } else {
            const nextState: LockoutState = { attempts: nextAttempts, lockoutUntil: 0 };
            setLockState(nextState);
            writeLockoutState(nextState);
            const left = MAX_ATTEMPTS - nextAttempts;
            setError(
              isNe
                ? `गलत पिन (${left} प्रयास बाँकी)।`
                : `Incorrect PIN (${left} ${left === 1 ? 'try' : 'tries'} left).`
            );
          }
          setShaking(true);
          window.setTimeout(() => setShaking(false), 320);
          setEntry('');
        }
      } finally {
        setChecking(false);
      }
    },
    [checking, unlocking, secondsLeft, isNe, pin.salt, pin.hash, onUnlock, hasKnownLength, lockState.attempts]
  );

  const pressDigit = useCallback(
    (d: string) => {
      if (checking || unlocking || secondsLeft > 0 || entry.length >= maxDigits) return;
      triggerHaptic(10);
      setError('');
      const next = entry + d;
      setEntry(next);
      if (hasKnownLength && next.length === maxDigits) {
        void submitPin(next);
      }
    },
    [checking, unlocking, secondsLeft, entry, maxDigits, hasKnownLength, submitPin]
  );

  const pressBackspace = useCallback(() => {
    if (checking || unlocking || secondsLeft > 0 || entry.length === 0) return;
    triggerHaptic(8);
    setEntry((prev) => prev.slice(0, -1));
  }, [checking, unlocking, secondsLeft, entry.length]);

  // Accept physical keyboard on web when Forgot sheet is closed
  useEffect(() => {
    if (forgotOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        pressDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        pressBackspace();
      } else if (e.key === 'Enter' && entry.length >= 4) {
        e.preventDefault();
        void submitPin(entry);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [forgotOpen, pressDigit, pressBackspace, entry, submitPin]);

  const handleEraseAll = async () => {
    if (eraseText.trim().toUpperCase() !== 'ERASE' || erasing) return;
    setErasing(true);
    try {
      await eraseAllLocalData();
      localStorage.clear();
      sessionStorage.clear();
      window.location.reload();
    } finally {
      setErasing(false);
    }
  };

  return (
    <div className={`pin-fullscreen ${unlocking ? 'is-unlocking' : ''}`}>
      <div className="pin-stage">
        <div className="pin-hero">
          {/* Original inline SVG lock illustration: dark body with champagne gold keyhole */}
          <svg
            width="54"
            height="54"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
            className="pin-lock-svg"
          >
            <path
              d="M20 27V20C20 13.3726 25.3726 8 32 8C38.6274 8 44 13.3726 44 20V27"
              stroke="var(--primary)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <rect
              x="12"
              y="26"
              width="40"
              height="30"
              rx="10"
              fill="#17251E"
              stroke="#2A3B32"
              strokeWidth="2"
            />
            <circle cx="32" cy="39" r="4.2" fill="#D6B879" />
            <path
              d="M30.2 41.5L29.2 48.5H34.8L33.8 41.5H30.2Z"
              fill="#D6B879"
            />
          </svg>

          <h1 className="pin-title">
            {isNe ? 'बीमासाथी लक छ' : 'Enter your PIN'}
          </h1>
          <p className="pin-subtitle">
            {secondsLeft > 0
              ? isNe
                ? `पुनः प्रयास गर्न ${secondsLeft} सेकेन्ड पर्खनुहोस्`
                : `Locked for ${secondsLeft}s after 5 wrong attempts`
              : isNe
                ? 'ग्राहक विवरण खोल्न पिन थिच्नुहोस्'
                : 'Unlock your offline BimaSaathi workspace'}
          </p>

          <div
            className={`pin-dots ${shaking ? 'is-shaking' : ''}`}
            aria-label={`${entry.length} of ${maxDigits} digits entered`}
          >
            {Array.from({ length: maxDigits }).map((_, idx) => (
              <span
                key={idx}
                className={`pin-dot ${idx < entry.length ? 'filled' : ''}`}
              />
            ))}
          </div>

          <div className="pin-error-slot" role="status" aria-live="polite">
            {error && <span className="form-error">{error}</span>}
          </div>
        </div>

        <div className="pin-keypad" role="group" aria-label="PIN keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              className="pin-key"
              disabled={secondsLeft > 0 || checking}
              onClick={() => pressDigit(digit)}
            >
              {digit}
            </button>
          ))}

          {!hasKnownLength ? (
            <button
              type="button"
              className="pin-key is-action"
              disabled={secondsLeft > 0 || checking || entry.length < 4}
              onClick={() => void submitPin(entry)}
              aria-label="OK"
            >
              <Check size={22} aria-hidden="true" />
            </button>
          ) : (
            <div className="pin-key-spacer" aria-hidden="true" />
          )}

          <button
            type="button"
            className="pin-key"
            disabled={secondsLeft > 0 || checking}
            onClick={() => pressDigit('0')}
          >
            0
          </button>

          <button
            type="button"
            className="pin-key is-action"
            disabled={secondsLeft > 0 || checking || entry.length === 0}
            onClick={pressBackspace}
            aria-label="Backspace"
          >
            <Delete size={22} aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          className="link-btn pin-forgot-btn"
          onClick={() => {
            setEraseText('');
            setForgotOpen(true);
          }}
        >
          {isNe ? 'पिन बिर्सनुभयो?' : 'Forgot PIN?'}
        </button>
      </div>

      {forgotOpen && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true" onClick={() => setForgotOpen(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" aria-hidden="true" />
            <div className="modal-header" style={{ paddingBottom: 10 }}>
              <h2 className="modal-title">{isNe ? 'पिन सहायता र डाटा रिसेट' : 'Forgot PIN?'}</h2>
              <button
                type="button"
                className="chip-btn"
                onClick={() => setForgotOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="alert-box">
              <AlertTriangle size={18} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                {isNe
                  ? 'बीमासाथीमा कुनै सर्भर छैन, त्यसैले पिन रिसेट वा पुन: प्राप्त गर्न सकिँदैन। यदि तपाईंले पिन बिर्सनुभयो भने, स्थानीय डाटा मेटाएर पहिले निर्यात गरिएको ब्याकअप JSON बाट मात्र पुनर्स्थापना गर्न सकिन्छ।'
                  : 'Your PIN cannot be recovered because BimaSaathi stores everything offline with no server. You can only restore records from an exported backup JSON after erasing local data.'}
              </span>
            </div>

            <div className="divider" />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="form-label" style={{ color: 'var(--status-overdue)' }}>
                {isNe
                  ? 'सबै स्थानीय डाटा मेटाउन तल ERASE टाइप गर्नुहोस्:'
                  : 'To erase all local data and reset the app, type ERASE below:'}
              </span>
              <input
                type="text"
                className="input"
                value={eraseText}
                onChange={(e) => setEraseText(e.target.value)}
                placeholder="ERASE"
                autoComplete="off"
              />
              <button
                type="button"
                className="btn btn-danger"
                disabled={eraseText.trim().toUpperCase() !== 'ERASE' || erasing}
                onClick={() => void handleEraseAll()}
              >
                <Trash2 size={16} aria-hidden="true" />
                <span>
                  {erasing
                    ? '...'
                    : isNe
                      ? 'सबै डाटा मेटाउनुहोस्'
                      : 'Erase All Local Data'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
