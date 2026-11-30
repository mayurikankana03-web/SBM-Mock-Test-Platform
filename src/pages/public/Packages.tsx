import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Sparkles, Users, TrendingUp } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { CardSpinner } from '@/components/ui/Spinner';
import { formatINR, formatDuration } from '@/lib/format';
import type { Package } from '@/types/database';

const freeFeatures = [
  'Access to all free mock tests',
  'Basic performance tracking',
  'Question bank access (view only)',
  'Up to 1 attempt per test',
];

const institutionFeatures = [
  'Everything in Premium, plus:',
  'Bulk student accounts',
  'Custom question creation',
  'Teacher dashboards',
  'Institutional branding',
  'Dedicated support',
];

export default function Packages() {
  const { profile } = useAuth();
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('packages')
      .select('*')
      .eq('is_active', true)
      .order('display_order')
      .then(({ data }) => {
        setPackages((data as Package[]) ?? []);
        setLoading(false);
      });
  }, []);

  const buyLink = profile?.role === 'student' ? '/student/plans' : profile ? '/' : '/register';

  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-sm font-medium text-brand-300">
          <Sparkles className="h-4 w-4" />
          Packages
        </div>
        <h1 className="text-4xl font-bold text-white">Choose Your Plan</h1>
        <p className="mt-4 text-navy-400">
          Start free and upgrade when you're ready. Premium unlocks every mock test, detailed analytics and explanations.
        </p>
      </div>

      {loading ? (
        <CardSpinner />
      ) : (
        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <div className="card flex flex-col p-8">
            <h3 className="text-xl font-bold text-white">Free</h3>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-4xl font-bold text-white">₹0</span>
              <span className="text-sm text-navy-400">/ forever</span>
            </div>
            <ul className="mt-6 flex-1 space-y-3">
              {freeFeatures.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-navy-300">
                  <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-success-400" /> <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link to={profile ? buyLink : '/register'} className="btn-secondary mt-8 w-full">Get Started</Link>
          </div>

          {packages.map((pkg) => (
            <div key={pkg.id} className={`card relative flex flex-col p-8 ${pkg.is_popular ? 'border-brand-500/40 shadow-lg shadow-brand-500/10' : ''}`}>
              {pkg.is_popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white">Most Popular</div>
              )}
              <h3 className="text-xl font-bold text-white">{pkg.name}</h3>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-4xl font-bold text-white">{pkg.price === 0 ? 'Free' : formatINR(pkg.price)}</span>
                <span className="text-sm text-navy-400">/ {formatDuration(pkg.duration_days)}</span>
              </div>
              {pkg.description && <p className="mt-2 text-sm text-navy-400">{pkg.description}</p>}
              <ul className="mt-6 flex-1 space-y-3">
                {(pkg.features ?? []).map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-navy-300">
                    <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-success-400" /> <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link to={buyLink} className={`mt-8 w-full ${pkg.is_popular ? 'btn-primary' : 'btn-secondary'}`}>
                {profile?.role === 'student' ? 'Choose Plan' : 'Sign up to subscribe'}
              </Link>
            </div>
          ))}

          <div className="card flex flex-col p-8">
            <h3 className="text-xl font-bold text-white">Institutional</h3>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-4xl font-bold text-white">Custom</span>
              <span className="text-sm text-navy-400">/ contact us</span>
            </div>
            <ul className="mt-6 flex-1 space-y-3">
              {institutionFeatures.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-navy-300">
                  <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-success-400" /> <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link to="/contact" className="btn-secondary mt-8 w-full">Contact Us</Link>
          </div>
        </div>
      )}

      <div className="mt-12 grid gap-6 sm:grid-cols-3">
        <div className="card p-6 text-center">
          <Users className="mx-auto mb-3 h-8 w-8 text-brand-400" />
          <h4 className="font-semibold text-white">For Students</h4>
          <p className="mt-2 text-sm text-navy-400">Practice and track your progress with real exam simulations.</p>
        </div>
        <div className="card p-6 text-center">
          <TrendingUp className="mx-auto mb-3 h-8 w-8 text-accent-400" />
          <h4 className="font-semibold text-white">For Teachers</h4>
          <p className="mt-2 text-sm text-navy-400">Create question banks and mock tests for your students.</p>
        </div>
        <div className="card p-6 text-center">
          <Sparkles className="mx-auto mb-3 h-8 w-8 text-success-400" />
          <h4 className="font-semibold text-white">For Institutions</h4>
          <p className="mt-2 text-sm text-navy-400">Manage multiple classes and students at scale.</p>
        </div>
      </div>
    </div>
  );
}
