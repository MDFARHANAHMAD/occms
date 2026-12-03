import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  SearchCheck,
  Search,
  Scale,
  CalendarClock,
  Gavel,
  History,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { requireSupabase } from '../../lib/supabaseClient';
import { formatDate, formatDateTime, getErrorMessage } from '../../lib/formatters';
import StatusBadge, { DemoBadge } from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';

const PROGRESS_STAGES = [
  'Pending',
  'Under Review',
  'Ongoing',
  'Judgment Reserved',
  'Completed',
];

function getStageIndex(status) {
  if (status === 'Adjourned') return 2;
  if (status === 'Dismissed') return 4;
  const idx = PROGRESS_STAGES.indexOf(status);
  return idx >= 0 ? idx : 0;
}

export default function CaseTrackingPage() {
  const { isAuthenticated, isSupabaseConfigured } = useAuth();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selectedCase, setSelectedCase] = useState(null);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const runTrackingSearch = async (searchQuery) => {
    const trimmed = String(searchQuery || '').trim();
    if (!trimmed) {
      toast.warning('Enter a Case ID (e.g., OCCMS-2026-0001) or party name to track.');
      return;
    }

    setQuery(trimmed);
    setSearching(true);
    setHasSearched(true);
    setErrorMsg('');
    try {
      const client = requireSupabase();
      const { data, error } = await client.rpc('track_case_public', {
        p_query: trimmed,
      });
      if (error) throw error;
      const rows = data || [];
      setResults(rows);
      setSelectedCase(rows[0] || null);
    } catch (err) {
      console.error('[OCCMS] Case tracking query failed:', { code: err?.code, message: err?.message });
      const msg = getErrorMessage(err, 'Failed to query case tracking database.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    runTrackingSearch(query);
  };

  const quickSearchExample = (sampleQuery) => {
    runTrackingSearch(sampleQuery);
  };

  return (
    <div className={isAuthenticated ? 'space-y-6' : 'min-h-screen bg-slate-100'}>
      {!isAuthenticated && (
        <header className="border-b border-navy-800 bg-navy-950 text-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-400/40">
                <Scale className="h-5 w-5 text-amber-400" />
              </div>
              <div>
                <p className="text-sm font-extrabold tracking-wide">OCCMS PUBLIC PORTAL</p>
                <p className="text-[11px] text-navy-300">Citizen Case Status &amp; Hearing Tracker</p>
              </div>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-navy-950 hover:bg-amber-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Portal Sign In</span>
            </Link>
          </div>
        </header>
      )}

      <div className={isAuthenticated ? 'space-y-6' : 'mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6'}>
        {!isAuthenticated && !isSupabaseConfigured && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Supabase Not Configured:</strong> Configure <code>.env</code> and run{' '}
              <code>supabase/schema.sql</code>, <code>rls.sql</code>, and <code>seed.sql</code> to
              enable live database case tracking.
            </span>
          </div>
        )}

        {/* Search Hero Card */}
        <div className="rounded-2xl bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 p-6 text-white shadow-md sm:p-8">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
            <SearchCheck className="h-4 w-4" />
            <span>Citizen Case Tracking</span>
          </div>
          <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">
            Track Your Court Case Status &amp; Hearings
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-navy-200">
            Search live judicial records by Case ID, Applicant Name, Opposite Party, or Case Title
            to view current stage, presiding bench, upcoming hearing dates, and hearing history.
          </p>

          <form onSubmit={handleSearch} className="mt-6 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter Case ID (e.g. OCCMS-2026-0001) or party name (e.g. Sharma)..."
                className="w-full rounded-xl border border-navy-700 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold text-navy-950 transition hover:bg-amber-400 disabled:opacity-60"
            >
              {searching ? 'Searching...' : 'Track Case'}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-navy-200">
            <span>Quick test queries:</span>
            {['OCCMS-2026-0001', 'OCCMS-2026-0005', 'Sharma', 'State'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => quickSearchExample(sample)}
                className="rounded-full border border-navy-600 bg-navy-900/70 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-navy-800"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        {/* Results Section */}
        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {searching ? (
          <LoadingSpinner label="Searching judicial docket..." />
        ) : hasSearched && results.length === 0 ? (
          <div className="card p-6">
            <EmptyState
              icon={SearchCheck}
              title="No matching cases found"
              description="Verify your Case ID or party name and try again."
            />
          </div>
        ) : (
          results.length > 0 && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Matches List */}
              <div className="card overflow-hidden lg:col-span-4">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Matching Cases ({results.length})
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {results.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedCase(item)}
                      className={`w-full px-4 py-3.5 text-left transition hover:bg-slate-50 ${
                        selectedCase?.id === item.id ? 'bg-navy-50/80 ring-inset ring-2 ring-navy-600/20' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-navy-800">
                          {item.case_number}
                        </span>
                        <StatusBadge value={item.status} />
                      </div>
                      <p className="mt-1 line-clamp-1 text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.applicant_name} vs. {item.opposite_party_name}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Selected Case Detailed Tracker */}
              {selectedCase && (
                <div className="space-y-6 lg:col-span-8">
                  {/* Status & Progress Stepper */}
                  <div className="card p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-navy-900 px-3 py-1 font-mono text-xs font-bold text-amber-400">
                          {selectedCase.case_number}
                        </span>
                        {selectedCase.is_demo && <DemoBadge />}
                        <StatusBadge value={selectedCase.status} />
                      </div>
                      <span className="text-xs text-slate-500">
                        Filed on {formatDate(selectedCase.filing_date)}
                      </span>
                    </div>

                    <h3 className="mt-3 text-xl font-extrabold text-navy-900">
                      {selectedCase.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {selectedCase.applicant_name} <span className="text-slate-400">vs.</span>{' '}
                      {selectedCase.opposite_party_name} &bull; Category: {selectedCase.case_type}
                    </p>

                    {/* Progress Stepper */}
                    <div className="mt-6">
                      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                        Case Progress Stage
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                        {PROGRESS_STAGES.map((stage, idx) => {
                          const currentIdx = getStageIndex(selectedCase.status);
                          const isCompleted = idx <= currentIdx;
                          return (
                            <div
                              key={stage}
                              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                                isCompleted
                                  ? 'border-navy-700 bg-navy-900 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-400'
                              }`}
                            >
                              <CheckCircle2
                                className={`h-4 w-4 shrink-0 ${
                                  isCompleted ? 'text-amber-400' : 'text-slate-300'
                                }`}
                              />
                              <span className="truncate">{stage}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Bench & Next Hearing */}
                    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-navy-800">
                          <Gavel className="h-4 w-4" />
                          <span>Presiding Bench &amp; Courtroom</span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-slate-900">
                          {selectedCase.judge_name || 'Pending Bench Assignment'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {selectedCase.court_name || 'Court Registry'} &bull;{' '}
                          {selectedCase.courtroom || 'TBD'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-navy-800">
                          <CalendarClock className="h-4 w-4" />
                          <span>Next Scheduled Hearing</span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-slate-900">
                          {selectedCase.next_hearing_date
                            ? formatDateTime(selectedCase.next_hearing_date)
                            : 'No upcoming hearing scheduled'}
                        </p>
                        <p className="text-xs text-slate-500">
                          Priority: {selectedCase.priority}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Hearing History & Case Timeline */}
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <div className="card p-5">
                      <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
                        <CalendarClock className="h-4 w-4 text-navy-700" />
                        <h4 className="text-sm font-bold text-navy-900">Hearing History</h4>
                      </div>
                      {!selectedCase.hearings || selectedCase.hearings.length === 0 ? (
                        <p className="text-xs text-slate-500">No hearing records yet.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {selectedCase.hearings.map((h) => (
                            <div
                              key={h.id}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-navy-900">
                                  {formatDateTime(h.hearing_date)}
                                </span>
                                <StatusBadge value={h.status} />
                              </div>
                              <p className="mt-1 text-xs font-semibold text-slate-700">
                                {h.hearing_type} &bull; {h.courtroom}
                              </p>
                              {h.remarks && (
                                <p className="mt-1 text-xs text-slate-500">{h.remarks}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="card p-5">
                      <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
                        <History className="h-4 w-4 text-navy-700" />
                        <h4 className="text-sm font-bold text-navy-900">Activity Timeline</h4>
                      </div>
                      {!selectedCase.history || selectedCase.history.length === 0 ? (
                        <p className="text-xs text-slate-500">No timeline logs yet.</p>
                      ) : (
                        <div className="space-y-3">
                          {selectedCase.history.map((ev) => (
                            <div key={ev.id} className="border-l-2 border-navy-200 pl-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-navy-900">
                                  {ev.action_type}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  {formatDate(ev.created_at)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600">{ev.description}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
}
