import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FileText,
  Upload,
  Search,
  Download,
  Trash2,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { requireSupabase, supabase } from '../../lib/supabaseClient';
import { DOCUMENT_TYPES, ROLE_PERMISSIONS } from '../../lib/constants';
import { formatDateTime, formatFileSize, getErrorMessage } from '../../lib/formatters';
import { DemoBadge } from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';

const PAGE_SIZE = 8;

export default function DocumentsPage() {
  const { role, user, profile, loading: authLoading, isAuthenticated, isSupabaseConfigured } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [documents, setDocuments] = useState([]);
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);

  const [uploadOpen, setUploadOpen] = useState(searchParams.get('new') === '1');
  const [form, setForm] = useState({
    case_id: '',
    title: '',
    document_type: 'Petition',
    is_confidential: false,
    file: null,
  });
  const [uploading, setUploading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadDocuments = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    if (authLoading || !isAuthenticated) {
      return;
    }

    setLoading(true);
    try {
      const [docsRes, casesRes] = await Promise.all([
        supabase
          .from('documents')
          .select('*, cases(id, case_number, title)')
          .order('created_at', { ascending: false }),
        supabase
          .from('cases')
          .select('id, case_number, title')
          .order('created_at', { ascending: false }),
      ]);

      if (docsRes.error) throw docsRes.error;
      if (casesRes.error) throw casesRes.error;

      setDocuments(docsRes.data || []);
      setCases(casesRes.data || []);
    } catch (err) {
      console.error('[OCCMS] Documents fetch failed:', { code: err?.code, message: err?.message, role });
      toast.error(getErrorMessage(err, 'Failed to load documents.'));
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, isSupabaseConfigured, role, toast]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    if (searchParams.get('new') === '1' && ROLE_PERMISSIONS.canUploadDocument(role)) {
      setUploadOpen(true);
    }
  }, [searchParams, role]);

  const closeUploadModal = () => {
    setUploadOpen(false);
    if (searchParams.get('new')) {
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const filteredDocs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return documents.filter((d) => {
      const matchesQ =
        !q ||
        d.title?.toLowerCase().includes(q) ||
        d.file_name?.toLowerCase().includes(q) ||
        d.cases?.case_number?.toLowerCase().includes(q) ||
        d.cases?.title?.toLowerCase().includes(q);
      const matchesType = typeFilter === 'All' || d.document_type === typeFilter;
      return matchesQ && matchesType;
    });
  }, [documents, searchTerm, typeFilter]);

  const paginatedDocs = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredDocs.slice(start, start + PAGE_SIZE);
  }, [filteredDocs, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, typeFilter]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!form.case_id || !form.title.trim() || !form.file) {
      toast.warning('Please select a case, enter a document title, and choose a file.');
      return;
    }

    setUploading(true);
    try {
      const client = requireSupabase();
      const file = form.file;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `${form.case_id}/${Date.now()}_${safeName}`;

      const { error: storageErr } = await client.storage
        .from('case-documents')
        .upload(filePath, file, { upsert: false });

      if (storageErr) throw storageErr;

      const performer = profile?.full_name || user?.email || 'Portal User';

      const { error: dbErr } = await client.from('documents').insert({
        case_id: form.case_id,
        title: form.title.trim(),
        document_type: form.document_type,
        file_name: file.name,
        file_path: filePath,
        file_size: file.size,
        mime_type: file.type || 'application/octet-stream',
        uploaded_by: user?.id || null,
        uploader_name: performer,
        is_confidential: form.is_confidential,
      });

      if (dbErr) throw dbErr;

      await client.from('case_history').insert({
        case_id: form.case_id,
        action_type: 'Document Uploaded',
        description: `Uploaded ${form.document_type}: "${form.title.trim()}" (${file.name}).`,
        performed_by: user?.id || null,
        performer_name: performer,
      });

      toast.success('Document uploaded to Supabase Storage and linked to case.');
      setForm({
        case_id: '',
        title: '',
        document_type: 'Petition',
        is_confidential: false,
        file: null,
      });
      closeUploadModal();
      await loadDocuments();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Document upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc) => {
    try {
      const client = requireSupabase();
      const { data, error } = await client.storage
        .from('case-documents')
        .createSignedUrl(doc.file_path, 120);
      if (error) throw error;
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to download document from Supabase Storage.'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const client = requireSupabase();
      if (deleteTarget.file_path) {
        await client.storage.from('case-documents').remove([deleteTarget.file_path]);
      }
      const { error } = await client.from('documents').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success('Document deleted.');
      setDeleteTarget(null);
      await loadDocuments();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete document.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold text-navy-900">Document Management</h2>
          <p className="text-sm text-slate-500">
            Securely upload petitions, affidavits, court orders, and evidence linked to court
            cases via Supabase Storage.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={loadDocuments} className="btn-secondary">
            <RefreshCw className="h-4 w-4" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          {ROLE_PERMISSIONS.canUploadDocument(role) && (
            <button type="button" onClick={() => setUploadOpen(true)} className="btn-primary">
              <Upload className="h-4 w-4" />
              <span>Upload Document</span>
            </button>
          )}
        </div>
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
              placeholder="Search by document title, filename, or Case ID..."
              className="input-field pl-10"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input-field"
            >
              <option value="All">All Document Types</option>
              {DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Documents Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading case documents..." />
        ) : filteredDocs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileText}
              title="No documents found"
              description="Upload a petition, court order, or evidence file to link it to a case."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Document Title</th>
                    <th className="px-4 py-3.5">Linked Case</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Size</th>
                    <th className="px-4 py-3.5">Uploaded By</th>
                    <th className="px-4 py-3.5">Date</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedDocs.map((doc) => {
                    const canDelete =
                      ROLE_PERMISSIONS.canDeleteDocument(role) || doc.uploaded_by === user?.id;
                    return (
                      <tr key={doc.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{doc.title}</span>
                            {doc.is_confidential && (
                              <span
                                title="Confidential Document"
                                className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700"
                              >
                                <Lock className="h-3 w-3" />
                                CONFIDENTIAL
                              </span>
                            )}
                            {doc.is_demo && <DemoBadge />}
                          </div>
                          <p className="text-xs text-slate-500">{doc.file_name}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <Link
                            to={`/cases/${doc.cases?.id}`}
                            className="font-mono text-xs font-bold text-navy-800 hover:underline"
                          >
                            {doc.cases?.case_number}
                          </Link>
                          <p className="max-w-xs truncate text-xs text-slate-500">
                            {doc.cases?.title}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                          {doc.document_type}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                          {formatFileSize(doc.file_size)}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {doc.uploader_name || 'Registry'}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(doc.created_at)}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownload(doc)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>View / Download</span>
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(doc)}
                                className="inline-flex items-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                                title="Delete document"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={currentPage}
              totalItems={filteredDocs.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>

      {/* Upload Document Modal */}
      <Modal
        isOpen={uploadOpen}
        onClose={closeUploadModal}
        title="Upload Case Document"
        subtitle="Files are stored securely in the private Supabase Storage bucket (case-documents)."
        size="md"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label className="label-text" htmlFor="doc_case">
              Associate with Case *
            </label>
            <select
              id="doc_case"
              required
              value={form.case_id}
              onChange={(e) => setForm((p) => ({ ...p, case_id: e.target.value }))}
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
              <label className="label-text" htmlFor="doc_title">
                Document Title *
              </label>
              <input
                id="doc_title"
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., Written Petition & Exhibits"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="doc_type">
                Document Type
              </label>
              <select
                id="doc_type"
                value={form.document_type}
                onChange={(e) => setForm((p) => ({ ...p, document_type: e.target.value }))}
                className="input-field"
              >
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="label-text" htmlFor="doc_file">
              Select File (PDF, PNG, JPG, DOC/DOCX, TXT — Max 10MB) *
            </label>
            <input
              id="doc_file"
              type="file"
              required
              onChange={(e) => setForm((p) => ({ ...p, file: e.target.files?.[0] || null }))}
              className="input-field file:mr-3 file:rounded-md file:border-0 file:bg-navy-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-navy-800"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.is_confidential}
              onChange={(e) => setForm((p) => ({ ...p, is_confidential: e.target.checked }))}
              className="rounded border-slate-300 text-navy-800"
            />
            <span>Mark as confidential (visible only to court officials &amp; uploader)</span>
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button type="button" onClick={closeUploadModal} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={uploading} className="btn-primary">
              {uploading ? 'Uploading...' : 'Upload Document'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Case Document"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This removes the file from Supabase Storage permanently.`}
        confirmText="Delete Document"
      />
    </div>
  );
}
