import { useEffect, useState, useCallback, useMemo } from 'react';
import { AttemptsInput } from '@/components/admin/AttemptsInput';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Save, Search, Check, ChevronDown, MoveUp, MoveDown, Trash2, Sliders, CheckSquare, Square } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge } from '@/components/ui';
import { FullPageSpinner, CardSpinner } from '@/components/ui/Spinner';
import { useHierarchy } from '@/lib/useHierarchy';
import type { Question, QuestionOption, Board, Exam, ClassLevel, Subject, Chapter, Topic } from '@/types/database';

interface QuestionWithOpts extends Question {
  question_options?: QuestionOption[];
  board?: Board | null;
  exam?: Exam | null;
  class_level?: ClassLevel | null;
  subject?: Subject | null;
  chapter?: Chapter | null;
  topic?: Topic | null;
}

interface SelectedQuestionConfig {
  question: QuestionWithOpts;
  marks: number;
  negative_marks: number;
}

export default function TestForm() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { toast } = useToast();
  const { data: hierarchy, loading: hierarchyLoading } = useHierarchy();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  // Hierarchy filter state
  const [categoryId, setCategoryId] = useState('');
  const [boardId, setBoardId] = useState('');
  const [examId, setExamId] = useState('');
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');

  // Form parameters
  const [form, setForm] = useState({
    title: '',
    description: '',
    duration_minutes: 60,
    timer_enabled: true,
    max_attempts: 1 as number | null,
    is_free: true,
    is_published: false,
  });

  // Question bank state & selection
  const [allQuestions, setAllQuestions] = useState<QuestionWithOpts[]>([]);
  const [searchQuestions, setSearchQuestions] = useState('');
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [selectedQuestions, setSelectedQuestions] = useState<SelectedQuestionConfig[]>([]);

  // Default marks applicator inputs
  const [defaultMarks, setDefaultMarks] = useState(1);
  const [defaultNegativeMarks, setDefaultNegativeMarks] = useState(0);

  // Cascading dropdown filters
  const availableBoards = useMemo(() =>
    hierarchy.boards.filter((b) => !categoryId || b.category_id === categoryId),
    [hierarchy.boards, categoryId]);

  const availableExams = useMemo(() =>
    hierarchy.exams.filter((e) => !boardId || e.board_id === boardId),
    [hierarchy.exams, boardId]);

  const availableClasses = useMemo(() =>
    hierarchy.classes.filter((c) => !examId || c.exam_id === examId),
    [hierarchy.classes, examId]);

  const availableSubjects = useMemo(() =>
    hierarchy.subjects.filter((s) => !classId || s.class_id === classId),
    [hierarchy.subjects, classId]);

  const availableChapters = useMemo(() =>
    hierarchy.chapters.filter((c) => !subjectId || c.subject_id === subjectId),
    [hierarchy.chapters, subjectId]);

  const availableTopics = useMemo(() =>
    hierarchy.topics.filter((t) => !chapterId || t.chapter_id === chapterId),
    [hierarchy.topics, chapterId]);

  // Fetch Questions based on active hierarchy filters
  const fetchQuestions = useCallback(async () => {
    setLoadingQuestions(true);
    let query = supabase
      .from('questions')
      .select('*, question_options(*), board:boards(*), exam:exams(*), class_level:classes(*), subject:subjects(*), chapter:chapters(*), topic:topics(*)')
      .eq('is_active', true);

    if (boardId) query = query.eq('board_id', boardId);
    if (examId) query = query.eq('exam_id', examId);
    if (classId) query = query.eq('class_id', classId);
    if (subjectId) query = query.eq('subject_id', subjectId);
    if (chapterId) query = query.eq('chapter_id', chapterId);
    if (topicId) query = query.eq('topic_id', topicId);

    const { data } = await query.order('created_at', { ascending: false }).limit(200);
    setAllQuestions((data as QuestionWithOpts[]) ?? []);
    setLoadingQuestions(false);
  }, [boardId, examId, classId, subjectId, chapterId, topicId]);

  // Fetch edit test details
  const fetchEditData = useCallback(async () => {
    if (!id) return;
    setLoading(true);

    const { data: testData, error } = await supabase
      .from('mock_tests')
      .select('*, subject:subjects(*), chapter:chapters(*), topic:topics(*)')
      .eq('id', id)
      .maybeSingle();

    if (error || !testData) {
      toast('Mock test not found', 'error');
      navigate('/admin/tests');
      return;
    }

    const t = testData;
    setForm({
      title: t.title || '',
      description: t.description || '',
      duration_minutes: t.duration_minutes ?? 60,
      timer_enabled: t.timer_enabled ?? true,
      max_attempts: t.max_attempts,
      is_free: t.is_free ?? true,
      is_published: t.is_published ?? false,
    });

    if (t.subject_id) setSubjectId(t.subject_id);
    if (t.chapter_id) setChapterId(t.chapter_id);
    if (t.topic_id) setTopicId(t.topic_id);

    // Fetch existing test questions in order
    const { data: mtqs } = await supabase
      .from('mock_test_questions')
      .select('*, question:questions(*, question_options(*), board:boards(*), exam:exams(*), class_level:classes(*), subject:subjects(*), chapter:chapters(*), topic:topics(*))')
      .eq('test_id', id)
      .order('display_order', { ascending: true });

    if (mtqs) {
      const selectedList: SelectedQuestionConfig[] = (mtqs as {
        question: QuestionWithOpts;
        marks: number;
        negative_marks: number;
      }[]).filter((m) => m.question).map((m) => ({
        question: m.question,
        marks: m.marks ?? 1,
        negative_marks: m.negative_marks ?? 0,
      }));
      setSelectedQuestions(selectedList);
    }

    setLoading(false);
  }, [id, navigate, toast]);

  useEffect(() => {
    if (isEdit) {
      fetchEditData();
    }
  }, [isEdit, fetchEditData]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  // Filter available questions by search
  const filteredBankQuestions = useMemo(() => {
    if (!searchQuestions.trim()) return allQuestions;
    const q = searchQuestions.toLowerCase();
    return allQuestions.filter((item) => item.question_text.toLowerCase().includes(q));
  }, [allQuestions, searchQuestions]);

  // Total marks calculation
  const totalCalculatedMarks = useMemo(() =>
    selectedQuestions.reduce((sum, item) => sum + (item.marks || 0), 0),
    [selectedQuestions]);

  // Toggle single question selection
  const toggleQuestionSelection = (q: QuestionWithOpts) => {
    setSelectedQuestions((prev) => {
      const existsIndex = prev.findIndex((item) => item.question.id === q.id);
      if (existsIndex >= 0) {
        return prev.filter((_, idx) => idx !== existsIndex);
      }
      return [
        ...prev,
        {
          question: q,
          marks: q.marks || defaultMarks,
          negative_marks: q.negative_marks || defaultNegativeMarks,
        },
      ];
    });
  };

  // Select all visible filtered questions
  const selectAllFiltered = () => {
    setSelectedQuestions((prev) => {
      const existingIds = new Set(prev.map((item) => item.question.id));
      const toAdd = filteredBankQuestions
        .filter((q) => !existingIds.has(q.id))
        .map((q) => ({
          question: q,
          marks: q.marks || defaultMarks,
          negative_marks: q.negative_marks || defaultNegativeMarks,
        }));
      return [...prev, ...toAdd];
    });
  };

  // Deselect all
  const deselectAll = () => {
    setSelectedQuestions([]);
  };

  // Apply default marks to all selected
  const applyDefaultMarksToAll = () => {
    setSelectedQuestions((prev) =>
      prev.map((item) => ({
        ...item,
        marks: defaultMarks,
        negative_marks: defaultNegativeMarks,
      }))
    );
    toast('Applied marks setting to all selected questions', 'success');
  };

  // Update specific question marks
  const updateQuestionMarks = (qId: string, marks: number, negMarks: number) => {
    setSelectedQuestions((prev) =>
      prev.map((item) =>
        item.question.id === qId
          ? { ...item, marks: Math.max(0, marks), negative_marks: Math.max(0, negMarks) }
          : item
      )
    );
  };

  // Move selected question position up
  const moveQuestionUp = (index: number) => {
    if (index === 0) return;
    setSelectedQuestions((prev) => {
      const list = [...prev];
      const temp = list[index - 1];
      list[index - 1] = list[index];
      list[index] = temp;
      return list;
    });
  };

  // Move selected question position down
  const moveQuestionDown = (index: number) => {
    setSelectedQuestions((prev) => {
      if (index >= prev.length - 1) return prev;
      const list = [...prev];
      const temp = list[index + 1];
      list[index + 1] = list[index];
      list[index] = temp;
      return list;
    });
  };

  // Save handler
  const handleSave = async () => {
    if (!profile) return;

    if (!form.title.trim()) {
      toast('Test title is required', 'error');
      return;
    }

    if (selectedQuestions.length === 0) {
      toast('Please select at least one question for the test', 'error');
      return;
    }

    setSaving(true);

    const testPayload = {
      title: form.title.trim(),
      description: form.description.trim(),
      subject_id: subjectId || null,
      chapter_id: chapterId || null,
      topic_id: topicId || null,
      duration_minutes: form.duration_minutes,
      timer_enabled: form.timer_enabled,
      max_attempts: form.max_attempts,
      is_free: form.is_free,
      is_published: form.is_published,
      total_marks: totalCalculatedMarks,
      created_by: profile.id,
    };

    let targetTestId = id;

    try {
      if (isEdit && targetTestId) {
        const { error: updateErr } = await supabase
          .from('mock_tests')
          .update(testPayload)
          .eq('id', targetTestId);

        if (updateErr) throw updateErr;

        // Clear existing questions mapping
        await supabase.from('mock_test_questions').delete().eq('test_id', targetTestId);
      } else {
        const { data: newTestData, error: createErr } = await supabase
          .from('mock_tests')
          .insert(testPayload)
          .select('id')
          .single();

        if (createErr || !newTestData) throw createErr || new Error('Failed to create mock test');
        targetTestId = newTestData.id;
      }

      // Insert question associations
      const mtqRows = selectedQuestions.map((item, idx) => ({
        test_id: targetTestId,
        question_id: item.question.id,
        marks: item.marks,
        negative_marks: item.negative_marks,
        display_order: idx,
      }));

      const { error: mtqErr } = await supabase.from('mock_test_questions').insert(mtqRows);
      if (mtqErr) throw mtqErr;

      // Audit log
      await supabase.from('audit_log').insert({
        actor_id: profile.id,
        target_id: targetTestId,
        action: isEdit ? 'mock_test_updated' : 'mock_test_created',
        old_status: isEdit ? 'existing' : '',
        new_status: form.is_published ? 'published' : 'draft',
        reason: `Test title: ${form.title}, total questions: ${selectedQuestions.length}`,
      });

      toast(isEdit ? 'Mock test updated successfully' : 'Mock test created successfully', 'success');
      navigate('/admin/tests');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save mock test';
      toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (hierarchyLoading || loading) return <FullPageSpinner message="Loading test details..." />;

  const selectCls = 'input-field appearance-none pr-10';
  const selectedIdsSet = new Set(selectedQuestions.map((s) => s.question.id));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link to="/admin/tests" className="flex items-center gap-2 text-sm text-navy-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to Tests
      </Link>

      <PageHeader
        title={isEdit ? 'Edit Mock Test' : 'Create New Mock Test'}
        description="Configure test parameters, academic hierarchy, and question paper settings"
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Test Details & Academic Hierarchy (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="card space-y-4 p-6">
            <h3 className="font-semibold text-white">1. Basic Test Details</h3>

            <div>
              <label className="input-label">Test Title *</label>
              <input
                className="input-field"
                placeholder="e.g. Class 10 Science Chapter 1 Mock Test"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div>
              <label className="input-label">Description / Instructions</label>
              <textarea
                rows={3}
                className="input-field resize-none"
                placeholder="Instructions or notes for students..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="input-label">Duration (Minutes)</label>
                <input
                  type="number"
                  min="1"
                  className="input-field"
                  value={form.duration_minutes}
                  onChange={(e) => setForm({ ...form, duration_minutes: parseInt(e.target.value) || 60 })}
                />
              </div>
              <AttemptsInput value={form.max_attempts} onChange={(v) => setForm({ ...form, max_attempts: v })} />
            </div>

            <div className="space-y-3 pt-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.timer_enabled}
                  onChange={(e) => setForm({ ...form, timer_enabled: e.target.checked })}
                  className="h-4 w-4 rounded border-navy-600 bg-navy-800 text-brand-500 focus:ring-brand-500"
                />
                <span className="text-sm text-navy-300">Enable Countdown Timer</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_free}
                  onChange={(e) => setForm({ ...form, is_free: e.target.checked })}
                  className="h-4 w-4 rounded border-navy-600 bg-navy-800 text-brand-500 focus:ring-brand-500"
                />
                <span className="text-sm text-navy-300">Free Access (Unsubscribed Students)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_published}
                  onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                  className="h-4 w-4 rounded border-navy-600 bg-navy-800 text-brand-500 focus:ring-brand-500"
                />
                <span className="text-sm text-navy-300">Publish Immediately</span>
              </label>
            </div>
          </div>

          {/* Academic Hierarchy Selector */}
          <div className="card space-y-3 p-6">
            <h3 className="font-semibold text-white">2. Academic Hierarchy</h3>
            <p className="text-xs text-navy-400">Filter and associate test with education hierarchy level</p>

            <div>
              <label className="text-xs text-navy-400">Category</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setBoardId(''); setExamId(''); setClassId(''); setSubjectId(''); setChapterId(''); setTopicId('');
                  }}
                >
                  <option value="">All Categories</option>
                  {hierarchy.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>

            <div>
              <label className="text-xs text-navy-400">Board</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={boardId}
                  onChange={(e) => {
                    setBoardId(e.target.value);
                    setExamId(''); setClassId(''); setSubjectId(''); setChapterId(''); setTopicId('');
                  }}
                >
                  <option value="">All Boards</option>
                  {availableBoards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>

            <div>
              <label className="text-xs text-navy-400">Exam</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={examId}
                  onChange={(e) => {
                    setExamId(e.target.value);
                    setClassId(''); setSubjectId(''); setChapterId(''); setTopicId('');
                  }}
                >
                  <option value="">All Exams</option>
                  {availableExams.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>

            <div>
              <label className="text-xs text-navy-400">Class Level</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setSubjectId(''); setChapterId(''); setTopicId('');
                  }}
                >
                  <option value="">All Classes</option>
                  {availableClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>

            <div>
              <label className="text-xs text-navy-400">Subject</label>
              <div className="relative">
                <select
                  className={selectCls}
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setChapterId(''); setTopicId('');
                  }}
                >
                  <option value="">All Subjects</option>
                  {availableSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-navy-400">Chapter (Optional)</label>
                <div className="relative">
                  <select
                    className={selectCls}
                    value={chapterId}
                    onChange={(e) => {
                      setChapterId(e.target.value);
                      setTopicId('');
                    }}
                  >
                    <option value="">All Chapters</option>
                    {availableChapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                </div>
              </div>
              <div>
                <label className="text-xs text-navy-400">Topic (Optional)</label>
                <div className="relative">
                  <select
                    className={selectCls}
                    value={topicId}
                    onChange={(e) => setTopicId(e.target.value)}
                  >
                    <option value="">All Topics</option>
                    {availableTopics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Question Selection & Ordering (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Global Marks Setting Bar */}
          <div className="card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sliders className="h-4 w-4 text-brand-400" /> Bulk Marks Configurator
              </span>
              <div className="text-xs text-navy-400">
                Selected: <span className="font-bold text-brand-400">{selectedQuestions.length}</span> questions | Total Marks: <span className="font-bold text-success-400">{totalCalculatedMarks}</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-navy-400">Marks:</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  className="w-16 input-field py-1 text-xs"
                  value={defaultMarks}
                  onChange={(e) => setDefaultMarks(parseFloat(e.target.value) || 1)}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-navy-400">Negative:</span>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  className="w-16 input-field py-1 text-xs"
                  value={defaultNegativeMarks}
                  onChange={(e) => setDefaultNegativeMarks(parseFloat(e.target.value) || 0)}
                />
              </div>
              <button
                type="button"
                onClick={applyDefaultMarksToAll}
                className="btn-secondary text-xs py-1.5 ml-auto"
                disabled={selectedQuestions.length === 0}
              >
                Apply To All Selected
              </button>
            </div>
          </div>

          {/* Question Bank Explorer */}
          <div className="card p-4 flex flex-col h-[350px]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-white text-sm">Question Bank ({filteredBankQuestions.length} available)</h3>
              <div className="flex gap-2">
                <button type="button" onClick={selectAllFiltered} className="text-xs text-brand-400 hover:underline flex items-center gap-1">
                  <CheckSquare className="h-3.5 w-3.5" /> Select Visible
                </button>
              </div>
            </div>

            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-500" />
              <input
                className="input-field pl-9 text-xs py-1.5"
                placeholder="Search questions by text..."
                value={searchQuestions}
                onChange={(e) => setSearchQuestions(e.target.value)}
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 scrollbar-thin">
              {loadingQuestions ? (
                <CardSpinner />
              ) : filteredBankQuestions.length === 0 ? (
                <p className="py-8 text-center text-xs text-navy-400">No matching active questions found in hierarchy.</p>
              ) : (
                filteredBankQuestions.map((q) => {
                  const isSelected = selectedIdsSet.has(q.id);
                  return (
                    <div
                      key={q.id}
                      onClick={() => toggleQuestionSelection(q)}
                      className={`flex items-start gap-2.5 rounded-lg border p-2.5 transition-all cursor-pointer text-xs ${
                        isSelected ? 'border-brand-500 bg-brand-500/10' : 'border-navy-800 hover:border-navy-600 bg-navy-900/30'
                      }`}
                    >
                      <div className={`mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border ${
                        isSelected ? 'border-brand-500 bg-brand-500 text-white' : 'border-navy-600'
                      }`}>
                        {isSelected && <Check className="h-3 w-3" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-white line-clamp-2">{q.question_text}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <Badge variant="neutral">{q.question_type === 'mcq' ? 'MCQ' : 'T/F'}</Badge>
                          <Badge variant="neutral">{q.difficulty}</Badge>
                          {q.subject && <Badge variant="neutral">{q.subject.name}</Badge>}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Questions Order & Marks List */}
          <div className="card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white text-sm flex items-center gap-2">
                Selected Test Paper ({selectedQuestions.length} Questions)
              </h3>
              {selectedQuestions.length > 0 && (
                <button type="button" onClick={deselectAll} className="text-xs text-error-400 hover:underline flex items-center gap-1">
                  <Square className="h-3.5 w-3.5" /> Clear Selection
                </button>
              )}
            </div>

            {selectedQuestions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-navy-800 p-8 text-center text-xs text-navy-400">
                No questions added to the test yet. Click questions above to select them.
              </div>
            ) : (
              <div className="max-h-[350px] overflow-y-auto space-y-2.5 pr-1 scrollbar-thin">
                {selectedQuestions.map((item, index) => (
                  <div key={item.question.id} className="rounded-lg border border-navy-800 bg-navy-900/60 p-3 space-y-2">
                    <div className="flex items-start gap-2 justify-between">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded bg-brand-500/20 text-xs font-bold text-brand-400">
                          {index + 1}
                        </span>
                        <p className="text-xs font-medium text-white line-clamp-2">{item.question.question_text}</p>
                      </div>

                      {/* Controls: Reorder Up/Down & Remove */}
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => moveQuestionUp(index)}
                          disabled={index === 0}
                          className="p-1 text-navy-400 hover:text-white disabled:opacity-30"
                          title="Move Up"
                        >
                          <MoveUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQuestionDown(index)}
                          disabled={index === selectedQuestions.length - 1}
                          className="p-1 text-navy-400 hover:text-white disabled:opacity-30"
                          title="Move Down"
                        >
                          <MoveDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleQuestionSelection(item.question)}
                          className="p-1 text-navy-400 hover:text-error-400 ml-1"
                          title="Remove"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Per-question Marks Input */}
                    <div className="flex items-center gap-4 pt-1 text-xs border-t border-navy-800/60">
                      <div className="flex items-center gap-1.5">
                        <span className="text-navy-400">Marks:</span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          className="w-16 input-field py-0.5 text-xs"
                          value={item.marks}
                          onChange={(e) => updateQuestionMarks(item.question.id, parseFloat(e.target.value) || 0, item.negative_marks)}
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-navy-400">Negative Marks:</span>
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          className="w-16 input-field py-0.5 text-xs"
                          value={item.negative_marks}
                          onChange={(e) => updateQuestionMarks(item.question.id, item.marks, parseFloat(e.target.value) || 0)}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Save bar */}
      <div className="flex items-center justify-between border-t border-navy-800 pt-4">
        <div className="text-xs text-navy-400">
          Total Test Questions: <span className="font-bold text-white">{selectedQuestions.length}</span> | Calculated Total Marks: <span className="font-bold text-success-400">{totalCalculatedMarks}</span>
        </div>
        <div className="flex gap-3">
          <Link to="/admin/tests" className="btn-secondary">
            Cancel
          </Link>
          <button onClick={handleSave} disabled={saving} className="btn-primary flex items-center gap-2">
            <Save className="h-4 w-4" /> {saving ? 'Saving Test...' : isEdit ? 'Update Mock Test' : 'Create Mock Test'}
          </button>
        </div>
      </div>
    </div>
  );
}
