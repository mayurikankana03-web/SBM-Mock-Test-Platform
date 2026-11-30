import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { History, Clock, Award, TrendingUp } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader, Badge } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import type { TestAttempt, MockTest } from '@/types/database';

export default function StudentHistory() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [attempts, setAttempts] = useState<(TestAttempt & { test?: MockTest })[]>([]);

  const fetchData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    const { data } = await supabase
      .from('test_attempts')
      .select('*, test:mock_tests(*)')
      .eq('student_id', profile.id)
      .order('created_at', { ascending: false });

    setAttempts((data as (TestAttempt & { test?: MockTest })[]) ?? []);
    setLoading(false);
  }, [profile]);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader title="Attempt History" description="Your complete test attempt history" />

      {attempts.length === 0 ? (
        <EmptyState
          icon={<History className="h-8 w-8" />}
          title="No attempts yet"
          description="Start taking tests to see your history here."
          action={<Link to="/student/tests" className="btn-primary">Browse Tests</Link>}
        />
      ) : (
        <div className="space-y-4">
          {attempts.map((attempt) => {
            const minutes = Math.floor(attempt.time_taken_seconds / 60);
            const seconds = attempt.time_taken_seconds % 60;
            return (
              <div key={attempt.id} className="card card-hover p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-white">{attempt.test?.title ?? 'Test'}</h3>
                    <p className="mt-1 text-xs text-navy-400">
                      {new Date(attempt.started_at).toLocaleDateString()} at{' '}
                      {new Date(attempt.started_at).toLocaleTimeString()}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-navy-400">
                      <span className="flex items-center gap-1"><Award className="h-3 w-3" /> {attempt.score}/{attempt.total_marks}</span>
                      <span className="flex items-center gap-1"><TrendingUp className="h-3 w-3" /> {attempt.percentage}%</span>
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {minutes}m {seconds}s</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={attempt.status === 'submitted' ? 'success' : attempt.status === 'auto_submitted' ? 'warning' : 'neutral'}>
                      {attempt.status.replace('_', ' ')}
                    </Badge>
                    <Link
                      to={`/student/test/${attempt.id}/result`}
                      className="rounded-lg border border-navy-700 px-3 py-1.5 text-xs font-medium text-navy-300 hover:border-brand-500 hover:text-white"
                    >
                      View Result
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
