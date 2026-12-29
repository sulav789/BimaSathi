import { useState } from 'react';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import bimaSaathiLogo from '../assets/bimasaathi-logo.png';
import { getTodayAD } from '../services/dueDates';
import type { Client, Language, Settings, Target } from '../types';

interface WelcomeFlowProps {
  settings: Settings;
  onUpdateSettings: (patch: Partial<Settings>) => Promise<Settings>;
  onSaveTarget: (
    target: Omit<Target, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
  ) => Promise<Target>;
  onSaveClient: (
    client: Omit<Client, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
  ) => Promise<Client>;
  onDone: () => void;
}

export function WelcomeFlow({
  settings,
  onUpdateSettings,
  onSaveTarget,
  onSaveClient,
  onDone,
}: WelcomeFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [language, setLanguage] = useState<Language>(settings.language);
  const [agentName, setAgentName] = useState(settings.agentName);
  const [premiumTarget, setPremiumTarget] = useState('200000');
  const [policyTarget, setPolicyTarget] = useState('5');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const isNe = language === 'ne';

  const handleFinish = async () => {
    setSaving(true);
    try {
      await onUpdateSettings({
        language,
        agentName: agentName.trim(),
      });
      const ym = getTodayAD().slice(0, 7);
      const pTarget = Math.max(0, Number(premiumTarget) || 0);
      const cTarget = Math.max(0, Number(policyTarget) || 0);
      if (pTarget > 0 || cTarget > 0) {
        await onSaveTarget({
          title: ym,
          periodType: 'single_month',
          startMonth: ym,
          endMonth: ym,
          policyCountTarget: cTarget,
          premiumTarget: pTarget,
        });
      }
      if (clientName.trim() && clientPhone.replace(/\D/g, '').length >= 7) {
        await onSaveClient({
          fullName: clientName.trim(),
          phone: clientPhone.trim(),
        });
      }
      onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pin-fullscreen">
      <div className="card" style={{ width: '100%', maxWidth: 440, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={bimaSaathiLogo} alt="BimaSaathi" style={{ width: 34, height: 34, objectFit: 'contain' }} />
            <strong style={{ fontSize: '1.05rem' }}>{isNe ? 'बीमासाथीमा स्वागत छ' : 'Welcome to BimaSaathi'}</strong>
          </div>
          <button type="button" className="link-btn" onClick={onDone}>
            {isNe ? 'छोड्नुहोस्' : 'Skip'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              style={{
                flex: 1,
                height: 4,
                borderRadius: 99,
                background: step >= n ? 'var(--primary)' : 'var(--border)',
              }}
            />
          ))}
        </div>

        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div className="section-title" style={{ marginBottom: 4 }}>
                <Sparkles size={16} color="var(--accent)" />
                {isNe ? 'भाषा र परिचय' : 'Language & Profile'}
              </div>
              <div className="kpi-meta">
                {isNe ? 'आफ्नो मनपर्ने भाषा र नाम राख्नुहोस्।' : 'Choose your language and enter your name.'}
              </div>
            </div>

            <div className="tabs">
              <button
                type="button"
                className={`tab-btn ${language === 'en' ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setLanguage('en')}
              >
                English
              </button>
              <button
                type="button"
                className={`tab-btn ${language === 'ne' ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setLanguage('ne')}
              >
                नेपाली
              </button>
            </div>

            <label className="form-field">
              <span className="form-label">{isNe ? 'तपाईंको नाम' : 'Your Name'}</span>
              <input
                className="input"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                placeholder={isNe ? 'जस्तै: सुमन थापा' : 'e.g. Suman Thapa'}
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary" onClick={() => setStep(2)}>
                <span>{isNe ? 'अर्को' : 'Next'}</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div className="section-title" style={{ marginBottom: 4 }}>
                {isNe ? 'यो महिनाको लक्ष्य' : 'Monthly Target'}
              </div>
              <div className="kpi-meta">
                {isNe ? 'पछी सेटिङबाट परिवर्तन गर्न सकिन्छ।' : 'You can adjust this anytime in Targets.'}
              </div>
            </div>

            <label className="form-field">
              <span className="form-label">
                {isNe ? 'मासिक प्रिमियम लक्ष्य' : 'Monthly Premium Target'} ({settings.currencySymbol})
              </span>
              <input
                className="input"
                type="number"
                inputMode="decimal"
                value={premiumTarget}
                onChange={(e) => setPremiumTarget(e.target.value)}
              />
            </label>

            <label className="form-field">
              <span className="form-label">{isNe ? 'पोलिसी संख्या लक्ष्य' : 'Policy Count Target'}</span>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                value={policyTarget}
                onChange={(e) => setPolicyTarget(e.target.value)}
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
                {isNe ? 'पछाडि' : 'Back'}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setStep(3)}>
                <span>{isNe ? 'अर्को' : 'Next'}</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div className="section-title" style={{ marginBottom: 4 }}>
                {isNe ? 'पहिलो ग्राहक (वैकल्पिक)' : 'First Client (Optional)'}
              </div>
              <div className="kpi-meta">
                {isNe ? 'अहिले थप्नुहोस् वा खाली छोडेर सुरु गर्नुहोस्।' : 'Add your first client now or finish right away.'}
              </div>
            </div>

            <label className="form-field">
              <span className="form-label">{isNe ? 'ग्राहकको नाम' : 'Client Full Name'}</span>
              <input
                className="input"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder={isNe ? 'जस्तै: सीता शर्मा' : 'e.g. Sita Sharma'}
              />
            </label>

            <label className="form-field">
              <span className="form-label">{isNe ? 'फोन नम्बर' : 'Phone Number'}</span>
              <input
                className="input"
                type="tel"
                inputMode="tel"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="9841XXXXXX"
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setStep(2)}>
                {isNe ? 'पछाडि' : 'Back'}
              </button>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void handleFinish()}>
                <Check size={16} />
                <span>{saving ? '...' : isNe ? 'सुरु गर्नुहोस्' : 'Finish'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
