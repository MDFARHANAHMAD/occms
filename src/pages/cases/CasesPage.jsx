import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  Plus,
  Search,
  Eye,
  Trash2,
  Filter,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { requireSupabase, supabase } from '../../lib/supabaseClient';
import {
  CASE_PRIORITIES,
  CASE_STATUSES,
  CASE_TYPES,
  ROLE_PERMISSIONS,
} from '../../lib/constants';
import { formatDate, getErrorMessage } from '../../lib/formatters';
import StatusBadge, { DemoBadge } from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';

const PAGE_SIZE = 8;

const INITIAL_CASE_FORM = {
  case_number: 'AUTO',
  title: '',
  case_type: 'Civil',
  priority: 'Normal',
  filing_date: new Date().toISOString().split('T')[0],
  description: '',
  applicant_name: '',
  applicant_email: '',
  applicant_phone: '',
  applicant_address: '',
  opposite_party_name: '',
  opposite_party_contact: '',
  opposite_party_address: '',
  assigned_judge_id: '',
  courtroom: '',
};

export default function CasesPage() {
  const { role, user, profile, loading: authLoading, isAuthenticated, isSupabaseConfigured } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [cases, setCases] = useState([]);
  const [judges, setJudges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(searchParams.get('new') === '1');
  const [form, setForm] = useState(INITIAL_CASE_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCasesAndJudges = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    if (authLoading || !isAuthenticated) {
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const canAssign = ROLE_PERMISSIONS.canAssignJudgeOrLawyer(role);
      const casesPromise = supabase
        .from('cases')
        .select('*, judges(id, full_name, courtroom_number)')
        .order('created_at', { ascending: false });

      const judgesPromise = canAssign
        ? supabase
            .from('judges')
            .select('id, full_name, courtroom_number, status')
            .eq('status', 'Active')
            .order('full_name')
        : Promise.resolve({ data: [], error: null });

      const [casesRes, judgesRes] = await Promise.all([casesPromise, judgesPromise]);

      if (casesRes.error) throw casesRes.error;
      if (judgesRes.error) throw judgesRes.error;

      setCases(casesRes.data || []);
      setJudges(judgesRes.data || []);
    } catch (err) {
      console.error('[OCCMS] Cases fetch failed:', { code: err?.code, message: err?.message, role });
      const msg = getErrorMessage(err, 'Failed to load cases from database.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, isSupabaseConfigured, role, toast]);

  useEffect(() => {
    fetchCasesAndJudges();
  }, [fetchCasesAndJudges]);

  useEffect(() => {
    if (searchParams.get('new') === '1' && ROLE_PERMISSIONS.canRegisterCase(role)) {
      setIsModalOpen(true);
    }
  }, [searchParams, role]);

  const closeModal = () => {
    setIsModalOpen(false);
    if (searchParams.get('new')) {
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const filteredCases = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return cases.filter((c) => {
      const matchesQuery =
        !q ||
        c.case_number?.toLowerCase().includes(q) ||
        c.title?.toLowerCase().includes(q) ||
        c.applicant_name?.toLowerCase().includes(q) ||
        c.opposite_party_name?.toLowerCase().includes(q) ||
        c.case_type?.toLowerCase().includes(q);
      const matchesType = typeFilter === 'All' || c.case_type === typeFilter;
      const matchesStatus = statusFilter === 'All' || c.status === statusFilter;
      return matchesQuery && matchesType && matchesStatus;
    });
  }, [cases, searchTerm, typeFilter, statusFilter]);

  const paginatedCases = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredCases.slice(start, start + PAGE_SIZE);
  }, [filteredCases, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, typeFilter, statusFilter]);

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    if (name === 'assigned_judge_id') {
      const selectedJudge = judges.find((j) => j.id === value);
      setForm((prev) => ({
        ...prev,
        assigned_judge_id: value,
        courtroom: selectedJudge ? selectedJudge.courtroom_number : prev.courtroom,
      }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleCreateCase = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim() || !form.applicant_name.trim() || !form.opposite_party_name.trim()) {
      toast.warning('Please fill in all required case and party fields.');
      return;
    }

    setSaving(true);
    try {
      const client = requireSupabase();
      const newCaseId = crypto.randomUUID();
      const payload = {
        id: newCaseId,
        case_number: form.case_number.trim() || 'AUTO',
        title: form.title.trim(),
        case_type: form.case_type,
        priority: form.priority,
        filing_date: form.filing_date,
        description: form.description.trim(),
        applicant_name: form.applicant_name.trim(),
        applicant_email: form.applicant_email.trim() || null,
        applicant_phone: form.applicant_phone.trim() || null,
        applicant_address: form.applicant_address.trim() || null,
        applicant_profile_id: role === 'citizen' ? user?.id : null,
        opposite_party_name: form.opposite_party_name.trim(),
        opposite_party_contact: form.opposite_party_contact.trim() || null,
        opposite_party_address: form.opposite_party_address.trim() || null,
        assigned_judge_id: form.assigned_judge_id || null,
        courtroom: form.courtroom.trim() || null,
        status: form.assigned_judge_id ? 'Under Review' : 'Pending',
        created_by: user?.id || null,
        is_demo: false,
      };

      const { error } = await client.from('cases').insert(payload);

      if (error) throw error;

      const { data: insertedCase } = await client
        .from('cases')
        .select('id, case_number, case_type, status')
        .eq('id', newCaseId)
        .maybeSingle();

      const resolvedCaseNumber = insertedCase?.case_number || payload.case_number;
      const resolvedStatus = insertedCase?.status || payload.status;

      // Record initial Case History entry
      await client.from('case_history').insert({
        case_id: newCaseId,
        action_type: 'Case Filed',
        description: `Case ${resolvedCaseNumber} registered under ${payload.case_type} category.`,
        previous_status: null,
        new_status: resolvedStatus,
        performed_by: user?.id || null,
        performer_name: profile?.full_name || user?.email || 'Portal User',
      });

      toast.success(`Case ${resolvedCaseNumber} registered successfully.`);
      setForm(INITIAL_CASE_FORM);
      closeModal();
      await fetchCasesAndJudges();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to register case.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCase = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const client = requireSupabase();
      const { error } = await client.from('cases').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success(`Case ${deleteTarget.case_number} deleted.`);
      setDeleteTarget(null);
      await fetchCasesAndJudges();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to delete case.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold text-navy-900">Case Management</h2>
          <p className="text-sm text-slate-500">
            Register new court cases, assign judicial benches, search dockets, and track case status.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchCasesAndJudges}
            className="btn-secondary"
            title="Refresh cases"
          >
            <RefreshCw className="h-4 w-4" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          {ROLE_PERMISSIONS.canRegisterCase(role) && (
            <button type="button" onClick={() => setIsModalOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" />
              <span>Register New Case</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Case ID (e.g. OCCMS-2026-0001), party name, title, or type..."
              className="input-field pl-10"
            />
          </div>
          <div className="relative md:col-span-3">
            <Filter className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input-field pl-9"
              aria-label="Filter by case type"
            >
              <option value="All">All Case Types</option>
              {CASE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field"
              aria-label="Filter by status"
            >
              <option value="All">All Statuses</option>
              {CASE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Cases Table */}
      {errorMsg && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-bold">Unable to Load Cases</p>
            <p className="text-xs">{errorMsg}</p>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Fetching cases from Supabase..." />
        ) : filteredCases.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Briefcase}
              title="No matching court cases"
              description="Try clearing your filters or register a new court case."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Case ID</th>
                    <th className="px-4 py-3.5">Title &amp; Parties</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Assigned Judge</th>
                    <th className="px-4 py-3.5">Filing Date</th>
                    <th className="px-4 py-3.5">Priority</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedCases.map((c) => (
                    <tr key={c.id} className="transition hover:bg-slate-50/80">
                      <td className="px-4 py-3.5 font-mono text-xs font-bold text-navy-800 whitespace-nowrap">
                        <Link to={`/cases/${c.id}`} className="hover:underline">
                          {c.case_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/cases/${c.id}`}
                            className="font-semibold text-slate-900 hover:text-navy-800 hover:underline"
                          >
                            {c.title}
                          </Link>
                          {c.is_demo && <DemoBadge />}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {c.applicant_name} <span className="text-slate-400">vs.</span>{' '}
                          {c.opposite_party_name}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {c.case_type}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {c.judges?.full_name || (
                          <span className="italic text-amber-700">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {formatDate(c.filing_date)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge value={c.priority} />
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge value={c.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/cases/${c.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 transition hover:bg-navy-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </Link>
                          {ROLE_PERMISSIONS.canDeleteCase(role) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              className="inline-flex items-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 transition hover:bg-rose-50"
                              title="Delete case"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={currentPage}
              totalItems={filteredCases.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>

      {/* Register Case Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title="Register New Court Case"
        subtitle="A unique Case ID (OCCMS-YYYY-XXXX) is generated automatically if left as AUTO."
        size="xl"
      >
        <form onSubmit={handleCreateCase} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text" htmlFor="case_number">
                Case ID
              </label>
              <input
                id="case_number"
                name="case_number"
                type="text"
                value={form.case_number}
                onChange={handleFormChange}
                placeholder="AUTO"
                className="input-field font-mono"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="case_type">
                Case Category *
              </label>
              <select
                id="case_type"
                name="case_type"
                value={form.case_type}
                onChange={handleFormChange}
                className="input-field"
              >
                {CASE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text" htmlFor="priority">
                Priority Level
              </label>
              <select
                id="priority"
                name="priority"
                value={form.priority}
                onChange={handleFormChange}
                className="input-field"
              >
                {CASE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label-text" htmlFor="title">
                Case Title *
              </label>
              <input
                id="title"
                name="title"
                type="text"
                required
                value={form.title}
                onChange={handleFormChange}
                placeholder="e.g., Patel vs. Municipal Development Authority"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="filing_date">
                Filing Date *
              </label>
              <input
                id="filing_date"
                name="filing_date"
                type="date"
                required
                value={form.filing_date}
                onChange={handleFormChange}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="label-text" htmlFor="description">
              Case Summary / Petition Description *
            </label>
            <textarea
              id="description"
              name="description"
              rows={3}
              required
              value={form.description}
              onChange={handleFormChange}
              placeholder="Provide concise factual and legal details of the dispute..."
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                Applicant / Petitioner Details
              </h4>
              <div>
                <label className="label-text" htmlFor="applicant_name">
                  Applicant Name *
                </label>
                <input
                  id="applicant_name"
                  name="applicant_name"
                  type="text"
                  required
                  value={form.applicant_name}
                  onChange={handleFormChange}
                  className="input-field"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label-text" htmlFor="applicant_email">
                    Email
                  </label>
                  <input
                    id="applicant_email"
                    name="applicant_email"
                    type="email"
                    value={form.applicant_email}
                    onChange={handleFormChange}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-text" htmlFor="applicant_phone">
                    Phone
                  </label>
                  <input
                    id="applicant_phone"
                    name="applicant_phone"
                    type="text"
                    value={form.applicant_phone}
                    onChange={handleFormChange}
                    className="input-field"
                  />
                </div>
              </div>
              <div>
                <label className="label-text" htmlFor="applicant_address">
                  Address
                </label>
                <input
                  id="applicant_address"
                  name="applicant_address"
                  type="text"
                  value={form.applicant_address}
                  onChange={handleFormChange}
                  className="input-field"
                />
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                Opposite Party / Respondent Details
              </h4>
              <div>
                <label className="label-text" htmlFor="opposite_party_name">
                  Opposite Party Name *
                </label>
                <input
                  id="opposite_party_name"
                  name="opposite_party_name"
                  type="text"
                  required
                  value={form.opposite_party_name}
                  onChange={handleFormChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text" htmlFor="opposite_party_contact">
                  Contact / Counsel Info
                </label>
                <input
                  id="opposite_party_contact"
                  name="opposite_party_contact"
                  type="text"
                  value={form.opposite_party_contact}
                  onChange={handleFormChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text" htmlFor="opposite_party_address">
                  Address
                </label>
                <input
                  id="opposite_party_address"
                  name="opposite_party_address"
                  type="text"
                  value={form.opposite_party_address}
                  onChange={handleFormChange}
                  className="input-field"
                />
              </div>
            </div>
          </div>

          {ROLE_PERMISSIONS.canAssignJudgeOrLawyer(role) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text" htmlFor="assigned_judge_id">
                  Assign Presiding Judge (Optional)
                </label>
                <select
                  id="assigned_judge_id"
                  name="assigned_judge_id"
                  value={form.assigned_judge_id}
                  onChange={handleFormChange}
                  className="input-field"
                >
                  <option value="">-- Leave Unassigned --</option>
                  {judges.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.full_name} ({j.courtroom_number})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-text" htmlFor="courtroom">
                  Courtroom
                </label>
                <input
                  id="courtroom"
                  name="courtroom"
                  type="text"
                  value={form.courtroom}
                  onChange={handleFormChange}
                  placeholder="e.g., Courtroom 101"
                  className="input-field"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button type="button" onClick={closeModal} className="btn-secondary" disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Registering Case...' : 'Register Case'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteCase}
        loading={deleting}
        title="Delete Court Case"
        message={`Are you sure you want to permanently delete case ${deleteTarget?.case_number}? All linked hearings, assignments, documents, and audit logs will also be removed.`}
        confirmText="Delete Case"
      />
    </div>
  );
}
