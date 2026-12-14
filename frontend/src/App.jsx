import { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { auth, isStaff } from './auth';
import { theme } from './theme';
import { api } from './api';

import Landing from './pages/Landing.jsx';
import StudentExam from './pages/StudentExam.jsx';
import Header from './components/Header.jsx';

// Դասախոսի էջերը բեռնվում են միայն անհրաժեշտության դեպքում
const AdminLogin = lazy(() => import('./pages/AdminLogin.jsx'));
const AdminRegister = lazy(() => import('./pages/AdminRegister.jsx'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'));
const AdminResults = lazy(() => import('./pages/AdminResults.jsx'));
const AdminSettings = lazy(() => import('./pages/AdminSettings.jsx'));
const AdminAdmins = lazy(() => import('./pages/AdminAdmins.jsx'));
const AdminGroups = lazy(() => import('./pages/AdminGroups.jsx'));

const Spinner = () => (
  <div className="min-h-[60vh] flex items-center justify-center"><i className="fa-solid fa-spinner fa-spin text-3xl text-brand-500"></i></div>
);

export default function App() {
  const [user, setUser] = useState(() => (isStaff(auth.getUser()) && auth.isLoggedIn() ? auth.getUser() : null));
  const [currentTheme, setCurrentTheme] = useState(theme.get());
  const [siteName, setSiteName] = useState('EduExam Pro');
  const inExam = useLocation().pathname.startsWith('/exam/');

  useEffect(() => {
    api.getSettings().then((st) => { if (st.siteName) setSiteName(st.siteName); }).catch(() => {});
    if (user) api.me().then((u) => { auth.setUser(u); setUser(u); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = (u) => { auth.setUser(u); setUser(u); };
  const handleLogout = () => { auth.clear(); setUser(null); };
  const staff = (page) => (user ? page : <Navigate to="/admin/login" replace />);

  return (
    <div className="min-h-screen flex flex-col">
      <Header user={inExam ? null : user} onLogout={handleLogout} theme={currentTheme} onToggleTheme={() => setCurrentTheme(theme.toggle())} siteName={siteName} inExam={inExam} />
      <main className="flex-grow">
        <Suspense fallback={<Spinner />}>
          <Routes>
            <Route path="/" element={<Landing user={user} />} />
            <Route path="/exam/:code" element={<StudentExam />} />
            <Route path="/admin/login" element={user ? <Navigate to="/admin/dashboard" replace /> : <AdminLogin onLogin={handleLogin} />} />
            <Route path="/admin/register" element={<AdminRegister />} />
            <Route path="/admin/dashboard" element={staff(<AdminDashboard user={user} />)} />
            <Route path="/admin/results" element={staff(<AdminResults />)} />
            <Route path="/admin/settings" element={staff(<AdminSettings user={user} />)} />
            <Route path="/admin/admins" element={staff(<AdminAdmins user={user} />)} />
            <Route path="/admin/groups" element={staff(<AdminGroups />)} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
