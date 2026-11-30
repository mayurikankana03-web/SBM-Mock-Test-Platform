import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, Menu, X, LogIn, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';

const navLinks = [
  { label: 'Home', path: '/' },
  { label: 'Tests', path: '/tests' },
  { label: 'Subjects', path: '/subjects' },
  { label: 'Packages', path: '/packages' },
  { label: 'About', path: '/about' },
  { label: 'Contact', path: '/contact' },
];

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const dashboardPath = profile?.role === 'admin' ? '/admin' : profile?.role === 'teacher' ? '/teacher' : '/student';

  return (
    <header className="sticky top-0 z-40 border-b border-navy-800/60 bg-navy-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 shadow-lg shadow-brand-500/30">
            <GraduationCap className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="text-lg font-bold text-white">SBM</span>
            <span className="ml-1.5 hidden text-xs font-medium text-navy-400 sm:inline">Smart Business Model</span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-navy-300 transition-colors hover:bg-navy-800/60 hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <button onClick={() => navigate(dashboardPath)} className="btn-primary">
              Dashboard
            </button>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">
                <LogIn className="h-4 w-4" />
                Login
              </Link>
              <Link to="/register" className="btn-primary">
                <UserPlus className="h-4 w-4" />
                Register
              </Link>
            </>
          )}
        </div>

        <button
          className="rounded-lg p-2 text-navy-300 md:hidden"
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-navy-800 bg-navy-950 px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-navy-300 hover:bg-navy-800 hover:text-white"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-3 flex gap-3 border-t border-navy-800 pt-3">
              {user ? (
                <Link to={dashboardPath} className="btn-primary flex-1" onClick={() => setMobileOpen(false)}>
                  Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn-secondary flex-1" onClick={() => setMobileOpen(false)}>
                    Login
                  </Link>
                  <Link to="/register" className="btn-primary flex-1" onClick={() => setMobileOpen(false)}>
                    Register
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-navy-800 bg-navy-950">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700">
                <GraduationCap className="h-5 w-5 text-white" />
              </div>
              <span className="text-lg font-bold text-white">Smart Business Model</span>
            </div>
            <p className="mt-4 max-w-md text-sm text-navy-400">
              A premium EdTech platform designed to help students excel in their board exams
              through practice tests, question banks, and structured learning paths.
            </p>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-white">Platform</h4>
            <ul className="mt-3 space-y-2 text-sm text-navy-400">
              <li><Link to="/tests" className="hover:text-brand-400">Mock Tests</Link></li>
              <li><Link to="/subjects" className="hover:text-brand-400">Subjects</Link></li>
              <li><Link to="/packages" className="hover:text-brand-400">Packages</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-white">Company</h4>
            <ul className="mt-3 space-y-2 text-sm text-navy-400">
              <li><Link to="/about" className="hover:text-brand-400">About Us</Link></li>
              <li><Link to="/contact" className="hover:text-brand-400">Contact</Link></li>
              <li><Link to="/login" className="hover:text-brand-400">Sign In</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-navy-800 pt-6 text-center text-sm text-navy-500">
          &copy; {new Date().getFullYear()} Smart Business Model. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
