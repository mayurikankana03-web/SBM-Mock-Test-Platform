import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  GraduationCap, Mail, Lock, User, Eye, EyeOff, ArrowLeft, Phone,
  Briefcase, Award, BookOpen, ChevronDown, Loader2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import type { UserRole, Board, ClassLevel } from '@/types/database';

export default function Register() {
  const { signUp, signIn, profile, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [role, setRole] = useState<UserRole>('student');
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    boardId: '',
    classId: '',
    qualifications: '',
    specialization: '',
    experienceYears: '',
    preferredSubjects: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [boards, setBoards] = useState<Board[]>([]);
  const [boardsLoading, setBoardsLoading] = useState(true);
  const [boardsError, setBoardsError] = useState(false);
  const [classes, setClasses] = useState<ClassLevel[]>([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [classesError, setClassesError] = useState(false);
  const registeredRef = useRef(false);

  // Load boards for student registration (anon-accessible)
  useEffect(() => {
    setBoardsLoading(true);
    setBoardsError(false);
    supabase
      .from('boards')
      .select('*')
      .eq('is_active', true)
      .order('display_order')
      .order('name')
      .then(({ data, error }) => {
        setBoardsLoading(false);
        if (error) {
          setBoardsError(true);
          return;
        }
        setBoards((data as Board[]) ?? []);
      });
  }, []);

  // Load classes when board changes — query exams for the selected board,
  // then classes for those exams, so we only fetch relevant rows.
  useEffect(() => {
    if (!form.boardId) {
      setClasses([]);
      setClassesError(false);
      return;
    }

    setClassesLoading(true);
    setClassesError(false);

    (async () => {
      try {
        // Get active exam IDs for the selected board
        const { data: exams, error: examErr } = await supabase
          .from('exams')
          .select('id')
          .eq('board_id', form.boardId)
          .eq('is_active', true);

        if (examErr) throw examErr;
        if (!exams || exams.length === 0) {
          setClasses([]);
          setClassesLoading(false);
          return;
        }

        const examIds = exams.map((e) => e.id);
        const { data: classData, error: classErr } = await supabase
          .from('classes')
          .select('*')
          .in('exam_id', examIds)
          .eq('is_active', true)
          .order('display_order')
          .order('level')
          .order('name');

        if (classErr) throw classErr;
        setClasses((classData as ClassLevel[]) ?? []);
      } catch {
        setClassesError(true);
        setClasses([]);
      } finally {
        setClassesLoading(false);
      }
    })();
  }, [form.boardId]);

  // After successful student registration, auto-sign-in and redirect
  useEffect(() => {
    if (registeredRef.current && profile && !authLoading) {
      registeredRef.current = false;
      if (profile.role === 'student') {
        navigate('/student', { replace: true });
      } else if (profile.role === 'teacher') {
        navigate('/teacher', { replace: true });
      }
    }
  }, [profile, authLoading, navigate]);

  const handleChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const validate = (): string | null => {
    if (!form.fullName.trim()) return 'Full name is required';
    if (!form.username.trim()) return 'Username is required';
    if (form.username.trim().length < 3) return 'Username must be at least 3 characters';
    if (!/^[a-zA-Z0-9_]+$/.test(form.username.trim()))
      return 'Username can only contain letters, numbers, and underscores';
    if (!form.email.trim()) return 'Email is required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      return 'Please enter a valid email address';
    if (!form.phone.trim()) return 'Phone number is required';
    if (form.password.length < 6) return 'Password must be at least 6 characters';
    if (form.password !== form.confirmPassword) return 'Passwords do not match';

    if (role === 'student') {
      if (!form.boardId) return 'Please select your board';
      if (!form.classId) return 'Please select your class';
    }

    if (role === 'teacher') {
      if (!form.qualifications.trim()) return 'Qualifications are required';
      if (!form.specialization.trim()) return 'Preferred subjects are required';
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = validate();
    if (validationError) {
      toast(validationError, 'error');
      return;
    }

    setLoading(true);

    // Check for duplicate username
    const { data: existing } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', form.username.trim().toLowerCase())
      .maybeSingle();

    if (existing) {
      setLoading(false);
      toast('That username is already taken', 'error');
      return;
    }

    const extra: Record<string, unknown> = {
      username: form.username.trim().toLowerCase(),
      phone: form.phone.trim(),
    };

    if (role === 'student') {
      extra.board_id = form.boardId;
      extra.class_id = form.classId;
    }

    if (role === 'teacher') {
      extra.qualifications = form.qualifications.trim();
      extra.specialization = form.specialization.trim();
      extra.experience_years = parseInt(form.experienceYears) || 0;
      extra.preferred_subjects = form.preferredSubjects.trim();
    }

    const { error } = await signUp(
      form.email.trim(),
      form.password,
      form.fullName.trim(),
      role,
      extra,
    );

    if (error) {
      setLoading(false);
      toast(error, 'error');
      return;
    }

    if (role === 'teacher') {
      setLoading(false);
      toast('Account created! Your teacher application is pending admin approval.', 'success');
      // Auto sign-in so the teacher can see their pending status on the dashboard
      const { error: signInError } = await signIn(form.email.trim(), form.password);
      if (signInError) {
        navigate('/login');
      } else {
        registeredRef.current = true;
      }
    } else {
      // Auto sign-in the student and redirect to dashboard
      const { error: signInError } = await signIn(form.email.trim(), form.password);
      setLoading(false);
      if (signInError) {
        toast('Account created! Please sign in.', 'success');
        navigate('/login');
      } else {
        toast('Welcome to SBM!', 'success');
        registeredRef.current = true;
      }
    }
  };

  return (
    <div className="mx-auto flex max-w-lg flex-col px-4 py-16 sm:px-6">
      <Link to="/" className="mb-8 flex items-center gap-2 text-sm text-navy-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" />
        Back to home
      </Link>

      <div className="card p-8 animate-fade-in-up">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-lg shadow-brand-500/30">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Create Account</h1>
          <p className="mt-1 text-sm text-navy-400">Join Smart Business Model today</p>
        </div>

        {/* Role selector */}
        <div className="mb-5">
          <label className="input-label">Register as</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRole('student')}
              className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all ${
                role === 'student'
                  ? 'border-brand-500 bg-brand-500/10 text-brand-400'
                  : 'border-navy-700 text-navy-400 hover:border-navy-600'
              }`}
            >
              <User className="h-4 w-4" />
              Student
            </button>
            <button
              type="button"
              onClick={() => setRole('teacher')}
              className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all ${
                role === 'teacher'
                  ? 'border-brand-500 bg-brand-500/10 text-brand-400'
                  : 'border-navy-700 text-navy-400 hover:border-navy-600'
              }`}
            >
              <Briefcase className="h-4 w-4" />
              Teacher
            </button>
          </div>
          {role === 'teacher' && (
            <p className="mt-2 text-xs text-warning-400">
              Teacher accounts require admin approval before accessing features.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="input-label">Full Name</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input
                className="input-field pl-10"
                placeholder="John Doe"
                value={form.fullName}
                onChange={(e) => handleChange('fullName', e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">Username</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                <input
                  className="input-field pl-10"
                  placeholder="johndoe"
                  value={form.username}
                  onChange={(e) => handleChange('username', e.target.value)}
                  required
                  minLength={3}
                  autoComplete="username"
                />
              </div>
            </div>
            <div>
              <label className="input-label">Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                <input
                  type="tel"
                  className="input-field pl-10"
                  placeholder="+91 9876543210"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  required
                  autoComplete="tel"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="input-label">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input
                type="email"
                className="input-field pl-10"
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => handleChange('email', e.target.value)}
                required
                autoComplete="email"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input-field pl-10 pr-10"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => handleChange('password', e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-500 hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="input-label">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input-field pl-10"
                  placeholder="••••••••"
                  value={form.confirmPassword}
                  onChange={(e) => handleChange('confirmPassword', e.target.value)}
                  required
                  autoComplete="new-password"
                />
              </div>
            </div>
          </div>

          {/* Student-specific fields */}
          {role === 'student' && (
            <div className="space-y-4 border-t border-navy-800 pt-4">
              <div>
                <label className="input-label">Board</label>
                <div className="relative">
                  <select
                    className="input-field appearance-none pr-10"
                    value={form.boardId}
                    onChange={(e) => {
                      handleChange('boardId', e.target.value);
                      handleChange('classId', '');
                    }}
                    required
                    disabled={boardsLoading}
                  >
                    <option value="">{boardsLoading ? 'Loading boards...' : 'Select your board'}</option>
                    {boards.map((board) => (
                      <option key={board.id} value={board.id}>
                        {board.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                </div>
                {boardsError && (
                  <p className="mt-1 text-xs text-error-400">Could not load boards. Please refresh the page.</p>
                )}
                {!boardsLoading && !boardsError && boards.length === 0 && (
                  <p className="mt-1 text-xs text-navy-500">No boards available yet — please check back later.</p>
                )}
              </div>
              <div>
                <label className="input-label">Class</label>
                <div className="relative">
                  <select
                    className="input-field appearance-none pr-10 disabled:opacity-50 disabled:cursor-not-allowed"
                    value={form.classId}
                    onChange={(e) => handleChange('classId', e.target.value)}
                    required
                    disabled={!form.boardId || classesLoading}
                  >
                    <option value="">
                      {classesLoading ? 'Loading classes...' : form.boardId ? 'Select your class' : 'Select a board first'}
                    </option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </select>
                  {classesLoading ? (
                    <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-brand-400" />
                  ) : (
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                  )}
                </div>
                {classesError && (
                  <p className="mt-1 text-xs text-error-400">Could not load classes. Please try selecting the board again.</p>
                )}
                {!classesLoading && !classesError && form.boardId && classes.length === 0 && (
                  <p className="mt-1 text-xs text-navy-500">No classes available for this board yet.</p>
                )}
              </div>
            </div>
          )}

          {/* Teacher-specific fields */}
          {role === 'teacher' && (
            <div className="space-y-4 border-t border-navy-800 pt-4">
              <div>
                <label className="input-label">Qualification</label>
                <div className="relative">
                  <Award className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                  <input
                    className="input-field pl-10"
                    placeholder="M.Sc, B.Ed, etc."
                    value={form.qualifications}
                    onChange={(e) => handleChange('qualifications', e.target.value)}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="input-label">Experience (Years)</label>
                <input
                  type="number"
                  min="0"
                  className="input-field"
                  placeholder="0"
                  value={form.experienceYears}
                  onChange={(e) => handleChange('experienceYears', e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">Preferred Subjects</label>
                <div className="relative">
                  <BookOpen className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
                  <input
                    className="input-field pl-10"
                    placeholder="Mathematics, Science, English, etc."
                    value={form.specialization}
                    onChange={(e) => handleChange('specialization', e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-navy-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-400 hover:text-brand-300">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
