import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { GraduationCap, Mail, Lock, Eye, EyeOff, ArrowLeft, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';

export default function Login() {
  const { signIn, profile, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const submittedRef = useRef(false);

  const from = (location.state as { from?: { pathname?: string } })?.from?.pathname;

  // After a successful sign-in, the profile loads via onAuthStateChange.
  // This effect watches for the profile to appear and then redirects.
  useEffect(() => {
    if (submittedRef.current && profile && !authLoading) {
      submittedRef.current = false;
      if (from) {
        navigate(from, { replace: true });
      } else {
        const redirect = profile.role === 'admin' ? '/admin' : profile.role === 'teacher' ? '/teacher' : '/student';
        navigate(redirect, { replace: true });
      }
    }
  }, [profile, authLoading, from, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!identifier.trim() || !password) {
      toast('Please enter your email/username and password', 'error');
      return;
    }

    setLoading(true);
    const { error } = await signIn(identifier, password);
    setLoading(false);

    if (error) {
      toast(error, 'error');
      return;
    }

    toast('Welcome back!', 'success');
    submittedRef.current = true;
    // The useEffect above will fire when profile loads and redirect
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16 sm:px-6">
      <Link to="/" className="mb-8 flex items-center gap-2 text-sm text-navy-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" />
        Back to home
      </Link>

      <div className="card p-8 animate-fade-in-up">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-lg shadow-brand-500/30">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Welcome Back</h1>
          <p className="mt-1 text-sm text-navy-400">Sign in to your SBM account</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="input-label">Email or Username</label>
            <div className="relative">
              {identifier.includes('@') ? (
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              ) : (
                <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              )}
              <input
                type="text"
                className="input-field pl-10"
                placeholder="you@example.com or username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                autoComplete="username"
              />
            </div>
          </div>

          <div>
            <label className="input-label">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input
                type={showPassword ? 'text' : 'password'}
                className="input-field pl-10 pr-10"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-500 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-2 text-right">
              <Link to="/forgot-password" className="text-xs text-brand-400 hover:text-brand-300">Forgot password?</Link>
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-navy-400">
          Don't have an account?{' '}
          <Link to="/register" className="font-semibold text-brand-400 hover:text-brand-300">
            Register here
          </Link>
        </p>

        <div className="mt-6 rounded-lg border border-navy-700 bg-navy-800/30 p-3 text-center text-xs text-navy-400">
          Admin accounts are created internally. No public admin registration.
        </div>
      </div>
    </div>
  );
}
