import { useMemo, useState } from 'react';
import { AlertTriangle, FileText, MessageCircle, Plus, Trash2, Settings as SettingsIcon } from 'lucide-react';
import type { CalculatorRate, Settings } from '../types';
import { calculateEstimate, type RiderInput } from '../services/calculator';
import { printQuote } from '../services/exports';
import { formatCurrency, t } from '../services/i18n';

interface CalculatorScreenProps {
  rates: CalculatorRate[];
  settings: Settings;
  onGoToSettings: () => void;
}

export function CalculatorScreen({ rates, settings, onGoToSettings }: CalculatorScreenProps) {
  const { language, currencySymbol, dateFormat } = settings;
  const isNe = language === 'ne';

  const [selectedRateId, setSelectedRateId] = useState<string>(rates[0]?.id ?? '');
  const [age, setAge] = useState('30');
  const [termYears, setTermYears] = useState('15');
  const [sumAssured, setSumAssured] = useState('1000000');
  const [completedYears, setCompletedYears] = useState('3');
  const [lateDays, setLateDays] = useState('0');
  const [riders, setRiders] = useState<RiderInput[]>([]);

  const selectedRate = useMemo(
    () => rates.find((r) => r.id === selectedRateId) ?? rates[0] ?? null,
    [rates, selectedRateId]
  );

  const estimate = useMemo(
    () =>
      calculateEstimate({
        rate: selectedRate,
        age: Math.max(0, Number(age) || 0),
        termYears: Math.max(1, Number(termYears) || 1),
        sumAssured: Math.max(0, Number(sumAssured) || 0),
        completedYearsForEstimate: Math.max(0, Number(completedYears) || 0),
        lateDays: Math.max(0, Number(lateDays) || 0),
        riders,
      }),
    [selectedRate, age, termYears, sumAssured, completedYears, lateDays, riders]
  );

  const formatOrNotSet = (val: number | null) =>
    val === null ? (
      <span className="kpi-meta" style={{ fontWeight: 700 }}>
        {t(language, 'rateNotSet')}
      </span>
    ) : (
      <span className="tabular-nums">{formatCurrency(val, currencySymbol)}</span>
    );

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t(language, 'navCalculator')}</h1>
          <div className="page-subtitle">
            <span>
              {isNe
                ? 'सबै नतिजाहरू अभिकर्ताले राखेको दरमा आधारित अनुमान मात्र हुन्।'
                : 'All results are estimates based strictly on rates you enter.'}
            </span>
          </div>
        </div>
        {estimate.rateAvailable && estimate.premiums && selectedRate && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a
              className="btn btn-whatsapp btn-sm"
              href={`https://wa.me/?text=${encodeURIComponent(
                `${selectedRate.planName} (${age} yrs / ${termYears} yrs, SA ${formatCurrency(Number(sumAssured) || 0, currencySymbol)})\n` +
                  `Yearly: ${formatCurrency(estimate.premiums.yearly, currencySymbol)}\n` +
                  `Half-Yearly: ${estimate.premiums.halfYearly != null ? formatCurrency(estimate.premiums.halfYearly, currencySymbol) : t(language, 'rateNotSet')}\n` +
                  `Quarterly: ${estimate.premiums.quarterly != null ? formatCurrency(estimate.premiums.quarterly, currencySymbol) : t(language, 'rateNotSet')}\n` +
                  `Monthly: ${estimate.premiums.monthly != null ? formatCurrency(estimate.premiums.monthly, currencySymbol) : t(language, 'rateNotSet')}\n` +
                  `Maturity Est.: ${estimate.maturityEstimate.totalMaturity != null ? formatCurrency(estimate.maturityEstimate.totalMaturity, currencySymbol) : t(language, 'rateNotSet')}\n` +
                  `(Estimate only — subject to official company quotation)`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={16} />
              {t(language, 'whatsapp')}
            </a>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                printQuote(
                  {
                    planName: selectedRate.planName,
                    companyName: selectedRate.companyName,
                    age: Number(age) || 0,
                    termYears: Number(termYears) || 0,
                    sumAssured: Number(sumAssured) || 0,
                    monthly: estimate.premiums!.monthly,
                    quarterly: estimate.premiums!.quarterly,
                    halfYearly: estimate.premiums!.halfYearly,
                    yearly: estimate.premiums!.yearly,
                    maturityTotal: estimate.maturityEstimate.totalMaturity,
                    surrenderEstimate: estimate.surrenderEstimate,
                    loanEstimate: estimate.loanEstimate,
                    lateFeeEstimate: estimate.lateFeeEstimate,
                  },
                  currencySymbol,
                  language,
                  dateFormat,
                  settings.agentName
                )
              }
            >
              <FileText size={16} />
              {isNe ? 'कोटेशन PDF / प्रिन्ट' : 'Print / Share Quote'}
            </button>
          </div>
        )}
      </div>

      {rates.length === 0 && (
        <div className="alert-box">
          <AlertTriangle size={18} color="var(--accent)" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <strong>{t(language, 'rateNotSet')}</strong>
            <div className="kpi-meta" style={{ marginTop: 4 }}>
              {isNe
                ? 'बीमासाथीले कुनै काल्पनिक बीमा दर राख्दैन। कृपया सेटिङमा गएर आफ्नो कम्पनीको दर तालिका प्रविष्ट गर्नुहोस्।'
                : 'BimaSaathi never invents insurance rates. Enter your company tabular, bonus, loan, surrender, and late fee rates in Backup & Settings first.'}
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ marginTop: 10 }}
              onClick={onGoToSettings}
            >
              <SettingsIcon size={15} />
              {isNe ? 'सेटिङमा दर थप्नुहोस्' : 'Add Rates in Settings'}
            </button>
          </div>
        </div>
      )}

      <section className="bento-grid">
        <article className="card">
          <h2 className="section-title" style={{ marginBottom: 14 }}>
            {isNe ? 'विवरण प्रविष्ट गर्नुहोस्' : 'Quote Parameters'}
          </h2>
          <div className="form-grid cols-2">
            <label className="form-field" style={{ gridColumn: '1 / -1' }}>
              <span className="form-label">{isNe ? 'योजना / दर तालिका' : 'Rate Table / Plan'}</span>
              <select
                className="select"
                value={selectedRate?.id ?? ''}
                onChange={(e) => setSelectedRateId(e.target.value)}
                disabled={rates.length === 0}
              >
                {rates.length === 0 ? (
                  <option value="">{t(language, 'rateNotSet')}</option>
                ) : (
                  rates.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.planName} {r.companyName ? `(${r.companyName})` : ''}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="form-field">
              <span className="form-label">{isNe ? 'उमेर (वर्ष)' : 'Age (Years)'}</span>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </label>

            <label className="form-field">
              <span className="form-label">{isNe ? 'अवधि (वर्ष)' : 'Term (Years)'}</span>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                value={termYears}
                onChange={(e) => setTermYears(e.target.value)}
              />
            </label>

            <div className="form-field" style={{ gridColumn: '1 / -1' }}>
              <label className="form-field">
                <span className="form-label">
                  {isNe ? 'बीमांक रकम' : 'Sum Assured'} ({currencySymbol})
                </span>
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  value={sumAssured}
                  onChange={(e) => setSumAssured(e.target.value)}
                />
              </label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                {[
                  ['500000', '5L'],
                  ['1000000', '10L'],
                  ['2500000', '25L'],
                  ['5000000', '50L'],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className="chip-btn"
                    style={
                      sumAssured === val
                        ? {
                            background: 'var(--primary-soft)',
                            borderColor: 'var(--primary)',
                            color: 'var(--primary)',
                          }
                        : undefined
                    }
                    onClick={() => setSumAssured(val)}
                  >
                    {currencySymbol} {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="form-field">
              <span className="form-label">
                {isNe ? 'पूरा वर्ष (सरेन्डर/ऋण)' : 'Completed Years (Surrender/Loan)'}
              </span>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                value={completedYears}
                onChange={(e) => setCompletedYears(e.target.value)}
              />
            </label>

            <label className="form-field">
              <span className="form-label">{isNe ? 'ढिला दिन (विलम्ब शुल्क)' : 'Late Days'}</span>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                value={lateDays}
                onChange={(e) => setLateDays(e.target.value)}
              />
            </label>
          </div>

          <div className="divider" style={{ margin: '16px 0' }} />

          <div className="section-head" style={{ marginBottom: 10 }}>
            <span className="form-label">{isNe ? 'राइडरहरू (वैकल्पिक)' : 'Riders (Optional)'}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setRiders((prev) => [
                  ...prev,
                  { id: `rid-${Date.now()}`, name: 'ADB / PWB', annualPremium: 0 },
                ])
              }
            >
              <Plus size={14} />
              Add Rider
            </button>
          </div>

          {riders.map((rider, idx) => (
            <div key={rider.id} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                className="input"
                style={{ flex: 1.4 }}
                value={rider.name}
                onChange={(e) =>
                  setRiders((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r))
                  )
                }
                placeholder="Rider name"
              />
              <input
                className="input"
                style={{ flex: 1 }}
                type="number"
                inputMode="decimal"
                value={rider.annualPremium}
                onChange={(e) =>
                  setRiders((prev) =>
                    prev.map((r, i) =>
                      i === idx ? { ...r, annualPremium: Number(e.target.value) || 0 } : r
                    )
                  )
                }
                placeholder="Annual"
              />
              <button
                type="button"
                className="btn btn-secondary btn-icon"
                onClick={() => setRiders((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Trash2 size={15} color="var(--status-overdue)" />
              </button>
            </div>
          ))}
        </article>

        <article className="quote-sheet">
          <div className="quote-sheet-head">
            <div>
              <div className="overview-eyebrow">
                {isNe ? 'वार्षिक किस्ता अनुमान' : 'Annual Premium Estimate'}
              </div>
              <div className="tabular-nums" style={{ fontSize: '1.95rem', fontWeight: 700, letterSpacing: '-0.025em', marginTop: 4, color: 'var(--primary)' }}>
                {formatOrNotSet(estimate.premiums?.yearly ?? null)}
              </div>
              <div className="kpi-meta" style={{ marginTop: 4 }}>
                {selectedRate ? selectedRate.planName : t(language, 'rateNotSet')} · {age}y / {termYears}y
              </div>
            </div>
            <span className="preview-chip">{isNe ? 'अनुमान मात्र' : 'ESTIMATE ONLY'}</span>
          </div>

          <div className="quote-sheet-body">
            <div className="calc-freq-grid">
              <div className="calc-freq-cell">
                <div className="meta-label">Monthly</div>
                <div className="meta-value">
                  {formatOrNotSet(estimate.premiums?.monthly ?? null)}
                </div>
              </div>
              <div className="calc-freq-cell">
                <div className="meta-label">Quarterly</div>
                <div className="meta-value">
                  {formatOrNotSet(estimate.premiums?.quarterly ?? null)}
                </div>
              </div>
              <div className="calc-freq-cell">
                <div className="meta-label">Half-Yearly</div>
                <div className="meta-value">
                  {formatOrNotSet(estimate.premiums?.halfYearly ?? null)}
                </div>
              </div>
            </div>

            {estimate.maturityEstimate.totalMaturity != null &&
              estimate.maturityEstimate.totalMaturity > 0 && (
                <div>
                  <div className="kpi-meta" style={{ marginBottom: 6 }}>
                    {isNe ? 'परिपक्वता संरचना (बीमांक + बोनस)' : 'Maturity Composition (Sum Assured + Bonus)'}
                  </div>
                  <div className="mix-bar">
                    <div
                      className="mix-seg collected"
                      style={{
                        width: `${Math.round(
                          ((Number(sumAssured) || 0) / estimate.maturityEstimate.totalMaturity) * 100
                        )}%`,
                      }}
                    />
                    <div
                      className="mix-seg soon"
                      style={{
                        width: `${Math.round(
                          ((estimate.maturityEstimate.estimatedBonus ?? 0) /
                            estimate.maturityEstimate.totalMaturity) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

            <div className="ledger-list">
              <div className="ledger-row">
                <span className="kpi-meta">{isNe ? 'अनुमानित परिपक्वता' : 'Maturity Estimate'}</span>
                <strong>{formatOrNotSet(estimate.maturityEstimate.totalMaturity)}</strong>
              </div>
              <div className="ledger-row">
                <span className="kpi-meta">{isNe ? 'अनुमानित बोनस' : 'Bonus Estimate'}</span>
                <strong>{formatOrNotSet(estimate.maturityEstimate.estimatedBonus)}</strong>
              </div>
              <div className="ledger-row">
                <span className="kpi-meta">{isNe ? 'अनुमानित सरेन्डर' : 'Surrender Estimate'}</span>
                <strong>{formatOrNotSet(estimate.surrenderEstimate)}</strong>
              </div>
              <div className="ledger-row">
                <span className="kpi-meta">{isNe ? 'अनुमानित ऋण' : 'Loan Estimate'}</span>
                <strong>{formatOrNotSet(estimate.loanEstimate)}</strong>
              </div>
              <div className="ledger-row">
                <span className="kpi-meta">{isNe ? 'अनुमानित विलम्ब शुल्क' : 'Late Fee Estimate'}</span>
                <strong>{formatOrNotSet(estimate.lateFeeEstimate)}</strong>
              </div>
            </div>

            {!estimate.rateAvailable && rates.length > 0 && (
              <div className="alert-box">
                <span>
                  {isNe
                    ? `उमेर ${age} / अवधि ${termYears} को लागि दर भेटिएन। सेटिङमा "${age}-${termYears}" वा "${termYears}" कुञ्जी थप्नुहोस्।`
                    : `No tabular rate found for age ${age} / term ${termYears}. Add key "${age}-${termYears}" or "${termYears}" in Settings.`}
                </span>
              </div>
            )}
          </div>
        </article>
      </section>
    </>
  );
}
