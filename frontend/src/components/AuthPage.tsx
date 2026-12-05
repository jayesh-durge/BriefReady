import { ArrowLeft, Eye, EyeOff, Lock, Mail, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { MagneticButton } from './reactbits/MagneticButton';
import { SpotlightCard } from './reactbits/SpotlightCard';

export interface AuthUser {
  name: string;
  email: string;
  role: string;
}

const LoginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

const SignUpSchema = z.object({
  name: z.string().min(2, 'Full name must be at least 2 characters.'),
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  role: z.string().min(1),
});

interface AuthPageProps {
  initialMode?: 'login' | 'signup';
  onBack: () => void;
  onAuthSuccess: (user: AuthUser) => void;
}

export function AuthPage({
  initialMode = 'login',
  onBack,
  onAuthSuccess,
}: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Freelance Web Developer');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (mode === 'login') {
      const parsed = LoginSchema.safeParse({ email: email.trim(), password });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Invalid login details.');
        return;
      }
      const derivedName =
        parsed.data.email.split('@')[0]?.replace(/[._-]/g, ' ') || 'Freelancer';
      onAuthSuccess({
        name: derivedName.replace(/\b\w/g, (c) => c.toUpperCase()),
        email: parsed.data.email,
        role: 'Freelancer Workspace',
      });
      return;
    }

    const parsed = SignUpSchema.safeParse({
      name: name.trim(),
      email: email.trim(),
      password,
      role,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid account details.');
      return;
    }

    onAuthSuccess({
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
    });
  };

  return (
    <section className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-7xl items-center justify-center px-4 pt-24 pb-16 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={onBack}
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-slate-950 dark:text-[#9CA3AF] dark:hover:text-[#F2F3F5]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to BriefReady Live</span>
        </button>

        <SpotlightCard className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-600 dark:border-amber-400/30 dark:text-amber-400">
              {mode === 'login' ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <UserPlus className="h-5 w-5" />
              )}
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#F2F3F5]">
                {mode === 'login' ? 'Sign in to BriefReady' : 'Create your account'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                {mode === 'login'
                  ? 'Access your saved client briefs and scope sessions.'
                  : 'Set up your freelancer or agency scope workspace.'}
              </p>
            </div>
          </div>

          {/* Mode switcher */}
          <div className="mt-6 grid grid-cols-2 rounded-xl border border-slate-900/10 bg-slate-900/[0.03] p-1 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#171A21] dark:text-[#F2F3F5]'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#F2F3F5]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#171A21] dark:text-[#F2F3F5]'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#F2F3F5]'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block font-mono text-[10px] text-slate-500 uppercase dark:text-[#9CA3AF]">
                  Full Name
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full rounded-xl border border-slate-900/12 bg-white/90 py-2.5 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500/50 focus:outline-none dark:border-white/[0.09] dark:bg-[#0A0B0E]/85 dark:text-[#F2F3F5] dark:placeholder:text-[#6B7280]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-mono text-[10px] text-slate-500 uppercase dark:text-[#9CA3AF]">
                Work Email
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@studio.dev"
                  className="w-full rounded-xl border border-slate-900/12 bg-white/90 py-2.5 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500/50 focus:outline-none dark:border-white/[0.09] dark:bg-[#0A0B0E]/85 dark:text-[#F2F3F5] dark:placeholder:text-[#6B7280]"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono text-[10px] text-slate-500 uppercase dark:text-[#9CA3AF]">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-slate-900/12 bg-white/90 py-2.5 pr-9 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500/50 focus:outline-none dark:border-white/[0.09] dark:bg-[#0A0B0E]/85 dark:text-[#F2F3F5] dark:placeholder:text-[#6B7280]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-[#F2F3F5]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label className="block font-mono text-[10px] text-slate-500 uppercase dark:text-[#9CA3AF]">
                  Team Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-900/12 bg-white/90 px-3 py-2.5 text-xs text-slate-900 focus:border-amber-500/50 focus:outline-none dark:border-white/[0.09] dark:bg-[#0A0B0E]/85 dark:text-[#F2F3F5]"
                >
                  <option value="Freelance Web Developer">Freelance Web Developer</option>
                  <option value="Small Agency Lead">Small Agency Lead</option>
                  <option value="Product / UX Consultant">Product / UX Consultant</option>
                </select>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-rose-600/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:text-rose-300">
                {error}
              </div>
            )}

            <MagneticButton
              type="submit"
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-600 dark:bg-[#F2F3F5] dark:text-[#0A0B0E] dark:hover:bg-amber-300"
            >
              {mode === 'login' ? 'Sign In to Workspace' : 'Create Account'}
            </MagneticButton>
          </form>

          <p className="mt-5 text-center text-[11px] text-slate-500 dark:text-[#6B7280]">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setError(null);
              }}
              className="font-medium text-amber-700 underline-offset-2 hover:underline dark:text-amber-400"
            >
              {mode === 'login' ? 'Create one' : 'Sign in'}
            </button>
          </p>
        </SpotlightCard>
      </div>
    </section>
  );
}
