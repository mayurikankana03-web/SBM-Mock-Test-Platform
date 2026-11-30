import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, XCircle, MinusCircle, Award, Clock, TrendingUp, RotateCcw, Home, Languages } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Badge, PageHeader } from '@/components/ui';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { MathText } from '@/components/ui/MathText';
import { LANG_LABELS, pickText } from '@/lib/lang';
import type { Lang, ReviewPayload } from '@/types/database';

export default function TestResult() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ReviewPayload | null>(null);
  const [error, setError] = useState('');
  const [lang, setLang] = useState<Lang>('en');

  const fetchData = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);
    // Correct answers and explanations come from the database only after the attempt is finished
    const { data: payload, error: rpcError } = await supabase.rpc('get_attempt_review', { p_attempt_id: attemptId });
    if (rpcError || !payload) {
      setError(rpcError?.message ?? 'Result not found');
      setData(null);
    } else {
      setData(payload as ReviewPayload);
    }
    setLoading(false);
  }, [attemptId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) return <FullPageSpinner message="Loading results..." />;

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <h2 className="text-xl font-bold text-white">Result not available</h2>
        {error && <p className="mt-2 text-sm text-navy-400">{error}</p>}
        <Link to="/student/history" className="btn-primary mt-4">View History</Link>
      </div>
    );
  }

  const { attempt, test, items } = data;
  const passed = Number(attempt.percentage) >= 40;
  const taken = attempt.time_taken_seconds ?? 0;
  const minutes = Math.floor(taken / 60);
  const seconds = taken % 60;
  const hasTranslations = items.some((i) => i.question_text_asm || i.question_text_hin);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Test Result" description={test.title} />

      <div className="card relative overflow-hidden p-5 sm:p-8">
        <div className={`absolute right-0 top-0 h-48 w-48 rounded-full blur-3xl ${passed ? 'bg-success-500/10' : 'bg-warning-500/10'}`} />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`flex h-16 w-16 items-center justify-center rounded-2xl ${passed ? 'bg-success-500/15' : 'bg-warning-500/15'}`}>
              <Award className={`h-8 w-8 ${passed ? 'text-success-400' : 'text-warning-400'}`} />
            </div>
            <div>
              <p className="text-sm text-navy-400">Your Score</p>
              <p className="text-3xl font-bold text-white">{attempt.score} / {attempt.total_marks}</p>
              <p className={`text-lg font-semibold ${passed ? 'text-success-400' : 'text-warning-400'}`}>{attempt.percentage}%</p>
            </div>
          </div>
          <Badge variant={attempt.status === 'auto_submitted' ? 'warning' : 'success'}>
            {attempt.status === 'auto_submitted' ? 'Auto-submitted' : 'Submitted'}
          </Badge>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-lg border border-success-500/20 bg-success-500/5 p-4">
            <CheckCircle2 className="mb-2 h-5 w-5 text-success-400" />
            <p className="text-2xl font-bold text-white">{attempt.correct_count}</p>
            <p className="text-xs text-navy-400">Correct</p>
          </div>
          <div className="rounded-lg border border-error-500/20 bg-error-500/5 p-4">
            <XCircle className="mb-2 h-5 w-5 text-error-400" />
            <p className="text-2xl font-bold text-white">{attempt.wrong_count}</p>
            <p className="text-xs text-navy-400">Wrong</p>
          </div>
          <div className="rounded-lg border border-navy-700 bg-navy-900/40 p-4">
            <MinusCircle className="mb-2 h-5 w-5 text-navy-400" />
            <p className="text-2xl font-bold text-white">{attempt.unanswered_count}</p>
            <p className="text-xs text-navy-400">Unanswered</p>
          </div>
          <div className="rounded-lg border border-accent-500/20 bg-accent-500/5 p-4">
            <Clock className="mb-2 h-5 w-5 text-accent-400" />
            <p className="text-2xl font-bold text-white">{minutes}m {seconds}s</p>
            <p className="text-xs text-navy-400">Time Taken</p>
          </div>
        </div>
      </div>

      <div className="card mt-6 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            <TrendingUp className="h-5 w-5 text-brand-400" /> Answer Review
          </h2>
          {hasTranslations && (
            <div className="flex items-center gap-2">
              <Languages className="h-4 w-4 text-navy-400" />
              {(Object.keys(LANG_LABELS) as Lang[]).map((l) => (
                <button
                  key={l}
                  onClick={() => setLang(l)}
                  className={`rounded-lg border px-2.5 py-1 text-xs ${lang === l ? 'border-brand-500 bg-brand-500/10 text-brand-300' : 'border-navy-700 text-navy-400'}`}
                >
                  {LANG_LABELS[l]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          {items.map((item, idx) => {
            const selected = item.options.find((o) => o.id === item.selected_option_id);
            const correct = item.options.find((o) => o.is_correct);
            const explanation = pickText(lang, item.explanation, item.explanation_asm, item.explanation_hin);
            return (
              <div key={item.question_id} className="rounded-lg border border-navy-800 bg-navy-900/40 p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-navy-800 text-xs font-bold text-navy-400">{idx + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-white">
                      <MathText text={pickText(lang, item.question_text, item.question_text_asm, item.question_text_hin)} />
                    </p>
                    {item.image_url && (
                      <img src={item.image_url} alt="Question" loading="lazy" className="mt-3 max-h-60 rounded-lg object-contain" />
                    )}

                    <div className="mt-3 space-y-2">
                      <div className={`flex items-center gap-2 rounded-lg p-2.5 text-sm ${
                        item.is_correct ? 'bg-success-500/10 text-success-400'
                          : item.is_answered ? 'bg-error-500/10 text-error-400'
                          : 'bg-navy-800/50 text-navy-400'
                      }`}>
                        {item.is_correct ? <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                          : item.is_answered ? <XCircle className="h-4 w-4 flex-shrink-0" />
                          : <MinusCircle className="h-4 w-4 flex-shrink-0" />}
                        <span>
                          {item.is_answered && selected
                            ? <MathText text={pickText(lang, selected.text, selected.text_asm, selected.text_hin)} />
                            : 'Not answered'}
                        </span>
                        <span className="ml-auto flex-shrink-0 text-xs font-semibold">
                          {item.marks_awarded > 0 ? `+${item.marks_awarded}` : item.marks_awarded}
                        </span>
                      </div>

                      {!item.is_correct && correct && (
                        <div className="flex items-center gap-2 rounded-lg bg-success-500/10 p-2.5 text-sm text-success-400">
                          <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                          <span>Correct: <MathText text={pickText(lang, correct.text, correct.text_asm, correct.text_hin)} /></span>
                        </div>
                      )}
                    </div>

                    {explanation && (
                      <div className="mt-3 rounded-lg border border-navy-800 bg-navy-900/30 p-3">
                        <p className="text-xs font-medium text-navy-400">Explanation</p>
                        <p className="mt-1 text-sm text-navy-300"><MathText text={explanation} /></p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-between">
        <Link to={`/student/test/${test.id}/instructions`} className="btn-secondary">
          <RotateCcw className="h-4 w-4" /> Try again
        </Link>
        <Link to="/student" className="btn-primary">
          <Home className="h-4 w-4" /> Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
