import { Link, useNavigate, useLocation, Outlet } from 'react-router-dom';
import { useState, useEffect, useCallback, type ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';
import {
  GraduationCap, LayoutDashboard, BookOpen, FileQuestion, ClipboardList,
  Users, UserCog, Building2, Settings, LogOut, Menu, X, User,
  BarChart3, History, FolderTree, Package, CreditCard, Repeat,
  Ticket, Bell, ScrollText, Crown, Mail,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import type { UserRole } from '@/types/database';

interface NavItem {
  label: string;
  path: string;
  icon: ComponentType<LucideProps>;
}

const navConfig: Record<UserRole, { base: string; items: NavItem[] }> = {
  student: {
    base: '/student',
    items: [
      { label: 'Dashboard', path: '/student', icon: LayoutDashboard },
      { label: 'Subjects', path: '/student/subjects', icon: BookOpen },
      { label: 'Test Catalog', path: '/student/tests', icon: ClipboardList },
      { label: 'History', path: '/student/history', icon: History },
      { label: 'Performance', path: '/student/performance', icon: BarChart3 },
      { label: 'Plans & Billing', path: '/student/plans', icon: Crown },
      { label: 'Notifications', path: '/student/notifications', icon: Bell },
      { label: 'Profile', path: '/student/profile', icon: User },
    ],
  },
  teacher: {
    base: '/teacher',
    items: [
      { label: 'Dashboard', path: '/teacher', icon: LayoutDashboard },
      { label: 'Question Bank', path: '/teacher/questions', icon: FileQuestion },
      { label: 'Mock Tests', path: '/teacher/tests', icon: ClipboardList },
      { label: 'Notifications', path: '/teacher/notifications', icon: Bell },
      { label: 'Profile', path: '/teacher/profile', icon: User },
    ],
  },
  admin: {
    base: '/admin',
    items: [
      { label: 'Dashboard', path: '/admin', icon: LayoutDashboard },
      { label: 'Students', path: '/admin/students', icon: Users },
      { label: 'Teachers', path: '/admin/teachers', icon: UserCog },
      { label: 'Education Structure', path: '/admin/structure', icon: Building2 },
      { label: 'Question Bank', path: '/admin/questions', icon: FileQuestion },
      { label: 'Mock Tests', path: '/admin/tests', icon: ClipboardList },
      { label: 'Packages', path: '/admin/packages', icon: Package },
      { label: 'Payments', path: '/admin/payments', icon: CreditCard },
      { label: 'Subscriptions', path: '/admin/subscriptions', icon: Repeat },
      { label: 'Coupons', path: '/admin/coupons', icon: Ticket },
      { label: 'Notifications', path: '/admin/notifications', icon: Bell },
      { label: 'Contact Messages', path: '/admin/contact-messages', icon: Mail },
      { label: 'Audit Logs', path: '/admin/audit-logs', icon: ScrollText },
      { label: 'Settings', path: '/admin/settings', icon: Settings },
    ],
  },
};

export function DashboardLayout() {
  const { profile, teacherProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const role0 = profile?.role;
  const userId = profile?.id;

  const loadUnread = useCallback(async () => {
    if (!userId || role0 === 'admin') return;
    const [all, reads] = await Promise.all([
      supabase.from('notifications').select('id', { count: 'exact', head: true }),
      supabase.from('notification_reads').select('notification_id', { count: 'exact', head: true }).eq('user_id', userId),
    ]);
    setUnread(Math.max(0, (all.count ?? 0) - (reads.count ?? 0)));
  }, [userId, role0]);

  useEffect(() => {
    loadUnread();
    const handler = () => { loadUnread(); };
    window.addEventListener('notifications-updated', handler);
    const timer = window.setInterval(loadUnread, 60000);
    return () => {
      window.removeEventListener('notifications-updated', handler);
      window.clearInterval(timer);
    };
  }, [loadUnread]);

  if (!profile) return null;

  const role = profile.role;
  const config = navConfig[role];

  const isActive = (path: string) => {
    if (path === config.base) return location.pathname === path;
    return location.pathname.startsWith(path);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const roleLabel = role === 'teacher'
    ? teacherProfile?.status === 'approved' ? 'Teacher' : `Teacher (${teacherProfile?.status ?? 'pending'})`
    : role.charAt(0).toUpperCase() + role.slice(1);

  const initials = profile.full_name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || profile.email[0].toUpperCase();

  return (
    <div className="min-h-screen bg-navy-950">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-40 flex h-screen w-64 flex-col border-r border-navy-800 bg-navy-900/80 backdrop-blur-xl transition-transform lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-navy-800 px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700">
              <GraduationCap className="h-5 w-5 text-white" />
            </div>
            <span className="font-bold text-white">SBM</span>
          </Link>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden">
            <X className="h-5 w-5 text-navy-400" />
          </button>
        </div>

        <div className="flex items-center gap-3 border-b border-navy-800 px-4 py-4">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-sm font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{profile.full_name}</p>
            <p className="truncate text-xs text-navy-400">{roleLabel}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {config.items.map((item) => {
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`sidebar-link ${active ? 'sidebar-link-active' : ''}`}
              >
                <item.icon className="h-5 w-5 flex-shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-navy-800 p-3">
          <button onClick={handleSignOut} className="sidebar-link w-full text-error-400 hover:bg-error-500/10 hover:text-error-400">
            <LogOut className="h-5 w-5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-navy-800 bg-navy-950/80 px-4 backdrop-blur-xl sm:px-6">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden">
            <Menu className="h-6 w-6 text-navy-300" />
          </button>
          <div className="flex items-center gap-2 text-sm text-navy-400">
            <BarChart3 className="h-4 w-4 text-brand-400" />
            <span className="hidden sm:inline">Smart Business Model</span>
          </div>
          <div className="flex items-center gap-2">
            {role !== 'admin' && (
              <Link
                to={`${config.base}/notifications`}
                className="relative rounded-lg border border-navy-700 p-2 text-navy-300 hover:border-brand-500 hover:text-white"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </Link>
            )}
            <Link
              to={profile.role === 'admin' ? '/admin' : profile.role === 'teacher' ? '/teacher' : '/student'}
              className="flex items-center gap-2 rounded-lg border border-navy-700 px-3 py-1.5 text-sm text-navy-300 hover:border-brand-500 hover:text-white"
            >
              <FolderTree className="h-4 w-4" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
          </div>
        </header>

        <main className="min-h-[calc(100vh-4rem)] p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
