import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';

export default function ResetPassword() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [checked, setChecked] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  // The email link signs the user in with a short-lived recovery session
  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        setReady(true);
        setChecked(true);
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
      setChecked(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return toast('Password must be at least 8 characters', 'error');
    if (password !== confirm) return toast('Passwords do not match', 'error');
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) return toast(error.message, 'error');
    toast('Password updated. Please sign in with your new password.', 'success');
    await supabase.auth.signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="card p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-white">Set a new password</h1>
        {!checked ? (
          <p className="mt-4 text-sm text-navy-400">Checking your reset link...</p>
        ) : !ready ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-navy-300">This reset link is invalid or has expired.</p>
            <Link to="/forgot-password" className="btn-primary w-full">Request a new link</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input type="password" className="input-field pl-10" placeholder="New password (min 8 characters)" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input type="password" className="input-field pl-10" placeholder="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" />
            </div>
            <button type="submit" disabled={saving} className="btn-primary w-full">{saving ? 'Saving...' : 'Update password'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
