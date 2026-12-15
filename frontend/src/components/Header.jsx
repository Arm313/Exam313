import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { api } from '../api';

export default function Header({ user, onLogout, theme, onToggleTheme, siteName, inExam, resultsRevision }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [unreadResults, setUnreadResults] = useState(0);
  
  const isAdmin = Boolean(user);
  const isSuper = user?.role === 'super';

  useEffect(() => {
    if (!user || isSuper) {
      setUnreadResults(0);
      return undefined;
    }

    let active = true;
    const loadUnreadResults = async () => {
      try {
        const { count } = await api.getUnreadResults();
        if (active) setUnreadResults(count);
      } catch (error) {
        console.error('Չհաջողվեց բեռնել նոր արդյունքների քանակը:', error);
      }
    };

    loadUnreadResults();
    const intervalId = window.setInterval(loadUnreadResults, 60_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [user?.username, user?.role, isSuper, resultsRevision]);

  const logout = () => {
    if (!confirm('Ելք գործե՞լ համակարգից:')) return;
    onLogout();
    navigate('/');
  };

  const isActive = (path) => location.pathname === path;

  return (
    <header className="bg-white dark:bg-dark-card border-b border-gray-200 dark:border-dark-border sticky top-0 z-40 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
        <Link to={isAdmin ? "/admin/dashboard" : "/"} onClick={(e) => inExam && e.preventDefault()} className="flex items-center gap-3 shrink-0">
          <div className="bg-brand-600 text-white p-2.5 rounded-xl">
            <i className="fa-solid fa-graduation-cap text-xl"></i>
          </div>
          <div className="hidden sm:block">
            <h1 className="text-lg font-bold flex items-center gap-2">
              {siteName || 'SmartExam'}
            </h1>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              {isAdmin
                ? `${user.name || user.username}${isSuper ? ' · 👑 Գլխավոր ադմին' : ''}`
                : 'Օնլայն Քննությունների Համակարգ'}
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          
          {/* ✅ ԱԴՄԻՆԻ ՄԵՆՅՈՒ */}
          {isAdmin && (
            <>
              <Link to="/admin/dashboard" className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${isActive('/admin/dashboard') ? 'bg-brand-500/10 text-brand-500' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-bg'}`}>
                <i className={`fa-solid ${isSuper ? 'fa-chart-pie' : 'fa-pen-to-square'} sm:mr-1`}></i>
                <span className="hidden sm:inline">{isSuper ? 'Գլխավոր' : 'Խմբագրում'}</span>
              </Link>
              {isSuper && (
                <Link to="/admin/students" className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${isActive('/admin/students') ? 'bg-brand-500/10 text-brand-500' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-bg'}`}>
                  <i className="fa-solid fa-user-graduate sm:mr-1"></i>
                  <span className="hidden sm:inline">Ուսանողներ</span>
                </Link>
              )}
              {!isSuper && (
                <>
                  <Link to="/admin/results" className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${isActive('/admin/results') ? 'bg-brand-500/10 text-brand-500' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-bg'}`}>
                    <span className="relative">
                      <i className="fa-solid fa-chart-line sm:mr-1"></i>
                      {unreadResults > 0 && (
                        <span className="absolute -top-2 -right-2 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[9px] leading-4 text-center">
                          {unreadResults > 99 ? '99+' : unreadResults}
                        </span>
                      )}
                    </span>
                    <span className="hidden sm:inline">Արդյունքներ</span>
                  </Link>
                  <Link to="/admin/groups" className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${isActive('/admin/groups') ? 'bg-brand-500/10 text-brand-500' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-bg'}`}>
                    <i className="fa-solid fa-users sm:mr-1"></i>
                    <span className="hidden sm:inline">Խմբեր</span>
                  </Link>
                  <Link to="/admin/settings" className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${isActive('/admin/settings') ? 'bg-brand-500/10 text-brand-500' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-bg'}`}>
                    <i className="fa-solid fa-gear sm:mr-1"></i>
                    <span className="hidden sm:inline">Կարգավորում</span>
                  </Link>
                </>
              )}
              {isSuper && (
                <Link to="/admin/settings" className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${isActive('/admin/settings') ? 'bg-brand-500/10 text-brand-500' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-bg'}`}>
                  <i className="fa-solid fa-gear sm:mr-1"></i>
                  <span className="hidden sm:inline">Կարգավորումներ</span>
                </Link>
              )}
              {isSuper && (
                <Link to="/admin/admins" className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${isActive('/admin/admins') ? 'bg-purple-500/10 text-purple-500' : 'text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-500/10'}`}>
                  <i className="fa-solid fa-user-shield sm:mr-1"></i>
                  <span className="hidden sm:inline">Դասախոսներ</span>
                </Link>
              )}
            </>
          )}

          <button onClick={onToggleTheme} className="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-bg" title="Փոխել թեման">
            <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}`}></i>
          </button>

          {user && (
            <button onClick={logout} className="px-3 py-2 rounded-lg text-xs font-semibold bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/20 hover:bg-red-100 dark:hover:bg-red-500/20">
              <i className="fa-solid fa-right-from-bracket sm:mr-1"></i>
              <span className="hidden sm:inline">Ելք</span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}