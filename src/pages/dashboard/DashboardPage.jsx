import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Clock,
  Scale,
  CheckCircle2,
  CalendarClock,
  Gavel,
  FileText,
  Users,
  ArrowRight,
  PlusCircle,
  SearchCheck,
  Activity,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabaseClient';
import { ROLE_META, ROLE_PERMISSIONS } from '../../lib/constants';
import { formatDate, formatDateTime, getErrorMessage } from '../../lib/formatters';
import StatusBadge, { DemoBadge } from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';

export default function DashboardPage() {
  const { role, profile, user, loading: authLoading, isAuthenticated, isSupabaseConfigured } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    totalCases: 0,
    pendingCases: 0,
    ongoingCases: 0,
    completedCases: 0,
    unassignedCases: 0,
    totalJudges: 0,
    totalLawyers: 0,
    totalDocuments: 0,
  });
  const [upcomingHearings, setUpcomingHearings] = useState([]);
  const [recentHistory, setRecentHistory] = useState([]);
  const [recentCases, setRecentCases] = useState([]);
  const [categoryCounts, setCategoryCounts] = useState([]);

  useEffect(() => {
    let mounted = true;

    async function loadDashboard() {
      if (!isSupabaseConfigured || !supabase) {
        setLoading(false);
        return;
      }

      if (authLoading || !isAuthenticated) {
        return;
      }

      setLoading(true);
      setError('');

      try {
        const nowIso = new Date().toISOString();

        const [
          casesRes,
          hearingsRes,
          historyRes,
          judgesRes,
          lawyersRes,
          docsRes,
        ] = await Promise.all([
          supabase
            .from('cases')
            .select(
              'id, case_number, title, case_type, status, priority, filing_date, assigned_judge_id, courtroom, next_hearing_date, is_demo'
            )
            .order('created_at', { ascending: false }),
          supabase
            .from('hearings')
            .select(
              'id, hearing_date, courtroom, hearing_type, status, is_demo, cases(id, case_number, title), judges(full_name)'
            )
            .gte('hearing_date', nowIso)
            .in('status', ['Scheduled', 'In Progress'])
            .order('hearing_date', { ascending: true })
            .limit(6),
          supabase
            .from('case_history')
            .select(
              'id, action_type, description, new_status, performer_name, created_at, is_demo, cases(id, case_number, title)'
            )
            .order('created_at', { ascending: false })
            .limit(8),
          supabase.from('judges').select('id', { count: 'exact', head: true }),
          supabase.from('lawyers').select('id', { count: 'exact', head: true }),
          supabase.from('documents').select('id', { count: 'exact', head: true }),
        ]);

        if (casesRes.error) throw casesRes.error;
        if (hearingsRes.error) throw hearingsRes.error;
        if (historyRes.error) throw historyRes.error;
        if (judgesRes.error) throw judgesRes.error;
        if (lawyersRes.error) throw lawyersRes.error;
        if (docsRes.error) throw docsRes.error;

        const allCases = casesRes.data || [];
        const pendingStatuses = ['Pending', 'Under Review'];
        const ongoingStatuses = ['Ongoing', 'Adjourned', 'Judgment Reserved'];
        const completedStatuses = ['Completed', 'Dismissed'];

        const catMap = {};
        allCases.forEach((c) => {
          catMap[c.case_type] = (catMap[c.case_type] || 0) + 1;
        });
        const sortedCats = Object.entries(catMap)
          .map(([type, count]) => ({ type, count }))
          .sort((a, b) => b.count - a.count);

        if (!mounted) return;

        setStats({
          totalCases: allCases.length,
          pendingCases: allCases.filter((c) => pendingStatuses.includes(c.status)).length,
          ongoingCases: allCases.filter((c) => ongoingStatuses.includes(c.status)).length,
          completedCases: allCases.filter((c) => completedStatuses.includes(c.status)).length,
          unassignedCases: allCases.filter((c) => !c.assigned_judge_id).length,
          totalJudges: judgesRes.count || 0,
          totalLawyers: lawyersRes.count || 0,
          totalDocuments: docsRes.count || 0,
        });

        setRecentCases(allCases.slice(0, 5));
        setUpcomingHearings(hearingsRes.data || []);
        setRecentHistory(historyRes.data || []);
        setCategoryCounts(sortedCats);
      } catch (err) {
        console.error('[OCCMS] Dashboard query failed:', {
          code: err?.code,
          message: err?.message,
          role,
        });
        if (mounted) {
          setError(getErrorMessage(err, 'Unable to load dashboard analytics from Supabase.'));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadDashboard();
    return () => {
      mounted = false;
    };
  }, [authLoading, isAuthenticated, isSupabaseConfigured, user?.id, role]);

  const roleMeta = ROLE_META[role] || ROLE_META.citizen;

  const quickActions = [
    {
      label: 'Register New Case',
      description: 'File a new court case & generate ID',
      to: '/cases?new=1',
      icon: PlusCircle,
      show: ROLE_PERMISSIONS.canRegisterCase(role),
    },
    {
      label: 'Schedule Hearing',
      description: 'Assign courtroom, date & presiding judge',
      to: '/hearings?new=1',
      icon: CalendarClock,
      show: ROLE_PERMISSIONS.canScheduleHearing(role),
    },
    {
      label: 'Upload Document',
      description: 'Attach petitions, orders or evidence',
      to: '/documents?new=1',
      icon: FileText,
      show: ROLE_PERMISSIONS.canUploadDocument(role),
    },
    {
      label: 'Track Case Status',
      description: 'Search public docket & hearing history',
      to: '/track',
      icon: SearchCheck,
      show: true,
    },
    {
      label: 'Manage User Roles',
      description: 'Assign judiciary & staff access roles',
      to: '/users',
      icon: Users,
      show: ROLE_PERMISSIONS.canManageUsers(role),
    },
  ].filter((a) => a.show);

  if (loading) {
    return <LoadingSpinner label="Loading judiciary dashboard from Supabase..." />;
  }

  return (
    <div className="space-y-6">
      {/* Role Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 p-6 text-white shadow-md">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/30">
              {roleMeta.label} Workspace
            </span>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight">
              Welcome, {profile?.full_name || user?.email || 'Judiciary User'}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-navy-200">{roleMeta.description}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {ROLE_PERMISSIONS.canRegisterCase(role) && (
              <Link
                to="/cases?new=1"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-navy-950 shadow-sm transition hover:bg-amber-400"
              >
                <PlusCircle className="h-4 w-4" />
                <span>File New Case</span>
              </Link>
            )}
            <Link
              to="/cases"
              className="inline-flex items-center gap-2 rounded-xl border border-navy-600 bg-navy-800/80 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700"
            >
              <span>View Case Docket</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-bold">Database Query Error</p>
            <p className="text-xs">{error}</p>
          </div>
        </div>
      )}

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Cases
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
              <Briefcase className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-navy-900">{stats.totalCases}</p>
          <p className="mt-1 text-xs text-slate-500">Registered cases in accessible docket</p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pending / Review
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-amber-700">{stats.pendingCases}</p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.unassignedCases} awaiting judge assignment
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Ongoing Proceedings
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Scale className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-blue-700">{stats.ongoingCases}</p>
          <p className="mt-1 text-xs text-slate-500">Active hearings, adjourned &amp; reserved</p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Completed / Closed
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-emerald-700">{stats.completedCases}</p>
          <p className="mt-1 text-xs text-slate-500">Disposed or dismissed matters</p>
        </div>
      </div>

      {/* Role-Specific Secondary Highlights */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link to="/judges" className="card flex items-center gap-4 p-4 transition hover:border-navy-300">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-amber-400">
            <Gavel className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Judicial Bench</p>
            <p className="text-xl font-bold text-navy-900">{stats.totalJudges} Judges</p>
          </div>
        </Link>

        <Link to="/lawyers" className="card flex items-center gap-4 p-4 transition hover:border-navy-300">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Bar Directory</p>
            <p className="text-xl font-bold text-navy-900">{stats.totalLawyers} Advocates</p>
          </div>
        </Link>

        <Link to="/documents" className="card flex items-center gap-4 p-4 transition hover:border-navy-300">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Case Vault</p>
            <p className="text-xl font-bold text-navy-900">{stats.totalDocuments} Documents</p>
          </div>
        </Link>
      </div>

      {/* Quick Navigation */}
      <div className="card p-5">
        <h3 className="text-sm font-bold uppercase tracking-wider text-navy-900">
          Quick Module Navigation
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <Link
                key={act.label}
                to={act.to}
                className="group flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-navy-400 hover:bg-white hover:shadow-sm"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-800 text-amber-400 transition group-hover:bg-navy-900">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-navy-900">{act.label}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{act.description}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Main Content Split: Upcoming Hearings & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Upcoming Hearings */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-navy-700" />
              <h3 className="text-base font-bold text-navy-900">Upcoming Hearings</h3>
            </div>
            <Link to="/hearings" className="text-xs font-semibold text-navy-700 hover:underline">
              View All Hearings
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {upcomingHearings.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={CalendarClock}
                  title="No upcoming hearings scheduled"
                  description="Scheduled court hearings will appear here once docketed."
                />
              </div>
            ) : (
              upcomingHearings.map((h) => (
                <div key={h.id} className="flex items-start justify-between gap-4 px-5 py-3.5 hover:bg-slate-50">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/cases/${h.cases?.id}`}
                        className="text-xs font-bold text-navy-800 hover:underline"
                      >
                        {h.cases?.case_number || 'Case'}
                      </Link>
                      {h.is_demo && <DemoBadge />}
                      <StatusBadge value={h.status} />
                    </div>
                    <p className="mt-0.5 truncate text-sm font-semibold text-slate-800">
                      {h.cases?.title || 'Court Hearing'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {h.hearing_type} &bull; {h.courtroom} &bull;{' '}
                      {h.judges?.full_name || 'Judge Pending'}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-bold text-navy-900">
                      {formatDateTime(h.hearing_date)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Case Activities */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-navy-700" />
              <h3 className="text-base font-bold text-navy-900">Recent Case Activities</h3>
            </div>
            <Link to="/cases" className="text-xs font-semibold text-navy-700 hover:underline">
              Explore Cases
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {recentHistory.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Activity}
                  title="No recent activity recorded"
                  description="Case filings, assignments, and status updates are automatically logged here."
                />
              </div>
            ) : (
              recentHistory.map((item) => (
                <div key={item.id} className="px-5 py-3.5 hover:bg-slate-50">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-navy-50 px-2 py-0.5 text-[11px] font-bold text-navy-800">
                        {item.action_type}
                      </span>
                      {item.is_demo && <DemoBadge />}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-700">{item.description}</p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <Link
                      to={`/cases/${item.cases?.id}`}
                      className="font-semibold text-navy-700 hover:underline"
                    >
                      {item.cases?.case_number}
                    </Link>
                    <span>By {item.performer_name || 'Court Registry'}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Split: Case Distribution & Recent Docket */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Category Distribution */}
        <div className="card p-5">
          <h3 className="text-base font-bold text-navy-900">Cases by Category</h3>
          <p className="mt-0.5 text-xs text-slate-500">Distribution across court jurisdictions</p>
          <div className="mt-4 space-y-3">
            {categoryCounts.length === 0 ? (
              <p className="text-xs text-slate-500">No case category data yet.</p>
            ) : (
              categoryCounts.map((item) => {
                const pct = stats.totalCases
                  ? Math.round((item.count / stats.totalCases) * 100)
                  : 0;
                return (
                  <div key={item.type}>
                    <div className="flex justify-between text-xs font-semibold text-slate-700">
                      <span>{item.type}</span>
                      <span>
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-navy-800"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Latest Registered Cases */}
        <div className="card overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h3 className="text-base font-bold text-navy-900">Latest Registered Cases</h3>
            <Link to="/cases" className="text-xs font-semibold text-navy-700 hover:underline">
              Full Registry &rarr;
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Case ID</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Filed</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentCases.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No cases found in database.
                    </td>
                  </tr>
                ) : (
                  recentCases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-navy-800">
                        <Link to={`/cases/${c.id}`} className="hover:underline">
                          {c.case_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        <div className="flex items-center gap-2">
                          <span className="max-w-xs truncate">{c.title}</span>
                          {c.is_demo && <DemoBadge />}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{c.case_type}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDate(c.filing_date)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={c.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
