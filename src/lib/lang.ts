import type { Lang } from '@/types/database';

export const LANG_LABELS: Record<Lang, string> = { en: 'English', asm: 'অসমীয়া', hin: 'हिन्दी' };

/** Pick the text for a language, falling back to English when a translation is empty. */
export function pickText(lang: Lang, en: string | null | undefined, asm?: string | null, hin?: string | null): string {
  const value = lang === 'asm' ? asm : lang === 'hin' ? hin : en;
  return (value && value.trim()) || en || '';
}

export function formatAttempts(max: number | null | undefined): string {
  return max === null || max === undefined ? 'Unlimited' : String(max);
}
