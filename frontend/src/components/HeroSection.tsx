import { ArrowDownRight, CheckCircle2, FileSearch, Lock } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import { BlurText } from './reactbits/BlurText';
import { MagneticButton } from './reactbits/MagneticButton';
import { SplineScene } from './three/SplineScene';

interface HeroSectionProps {
  onNavigate: (sectionId: string) => void;
  theme: ThemeMode;
}

export function HeroSection({ onNavigate, theme }: HeroSectionProps) {
  return (
    <section
      id="hero"
      className="relative mx-auto max-w-7xl px-4 pt-28 pb-16 sm:px-6 lg:px-8 lg:pt-36 lg:pb-24"
    >
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
        {/* Left editorial column */}
        <div className="lg:col-span-7">
          <div className="glass-pill mb-6 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
            <span className="font-mono text-[11px] tracking-wider text-slate-700 uppercase dark:text-[#D1D5DB]">
              Evidence-Grounded Scope Protection
            </span>
          </div>

          <h1 className="text-4xl font-semibold tracking-[-0.03em] text-slate-900 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.06] dark:text-[#F2F3F5]">
            <BlurText text="Ask the right scope questions while the client is still on the call." />
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-[#9CA3AF]">
            BriefReady Live turns ambiguous discovery calls and pasted client messages into
            quote-verified clarification prompts—so freelancers never guess deadlines,
            deliverables, or asset ownership.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <MagneticButton
              type="button"
              onClick={() => onNavigate('workspace')}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-amber-600 dark:bg-[#F2F3F5] dark:text-[#0A0B0E] dark:hover:bg-amber-300"
            >
              <span>Launch Scope Analyzer</span>
              <ArrowDownRight className="h-4 w-4" />
            </MagneticButton>

            <button
              type="button"
              onClick={() => onNavigate('architecture')}
              className="glass-pill rounded-xl px-5 py-3 text-sm font-medium text-slate-700 transition-colors hover:border-slate-900/25 hover:text-slate-950 dark:text-[#D1D5DB] dark:hover:border-white/25 dark:hover:text-white"
            >
              Inspect Reliability Pipeline
            </button>
          </div>

          {/* Crisp trust metrics */}
          <div className="mt-12 grid grid-cols-1 gap-4 border-t border-slate-900/10 pt-8 sm:grid-cols-3 dark:border-white/[0.08]">
            <div className="flex items-start gap-3">
              <FileSearch className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-[#F2F3F5]">
                  Quote-Verified
                </div>
                <div className="text-xs text-slate-500 dark:text-[#6B7280]">
                  Every claim anchored to exact source text
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-[#F2F3F5]">
                  Human-Approved
                </div>
                <div className="text-xs text-slate-500 dark:text-[#6B7280]">
                  AI never mutates confirmed deliverables
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-600 dark:text-[#9CA3AF]" />
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-[#F2F3F5]">
                  Zod-Validated
                </div>
                <div className="text-xs text-slate-500 dark:text-[#6B7280]">
                  Strict schema guards on every response
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 3D Scope Constellation / Spline viewport */}
        <div className="lg:col-span-5">
          <div className="glass-panel relative h-[380px] overflow-hidden rounded-2xl sm:h-[440px]">
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between border-b border-slate-900/10 bg-white/60 px-4 py-2.5 backdrop-blur-md dark:border-white/[0.06] dark:bg-[#0A0B0E]/45">
              <span className="font-mono text-[11px] text-slate-600 dark:text-[#9CA3AF]">
                SCOPE_CONSTELLATION // 3D
              </span>
              <span className="flex items-center gap-3 font-mono text-[10px]">
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />{' '}
                  Confirmed
                </span>
                <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />{' '}
                  Unclear
                </span>
                <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 dark:bg-rose-400" />{' '}
                  Missing
                </span>
              </span>
            </div>

            <SplineScene className="h-full w-full" theme={theme} />

            <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 flex items-center justify-between rounded-xl border border-slate-900/10 bg-white/80 px-3.5 py-2.5 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0A0B0E]/75">
              <div>
                <div className="font-mono text-[10px] text-slate-500 uppercase dark:text-[#6B7280]">
                  Active Gate
                </div>
                <div className="text-xs font-medium text-slate-900 dark:text-[#F2F3F5]">
                  Freelancer Approval Required
                </div>
              </div>
              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-mono text-[11px] text-amber-700 dark:border-amber-400/25 dark:text-amber-300">
                HOLD_CONFLICTS
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
