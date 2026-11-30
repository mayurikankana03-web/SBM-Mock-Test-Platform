import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import type { AccessInfo, MockTest } from '@/types/database';

const none: AccessInfo = { active: false, all_subjects: false, subject_ids: [], ends_at: null };

/** Loads which premium subjects the signed-in student can open (calculated by PostgreSQL). */
export function useAccess() {
  const { profile } = useAuth();
  const [access, setAccess] = useState<AccessInfo>(none);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!profile || profile.role !== 'student') {
      setAccess(none);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase.rpc('get_my_access');
    setAccess(error || !data ? none : (data as AccessInfo));
    setLoading(false);
  }, [profile]);

  useEffect(() => { load(); }, [load]);

  const canAccess = useCallback(
    (test: Pick<MockTest, 'is_free' | 'subject_id'>) =>
      test.is_free || access.all_subjects || (!!test.subject_id && access.subject_ids.includes(test.subject_id)),
    [access],
  );

  return { access, loading, canAccess, reload: load };
}
