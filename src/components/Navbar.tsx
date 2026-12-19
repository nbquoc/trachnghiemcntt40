import { User } from 'firebase/auth';
import { AppView } from '../types/quiz';

interface NavbarProps {
  currentView: AppView;
  user: User | null;
  isAdmin: boolean;
  isQuizActive: boolean;
  authLoading: boolean;
  signingIn?: boolean;
  onNavigate: (view: AppView) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Navbar({
  currentView,
  user,
  isAdmin,
  isQuizActive,
  authLoading,
  signingIn = false,
  onNavigate,
  onSignIn,
  onSignOut,
}: NavbarProps) {
  const navLinkClass = (active: boolean) =>
    `relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'text-[#0F4C81] after:absolute after:inset-x-0 after:-bottom-[17px] after:h-[2px] after:bg-[#0F4C81]'
        : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200 pt-[env(safe-area-inset-top)]">
      <div className="max-w-7xl mx-auto h-14 px-3 sm:px-6 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          CNTT & INF201
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={navLinkClass(currentView === 'home')}
          >
            Trang chủ
          </button>
          {isQuizActive && (
            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className={navLinkClass(currentView === 'quiz')}
            >
              Đang làm bài
            </button>
          )}
          {user && (
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className={navLinkClass(currentView === 'history')}
            >
              Lịch sử
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={navLinkClass(currentView === 'admin')}
            >
              Quản trị
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {authLoading ? (
            <div className="h-9 w-20 sm:w-24 rounded-lg bg-slate-100 animate-pulse" aria-hidden="true" />
          ) : user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="px-3 sm:px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Đăng xuất
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={onSignIn}
              className="px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? 'Đang mở...' : 'Đăng nhập'}
            </button>
          )}
        </div>
      </div>

      {/* Mobile compact nav row only when signed in and not actively taking a quiz */}
      {user && currentView !== 'quiz' && (
        <div className="md:hidden bg-white border-t border-slate-100 px-3 sm:px-4 flex items-center gap-5 overflow-x-auto h-10">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`text-xs font-semibold whitespace-nowrap shrink-0 py-2 cursor-pointer ${
              currentView === 'home' ? 'text-[#0F4C81]' : 'text-slate-600'
            }`}
          >
            Trang chủ
          </button>
          {isQuizActive && (
            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className="text-xs font-semibold whitespace-nowrap shrink-0 py-2 text-[#0F4C81] cursor-pointer"
            >
              Đang làm bài
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className={`text-xs font-semibold whitespace-nowrap shrink-0 py-2 cursor-pointer ${
              currentView === 'history' ? 'text-[#0F4C81]' : 'text-slate-600'
            }`}
          >
            Lịch sử
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`text-xs font-semibold whitespace-nowrap shrink-0 py-2 cursor-pointer ${
                currentView === 'admin' ? 'text-[#0F4C81]' : 'text-slate-600'
              }`}
            >
              Quản trị
            </button>
          )}
        </div>
      )}
    </header>
  );
}
