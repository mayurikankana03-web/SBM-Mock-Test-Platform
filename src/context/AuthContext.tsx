import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile, TeacherProfile, UserRole } from '@/types/database';

interface SignUpExtra {
  username?: string;
  phone?: string;
  board_id?: string;
  class_id?: string;
  qualifications?: string;
  specialization?: string;
  experience_years?: number;
  preferred_subjects?: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  teacherProfile: TeacherProfile | null;
  loading: boolean;
  signIn: (identifier: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, fullName: string, role: UserRole, extra?: SignUpExtra) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (userId: string) => {
    // Expire finished subscriptions first so subscription_status is always current
    await supabase.rpc('refresh_subscription_status');

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching profile:', error);
      return;
    }

    setProfile(data as Profile | null);

    if (data?.role === 'teacher') {
      const { data: tpData } = await supabase
        .from('teacher_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      const tp = tpData as TeacherProfile | null;
      setTeacherProfile(tp);

      // Teacher details typed at sign-up are kept in the sign-up metadata, because with email
      // confirmation there is no session yet to save them. Apply them on the first sign-in.
      if (tp && !tp.qualifications && !tp.specialization && !tp.experience_years) {
        const { data: sessionData } = await supabase.auth.getSession();
        const meta = sessionData.session?.user.user_metadata as Record<string, unknown> | undefined;
        const qualifications = typeof meta?.qualifications === 'string' ? meta.qualifications : '';
        const specialization = typeof meta?.specialization === 'string' ? meta.specialization : '';
        const experience = Number(meta?.experience_years ?? 0) || 0;
        if (qualifications || specialization || experience) {
          const { data: updated } = await supabase
            .from('teacher_profiles')
            .update({ qualifications, specialization, experience_years: experience })
            .eq('user_id', userId)
            .select('*')
            .maybeSingle();
          if (updated) setTeacherProfile(updated as TeacherProfile);
        }
      }
    } else {
      setTeacherProfile(null);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  }, [user, fetchProfile]);

  useEffect(() => {
    let mounted = true;
    let profileFetched = false;

    const handleSession = (newSession: Session | null) => {
      if (!mounted) return;
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession?.user) {
        if (!profileFetched) {
          profileFetched = true;
          fetchProfile(newSession.user.id).finally(() => {
            if (mounted) setLoading(false);
          });
        }
      } else {
        profileFetched = false;
        setProfile(null);
        setTeacherProfile(null);
        setLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      handleSession(data.session);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!mounted) return;

      // Only react to sign-in / sign-out events. Ignore TOKEN_REFRESHED,
      // PASSWORD_RECOVERY, MFA, and other non-auth-transition events —
      // they fire periodically and would cause unnecessary re-renders
      // and profile re-fetches, which makes the preview flicker.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        handleSession(newSession);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signIn = useCallback(async (identifier: string, password: string) => {
    // If identifier contains '@', use it as email directly
    // Otherwise, look up the email via the get_email_by_identifier function
    let emailToUse = identifier.trim();

    if (!identifier.includes('@')) {
      const { data, error } = await supabase
        .rpc('get_email_by_identifier', { p_identifier: identifier.trim() });

      if (error) {
        return { error: 'Unable to find account with that username' };
      }

      if (!data) {
        return { error: 'No account found with that username' };
      }

      emailToUse = data as string;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: emailToUse,
      password,
    });
    return { error: error?.message ?? null };
  }, []);

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
      role: UserRole,
      extra?: SignUpExtra,
    ) => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            full_name: fullName,
            role,
            username: extra?.username ?? '',
            phone: extra?.phone ?? '',
            board_id: extra?.board_id ?? '',
            class_id: extra?.class_id ?? '',
            qualifications: extra?.qualifications ?? '',
            experience_years: extra?.experience_years ?? 0,
            specialization: extra?.specialization ?? '',
          },
        },
      });

      if (error) return { error: error.message };

      // If teacher, update teacher_profile with extra fields
      if (role === 'teacher' && data.user) {
        await supabase
          .from('teacher_profiles')
          .update({
            qualifications: extra?.qualifications ?? '',
            experience_years: extra?.experience_years ?? 0,
            specialization: extra?.specialization ?? '',
          })
          .eq('user_id', data.user.id);
      }

      return { error: null };
    },
    [],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setTeacherProfile(null);
  }, []);

  const value: AuthContextValue = {
    session,
    user,
    profile,
    teacherProfile,
    loading,
    signIn,
    signUp,
    signOut,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
