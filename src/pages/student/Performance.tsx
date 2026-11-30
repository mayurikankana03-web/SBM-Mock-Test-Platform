import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, Target, Award, Clock, BarChart3 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader, StatCard } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { formatDate } from '@/lib/format';

interface AttemptRow {
  id: string;
  percentage: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  time_taken_seconds: number | null;
  submitted_at: string | null;
  test: { title: string; subject: { name: string } | null } | null;
}

function barColor(pct: number) {
  if (pct >= 70) return 'bg-success-500';
  if (pct >= 40) return 'bg-warning-500';
  return 'bg-error-500';
}

export default function StudentPerformance() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<AttemptRow[]>([]);

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('test_attempts')
      .select('id, percentage, correct_count, wrong_count, unanswered_count, time_taken_seconds, submitted_at, test:mock_tests(title, subject:subjects(name))')
      .eq('student_id', profile.id)
      .in('status', ['submitted', 'auto_submitted'])
      .order('submitted_at', { ascending: false })
      .limit(200)
      .then(({ data }) => {
        setRows((data as unknown as AttemptRow[]) ?? []);
        setLoading(false);
      });
  }, [profile]);

  const stats = useMemo(() => {
    if (rows.length === 0) return null;
    const pcts = rows.map((r) => Number(r.percentage));
    const correct = rows.reduce((s, r) => s + r.correct_count, 0);
    const wrong = rows.reduce((s, r) => s + r.wrong_count, 0);
    const seconds = rows.reduce((s, r) => s + (r.time_taken_seconds ?? 0), 0);

    const bySubject = new Map<string, { total: number; count: number }>();
    rows.forEach((r) => {
      const name = r.test?.subject?.name ?? 'General';
      const cur = bySubject.get(name) ?? { total: 0, count: 0 };
      cur.total += Number(r.percentage);
      cur.count += 1;
      bySubject.set(name, cur);
    });

    return {
      taken: rows.length,
      avg: pcts.reduce((a, b) => a + b, 0) / pcts.length,
      best: Math.max(...pcts),
      accuracy: correct + wrong > 0 ? (correct / (correct + wrong)) * 100 : 0,
      hours: seconds / 3600,
      subjects: [...bySubject.entries()]
        .map(([name, v]) => ({ name, avg: v.total / v.count, count: v.count }))
        .sort((a, b) => b.avg - a.avg),
      trend: rows.slice(0, 10).reverse(),
    };
  }, [rows]);

  if (loading) return <CardSpinner />;

  if (!stats) {
    return (
      <div>
        <PageHeader title="Performance" description="Your progress across all tests" />
        <EmptyState
          icon={<BarChart3 className="h-8 w-8" />}
          title="No results yet"
          description="Finish a test and your analytics will show up here."
          action={<Link to="/student/tests" className="btn-primary">Browse tests</Link>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Performance" description="Your progress across all tests" />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Tests finished" value={stats.taken} icon={Award} color="brand" />
        <StatCard label="Average score" value={`${stats.avg.toFixed(1)}%`} icon={TrendingUp} color="success" />
        <StatCard label="Best score" value={`${stats.best.toFixed(1)}%`} icon={Target} color="warning" />
        <StatCard label="Accuracy" value={`${stats.accuracy.toFixed(0)}%`} icon={Clock} color="brand" />
      </div>

      <div className="card mb-6 p-4 sm:p-6">
        <h2 className="mb-1 text-lg font-semibold text-white">Last {stats.trend.length} results</h2>
        <p className="mb-4 text-xs text-navy-400">Oldest on the left. Total practice time: {stats.hours.toFixed(1)} h</p>
        <div className="flex h-40 items-end gap-1.5 sm:gap-2" role="img" aria-label="Score trend of recent tests">
          {stats.trend.map((r) => {
            const pct = Math.max(0, Math.min(100, Number(r.percentage)));
            return (
              <div key={r.id} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${r.test?.title ?? 'Test'}: ${pct}% (${formatDate(r.submitted_at)})`}>
                <span className="text-[10px] text-navy-400">{Math.round(pct)}</span>
                <div className={`w-full rounded-t ${barColor(pct)}`} style={{ height: `${Math.max(pct, 3)}%` }} />
              </div>
            );
          })}
        </div>
      </div>

      <div className="card p-4 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold text-white">By subject</h2>
        <div className="space-y-4">
          {stats.subjects.map((s) => (
            <div key={s.name}>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="text-white">{s.name} <span className="text-xs text-navy-500">· {s.count} test{s.count > 1 ? 's' : ''}</span></span>
                <span className="font-semibold text-navy-200">{s.avg.toFixed(1)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-navy-800">
                <div className={`h-full rounded-full ${barColor(s.avg)}`} style={{ width: `${Math.min(100, s.avg)}%` }} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-5 text-xs text-navy-500">Tip: practise the subjects at the bottom of this list first.</p>
      </div>
    </div>
  );
}
