import { Target, Heart, Lightbulb, Users, GraduationCap } from 'lucide-react';

export default function About() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-sm font-medium text-brand-300">
          <Target className="h-4 w-4" />
          About Us
        </div>
        <h1 className="text-4xl font-bold text-white">About Smart Business Model</h1>
        <p className="mt-4 text-lg text-navy-300">
          We're on a mission to make quality exam preparation accessible to every student.
        </p>
      </div>

      <div className="mt-16 grid gap-8 lg:grid-cols-2">
        <div className="card p-8">
          <Lightbulb className="mb-4 h-8 w-8 text-brand-400" />
          <h2 className="text-xl font-bold text-white">Our Vision</h2>
          <p className="mt-3 text-navy-400">
            To become the leading EdTech platform in Northeast India, empowering students with
            the tools they need to excel in board exams and competitive tests. We believe every
            student deserves access to high-quality practice materials and performance analytics.
          </p>
        </div>
        <div className="card p-8">
          <Heart className="mb-4 h-8 w-8 text-error-400" />
          <h2 className="text-xl font-bold text-white">Our Mission</h2>
          <p className="mt-3 text-navy-400">
            To provide a comprehensive, structured, and affordable learning platform that combines
            a deep question bank, realistic mock tests, and actionable insights — helping students
            identify weaknesses and improve systematically.
          </p>
        </div>
      </div>

      <div className="mt-16">
        <h2 className="text-center text-2xl font-bold text-white">What We Offer</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-3">
          {[
            { icon: GraduationCap, title: 'Structured Curriculum', desc: 'Organized by board, exam, class, subject, chapter, and topic.' },
            { icon: Users, title: 'Multi-Role Platform', desc: 'Separate dashboards for students, teachers, and administrators.' },
            { icon: Target, title: 'Exam-Focused', desc: 'Initially designed for SEBA board Class 9 and 10, scalable to more.' },
          ].map((item) => (
            <div key={item.title} className="card card-hover p-6 text-center">
              <item.icon className="mx-auto mb-3 h-8 w-8 text-brand-400" />
              <h3 className="font-semibold text-white">{item.title}</h3>
              <p className="mt-2 text-sm text-navy-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-16 rounded-2xl border border-navy-800 bg-navy-900/50 p-8 text-center">
        <h2 className="text-2xl font-bold text-white">Built for the Future</h2>
        <p className="mx-auto mt-3 max-w-2xl text-navy-400">
          Our database architecture supports unlimited boards, exams, and class levels.
          We're starting with SEBA Class 9 and 10, but the platform is designed to scale
          to any educational board or examination system.
        </p>
      </div>
    </div>
  );
}
