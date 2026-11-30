import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Search, FileQuestion, Plus, Eye, Pencil, Trash2, Copy, Power,
  ChevronDown, ChevronLeft, ChevronRight, AlertCircle, X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { useHierarchy } from '@/lib/useHierarchy';
import { QuestionFormModal } from '@/components/admin/QuestionFormModal';
import { QuestionPreviewModal } from '@/components/admin/QuestionPreviewModal';
import type { QuestionWithRelations } from '@/types/database';

const PAGE_SIZE = 20;

type FilterState = {
  search: string;
  type: string;
  board_id: string;
  class_id: string;
  subject_id: string;
  chapter_id: string;
  topic_id: string;
  difficulty: string;
  status: string;
};

const emptyFilters: FilterState = {
  search: '', type: '', board_id: '', class_id: '', subject_id: '',
  chapter_id: '', topic_id: '', difficulty: '', status: '',
};

export default function AdminQuestions() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const { data: hierarchy, loading: hierarchyLoading } = useHierarchy();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [questions, setQuestions] = useState<QuestionWithRelations[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<FilterState>(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editQuestion, setEditQuestion] = useState<QuestionWithRelations | null>(null);
  const [previewQuestion, setPreviewQuestion] = useState<QuestionWithRelations | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<QuestionWithRelations | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Cascading filter options
  const filterClasses = useMemo(() =>
    hierarchy.classes.filter((c) => {
      if (!filters.board_id) return true;
      const exam = hierarchy.exams.find((e) => e.id === c.exam_id);
      return exam ? exam.board_id === filters.board_id : true;
    }),
    [hierarchy.classes, hierarchy.exams, filters.board_id]);

  const filterSubjects = useMemo(() =>
    hierarchy.subjects.filter((s) => !filters.class_id || s.class_id === filters.class_id),
    [hierarchy.subjects, filters.class_id]);

  const filterChapters = useMemo(() =>
    hierarchy.chapters.filter((c) => !filters.subject_id || c.subject_id === filters.subject_id),
    [hierarchy.chapters, filters.subject_id]);

  const filterTopics = useMemo(() =>
    hierarchy.topics.filter((t) => !filters.chapter_id || t.chapter_id === filters.chapter_id),
    [hierarchy.topics, filters.chapter_id]);

  const fetchQuestions = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      let query = supabase
        .from('questions')
        .select('*, subject:subjects(*), chapter:chapters(*), topic:topics(*), board:boards(*), exam:exams(*), class_level:classes(*), question_options(*)',
          { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (filters.type) query = query.eq('question_type', filters.type);
      if (filters.board_id) query = query.eq('board_id', filters.board_id);
      if (filters.class_id) query = query.eq('class_id', filters.class_id);
      if (filters.subject_id) query = query.eq('subject_id', filters.subject_id);
      if (filters.chapter_id) query = query.eq('chapter_id', filters.chapter_id);
      if (filters.topic_id) query = query.eq('topic_id', filters.topic_id);
      if (filters.difficulty) query = query.eq('difficulty', filters.difficulty);
      if (filters.status === 'active') query = query.eq('is_active', true);
      if (filters.status === 'inactive') query = query.eq('is_active', false);
      if (filters.search) query = query.ilike('question_text', `%${filters.search}%`);

      const { data, error: qErr, count } = await query;
      if (qErr) throw qErr;
      setQuestions((data as QuestionWithRelations[]) ?? []);
      setTotalCount(count ?? 0);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => { fetchQuestions(); }, [fetchQuestions]);

  function updateFilter<K extends keyof FilterState>(key: K, value: string) {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(0);
  }

  function clearFilters() {
    setFilters(emptyFilters);
    setPage(0);
  }

  function resetCascadingFilter(level: keyof FilterState) {
    const resetMap: Record<string, string[]> = {
      board_id: ['class_id', 'subject_id', 'chapter_id', 'topic_id'],
      class_id: ['subject_id', 'chapter_id', 'topic_id'],
      subject_id: ['chapter_id', 'topic_id'],
      chapter_id: ['topic_id'],
    };
    const fields = resetMap[level] ?? [];
    setFilters((f) => {
      const next = { ...f };
      for (const field of fields) (next as Record<string, unknown>)[field] = '';
      return next;
    });
    setPage(0);
  }

  function openAdd() {
    setEditQuestion(null);
    setFormOpen(true);
  }

  function openEdit(q: QuestionWithRelations) {
    setEditQuestion(q);
    setFormOpen(true);
  }

  function openPreview(q: QuestionWithRelations) {
    setPreviewQuestion(q);
    setPreviewOpen(true);
  }

  async function logAudit(action: string, targetId: string, oldVal: string, newVal: string) {
    if (!profile) return;
    await supabase.from('audit_log').insert({
      actor_id: profile.id, target_id: targetId, action, old_status: oldVal, new_status: newVal,
    });
  }

  async function handleToggleActive(q: QuestionWithRelations) {
    const newVal = !q.is_active;
    const { error } = await supabase.from('questions').update({ is_active: newVal }).eq('id', q.id);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(newVal ? 'Question activated' : 'Question deactivated', 'success');
    await logAudit(newVal ? 'question_activated' : 'question_deactivated', q.id, String(q.is_active), String(newVal));
    fetchQuestions();
  }

  async function handleDuplicate(q: QuestionWithRelations) {
    try {
      const { id, created_at, updated_at, question_options, ...rest } = q;
      void id; void created_at; void updated_at; void question_options;
      const { data: newQ, error } = await supabase.from('questions').insert({
        ...rest,
        question_text: `${q.question_text} (Copy)`,
        is_active: false,
        created_by: profile?.id,
      }).select('id').maybeSingle();

      if (error || !newQ) throw error ?? new Error('Failed to duplicate question');
      const newId = (newQ as { id: string }).id;

      const opts = (q.question_options ?? []).sort((a, b) => a.display_order - b.display_order).map((o) => ({
        question_id: newId,
        option_text: o.option_text,
        option_text_asm: o.option_text_asm,
        option_text_hin: o.option_text_hin,
        is_correct: o.is_correct,
        display_order: o.display_order,
        option_label: o.option_label,
      }));
      if (opts.length > 0) {
        const { error: optErr } = await supabase.from('question_options').insert(opts);
        if (optErr) throw optErr;
      }

      toast('Question duplicated (inactive)', 'success');
      await logAudit('question_duplicated', q.id, q.id, newId);
      fetchQuestions();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to duplicate question';
      toast(msg, 'error');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await supabase.from('question_options').delete().eq('question_id', deleteTarget.id);
      const { error } = await supabase.from('questions').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast('Question deleted', 'success');
      await logAudit('question_deleted', deleteTarget.id, '', '');
      fetchQuestions();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete question';
      toast(msg, 'error');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const hasActiveFilters = Object.entries(filters).some(([, v]) => v);
  const selectCls = 'input-field appearance-none pr-10';

  if (hierarchyLoading) return <CardSpinner />;

  return (
    <div>
      <PageHeader
        title="Question Bank"
        description={`${totalCount} total question${totalCount !== 1 ? 's' : ''}`}
        action={<button onClick={openAdd} className="btn-primary"><Plus className="h-4 w-4" /> Add Question</button>}
      />

      {/* Search + filter toggle */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
          <input className="input-field pl-10" placeholder="Search questions..."
            value={filters.search} onChange={(e) => updateFilter('search', e.target.value)} />
          {filters.search && (
            <button onClick={() => updateFilter('search', '')} className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-500 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button onClick={() => setShowFilters(!showFilters)}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-all ${
            showFilters || hasActiveFilters ? 'border-brand-500 bg-brand-500/10 text-brand-400' : 'border-navy-700 text-navy-400 hover:border-navy-600'
          }`}>
          <ChevronDown className={`h-4 w-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          Filters {hasActiveFilters && <Badge variant="info">Filtered</Badge>}
        </button>
      </div>

      {/* Filter panel */}
      {showFilters && (
        <div className="mb-4 card p-4 animate-fade-in">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-xs text-navy-400">Type</label>
              <div className="relative">
                <select className={selectCls} value={filters.type} onChange={(e) => updateFilter('type', e.target.value)}>
                  <option value="">All types</option>
                  <option value="mcq">MCQ</option>
                  <option value="true_false">True/False</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Board</label>
              <div className="relative">
                <select className={selectCls} value={filters.board_id}
                  onChange={(e) => { updateFilter('board_id', e.target.value); resetCascadingFilter('board_id'); }}>
                  <option value="">All boards</option>
                  {hierarchy.boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Class</label>
              <div className="relative">
                <select className={selectCls} value={filters.class_id} disabled={!filters.board_id}
                  onChange={(e) => { updateFilter('class_id', e.target.value); resetCascadingFilter('class_id'); }}>
                  <option value="">All classes</option>
                  {filterClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Subject</label>
              <div className="relative">
                <select className={selectCls} value={filters.subject_id} disabled={!filters.class_id}
                  onChange={(e) => { updateFilter('subject_id', e.target.value); resetCascadingFilter('subject_id'); }}>
                  <option value="">All subjects</option>
                  {filterSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Chapter</label>
              <div className="relative">
                <select className={selectCls} value={filters.chapter_id} disabled={!filters.subject_id}
                  onChange={(e) => { updateFilter('chapter_id', e.target.value); resetCascadingFilter('chapter_id'); }}>
                  <option value="">All chapters</option>
                  {filterChapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Topic</label>
              <div className="relative">
                <select className={selectCls} value={filters.topic_id} disabled={!filters.chapter_id}
                  onChange={(e) => updateFilter('topic_id', e.target.value)}>
                  <option value="">All topics</option>
                  {filterTopics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Difficulty</label>
              <div className="relative">
                <select className={selectCls} value={filters.difficulty} onChange={(e) => updateFilter('difficulty', e.target.value)}>
                  <option value="">All levels</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Status</label>
              <div className="relative">
                <select className={selectCls} value={filters.status} onChange={(e) => updateFilter('status', e.target.value)}>
                  <option value="">All</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>
          </div>
          {hasActiveFilters && (
            <button onClick={clearFilters} className="mt-3 text-sm text-brand-400 hover:text-brand-300">
              Clear all filters
            </button>
          )}
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="card flex items-center gap-3 border-error-500/30 p-4">
          <AlertCircle className="h-5 w-5 text-error-400" />
          <p className="text-sm text-navy-300">Failed to load questions. Please try again.</p>
          <button onClick={fetchQuestions} className="ml-auto btn-secondary text-sm">Retry</button>
        </div>
      )}

      {/* Content */}
      {!error && (
        <>
          {loading ? (
            <CardSpinner />
          ) : questions.length === 0 ? (
            <EmptyState
              icon={<FileQuestion className="h-8 w-8" />}
              title={hasActiveFilters ? 'No questions match your filters' : 'No questions yet'}
              description={hasActiveFilters ? 'Try adjusting or clearing your filters.' : 'Create your first question to get started.'}
              action={!hasActiveFilters && <button onClick={openAdd} className="btn-primary"><Plus className="h-4 w-4" /> Add Question</button>}
            />
          ) : (
            <div className="space-y-3">
              {questions.map((q) => (
                <div key={q.id} className="card p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white line-clamp-2">{q.question_text}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge variant="info">{q.question_type === 'mcq' ? 'MCQ' : 'T/F'}</Badge>
                        <Badge variant="neutral">{q.difficulty}</Badge>
                        <Badge variant="neutral">{q.marks}m</Badge>
                        {q.board && <Badge variant="neutral">{q.board.name}</Badge>}
                        {q.class_level && <Badge variant="neutral">{q.class_level.name}</Badge>}
                        {q.subject && <Badge variant="neutral">{q.subject.name}</Badge>}
                        {q.chapter && <Badge variant="neutral">{q.chapter.name}</Badge>}
                        {q.is_active ? <Badge variant="success">Active</Badge> : <Badge variant="error">Inactive</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-navy-500">{new Date(q.created_at).toLocaleDateString()}</p>
                    </div>
                    <div className="flex flex-shrink-0 gap-1">
                      <button onClick={() => openPreview(q)} className="rounded-lg p-2 text-navy-400 hover:bg-navy-800 hover:text-white" title="Preview">
                        <Eye className="h-4 w-4" />
                      </button>
                      <button onClick={() => openEdit(q)} className="rounded-lg p-2 text-navy-400 hover:bg-navy-800 hover:text-white" title="Edit">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleDuplicate(q)} className="rounded-lg p-2 text-navy-400 hover:bg-navy-800 hover:text-white" title="Duplicate">
                        <Copy className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleToggleActive(q)} className="rounded-lg p-2 text-navy-400 hover:text-warning-400" title={q.is_active ? 'Deactivate' : 'Activate'}>
                        <Power className="h-4 w-4" />
                      </button>
                      <button onClick={() => setDeleteTarget(q)} className="rounded-lg p-2 text-navy-400 hover:bg-navy-800 hover:text-error-400" title="Delete">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between">
              <p className="text-sm text-navy-400">
                Page {page + 1} of {totalPages} ({totalCount} questions)
              </p>
              <div className="flex gap-2">
                <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}
                  className="btn-secondary flex items-center gap-1 disabled:opacity-50">
                  <ChevronLeft className="h-4 w-4" /> Prev
                </button>
                <button onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}
                  className="btn-secondary flex items-center gap-1 disabled:opacity-50">
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Form modal */}
      <QuestionFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => { setFormOpen(false); fetchQuestions(); }}
        hierarchy={hierarchy}
        editQuestion={editQuestion}
      />

      {/* Preview modal */}
      <QuestionPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        question={previewQuestion}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Question?"
        message={`Are you sure you want to delete this question? This action cannot be undone.${deleteTarget?.question_options?.length ? ` ${deleteTarget.question_options.length} options will also be removed.` : ''}`}
        confirmText={deleting ? 'Deleting...' : 'Delete'}
        danger
      />
    </div>
  );
}
