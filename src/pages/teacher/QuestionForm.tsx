import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Save, Plus, Trash2, Loader2, ChevronDown, Image as ImageIcon, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { PageHeader } from '@/components/ui';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { useHierarchy } from '@/lib/useHierarchy';
import { saveQuestionOptions, uploadQuestionImage, hasDuplicateQuestion } from '@/lib/questionOptions';
import type { QuestionType, Difficulty, Question } from '@/types/database';

interface OptionRow {
  id?: string;
  option_text: string;
  option_text_asm: string;
  option_text_hin: string;
  image_url?: string;
  is_correct: boolean;
}

type Lang = 'en' | 'asm' | 'hin';

const LANG_LABELS: Record<Lang, string> = { en: 'English', asm: 'Assamese', hin: 'Hindi' };

export default function QuestionForm() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { toast } = useToast();
  const { data: hierarchy, loading: hierarchyLoading } = useHierarchy();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [activeLang, setActiveLang] = useState<Lang>('en');
  const [assignedSubjectIds, setAssignedSubjectIds] = useState<Set<string> | null>(null);

  const [form, setForm] = useState({
    question_type: 'mcq' as QuestionType,
    question_text: '',
    question_text_asm: '',
    question_text_hin: '',
    explanation: '',
    explanation_asm: '',
    explanation_hin: '',
    marks: 1,
    negative_marks: 0,
    difficulty: 'medium' as Difficulty,
    question_number: '',
    is_active: true,
    image_url: '',
    category_id: '',
    board_id: '',
    exam_id: '',
    class_id: '',
    subject_id: '',
    chapter_id: '',
    topic_id: '',
  });

  const [options, setOptions] = useState<OptionRow[]>([
    { option_text: '', option_text_asm: '', option_text_hin: '', is_correct: false },
    { option_text: '', option_text_asm: '', option_text_hin: '', is_correct: false },
    { option_text: '', option_text_asm: '', option_text_hin: '', is_correct: false },
    { option_text: '', option_text_asm: '', option_text_hin: '', is_correct: false },
  ]);
  const [uploading, setUploading] = useState(false);

  // Fetch assigned subjects for current teacher
  useEffect(() => {
    async function loadAssignedSubjects() {
      if (!profile) return;
      try {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('get_teacher_assigned_subjects');
        let subjectIds: string[] = [];

        if (!rpcErr && Array.isArray(rpcData)) {
          subjectIds = rpcData.map((r: { subject_id: string }) => r.subject_id).filter(Boolean);
        }

        const { data: tsaData } = await supabase
          .from('teacher_subject_assignments')
          .select('subject_id')
          .eq('teacher_id', profile.id)
          .eq('is_active', true);

        if (tsaData && tsaData.length > 0) {
          const tsaIds = tsaData.map((t) => t.subject_id).filter(Boolean);
          subjectIds = Array.from(new Set([...subjectIds, ...tsaIds]));
        }

        if (subjectIds.length > 0) {
          setAssignedSubjectIds(new Set(subjectIds));
        } else {
          setAssignedSubjectIds(null);
        }
      } catch {
        setAssignedSubjectIds(null);
      }
    }
    loadAssignedSubjects();
  }, [profile]);

  // Derived available hierarchy based on teacher assignments
  const availableSubjects = useMemo(() => {
    let list = hierarchy.subjects.filter((s) => s.is_active);
    if (assignedSubjectIds !== null && assignedSubjectIds.size > 0) {
      list = list.filter((s) => assignedSubjectIds.has(s.id));
    }
    return list;
  }, [hierarchy.subjects, assignedSubjectIds]);

  const allowedClassIds = useMemo(() => {
    return new Set(availableSubjects.map((s) => s.class_id).filter(Boolean));
  }, [availableSubjects]);

  const availableClasses = useMemo(() => {
    let list = hierarchy.classes.filter((c) => c.is_active);
    if (assignedSubjectIds !== null && assignedSubjectIds.size > 0) {
      list = list.filter((c) => allowedClassIds.has(c.id));
    }
    if (form.exam_id) {
      list = list.filter((c) => c.exam_id === form.exam_id);
    }
    return list;
  }, [hierarchy.classes, assignedSubjectIds, allowedClassIds, form.exam_id]);

  const allowedExamIds = useMemo(() => {
    return new Set(availableClasses.map((c) => c.exam_id).filter(Boolean));
  }, [availableClasses]);

  const availableExams = useMemo(() => {
    let list = hierarchy.exams.filter((e) => e.is_active);
    if (assignedSubjectIds !== null && assignedSubjectIds.size > 0) {
      list = list.filter((e) => allowedExamIds.has(e.id));
    }
    if (form.board_id) {
      list = list.filter((e) => e.board_id === form.board_id);
    }
    return list;
  }, [hierarchy.exams, assignedSubjectIds, allowedExamIds, form.board_id]);

  const allowedBoardIds = useMemo(() => {
    return new Set(availableExams.map((e) => e.board_id).filter(Boolean));
  }, [availableExams]);

  const availableBoards = useMemo(() => {
    let list = hierarchy.boards.filter((b) => b.is_active);
    if (assignedSubjectIds !== null && assignedSubjectIds.size > 0) {
      list = list.filter((b) => allowedBoardIds.has(b.id));
    }
    if (form.category_id) {
      list = list.filter((b) => b.category_id === form.category_id);
    }
    return list;
  }, [hierarchy.boards, assignedSubjectIds, allowedBoardIds, form.category_id]);

  const allowedCategoryIds = useMemo(() => {
    return new Set(availableBoards.map((b) => b.category_id).filter(Boolean));
  }, [availableBoards]);

  const availableCategories = useMemo(() => {
    let list = hierarchy.categories.filter((c) => c.is_active);
    if (assignedSubjectIds !== null && assignedSubjectIds.size > 0) {
      list = list.filter((c) => allowedCategoryIds.has(c.id));
    }
    return list;
  }, [hierarchy.categories, assignedSubjectIds, allowedCategoryIds]);

  const filteredSubjects = useMemo(() => {
    return availableSubjects.filter((s) => !form.class_id || s.class_id === form.class_id);
  }, [availableSubjects, form.class_id]);

  const availableChapters = useMemo(() => {
    let list = hierarchy.chapters.filter((c) => c.is_active);
    if (form.subject_id) {
      list = list.filter((c) => c.subject_id === form.subject_id);
    }
    return list;
  }, [hierarchy.chapters, form.subject_id]);

  const availableTopics = useMemo(() => {
    let list = hierarchy.topics.filter((t) => t.is_active);
    if (form.chapter_id) {
      list = list.filter((t) => t.chapter_id === form.chapter_id);
    }
    return list;
  }, [hierarchy.topics, form.chapter_id]);

  // Load existing question data when editing
  const fetchEditData = useCallback(async () => {
    if (!id) return;
    setLoading(true);

    const { data: q } = await supabase.from('questions').select('*').eq('id', id).maybeSingle();
    if (!q) {
      toast('Question not found', 'error');
      navigate('/teacher/questions');
      return;
    }

    const question = q as Question;
    setForm({
      question_type: question.question_type,
      question_text: question.question_text,
      question_text_asm: question.question_text_asm ?? '',
      question_text_hin: question.question_text_hin ?? '',
      explanation: question.explanation ?? '',
      explanation_asm: question.explanation_asm ?? '',
      explanation_hin: question.explanation_hin ?? '',
      marks: question.marks,
      negative_marks: question.negative_marks,
      difficulty: question.difficulty,
      question_number: question.question_number?.toString() ?? '',
      is_active: question.is_active,
      image_url: question.image_url ?? '',
      category_id: hierarchy.boards.find((b) => b.id === question.board_id)?.category_id ?? '',
      board_id: question.board_id ?? '',
      exam_id: question.exam_id ?? '',
      class_id: question.class_id ?? '',
      subject_id: question.subject_id ?? '',
      chapter_id: question.chapter_id ?? '',
      topic_id: question.topic_id ?? '',
    });

    const { data: opts } = await supabase.from('question_options').select('*').eq('question_id', id).order('display_order');
    if (opts && opts.length > 0) {
      setOptions(
        opts.map((o) => ({
          id: o.id,
          option_text: o.option_text,
          option_text_asm: o.option_text_asm ?? '',
          option_text_hin: o.option_text_hin ?? '',
          image_url: o.image_url ?? '',
          is_correct: o.is_correct,
        })),
      );
    }

    setLoading(false);
  }, [id, navigate, toast, hierarchy.boards]);

  useEffect(() => {
    if (isEdit && !hierarchyLoading) {
      fetchEditData();
    }
  }, [isEdit, hierarchyLoading, fetchEditData]);

  function cascadeReset(level: keyof typeof form) {
    const resetMap: Record<string, string[]> = {
      category_id: ['board_id', 'exam_id', 'class_id', 'subject_id', 'chapter_id', 'topic_id'],
      board_id: ['exam_id', 'class_id', 'subject_id', 'chapter_id', 'topic_id'],
      exam_id: ['class_id', 'subject_id', 'chapter_id', 'topic_id'],
      class_id: ['subject_id', 'chapter_id', 'topic_id'],
      subject_id: ['chapter_id', 'topic_id'],
      chapter_id: ['topic_id'],
    };
    const fields = resetMap[level] ?? [];
    setForm((f) => {
      const next = { ...f };
      for (const field of fields) (next as Record<string, unknown>)[field] = '';
      return next;
    });
  }

  const handleTypeChange = (type: QuestionType) => {
    setForm((f) => ({ ...f, question_type: type }));
    if (type === 'true_false') {
      setOptions([
        { option_text: 'True', option_text_asm: 'True', option_text_hin: 'True', is_correct: false },
        { option_text: 'False', option_text_asm: 'False', option_text_hin: 'False', is_correct: false },
      ]);
    } else {
      setOptions([
        { option_text: '', option_text_asm: '', option_text_hin: '', is_correct: false },
        { option_text: '', option_text_asm: '', option_text_hin: '', is_correct: false },
        { option_text: '', option_text_asm: '', option_text_hin: '', is_correct: false },
        { option_text: '', option_text_asm: '', option_text_hin: '', is_correct: false },
      ]);
    }
  };

  const addOption = () => {
    setOptions((prev) => [...prev, { option_text: '', option_text_asm: '', option_text_hin: '', is_correct: false }]);
  };

  const removeOption = (idx: number) => {
    if (options.length <= 2) {
      toast('At least 2 options are required', 'warning');
      return;
    }
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast('Image must be under 5MB', 'error');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      toast('Only PNG, JPEG, WebP, or GIF images are allowed', 'error');
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const fileName = `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage.from('question-images').upload(fileName, file, { cacheControl: '3600', upsert: false });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from('question-images').getPublicUrl(fileName);
      setForm((f) => ({ ...f, image_url: urlData.publicUrl }));
      toast('Image uploaded', 'success');
    } catch {
      toast('Failed to upload image', 'error');
    } finally {
      setUploading(false);
    }
  }

  function removeImage() {
    setForm((f) => ({ ...f, image_url: '' }));
  }

  const handleSave = async () => {
    if (!profile) return;

    if (!form.question_text.trim()) {
      toast('Question text (English) is required', 'error');
      return;
    }
    if (!form.board_id || !form.class_id || !form.subject_id) {
      toast('Please select Board, Class, and Subject', 'error');
      return;
    }

    const validOptions = options.filter((o) => o.option_text.trim());
    if (validOptions.length < 2) {
      toast('At least 2 options are required', 'error');
      return;
    }
    if (!validOptions.some((o) => o.is_correct)) {
      toast('Please mark one option as the correct answer', 'error');
      return;
    }

    if (form.subject_id && form.question_text.trim()) {
      const duplicate = await hasDuplicateQuestion(form.subject_id, form.question_text, isEdit && id ? id : null);
      if (duplicate && !window.confirm('A question with the same text already exists in this subject. Save it anyway?')) {
        return;
      }
    }

    setSaving(true);

    const questionData = {
      question_type: form.question_type,
      question_text: form.question_text.trim(),
      question_text_asm: form.question_text_asm.trim() || null,
      question_text_hin: form.question_text_hin.trim() || null,
      explanation: form.explanation.trim(),
      explanation_asm: form.explanation_asm.trim() || null,
      explanation_hin: form.explanation_hin.trim() || null,
      marks: form.marks,
      negative_marks: form.negative_marks,
      difficulty: form.difficulty,
      question_number: form.question_number ? parseInt(form.question_number) : null,
      image_url: form.image_url || null,
      is_active: form.is_active,
      board_id: form.board_id || null,
      exam_id: form.exam_id || null,
      class_id: form.class_id || null,
      subject_id: form.subject_id || null,
      chapter_id: form.chapter_id || null,
      topic_id: form.topic_id || null,
      created_by: profile.id,
    };

    let questionId = id;

    try {
      if (isEdit && questionId) {
        const { error } = await supabase.from('questions').update(questionData).eq('id', questionId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('questions').insert(questionData).select('id').maybeSingle();
        if (error || !data) throw error ?? new Error('Failed to create question');
        questionId = (data as { id: string }).id;
      }

      if (!questionId) throw new Error('Missing question id');
      await saveQuestionOptions(questionId, validOptions);

      toast(isEdit ? 'Question updated successfully' : 'Question created successfully', 'success');
      navigate('/teacher/questions');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save question';
      toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || hierarchyLoading) return <FullPageSpinner message="Loading..." />;

  const selectClass = 'input-field appearance-none pr-10 disabled:opacity-50 disabled:cursor-not-allowed';
  const ChevronWrap = () => <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />;

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/teacher/questions" className="mb-4 flex items-center gap-2 text-sm text-navy-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to Questions
      </Link>

      <PageHeader title={isEdit ? 'Edit Question' : 'Add Question'} />

      <div className="card space-y-6 p-6 sm:p-8">
        {/* Question Type */}
        <div>
          <label className="input-label">Question Type</label>
          <div className="grid grid-cols-2 gap-2">
            {(['mcq', 'true_false'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => handleTypeChange(type)}
                className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-all ${
                  form.question_type === type ? 'border-brand-500 bg-brand-500/10 text-brand-400' : 'border-navy-700 text-navy-400 hover:border-navy-600'
                }`}
              >
                {type === 'mcq' ? 'Multiple Choice (MCQ)' : 'True / False'}
              </button>
            ))}
          </div>
        </div>

        {/* Academic Hierarchy */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="input-label mb-0">Academic Hierarchy</label>
            {assignedSubjectIds !== null && (
              <span className="text-xs text-brand-400">Restricted to your assigned subjects</span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="text-xs text-navy-400">Category</label>
              <div className="relative">
                <select
                  className={selectClass}
                  value={form.category_id}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, category_id: e.target.value }));
                    cascadeReset('category_id');
                  }}
                >
                  <option value="">Select category</option>
                  {availableCategories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <ChevronWrap />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Board *</label>
              <div className="relative">
                <select
                  className={selectClass}
                  value={form.board_id}
                  disabled={!form.category_id}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, board_id: e.target.value }));
                    cascadeReset('board_id');
                  }}
                >
                  <option value="">Select board</option>
                  {availableBoards.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
                <ChevronWrap />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Exam</label>
              <div className="relative">
                <select
                  className={selectClass}
                  value={form.exam_id}
                  disabled={!form.board_id}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, exam_id: e.target.value }));
                    cascadeReset('exam_id');
                  }}
                >
                  <option value="">Select exam</option>
                  {availableExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>{ex.name}</option>
                  ))}
                </select>
                <ChevronWrap />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Class *</label>
              <div className="relative">
                <select
                  className={selectClass}
                  value={form.class_id}
                  disabled={!form.exam_id}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, class_id: e.target.value }));
                    cascadeReset('class_id');
                  }}
                >
                  <option value="">Select class</option>
                  {availableClasses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <ChevronWrap />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Subject *</label>
              <div className="relative">
                <select
                  className={selectClass}
                  value={form.subject_id}
                  disabled={!form.class_id}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, subject_id: e.target.value }));
                    cascadeReset('subject_id');
                  }}
                >
                  <option value="">Select subject</option>
                  {filteredSubjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <ChevronWrap />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Chapter</label>
              <div className="relative">
                <select
                  className={selectClass}
                  value={form.chapter_id}
                  disabled={!form.subject_id}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, chapter_id: e.target.value }));
                    cascadeReset('chapter_id');
                  }}
                >
                  <option value="">Select chapter</option>
                  {availableChapters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <ChevronWrap />
              </div>
            </div>
            <div>
              <label className="text-xs text-navy-400">Topic</label>
              <div className="relative">
                <select
                  className={selectClass}
                  value={form.topic_id}
                  disabled={!form.chapter_id}
                  onChange={(e) => setForm((f) => ({ ...f, topic_id: e.target.value }))}
                >
                  <option value="">Select topic</option>
                  {availableTopics.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                <ChevronWrap />
              </div>
            </div>
          </div>
        </div>

        {/* Multilingual Question Text */}
        <div>
          <div className="mb-2 flex items-center gap-2">
            <label className="input-label mb-0">Question Content</label>
            <div className="flex gap-1 rounded-lg border border-navy-700 p-0.5">
              {(['en', 'asm', 'hin'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setActiveLang(lang)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                    activeLang === lang ? 'bg-brand-500/15 text-brand-400' : 'text-navy-400 hover:text-white'
                  }`}
                >
                  {LANG_LABELS[lang]}
                </button>
              ))}
            </div>
            {activeLang !== 'en' && <span className="text-xs text-navy-500">(English is the fallback)</span>}
          </div>

          <textarea
            rows={3}
            className="input-field resize-none"
            placeholder={`Question text (${LANG_LABELS[activeLang]})...`}
            value={
              activeLang === 'en'
                ? form.question_text
                : activeLang === 'asm'
                ? form.question_text_asm
                : form.question_text_hin
            }
            onChange={(e) => {
              const val = e.target.value;
              if (activeLang === 'en') setForm((f) => ({ ...f, question_text: val }));
              else if (activeLang === 'asm') setForm((f) => ({ ...f, question_text_asm: val }));
              else setForm((f) => ({ ...f, question_text_hin: val }));
            }}
          />
        </div>

        {/* Image Upload */}
        <div>
          <label className="input-label">Question Image (optional)</label>
          {form.image_url ? (
            <div className="relative inline-block">
              <img src={form.image_url} alt="Question" className="max-h-32 rounded-lg border border-navy-700" />
              <button
                type="button"
                onClick={removeImage}
                className="absolute -right-2 -top-2 rounded-full bg-error-500 p-1 text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-navy-600 px-4 py-3 text-sm text-navy-400 hover:border-brand-500 hover:text-brand-400">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
              <span>{uploading ? 'Uploading...' : 'Click to upload an image (max 5MB)'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={handleImageUpload}
                disabled={uploading}
              />
            </label>
          )}
        </div>

        {/* Options */}
        <div>
          <label className="input-label">
            Options {activeLang !== 'en' && <span className="text-xs text-navy-500">({LANG_LABELS[activeLang]})</span>}
          </label>
          <div className="space-y-2">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOptions((prev) => prev.map((o, i) => ({ ...o, is_correct: i === idx })));
                  }}
                  className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border text-sm font-bold transition-all ${
                    opt.is_correct
                      ? 'border-success-500 bg-success-500/15 text-success-400'
                      : 'border-navy-700 text-navy-500 hover:border-navy-600'
                  }`}
                  title="Mark as correct"
                >
                  {String.fromCharCode(65 + idx)}
                </button>
                <input
                  className="input-field"
                  placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                  value={
                    activeLang === 'en'
                      ? opt.option_text
                      : activeLang === 'asm'
                      ? opt.option_text_asm
                      : opt.option_text_hin
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setOptions((prev) =>
                      prev.map((o, i) => {
                        if (i !== idx) return o;
                        if (activeLang === 'en') return { ...o, option_text: val };
                        if (activeLang === 'asm') return { ...o, option_text_asm: val };
                        return { ...o, option_text_hin: val };
                      }),
                    );
                  }}
                  disabled={form.question_type === 'true_false'}
                />
                {form.question_type === 'mcq' && (
                  opt.image_url ? (
                    <button
                      type="button"
                      title="Remove option image"
                      onClick={() => setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, image_url: '' } : o)))}
                      className="relative h-9 w-9 flex-shrink-0 overflow-hidden rounded-lg border border-brand-500"
                    >
                      <img src={opt.image_url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ) : (
                    <label title="Add option image" className="flex h-9 w-9 flex-shrink-0 cursor-pointer items-center justify-center rounded-lg border border-navy-700 text-navy-400 hover:border-navy-600">
                      <ImageIcon className="h-4 w-4" />
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const url = await uploadQuestionImage(file, 'opt');
                            setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, image_url: url } : o)));
                          } catch (err) {
                            toast(err instanceof Error ? err.message : 'Failed to upload image', 'error');
                          }
                        }}
                      />
                    </label>
                  )
                )}
                {form.question_type === 'mcq' && options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeOption(idx)}
                    className="rounded-lg border border-navy-700 p-2 text-navy-400 hover:border-error-500 hover:text-error-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {form.question_type === 'mcq' && (
            <button
              type="button"
              onClick={addOption}
              className="mt-2 flex items-center gap-1.5 text-sm text-brand-400 hover:text-brand-300"
            >
              <Plus className="h-4 w-4" /> Add option
            </button>
          )}
          <p className="mt-1 text-xs text-navy-500">
            Click a letter to mark the correct answer. English options are required; Assamese/Hindi options are optional.
          </p>
        </div>

        {/* Multilingual Explanation */}
        <div>
          <label className="input-label">
            Explanation {activeLang !== 'en' && <span className="text-xs text-navy-500">({LANG_LABELS[activeLang]})</span>}
          </label>
          <textarea
            rows={2}
            className="input-field resize-none"
            placeholder={`Explanation shown after submission (${LANG_LABELS[activeLang]})...`}
            value={
              activeLang === 'en'
                ? form.explanation
                : activeLang === 'asm'
                ? form.explanation_asm
                : form.explanation_hin
            }
            onChange={(e) => {
              const val = e.target.value;
              if (activeLang === 'en') setForm((f) => ({ ...f, explanation: val }));
              else if (activeLang === 'asm') setForm((f) => ({ ...f, explanation_asm: val }));
              else setForm((f) => ({ ...f, explanation_hin: val }));
            }}
          />
        </div>

        {/* Parameters */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="input-label">Marks</label>
            <input
              type="number"
              min="0"
              step="0.5"
              className="input-field"
              value={form.marks}
              onChange={(e) => setForm((f) => ({ ...f, marks: parseFloat(e.target.value) || 0 }))}
            />
          </div>
          <div>
            <label className="input-label">Negative Marks</label>
            <input
              type="number"
              min="0"
              step="0.25"
              className="input-field"
              value={form.negative_marks}
              onChange={(e) => setForm((f) => ({ ...f, negative_marks: parseFloat(e.target.value) || 0 }))}
            />
          </div>
          <div>
            <label className="input-label">Difficulty</label>
            <div className="relative">
              <select
                className="input-field appearance-none pr-10"
                value={form.difficulty}
                onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value as Difficulty }))}
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <ChevronWrap />
            </div>
          </div>
          <div>
            <label className="input-label">Question No. (optional)</label>
            <input
              type="number"
              min="1"
              className="input-field"
              placeholder="e.g. 1"
              value={form.question_number}
              onChange={(e) => setForm((f) => ({ ...f, question_number: e.target.value }))}
            />
          </div>
        </div>

        {/* Active Toggle */}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
            className="h-4 w-4 rounded border-navy-600 bg-navy-800 text-brand-500 focus:ring-brand-500"
          />
          <span className="text-sm text-navy-300">Active (visible in tests)</span>
        </label>

        {/* Form Actions */}
        <div className="flex justify-end gap-3 border-t border-navy-800 pt-4">
          <Link to="/teacher/questions" className="btn-secondary">Cancel</Link>
          <button
            onClick={handleSave}
            disabled={saving || uploading}
            className="btn-primary flex items-center gap-2"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Question'}
          </button>
        </div>
      </div>
    </div>
  );
}
