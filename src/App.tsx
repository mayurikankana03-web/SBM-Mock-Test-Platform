import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/components/ui/Toast';
import { ProtectedRoute, PublicOnlyRoute } from '@/components/ProtectedRoute';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PublicNavbar, PublicFooter } from '@/components/layout/PublicLayout';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { Suspense, lazy } from 'react';

// Public pages
const Home = lazy(() => import('@/pages/public/Home'));
const Tests = lazy(() => import('@/pages/public/Tests'));
const Subjects = lazy(() => import('@/pages/public/Subjects'));
const Packages = lazy(() => import('@/pages/public/Packages'));
const About = lazy(() => import('@/pages/public/About'));
const Contact = lazy(() => import('@/pages/public/Contact'));
const Login = lazy(() => import('@/pages/auth/Login'));
const Register = lazy(() => import('@/pages/auth/Register'));

// Student pages
const StudentDashboard = lazy(() => import('@/pages/student/Dashboard'));
const StudentSubjects = lazy(() => import('@/pages/student/Subjects'));
const StudentTests = lazy(() => import('@/pages/student/TestCatalog'));
const TestInstructions = lazy(() => import('@/pages/student/TestInstructions'));
const TestRunner = lazy(() => import('@/pages/student/TestRunner'));
const TestResult = lazy(() => import('@/pages/student/TestResult'));
const StudentHistory = lazy(() => import('@/pages/student/History'));
const StudentProfile = lazy(() => import('@/pages/student/Profile'));
const StudentPerformance = lazy(() => import('@/pages/student/Performance'));
const StudentPlans = lazy(() => import('@/pages/student/Plans'));
const Notifications = lazy(() => import('@/pages/shared/Notifications'));

// Teacher pages
const TeacherDashboard = lazy(() => import('@/pages/teacher/Dashboard'));
const TeacherQuestions = lazy(() => import('@/pages/teacher/Questions'));
const QuestionForm = lazy(() => import('@/pages/teacher/QuestionForm'));
const TeacherTests = lazy(() => import('@/pages/teacher/Tests'));
const TestForm = lazy(() => import('@/pages/teacher/TestForm'));
const TeacherProfile = lazy(() => import('@/pages/teacher/Profile'));

// Admin pages
const AdminDashboard = lazy(() => import('@/pages/admin/Dashboard'));
const AdminStudents = lazy(() => import('@/pages/admin/Students'));
const AdminTeachers = lazy(() => import('@/pages/admin/Teachers'));
const AdminStructure = lazy(() => import('@/pages/admin/Structure'));
const AdminQuestions = lazy(() => import('@/pages/admin/Questions'));
const AdminTests = lazy(() => import('@/pages/admin/Tests'));
const AdminTestForm = lazy(() => import('@/pages/admin/TestForm'));
const AdminSettings = lazy(() => import('@/pages/admin/Settings'));
const AdminPackages = lazy(() => import('@/pages/admin/Packages'));
const AdminPayments = lazy(() => import('@/pages/admin/Payments'));
const AdminSubscriptions = lazy(() => import('@/pages/admin/Subscriptions'));
const AdminCoupons = lazy(() => import('@/pages/admin/Coupons'));
const AdminNotifications = lazy(() => import('@/pages/admin/Notifications'));
const ForgotPassword = lazy(() => import('@/pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('@/pages/auth/ResetPassword'));
const AdminContactMessages = lazy(() => import('@/pages/admin/ContactMessages'));
const AdminAuditLogs = lazy(() => import('@/pages/admin/AuditLogs'));

function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-navy-950">
      <PublicNavbar />
      {children}
      <PublicFooter />
    </div>
  );
}

function SuspenseWrapper({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<FullPageSpinner message="Loading page..." />}>{children}</Suspense>;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<PublicLayout><SuspenseWrapper><Home /></SuspenseWrapper></PublicLayout>} />
            <Route path="/tests" element={<PublicLayout><SuspenseWrapper><Tests /></SuspenseWrapper></PublicLayout>} />
            <Route path="/subjects" element={<PublicLayout><SuspenseWrapper><Subjects /></SuspenseWrapper></PublicLayout>} />
            <Route path="/packages" element={<PublicLayout><SuspenseWrapper><Packages /></SuspenseWrapper></PublicLayout>} />
            <Route path="/about" element={<PublicLayout><SuspenseWrapper><About /></SuspenseWrapper></PublicLayout>} />
            <Route path="/contact" element={<PublicLayout><SuspenseWrapper><Contact /></SuspenseWrapper></PublicLayout>} />

            {/* Password reset works for both signed-out and recovery sessions */}
            <Route path="/forgot-password" element={<PublicLayout><SuspenseWrapper><ForgotPassword /></SuspenseWrapper></PublicLayout>} />
            <Route path="/reset-password" element={<PublicLayout><SuspenseWrapper><ResetPassword /></SuspenseWrapper></PublicLayout>} />

            {/* Auth routes - redirect if already logged in */}
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<PublicLayout><SuspenseWrapper><Login /></SuspenseWrapper></PublicLayout>} />
              <Route path="/register" element={<PublicLayout><SuspenseWrapper><Register /></SuspenseWrapper></PublicLayout>} />
            </Route>

            {/* Student routes */}
            <Route element={<ProtectedRoute allowedRoles={['student']} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/student" element={<SuspenseWrapper><StudentDashboard /></SuspenseWrapper>} />
                <Route path="/student/subjects" element={<SuspenseWrapper><StudentSubjects /></SuspenseWrapper>} />
                <Route path="/student/tests" element={<SuspenseWrapper><StudentTests /></SuspenseWrapper>} />
                <Route path="/student/history" element={<SuspenseWrapper><StudentHistory /></SuspenseWrapper>} />
                <Route path="/student/performance" element={<SuspenseWrapper><StudentPerformance /></SuspenseWrapper>} />
                <Route path="/student/plans" element={<SuspenseWrapper><StudentPlans /></SuspenseWrapper>} />
                <Route path="/student/notifications" element={<SuspenseWrapper><Notifications /></SuspenseWrapper>} />
                <Route path="/student/profile" element={<SuspenseWrapper><StudentProfile /></SuspenseWrapper>} />
              </Route>
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['student']} />}>
              <Route path="/student/test/:testId/instructions" element={<SuspenseWrapper><TestInstructions /></SuspenseWrapper>} />
              <Route path="/student/test/:attemptId/run" element={<SuspenseWrapper><TestRunner /></SuspenseWrapper>} />
              <Route path="/student/test/:attemptId/result" element={<SuspenseWrapper><TestResult /></SuspenseWrapper>} />
            </Route>

            {/* Teacher routes */}
            <Route element={<ProtectedRoute allowedRoles={['teacher']} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/teacher" element={<SuspenseWrapper><TeacherDashboard /></SuspenseWrapper>} />
                <Route path="/teacher/questions" element={<SuspenseWrapper><TeacherQuestions /></SuspenseWrapper>} />
                <Route path="/teacher/questions/new" element={<SuspenseWrapper><QuestionForm /></SuspenseWrapper>} />
                <Route path="/teacher/questions/:id/edit" element={<SuspenseWrapper><QuestionForm /></SuspenseWrapper>} />
                <Route path="/teacher/tests" element={<SuspenseWrapper><TeacherTests /></SuspenseWrapper>} />
                <Route path="/teacher/tests/new" element={<SuspenseWrapper><TestForm /></SuspenseWrapper>} />
                <Route path="/teacher/tests/:id/edit" element={<SuspenseWrapper><TestForm /></SuspenseWrapper>} />
                <Route path="/teacher/notifications" element={<SuspenseWrapper><Notifications /></SuspenseWrapper>} />
                <Route path="/teacher/profile" element={<SuspenseWrapper><TeacherProfile /></SuspenseWrapper>} />
              </Route>
            </Route>

            {/* Admin routes */}
            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/admin" element={<SuspenseWrapper><AdminDashboard /></SuspenseWrapper>} />
                <Route path="/admin/students" element={<SuspenseWrapper><AdminStudents /></SuspenseWrapper>} />
                <Route path="/admin/teachers" element={<SuspenseWrapper><AdminTeachers /></SuspenseWrapper>} />
                <Route path="/admin/structure" element={<SuspenseWrapper><AdminStructure /></SuspenseWrapper>} />
                <Route path="/admin/questions" element={<SuspenseWrapper><AdminQuestions /></SuspenseWrapper>} />
                <Route path="/admin/tests" element={<SuspenseWrapper><AdminTests /></SuspenseWrapper>} />
                <Route path="/admin/tests/new" element={<SuspenseWrapper><AdminTestForm /></SuspenseWrapper>} />
                <Route path="/admin/tests/:id/edit" element={<SuspenseWrapper><AdminTestForm /></SuspenseWrapper>} />
                <Route path="/admin/packages" element={<SuspenseWrapper><AdminPackages /></SuspenseWrapper>} />
                <Route path="/admin/payments" element={<SuspenseWrapper><AdminPayments /></SuspenseWrapper>} />
                <Route path="/admin/subscriptions" element={<SuspenseWrapper><AdminSubscriptions /></SuspenseWrapper>} />
                <Route path="/admin/coupons" element={<SuspenseWrapper><AdminCoupons /></SuspenseWrapper>} />
                <Route path="/admin/notifications" element={<SuspenseWrapper><AdminNotifications /></SuspenseWrapper>} />
                <Route path="/admin/contact-messages" element={<SuspenseWrapper><AdminContactMessages /></SuspenseWrapper>} />
                <Route path="/admin/audit-logs" element={<SuspenseWrapper><AdminAuditLogs /></SuspenseWrapper>} />
                <Route path="/admin/settings" element={<SuspenseWrapper><AdminSettings /></SuspenseWrapper>} />
              </Route>
            </Route>

            {/* Fallback */}
            <Route path="*" element={<PublicLayout><SuspenseWrapper><Home /></SuspenseWrapper></PublicLayout>} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
