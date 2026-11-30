import { Link } from 'react-router-dom';
import { ClipboardList, Lock, Clock, CheckCircle2, ArrowRight } from 'lucide-react';

export default function Tests() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-sm font-medium text-brand-300">
          <ClipboardList className="h-4 w-4" />
          Mock Tests
        </div>
        <h1 className="text-4xl font-bold text-white">Practice Mock Tests</h1>
        <p className="mt-4 text-navy-400">
          Browse our collection of mock tests designed to match the SEBA board exam pattern.
          Free tests are available to all registered students.
        </p>
      </div>

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { title: 'Free Practice Tests', icon: CheckCircle2, desc: 'Access free mock tests across all subjects. No subscription required.', color: 'success' },
          { title: 'Premium Tests', icon: Lock, desc: 'Unlock premium tests with advanced questions and detailed analytics.', color: 'brand' },
          { title: 'Timed Tests', icon: Clock, desc: 'Simulate real exam conditions with configurable timers and auto-submission.', color: 'accent' },
        ].map((card) => (
          <div key={card.title} className="card card-hover p-6">
            <div className={`mb-4 inline-flex rounded-xl p-3 bg-${card.color}-500/10 text-${card.color}-400`}>
              <card.icon className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold text-white">{card.title}</h3>
            <p className="mt-2 text-sm text-navy-400">{card.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-12 rounded-2xl border border-navy-800 bg-navy-900/50 p-8 text-center">
        <h2 className="text-2xl font-bold text-white">Sign in to Access Tests</h2>
        <p className="mt-2 text-navy-400">Create a free student account to start taking mock tests today.</p>
        <Link to="/register" className="btn-primary mt-6">
          Get Started <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
