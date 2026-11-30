import { useEffect, useState, useCallback } from 'react';
import { AttemptsInput } from '@/components/admin/AttemptsInput';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Save, Search, Check } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge } from '@/components/ui';
import { FullPageSpinner, CardSpinner } from '@/components/ui/Spinner';
import type { Subject, Chapter, Question, QuestionOption } from '@/types/database';

interface QuestionWithOpts extends Question {
  question_options?: QuestionOption[];
}

export default function TestForm() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { toast } = useToast();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [allQuestions, setAllQuestions] = useState<QuestionWithOpts[]>([]);
  const [filteredQuestions, setFilteredQuestions] = useState<QuestionWithOpts[]>([]);
  const [search, setSearch] = useState('');
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    subject_id: '',
    chapter_id: '',
    duration_minutes: 60,
    timer_enabled: true,
    max_attempts: 1 as number | null,
    is_free: true,
    is_published: false,
  });
  const [selectedQuestions, setSelectedQuestions] = useState<Set<string>>(new Set());
  const [questionMarks, setQuestionMarks] = useState<Record<string, number>>({});

  const fetchSubjects = useCallback(async () => {
    const { data } = await supabase.from('subjects').select('*').eq('is_active', true).order('name');
    setSubjects((data as Subject[]) ?? []);
  }, []);

  const fetchQuestions = useCallback(async () => {
    setLoadingQuestions(true);
    let query = supabase.from('questions').select('*, question_options(*)').eq('is_active', true);
    if (form.subject_id) {
      query = query.eq('subject_id', form.subject_id);
    }
    if (form.chapter_id) {
      query = query.eq('chapter_id', form.chapter_id);
    }
    const { data } = await query.order('created_at', { ascending: false }).limit(100);
    setAllQuestions((data as QuestionWithOpts[]) ?? []);
    setFilteredQuestions((data as QuestionWithOpts[]) ?? []);
    setLoadingQuestions(false);
  }, [form.subject_id, form.chapter_id]);

  const fetchEditData = useCallback(async () => {
    if (!id) return;
    setLoading(true);

    const { data: test } = await supabase.from('mock_tests').select('*').eq('id', id).maybeSingle();
    if (!test) {
      toast('Test not found', 'error');
      navigate('/teacher/tests');
      return;
    }

    const t = test as typeof form & { id: string };
    setForm({
      title: t.title,
      description: t.description,
      subject_id: t.subject_id ?? '',
      chapter_id: t.chapter_id ?? '',
      duration_minutes: t.duration_minutes,
      timer_enabled: t.timer_enabled,
      max_attempts: t.max_attempts,
      is_free: t.is_free,
      is_published: t.is_published,
    });

    // Load existing questions
    const { data: mtqs } = await supabase.from('mock_test_questions').select('*').eq('test_id', id);
    if (mtqs) {
      const sel = new Set<string>();
      const marks: Record<string, number> = {};
      (mtqs as { question_id: string; marks: number }[]).forEach((m) => {
        sel.add(m.question_id);
        marks[m.question_id] = m.marks;
      });
      setSelectedQuestions(sel);
      setQuestionMarks(marks);
    }

    if (t.subject_id) {
      const { data: ch } = await supabase.from('chapters').select('*').eq('subject_id', t.subject_id).eq('is_active', true).order('name');
      setChapters((ch as Chapter[]) ?? []);
    }

    setLoading(false);
  }, [id, navigate, toast]);

  useEffect(() => {
    fetchSubjects();
    if (isEdit) fetchEditData();
  }, [fetchSubjects, fetchEditData, isEdit]);

  useEffect(() => {
    if (!form.subject_id) {
      setChapters([]);
      return;
    }
    supabase.from('chapters').select('*').eq('subject_id', form.subject_id).eq('is_active', true).order('name')
      .then(({ data }) => setChapters((data as Chapter[]) ?? []));
  }, [form.subject_id]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  useEffect(() => {
    setFilteredQuestions(
      allQuestions.filter((q) => q.question_text.toLowerCase().includes(search.toLowerCase())),
    );
  }, [search, allQuestions]);

  const toggleQuestion = (qId: string) => {
    setSelectedQuestions((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) {
        next.delete(qId);
      } else {
        next.add(qId);
        if (!questionMarks[qId]) {
          setQuestionMarks((m) => ({ ...m, [qId]: 1 }));
        }
      }
      return next;
    });
  };

  const updateMarks = (qId: string, marks: number) => {
    setQuestionMarks((m) => ({ ...m, [qId]: marks }));
  };

  const handleSave = async () => {
    if (!profile) return;

    if (!form.title.trim()) {
      toast('Title is required', 'error');
      return;
    }
    if (selectedQuestions.size === 0) {
      toast('Select at least one question', 'error');
      return;
    }

    setSaving(true);

    const totalMarks = Array.from(selectedQuestions).reduce((sum, qId) => sum + (questionMarks[qId] ?? 1), 0);

    const testData = {
      title: form.title,
      description: form.description,
      subject_id: form.subject_id || null,
      chapter_id: form.chapter_id || null,
      duration_minutes: form.duration_minutes,
      timer_enabled: form.timer_enabled,
      max_attempts: form.max_attempts,
      is_free: form.is_free,
      is_published: form.is_published,
      total_marks: totalMarks,
      created_by: profile.id,
    };

    let testId = id;

    if (isEdit && testId) {
      const { error } = await supabase.from('mock_tests').update(testData).eq('id', testId);
      if (error) {
        toast(error.message, 'error');
        setSaving(false);
        return;
      }
      // Delete old question associations
      await supabase.from('mock_test_questions').delete().eq('test_id', testId);
    } else {
      const { data, error } = await supabase.from('mock_tests').insert(testData).select('id').maybeSingle();
      if (error || !data) {
        toast(error?.message ?? 'Failed to create test', 'error');
        setSaving(false);
        return;
      }
      testId = (data as { id: string }).id;
    }

    // Insert question associations
    const mtqRows = Array.from(selectedQuestions).map((qId, idx) => ({
      test_id: testId,
      question_id: qId,
      marks: questionMarks[qId] ?? 1,
      negative_marks: 0,
      display_order: idx,
    }));

    const { error: mtqError } = await supabase.from('mock_test_questions').insert(mtqRows);
    setSaving(false);

    if (mtqError) {
      toast(mtqError.message, 'error');
      return;
    }

    toast(isEdit ? 'Test updated successfully' : 'Test created successfully', 'success');
    navigate('/teacher/tests');
  };

  if (loading) return <FullPageSpinner message="Loading test..." />;

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/teacher/tests" className="mb-4 flex items-center gap-2 text-sm text-navy-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to Tests
      </Link>

      <PageHeader title={isEdit ? 'Edit Test' : 'Create Test'} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Test settings */}
        <div className="card space-y-4 p-6">
          <h3 className="font-semibold text-white">Test Details</h3>

          <div>
            <label className="input-label">Title</label>
            <input className="input-field" placeholder="Test title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>

          <div>
            <label className="input-label">Description</label>
            <textarea rows={2} className="input-field resize-none" placeholder="Test description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="input-label">Subject</label>
              <select className="input-field" value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value, chapter_id: '' })}>
                <option value="">Any</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="input-label">Chapter</label>
              <select className="input-field" value={form.chapter_id} onChange={(e) => setForm({ ...form, chapter_id: e.target.value })} disabled={!form.subject_id}>
                <option value="">Any</option>
                {chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="input-label">Duration (min)</label>
              <input type="number" min="1" className="input-field" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: parseInt(e.target.value) || 60 })} />
            </div>
            <AttemptsInput value={form.max_attempts} onChange={(v) => setForm({ ...form, max_attempts: v })} />
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.timer_enabled} onChange={(e) => setForm({ ...form, timer_enabled: e.target.checked })} className="h-4 w-4 rounded border-navy-600 bg-navy-800 text-brand-500 focus:ring-brand-500" />
              <span className="text-sm text-navy-300">Timer enabled</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_free} onChange={(e) => setForm({ ...form, is_free: e.target.checked })} className="h-4 w-4 rounded border-navy-600 bg-navy-800 text-brand-500 focus:ring-brand-500" />
              <span className="text-sm text-navy-300">Free test</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} className="h-4 w-4 rounded border-navy-600 bg-navy-800 text-brand-500 focus:ring-brand-500" />
              <span className="text-sm text-navy-300">Published</span>
            </label>
          </div>
        </div>

        {/* Question selection */}
        <div className="card flex flex-col p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold text-white">Select Questions</h3>
            <Badge variant="info">{selectedQuestions.size} selected</Badge>
          </div>

          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
            <input className="input-field pl-10" placeholder="Search questions..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          <div className="max-h-[400px] flex-1 overflow-y-auto space-y-2 scrollbar-thin">
            {loadingQuestions ? (
              <CardSpinner />
            ) : filteredQuestions.length === 0 ? (
              <p className="py-8 text-center text-sm text-navy-400">No questions found</p>
            ) : (
              filteredQuestions.map((q) => {
                const selected = selectedQuestions.has(q.id);
                return (
                  <div
                    key={q.id}
                    className={`rounded-lg border p-3 transition-all cursor-pointer ${
                      selected ? 'border-brand-500 bg-brand-500/10' : 'border-navy-800 hover:border-navy-600'
                    }`}
                    onClick={() => toggleQuestion(q.id)}
                  >
                    <div className="flex items-start gap-2">
                      <div className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border ${
                        selected ? 'border-brand-500 bg-brand-500' : 'border-navy-600'
                      }`}>
                        {selected && <Check className="h-3 w-3 text-white" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-white line-clamp-2">{q.question_text}</p>
                        <div className="mt-1 flex gap-2">
                          <Badge variant="neutral">{q.question_type === 'mcq' ? 'MCQ' : 'T/F'}</Badge>
                          <Badge variant="neutral">{q.difficulty}</Badge>
                        </div>
                      </div>
                      {selected && (
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          className="w-16 rounded border border-navy-700 bg-navy-900 px-2 py-1 text-xs text-white"
                          value={questionMarks[q.id] ?? 1}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => updateMarks(q.id, parseFloat(e.target.value) || 1)}
                          placeholder="Marks"
                        />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <Link to="/teacher/tests" className="btn-secondary">Cancel</Link>
        <button onClick={handleSave} disabled={saving} className="btn-primary">
          {saving ? 'Saving...' : 'Save Test'} <Save className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
