import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList, Lock, TrendingUp, Award, Clock, CheckCircle2,
  ArrowRight, Sparkles,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { useAccess } from '@/lib/useAccess';
import { StatCard, Badge } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import type { MockTest, TestAttempt } from '@/types/database';

export default function StudentDashboard() {
  const { profile } = useAuth();
  const { access, canAccess } = useAccess();
  const [loading, setLoading] = useState(true);
  const [freeTests, setFreeTests] = useState<MockTest[]>([]);
  const [premiumTests, setPremiumTests] = useState<MockTest[]>([]);
  const [recentAttempts, setRecentAttempts] = useState<TestAttempt[]>([]);
  const [stats, setStats] = useState({ avgScore: 0, attempts: 0 });

  const fetchData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);

    const [freeRes, premiumRes, attemptsRes] = await Promise.all([
      supabase.from('mock_tests').select('*').eq('is_published', true).eq('is_free', true).limit(5),
      supabase.from('mock_tests').select('*').eq('is_published', true).eq('is_free', false).limit(3),
      supabase
        .from('test_attempts')
        .select('*, test:mock_tests(title)')
        .eq('student_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(5),
    ]);

    setFreeTests(freeRes.data as MockTest[] ?? []);
    setPremiumTests(premiumRes.data as MockTest[] ?? []);
    setRecentAttempts(attemptsRes.data as TestAttempt[] ?? []);

    const attempts = attemptsRes.data as TestAttempt[] ?? [];
    if (attempts.length > 0) {
      const avg = attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length;
      setStats({ avgScore: Math.round(avg), attempts: attempts.length });
    }

    setLoading(false);
  }, [profile]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) return <CardSpinner />;

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div className="relative overflow-hidden rounded-2xl border border-navy-800 bg-gradient-to-br from-navy-900 to-brand-950/30 p-6 sm:p-8">
        <div className="absolute right-0 top-0 h-48 w-48 rounded-full bg-brand-500/10 blur-3xl" />
        <div className="relative">
          <p className="text-sm text-navy-400">Welcome back,</p>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">{profile?.full_name}</h1>
          <div className="mt-4 flex flex-wrap gap-3">
            <Badge variant={access.active ? 'success' : 'neutral'}>
              {access.active ? <><Sparkles className="h-3 w-3" /> Premium</> : 'Free Plan'}
            </Badge>
            <Badge variant="info">{profile?.email}</Badge>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Tests Attempted" value={stats.attempts} icon={ClipboardList} color="brand" />
        <StatCard label="Average Score" value={`${stats.avgScore}%`} icon={TrendingUp} color="success" />
        <StatCard label="Available Free Tests" value={freeTests.length} icon={CheckCircle2} color="accent" />
        <StatCard label="Premium Tests" value={premiumTests.length} icon={Lock} color="warning" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Available Free Tests */}
        <div className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Available Free Tests</h2>
            <Link to="/student/tests" className="text-sm text-brand-400 hover:text-brand-300">View all</Link>
          </div>
          {freeTests.length === 0 ? (
            <EmptyState icon={<ClipboardList className="h-8 w-8" />} title="No free tests yet" description="Check back soon for new tests." />
          ) : (
            <div className="space-y-3">
              {freeTests.map((test) => (
                <Link
                  key={test.id}
                  to={`/student/test/${test.id}/instructions`}
                  className="flex items-center justify-between rounded-lg border border-navy-800 bg-navy-900/40 p-4 transition-all hover:border-brand-500/40 hover:bg-navy-900/60"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">{test.title}</p>
                    <p className="mt-1 flex items-center gap-3 text-xs text-navy-400">
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {test.duration_minutes} min</span>
                      <span>{test.total_marks} marks</span>
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 flex-shrink-0 text-navy-500" />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Premium Tests */}
        <div className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Premium Tests</h2>
            <Link to="/student/tests" className="text-sm text-brand-400 hover:text-brand-300">View all</Link>
          </div>
          {premiumTests.length === 0 ? (
            <EmptyState icon={<Award className="h-8 w-8" />} title="No premium tests yet" description="Premium tests will appear here." />
          ) : (
            <div className="space-y-3">
              {premiumTests.map((test) => (
                <div
                  key={test.id}
                  className="flex items-center justify-between rounded-lg border border-navy-800 bg-navy-900/40 p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">{test.title}</p>
                    <p className="mt-1 flex items-center gap-3 text-xs text-navy-400">
                      <span className="flex items-center gap-1"><Lock className="h-3 w-3" /> Premium</span>
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {test.duration_minutes} min</span>
                    </p>
                  </div>
                  {canAccess(test) ? (
                    <Link to={`/student/test/${test.id}/instructions`} className="btn-primary text-xs px-3 py-1.5">
                      Start
                    </Link>
                  ) : (
                    <Link to="/student/plans"><Badge variant="warning"><Lock className="h-3 w-3" /> Upgrade</Badge></Link>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Results */}
      <div className="card p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Recent Results</h2>
          <Link to="/student/history" className="text-sm text-brand-400 hover:text-brand-300">View history</Link>
        </div>
        {recentAttempts.length === 0 ? (
          <EmptyState icon={<TrendingUp className="h-8 w-8" />} title="No attempts yet" description="Start a test to see your results here." action={<Link to="/student/tests" className="btn-primary">Browse Tests</Link>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-800 text-left text-xs text-navy-400">
                  <th className="pb-2 pr-4 font-medium">Test</th>
                  <th className="pb-2 pr-4 font-medium">Score</th>
                  <th className="pb-2 pr-4 font-medium">Percentage</th>
                  <th className="pb-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentAttempts.map((attempt) => (
                  <tr key={attempt.id} className="border-b border-navy-800/50">
                    <td className="py-3 pr-4 text-white">
                      {(attempt as TestAttempt & { test?: { title: string } }).test?.title ?? 'Test'}
                    </td>
                    <td className="py-3 pr-4 text-navy-300">{attempt.score} / {attempt.total_marks}</td>
                    <td className="py-3 pr-4">
                      <span className={attempt.percentage >= 60 ? 'text-success-400' : 'text-warning-400'}>
                        {attempt.percentage}%
                      </span>
                    </td>
                    <td className="py-3">
                      <Badge variant={attempt.status === 'submitted' ? 'success' : attempt.status === 'auto_submitted' ? 'warning' : 'neutral'}>
                        {attempt.status.replace('_', ' ')}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
