import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type {
  EducationCategory, Board, Exam, ClassLevel, Subject, Chapter, Topic,
} from '@/types/database';

interface HierarchyData {
  categories: EducationCategory[];
  boards: Board[];
  exams: Exam[];
  classes: ClassLevel[];
  subjects: Subject[];
  chapters: Chapter[];
  topics: Topic[];
}

const emptyData: HierarchyData = {
  categories: [], boards: [], exams: [], classes: [], subjects: [], chapters: [], topics: [],
};

export function useHierarchy() {
  const [data, setData] = useState<HierarchyData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [cat, bd, ex, cl, sj, ch, tp] = await Promise.all([
        supabase.from('education_categories').select('*').order('display_order').order('name'),
        supabase.from('boards').select('*').order('display_order').order('name'),
        supabase.from('exams').select('*').order('display_order').order('name'),
        supabase.from('classes').select('*').order('display_order').order('name'),
        supabase.from('subjects').select('*').order('display_order').order('name'),
        supabase.from('chapters').select('*').order('display_order').order('name'),
        supabase.from('topics').select('*').order('display_order').order('name'),
      ]);
      setData({
        categories: (cat.data as EducationCategory[]) ?? [],
        boards: (bd.data as Board[]) ?? [],
        exams: (ex.data as Exam[]) ?? [],
        classes: (cl.data as ClassLevel[]) ?? [],
        subjects: (sj.data as Subject[]) ?? [],
        chapters: (ch.data as Chapter[]) ?? [],
        topics: (tp.data as Topic[]) ?? [],
      });
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, reload: fetch };
}
