import { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  FileText,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Client,
  DueItem,
  Payment,
  PaymentFrequency,
  Policy,
  PolicyStatus,
  Settings,
} from '../types';
import { computeDueDateForOffset, formatDisplayDate, getTodayAD } from '../services/dueDates';
import { printPaymentAcknowledgement } from '../services/exports';
import { formatCurrency, formatPolicyCount, t } from '../services/i18n';
import { buildWhatsAppUrl } from '../services/whatsapp';
import { StatusBadge } from '../components/StatusBadge';
import { ModalPortal } from '../components/ModalPortal';

type SortKey = 'due_date' | 'premium' | 'grace' | 'birthday';

interface ClientsPoliciesScreenProps {
  clients: Client[];
  policies: Policy[];
  payments: Payment[];
  dueItems: DueItem[];
  settings: Settings;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  openAddPolicySignal?: number;
  onSaveClient: (
    client: Omit<Client, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
  ) => Promise<Client>;
  onDeleteClient: (id: string) => Promise<void>;
  onRestoreClient: (id: string) => Promise<void>;
  onSavePolicy: (
    policy: Omit<Policy, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
  ) => Promise<Policy>;
  onDeletePolicy: (id: string) => Promise<void>;
  onRestorePolicy: (id: string) => Promise<void>;
  onMarkPaid: (policy: Policy) => Promise<void>;
  onNotify: (msg: string, undo?: () => void) => void;
}

const CLIENT_DRAFT_KEY = 'bimasaathi-draft-client';
const POLICY_DRAFT_KEY = 'bimasaathi-draft-policy';

function getDaysToNextAnnualEvent(dateAD?: string): number {
  if (!dateAD) return 9999;
  const parts = dateAD.split('-').map(Number);
  if (parts.length !== 3) return 9999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), parts[1] - 1, parts[2]);
  if (next < today) {
    next = new Date(now.getFullYear() + 1, parts[1] - 1, parts[2]);
  }
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

export function ClientsPoliciesScreen({
  clients,
  policies,
  payments,
  dueItems,
  settings,
  searchQuery,
  onSearchChange,
  onSaveClient,
  onDeleteClient,
  onRestoreClient,
  onSavePolicy,
  onDeletePolicy,
  onRestorePolicy,
  onMarkPaid,
  onNotify,
}: ClientsPoliciesScreenProps) {
  const { language, dateFormat, currencySymbol } = settings;
  const isNe = language === 'ne';

  const [sortBy, setSortBy] = useState<SortKey>('grace');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [showClientModal, setShowClientModal] = useState(false);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'client' | 'policy';
    id: string;
    label: string;
  } | null>(null);

  const [clientForm, setClientForm] = useState<{
    id?: string;
    fullName: string;
    fullNameNe: string;
    phone: string;
    email: string;
    address: string;
    dateOfBirth: string;
    occupation: string;
    nomineeName: string;
    nomineeRelation: string;
    notes: string;
  }>(() => {
    try {
      const saved = sessionStorage.getItem(CLIENT_DRAFT_KEY);
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return {
      fullName: '',
      fullNameNe: '',
      phone: '',
      email: '',
      address: '',
      dateOfBirth: '',
      occupation: '',
      nomineeName: '',
      nomineeRelation: '',
      notes: '',
    };
  });

  const [policyForm, setPolicyForm] = useState<{
    id?: string;
    clientId: string;
    policyNumber: string;
    companyName: string;
    planName: string;
    sumAssured: string;
    premiumAmount: string;
    frequency: PaymentFrequency;
    termYears: string;
    startDate: string;
    installmentsPaid: string;
    gracePeriodDays: string;
    status: PolicyStatus;
    notes: string;
  }>(() => {
    try {
      const saved = sessionStorage.getItem(POLICY_DRAFT_KEY);
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return {
      clientId: clients[0]?.id ?? '',
      policyNumber: '',
      companyName: 'Nepal Life',
      planName: '',
      sumAssured: '1000000',
      premiumAmount: '10000',
      frequency: 'yearly',
      termYears: '15',
      startDate: getTodayAD(),
      installmentsPaid: '0',
      gracePeriodDays: String(settings.defaultGracePeriodDays),
      status: 'active',
      notes: '',
    };
  });

  const [formError, setFormError] = useState('');

  const updateClientDraft = (next: typeof clientForm) => {
    setClientForm(next);
    if (!next.id) {
      try {
        sessionStorage.setItem(CLIENT_DRAFT_KEY, JSON.stringify(next));
      } catch { /* ignore */ }
    }
  };

  const updatePolicyDraft = (next: typeof policyForm) => {
    setPolicyForm(next);
    if (!next.id) {
      try {
        sessionStorage.setItem(POLICY_DRAFT_KEY, JSON.stringify(next));
      } catch { /* ignore */ }
    }
  };

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const dueMap = useMemo(() => new Map(dueItems.map((d) => [d.policy.id, d])), [dueItems]);

  const filteredAndSortedPolicies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = policies.filter((p) => {
      if (!q) return true;
      const c = clientMap.get(p.clientId);
      return (
        p.policyNumber.toLowerCase().includes(q) ||
        p.planName.toLowerCase().includes(q) ||
        p.companyName.toLowerCase().includes(q) ||
        (c?.fullName.toLowerCase().includes(q) ?? false) ||
        (c?.fullNameNe?.includes(q) ?? false) ||
        (c?.phone.includes(q) ?? false)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'premium') return b.premiumAmount - a.premiumAmount;
      if (sortBy === 'due_date') return a.nextDueDate.localeCompare(b.nextDueDate);
      if (sortBy === 'birthday') {
        const cA = clientMap.get(a.clientId);
        const cB = clientMap.get(b.clientId);
        const dA = Math.min(
          getDaysToNextAnnualEvent(cA?.dateOfBirth),
          getDaysToNextAnnualEvent(a.startDate)
        );
        const dB = Math.min(
          getDaysToNextAnnualEvent(cB?.dateOfBirth),
          getDaysToNextAnnualEvent(b.startDate)
        );
        return dA - dB;
      }
      // grace urgency
      const dueA = dueMap.get(a.id)?.daysUntilDue ?? 9999;
      const dueB = dueMap.get(b.id)?.daysUntilDue ?? 9999;
      return dueA - dueB;
    });
  }, [policies, searchQuery, sortBy, clientMap, dueMap]);

  const openNewClient = () => {
    setFormError('');
    setShowClientModal(true);
  };

  const openEditClient = (c: Client) => {
    setFormError('');
    setClientForm({
      id: c.id,
      fullName: c.fullName,
      fullNameNe: c.fullNameNe ?? '',
      phone: c.phone,
      email: c.email ?? '',
      address: c.address ?? '',
      dateOfBirth: c.dateOfBirth ?? '',
      occupation: c.occupation ?? '',
      nomineeName: c.nomineeName ?? '',
      nomineeRelation: c.nomineeRelation ?? '',
      notes: c.notes ?? '',
    });
    setShowClientModal(true);
  };

  const openNewPolicy = (preselectClientId?: string) => {
    setFormError('');
    if (preselectClientId) {
      updatePolicyDraft({ ...policyForm, id: undefined, clientId: preselectClientId });
    } else if (!policyForm.clientId && clients[0]) {
      updatePolicyDraft({ ...policyForm, clientId: clients[0].id });
    }
    setShowPolicyModal(true);
  };

  const openEditPolicy = (p: Policy) => {
    setFormError('');
    setPolicyForm({
      id: p.id,
      clientId: p.clientId,
      policyNumber: p.policyNumber,
      companyName: p.companyName,
      planName: p.planName,
      sumAssured: String(p.sumAssured),
      premiumAmount: String(p.premiumAmount),
      frequency: p.frequency,
      termYears: String(p.termYears),
      startDate: p.startDate,
      installmentsPaid: String(p.installmentsPaid),
      gracePeriodDays: String(p.gracePeriodDays ?? settings.defaultGracePeriodDays),
      status: p.status,
      notes: p.notes ?? '',
    });
    setShowPolicyModal(true);
  };

  const handleSubmitClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientForm.fullName.trim()) {
      setFormError(isNe ? 'ग्राहकको पूरा नाम आवश्यक छ।' : 'Client full name is required.');
      return;
    }
    if (clientForm.phone.replace(/\D/g, '').length < 7) {
      setFormError(isNe ? 'मान्य फोन नम्बर राख्नुहोस्।' : 'Please enter a valid phone number.');
      return;
    }

    const saved = await onSaveClient({
      id: clientForm.id,
      fullName: clientForm.fullName.trim(),
      fullNameNe: clientForm.fullNameNe.trim() || undefined,
      phone: clientForm.phone.trim(),
      email: clientForm.email.trim() || undefined,
      address: clientForm.address.trim() || undefined,
      dateOfBirth: clientForm.dateOfBirth || undefined,
      occupation: clientForm.occupation.trim() || undefined,
      nomineeName: clientForm.nomineeName.trim() || undefined,
      nomineeRelation: clientForm.nomineeRelation.trim() || undefined,
      notes: clientForm.notes.trim() || undefined,
    });

    sessionStorage.removeItem(CLIENT_DRAFT_KEY);
    setClientForm({
      fullName: '',
      fullNameNe: '',
      phone: '',
      email: '',
      address: '',
      dateOfBirth: '',
      occupation: '',
      nomineeName: '',
      nomineeRelation: '',
      notes: '',
    });
    setShowClientModal(false);
    setSelectedClientId(saved.id);
    onNotify(isNe ? 'ग्राहक सुरक्षित भयो।' : `Saved client: ${saved.fullName}`);
  };

  const handleSubmitPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyForm.clientId) {
      setFormError(isNe ? 'पहिले ग्राहक छान्नुहोस्।' : 'Please select a client first.');
      return;
    }
    if (!policyForm.policyNumber.trim() || !policyForm.planName.trim()) {
      setFormError(
        isNe ? 'पोलिसी नम्बर र योजनाको नाम आवश्यक छ।' : 'Policy number and plan name are required.'
      );
      return;
    }
    const premium = Number(policyForm.premiumAmount);
    const sumAssured = Number(policyForm.sumAssured);
    const termYears = Number(policyForm.termYears);
    const paidCount = Math.max(0, Math.floor(Number(policyForm.installmentsPaid) || 0));

    if (!premium || premium <= 0 || !sumAssured || sumAssured <= 0 || !termYears || termYears <= 0) {
      setFormError(
        isNe ? 'रकम र अवधि ० भन्दा बढी हुनुपर्छ।' : 'Sum assured, premium, and term must be positive numbers.'
      );
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(policyForm.startDate)) {
      setFormError(
        isNe ? 'कृपया मान्य सुरु मिति छान्नुहोस्।' : 'Please enter a valid start date.'
      );
      return;
    }

    try {
      const nextDueDate = computeDueDateForOffset(
        policyForm.startDate,
        policyForm.frequency,
        paidCount
      );

      const saved = await onSavePolicy({
        id: policyForm.id,
        clientId: policyForm.clientId,
        policyNumber: policyForm.policyNumber.trim(),
        companyName: policyForm.companyName.trim() || 'Life Insurance',
        planName: policyForm.planName.trim(),
        sumAssured,
        premiumAmount: premium,
        frequency: policyForm.frequency,
        termYears,
        startDate: policyForm.startDate,
        nextDueDate,
        installmentsPaid: paidCount,
        gracePeriodDays: Math.max(
          0,
          Number(policyForm.gracePeriodDays) || settings.defaultGracePeriodDays
        ),
        status: policyForm.status,
        riders: [],
        notes: policyForm.notes.trim() || undefined,
      });

      sessionStorage.removeItem(POLICY_DRAFT_KEY);
      setPolicyForm({
        clientId: saved.clientId,
        policyNumber: '',
        companyName: 'Nepal Life',
        planName: '',
        sumAssured: '1000000',
        premiumAmount: '10000',
        frequency: 'yearly',
        termYears: '15',
        startDate: getTodayAD(),
        installmentsPaid: '0',
        gracePeriodDays: String(settings.defaultGracePeriodDays),
        status: 'active',
        notes: '',
      });
      setFormError('');
      setShowPolicyModal(false);
      onNotify(isNe ? 'पोलिसी सुरक्षित भयो।' : `Saved policy: ${saved.policyNumber}`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to save policy. Please check your inputs.'
      );
    }
  };

  const selectedClient = selectedClientId ? clientMap.get(selectedClientId) ?? null : null;
  const selectedClientPolicies = useMemo(
    () => (selectedClient ? policies.filter((p) => p.clientId === selectedClient.id) : []),
    [selectedClient, policies]
  );
  const selectedClientPayments = useMemo(
    () =>
      selectedClient
        ? payments
            .filter((pay) => pay.clientId === selectedClient.id)
            .sort((a, b) => b.paidDate.localeCompare(a.paidDate))
        : [],
    [selectedClient, payments]
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t(language, 'navClients')}</h1>
          <div className="page-subtitle">
            <span>
              {clients.length} {isNe ? 'ग्राहक' : 'clients'} · {formatPolicyCount(policies.length, language)}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={openNewClient}>
            <UserPlus size={16} />
            <span>{isNe ? 'ग्राहक थप्नुहोस्' : 'Add Client'}</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openNewPolicy()}>
            <Plus size={16} />
            <span>{t(language, 'addPolicy')}</span>
          </button>
        </div>
      </div>

      {/* Mobile Search */}
      <div className="mobile-search-bar">
        <Search size={16} className="topbar-search-icon" aria-hidden="true" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t(language, 'searchPlaceholder')}
        />
      </div>

      {/* Sort Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span className="kpi-meta" style={{ fontWeight: 700 }}>
          {isNe ? 'क्रम:' : 'Sort by:'}
        </span>
        {(
          [
            ['grace', isNe ? 'ग्रेस जरुरी' : 'Grace Urgency'],
            ['due_date', isNe ? 'देय मिति' : 'Due Date'],
            ['premium', isNe ? 'किस्ता रकम' : 'Premium'],
            ['birthday', isNe ? 'जन्मदिन / वार्षिकोत्सव' : 'Birthday / Anniversary'],
          ] as [SortKey, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`tab-btn ${sortBy === key ? 'active' : ''}`}
            style={{ minHeight: 36, padding: '0 12px', fontSize: '0.78rem' }}
            onClick={() => setSortBy(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Policies List */}
      {filteredAndSortedPolicies.length === 0 ? (
        <div className="card empty-state">
          <p style={{ margin: '0 0 12px' }}>
            {clients.length === 0
              ? isNe
                ? 'अहिलेसम्म कुनै ग्राहक वा पोलिसी थपिएको छैन। सुरु गर्न ग्राहक थप्नुहोस्।'
                : 'No clients or policies yet. Add your first client to get started.'
              : isNe
                ? 'खोजसँग मिल्ने पोलिसी भेटिएन।'
                : 'No policies match your search.'}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => (clients.length === 0 ? openNewClient() : openNewPolicy())}
          >
            <Plus size={16} />
            <span>{clients.length === 0 ? (isNe ? 'पहिलो ग्राहक थप्नुहोस्' : 'Add First Client') : t(language, 'addPolicy')}</span>
          </button>
        </div>
      ) : (
        <div className="due-cards">
          {filteredAndSortedPolicies.map((policy) => {
            const client = clientMap.get(policy.clientId);
            const due = dueMap.get(policy.id);
            const name =
              isNe && client?.fullNameNe ? client.fullNameNe : client?.fullName ?? 'Unknown Client';
            const waUrl = client
              ? buildWhatsAppUrl(
                  client.phone,
                  {
                    name,
                    policyNumber: policy.policyNumber,
                    period: due?.billingPeriodLabel ?? '',
                    dueDate: formatDisplayDate(policy.nextDueDate, dateFormat, language),
                    amount: formatCurrency(policy.premiumAmount, currencySymbol),
                    agentName: settings.agentName,
                  },
                  language,
                  settings.messageTemplates
                )
              : '';

            return (
              <article key={policy.id} className="due-card">
                <div className="due-card-top">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <button
                      type="button"
                      onClick={() => client && setSelectedClientId(client.id)}
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                        width: '100%',
                      }}
                    >
                      <div className="due-client">{name}</div>
                      <div className="due-policy">
                        {policy.policyNumber} · {policy.companyName} · {policy.planName}
                      </div>
                    </button>
                  </div>
                  {due && <StatusBadge status={due.status} language={language} />}
                </div>

                <div className="due-meta-grid">
                  <div>
                    <div className="meta-label">{isNe ? 'बीमांक रकम' : 'Sum Assured'}</div>
                    <div className="meta-value tabular-nums">
                      {formatCurrency(policy.sumAssured, currencySymbol)}
                    </div>
                  </div>
                  <div>
                    <div className="meta-label">{isNe ? 'किस्ता रकम' : 'Premium'}</div>
                    <div className="meta-value tabular-nums">
                      {formatCurrency(policy.premiumAmount, currencySymbol)} ({policy.frequency})
                    </div>
                  </div>
                  <div>
                    <div className="meta-label">{t(language, 'dueDate')}</div>
                    <div className="meta-value">
                      {formatDisplayDate(policy.nextDueDate, dateFormat, language)}
                    </div>
                  </div>
                  <div>
                    <div className="meta-label">{isNe ? 'तिरेको किस्ता' : 'Paid Installments'}</div>
                    <div className="meta-value tabular-nums">{policy.installmentsPaid}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void onMarkPaid(policy)}
                  >
                    <Check size={15} />
                    {t(language, 'markPaid')}
                  </button>
                  {waUrl && (
                    <a
                      className="btn btn-whatsapp btn-sm"
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle size={15} />
                      {t(language, 'whatsapp')}
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => client && setSelectedClientId(client.id)}
                  >
                    <FileText size={15} />
                    {isNe ? 'विवरण' : 'Details'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-icon"
                    aria-label="Edit policy"
                    onClick={() => openEditPolicy(policy)}
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-icon"
                    aria-label="Delete policy"
                    onClick={() =>
                      setConfirmDelete({
                        type: 'policy',
                        id: policy.id,
                        label: policy.policyNumber,
                      })
                    }
                  >
                    <Trash2 size={15} color="var(--status-overdue)" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Client Details & Payment History Modal */}
      {selectedClient && (
        <ModalPortal>
        <div className="modal-backdrop" onClick={() => setSelectedClientId(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">
                  {isNe && selectedClient.fullNameNe
                    ? selectedClient.fullNameNe
                    : selectedClient.fullName}
                </h2>
                <div className="kpi-meta">{selectedClient.phone}</div>
              </div>
              <button
                type="button"
                className="chip-btn"
                onClick={() => setSelectedClientId(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
            <div className="due-meta-grid">
              <div>
                <div className="meta-label">{isNe ? 'ठेगाना' : 'Address'}</div>
                <div className="meta-value">{selectedClient.address || '-'}</div>
              </div>
              <div>
                <div className="meta-label">{isNe ? 'जन्म मिति' : 'Date of Birth'}</div>
                <div className="meta-value">
                  {selectedClient.dateOfBirth
                    ? formatDisplayDate(selectedClient.dateOfBirth, dateFormat, language)
                    : '-'}
                </div>
              </div>
              <div>
                <div className="meta-label">{isNe ? 'पेशा' : 'Occupation'}</div>
                <div className="meta-value">{selectedClient.occupation || '-'}</div>
              </div>
              <div>
                <div className="meta-label">{isNe ? 'इच्छाइएको व्यक्ति' : 'Nominee'}</div>
                <div className="meta-value">
                  {selectedClient.nomineeName
                    ? `${selectedClient.nomineeName}${selectedClient.nomineeRelation ? ` (${selectedClient.nomineeRelation})` : ''}`
                    : '-'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSelectedClientId(null);
                  openEditClient(selectedClient);
                }}
              >
                <Edit3 size={15} />
                {isNe ? 'ग्राहक सच्याउनुहोस्' : 'Edit Client'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const id = selectedClient.id;
                  setSelectedClientId(null);
                  openNewPolicy(id);
                }}
              >
                <Plus size={15} />
                {t(language, 'addPolicy')}
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() =>
                  setConfirmDelete({
                    type: 'client',
                    id: selectedClient.id,
                    label: selectedClient.fullName,
                  })
                }
              >
                <Trash2 size={15} />
                {isNe ? 'मेटाउनुहोस्' : 'Delete'}
              </button>
            </div>

            <div className="divider" />
            <h3 className="section-title" style={{ fontSize: '0.95rem' }}>
              {isNe ? 'भुक्तानी इतिहास र प्राप्ति-पत्र' : 'Payment History & Acknowledgements'}
            </h3>
            {selectedClientPayments.length === 0 ? (
              <div className="kpi-meta">
                {isNe ? 'अहिलेसम्म कुनै भुक्तानी दर्ता भएको छैन।' : 'No payments recorded yet.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {selectedClientPayments.map((pay) => {
                  const pol = selectedClientPolicies.find((p) => p.id === pay.policyId);
                  return (
                    <div
                      key={pay.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '10px 12px',
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                        background: 'var(--surface-muted)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }} className="tabular-nums">
                          {formatCurrency(pay.totalPaid, currencySymbol)} · #{pay.installmentNumber}
                        </div>
                        <div className="kpi-meta">
                          {pay.receiptNumber} · {formatDisplayDate(pay.paidDate, dateFormat, language)}
                        </div>
                      </div>
                      {pol && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            printPaymentAcknowledgement(pay, selectedClient, pol, settings)
                          }
                        >
                          <FileText size={14} />
                          PDF
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Add/Edit Client Modal */}
      {showClientModal && (
        <ModalPortal>
        <div className="modal-backdrop" onClick={() => setShowClientModal(false)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitClient}
          >
            <div className="modal-header">
              <h2 className="modal-title">
                {clientForm.id
                  ? isNe
                    ? 'ग्राहक विवरण सच्याउनुहोस्'
                    : 'Edit Client'
                  : isNe
                    ? 'नयाँ ग्राहक थप्नुहोस्'
                    : 'Add Client'}
              </h2>
              <button
                type="button"
                className="chip-btn"
                onClick={() => setShowClientModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
            {formError && <div className="alert-box danger">{formError}</div>}

            <div className="form-grid cols-2">
              <label className="form-field">
                <span className="form-label">Full Name (English) *</span>
                <input
                  className="input"
                  value={clientForm.fullName}
                  onChange={(e) => updateClientDraft({ ...clientForm, fullName: e.target.value })}
                  placeholder="e.g. Sita Sharma"
                  required
                />
              </label>
              <label className="form-field">
                <span className="form-label">पुरा नाम (नेपाली)</span>
                <input
                  className="input"
                  value={clientForm.fullNameNe}
                  onChange={(e) => updateClientDraft({ ...clientForm, fullNameNe: e.target.value })}
                  placeholder="जस्तै: सीता शर्मा"
                />
              </label>
              <label className="form-field">
                <span className="form-label">Phone *</span>
                <input
                  className="input"
                  type="tel"
                  inputMode="tel"
                  value={clientForm.phone}
                  onChange={(e) => updateClientDraft({ ...clientForm, phone: e.target.value })}
                  placeholder="9841XXXXXX"
                  required
                />
              </label>
              <label className="form-field">
                <span className="form-label">Date of Birth (AD)</span>
                <input
                  className="input"
                  type="date"
                  value={clientForm.dateOfBirth}
                  onChange={(e) => updateClientDraft({ ...clientForm, dateOfBirth: e.target.value })}
                />
              </label>
              <label className="form-field">
                <span className="form-label">Address</span>
                <input
                  className="input"
                  value={clientForm.address}
                  onChange={(e) => updateClientDraft({ ...clientForm, address: e.target.value })}
                  placeholder="City / District"
                />
              </label>
              <label className="form-field">
                <span className="form-label">Occupation</span>
                <input
                  className="input"
                  value={clientForm.occupation}
                  onChange={(e) => updateClientDraft({ ...clientForm, occupation: e.target.value })}
                />
              </label>
              <label className="form-field">
                <span className="form-label">Nominee Name</span>
                <input
                  className="input"
                  value={clientForm.nomineeName}
                  onChange={(e) => updateClientDraft({ ...clientForm, nomineeName: e.target.value })}
                />
              </label>
              <label className="form-field">
                <span className="form-label">Nominee Relation</span>
                <input
                  className="input"
                  value={clientForm.nomineeRelation}
                  onChange={(e) =>
                    updateClientDraft({ ...clientForm, nomineeRelation: e.target.value })
                  }
                  placeholder="Spouse / Child / Parent"
                />
              </label>
            </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowClientModal(false)}
              >
                {isNe ? 'बन्द गर्नुहोस्' : 'Close (draft kept)'}
              </button>
              <button type="submit" className="btn btn-primary">
                <Check size={16} />
                {isNe ? 'सुरक्षित गर्नुहोस्' : 'Save Client'}
              </button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      {/* Add/Edit Policy Modal */}
      {showPolicyModal && (
        <ModalPortal>
        <div className="modal-backdrop" onClick={() => setShowPolicyModal(false)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitPolicy}
          >
            <div className="modal-header">
              <h2 className="modal-title">
                {policyForm.id
                  ? isNe
                    ? 'पोलिसी सच्याउनुहोस्'
                    : 'Edit Policy'
                  : isNe
                    ? 'नयाँ पोलिसी थप्नुहोस्'
                    : 'Add Policy'}
              </h2>
              <button
                type="button"
                className="chip-btn"
                onClick={() => setShowPolicyModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
            {formError && <div className="alert-box danger">{formError}</div>}

            {clients.length === 0 ? (
              <div className="alert-box">
                <span>
                  {isNe
                    ? 'पोलिसी थप्नु अघि कम्तीमा एक जना ग्राहक थप्नुहोस्।'
                    : 'Please add at least one client before adding a policy.'}
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setShowPolicyModal(false);
                    openNewClient();
                  }}
                >
                  Add Client
                </button>
              </div>
            ) : (
              <div className="form-grid cols-2">
                <label className="form-field">
                  <span className="form-label">Client *</span>
                  <select
                    className="select"
                    value={policyForm.clientId}
                    onChange={(e) => updatePolicyDraft({ ...policyForm, clientId: e.target.value })}
                    required
                  >
                    <option value="">Select client...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.phone})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  <span className="form-label">Policy Number *</span>
                  <input
                    className="input"
                    value={policyForm.policyNumber}
                    onChange={(e) =>
                      updatePolicyDraft({ ...policyForm, policyNumber: e.target.value })
                    }
                    placeholder="e.g. NLIC-408211"
                    required
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Insurance Company</span>
                  <input
                    className="input"
                    value={policyForm.companyName}
                    onChange={(e) =>
                      updatePolicyDraft({ ...policyForm, companyName: e.target.value })
                    }
                    placeholder="Nepal Life / LIC Nepal"
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Plan Name *</span>
                  <input
                    className="input"
                    value={policyForm.planName}
                    onChange={(e) => updatePolicyDraft({ ...policyForm, planName: e.target.value })}
                    placeholder="e.g. Surakshit Jeevan"
                    required
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Sum Assured ({currencySymbol}) *</span>
                  <input
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min="1"
                    value={policyForm.sumAssured}
                    onChange={(e) =>
                      updatePolicyDraft({ ...policyForm, sumAssured: e.target.value })
                    }
                    required
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Premium Per Installment *</span>
                  <input
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min="1"
                    value={policyForm.premiumAmount}
                    onChange={(e) =>
                      updatePolicyDraft({ ...policyForm, premiumAmount: e.target.value })
                    }
                    required
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Payment Frequency</span>
                  <select
                    className="select"
                    value={policyForm.frequency}
                    onChange={(e) =>
                      updatePolicyDraft({
                        ...policyForm,
                        frequency: e.target.value as PaymentFrequency,
                      })
                    }
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="half-yearly">Half-Yearly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="form-label">Term (Years)</span>
                  <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={policyForm.termYears}
                    onChange={(e) =>
                      updatePolicyDraft({ ...policyForm, termYears: e.target.value })
                    }
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Start Date (AD) *</span>
                  <input
                    className="input"
                    type="date"
                    value={policyForm.startDate}
                    onChange={(e) =>
                      updatePolicyDraft({ ...policyForm, startDate: e.target.value })
                    }
                    required
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Installments Already Paid</span>
                  <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={policyForm.installmentsPaid}
                    onChange={(e) =>
                      updatePolicyDraft({ ...policyForm, installmentsPaid: e.target.value })
                    }
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Grace Period (Days)</span>
                  <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={policyForm.gracePeriodDays}
                    onChange={(e) =>
                      updatePolicyDraft({ ...policyForm, gracePeriodDays: e.target.value })
                    }
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Status</span>
                  <select
                    className="select"
                    value={policyForm.status}
                    onChange={(e) =>
                      updatePolicyDraft({ ...policyForm, status: e.target.value as PolicyStatus })
                    }
                  >
                    <option value="active">Active</option>
                    <option value="grace">Grace</option>
                    <option value="lapsed">Lapsed</option>
                    <option value="matured">Matured</option>
                    <option value="surrendered">Surrendered</option>
                  </select>
                </label>
              </div>
            )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowPolicyModal(false)}
              >
                {isNe ? 'बन्द गर्नुहोस्' : 'Close (draft kept)'}
              </button>
              {clients.length > 0 && (
                <button type="submit" className="btn btn-primary">
                  <Check size={16} />
                  {isNe ? 'सुरक्षित गर्नुहोस्' : 'Save Policy'}
                </button>
              )}
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      {/* Confirm Delete Dialog */}
      {confirmDelete && (
        <ModalPortal>
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-sheet" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <h2 className="modal-title">
              {isNe ? 'मेटाउने पुष्टि गर्नुहोस्' : 'Confirm Delete'}
            </h2>
            <p className="kpi-meta" style={{ fontSize: '0.9rem' }}>
              {isNe
                ? `के तपाईं "${confirmDelete.label}" मेटाउन चाहनुहुन्छ? (सफ्ट डिलिट — पूर्ववत गर्न सकिन्छ)`
                : `Soft-delete "${confirmDelete.label}"? It will be marked deleted so old backups won't bring it back.`}
            </p>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmDelete(null)}
              >
                {isNe ? 'रद्द गर्नुहोस्' : 'Cancel'}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  const target = confirmDelete;
                  setConfirmDelete(null);
                  if (target.type === 'client') {
                    await onDeleteClient(target.id);
                    setSelectedClientId(null);
                    onNotify(isNe ? 'मेटाइयो।' : `Deleted ${target.label}`, () => {
                      void onRestoreClient(target.id);
                    });
                  } else {
                    await onDeletePolicy(target.id);
                    onNotify(isNe ? 'मेटाइयो।' : `Deleted ${target.label}`, () => {
                      void onRestorePolicy(target.id);
                    });
                  }
                }}
              >
                <Trash2 size={15} />
                {isNe ? 'मेटाउनुहोस्' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </>
  );
}
