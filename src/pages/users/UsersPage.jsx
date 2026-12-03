import { useCallback, useEffect, useMemo, useState } from 'react';
import { Users, Search, ShieldCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { requireSupabase, supabase } from '../../lib/supabaseClient';
import { ROLE_META } from '../../lib/constants';
import { formatDate, getErrorMessage } from '../../lib/formatters';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';

const PAGE_SIZE = 10;

export default function UsersPage() {
  const { user, refreshProfile, loading: authLoading, isAuthenticated, isSupabaseConfigured } = useAuth();
  const toast = useToast();

  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);

  const [pendingRoleChange, setPendingRoleChange] = useState(null);
  const [updating, setUpdating] = useState(false);

  const loadProfiles = useCallback(async () => {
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
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setProfiles(data || []);
    } catch (err) {
      console.error('[OCCMS] Users fetch failed:', { code: err?.code, message: err?.message });
      toast.error(getErrorMessage(err, 'Failed to load user accounts.'));
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, isSupabaseConfigured, toast]);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return profiles.filter((p) => {
      const matchesQ =
        !q ||
        p.full_name?.toLowerCase().includes(q) ||
        p.email?.toLowerCase().includes(q);
      const matchesRole = roleFilter === 'All' || p.role === roleFilter;
      return matchesQ && matchesRole;
    });
  }, [profiles, searchTerm, roleFilter]);

  const paginatedProfiles = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredProfiles.slice(start, start + PAGE_SIZE);
  }, [filteredProfiles, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, roleFilter]);

  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    setUpdating(true);
    try {
      const client = requireSupabase();
      const { target, newRole, toggleActive } = pendingRoleChange;

      const updateFields = {};
      if (newRole) updateFields.role = newRole;
      if (typeof toggleActive === 'boolean') updateFields.is_active = toggleActive;

      const { error } = await client
        .from('profiles')
        .update(updateFields)
        .eq('id', target.id);

      if (error) throw error;

      toast.success(`Updated account permissions for ${target.full_name}.`);
      if (target.id === user?.id) {
        await refreshProfile();
      }
      setPendingRoleChange(null);
      await loadProfiles();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to update user role.'));
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold text-navy-900">User &amp; Role Management</h2>
          <p className="text-sm text-slate-500">
            Administer registered portal accounts, assign judicial/staff roles, and manage access
            status.
          </p>
        </div>
        <button type="button" onClick={loadProfiles} className="btn-secondary">
          <RefreshCw className="h-4 w-4" />
          <span>Refresh Users</span>
        </button>
      </div>

      {/* Role Summary Pills */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {Object.entries(ROLE_META).map(([key, meta]) => {
          const count = profiles.filter((p) => p.role === key).length;
          return (
            <div key={key} className="card p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-navy-700" />
                <span>{meta.shortLabel}</span>
              </div>
              <p className="mt-1.5 text-2xl font-extrabold text-navy-900">{count}</p>
            </div>
          );
        })}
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
              placeholder="Search registered users by name or email..."
              className="input-field pl-10"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="input-field"
            >
              <option value="All">All Roles</option>
              {Object.entries(ROLE_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading registered portal accounts..." />
        ) : filteredProfiles.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="No user profiles found"
              description="Registered users appear here automatically once they sign up through Supabase Auth."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">User</th>
                    <th className="px-4 py-3.5">Phone</th>
                    <th className="px-4 py-3.5">Current Role</th>
                    <th className="px-4 py-3.5">Change Role</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedProfiles.map((p) => {
                    const meta = ROLE_META[p.role] || ROLE_META.citizen;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900">
                            {p.full_name}
                            {p.id === user?.id && (
                              <span className="ml-2 rounded bg-navy-100 px-1.5 py-0.5 text-[10px] font-bold text-navy-800">
                                YOU
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">{p.email}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">{p.phone || '—'}</td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            value={p.role}
                            onChange={(e) =>
                              setPendingRoleChange({
                                target: p,
                                newRole: e.target.value,
                              })
                            }
                            className="input-field py-1.5 text-xs"
                            aria-label={`Change role for ${p.full_name}`}
                          >
                            {Object.entries(ROLE_META).map(([key, m]) => (
                              <option key={key} value={key}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPendingRoleChange({
                                target: p,
                                toggleActive: !p.is_active,
                              })
                            }
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              p.is_active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-rose-200 bg-rose-50 text-rose-700'
                            }`}
                          >
                            {p.is_active ? 'Active' : 'Disabled'}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(p.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={currentPage}
              totalItems={filteredProfiles.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingRoleChange)}
        onClose={() => setPendingRoleChange(null)}
        onConfirm={handleConfirmRoleChange}
        loading={updating}
        variant="warning"
        title="Confirm Account Access Update"
        message={
          pendingRoleChange?.newRole
            ? `Change role for ${pendingRoleChange.target.full_name} to "${
                ROLE_META[pendingRoleChange.newRole]?.label
              }"?`
            : `${pendingRoleChange?.toggleActive ? 'Enable' : 'Disable'} portal access for ${
                pendingRoleChange?.target.full_name
              }?`
        }
        confirmText="Save Update"
      />
    </div>
  );
}
