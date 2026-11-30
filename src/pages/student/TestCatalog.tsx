import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Clock, Lock, Award, ArrowRight, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAccess } from '@/lib/useAccess';
import { PageHeader, Badge } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import type { MockTest, Subject } from '@/types/database';

export default function TestCatalog() {
  const { canAccess } = useAccess();
  const [loading, setLoading] = useState(true);
  const [tests, setTests] = useState<(MockTest & { subject?: Subject })[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'free' | 'premium'>('all');

  const fetchTests = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('mock_tests')
      .select('*, subject:subjects(*)')
      .eq('is_published', true)
      .order('created_at', { ascending: false });

    setTests((data as (MockTest & { subject?: Subject })[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchTests(); }, [fetchTests]);

  const filtered = tests.filter((t) => {
    if (filter === 'free' && !t.is_free) return false;
    if (filter === 'premium' && t.is_free) return false;
    if (search && !t.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader title="Test Catalog" description="Browse and take available mock tests" />

      {/* Filters */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
          <input
            className="input-field pl-10"
            placeholder="Search tests..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          {(['all', 'free', 'premium'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium capitalize transition-all ${
                filter === f ? 'border-brand-500 bg-brand-500/10 text-brand-400' : 'border-navy-700 text-navy-400 hover:border-navy-600'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-8 w-8" />} title="No tests found" description="Try adjusting your search or filters." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((test) => {
            const locked = !canAccess(test);
            return (
              <div key={test.id} className="card card-hover flex flex-col p-5">
                <div className="flex items-start justify-between">
                  <div className="rounded-lg bg-brand-500/10 p-2.5 text-brand-400">
                    <ClipboardList className="h-5 w-5" />
                  </div>
                  {test.is_free ? (
                    <Badge variant="success">Free</Badge>
                  ) : (
                    <Badge variant="warning"><Lock className="h-3 w-3" /> Premium</Badge>
                  )}
                </div>
                <h3 className="mt-3 font-semibold text-white">{test.title}</h3>
                {test.subject && <p className="mt-1 text-xs text-navy-400">{test.subject.name}</p>}
                {test.description && <p className="mt-2 text-sm text-navy-400 line-clamp-2">{test.description}</p>}
                <div className="mt-4 flex items-center gap-4 text-xs text-navy-400">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {test.duration_minutes} min</span>
                  <span className="flex items-center gap-1"><Award className="h-3 w-3" /> {test.total_marks} marks</span>
                </div>
                <div className="mt-4 pt-4 border-t border-navy-800">
                  {locked ? (
                    <Link to="/student/plans" className="btn-secondary w-full text-sm">
                      <Lock className="h-3.5 w-3.5" /> Upgrade to unlock
                    </Link>
                  ) : (
                    <Link to={`/student/test/${test.id}/instructions`} className="btn-primary w-full text-sm">
                      Start Test <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
