import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Clock, ChevronLeft, ChevronRight, Flag, AlertTriangle, LayoutGrid, Languages } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { MathText } from '@/components/ui/MathText';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { LANG_LABELS, pickText } from '@/lib/lang';
import type { AttemptPayload, AttemptQuestion, Lang } from '@/types/database';

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = m.toString().padStart(2, '0');
  const ss = s.toString().padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export default function TestRunner() {
  // The route parameter is the ATTEMPT id (created by start_test_attempt)
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState<AttemptQuestion[]>([]);
  const [title, setTitle] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [lang, setLang] = useState<Lang>('en');
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const answersRef = useRef<Record<string, string | null>>({});
  const deadlineRef = useRef<number | null>(null); // in server-adjusted milliseconds
  const offsetRef = useRef(0); // serverNow - deviceNow
  const submittedRef = useRef(false);
  const pendingSaves = useRef<Promise<unknown>[]>([]);

  useEffect(() => { answersRef.current = answers; }, [answers]);

  const fetchData = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);

    const { data, error } = await supabase.rpc('get_attempt_questions', { p_attempt_id: attemptId });
    if (error || !data) {
      toast(error?.message ?? 'Could not open this test attempt.', 'error');
      navigate('/student/tests', { replace: true });
      return;
    }

    const payload = data as AttemptPayload;
    if (payload.status !== 'in_progress') {
      navigate(`/student/test/${attemptId}/result`, { replace: true });
      return;
    }

    setTitle(payload.test?.title ?? 'Mock Test');
    setQuestions(payload.questions ?? []);

    const saved: Record<string, string | null> = {};
    Object.entries(payload.answers ?? {}).forEach(([qid, oid]) => { saved[qid] = oid; });
    setAnswers(saved);
    answersRef.current = saved;

    offsetRef.current = payload.server_now ? new Date(payload.server_now).getTime() - Date.now() : 0;
    if (payload.test?.timer_enabled && payload.deadline) {
      deadlineRef.current = new Date(payload.deadline).getTime();
      setTimerEnabled(true);
      setTimeLeft(Math.max(0, Math.ceil((deadlineRef.current - (Date.now() + offsetRef.current)) / 1000)));
    } else {
      deadlineRef.current = null;
      setTimerEnabled(false);
    }

    setLoading(false);
  }, [attemptId, navigate, toast]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Warn before leaving mid-test
  useEffect(() => {
    if (loading) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [loading]);

  const handleSubmit = useCallback(async (auto = false) => {
    if (!attemptId || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setShowSubmitModal(false);

    // wait for answers still being saved, then send the full set once more
    await Promise.allSettled(pendingSaves.current);
    const rows = Object.entries(answersRef.current).map(([question_id, option_id]) => ({ question_id, option_id }));
    if (rows.length > 0) {
      const { error: saveError } = await supabase.rpc('save_answers', { p_attempt_id: attemptId, p_answers: rows });
      if (saveError && !auto) {
        // the final save failed (for example a lost connection): let the student retry
        submittedRef.current = false;
        setSubmitting(false);
        toast('Could not save your answers. Check your internet and try again.', 'error');
        return;
      }
    }

    const { error } = await supabase.rpc(auto ? 'auto_submit_test_attempt' : 'submit_test_attempt', { p_attempt_id: attemptId });
    if (error) {
      submittedRef.current = false;
      setSubmitting(false);
      toast(error.message, 'error');
      return;
    }

    toast(auto ? 'Time is up. Your test was submitted.' : 'Test submitted successfully!', 'success');
    navigate(`/student/test/${attemptId}/result`, { replace: true });
  }, [attemptId, navigate, toast]);

  // Timer: always computed from the server deadline, so a background tab or a wrong phone clock cannot cheat or break it
  useEffect(() => {
    if (!timerEnabled || loading) return;
    const tick = () => {
      if (deadlineRef.current === null) return;
      const remaining = Math.max(0, Math.ceil((deadlineRef.current - (Date.now() + offsetRef.current)) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) void handleSubmit(true);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [timerEnabled, loading, handleSubmit]);

  const saveAnswer = (questionId: string, optionId: string | null) => {
    if (!attemptId || submittedRef.current) return;
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
    answersRef.current = { ...answersRef.current, [questionId]: optionId };

    const p = supabase
      .rpc('save_answers', { p_attempt_id: attemptId, p_answers: [{ question_id: questionId, option_id: optionId }] })
      .then(({ error }) => {
        if (error) toast('Answer not saved yet. It will be saved again when you submit.', 'warning');
      });
    pendingSaves.current.push(p);
  };

  if (loading) return <FullPageSpinner message="Loading test..." />;

  const current = questions[currentIndex];
  if (!current) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <AlertTriangle className="mb-4 h-12 w-12 text-warning-400" />
        <h2 className="text-xl font-bold text-white">No questions in this test</h2>
        <Link to="/student/tests" className="btn-primary mt-4">Back to Tests</Link>
      </div>
    );
  }

  const answeredCount = questions.filter((q) => !!answers[q.question_id]).length;
  const unanswered = questions.length - answeredCount;
  const isLast = currentIndex === questions.length - 1;
  const isFirst = currentIndex === 0;
  const hasTranslations = questions.some((q) => q.question_text_asm || q.question_text_hin);

  return (
    <div className="mx-auto max-w-3xl pb-28">
      {/* Top bar */}
      <div className="sticky top-0 z-20 mb-4 rounded-xl border border-navy-800 bg-navy-900/95 px-3 py-2.5 backdrop-blur-xl sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{title}</p>
            <p className="text-xs text-navy-400">Q {currentIndex + 1}/{questions.length} · {answeredCount} answered</p>
          </div>
          {timerEnabled && (
            <div className={`flex flex-shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold tabular-nums ${
              timeLeft < 60 ? 'bg-error-500/15 text-error-400' : 'bg-brand-500/15 text-brand-400'
            }`}>
              <Clock className="h-4 w-4" />
              {formatTime(timeLeft)}
            </div>
          )}
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-navy-800">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${(answeredCount / questions.length) * 100}%` }} />
        </div>
      </div>

      {hasTranslations && (
        <div className="mb-3 flex items-center gap-2 overflow-x-auto">
          <Languages className="h-4 w-4 flex-shrink-0 text-navy-400" />
          {(Object.keys(LANG_LABELS) as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              className={`flex-shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                lang === l ? 'border-brand-500 bg-brand-500/10 text-brand-300' : 'border-navy-700 text-navy-400'
              }`}
            >
              {LANG_LABELS[l]}
            </button>
          ))}
        </div>
      )}

      {/* Question */}
      <div className="card p-4 sm:p-8">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-brand-500/10 px-2.5 py-1 text-xs font-semibold text-brand-400">{current.marks} marks</span>
          {current.negative_marks > 0 && (
            <span className="rounded-lg bg-error-500/10 px-2.5 py-1 text-xs font-semibold text-error-400">−{current.negative_marks} wrong</span>
          )}
        </div>

        <h2 className="text-base font-medium leading-relaxed text-white sm:text-lg">
          <MathText text={pickText(lang, current.question_text, current.question_text_asm, current.question_text_hin)} />
        </h2>
        {current.image_url && (
          <img src={current.image_url} alt="Question" loading="lazy" className="mt-4 max-h-72 w-full rounded-lg border border-navy-800 object-contain" />
        )}

        <div className="mt-5 space-y-3" role="radiogroup" aria-label="Answer options">
          {current.options.map((option, idx) => {
            const selected = answers[current.question_id] === option.id;
            const label = option.label || String.fromCharCode(65 + idx);
            return (
              <button
                key={option.id}
                role="radio"
                aria-checked={selected}
                onClick={() => saveAnswer(current.question_id, option.id)}
                className={`flex min-h-[3.5rem] w-full items-center gap-3 rounded-xl border p-3 text-left transition-all sm:p-4 ${
                  selected ? 'border-brand-500 bg-brand-500/10' : 'border-navy-800 bg-navy-900/40 active:border-navy-600'
                }`}
              >
                <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
                  selected ? 'bg-brand-500 text-white' : 'bg-navy-800 text-navy-400'
                }`}>
                  {label}
                </span>
                <span className="min-w-0 flex-1 space-y-2">
                  <span className={`block text-sm sm:text-base ${selected ? 'text-white' : 'text-navy-200'}`}>
                    <MathText text={pickText(lang, option.text, option.text_asm, option.text_hin)} />
                  </span>
                  {option.image_url && (
                    <img src={option.image_url} alt={`Option ${label}`} loading="lazy" className="max-h-40 rounded-md object-contain" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {answers[current.question_id] && (
          <button onClick={() => saveAnswer(current.question_id, null)} className="mt-4 py-2 text-sm text-navy-400 hover:text-error-400">
            Clear answer
          </button>
        )}
      </div>

      {/* Fixed bottom navigation (thumb friendly) */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-navy-800 bg-navy-950/95 px-3 pt-3 backdrop-blur-xl"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          <button
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            disabled={isFirst}
            className="btn-secondary flex-1 py-3"
            aria-label="Previous question"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button onClick={() => setShowPalette(true)} className="btn-secondary px-4 py-3" aria-label="Question list">
            <LayoutGrid className="h-5 w-5" />
          </button>
          {isLast ? (
            <button onClick={() => setShowSubmitModal(true)} disabled={submitting} className="btn-primary flex-[2] py-3">
              <Flag className="h-4 w-4" /> Submit
            </button>
          ) : (
            <button
              onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
              className="btn-primary flex-[2] py-3"
            >
              Next <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Palette */}
      <Modal open={showPalette} onClose={() => setShowPalette(false)} title="Questions" size="md">
        <div className="mb-3 flex gap-4 text-xs text-navy-400">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-success-500/40" /> Answered</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-navy-700" /> Not answered</span>
        </div>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
          {questions.map((q, idx) => {
            const isAnswered = !!answers[q.question_id];
            return (
              <button
                key={q.question_id}
                onClick={() => { setCurrentIndex(idx); setShowPalette(false); }}
                className={`flex h-11 items-center justify-center rounded-lg text-sm font-semibold ${
                  idx === currentIndex ? 'bg-brand-500 text-white'
                    : isAnswered ? 'bg-success-500/20 text-success-400'
                    : 'bg-navy-800 text-navy-300'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
        <button onClick={() => { setShowPalette(false); setShowSubmitModal(true); }} className="btn-primary mt-5 w-full">
          <Flag className="h-4 w-4" /> Submit test
        </button>
      </Modal>

      {/* Submit confirmation */}
      <Modal open={showSubmitModal} onClose={() => setShowSubmitModal(false)} title="Submit test?" size="sm">
        <div className="space-y-4">
          <div className="rounded-lg bg-navy-800/50 p-4 text-sm text-navy-300">
            <p>Answered: <span className="font-semibold text-white">{answeredCount}</span></p>
            <p>Not answered: <span className={`font-semibold ${unanswered > 0 ? 'text-warning-400' : 'text-white'}`}>{unanswered}</span></p>
          </div>
          <p className="text-sm text-navy-400">You cannot change your answers after submitting.</p>
          <div className="flex justify-end gap-3">
            <button onClick={() => setShowSubmitModal(false)} className="btn-ghost">Keep working</button>
            <button onClick={() => handleSubmit(false)} disabled={submitting} className="btn-primary">
              {submitting ? 'Submitting...' : 'Submit now'}
            </button>
          </div>
        </div>
      </Modal>

      {submitting && <FullPageSpinner message="Submitting your test..." />}
    </div>
  );
}
