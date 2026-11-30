import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Search, ClipboardList, Plus, Eye, Pencil, Trash2, Power,
  ChevronDown, X, AlertCircle, Clock, FileQuestion, Award
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { useHierarchy } from '@/lib/useHierarchy';
import { MockTestPreviewModal } from '@/components/admin/MockTestPreviewModal';
import type { MockTest, Subject, Chapter, Topic, Board, Exam, ClassLevel } from '@/types/database';

interface MockTestWithRelations extends MockTest {
  subject?: (Subject & { class_level?: ClassLevel & { exam?: Exam & { board?: Board } } }) | null;
  chapter?: Chapter | null;
  topic?: Topic | null;
  question_count?: number;
}

type FilterState = {
  search: string;
  board_id: string;
  class_id: string;
  subject_id: string;
  published: string;
  pricing: string;
};

const emptyFilters: FilterState = {
  search: '',
  board_id: '',
  class_id: '',
  subject_id: '',
  published: '',
  pricing: '',
};

export default function AdminTests() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { toast } = useToast();
  const { data: hierarchy, loading: hierarchyLoading } = useHierarchy();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [tests, setTests] = useState<MockTestWithRelations[]>([]);
  const [filters, setFilters] = useState<FilterState>(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);

  // Preview & Delete state
  const [previewTest, setPreviewTest] = useState<MockTestWithRelations | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MockTestWithRelations | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Cascading dropdown options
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

  const fetchTests = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const { data, error: fetchErr } = await supabase
        .from('mock_tests')
        .select('*, subject:subjects(*, class_level:classes(*, exam:exams(*, board:boards(*)))), chapter:chapters(*), topic:topics(*)')
        .order('created_at', { ascending: false });

      if (fetchErr) throw fetchErr;

      const rawTests = (data as MockTestWithRelations[]) ?? [];

      // Fetch question counts for each test
      const testIds = rawTests.map((t) => t.id);
      let countMap: Record<string, number> = {};

      if (testIds.length > 0) {
        const { data: mtqData } = await supabase
          .from('mock_test_questions')
          .select('test_id');

        if (mtqData) {
          mtqData.forEach((row: { test_id: string }) => {
            countMap[row.test_id] = (countMap[row.test_id] || 0) + 1;
          });
        }
      }

      const testsWithCounts = rawTests.map((t) => ({
        ...t,
        question_count: countMap[t.id] || 0,
      }));

      setTests(testsWithCounts);
    } catch {
      setError(true);
    } fontally: {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTests();
  }, [fetchTests]);

  function updateFilter<K extends keyof FilterState>(key: K, value: string) {
    setFilters((f) => ({ ...f, [key]: value }));
  }

  function clearFilters() {
    setFilters(emptyFilters);
  }

  const filteredTests = useMemo(() => {
    return tests.filter((t) => {
      if (filters.search && !t.title.toLowerCase().includes(filters.search.toLowerCase())) {
        return false;
      }

      if (filters.subject_id && t.subject_id !== filters.subject_id) {
        return false;
      }

      if (filters.board_id) {
        const testBoardId = t.subject?.class_level?.exam?.board?.id;
        if (testBoardId && testBoardId !== filters.board_id) return false;
      }

      if (filters.class_id) {
        const testClassId = t.subject?.class_level?.id;
        if (testClassId && testClassId !== filters.class_id) return false;
      }

      if (filters.published === 'published' && !t.is_published) return false;
      if (filters.published === 'draft' && t.is_published) return false;

      if (filters.pricing === 'free' && !t.is_free) return false;
      if (filters.pricing === 'premium' && t.is_free) return false;

      return true;
    });
  }, [tests, filters]);

  // Helper to format full academic hierarchy breadcrumb
  const formatHierarchyBreadcrumb = (test: MockTestWithRelations) => {
    const parts: string[] = [];
    const board = test.subject?.class_level?.exam?.board;
    const exam = test.subject?.class_level?.exam;
    const cls = test.subject?.class_level;
    const subj = test.subject;

    if (board) parts.push(board.name);
    if (exam) parts.push(exam.name);
    if (cls) parts.push(cls.name);
    if (subj) parts.push(subj.name);
    if (test.chapter) parts.push(test.chapter.name);
    if (test.topic) parts.push(test.topic.name);

    return parts.join(' > ');
  };

  async function logAudit(action: string, targetId: string, oldVal: string, newVal: string) {
    if (!profile) return;
    await supabase.from('audit_log').insert({
      actor_id: profile.id,
      target_id: targetId,
      action,
      old_status: oldVal,
      new_status: newVal,
    });
  }

  async function handleTogglePublished(test: MockTestWithRelations) {
    const newVal = !test.is_published;
    const { error: updateErr } = await supabase
      .from('mock_tests')
      .update({ is_published: newVal })
      .eq('id', test.id);

    if (updateErr) {
      toast(updateErr.message, 'error');
      return;
    }

    toast(newVal ? 'Test published' : 'Test set to draft', 'success');
    await logAudit(newVal ? 'mock_test_published' : 'mock_test_unpublished', test.id, String(test.is_published), String(newVal));
    fetchTests();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      // Delete mock_test_questions
      await supabase.from('mock_test_questions').delete().eq('test_id', deleteTarget.id);
      // Delete mock_tests
      const { error: delErr } = await supabase.from('mock_tests').delete().eq('id', deleteTarget.id);
      if (delErr) throw delErr;

      toast('Mock test deleted successfully', 'success');
      await logAudit('mock_test_deleted', deleteTarget.id, deleteTarget.title, '');
      fetchTests();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete test';
      toast(msg, 'error');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  function openPreview(t: MockTestWithRelations) {
    setPreviewTest(t);
    setPreviewOpen(true);
  }

  const hasActiveFilters = Object.entries(filters).some(([, v]) => v);
  const selectCls = 'input-field appearance-none pr-10';

  if (hierarchyLoading) return <CardSpinner />;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Mock Tests Management"
        description={`Manage ${tests.length} total test papers and configurations`}
        action={
          <Link to="/admin/tests/new" className="btn-primary flex items-center gap-1.5">
            <Plus className="h-4 w-4" /> Create Test
          </Link>
        }
      />

      {/* Search and filter toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
          <input
            className="input-field pl-10"
            placeholder="Search tests by title..."
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
          />
          {filters.search && (
            <button
              onClick={() => updateFilter('search', '')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-all ${
            showFilters || hasActiveFilters
              ? 'border-brand-500 bg-brand-500/10 text-brand-400'
              : 'border-navy-700 text-navy-400 hover:border-navy-600'
          }`}
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          Filters {hasActiveFilters && <Badge variant="info">Filtered</Badge>}
        </button>
      </div>

      {/* Filter panel */}
      {showFilters && (
        <div className="card p-4 space-y-3 animate-fade-in">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="text-xs text-navy-400">Board</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={filters.board_id}
                  onChange={(e) => {
                    updateFilter('board_id', e.target.value);
                    updateFilter('class_id', '');
                    updateFilter('subject_id', '');
                  }}
                >
                  <option value="">All Boards</option>
                  {hierarchy.boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>

            <div>
              <label className="text-xs text-navy-400">Class</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={filters.class_id}
                  disabled={!filters.board_id}
                  onChange={(e) => {
                    updateFilter('class_id', e.target.value);
                    updateFilter('subject_id', '');
                  }}
                >
                  <option value="">All Classes</option>
                  {filterClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>

            <div>
              <label className="text-xs text-navy-400">Subject</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={filters.subject_id}
                  disabled={!filters.class_id}
                  onChange={(e) => updateFilter('subject_id', e.target.value)}
                >
                  <option value="">All Subjects</option>
                  {filterSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>

            <div>
              <label className="text-xs text-navy-400">Status</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={filters.published}
                  onChange={(e) => updateFilter('published', e.target.value)}
                >
                  <option value="">All Statuses</option>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>

            <div>
              <label className="text-xs text-navy-400">Pricing</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={filters.pricing}
                  onChange={(e) => updateFilter('pricing', e.target.value)}
                >
                  <option value="">All Pricing</option>
                  <option value="free">Free</option>
                  <option value="premium">Premium</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>
          </div>

          {hasActiveFilters && (
            <button onClick={clearFilters} className="text-xs text-brand-400 hover:underline">
              Clear all filters
            </button>
          )}
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="card flex items-center gap-3 border-error-500/30 p-4">
          <AlertCircle className="h-5 w-5 text-error-400" />
          <p className="text-sm text-navy-300">Failed to load mock tests. Please check connection.</p>
          <button onClick={fetchTests} className="ml-auto btn-secondary text-sm">Retry</button>
        </div>
      )}

      {/* Content list */}
      {!error && (
        <>
          {loading ? (
            <CardSpinner />
          ) : filteredTests.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-8 w-8" />}
              title={hasActiveFilters ? 'No tests match filters' : 'No mock tests created yet'}
              description={hasActiveFilters ? 'Try clearing or adjusting your search filters.' : 'Create your first mock test paper to publish for students.'}
              action={
                !hasActiveFilters && (
                  <Link to="/admin/tests/new" className="btn-primary flex items-center gap-1.5">
                    <Plus className="h-4 w-4" /> Create Test
                  </Link>
                )
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredTests.map((test) => {
                const hierarchyPath = formatHierarchyBreadcrumb(test);

                return (
                  <div key={test.id} className="card p-5 transition-all hover:border-navy-700">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-white text-base">{test.title}</h3>
                          <Badge variant={test.is_published ? 'success' : 'warning'}>
                            {test.is_published ? 'Published' : 'Draft'}
                          </Badge>
                          <Badge variant={test.is_free ? 'success' : 'info'}>
                            {test.is_free ? 'Free' : 'Premium'}
                          </Badge>
                        </div>

                        {hierarchyPath && (
                          <p className="text-xs text-brand-400 font-medium">{hierarchyPath}</p>
                        )}

                        {test.description && (
                          <p className="text-xs text-navy-300 line-clamp-2">{test.description}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-navy-400">
                          <span className="flex items-center gap-1 text-white">
                            <FileQuestion className="h-3.5 w-3.5 text-brand-400" />
                            {test.question_count ?? 0} Questions
                          </span>
                          <span className="flex items-center gap-1 text-white">
                            <Award className="h-3.5 w-3.5 text-success-400" />
                            {test.total_marks} Total Marks
                          </span>
                          <span className="flex items-center gap-1 text-white">
                            <Clock className="h-3.5 w-3.5 text-accent-400" />
                            {test.duration_minutes} min {test.timer_enabled ? '(Timer ON)' : '(No Timer)'}
                          </span>
                          <span>Max Attempts: {test.max_attempts ?? 'Unlimited'}</span>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-1 sm:self-center flex-shrink-0">
                        <button
                          onClick={() => openPreview(test)}
                          className="rounded-lg p-2 text-navy-400 hover:bg-navy-800 hover:text-white"
                          title="Preview Test"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => navigate(`/admin/tests/${test.id}/edit`)}
                          className="rounded-lg p-2 text-navy-400 hover:bg-navy-800 hover:text-white"
                          title="Edit Test"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleTogglePublished(test)}
                          className={`rounded-lg p-2 transition-colors ${
                            test.is_published
                              ? 'text-success-400 hover:bg-navy-800 hover:text-warning-400'
                              : 'text-navy-400 hover:bg-navy-800 hover:text-success-400'
                          }`}
                          title={test.is_published ? 'Unpublish (Draft)' : 'Publish Test'}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(test)}
                          className="rounded-lg p-2 text-navy-400 hover:bg-navy-800 hover:text-error-400"
                          title="Delete Test"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Preview Modal */}
      <MockTestPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        test={previewTest}
        hierarchyPath={previewTest ? formatHierarchyBreadcrumb(previewTest) : ''}
      />

      {/* Delete confirmation dialog */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Mock Test?"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? All test question mappings will be removed. Student attempt history may be impacted.`}
        confirmText={deleting ? 'Deleting...' : 'Delete Test'}
        danger
      />
    </div>
  );
}
