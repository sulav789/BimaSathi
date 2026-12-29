import { useState } from 'react';
import { Check, Edit3, Plus, Target as TargetIcon, Trash2, X } from 'lucide-react';
import type { Payment, Policy, Settings, Target } from '../types';
import { getTodayAD } from '../services/dueDates';
import { formatCurrency, t } from '../services/i18n';
import { ModalPortal } from '../components/ModalPortal';

interface TargetsScreenProps {
  targets: Target[];
  policies: Policy[];
  payments: Payment[];
  settings: Settings;
  onSaveTarget: (
    target: Omit<Target, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
  ) => Promise<Target>;
  onDeleteTarget: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function TargetsScreen({
  targets,
  policies,
  payments,
  settings,
  onSaveTarget,
  onDeleteTarget,
  onNotify,
}: TargetsScreenProps) {
  const { language, currencySymbol } = settings;
  const isNe = language === 'ne';

  const currentMonth = getTodayAD().slice(0, 7);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    id: undefined as string | undefined,
    title: '',
    periodType: 'single_month' as 'single_month' | 'range',
    startMonth: currentMonth,
    endMonth: currentMonth,
    policyCountTarget: '5',
    premiumTarget: '200000',
    commissionTarget: '',
    renewalPremiumTarget: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const endMonth = form.periodType === 'single_month' ? form.startMonth : form.endMonth;
    await onSaveTarget({
      id: form.id,
      title: form.title.trim() || `${form.startMonth}${endMonth !== form.startMonth ? ` → ${endMonth}` : ''}`,
      periodType: form.periodType,
      startMonth: form.startMonth,
      endMonth,
      policyCountTarget: Math.max(0, Number(form.policyCountTarget) || 0),
      premiumTarget: Math.max(0, Number(form.premiumTarget) || 0),
      commissionTarget: form.commissionTarget ? Number(form.commissionTarget) : undefined,
      renewalPremiumTarget: form.renewalPremiumTarget
        ? Number(form.renewalPremiumTarget)
        : undefined,
    });
    setShowModal(false);
    onNotify(isNe ? 'लक्ष्य सुरक्षित भयो।' : 'Target saved.');
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t(language, 'navTargets')}</h1>
          <div className="page-subtitle">
            {isNe
              ? 'एक महिना वा निश्चित अवधिका लागि लक्ष्य तय गर्नुहोस्।'
              : 'Track monthly or date-range policy and premium goals.'}
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            setForm({
              id: undefined,
              title: '',
              periodType: 'single_month',
              startMonth: currentMonth,
              endMonth: currentMonth,
              policyCountTarget: '5',
              premiumTarget: '200000',
              commissionTarget: '',
              renewalPremiumTarget: '',
            });
            setShowModal(true);
          }}
        >
          <Plus size={16} />
          {isNe ? 'लक्ष्य थप्नुहोस्' : 'Add Target'}
        </button>
      </div>

      {targets.length === 0 ? (
        <div className="card empty-state">
          <p style={{ margin: '0 0 12px' }}>
            {isNe ? 'अहिलेसम्म कुनै लक्ष्य सेट गरिएको छैन।' : 'No targets set yet.'}
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
            <Plus size={16} />
            {isNe ? 'पहिलो लक्ष्य बनाउनुहोस्' : 'Create First Target'}
          </button>
        </div>
      ) : (
        <div className="targets-grid">
          {targets.map((tgt) => {
            const start = tgt.startMonth;
            const end = tgt.endMonth;
            const matchingPayments = payments.filter((p) => {
              const ym = p.paidDate.slice(0, 7);
              return ym >= start && ym <= end;
            });
            const collected = matchingPayments.reduce((s, p) => s + p.totalPaid, 0);
            const renewalCollected = matchingPayments
              .filter((p) => p.installmentNumber > 1)
              .reduce((s, p) => s + p.totalPaid, 0);
            const newPoliciesCount = policies.filter((p) => {
              const ym = p.startDate.slice(0, 7);
              return ym >= start && ym <= end;
            }).length;

            const premiumPct =
              tgt.premiumTarget > 0 ? Math.min(100, Math.round((collected / tgt.premiumTarget) * 100)) : 0;
            const policyPct =
              tgt.policyCountTarget > 0
                ? Math.min(100, Math.round((newPoliciesCount / tgt.policyCountTarget) * 100))
                : 0;

            const remaining = Math.max(0, tgt.premiumTarget - collected);

            return (
              <article key={tgt.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="section-head" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <TargetIcon size={18} color="var(--accent)" />
                    <div>
                      <div className="due-client">{tgt.title}</div>
                      <div className="kpi-meta">
                        {tgt.startMonth}
                        {tgt.endMonth !== tgt.startMonth ? ` → ${tgt.endMonth}` : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-icon"
                      aria-label="Edit target"
                      onClick={() => {
                        setForm({
                          id: tgt.id,
                          title: tgt.title,
                          periodType: tgt.periodType,
                          startMonth: tgt.startMonth,
                          endMonth: tgt.endMonth,
                          policyCountTarget: String(tgt.policyCountTarget),
                          premiumTarget: String(tgt.premiumTarget),
                          commissionTarget: tgt.commissionTarget != null ? String(tgt.commissionTarget) : '',
                          renewalPremiumTarget:
                            tgt.renewalPremiumTarget != null ? String(tgt.renewalPremiumTarget) : '',
                        });
                        setShowModal(true);
                      }}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-icon"
                      aria-label="Delete target"
                      onClick={() => void onDeleteTarget(tgt.id)}
                    >
                      <Trash2 size={15} color="var(--status-overdue)" />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div className="kpi-meta">{isNe ? 'संकलित प्रिमियम' : 'Premium Collected'}</div>
                    <div className="tabular-nums" style={{ fontSize: '1.4rem', fontWeight: 700, marginTop: 2 }}>
                      {formatCurrency(collected, currencySymbol)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="pill-info tabular-nums">{premiumPct}% {t(language, 'ofTarget')}</span>
                    <div className="kpi-meta tabular-nums" style={{ marginTop: 4 }}>
                      {remaining > 0
                        ? `${formatCurrency(remaining, currencySymbol)} ${isNe ? 'बाँकी' : 'remaining'}`
                        : isNe ? 'लक्ष्य पूरा!' : 'Target met'}
                    </div>
                  </div>
                </div>

                <div className="target-block" style={{ marginTop: 0 }}>
                  <div className="target-row">
                    <span className="kpi-meta">{isNe ? 'प्रिमियम लक्ष्य' : 'Premium Goal'}</span>
                    <strong className="tabular-nums">
                      {formatCurrency(collected, currencySymbol)} / {formatCurrency(tgt.premiumTarget, currencySymbol)}
                    </strong>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill amber" style={{ width: `${premiumPct}%` }} />
                  </div>
                </div>

                <div className="target-block" style={{ marginTop: 0 }}>
                  <div className="target-row">
                    <span className="kpi-meta">{isNe ? 'नयाँ पोलिसी' : 'New Policies'}</span>
                    <strong className="tabular-nums">
                      {newPoliciesCount} / {tgt.policyCountTarget} ({policyPct}%)
                    </strong>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${policyPct}%` }} />
                  </div>
                </div>

                {(tgt.renewalPremiumTarget != null || tgt.commissionTarget != null) && (
                  <div className="due-meta-grid" style={{ marginTop: 12 }}>
                    {tgt.renewalPremiumTarget != null && (
                      <div>
                        <div className="meta-label">Renewal Split</div>
                        <div className="meta-value tabular-nums">
                          {formatCurrency(renewalCollected, currencySymbol)} /{' '}
                          {formatCurrency(tgt.renewalPremiumTarget, currencySymbol)}
                        </div>
                      </div>
                    )}
                    {tgt.commissionTarget != null && (
                      <div>
                        <div className="meta-label">Commission Target</div>
                        <div className="meta-value tabular-nums">
                          {formatCurrency(tgt.commissionTarget, currencySymbol)}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ModalPortal open={showModal} onClose={() => setShowModal(false)}>
        {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <form className="modal-sheet" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
            <div className="modal-header">
              <h2 className="modal-title">{isNe ? 'नयाँ लक्ष्य' : 'New Target'}</h2>
              <button type="button" className="chip-btn" onClick={() => setShowModal(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
            <div className="form-grid cols-2">
              <label className="form-field" style={{ gridColumn: '1 / -1' }}>
                <span className="form-label">Title</span>
                <input
                  className="input"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Poush 2083 Target"
                />
              </label>
              <label className="form-field">
                <span className="form-label">Period Type</span>
                <select
                  className="select"
                  value={form.periodType}
                  onChange={(e) =>
                    setForm({ ...form, periodType: e.target.value as 'single_month' | 'range' })
                  }
                >
                  <option value="single_month">Single Month</option>
                  <option value="range">Month Range</option>
                </select>
              </label>
              <label className="form-field">
                <span className="form-label">Start Month</span>
                <input
                  className="input"
                  type="month"
                  value={form.startMonth}
                  onChange={(e) => setForm({ ...form, startMonth: e.target.value })}
                  required
                />
              </label>
              {form.periodType === 'range' && (
                <label className="form-field">
                  <span className="form-label">End Month</span>
                  <input
                    className="input"
                    type="month"
                    value={form.endMonth}
                    onChange={(e) => setForm({ ...form, endMonth: e.target.value })}
                    required
                  />
                </label>
              )}
              <label className="form-field">
                <span className="form-label">Policy Count Target</span>
                <input
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={form.policyCountTarget}
                  onChange={(e) => setForm({ ...form, policyCountTarget: e.target.value })}
                />
              </label>
              <label className="form-field">
                <span className="form-label">Premium Target ({currencySymbol})</span>
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={form.premiumTarget}
                  onChange={(e) => setForm({ ...form, premiumTarget: e.target.value })}
                />
              </label>
              <label className="form-field">
                <span className="form-label">Renewal Target (optional)</span>
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={form.renewalPremiumTarget}
                  onChange={(e) => setForm({ ...form, renewalPremiumTarget: e.target.value })}
                />
              </label>
              <label className="form-field">
                <span className="form-label">Commission Target (optional)</span>
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={form.commissionTarget}
                  onChange={(e) => setForm({ ...form, commissionTarget: e.target.value })}
                />
              </label>
            </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                <Check size={16} />
                Save Target
              </button>
            </div>
          </form>
        </div>
        )}
      </ModalPortal>
    </>
  );
}
