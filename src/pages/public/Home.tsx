import { Link } from 'react-router-dom';
import {
  GraduationCap, BookOpen, ClipboardList, TrendingUp, Shield,
  Clock, Award, Users, ArrowRight, CheckCircle2, Brain, Target,
  FileQuestion,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export default function Home() {
  const { user, profile } = useAuth();
  const dashboardPath = profile?.role === 'admin' ? '/admin' : profile?.role === 'teacher' ? '/teacher' : '/student';

  const features = [
    {
      icon: ClipboardList,
      title: 'Mock Tests',
      description: 'Practice with exam-pattern mock tests featuring real timers and instant scoring.',
    },
    {
      icon: FileQuestion,
      title: 'Question Bank',
      description: 'Comprehensive question bank with MCQs and True/False, organized by subject and chapter.',
    },
    {
      icon: TrendingUp,
      title: 'Performance Analytics',
      description: 'Track your progress with detailed results, score history, and performance insights.',
    },
    {
      icon: Shield,
      title: 'Secure & Reliable',
      description: 'Enterprise-grade security protects your data and ensures fair testing conditions.',
    },
    {
      icon: Clock,
      title: 'Flexible Timing',
      description: 'Tests with configurable timers and auto-submission when time runs out.',
    },
    {
      icon: Award,
      title: 'Structured Learning',
      description: 'Education hierarchy from boards to topics, designed for systematic preparation.',
    },
  ];

  const stats = [
    { label: 'Subjects', value: '8+', icon: BookOpen },
    { label: 'Question Types', value: '2', icon: Brain },
    { label: 'Class Levels', value: '2', icon: GraduationCap },
    { label: 'Active Users', value: 'Growing', icon: Users },
  ];

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-navy-800">
        <div className="absolute inset-0 bg-grid-pattern opacity-30" />
        <div className="absolute left-1/2 top-0 -z-10 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-brand-500/10 blur-[120px]" />
        <div className="absolute right-0 top-40 -z-10 h-[300px] w-[400px] rounded-full bg-accent-500/10 blur-[100px]" />

        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-32">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-sm font-medium text-brand-300 animate-fade-in">
              <Target className="h-4 w-4" />
              Premium EdTech Platform for Board Exam Preparation
            </div>
            <h1 className="text-4xl font-bold leading-tight text-white sm:text-5xl lg:text-6xl text-balance animate-fade-in-up">
              Master Your Exams with{' '}
              <span className="gradient-text">Smart Business Model</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-navy-300 animate-fade-in-up animation-delay-100">
              Practice with structured mock tests, access a comprehensive question bank,
              and track your performance — all in one premium platform built for SEBA board students.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row animate-fade-in-up animation-delay-200">
              {user ? (
                <Link to={dashboardPath} className="btn-primary text-base px-8 py-3">
                  Go to Dashboard
                  <ArrowRight className="h-5 w-5" />
                </Link>
              ) : (
                <>
                  <Link to="/register" className="btn-primary text-base px-8 py-3">
                    Get Started Free
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                  <Link to="/tests" className="btn-secondary text-base px-8 py-3">
                    Browse Tests
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Stats */}
          <div className="mt-16 grid grid-cols-2 gap-4 sm:grid-cols-4 animate-fade-in-up animation-delay-300">
            {stats.map((stat) => (
              <div key={stat.label} className="card card-hover p-5 text-center">
                <stat.icon className="mx-auto mb-2 h-6 w-6 text-brand-400" />
                <p className="text-2xl font-bold text-white">{stat.value}</p>
                <p className="text-xs text-navy-400">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="border-b border-navy-800 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold text-white sm:text-4xl">
              Everything You Need to Succeed
            </h2>
            <p className="mt-4 text-navy-400">
              A complete learning ecosystem designed for serious exam preparation
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, idx) => (
              <div
                key={feature.title}
                className="card card-hover group p-6 animate-fade-in-up"
                style={{ animationDelay: `${idx * 50}ms` }}
              >
                <div className="mb-4 inline-flex rounded-xl bg-brand-500/10 p-3 text-brand-400 transition-transform group-hover:scale-110">
                  <feature.icon className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold text-white">{feature.title}</h3>
                <p className="mt-2 text-sm text-navy-400">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-2xl border border-brand-500/20 bg-gradient-to-br from-navy-900 via-navy-900 to-brand-950/40 p-8 sm:p-12 lg:p-16">
            <div className="absolute right-0 top-0 h-[300px] w-[300px] rounded-full bg-brand-500/15 blur-[80px]" />
            <div className="relative max-w-2xl">
              <h2 className="text-3xl font-bold text-white sm:text-4xl">
                Ready to Start Your Journey?
              </h2>
              <p className="mt-4 text-navy-300">
                Join Smart Business Model today and get access to free mock tests,
                a structured question bank, and detailed performance analytics.
              </p>
              <div className="mt-8 flex flex-col gap-4 sm:flex-row">
                {user ? (
                  <Link to={dashboardPath} className="btn-primary text-base px-8 py-3">
                    Go to Dashboard
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                ) : (
                  <>
                    <Link to="/register" className="btn-primary text-base px-8 py-3">
                      Create Free Account
                      <ArrowRight className="h-5 w-5" />
                    </Link>
                    <Link to="/login" className="btn-secondary text-base px-8 py-3">
                      Sign In
                    </Link>
                  </>
                )}
              </div>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-navy-400">
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-success-400" /> No credit card required</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-success-400" /> Free tests available</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-success-400" /> Instant results</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
