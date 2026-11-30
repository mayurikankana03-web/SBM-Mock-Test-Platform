import { Link } from 'react-router-dom';
import { BookOpen, ArrowRight, Calculator, FlaskConical, BookOpen as BookIcon, Globe } from 'lucide-react';

const subjectIcons: Record<string, typeof Calculator> = {
  Mathematics: Calculator,
  Science: FlaskConical,
  English: BookIcon,
  'Social Science': Globe,
};

const subjects = [
  { name: 'Mathematics', desc: 'Algebra, geometry, trigonometry, and statistics', class: 'Class 9 & 10' },
  { name: 'Science', desc: 'Physics, chemistry, and biology fundamentals', class: 'Class 9 & 10' },
  { name: 'English', desc: 'Grammar, comprehension, and literature', class: 'Class 9 & 10' },
  { name: 'Social Science', desc: 'History, geography, civics, and economics', class: 'Class 9 & 10' },
];

export default function Subjects() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-sm font-medium text-brand-300">
          <BookOpen className="h-4 w-4" />
          Subjects
        </div>
        <h1 className="text-4xl font-bold text-white">Explore Subjects</h1>
        <p className="mt-4 text-navy-400">
          Structured around the SEBA board curriculum for Class 9 and Class 10.
        </p>
      </div>

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {subjects.map((subject) => {
          const Icon = subjectIcons[subject.name] ?? BookOpen;
          return (
            <div key={subject.name} className="card card-hover group p-6">
              <div className="mb-4 inline-flex rounded-xl bg-brand-500/10 p-3 text-brand-400 transition-transform group-hover:scale-110">
                <Icon className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-semibold text-white">{subject.name}</h3>
              <p className="mt-1 text-xs text-brand-400">{subject.class}</p>
              <p className="mt-3 text-sm text-navy-400">{subject.desc}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-12 rounded-2xl border border-navy-800 bg-navy-900/50 p-8 text-center">
        <h2 className="text-2xl font-bold text-white">Want Full Access?</h2>
        <p className="mt-2 text-navy-400">Register as a student to access the complete question bank and mock tests.</p>
        <Link to="/register" className="btn-primary mt-6">
          Register Now <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
