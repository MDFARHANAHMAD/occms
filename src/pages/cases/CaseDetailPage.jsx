import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Gavel,
  Scale,
  CalendarClock,
  FileText,
  History,
  UserPlus,
  Trash2,
  Download,
  Upload,
  CheckCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { requireSupabase, supabase } from '../../lib/supabaseClient';
import {
  ASSIGNMENT_ROLES,
  CASE_STATUSES,
  DOCUMENT_TYPES,
  HEARING_TYPES,
  ROLE_PERMISSIONS,
} from '../../lib/constants';
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  getErrorMessage,
} from '../../lib/formatters';
import StatusBadge, { DemoBadge } from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';

export default function CaseDetailPage() {
  const { id } = useParams();
  const { role, user, profile, loading: authLoading, isAuthenticated, isSupabaseConfigured } = useAuth();
  const toast = useToast();

  const [caseData, setCaseData] = useState(null);
  const [judges, setJudges] = useState([]);
  const [lawyers, setLawyers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [hearings, setHearings] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  // Quick update states
  const [selectedStatus, setSelectedStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [selectedJudgeId, setSelectedJudgeId] = useState('');
  const [courtroomInput, setCourtroomInput] = useState('');
  const [assigningJudge, setAssigningJudge] = useState(false);

  // Assign Lawyer Modal
  const [lawyerModalOpen, setLawyerModalOpen] = useState(false);
  const [lawyerForm, setLawyerForm] = useState({
    lawyer_id: '',
    assignment_role: 'Petitioner Counsel',
    notes: '',
  });
  const [savingLawyer, setSavingLawyer] = useState(false);

  // Schedule Hearing Modal
  const [hearingModalOpen, setHearingModalOpen] = useState(false);
  const [hearingForm, setHearingForm] = useState({
    hearing_date: '',
    courtroom: '',
    hearing_type: 'Regular Hearing',
    remarks: '',
  });
  const [savingHearing, setSavingHearing] = useState(false);

  // Upload Document Modal
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    title: '',
    document_type: 'Petition',
    is_confidential: false,
    file: null,
  });
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [removeAssignmentTarget, setRemoveAssignmentTarget] = useState(null);
  const [removingAssignment, setRemovingAssignment] = useState(false);

  const loadCaseDetails = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !id) {
      setLoading(false);
      return;
    }

    if (authLoading || !isAuthenticated) {
      return;
    }

    setLoading(true);
    try {
      const canAssign = ROLE_PERMISSIONS.canAssignJudgeOrLawyer(role);
      const [
        caseRes,
        judgesRes,
        lawyersRes,
        assignRes,
        hearingsRes,
        docsRes,
        historyRes,
      ] = await Promise.all([
        supabase.from('cases').select('*, judges(*)').eq('id', id).single(),
        canAssign
          ? supabase.from('judges').select('*').order('full_name')
          : Promise.resolve({ data: [], error: null }),
        canAssign
          ? supabase.from('lawyers').select('*').eq('status', 'Active').order('full_name')
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from('case_assignments')
          .select('*, lawyers(*)')
          .eq('case_id', id)
          .eq('is_active', true)
          .order('assigned_at', { ascending: false }),
        supabase
          .from('hearings')
          .select('*, judges(full_name)')
          .eq('case_id', id)
          .order('hearing_date', { ascending: false }),
        supabase
          .from('documents')
          .select('*')
          .eq('case_id', id)
          .order('created_at', { ascending: false }),
        supabase
          .from('case_history')
          .select('*')
          .eq('case_id', id)
          .order('created_at', { ascending: false }),
      ]);

      if (caseRes.error) throw caseRes.error;
      if (judgesRes.error) throw judgesRes.error;
      if (lawyersRes.error) throw lawyersRes.error;
      if (assignRes.error) throw assignRes.error;
      if (hearingsRes.error) throw hearingsRes.error;
      if (docsRes.error) throw docsRes.error;
      if (historyRes.error) throw historyRes.error;

      setCaseData(caseRes.data);
      setSelectedStatus(caseRes.data.status);
      setSelectedJudgeId(caseRes.data.assigned_judge_id || '');
      setCourtroomInput(caseRes.data.courtroom || caseRes.data.judges?.courtroom_number || '');
      setHearingForm((prev) => ({
        ...prev,
        courtroom: caseRes.data.courtroom || caseRes.data.judges?.courtroom_number || 'Courtroom 101',
      }));

      setJudges(judgesRes.data || []);
      setLawyers(lawyersRes.data || []);
      setAssignments(assignRes.data || []);
      setHearings(hearingsRes.data || []);
      setDocuments(docsRes.data || []);
      setHistory(historyRes.data || []);
    } catch (err) {
      console.error('[OCCMS] Case details fetch failed:', { code: err?.code, message: err?.message, role });
      toast.error(getErrorMessage(err, 'Unable to load case details.'));
    } finally {
      setLoading(false);
    }
  }, [authLoading, id, isAuthenticated, isSupabaseConfigured, role, toast]);

  useEffect(() => {
    loadCaseDetails();
  }, [loadCaseDetails]);

  const performerName = profile?.full_name || user?.email || 'Court Official';

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!caseData || selectedStatus === caseData.status && !statusNote.trim()) return;

    setUpdatingStatus(true);
    try {
      const client = requireSupabase();
      const { error } = await client
        .from('cases')
        .update({ status: selectedStatus })
        .eq('id', caseData.id);
      if (error) throw error;

      await client.from('case_history').insert({
        case_id: caseData.id,
        action_type: 'Status Updated',
        description:
          statusNote.trim() ||
          `Case status changed from ${caseData.status} to ${selectedStatus}.`,
        previous_status: caseData.status,
        new_status: selectedStatus,
        performed_by: user?.id || null,
        performer_name: performerName,
      });

      toast.success(`Case status updated to ${selectedStatus}.`);
      setStatusNote('');
      await loadCaseDetails();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update case status.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAssignJudge = async (e) => {
    e.preventDefault();
    if (!caseData) return;

    setAssigningJudge(true);
    try {
      const client = requireSupabase();
      const judgeObj = judges.find((j) => j.id === selectedJudgeId);
      const nextCourtroom = courtroomInput.trim() || judgeObj?.courtroom_number || null;

      const { error } = await client
        .from('cases')
        .update({
          assigned_judge_id: selectedJudgeId || null,
          courtroom: nextCourtroom,
          status:
            selectedJudgeId && caseData.status === 'Pending'
              ? 'Under Review'
              : caseData.status,
        })
        .eq('id', caseData.id);

      if (error) throw error;

      await client.from('case_history').insert({
        case_id: caseData.id,
        action_type: 'Judge Assigned',
        description: judgeObj
          ? `Assigned to ${judgeObj.full_name} (${nextCourtroom || judgeObj.courtroom_number}).`
          : 'Presiding judge assignment cleared.',
        previous_status: caseData.status,
        new_status:
          selectedJudgeId && caseData.status === 'Pending' ? 'Under Review' : caseData.status,
        performed_by: user?.id || null,
        performer_name: performerName,
      });

      toast.success('Judicial bench assignment saved.');
      await loadCaseDetails();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to assign judge.'));
    } finally {
      setAssigningJudge(false);
    }
  };

  const handleAssignLawyer = async (e) => {
    e.preventDefault();
    if (!lawyerForm.lawyer_id) {
      toast.warning('Please select a lawyer to assign.');
      return;
    }

    setSavingLawyer(true);
    try {
      const client = requireSupabase();
      const lawyerObj = lawyers.find((l) => l.id === lawyerForm.lawyer_id);

      const { error } = await client.from('case_assignments').insert({
        case_id: caseData.id,
        lawyer_id: lawyerForm.lawyer_id,
        assignment_role: lawyerForm.assignment_role,
        notes: lawyerForm.notes.trim() || null,
        assigned_by: user?.id || null,
      });
      if (error) throw error;

      await client.from('case_history').insert({
        case_id: caseData.id,
        action_type: 'Lawyer Assigned',
        description: `${lawyerObj?.full_name || 'Advocate'} assigned as ${lawyerForm.assignment_role}.`,
        performed_by: user?.id || null,
        performer_name: performerName,
      });

      toast.success('Lawyer assigned to case.');
      setLawyerModalOpen(false);
      setLawyerForm({ lawyer_id: '', assignment_role: 'Petitioner Counsel', notes: '' });
      await loadCaseDetails();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to assign lawyer.'));
    } finally {
      setSavingLawyer(false);
    }
  };

  const handleRemoveAssignment = async () => {
    if (!removeAssignmentTarget) return;
    setRemovingAssignment(true);
    try {
      const client = requireSupabase();
      const { error } = await client
        .from('case_assignments')
        .delete()
        .eq('id', removeAssignmentTarget.id);
      if (error) throw error;
      toast.success('Lawyer assignment removed.');
      setRemoveAssignmentTarget(null);
      await loadCaseDetails();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to remove lawyer assignment.'));
    } finally {
      setRemovingAssignment(false);
    }
  };

  const handleScheduleHearing = async (e) => {
    e.preventDefault();
    if (!hearingForm.hearing_date || !hearingForm.courtroom.trim()) {
      toast.warning('Please specify hearing date/time and courtroom.');
      return;
    }

    setSavingHearing(true);
    try {
      const client = requireSupabase();
      const isoDate = new Date(hearingForm.hearing_date).toISOString();

      const { error } = await client.from('hearings').insert({
        case_id: caseData.id,
        judge_id: caseData.assigned_judge_id || null,
        hearing_date: isoDate,
        courtroom: hearingForm.courtroom.trim(),
        hearing_type: hearingForm.hearing_type,
        status: 'Scheduled',
        remarks: hearingForm.remarks.trim() || null,
        created_by: user?.id || null,
      });
      if (error) throw error;

      // Sync next_hearing_date on cases table
      await client
        .from('cases')
        .update({
          next_hearing_date: isoDate,
          courtroom: hearingForm.courtroom.trim(),
          status: ['Pending', 'Under Review'].includes(caseData.status)
            ? 'Ongoing'
            : caseData.status,
        })
        .eq('id', caseData.id);

      await client.from('case_history').insert({
        case_id: caseData.id,
        action_type: 'Hearing Scheduled',
        description: `${hearingForm.hearing_type} scheduled for ${formatDateTime(isoDate)} in ${hearingForm.courtroom.trim()}.`,
        performed_by: user?.id || null,
        performer_name: performerName,
      });

      toast.success('Hearing scheduled and case docket updated.');
      setHearingModalOpen(false);
      setHearingForm((prev) => ({ ...prev, hearing_date: '', remarks: '' }));
      await loadCaseDetails();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to schedule hearing.'));
    } finally {
      setSavingHearing(false);
    }
  };

  const handleUploadDocument = async (e) => {
    e.preventDefault();
    if (!docForm.title.trim() || !docForm.file) {
      toast.warning('Please provide a document title and select a file.');
      return;
    }

    setUploadingDoc(true);
    try {
      const client = requireSupabase();
      const file = docForm.file;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `${caseData.id}/${Date.now()}_${safeName}`;

      const { error: uploadError } = await client.storage
        .from('case-documents')
        .upload(filePath, file, { upsert: false });

      if (uploadError) throw uploadError;

      const { error: dbError } = await client.from('documents').insert({
        case_id: caseData.id,
        title: docForm.title.trim(),
        document_type: docForm.document_type,
        file_name: file.name,
        file_path: filePath,
        file_size: file.size,
        mime_type: file.type || 'application/octet-stream',
        uploaded_by: user?.id || null,
        uploader_name: performerName,
        is_confidential: docForm.is_confidential,
      });

      if (dbError) throw dbError;

      await client.from('case_history').insert({
        case_id: caseData.id,
        action_type: 'Document Uploaded',
        description: `Uploaded ${docForm.document_type}: "${docForm.title.trim()}" (${file.name}).`,
        performed_by: user?.id || null,
        performer_name: performerName,
      });

      toast.success('Document uploaded to Supabase Storage and linked to case.');
      setDocModalOpen(false);
      setDocForm({ title: '', document_type: 'Petition', is_confidential: false, file: null });
      await loadCaseDetails();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to upload document.'));
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDownloadDocument = async (doc) => {
    try {
      const client = requireSupabase();
      const { data, error } = await client.storage
        .from('case-documents')
        .createSignedUrl(doc.file_path, 120);
      if (error) throw error;
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to generate secure download link.'));
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading complete case record..." />;
  }

  if (!caseData) {
    return (
      <div className="card p-8 text-center">
        <p className="text-base font-bold text-slate-800">Case record not found or inaccessible.</p>
        <Link to="/cases" className="btn-primary mt-4 inline-flex">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Case Management</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Case Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/cases"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Case Registry</span>
        </Link>
        <div className="flex flex-wrap gap-2">
          {ROLE_PERMISSIONS.canScheduleHearing(role) && (
            <button
              type="button"
              onClick={() => setHearingModalOpen(true)}
              className="btn-secondary"
            >
              <CalendarClock className="h-4 w-4" />
              <span>Schedule Hearing</span>
            </button>
          )}
          {ROLE_PERMISSIONS.canUploadDocument(role) && (
            <button type="button" onClick={() => setDocModalOpen(true)} className="btn-primary">
              <Upload className="h-4 w-4" />
              <span>Upload Document</span>
            </button>
          )}
        </div>
      </div>

      {/* Case Header Card */}
      <div className="card p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-lg bg-navy-900 px-3 py-1 font-mono text-xs font-bold text-amber-400">
                {caseData.case_number}
              </span>
              {caseData.is_demo && <DemoBadge />}
              <StatusBadge value={caseData.status} />
              <StatusBadge value={caseData.priority} />
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {caseData.case_type}
              </span>
            </div>
            <h2 className="mt-3 text-2xl font-extrabold text-navy-900">{caseData.title}</h2>
            <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600">
              {caseData.description}
            </p>
          </div>
          <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <p className="font-semibold text-slate-500">Filing Date</p>
            <p className="mt-0.5 text-sm font-bold text-navy-900">
              {formatDate(caseData.filing_date)}
            </p>
            <p className="mt-2 font-semibold text-slate-500">Next Hearing</p>
            <p className="mt-0.5 text-sm font-bold text-navy-800">
              {caseData.next_hearing_date ? formatDateTime(caseData.next_hearing_date) : 'Not Scheduled'}
            </p>
          </div>
        </div>

        {/* Parties Info */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-navy-800">
              Applicant / Petitioner
            </p>
            <p className="mt-1.5 text-base font-bold text-slate-900">{caseData.applicant_name}</p>
            <p className="mt-1 text-xs text-slate-600">
              {caseData.applicant_email || 'No email'} &bull;{' '}
              {caseData.applicant_phone || 'No phone'}
            </p>
            {caseData.applicant_address && (
              <p className="mt-1 text-xs text-slate-500">{caseData.applicant_address}</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-navy-800">
              Opposite Party / Respondent
            </p>
            <p className="mt-1.5 text-base font-bold text-slate-900">
              {caseData.opposite_party_name}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {caseData.opposite_party_contact || 'No contact provided'}
            </p>
            {caseData.opposite_party_address && (
              <p className="mt-1 text-xs text-slate-500">{caseData.opposite_party_address}</p>
            )}
          </div>
        </div>
      </div>

      {/* Judicial Controls: Status Update & Judge Assignment */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Presiding Judge Card */}
        <div className="card p-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Gavel className="h-5 w-5 text-navy-700" />
            <h3 className="text-base font-bold text-navy-900">Presiding Judge &amp; Courtroom</h3>
          </div>
          <div className="mt-4">
            {caseData.judges ? (
              <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-3.5 text-sm">
                <p className="font-bold text-navy-900">{caseData.judges.full_name}</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {caseData.judges.court_name} &bull;{' '}
                  {caseData.courtroom || caseData.judges.courtroom_number}
                </p>
              </div>
            ) : (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
                No judge assigned to this case yet.
              </p>
            )}

            {ROLE_PERMISSIONS.canAssignJudgeOrLawyer(role) && (
              <form onSubmit={handleAssignJudge} className="mt-4 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label-text" htmlFor="assign_judge">
                      Select Judge
                    </label>
                    <select
                      id="assign_judge"
                      value={selectedJudgeId}
                      onChange={(e) => {
                        const jId = e.target.value;
                        setSelectedJudgeId(jId);
                        const j = judges.find((item) => item.id === jId);
                        if (j) setCourtroomInput(j.courtroom_number);
                      }}
                      className="input-field"
                    >
                      <option value="">-- Unassigned --</option>
                      {judges.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.full_name} ({j.status})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label-text" htmlFor="courtroom_input">
                      Courtroom
                    </label>
                    <input
                      id="courtroom_input"
                      type="text"
                      value={courtroomInput}
                      onChange={(e) => setCourtroomInput(e.target.value)}
                      placeholder="Courtroom 101"
                      className="input-field"
                    />
                  </div>
                </div>
                <button type="submit" disabled={assigningJudge} className="btn-primary text-xs">
                  {assigningJudge ? 'Saving Assignment...' : 'Save Judge Assignment'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Case Status Update Card */}
        <div className="card p-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <CheckCircle className="h-5 w-5 text-navy-700" />
            <h3 className="text-base font-bold text-navy-900">Case Status &amp; Progression</h3>
          </div>
          {ROLE_PERMISSIONS.canUpdateCaseStatus(role) ? (
            <form onSubmit={handleUpdateStatus} className="mt-4 space-y-3">
              <div>
                <label className="label-text" htmlFor="case_status_select">
                  Current Status
                </label>
                <select
                  id="case_status_select"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="input-field"
                >
                  {CASE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-text" htmlFor="status_note">
                  Order / Status Update Note
                </label>
                <input
                  id="status_note"
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional note recorded in case history..."
                  className="input-field"
                />
              </div>
              <button type="submit" disabled={updatingStatus} className="btn-primary text-xs">
                {updatingStatus ? 'Updating...' : 'Update Case Status'}
              </button>
            </form>
          ) : (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
              Current docket status is <StatusBadge value={caseData.status} className="ml-1" />.
              Only authorized Judges, Court Staff, or Administrators can alter case status.
            </div>
          )}
        </div>
      </div>

      {/* Assigned Lawyers & Hearings */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Assigned Lawyers */}
        <div className="card p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-navy-700" />
              <h3 className="text-base font-bold text-navy-900">Assigned Counsel / Lawyers</h3>
            </div>
            {ROLE_PERMISSIONS.canAssignJudgeOrLawyer(role) && (
              <button
                type="button"
                onClick={() => setLawyerModalOpen(true)}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Assign Lawyer</span>
              </button>
            )}
          </div>

          <div className="mt-4 space-y-2.5">
            {assignments.length === 0 ? (
              <p className="text-xs text-slate-500">No lawyers assigned to this case yet.</p>
            ) : (
              assignments.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">{a.lawyers?.full_name}</p>
                    <p className="text-xs text-slate-500">
                      <span className="font-semibold text-navy-700">{a.assignment_role}</span> &bull;{' '}
                      {a.lawyers?.bar_registration_no}
                    </p>
                  </div>
                  {ROLE_PERMISSIONS.canAssignJudgeOrLawyer(role) && (
                    <button
                      type="button"
                      onClick={() => setRemoveAssignmentTarget(a)}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Remove counsel"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Hearing History */}
        <div className="card p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-navy-700" />
              <h3 className="text-base font-bold text-navy-900">Case Hearings</h3>
            </div>
            <Link to="/hearings" className="text-xs font-semibold text-navy-700 hover:underline">
              All Hearings
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {hearings.length === 0 ? (
              <p className="text-xs text-slate-500">No hearings scheduled for this case yet.</p>
            ) : (
              hearings.map((h) => (
                <div
                  key={h.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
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
                  {h.remarks && <p className="mt-1 text-xs text-slate-500">{h.remarks}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Documents & Case History Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Documents */}
        <div className="card p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-navy-700" />
              <h3 className="text-base font-bold text-navy-900">Case Documents</h3>
            </div>
            {ROLE_PERMISSIONS.canUploadDocument(role) && (
              <button
                type="button"
                onClick={() => setDocModalOpen(true)}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload</span>
              </button>
            )}
          </div>

          <div className="mt-4 space-y-2.5">
            {documents.length === 0 ? (
              <p className="text-xs text-slate-500">No documents uploaded for this case yet.</p>
            ) : (
              documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{doc.title}</p>
                    <p className="text-xs text-slate-500">
                      {doc.document_type} &bull; {formatFileSize(doc.file_size)} &bull;{' '}
                      {formatDate(doc.created_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadDocument(doc)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Case History Audit Timeline */}
        <div className="card p-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <History className="h-5 w-5 text-navy-700" />
            <h3 className="text-base font-bold text-navy-900">Case Progress &amp; Audit History</h3>
          </div>

          <div className="mt-4 space-y-4">
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">No history entries recorded yet.</p>
            ) : (
              history.map((item) => (
                <div key={item.id} className="relative border-l-2 border-navy-200 pl-4">
                  <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-navy-700" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-navy-900">{item.action_type}</span>
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{item.description}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Recorded by {item.performer_name || 'Court Registry'}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Assign Lawyer Modal */}
      <Modal
        isOpen={lawyerModalOpen}
        onClose={() => setLawyerModalOpen(false)}
        title="Assign Lawyer to Case"
        size="sm"
      >
        <form onSubmit={handleAssignLawyer} className="space-y-4">
          <div>
            <label className="label-text" htmlFor="lawyer_select">
              Select Advocate *
            </label>
            <select
              id="lawyer_select"
              required
              value={lawyerForm.lawyer_id}
              onChange={(e) => setLawyerForm((p) => ({ ...p, lawyer_id: e.target.value }))}
              className="input-field"
            >
              <option value="">-- Choose Lawyer --</option>
              {lawyers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.full_name} ({l.specialization})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text" htmlFor="assignment_role">
              Representation Role *
            </label>
            <select
              id="assignment_role"
              value={lawyerForm.assignment_role}
              onChange={(e) => setLawyerForm((p) => ({ ...p, assignment_role: e.target.value }))}
              className="input-field"
            >
              {ASSIGNMENT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text" htmlFor="lawyer_notes">
              Notes
            </label>
            <input
              id="lawyer_notes"
              type="text"
              value={lawyerForm.notes}
              onChange={(e) => setLawyerForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Optional appearance note"
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLawyerModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={savingLawyer} className="btn-primary">
              {savingLawyer ? 'Assigning...' : 'Assign Lawyer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Schedule Hearing Modal */}
      <Modal
        isOpen={hearingModalOpen}
        onClose={() => setHearingModalOpen(false)}
        title={`Schedule Hearing — ${caseData.case_number}`}
        size="md"
      >
        <form onSubmit={handleScheduleHearing} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="cd_hearing_date">
                Hearing Date &amp; Time *
              </label>
              <input
                id="cd_hearing_date"
                type="datetime-local"
                required
                value={hearingForm.hearing_date}
                onChange={(e) => setHearingForm((p) => ({ ...p, hearing_date: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="cd_courtroom">
                Courtroom *
              </label>
              <input
                id="cd_courtroom"
                type="text"
                required
                value={hearingForm.courtroom}
                onChange={(e) => setHearingForm((p) => ({ ...p, courtroom: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="label-text" htmlFor="cd_hearing_type">
              Hearing Type
            </label>
            <select
              id="cd_hearing_type"
              value={hearingForm.hearing_type}
              onChange={(e) => setHearingForm((p) => ({ ...p, hearing_type: e.target.value }))}
              className="input-field"
            >
              {HEARING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text" htmlFor="cd_remarks">
              Directions / Remarks
            </label>
            <textarea
              id="cd_remarks"
              rows={2}
              value={hearingForm.remarks}
              onChange={(e) => setHearingForm((p) => ({ ...p, remarks: e.target.value }))}
              placeholder="Notice requirements, witness attendance, or submission notes..."
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setHearingModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={savingHearing} className="btn-primary">
              {savingHearing ? 'Scheduling...' : 'Schedule Hearing'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Upload Document Modal */}
      <Modal
        isOpen={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title={`Upload Document — ${caseData.case_number}`}
        size="md"
      >
        <form onSubmit={handleUploadDocument} className="space-y-4">
          <div>
            <label className="label-text" htmlFor="cd_doc_title">
              Document Title *
            </label>
            <input
              id="cd_doc_title"
              type="text"
              required
              value={docForm.title}
              onChange={(e) => setDocForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Certified Affidavit Exhibit A"
              className="input-field"
            />
          </div>
          <div>
            <label className="label-text" htmlFor="cd_doc_type">
              Document Category
            </label>
            <select
              id="cd_doc_type"
              value={docForm.document_type}
              onChange={(e) => setDocForm((p) => ({ ...p, document_type: e.target.value }))}
              className="input-field"
            >
              {DOCUMENT_TYPES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text" htmlFor="cd_doc_file">
              Select File (PDF, Image, DOCX, TXT — Max 10MB) *
            </label>
            <input
              id="cd_doc_file"
              type="file"
              required
              onChange={(e) => setDocForm((p) => ({ ...p, file: e.target.files?.[0] || null }))}
              className="input-field file:mr-3 file:rounded-md file:border-0 file:bg-navy-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-navy-800"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={docForm.is_confidential}
              onChange={(e) => setDocForm((p) => ({ ...p, is_confidential: e.target.checked }))}
              className="rounded border-slate-300 text-navy-800"
            />
            <span>Mark as confidential (restricted to judicial officials &amp; uploader)</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDocModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={uploadingDoc} className="btn-primary">
              {uploadingDoc ? 'Uploading...' : 'Upload Document'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(removeAssignmentTarget)}
        onClose={() => setRemoveAssignmentTarget(null)}
        onConfirm={handleRemoveAssignment}
        loading={removingAssignment}
        title="Remove Assigned Lawyer"
        message={`Remove ${removeAssignmentTarget?.lawyers?.full_name} from ${caseData.case_number}?`}
        confirmText="Remove"
      />
    </div>
  );
}
