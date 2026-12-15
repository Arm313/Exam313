import { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { auth, isStaff } from './auth';
import { theme } from './theme';
import { api } from './api';

import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import { FeedbackProvider } from './components/FeedbackProvider.jsx';

const Landing = lazy(() => import('./pages/Landing.jsx'));
const StudentExam = lazy(() => import('./pages/StudentExam.jsx'));
const AdminLogin = lazy(() => import('./pages/AdminLogin.jsx'));
const AdminRegister = lazy(() => import('./pages/AdminRegister.jsx'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'));
const AdminResults = lazy(() => import('./pages/AdminResults.jsx'));
const AdminSettings = lazy(() => import('./pages/AdminSettings.jsx'));
const AdminAdmins = lazy(() => import('./pages/AdminAdmins.jsx'));
const AdminGroups = lazy(() => import('./pages/AdminGroups.jsx'));
const SuperOverview = lazy(() => import('./pages/SuperOverview.jsx'));
const SuperStudents = lazy(() => import('./pages/SuperStudents.jsx'));

const Spinner = () => (
  <div className="min-h-[60vh] flex items-center justify-center"><i className="fa-solid fa-spinner fa-spin text-3xl text-brand-500"></i></div>
);

const SITE_NAME_KEY = 'eduexam.siteName';
const normalizeSiteName = (name) => {
  const trimmed = name?.trim();
  return !trimmed || ['eduexam', 'eduexam pro'].includes(trimmed.toLowerCase()) ? 'SmartExam' : trimmed;
};

const getInitialSiteName = () => {
  try {
    return normalizeSiteName(localStorage.getItem(SITE_NAME_KEY));
  } catch {
    return 'SmartExam';
  }
};

export default function App() {
  const [user, setUser] = useState(() => (isStaff(auth.getUser()) && auth.isLoggedIn() ? auth.getUser() : null));
  const [currentTheme, setCurrentTheme] = useState(theme.get());
  const [siteName, setSiteName] = useState(getInitialSiteName);
  const [resultsRevision, setResultsRevision] = useState(0);
  const inExam = useLocation().pathname.startsWith('/exam/');

  useEffect(() => {
    api.getSettings().then((st) => {
      setSiteName(normalizeSiteName(st.siteName));
    }).catch(() => {});
    if (user) api.me().then((u) => { auth.setUser(u); setUser(u); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const normalizedSiteName = normalizeSiteName(siteName);
    document.title = normalizedSiteName;
    try {
      localStorage.setItem(SITE_NAME_KEY, normalizedSiteName);
    } catch {
      // The title still works when browser storage is unavailable.
    }
  }, [siteName]);

  const handleLogin = (u) => { auth.setUser(u); setUser(u); };
  const handleLogout = () => { auth.clear(); setUser(null); };
  const handleProfileChange = (profile) => {
    const updatedUser = { ...user, ...profile };
    auth.setUser(updatedUser);
    setUser(updatedUser);
  };
  const staff = (page) => (user ? page : <Navigate to="/admin/login" replace />);

  return (
    <FeedbackProvider>
      <div className="min-h-screen flex flex-col">
        <Header user={inExam ? null : user} onLogout={handleLogout} theme={currentTheme} onToggleTheme={() => setCurrentTheme(theme.toggle())} siteName={siteName} inExam={inExam} resultsRevision={resultsRevision} />
        <main className="flex-grow">
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route path="/" element={<Landing user={user} />} />
              <Route path="/exam/:code" element={<StudentExam />} />
              <Route path="/admin/login" element={user ? <Navigate to="/admin/dashboard" replace /> : <AdminLogin onLogin={handleLogin} />} />
              <Route path="/admin/register" element={<AdminRegister />} />
              <Route path="/admin/dashboard" element={staff(user?.role === 'super' ? <SuperOverview /> : <AdminDashboard user={user} />)} />
              <Route path="/admin/students" element={staff(user?.role === 'super' ? <SuperStudents /> : <Navigate to="/admin/dashboard" replace />)} />
              <Route path="/admin/results" element={staff(user?.role === 'super' ? <Navigate to="/admin/students" replace /> : <AdminResults onResultsViewed={() => setResultsRevision((revision) => revision + 1)} />)} />
              <Route path="/admin/settings" element={staff(<AdminSettings user={user} onSiteNameChange={setSiteName} onProfileChange={handleProfileChange} />)} />
              <Route path="/admin/admins" element={staff(<AdminAdmins user={user} />)} />
              <Route path="/admin/groups" element={staff(<AdminGroups />)} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
        {!inExam && <Footer />}
      </div>
    </FeedbackProvider>
  );
}
