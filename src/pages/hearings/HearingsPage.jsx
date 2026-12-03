import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  Plus,
  Search,
  Edit3,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { requireSupabase, supabase } from '../../lib/supabaseClient';
import {
  HEARING_STATUSES,
  HEARING_TYPES,
  ROLE_PERMISSIONS,
} from '../../lib/constants';
import {
  formatDateTime,
  getErrorMessage,
  toDateTimeLocalValue,
} from '../../lib/formatters';
import StatusBadge, { DemoBadge } from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';

const PAGE_SIZE = 8;

const INITIAL_HEARING_FORM = {
  case_id: '',
  judge_id: '',
  hearing_date: '',
  courtroom: '',
  hearing_type: 'Regular Hearing',
  remarks: '',
};

export default function HearingsPage() {
  const { role, user, profile, loading: authLoading, isAuthenticated, isSupabaseConfigured } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [hearings, setHearings] = useState([]);
  const [cases, setCases] = useState([]);
  const [judges, setJudges] = useState([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState('upcoming');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [form, setForm] = useState(INITIAL_HEARING_FORM);
  const [saving, setSaving] = useState(false);

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    hearing_date: '',
    courtroom: '',
    hearing_type: 'Regular Hearing',
    status: 'Scheduled',
    remarks: '',
  });
  const [updating, setUpdating] = useState(false);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    if (authLoading || !isAuthenticated) {
      return;
    }

    setLoading(true);
    try {
      const canSchedule = ROLE_PERMISSIONS.canScheduleHearing(role);
      const [hearingsRes, casesRes, judgesRes] = await Promise.all([
        supabase
          .from('hearings')
          .select('*, cases(id, case_number, title, status), judges(id, full_name, court_name)')
          .order('hearing_date', { ascending: true }),
        canSchedule
          ? supabase
              .from('cases')
              .select('id, case_number, title, assigned_judge_id, courtroom')
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        canSchedule
          ? supabase
              .from('judges')
              .select('id, full_name, courtroom_number, status')
              .order('full_name')
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (hearingsRes.error) throw hearingsRes.error;
      if (casesRes.error) throw casesRes.error;
      if (judgesRes.error) throw judgesRes.error;

      setHearings(hearingsRes.data || []);
      setCases(casesRes.data || []);
      setJudges(judgesRes.data || []);
    } catch (err) {
      console.error('[OCCMS] Hearings fetch failed:', { code: err?.code, message: err?.message, role });
      toast.error(getErrorMessage(err, 'Failed to load hearings schedule.'));
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, isSupabaseConfigured, role, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (searchParams.get('new') === '1' && ROLE_PERMISSIONS.canScheduleHearing(role)) {
      setCreateOpen(true);
    }
  }, [searchParams, role]);

  const closeCreateModal = () => {
    setCreateOpen(false);
    if (searchParams.get('new')) {
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const filteredHearings = useMemo(() => {
    const now = Date.now();
    const q = searchTerm.trim().toLowerCase();

    const list = hearings.filter((h) => {
      const hTime = new Date(h.hearing_date).getTime();
      const isUpcoming =
        hTime >= now && ['Scheduled', 'In Progress'].includes(h.status);

      if (tab === 'upcoming' && !isUpcoming) return false;
      if (tab === 'previous' && isUpcoming) return false;

      const matchesQuery =
        !q ||
        h.cases?.case_number?.toLowerCase().includes(q) ||
        h.cases?.title?.toLowerCase().includes(q) ||
        h.courtroom?.toLowerCase().includes(q) ||
        h.judges?.full_name?.toLowerCase().includes(q) ||
        h.hearing_type?.toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'All' || h.status === statusFilter;
      return matchesQuery && matchesStatus;
    });

    if (tab === 'previous') {
      return [...list].sort(
        (a, b) => new Date(b.hearing_date).getTime() - new Date(a.hearing_date).getTime()
      );
    }
    return list;
  }, [hearings, tab, searchTerm, statusFilter]);

  const paginatedHearings = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredHearings.slice(start, start + PAGE_SIZE);
  }, [filteredHearings, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [tab, searchTerm, statusFilter]);

  const handleCaseSelect = (caseId) => {
    const selectedCase = cases.find((c) => c.id === caseId);
    const judge = judges.find((j) => j.id === selectedCase?.assigned_judge_id);
    setForm((prev) => ({
      ...prev,
      case_id: caseId,
      judge_id: selectedCase?.assigned_judge_id || prev.judge_id,
      courtroom:
        selectedCase?.courtroom || judge?.courtroom_number || prev.courtroom || 'Courtroom 101',
    }));
  };

  const handleJudgeSelect = (judgeId) => {
    const judge = judges.find((j) => j.id === judgeId);
    setForm((prev) => ({
      ...prev,
      judge_id: judgeId,
      courtroom: judge?.courtroom_number || prev.courtroom,
    }));
  };

  const handleCreateHearing = async (e) => {
    e.preventDefault();
    if (!form.case_id || !form.hearing_date || !form.courtroom.trim()) {
      toast.warning('Please select a case, hearing date/time, and courtroom.');
      return;
    }

    setSaving(true);
    try {
      const client = requireSupabase();
      const isoDate = new Date(form.hearing_date).toISOString();

      const { error } = await client.from('hearings').insert({
        case_id: form.case_id,
        judge_id: form.judge_id || null,
        hearing_date: isoDate,
        courtroom: form.courtroom.trim(),
        hearing_type: form.hearing_type,
        status: 'Scheduled',
        remarks: form.remarks.trim() || null,
        created_by: user?.id || null,
      });
      if (error) throw error;

      await client
        .from('cases')
        .update({
          next_hearing_date: isoDate,
          courtroom: form.courtroom.trim(),
          assigned_judge_id: form.judge_id || undefined,
        })
        .eq('id', form.case_id);

      await client.from('case_history').insert({
        case_id: form.case_id,
        action_type: 'Hearing Scheduled',
        description: `${form.hearing_type} scheduled on ${formatDateTime(isoDate)} in ${form.courtroom.trim()}.`,
        performed_by: user?.id || null,
        performer_name: profile?.full_name || user?.email || 'Court Staff',
      });

      toast.success('Hearing scheduled successfully.');
      setForm(INITIAL_HEARING_FORM);
      closeCreateModal();
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to schedule hearing.'));
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (h) => {
    setEditTarget(h);
    setEditForm({
      hearing_date: toDateTimeLocalValue(h.hearing_date),
      courtroom: h.courtroom || '',
      hearing_type: h.hearing_type || 'Regular Hearing',
      status: h.status || 'Scheduled',
      remarks: h.remarks || '',
    });
  };

  const handleUpdateHearing = async (e) => {
    e.preventDefault();
    if (!editTarget) return;

    setUpdating(true);
    try {
      const client = requireSupabase();
      const isoDate = new Date(editForm.hearing_date).toISOString();

      const { error } = await client
        .from('hearings')
        .update({
          hearing_date: isoDate,
          courtroom: editForm.courtroom.trim(),
          hearing_type: editForm.hearing_type,
          status: editForm.status,
          remarks: editForm.remarks.trim() || null,
        })
        .eq('id', editTarget.id);

      if (error) throw error;

      await client.from('case_history').insert({
        case_id: editTarget.case_id,
        action_type: `Hearing ${editForm.status}`,
        description: `${editForm.hearing_type} marked as ${editForm.status}${
          editForm.remarks.trim() ? `: ${editForm.remarks.trim()}` : '.'
        }`,
        performed_by: user?.id || null,
        performer_name: profile?.full_name || user?.email || 'Court Official',
      });

      toast.success('Hearing record updated.');
      setEditTarget(null);
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update hearing.'));
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold text-navy-900">Hearing Management</h2>
          <p className="text-sm text-slate-500">
            Schedule court hearings, assign courtrooms and presiding judges, and update hearing
            outcomes.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={loadData} className="btn-secondary">
            <RefreshCw className="h-4 w-4" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          {ROLE_PERMISSIONS.canScheduleHearing(role) && (
            <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" />
              <span>Schedule Hearing</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="card p-4 space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: 'upcoming', label: 'Upcoming Hearings' },
            { id: 'previous', label: 'Previous & Completed' },
            { id: 'all', label: 'All Hearings' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-navy-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-8">
            <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Case ID, title, judge name, courtroom, or hearing type..."
              className="input-field pl-10"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field"
            >
              <option value="All">All Hearing Statuses</option>
              {HEARING_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Hearings Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading hearing docket..." />
        ) : filteredHearings.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={CalendarClock}
              title="No hearings found in this view"
              description="Adjust your search filter or schedule a new hearing."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Date &amp; Time</th>
                    <th className="px-4 py-3.5">Case</th>
                    <th className="px-4 py-3.5">Hearing Type</th>
                    <th className="px-4 py-3.5">Courtroom</th>
                    <th className="px-4 py-3.5">Presiding Judge</th>
                    <th className="px-4 py-3.5">Status</th>
                    {ROLE_PERMISSIONS.canScheduleHearing(role) && (
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedHearings.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3.5 text-xs font-bold text-navy-900 whitespace-nowrap">
                        {formatDateTime(h.hearing_date)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/cases/${h.cases?.id}`}
                            className="font-mono text-xs font-bold text-navy-800 hover:underline"
                          >
                            {h.cases?.case_number}
                          </Link>
                          {h.is_demo && <DemoBadge />}
                        </div>
                        <p className="mt-0.5 max-w-xs truncate text-xs text-slate-600">
                          {h.cases?.title}
                        </p>
                        {h.remarks && (
                          <p className="mt-0.5 max-w-xs truncate text-[11px] italic text-slate-400">
                            {h.remarks}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                        {h.hearing_type}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {h.courtroom}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {h.judges?.full_name || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge value={h.status} />
                      </td>
                      {ROLE_PERMISSIONS.canScheduleHearing(role) && (
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(h)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Update</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={currentPage}
              totalItems={filteredHearings.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>

      {/* Schedule New Hearing Modal */}
      <Modal
        isOpen={createOpen}
        onClose={closeCreateModal}
        title="Schedule New Court Hearing"
        size="md"
      >
        <form onSubmit={handleCreateHearing} className="space-y-4">
          <div>
            <label className="label-text" htmlFor="hr_case">
              Select Court Case *
            </label>
            <select
              id="hr_case"
              required
              value={form.case_id}
              onChange={(e) => handleCaseSelect(e.target.value)}
              className="input-field"
            >
              <option value="">-- Select Case --</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.case_number} — {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="hr_judge">
                Presiding Judge
              </label>
              <select
                id="hr_judge"
                value={form.judge_id}
                onChange={(e) => handleJudgeSelect(e.target.value)}
                className="input-field"
              >
                <option value="">-- Select Judge --</option>
                {judges.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.full_name} ({j.courtroom_number})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text" htmlFor="hr_courtroom">
                Courtroom *
              </label>
              <input
                id="hr_courtroom"
                type="text"
                required
                value={form.courtroom}
                onChange={(e) => setForm((p) => ({ ...p, courtroom: e.target.value }))}
                placeholder="e.g., Courtroom 101"
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="hr_date">
                Hearing Date &amp; Time *
              </label>
              <input
                id="hr_date"
                type="datetime-local"
                required
                value={form.hearing_date}
                onChange={(e) => setForm((p) => ({ ...p, hearing_date: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="hr_type">
                Hearing Stage / Type
              </label>
              <select
                id="hr_type"
                value={form.hearing_type}
                onChange={(e) => setForm((p) => ({ ...p, hearing_type: e.target.value }))}
                className="input-field"
              >
                {HEARING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="label-text" htmlFor="hr_remarks">
              Remarks / Directions
            </label>
            <textarea
              id="hr_remarks"
              rows={2}
              value={form.remarks}
              onChange={(e) => setForm((p) => ({ ...p, remarks: e.target.value }))}
              placeholder="Evidence submission, witness call, or bench instructions..."
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button type="button" onClick={closeCreateModal} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Scheduling...' : 'Schedule Hearing'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Hearing Status Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Update Hearing — ${editTarget?.cases?.case_number || ''}`}
        size="md"
      >
        <form onSubmit={handleUpdateHearing} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="ed_hr_status">
                Hearing Status *
              </label>
              <select
                id="ed_hr_status"
                value={editForm.status}
                onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}
                className="input-field"
              >
                {HEARING_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text" htmlFor="ed_hr_type">
                Hearing Type
              </label>
              <select
                id="ed_hr_type"
                value={editForm.hearing_type}
                onChange={(e) => setEditForm((p) => ({ ...p, hearing_type: e.target.value }))}
                className="input-field"
              >
                {HEARING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="ed_hr_date">
                Date &amp; Time *
              </label>
              <input
                id="ed_hr_date"
                type="datetime-local"
                required
                value={editForm.hearing_date}
                onChange={(e) => setEditForm((p) => ({ ...p, hearing_date: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="ed_hr_room">
                Courtroom *
              </label>
              <input
                id="ed_hr_room"
                type="text"
                required
                value={editForm.courtroom}
                onChange={(e) => setEditForm((p) => ({ ...p, courtroom: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="label-text" htmlFor="ed_hr_remarks">
              Judicial Remarks / Proceedings Summary
            </label>
            <textarea
              id="ed_hr_remarks"
              rows={3}
              value={editForm.remarks}
              onChange={(e) => setEditForm((p) => ({ ...p, remarks: e.target.value }))}
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button type="button" onClick={() => setEditTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={updating} className="btn-primary">
              {updating ? 'Saving...' : 'Save Hearing Update'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
