import { ArrowUpRight, LogIn, LogOut, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import type { AuthUser } from './AuthPage';
import { MagneticButton } from './reactbits/MagneticButton';

interface NavbarProps {
  onNavigate: (sectionId: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onLogout: () => void;
}

export function Navbar({
  onNavigate,
  theme,
  onToggleTheme,
  currentUser,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-slate-900/10 bg-[#F7F6F2]/80 backdrop-blur-xl transition-colors dark:border-white/[0.07] dark:bg-[#0A0B0E]/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('hero')}
          className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-90"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-600 dark:border-amber-400/30 dark:text-amber-400">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-[#F2F3F5]">
              BriefReady Live
            </span>
            <span className="font-mono text-[10px] tracking-wider text-slate-500 uppercase dark:text-[#6B7280]">
              Epoch Zero · M1
            </span>
          </span>
        </button>

        <nav className="hidden items-center gap-7 text-sm text-slate-600 md:flex dark:text-[#9CA3AF]">
          <button
            type="button"
            onClick={() => onNavigate('workspace')}
            className="transition-colors hover:text-slate-950 dark:hover:text-[#F2F3F5]"
          >
            Scope Workspace
          </button>
          <button
            type="button"
            onClick={() => onNavigate('architecture')}
            className="transition-colors hover:text-slate-950 dark:hover:text-[#F2F3F5]"
          >
            Reliability Pipeline
          </button>
          <button
            type="button"
            onClick={() => onNavigate('roadmap')}
            className="transition-colors hover:text-slate-950 dark:hover:text-[#F2F3F5]"
          >
            Meet Extension
          </button>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="glass-pill inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 transition-colors hover:border-amber-500/40 hover:text-amber-600 dark:text-[#D1D5DB] dark:hover:border-amber-400/40 dark:hover:text-amber-300"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {currentUser ? (
            <div className="glass-pill inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs">
              <User className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden font-medium text-slate-900 sm:inline dark:text-[#F2F3F5]">
                {currentUser.name}
              </span>
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                aria-label="Sign out"
                className="ml-1 text-slate-500 transition-colors hover:text-rose-600 dark:text-[#9CA3AF] dark:hover:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="glass-pill inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-slate-900/25 hover:text-slate-950 dark:text-[#E5E7EB] dark:hover:border-white/25"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Login</span>
            </button>
          )}

          <MagneticButton
            type="button"
            onClick={() => onNavigate('workspace')}
            className="hidden items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-amber-600 sm:inline-flex dark:bg-[#F2F3F5] dark:text-[#0A0B0E] dark:hover:bg-amber-300"
          >
            <span>Review Request</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </MagneticButton>
        </div>
      </div>
    </header>
  );
}
