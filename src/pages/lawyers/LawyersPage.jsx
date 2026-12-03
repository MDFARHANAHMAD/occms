import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Scale,
  Plus,
  Search,
  Eye,
  Edit3,
  Trash2,
  Mail,
  Phone,
  Building2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { requireSupabase, supabase } from '../../lib/supabaseClient';
import { LAWYER_STATUSES, ROLE_PERMISSIONS } from '../../lib/constants';
import { getErrorMessage } from '../../lib/formatters';
import StatusBadge, { DemoBadge } from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';

const PAGE_SIZE = 8;

const INITIAL_LAWYER_FORM = {
  bar_registration_no: '',
  full_name: '',
  email: '',
  phone: '',
  specialization: '',
  law_firm: '',
  experience_years: 1,
  status: 'Active',
};

export default function LawyersPage() {
  const { role, loading: authLoading, isAuthenticated, isSupabaseConfigured } = useAuth();
  const toast = useToast();

  const [lawyers, setLawyers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingLawyer, setEditingLawyer] = useState(null);
  const [form, setForm] = useState(INITIAL_LAWYER_FORM);
  const [saving, setSaving] = useState(false);

  const [profileTarget, setProfileTarget] = useState(null);
  const [assignedCases, setAssignedCases] = useState([]);
  const [loadingCases, setLoadingCases] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadLawyers = useCallback(async () => {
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
        .from('lawyers')
        .select('*')
        .order('full_name', { ascending: true });
      if (error) throw error;
      setLawyers(data || []);
    } catch (err) {
      console.error('[OCCMS] Lawyers fetch failed:', { code: err?.code, message: err?.message, role });
      toast.error(getErrorMessage(err, 'Failed to fetch lawyers directory.'));
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, isSupabaseConfigured, role, toast]);

  useEffect(() => {
    loadLawyers();
  }, [loadLawyers]);

  const filteredLawyers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return lawyers.filter((l) => {
      const matchesQ =
        !q ||
        l.full_name?.toLowerCase().includes(q) ||
        l.bar_registration_no?.toLowerCase().includes(q) ||
        l.specialization?.toLowerCase().includes(q) ||
        l.law_firm?.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'All' || l.status === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [lawyers, searchTerm, statusFilter]);

  const paginatedLawyers = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredLawyers.slice(start, start + PAGE_SIZE);
  }, [filteredLawyers, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter]);

  const openAddModal = () => {
    setEditingLawyer(null);
    setForm(INITIAL_LAWYER_FORM);
    setFormModalOpen(true);
  };

  const openEditModal = (lawyer) => {
    setEditingLawyer(lawyer);
    setForm({
      bar_registration_no: lawyer.bar_registration_no || '',
      full_name: lawyer.full_name || '',
      email: lawyer.email || '',
      phone: lawyer.phone || '',
      specialization: lawyer.specialization || '',
      law_firm: lawyer.law_firm || '',
      experience_years: lawyer.experience_years ?? 0,
      status: lawyer.status || 'Active',
    });
    setFormModalOpen(true);
  };

  const handleSaveLawyer = async (e) => {
    e.preventDefault();
    if (!form.bar_registration_no.trim() || !form.full_name.trim() || !form.email.trim()) {
      toast.warning('Bar Registration No., Full Name, and Email are required.');
      return;
    }

    setSaving(true);
    try {
      const client = requireSupabase();
      const payload = {
        bar_registration_no: form.bar_registration_no.trim(),
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        specialization: form.specialization.trim() || 'General Practice',
        law_firm: form.law_firm.trim() || null,
        experience_years: Number(form.experience_years) || 0,
        status: form.status,
      };

      if (editingLawyer) {
        const { error } = await client
          .from('lawyers')
          .update(payload)
          .eq('id', editingLawyer.id);
        if (error) throw error;
        toast.success('Lawyer profile updated.');
      } else {
        const { error } = await client.from('lawyers').insert({ ...payload, is_demo: false });
        if (error) throw error;
        toast.success('Lawyer added to directory.');
      }

      setFormModalOpen(false);
      await loadLawyers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save lawyer record.'));
    } finally {
      setSaving(false);
    }
  };

  const openProfileModal = async (lawyer) => {
    setProfileTarget(lawyer);
    setAssignedCases([]);
    if (!supabase) return;

    setLoadingCases(true);
    try {
      const { data, error } = await supabase
        .from('case_assignments')
        .select('id, assignment_role, assigned_at, cases(id, case_number, title, case_type, status)')
        .eq('lawyer_id', lawyer.id)
        .eq('is_active', true);
      if (error) throw error;
      setAssignedCases(data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to load assigned cases for this lawyer.'));
    } finally {
      setLoadingCases(false);
    }
  };

  const handleDeleteLawyer = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const client = requireSupabase();
      const { error } = await client.from('lawyers').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success('Lawyer removed from directory.');
      setDeleteTarget(null);
      await loadLawyers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete lawyer.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold text-navy-900">Lawyer Management</h2>
          <p className="text-sm text-slate-500">
            Manage registered bar advocates, view specializations, and inspect assigned cases.
          </p>
        </div>
        {ROLE_PERMISSIONS.canManageLawyers(role) && (
          <button type="button" onClick={openAddModal} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>Add Lawyer</span>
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
              placeholder="Search by advocate name, Bar Registration No., specialization, or firm..."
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
              {LAWYER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading lawyers directory..." />
        ) : filteredLawyers.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Scale}
              title="No lawyers found"
              description="Adjust your search filter or add a new advocate to the directory."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Bar Reg. No.</th>
                    <th className="px-4 py-3.5">Advocate Name</th>
                    <th className="px-4 py-3.5">Specialization</th>
                    <th className="px-4 py-3.5">Law Firm</th>
                    <th className="px-4 py-3.5">Experience</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedLawyers.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3.5 font-mono text-xs font-bold text-navy-800 whitespace-nowrap">
                        {l.bar_registration_no}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{l.full_name}</span>
                          {l.is_demo && <DemoBadge />}
                        </div>
                        <p className="text-xs text-slate-500">{l.email}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                        {l.specialization}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">{l.law_firm || '—'}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {l.experience_years} yrs
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge value={l.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openProfileModal(l)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Profile</span>
                          </button>
                          {ROLE_PERMISSIONS.canManageLawyers(role) && (
                            <button
                              type="button"
                              onClick={() => openEditModal(l)}
                              className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                              title="Edit lawyer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {role === 'admin' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(l)}
                              className="inline-flex items-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                              title="Delete lawyer"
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
              totalItems={filteredLawyers.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>

      {/* Add / Edit Lawyer Modal */}
      <Modal
        isOpen={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingLawyer ? 'Edit Lawyer Details' : 'Register New Lawyer'}
        size="md"
      >
        <form onSubmit={handleSaveLawyer} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="lw_bar">
                Bar Registration No. *
              </label>
              <input
                id="lw_bar"
                type="text"
                required
                value={form.bar_registration_no}
                onChange={(e) => setForm((p) => ({ ...p, bar_registration_no: e.target.value }))}
                placeholder="BAR/2020/0512"
                className="input-field font-mono"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="lw_name">
                Full Name *
              </label>
              <input
                id="lw_name"
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
                placeholder="Adv. Priya Nair"
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="lw_email">
                Email Address *
              </label>
              <input
                id="lw_email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="lw_phone">
                Phone Number
              </label>
              <input
                id="lw_phone"
                type="text"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="lw_spec">
                Specialization *
              </label>
              <input
                id="lw_spec"
                type="text"
                required
                value={form.specialization}
                onChange={(e) => setForm((p) => ({ ...p, specialization: e.target.value }))}
                placeholder="Civil & Commercial Law"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="lw_firm">
                Law Firm / Chambers
              </label>
              <input
                id="lw_firm"
                type="text"
                value={form.law_firm}
                onChange={(e) => setForm((p) => ({ ...p, law_firm: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="lw_exp">
                Experience (Years)
              </label>
              <input
                id="lw_exp"
                type="number"
                min={0}
                value={form.experience_years}
                onChange={(e) => setForm((p) => ({ ...p, experience_years: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="lw_status">
                Status
              </label>
              <select
                id="lw_status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                className="input-field"
              >
                {LAWYER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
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
              {saving ? 'Saving...' : editingLawyer ? 'Save Changes' : 'Add Lawyer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Profile & Assigned Cases Modal */}
      <Modal
        isOpen={Boolean(profileTarget)}
        onClose={() => setProfileTarget(null)}
        title={profileTarget?.full_name || 'Lawyer Profile'}
        subtitle={profileTarget?.bar_registration_no}
        size="lg"
      >
        {profileTarget && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Mail className="h-4 w-4 text-navy-700" />
                <span>{profileTarget.email}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Phone className="h-4 w-4 text-navy-700" />
                <span>{profileTarget.phone || 'Not listed'}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Building2 className="h-4 w-4 text-navy-700" />
                <span>{profileTarget.law_firm || 'Independent Counsel'}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Scale className="h-4 w-4 text-navy-700" />
                <span>
                  {profileTarget.specialization} ({profileTarget.experience_years} yrs)
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-navy-900">Assigned Cases</h4>
              {loadingCases ? (
                <LoadingSpinner label="Fetching assigned cases..." />
              ) : assignedCases.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  No active case assignments found for this lawyer.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {assignedCases.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3"
                    >
                      <div>
                        <Link
                          to={`/cases/${item.cases?.id}`}
                          className="font-mono text-xs font-bold text-navy-800 hover:underline"
                        >
                          {item.cases?.case_number}
                        </Link>
                        <p className="text-sm font-semibold text-slate-800">{item.cases?.title}</p>
                        <p className="text-xs text-slate-500">Role: {item.assignment_role}</p>
                      </div>
                      <StatusBadge value={item.cases?.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteLawyer}
        loading={deleting}
        title="Remove Lawyer Record"
        message={`Are you sure you want to remove ${deleteTarget?.full_name} from the lawyers directory?`}
        confirmText="Remove Lawyer"
      />
    </div>
  );
}
