import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Clock, Award, FileQuestion, ArrowRight, AlertCircle, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useAccess } from '@/lib/useAccess';
import { formatAttempts } from '@/lib/lang';
import { useToast } from '@/components/ui/Toast';
import { Badge, PageHeader } from '@/components/ui';
import { FullPageSpinner } from '@/components/ui/Spinner';
import type { MockTest, Subject } from '@/types/database';

export default function TestInstructions() {
  const { testId } = useParams<{ testId: string }>();
  const { profile } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { canAccess, loading: accessLoading } = useAccess();
  const [hasOpenAttempt, setHasOpenAttempt] = useState(false);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [test, setTest] = useState<(MockTest & { subject?: Subject }) | null>(null);
  const [questionCount, setQuestionCount] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);

  const fetchData = useCallback(async () => {
    if (!testId || !profile) return;
    setLoading(true);

    const [testRes, qCountRes, attemptsRes, openRes] = await Promise.all([
      supabase.from('mock_tests').select('*, subject:subjects(*)').eq('id', testId).maybeSingle(),
      supabase.from('mock_test_questions').select('id', { count: 'exact', head: true }).eq('test_id', testId),
      supabase.from('test_attempts').select('id', { count: 'exact', head: true }).eq('test_id', testId).eq('student_id', profile.id).in('status', ['submitted', 'auto_submitted']),
      supabase.from('test_attempts').select('id', { count: 'exact', head: true }).eq('test_id', testId).eq('student_id', profile.id).eq('status', 'in_progress'),
    ]);
    setHasOpenAttempt((openRes.count ?? 0) > 0);

    setTest(testRes.data as (MockTest & { subject?: Subject }) | null);
    setQuestionCount(qCountRes.count ?? 0);
    setAttemptCount(attemptsRes.count ?? 0);
    setLoading(false);
  }, [testId, profile]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleStart = async () => {
    if (!testId) return;
    setStarting(true);
    const { data, error } = await supabase.rpc('start_test_attempt', { p_test_id: testId });
    setStarting(false);

    if (error) {
      toast(error.message, 'error');
      return;
    }

    navigate(`/student/test/${data}/run`);
  };

  if (loading || accessLoading) return <FullPageSpinner message="Loading test details..." />;

  if (!test) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <AlertCircle className="mb-4 h-12 w-12 text-error-400" />
        <h2 className="text-xl font-bold text-white">Test Not Found</h2>
        <Link to="/student/tests" className="btn-primary mt-4">Back to Tests</Link>
      </div>
    );
  }

  const locked = !canAccess(test);
  // max_attempts = null means unlimited. An unfinished attempt can always be resumed.
  const maxReached = !hasOpenAttempt && test.max_attempts !== null && attemptCount >= test.max_attempts;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Test Instructions" description="Please read carefully before starting" />

      <div className="card p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white">{test.title}</h2>
            {test.subject && <p className="mt-1 text-sm text-navy-400">{test.subject.name}</p>}
          </div>
          {test.is_free ? <Badge variant="success">Free</Badge> : <Badge variant="warning">Premium</Badge>}
        </div>

        {test.description && <p className="mt-4 text-sm text-navy-300">{test.description}</p>}

        {/* Test details */}
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-navy-800 bg-navy-900/40 p-4">
            <FileQuestion className="mb-2 h-5 w-5 text-brand-400" />
            <p className="text-2xl font-bold text-white">{questionCount}</p>
            <p className="text-xs text-navy-400">Questions</p>
          </div>
          <div className="rounded-lg border border-navy-800 bg-navy-900/40 p-4">
            <Award className="mb-2 h-5 w-5 text-success-400" />
            <p className="text-2xl font-bold text-white">{test.total_marks}</p>
            <p className="text-xs text-navy-400">Total Marks</p>
          </div>
          <div className="rounded-lg border border-navy-800 bg-navy-900/40 p-4">
            <Clock className="mb-2 h-5 w-5 text-accent-400" />
            <p className="text-2xl font-bold text-white">{test.duration_minutes}</p>
            <p className="text-xs text-navy-400">Minutes</p>
          </div>
          <div className="rounded-lg border border-navy-800 bg-navy-900/40 p-4">
            <AlertCircle className="mb-2 h-5 w-5 text-warning-400" />
            <p className="text-2xl font-bold text-white">{formatAttempts(test.max_attempts)}</p>
            <p className="text-xs text-navy-400">Max Attempts</p>
          </div>
        </div>

        {/* Instructions */}
        <div className="mt-6 rounded-lg border border-navy-800 bg-navy-900/40 p-5">
          <h3 className="font-semibold text-white">Instructions</h3>
          <ul className="mt-3 space-y-2 text-sm text-navy-300">
            <li className="flex items-start gap-2"><span className="text-brand-400">•</span> The test has {questionCount} questions worth {test.total_marks} marks total.</li>
            <li className="flex items-start gap-2"><span className="text-brand-400">•</span> {test.timer_enabled ? `A timer of ${test.duration_minutes} minutes will be active. The test auto-submits when time runs out.` : 'There is no time limit for this test.'}</li>
            <li className="flex items-start gap-2"><span className="text-brand-400">•</span> {test.max_attempts === null ? `Unlimited attempts allowed. You have finished ${attemptCount} so far.` : `You have used ${attemptCount} of ${test.max_attempts} attempt(s).`}</li>
            <li className="flex items-start gap-2"><span className="text-brand-400">•</span> Each question may have negative marks for wrong answers.</li>
            <li className="flex items-start gap-2"><span className="text-brand-400">•</span> You can navigate between questions before submitting.</li>
            <li className="flex items-start gap-2"><span className="text-brand-400">•</span> Results are calculated instantly upon submission.</li>
          </ul>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <Link to="/student/tests" className="btn-secondary">Cancel</Link>
          {locked ? (
            <Link to="/student/plans" className="btn-primary">
              <Lock className="h-4 w-4" /> Upgrade to Unlock
            </Link>
          ) : maxReached ? (
            <button disabled className="btn-primary opacity-50 cursor-not-allowed">
              Max Attempts Reached
            </button>
          ) : (
            <button onClick={handleStart} disabled={starting} className="btn-primary">
              {starting ? 'Starting...' : hasOpenAttempt ? 'Resume Test' : 'Start Test'} <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
