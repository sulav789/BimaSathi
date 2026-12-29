import { useEffect, useMemo, useState } from 'react';
import NepaliDate from 'nepali-date-converter';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  MessageCircle,
  Phone,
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
  openAddPolicySignal,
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

  const [viewMode, setViewMode] = useState<'policies' | 'clients'>('policies');
  const [sortBy, setSortBy] = useState<SortKey>('grace');
  const [statusFilter, setStatusFilter] = useState<'all' | 'overdue' | 'due_soon' | 'lapsed'>('all');
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [showClientModal, setShowClientModal] = useState(false);
  const [showMoreClientFields, setShowMoreClientFields] = useState(false);
  const [dobMode, setDobMode] = useState<'AD' | 'BS'>(settings.dateFormat === 'BS' ? 'BS' : 'AD');
  const [dobBsText, setDobBsText] = useState('');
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

  const companyOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of policies) {
      if (p.companyName.trim()) set.add(p.companyName.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [policies]);

  const filteredAndSortedPolicies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = policies.filter((p) => {
      if (companyFilter !== 'all' && p.companyName.trim() !== companyFilter) return false;
      if (statusFilter !== 'all') {
        const due = dueMap.get(p.id);
        if (statusFilter === 'overdue' && due?.status !== 'overdue' && due?.status !== 'grace') {
          return false;
        }
        if (
          statusFilter === 'due_soon' &&
          due?.status !== 'due_today' &&
          due?.status !== 'due_soon'
        ) {
          return false;
        }
        if (statusFilter === 'lapsed' && due?.status !== 'lapsed') {
          return false;
        }
      }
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
  }, [policies, searchQuery, sortBy, statusFilter, companyFilter, clientMap, dueMap]);

  // Duplicate detection warnings
  const duplicateClientMatch = useMemo(() => {
    const phoneDigits = clientForm.phone.replace(/\D/g, '');
    const nameNorm = clientForm.fullName.trim().toLowerCase();
    if (!phoneDigits && !nameNorm) return null;
    return clients.find((c) => {
      if (c.id === clientForm.id) return false;
      const cPhone = c.phone.replace(/\D/g, '');
      const phoneMatch = phoneDigits.length >= 7 && cPhone === phoneDigits;
      const nameMatch = nameNorm.length >= 3 && c.fullName.trim().toLowerCase() === nameNorm;
      return phoneMatch || nameMatch;
    }) ?? null;
  }, [clients, clientForm.id, clientForm.phone, clientForm.fullName]);

  const duplicatePolicyMatch = useMemo(() => {
    const numNorm = policyForm.policyNumber.trim().toLowerCase();
    if (!numNorm) return null;
    return policies.find(
      (p) => p.id !== policyForm.id && p.policyNumber.trim().toLowerCase() === numNorm
    ) ?? null;
  }, [policies, policyForm.id, policyForm.policyNumber]);

  // Open add modal directly when triggered by mobile + or Dashboard quick action
  useEffect(() => {
    if (!openAddPolicySignal) return;
    setFormError('');
    if (clients.length === 0) {
      setShowClientModal(true);
    } else {
      setShowPolicyModal(true);
    }
  }, [openAddPolicySignal, clients.length]);

  const openNewClient = () => {
    setFormError('');
    setShowMoreClientFields(false);
    setDobBsText('');
    setShowClientModal(true);
  };

  const openEditClient = (c: Client) => {
    setFormError('');
    setShowMoreClientFields(Boolean(c.address || c.dateOfBirth || c.occupation || c.nomineeName));
    if (c.dateOfBirth) {
      try {
        const [y, m, d] = c.dateOfBirth.split('-').map(Number);
        const bs = new NepaliDate(new Date(y, m - 1, d));
        setDobBsText(`${bs.getYear()}-${String(bs.getMonth() + 1).padStart(2, '0')}-${String(bs.getDate()).padStart(2, '0')}`);
      } catch {
        setDobBsText('');
      }
    } else {
      setDobBsText('');
    }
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

    let resolvedDob = clientForm.dateOfBirth || undefined;
    if (dobMode === 'BS' && dobBsText.trim()) {
      const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(dobBsText.trim());
      if (!m) {
        setFormError(isNe ? 'मान्य बि.सं. जन्म मिति (YYYY-MM-DD) हाल्नुहोस्।' : 'Enter valid BS Date of Birth (YYYY-MM-DD).');
        return;
      }
      try {
        const ad = new NepaliDate(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toJsDate();
        resolvedDob = `${ad.getFullYear()}-${String(ad.getMonth() + 1).padStart(2, '0')}-${String(ad.getDate()).padStart(2, '0')}`;
      } catch {
        setFormError(isNe ? 'बि.सं. मिति मान्य छैन।' : 'Invalid BS date.');
        return;
      }
    }

    const saved = await onSaveClient({
      id: clientForm.id,
      fullName: clientForm.fullName.trim(),
      fullNameNe: clientForm.fullNameNe.trim() || undefined,
      phone: clientForm.phone.trim(),
      email: clientForm.email.trim() || undefined,
      address: clientForm.address.trim() || undefined,
      dateOfBirth: resolvedDob,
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

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        (c.fullNameNe?.includes(q) ?? false) ||
        c.phone.includes(q) ||
        (c.address?.toLowerCase().includes(q) ?? false)
    );
  }, [clients, searchQuery]);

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

      {/* CRM Toolbar: View Switcher + Sort Pills */}
      <div className="crm-toolbar">
        <div className="tabs" role="tablist" aria-label="CRM View">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'policies'}
            className={`tab-btn ${viewMode === 'policies' ? 'active' : ''}`}
            onClick={() => setViewMode('policies')}
          >
            {isNe ? 'पोलिसी सूची' : 'Policies'}
            <span className="tab-count tabular-nums">{filteredAndSortedPolicies.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'clients'}
            className={`tab-btn ${viewMode === 'clients' ? 'active' : ''}`}
            onClick={() => setViewMode('clients')}
          >
            {isNe ? 'ग्राहक निर्देशिका' : 'Client Directory'}
            <span className="tab-count tabular-nums">{filteredClients.length}</span>
          </button>
        </div>

        {viewMode === 'policies' && policies.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <select
              className="chip-btn"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'overdue' | 'due_soon' | 'lapsed')
              }
            >
              <option value="all">{isNe ? 'सबै अवस्था' : 'All Statuses'}</option>
              <option value="overdue">{isNe ? 'म्याद नाघेको / ग्रेस' : 'Overdue / Grace'}</option>
              <option value="due_soon">{isNe ? 'आज / ७ दिन' : 'Due Today / Soon'}</option>
              <option value="lapsed">{isNe ? 'ल्याप्स्ड' : 'Lapsed'}</option>
            </select>
            {companyOptions.length > 1 && (
              <select
                className="chip-btn"
                aria-label="Filter by company"
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
              >
                <option value="all">{isNe ? 'सबै कम्पनी' : 'All Companies'}</option>
                {companyOptions.map((comp) => (
                  <option key={comp} value={comp}>
                    {comp}
                  </option>
                ))}
              </select>
            )}
            <span className="kpi-meta" style={{ fontWeight: 600, marginLeft: 4 }}>
              {isNe ? 'क्रम:' : 'Sort:'}
            </span>
            {(
              [
                ['grace', isNe ? 'ग्रेस जरुरी' : 'Grace'],
                ['due_date', isNe ? 'देय मिति' : 'Due Date'],
                ['premium', isNe ? 'किस्ता' : 'Premium'],
                ['birthday', isNe ? 'जन्मदिन' : 'Birthday'],
              ] as [SortKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`chip-btn ${sortBy === key ? 'active' : ''}`}
                style={
                  sortBy === key
                    ? {
                        background: 'var(--primary-soft)',
                        borderColor: 'var(--primary)',
                        color: 'var(--primary)',
                      }
                    : undefined
                }
                onClick={() => setSortBy(key)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Split-Pane CRM Workspace */}
      <div className={`crm-split ${selectedClient ? 'has-inspector' : ''}`}>
        <div style={{ minWidth: 0 }}>
          {viewMode === 'clients' ? (
            filteredClients.length === 0 ? (
              <div className="card empty-state">
                <p style={{ margin: '0 0 12px' }}>
                  {isNe ? 'कुनै ग्राहक भेटिएन।' : 'No clients found.'}
                </p>
                <button type="button" className="btn btn-primary btn-sm" onClick={openNewClient}>
                  <UserPlus size={15} />
                  {isNe ? 'ग्राहक थप्नुहोस्' : 'Add Client'}
                </button>
              </div>
            ) : (
              <div className="card" style={{ padding: '4px 16px' }}>
                <div className="ledger-list">
                  {filteredClients.map((c) => {
                    const cPolicies = policies.filter((p) => p.clientId === c.id);
                    const totalSA = cPolicies.reduce((s, p) => s + p.sumAssured, 0);
                    const isSelected = selectedClientId === c.id;
                    return (
                      <div
                        key={c.id}
                        className="ledger-row"
                        style={{
                          alignItems: 'center',
                          padding: '12px 4px',
                          background: isSelected ? 'var(--primary-soft)' : undefined,
                          borderRadius: isSelected ? 'var(--radius-sm)' : undefined,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedClientId(c.id)}
                          style={{
                            border: 0,
                            background: 'transparent',
                            padding: 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 11,
                            textAlign: 'left',
                            cursor: 'pointer',
                            flex: 1,
                            minWidth: 0,
                          }}
                        >
                          <div className="avatar due_soon">{getInitials(c.fullName)}</div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="due-client">
                              {isNe && c.fullNameNe ? c.fullNameNe : c.fullName}
                            </div>
                            <div className="due-policy">
                              {c.phone}
                              {c.address ? ` · ${c.address}` : ''}
                            </div>
                          </div>
                        </button>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div className="pill-info tabular-nums">
                            {formatPolicyCount(cPolicies.length, language)}
                          </div>
                          {totalSA > 0 && (
                            <div className="kpi-meta tabular-nums" style={{ marginTop: 3 }}>
                              {formatCurrency(totalSA, currencySymbol)}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          ) : filteredAndSortedPolicies.length === 0 ? (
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
        <>
        <div className="due-cards table-on-desktop">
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
                  <div className={`avatar ${due?.status ?? 'due_soon'}`}>
                    {getInitials(client?.fullName ?? 'BS')}
                  </div>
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

        {/* Desktop CRM Ledger Table */}
        <div className="due-table-wrap">
          <table className="due-table">
            <thead>
              <tr>
                <th>{isNe ? 'ग्राहक' : 'Client'}</th>
                <th>{isNe ? 'पोलिसी / योजना' : 'Policy & Plan'}</th>
                <th style={{ textAlign: 'right' }}>{isNe ? 'बीमांक' : 'Sum Assured'}</th>
                <th style={{ textAlign: 'right' }}>{isNe ? 'किस्ता' : 'Premium'}</th>
                <th>{t(language, 'dueDate')}</th>
                <th>{isNe ? 'अवस्था' : 'Status'}</th>
                <th style={{ textAlign: 'right' }}>{isNe ? 'कार्य' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {filteredAndSortedPolicies.map((policy) => {
                const client = clientMap.get(policy.clientId);
                const due = dueMap.get(policy.id);
                const name =
                  isNe && client?.fullNameNe
                    ? client.fullNameNe
                    : client?.fullName ?? 'Unknown Client';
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
                  <tr
                    key={policy.id}
                    className={selectedClientId === policy.clientId ? 'is-selected' : undefined}
                  >
                    <td>
                      <button
                        type="button"
                        className="table-client-cell"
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
                        <div className={`avatar ${due?.status ?? 'due_soon'}`}>
                          {getInitials(client?.fullName ?? 'BS')}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div className="due-client">{name}</div>
                          <div className="due-policy">{client?.phone ?? '-'}</div>
                        </div>
                      </button>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{policy.policyNumber}</div>
                      <div className="due-policy">
                        {policy.companyName} · {policy.planName}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }} className="tabular-nums">
                      {formatCurrency(policy.sumAssured, currencySymbol)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 600 }} className="tabular-nums">
                        {formatCurrency(policy.premiumAmount, currencySymbol)}
                      </div>
                      <div className="kpi-meta">{policy.frequency}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {formatDisplayDate(policy.nextDueDate, dateFormat, language)}
                      </div>
                      <div className="kpi-meta tabular-nums">
                        #{policy.installmentsPaid} {isNe ? 'तिरेको' : 'paid'}
                      </div>
                    </td>
                    <td>{due && <StatusBadge status={due.status} language={language} />}</td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => void onMarkPaid(policy)}
                        >
                          <Check size={14} aria-hidden="true" />
                          {t(language, 'markPaid')}
                        </button>
                        {waUrl && (
                          <a
                            className="btn btn-whatsapp btn-icon"
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${t(language, 'whatsapp')} ${name}`}
                            title={t(language, 'whatsapp')}
                          >
                            <MessageCircle size={15} aria-hidden="true" />
                          </a>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-icon"
                          aria-label="Edit policy"
                          title={isNe ? 'सच्याउनुहोस्' : 'Edit'}
                          onClick={() => openEditPolicy(policy)}
                        >
                          <Edit3 size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-icon"
                          aria-label="Delete policy"
                          title={isNe ? 'मेटाउनुहोस्' : 'Delete'}
                          onClick={() =>
                            setConfirmDelete({
                              type: 'policy',
                              id: policy.id,
                              label: policy.policyNumber,
                            })
                          }
                        >
                          <Trash2 size={14} color="var(--status-overdue)" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
        </div>

        {/* Desktop Live Client Inspector */}
        {selectedClient && (
          <aside className="crm-inspector" aria-label="Client details inspector">
            <div className="modal-header" style={{ paddingTop: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="avatar due_soon">{getInitials(selectedClient.fullName)}</div>
                <div>
                  <h2 className="modal-title">
                    {isNe && selectedClient.fullNameNe
                      ? selectedClient.fullNameNe
                      : selectedClient.fullName}
                  </h2>
                  <div className="kpi-meta">{selectedClient.phone}</div>
                </div>
              </div>
              <button
                type="button"
                className="chip-btn"
                onClick={() => setSelectedClientId(null)}
                aria-label="Close inspector"
              >
                <X size={15} />
              </button>
            </div>

            <div className="due-meta-grid" style={{ marginTop: 14 }}>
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

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
              <a
                href={`tel:${selectedClient.phone}`}
                className="btn btn-secondary btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <Phone size={14} />
                {isNe ? 'कल' : 'Call'}
              </a>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openEditClient(selectedClient)}
              >
                <Edit3 size={14} />
                {isNe ? 'सच्याउनुहोस्' : 'Edit Client'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openNewPolicy(selectedClient.id)}
              >
                <Plus size={14} />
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
                <Trash2 size={14} />
              </button>
            </div>

            <div className="divider" style={{ margin: '14px 0' }} />

            <h3 className="section-title" style={{ fontSize: '0.9rem', marginBottom: 8 }}>
              {isNe ? 'भुक्तानी इतिहास' : 'Payment History'}
            </h3>
            {selectedClientPayments.length === 0 ? (
              <div className="kpi-meta">
                {isNe ? 'अहिलेसम्म कुनै भुक्तानी दर्ता भएको छैन।' : 'No payments recorded yet.'}
              </div>
            ) : (
              <div className="ledger-list" style={{ maxHeight: 280, overflowY: 'auto' }}>
                {selectedClientPayments.map((pay) => {
                  const pol = selectedClientPolicies.find((p) => p.id === pay.policyId);
                  return (
                    <div key={pay.id} className="ledger-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.86rem' }} className="tabular-nums">
                          {formatCurrency(pay.totalPaid, currencySymbol)} · #{pay.installmentNumber}
                        </div>
                        <div className="kpi-meta" style={{ fontSize: '0.75rem' }}>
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
                          <FileText size={13} />
                          PDF
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Mobile/Tablet Client Details Bottom-Sheet Modal */}
      <ModalPortal open={Boolean(selectedClient)} onClose={() => setSelectedClientId(null)}>
        {selectedClient && (
        <div className="modal-backdrop crm-modal-mobile-only" onClick={() => setSelectedClientId(null)}>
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
              <div className="ledger-list">
                {selectedClientPayments.map((pay) => {
                  const pol = selectedClientPolicies.find((p) => p.id === pay.policyId);
                  return (
                    <div key={pay.id} className="ledger-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem' }} className="tabular-nums">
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
        )}
      </ModalPortal>

      {/* Add/Edit Client Modal */}
      <ModalPortal open={showClientModal} onClose={() => setShowClientModal(false)}>
        {showClientModal && (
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
            {duplicateClientMatch && (
              <div className="alert-box">
                <AlertTriangle size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  {isNe
                    ? `सम्भावित डुप्लिकेट ग्राहक: "${duplicateClientMatch.fullName}" (${duplicateClientMatch.phone}) पहिले नै दर्ता छ।`
                    : `Possible duplicate: "${duplicateClientMatch.fullName}" (${duplicateClientMatch.phone}) already exists.`}
                </span>
              </div>
            )}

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
              <label className="form-field" style={{ gridColumn: '1 / -1' }}>
                <span className="form-label">पुरा नाम (नेपाली)</span>
                <input
                  className="input"
                  value={clientForm.fullNameNe}
                  onChange={(e) => updateClientDraft({ ...clientForm, fullNameNe: e.target.value })}
                  placeholder="जस्तै: सीता शर्मा"
                />
              </label>
            </div>

            <button
              type="button"
              className="link-btn"
              style={{ alignSelf: 'flex-start', paddingLeft: 0 }}
              onClick={() => setShowMoreClientFields((v) => !v)}
            >
              {showMoreClientFields ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              <span>{isNe ? 'थप विवरण' : 'More details'}</span>
            </button>

            {showMoreClientFields && (
              <div className="form-grid cols-2">
                <div className="form-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="form-label">Date of Birth ({dobMode})</span>
                    <button
                      type="button"
                      className="link-btn"
                      style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                      onClick={() => setDobMode((m) => (m === 'BS' ? 'AD' : 'BS'))}
                    >
                      {dobMode === 'BS' ? 'Use AD' : 'Use BS'}
                    </button>
                  </div>
                  {dobMode === 'BS' ? (
                    <input
                      className="input"
                      value={dobBsText}
                      onChange={(e) => setDobBsText(e.target.value)}
                      placeholder="YYYY-MM-DD (e.g. 2052-04-15)"
                    />
                  ) : (
                    <input
                      className="input"
                      type="date"
                      value={clientForm.dateOfBirth}
                      onChange={(e) => updateClientDraft({ ...clientForm, dateOfBirth: e.target.value })}
                    />
                  )}
                </div>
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
                <label className="form-field" style={{ gridColumn: '1 / -1' }}>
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
            )}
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
        )}
      </ModalPortal>

      {/* Add/Edit Policy Modal */}
      <ModalPortal open={showPolicyModal} onClose={() => setShowPolicyModal(false)}>
        {showPolicyModal && (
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
            {duplicatePolicyMatch && (
              <div className="alert-box">
                <AlertTriangle size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  {isNe
                    ? `पोलिसी नं. "${duplicatePolicyMatch.policyNumber}" पहिले नै दर्ता छ।`
                    : `Policy number "${duplicatePolicyMatch.policyNumber}" already exists in your records.`}
                </span>
              </div>
            )}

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
        )}
      </ModalPortal>

      {/* Confirm Delete Dialog */}
      <ModalPortal open={Boolean(confirmDelete)} onClose={() => setConfirmDelete(null)}>
        {confirmDelete && (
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
        )}
      </ModalPortal>
    </>
  );
}
