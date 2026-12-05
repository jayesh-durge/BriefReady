import { Cpu, FileCheck2, Mic, ShieldAlert } from 'lucide-react';
import { SpotlightCard } from './reactbits/SpotlightCard';

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Consent-Gated Capture',
    description:
      'Google Meet Chrome Extension side panel enforces explicit participant permission before streaming finalized STT segments in strict session order.',
    icon: Mic,
    badge: 'M2 · Extension + STT',
  },
  {
    step: '02',
    title: 'Zod & Source Quote Check',
    description:
      'Every Hugging Face LLM output is validated against strict Zod schemas, and proposed evidence quotes are verified against actual transcript text.',
    icon: FileCheck2,
    badge: 'Backend · Validation',
  },
  {
    step: '03',
    title: 'Duplicate & Conflict Hold',
    description:
      'Equivalent questions are suppressed across segments. Contradictory or vague client answers stay Unclear rather than being silently guessed.',
    icon: ShieldAlert,
    badge: 'Reliability Guard',
  },
  {
    step: '04',
    title: 'Human-in-the-Loop Brief',
    description:
      'AI never overwrites confirmed deliverables. Only explicit freelancer Approve or Edit actions commit changes to the official project brief.',
    icon: Cpu,
    badge: 'M1 · Approval Gate',
  },
];

export function ArchitectureSection() {
  return (
    <section
      id="architecture"
      className="mx-auto max-w-7xl border-t border-slate-900/10 px-4 py-20 sm:px-6 lg:px-8 dark:border-white/[0.06]"
    >
      <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="font-mono text-xs tracking-wider text-amber-600 uppercase dark:text-amber-400">
            System Architecture
          </span>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-[#F2F3F5]">
            Built for messy calls, not demo-day happy paths.
          </h2>
        </div>
        <p className="max-w-md text-sm text-slate-600 dark:text-[#9CA3AF]">
          Credentials stay strictly on the Node.js/TypeScript backend, and every AI suggestion
          passes four reliability gates before reaching the freelancer.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
        {PIPELINE_STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <SpotlightCard key={item.step} className="p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-slate-400 dark:text-[#6B7280]">
                  {item.step}
                </span>
                <span className="rounded-md border border-slate-900/10 bg-slate-900/[0.03] px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#9CA3AF]">
                  {item.badge}
                </span>
              </div>
              <div className="mt-5 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-900/10 bg-slate-900/[0.04] text-amber-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-amber-400">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-[#F2F3F5]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#9CA3AF]">
                {item.description}
              </p>
            </SpotlightCard>
          );
        })}
      </div>

      {/* M2 Google Meet Extension Preview Banner */}
      <div
        id="roadmap"
        className="glass-panel mt-10 flex flex-col items-start justify-between gap-6 rounded-2xl p-6 sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <span className="font-mono text-[11px] tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
            Next Milestone · M2
          </span>
          <h3 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-[#F2F3F5]">
            Google Meet Side Panel Extension & Streaming STT
          </h3>
          <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-[#9CA3AF]">
            This web workspace implements the M1 Pasted-Request Review & Editable Brief flow.
            M2 adds the unpacked Chrome Extension side panel with mandatory participant consent
            and live finalized transcript streaming.
          </p>
        </div>
        <div className="shrink-0 rounded-xl border border-slate-900/10 bg-white/80 px-4 py-3 font-mono text-xs text-slate-800 dark:border-white/[0.08] dark:bg-[#0A0B0E]/70 dark:text-[#D1D5DB]">
          consent === true → STT → Zod → UI
        </div>
      </div>
    </section>
  );
}
