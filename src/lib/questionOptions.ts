import { supabase } from '@/lib/supabase';

export interface OptionInput {
  id?: string;
  option_text: string;
  option_text_asm: string;
  option_text_hin: string;
  image_url?: string;
  is_correct: boolean;
}

/**
 * Saves the options of a question WITHOUT deleting and re-creating them.
 * Existing options keep their ids, so students' past answers stay linked to the option they chose.
 * Order: update, insert, then delete leftovers, so a failure never leaves a question without options.
 */
export async function saveQuestionOptions(questionId: string, options: OptionInput[]): Promise<void> {
  const { data: existing, error: loadError } = await supabase
    .from('question_options')
    .select('id')
    .eq('question_id', questionId);
  if (loadError) throw loadError;

  const keep = new Set(options.filter((o) => o.id).map((o) => o.id as string));
  const toDelete = ((existing as { id: string }[] | null) ?? []).map((r) => r.id).filter((id) => !keep.has(id));

  for (let idx = 0; idx < options.length; idx += 1) {
    const o = options[idx];
    const row = {
      question_id: questionId,
      option_text: o.option_text.trim(),
      option_text_asm: o.option_text_asm.trim() || null,
      option_text_hin: o.option_text_hin.trim() || null,
      image_url: o.image_url || null,
      is_correct: o.is_correct,
      display_order: idx,
      option_label: String.fromCharCode(65 + idx),
    };
    const { error } = o.id
      ? await supabase.from('question_options').update(row).eq('id', o.id)
      : await supabase.from('question_options').insert(row);
    if (error) throw error;
  }

  if (toDelete.length > 0) {
    const { error } = await supabase.from('question_options').delete().in('id', toDelete);
    if (error) throw error;
  }
}

const ALLOWED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/** Uploads an image to the question-images bucket and returns its public URL. */
export async function uploadQuestionImage(file: File, prefix = 'q'): Promise<string> {
  if (file.size > 5 * 1024 * 1024) throw new Error('Image must be under 5MB');
  if (!ALLOWED.includes(file.type)) throw new Error('Only PNG, JPEG, WebP, or GIF images are allowed');
  const ext = (file.name.split('.').pop() ?? 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
  const fileName = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || 'png'}`;
  const { error } = await supabase.storage.from('question-images').upload(fileName, file, { cacheControl: '3600', upsert: false });
  if (error) throw error;
  return supabase.storage.from('question-images').getPublicUrl(fileName).data.publicUrl;
}

/** Returns true when the subject already has a question with the same text (ignoring case and spacing). */
export async function hasDuplicateQuestion(subjectId: string, text: string, excludeId: string | null): Promise<boolean> {
  const { data, error } = await supabase.rpc('find_duplicate_question', {
    p_subject_id: subjectId,
    p_text: text,
    p_exclude_id: excludeId,
  });
  // if the check itself fails, do not block saving
  return !error && !!data;
}
