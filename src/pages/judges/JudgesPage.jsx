import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Gavel,
  Plus,
  Search,
  Eye,
  Edit3,
  Trash2,
  CalendarClock,
  Briefcase,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { requireSupabase, supabase } from '../../lib/supabaseClient';
import { JUDGE_STATUSES, ROLE_PERMISSIONS } from '../../lib/constants';
import { formatDateTime, getErrorMessage } from '../../lib/formatters';
import StatusBadge, { DemoBadge } from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';

const PAGE_SIZE = 8;

const INITIAL_JUDGE_FORM = {
  judge_code: '',
  full_name: '',
  email: '',
  phone: '',
  court_name: '',
  courtroom_number: '',
  specialization: '',
  experience_years: 5,
  status: 'Active',
};

export default function JudgesPage() {
  const { role, loading: authLoading, isAuthenticated, isSupabaseConfigured } = useAuth();
  const toast = useToast();

  const [judges, setJudges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingJudge, setEditingJudge] = useState(null);
  const [form, setForm] = useState(INITIAL_JUDGE_FORM);
  const [saving, setSaving] = useState(false);

  const [detailTarget, setDetailTarget] = useState(null);
  const [judgeCases, setJudgeCases] = useState([]);
  const [judgeHearings, setJudgeHearings] = useState([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadJudges = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    if (authLoading || !isAuthenticated) {
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('judges')
        .select('*')
        .order('judge_code', { ascending: true });
      if (error) throw error;
      setJudges(data || []);
    } catch (err) {
      console.error('[OCCMS] Judges fetch failed:', { code: err?.code, message: err?.message, role });
      toast.error(getErrorMessage(err, 'Failed to fetch judges bench.'));
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, isSupabaseConfigured, role, toast]);

  useEffect(() => {
    loadJudges();
  }, [loadJudges]);

  const filteredJudges = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return judges.filter((j) => {
      const matchesQ =
        !q ||
        j.full_name?.toLowerCase().includes(q) ||
        j.judge_code?.toLowerCase().includes(q) ||
        j.court_name?.toLowerCase().includes(q) ||
        j.specialization?.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'All' || j.status === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [judges, searchTerm, statusFilter]);

  const paginatedJudges = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredJudges.slice(start, start + PAGE_SIZE);
  }, [filteredJudges, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter]);

  const openAddModal = () => {
    setEditingJudge(null);
    setForm(INITIAL_JUDGE_FORM);
    setFormModalOpen(true);
  };

  const openEditModal = (judge) => {
    setEditingJudge(judge);
    setForm({
      judge_code: judge.judge_code || '',
      full_name: judge.full_name || '',
      email: judge.email || '',
      phone: judge.phone || '',
      court_name: judge.court_name || '',
      courtroom_number: judge.courtroom_number || '',
      specialization: judge.specialization || '',
      experience_years: judge.experience_years ?? 0,
      status: judge.status || 'Active',
    });
    setFormModalOpen(true);
  };

  const handleSaveJudge = async (e) => {
    e.preventDefault();
    if (!form.judge_code.trim() || !form.full_name.trim() || !form.email.trim()) {
      toast.warning('Judge Code, Full Name, and Email are required.');
      return;
    }

    setSaving(true);
    try {
      const client = requireSupabase();
      const payload = {
        judge_code: form.judge_code.trim(),
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        court_name: form.court_name.trim() || 'District Court',
        courtroom_number: form.courtroom_number.trim() || 'Courtroom 101',
        specialization: form.specialization.trim() || 'General Jurisdiction',
        experience_years: Number(form.experience_years) || 0,
        status: form.status,
      };

      if (editingJudge) {
        const { error } = await client
          .from('judges')
          .update(payload)
          .eq('id', editingJudge.id);
        if (error) throw error;
        toast.success('Judge record updated.');
      } else {
        const { error } = await client.from('judges').insert({ ...payload, is_demo: false });
        if (error) throw error;
        toast.success('Judge added to judicial bench.');
      }

      setFormModalOpen(false);
      await loadJudges();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save judge details.'));
    } finally {
      setSaving(false);
    }
  };

  const openDetailsModal = async (judge) => {
    setDetailTarget(judge);
    setJudgeCases([]);
    setJudgeHearings([]);
    if (!supabase) return;

    setLoadingDetails(true);
    try {
      const [casesRes, hearingsRes] = await Promise.all([
        supabase
          .from('cases')
          .select('id, case_number, title, case_type, status')
          .eq('assigned_judge_id', judge.id)
          .order('filing_date', { ascending: false }),
        supabase
          .from('hearings')
          .select('id, hearing_date, courtroom, hearing_type, status, cases(id, case_number, title)')
          .eq('judge_id', judge.id)
          .order('hearing_date', { ascending: true }),
      ]);
      if (casesRes.error) throw casesRes.error;
      if (hearingsRes.error) throw hearingsRes.error;

      setJudgeCases(casesRes.data || []);
      setJudgeHearings(hearingsRes.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to load judge docket and schedule.'));
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleDeleteJudge = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const client = requireSupabase();
      const { error } = await client.from('judges').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success('Judge record removed.');
      setDeleteTarget(null);
      await loadJudges();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete judge.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold text-navy-900">Judge Management</h2>
          <p className="text-sm text-slate-500">
            Manage judicial bench profiles, assigned cases, courtrooms, and hearing schedules.
          </p>
        </div>
        {ROLE_PERMISSIONS.canManageJudges(role) && (
          <button type="button" onClick={openAddModal} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>Add Judge</span>
          </button>
        )}
      </div>

      {/* Search & Filter */}
      <div className="card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-8">
            <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Judge name, Judge code, court name, or specialization..."
              className="input-field pl-10"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field"
            >
              <option value="All">All Statuses</option>
              {JUDGE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Judges Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading judicial bench..." />
        ) : filteredJudges.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Gavel}
              title="No judges found"
              description="Try clearing your search filter or add a new judge."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Code</th>
                    <th className="px-4 py-3.5">Hon. Judge</th>
                    <th className="px-4 py-3.5">Court &amp; Room</th>
                    <th className="px-4 py-3.5">Specialization</th>
                    <th className="px-4 py-3.5">Tenure</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedJudges.map((j) => (
                    <tr key={j.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3.5 font-mono text-xs font-bold text-navy-800 whitespace-nowrap">
                        {j.judge_code}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{j.full_name}</span>
                          {j.is_demo && <DemoBadge />}
                        </div>
                        <p className="text-xs text-slate-500">{j.email}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        <p className="font-semibold">{j.court_name}</p>
                        <p className="text-slate-500">{j.courtroom_number}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">{j.specialization}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {j.experience_years} yrs
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge value={j.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetailsModal(j)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Docket &amp; Schedule</span>
                          </button>
                          {ROLE_PERMISSIONS.canManageJudges(role) && (
                            <button
                              type="button"
                              onClick={() => openEditModal(j)}
                              className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                              title="Edit judge"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {role === 'admin' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(j)}
                              className="inline-flex items-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                              title="Delete judge"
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
              totalItems={filteredJudges.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>

      {/* Add / Edit Judge Modal */}
      <Modal
        isOpen={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingJudge ? 'Edit Judge Profile' : 'Add New Judge'}
        size="md"
      >
        <form onSubmit={handleSaveJudge} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="jg_code">
                Judge Code *
              </label>
              <input
                id="jg_code"
                type="text"
                required
                value={form.judge_code}
                onChange={(e) => setForm((p) => ({ ...p, judge_code: e.target.value }))}
                placeholder="JDG-006"
                className="input-field font-mono"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="jg_name">
                Full Name *
              </label>
              <input
                id="jg_name"
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
                placeholder="Hon. Justice R. Deshmukh"
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="jg_email">
                Official Email *
              </label>
              <input
                id="jg_email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="jg_phone">
                Phone Number
              </label>
              <input
                id="jg_phone"
                type="text"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="jg_court">
                Court / Bench Name *
              </label>
              <input
                id="jg_court"
                type="text"
                required
                value={form.court_name}
                onChange={(e) => setForm((p) => ({ ...p, court_name: e.target.value }))}
                placeholder="High Court Bench - II"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="jg_room">
                Courtroom Number *
              </label>
              <input
                id="jg_room"
                type="text"
                required
                value={form.courtroom_number}
                onChange={(e) => setForm((p) => ({ ...p, courtroom_number: e.target.value }))}
                placeholder="Courtroom 105"
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label className="label-text" htmlFor="jg_exp">
                Experience (Yrs)
              </label>
              <input
                id="jg_exp"
                type="number"
                min={0}
                value={form.experience_years}
                onChange={(e) => setForm((p) => ({ ...p, experience_years: e.target.value }))}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="label-text" htmlFor="jg_status">
                Bench Status
              </label>
              <select
                id="jg_status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                className="input-field"
              >
                {JUDGE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-1">
              <label className="label-text" htmlFor="jg_spec">
                Specialization *
              </label>
              <input
                id="jg_spec"
                type="text"
                required
                value={form.specialization}
                onChange={(e) => setForm((p) => ({ ...p, specialization: e.target.value }))}
                placeholder="Civil & Writ"
                className="input-field"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setFormModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editingJudge ? 'Save Changes' : 'Add Judge'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Judge Docket & Hearing Schedule Modal */}
      <Modal
        isOpen={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.full_name || 'Judge Docket'}
        subtitle={`${detailTarget?.court_name || ''} • ${detailTarget?.courtroom_number || ''}`}
        size="xl"
      >
        {detailTarget && (
          <div className="space-y-6">
            {loadingDetails ? (
              <LoadingSpinner label="Loading assigned cases and hearing schedule..." />
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div>
                  <div className="mb-3 flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-navy-700" />
                    <h4 className="text-sm font-bold text-navy-900">
                      Assigned Cases ({judgeCases.length})
                    </h4>
                  </div>
                  {judgeCases.length === 0 ? (
                    <p className="text-xs text-slate-500">No cases assigned yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {judgeCases.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5"
                        >
                          <div className="min-w-0 pr-2">
                            <Link
                              to={`/cases/${c.id}`}
                              className="font-mono text-xs font-bold text-navy-800 hover:underline"
                            >
                              {c.case_number}
                            </Link>
                            <p className="truncate text-xs font-semibold text-slate-800">
                              {c.title}
                            </p>
                          </div>
                          <StatusBadge value={c.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-3 flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-navy-700" />
                    <h4 className="text-sm font-bold text-navy-900">
                      Hearing Schedule ({judgeHearings.length})
                    </h4>
                  </div>
                  {judgeHearings.length === 0 ? (
                    <p className="text-xs text-slate-500">No hearings scheduled for this judge.</p>
                  ) : (
                    <div className="space-y-2">
                      {judgeHearings.map((h) => (
                        <div
                          key={h.id}
                          className="rounded-xl border border-slate-200 px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-navy-900">
                              {formatDateTime(h.hearing_date)}
                            </span>
                            <StatusBadge value={h.status} />
                          </div>
                          <p className="mt-1 text-xs font-semibold text-slate-700">
                            {h.cases?.case_number} — {h.hearing_type}
                          </p>
                          <p className="text-[11px] text-slate-500">{h.courtroom}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteJudge}
        loading={deleting}
        title="Remove Judge Record"
        message={`Are you sure you want to remove ${deleteTarget?.full_name} from the judicial bench?`}
        confirmText="Remove Judge"
      />
    </div>
  );
}
