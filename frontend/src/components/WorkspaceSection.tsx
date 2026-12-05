import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Edit3,
  HelpCircle,
  Plus,
  Quote,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { analyzeClientRequest, SAMPLE_REQUESTS } from '../data/sampleRequests';
import type {
  ProjectBrief,
  ProposedDecision,
  ScopeAnalysisResult,
  ScopeStatus,
} from '../types/scope';
import { SpotlightCard } from './reactbits/SpotlightCard';

const STATUS_BADGE_STYLES: Record<ScopeStatus, string> = {
  Confirmed:
    'border-emerald-600/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300',
  Unclear:
    'border-amber-600/25 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:text-amber-300',
  Missing:
    'border-rose-600/25 bg-rose-500/10 text-rose-700 dark:border-rose-500/30 dark:text-rose-300',
};

const INITIAL_BRIEF: ProjectBrief = {
  projectName: 'Untitled Client Discovery',
  goal: '',
  timeline: '',
  contentOwnership: '',
  exclusions: 'Post-launch paid ad campaigns & custom ERP integrations (unless scoped).',
  deliverables: [],
};

function HighlightedSource({ text, quote }: { text: string; quote: string }) {
  if (!quote.trim()) {
    return (
      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-[#9CA3AF]">
        {text}
      </p>
    );
  }

  const lowerText = text.toLowerCase();
  const lowerQuote = quote.toLowerCase();
  const idx = lowerText.indexOf(lowerQuote);

  if (idx === -1) {
    return (
      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-[#9CA3AF]">
        {text}
      </p>
    );
  }

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + quote.length);
  const after = text.slice(idx + quote.length);

  return (
    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-[#9CA3AF]">
      {before}
      <mark className="rounded bg-amber-400/30 px-1 py-0.5 text-amber-950 ring-1 ring-amber-500/40 dark:bg-amber-400/25 dark:text-amber-200 dark:ring-amber-400/40">
        {match}
      </mark>
      {after}
    </p>
  );
}

export function WorkspaceSection() {
  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_REQUESTS[0]?.id ?? '');
  const [rawText, setRawText] = useState<string>(SAMPLE_REQUESTS[0]?.text ?? '');
  const [analysis, setAnalysis] = useState<ScopeAnalysisResult>(() =>
    analyzeClientRequest(SAMPLE_REQUESTS[0]?.text ?? '')
  );
  const [activeQuote, setActiveQuote] = useState<string>('');
  const [editingDecisionId, setEditingDecisionId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');
  const [brief, setBrief] = useState<ProjectBrief>({
    ...INITIAL_BRIEF,
    projectName: SAMPLE_REQUESTS[0]?.title ?? 'Untitled Client Discovery',
  });
  const [newDeliverable, setNewDeliverable] = useState('');
  const [copied, setCopied] = useState(false);

  const handleSelectSample = (sampleId: string) => {
    const sample = SAMPLE_REQUESTS.find((s) => s.id === sampleId);
    if (!sample) return;
    setSelectedSampleId(sample.id);
    setRawText(sample.text);
    setAnalysis(analyzeClientRequest(sample.text));
    setActiveQuote('');
    setEditingDecisionId(null);
    setBrief({
      ...INITIAL_BRIEF,
      projectName: sample.title,
    });
  };

  const handleAnalyze = () => {
    setAnalysis(analyzeClientRequest(rawText));
    setActiveQuote('');
    setEditingDecisionId(null);
  };

  const applyDecisionToBrief = (decision: ProposedDecision, value: string) => {
    setBrief((prev) => {
      if (decision.targetField === 'goal') {
        return { ...prev, goal: value };
      }
      if (decision.targetField === 'timeline') {
        return { ...prev, timeline: value };
      }
      if (decision.targetField === 'ownership') {
        return { ...prev, contentOwnership: value };
      }
      if (decision.targetField === 'exclusion') {
        return { ...prev, exclusions: value };
      }
      const exists = prev.deliverables.some(
        (item) => item.label.toLowerCase() === value.toLowerCase()
      );
      if (exists) return prev;
      return {
        ...prev,
        deliverables: [
          ...prev.deliverables,
          {
            id: `del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            label: value,
            confirmed: true,
            sourceQuote: decision.sourceQuote,
          },
        ],
      };
    });
  };

  const handleApproveDecision = (decisionId: string, overrideValue?: string) => {
    const target = analysis.proposedDecisions.find((d) => d.id === decisionId);
    if (!target) return;
    const finalValue = overrideValue?.trim() || target.proposedValue;

    setAnalysis((prev) => ({
      ...prev,
      proposedDecisions: prev.proposedDecisions.map((d) =>
        d.id === decisionId
          ? { ...d, proposedValue: finalValue, approvalState: 'approved', status: 'Confirmed' }
          : d
      ),
    }));
    applyDecisionToBrief(target, finalValue);
    setEditingDecisionId(null);
  };

  const handleRejectDecision = (decisionId: string) => {
    setAnalysis((prev) => ({
      ...prev,
      proposedDecisions: prev.proposedDecisions.map((d) =>
        d.id === decisionId ? { ...d, approvalState: 'rejected' } : d
      ),
    }));
    setEditingDecisionId(null);
  };

  const handleAddDeliverable = () => {
    const trimmed = newDeliverable.trim();
    if (!trimmed) return;
    setBrief((prev) => ({
      ...prev,
      deliverables: [
        ...prev.deliverables,
        {
          id: `del-${Date.now()}`,
          label: trimmed,
          confirmed: true,
        },
      ],
    }));
    setNewDeliverable('');
  };

  const markdownExport = useMemo(() => {
    const deliverablesLines =
      brief.deliverables.length > 0
        ? brief.deliverables
            .map((d) => `- [${d.confirmed ? 'x' : ' '}] ${d.label}`)
            .join('\n')
        : '- (No confirmed deliverables yet)';

    return [
      `# ${brief.projectName || 'Project Brief'}`,
      ``,
      `## Goal`,
      brief.goal || '_Pending clarification_',
      ``,
      `## Timeline`,
      brief.timeline || '_Pending client confirmation_',
      ``,
      `## Content & Asset Ownership`,
      brief.contentOwnership || '_Pending assignment_',
      ``,
      `## Confirmed Deliverables`,
      deliverablesLines,
      ``,
      `## Exclusions`,
      brief.exclusions || '_None specified_',
    ].join('\n');
  }, [brief]);

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(markdownExport);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      id="workspace"
      className="mx-auto max-w-7xl border-t border-slate-900/10 px-4 py-20 sm:px-6 lg:px-8 dark:border-white/[0.06]"
    >
      {/* Section Header */}
      <div className="mb-10 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <span className="font-mono text-xs tracking-wider text-amber-600 uppercase dark:text-amber-400">
            Interactive M1 Workspace
          </span>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-[#F2F3F5]">
            Pasted Client-Request Review & Brief Gate
          </h2>
        </div>

        {/* Live Status Counters */}
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
          <span className="rounded-lg border border-emerald-600/25 bg-emerald-500/10 px-3 py-1.5 text-emerald-700 dark:border-emerald-500/25 dark:text-emerald-300">
            Confirmed: {analysis.summary.confirmedCount}
          </span>
          <span className="rounded-lg border border-amber-600/25 bg-amber-500/10 px-3 py-1.5 text-amber-700 dark:border-amber-500/25 dark:text-amber-300">
            Unclear: {analysis.summary.unclearCount}
          </span>
          <span className="rounded-lg border border-rose-600/25 bg-rose-500/10 px-3 py-1.5 text-rose-700 dark:border-rose-500/25 dark:text-rose-300">
            Missing: {analysis.summary.missingCount}
          </span>
        </div>
      </div>

      {/* 3-Column Studio Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Column 1: Client Input & Evidence Highlighter */}
        <SpotlightCard className="flex flex-col p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F2F3F5]">
              1. Client Request
            </h3>
            <span className="font-mono text-[10px] text-slate-500 uppercase dark:text-[#6B7280]">
              Source Input
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {SAMPLE_REQUESTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleSelectSample(sample.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                  selectedSampleId === sample.id
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:border-amber-400/50 dark:text-amber-200'
                    : 'border-slate-900/10 bg-slate-900/[0.03] text-slate-600 hover:border-slate-900/20 hover:text-slate-900 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#9CA3AF] dark:hover:border-white/20 dark:hover:text-[#F2F3F5]'
                }`}
              >
                {sample.title}
              </button>
            ))}
          </div>

          <textarea
            value={rawText}
            onChange={(e) => {
              setSelectedSampleId('');
              setRawText(e.target.value);
            }}
            rows={7}
            placeholder="Paste a client email, Slack message, or call transcript..."
            className="mt-4 w-full resize-y rounded-xl border border-slate-900/12 bg-white/90 p-3.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-amber-500/50 focus:outline-none dark:border-white/[0.09] dark:bg-[#0A0B0E]/85 dark:text-[#E5E7EB] dark:placeholder:text-[#6B7280] dark:focus:border-amber-400/50"
          />

          <button
            type="button"
            onClick={handleAnalyze}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-amber-600 dark:bg-[#F2F3F5] dark:text-[#0A0B0E] dark:hover:bg-amber-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Analyze Scope & Verify Quotes</span>
          </button>

          {/* Source Evidence Viewer */}
          <div className="mt-5 rounded-xl border border-slate-900/10 bg-slate-50/90 p-3.5 dark:border-white/[0.07] dark:bg-[#0A0B0E]/70">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-[10px] text-slate-600 uppercase dark:text-[#9CA3AF]">
                <Quote className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                Evidence Highlighter
              </span>
              {activeQuote ? (
                <span className="font-mono text-[10px] text-amber-700 dark:text-amber-300">
                  Quote Matched
                </span>
              ) : (
                <span className="font-mono text-[10px] text-slate-500 dark:text-[#6B7280]">
                  Hover a card to locate
                </span>
              )}
            </div>
            <HighlightedSource text={rawText} quote={activeQuote} />
          </div>
        </SpotlightCard>

        {/* Column 2: Clarification Questions & Proposed Decisions (Human Gate) */}
        <SpotlightCard className="flex flex-col gap-5 p-5 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F2F3F5]">
                2. Clarification Questions
              </h3>
              <span className="font-mono text-[10px] text-slate-500 dark:text-[#6B7280]">
                {analysis.questions.length} surfaced
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {analysis.questions.map((q) => (
                <div
                  key={q.id}
                  onMouseEnter={() => setActiveQuote(q.sourceQuote)}
                  onMouseLeave={() => setActiveQuote('')}
                  className="rounded-xl border border-slate-900/10 bg-white/85 p-3.5 transition-colors hover:border-amber-500/40 dark:border-white/[0.08] dark:bg-[#0A0B0E]/75 dark:hover:border-amber-400/35"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] ${STATUS_BADGE_STYLES[q.category]}`}
                    >
                      {q.category === 'Missing' ? (
                        <AlertTriangle className="h-2.5 w-2.5" />
                      ) : (
                        <HelpCircle className="h-2.5 w-2.5" />
                      )}
                      {q.category}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-[#6B7280]">
                      {q.priority} Impact
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-medium leading-relaxed text-slate-900 dark:text-[#F2F3F5]">
                    {q.question}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-600 dark:text-[#9CA3AF]">
                    {q.reason}
                  </p>
                  {q.sourceQuote && (
                    <div className="mt-2 flex items-center gap-1.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">Verified: “{q.sourceQuote}”</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-900/10 pt-4 dark:border-white/[0.07]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F2F3F5]">
                Proposed Decisions (Approval Gate)
              </h3>
              <span className="font-mono text-[10px] text-slate-500 dark:text-[#6B7280]">
                Human-only
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {analysis.proposedDecisions.map((decision) => {
                const isEditing = editingDecisionId === decision.id;
                return (
                  <div
                    key={decision.id}
                    onMouseEnter={() => setActiveQuote(decision.sourceQuote)}
                    onMouseLeave={() => setActiveQuote('')}
                    className="rounded-xl border border-slate-900/10 bg-white/85 p-3.5 dark:border-white/[0.08] dark:bg-[#0A0B0E]/75"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-900 dark:text-[#E5E7EB]">
                        {decision.title}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${STATUS_BADGE_STYLES[decision.status]}`}
                      >
                        {decision.status}
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="mt-2 space-y-2">
                        <input
                          type="text"
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          className="w-full rounded-lg border border-amber-500/40 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none dark:border-amber-400/40 dark:bg-[#111318] dark:text-[#F2F3F5]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleApproveDecision(decision.id, editingValue)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/30 dark:text-emerald-300"
                          >
                            <Check className="h-3 w-3" /> Save & Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDecisionId(null)}
                            className="rounded-lg px-2.5 py-1 text-[11px] text-slate-500 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-[#9CA3AF]">
                        {decision.proposedValue}
                      </p>
                    )}

                    {!isEditing && decision.approvalState === 'pending' && (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleApproveDecision(decision.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/25 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-500/25 dark:border-emerald-500/30 dark:text-emerald-300"
                        >
                          <Check className="h-3 w-3" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDecisionId(decision.id);
                            setEditingValue(decision.proposedValue);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-900/10 bg-slate-900/[0.04] px-2.5 py-1 text-[11px] text-slate-700 transition-colors hover:border-slate-900/25 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#D1D5DB] dark:hover:border-white/25"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectDecision(decision.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-600/25 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-700 transition-colors hover:bg-rose-500/20 dark:border-rose-500/25 dark:text-rose-300"
                        >
                          <X className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    )}

                    {decision.approvalState === 'approved' && (
                      <div className="mt-2 font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                        APPROVED → COMMITTED TO BRIEF
                      </div>
                    )}
                    {decision.approvalState === 'rejected' && (
                      <div className="mt-2 font-mono text-[10px] text-rose-700 dark:text-rose-400">
                        REJECTED BY FREELANCER
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </SpotlightCard>

        {/* Column 3: Editable Project Brief & Confirmed Deliverables Checklist */}
        <SpotlightCard className="flex flex-col p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F2F3F5]">
              3. Editable Project Brief
            </h3>
            <button
              type="button"
              onClick={handleCopyBrief}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900/10 bg-slate-900/[0.04] px-2.5 py-1 font-mono text-[10px] text-slate-700 transition-colors hover:border-amber-500/40 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#D1D5DB] dark:hover:border-amber-400/40"
            >
              <ClipboardCopy className="h-3 w-3 text-amber-600 dark:text-amber-400" />
              {copied ? 'Copied MD' : 'Copy Markdown'}
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="block font-mono text-[10px] text-slate-500 uppercase dark:text-[#6B7280]">
                Project Name
              </label>
              <input
                type="text"
                value={brief.projectName}
                onChange={(e) => setBrief((p) => ({ ...p, projectName: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-900/12 bg-white/90 px-3 py-1.5 text-xs text-slate-900 focus:border-amber-500/40 focus:outline-none dark:border-white/[0.08] dark:bg-[#0A0B0E]/80 dark:text-[#F2F3F5] dark:focus:border-amber-400/40"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] text-slate-500 uppercase dark:text-[#6B7280]">
                Confirmed Timeline
              </label>
              <input
                type="text"
                value={brief.timeline}
                onChange={(e) => setBrief((p) => ({ ...p, timeline: e.target.value }))}
                placeholder="Approve a timeline proposal or enter date..."
                className="mt-1 w-full rounded-lg border border-slate-900/12 bg-white/90 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500/40 focus:outline-none dark:border-white/[0.08] dark:bg-[#0A0B0E]/80 dark:text-[#F2F3F5] dark:placeholder:text-[#4B5563] dark:focus:border-amber-400/40"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] text-slate-500 uppercase dark:text-[#6B7280]">
                Content & Hosting Ownership
              </label>
              <input
                type="text"
                value={brief.contentOwnership}
                onChange={(e) => setBrief((p) => ({ ...p, contentOwnership: e.target.value }))}
                placeholder="Client vs freelancer ownership..."
                className="mt-1 w-full rounded-lg border border-slate-900/12 bg-white/90 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500/40 focus:outline-none dark:border-white/[0.08] dark:bg-[#0A0B0E]/80 dark:text-[#F2F3F5] dark:placeholder:text-[#4B5563] dark:focus:border-amber-400/40"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] text-slate-500 uppercase dark:text-[#6B7280]">
                Out-of-Scope Exclusions
              </label>
              <textarea
                rows={2}
                value={brief.exclusions}
                onChange={(e) => setBrief((p) => ({ ...p, exclusions: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-900/12 bg-white/90 px-3 py-1.5 text-xs text-slate-900 focus:border-amber-500/40 focus:outline-none dark:border-white/[0.08] dark:bg-[#0A0B0E]/80 dark:text-[#F2F3F5] dark:focus:border-amber-400/40"
              />
            </div>
          </div>

          {/* Confirmed Deliverables Checklist */}
          <div className="mt-5 border-t border-slate-900/10 pt-4 dark:border-white/[0.07]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-[#F2F3F5]">
                Confirmed Deliverables Checklist
              </span>
              <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                {brief.deliverables.filter((d) => d.confirmed).length} confirmed
              </span>
            </div>

            <div className="mt-2.5 space-y-2">
              {brief.deliverables.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-900/15 p-3 text-center text-[11px] text-slate-500 dark:border-white/[0.08] dark:text-[#6B7280]">
                  Approve a deliverable proposal or add one manually below.
                </p>
              ) : (
                brief.deliverables.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-900/10 bg-white/85 px-3 py-2 dark:border-white/[0.08] dark:bg-[#0A0B0E]/75"
                  >
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-[#E5E7EB]">
                      <input
                        type="checkbox"
                        checked={item.confirmed}
                        onChange={() =>
                          setBrief((prev) => ({
                            ...prev,
                            deliverables: prev.deliverables.map((d) =>
                              d.id === item.id ? { ...d, confirmed: !d.confirmed } : d
                            ),
                          }))
                        }
                        className="accent-emerald-500 dark:accent-emerald-400"
                      />
                      <span
                        className={
                          item.confirmed
                            ? 'text-slate-900 dark:text-[#F2F3F5]'
                            : 'text-slate-400 dark:text-[#6B7280]'
                        }
                      >
                        {item.label}
                      </span>
                    </label>
                    <button
                      type="button"
                      aria-label="Remove deliverable"
                      onClick={() =>
                        setBrief((prev) => ({
                          ...prev,
                          deliverables: prev.deliverables.filter((d) => d.id !== item.id),
                        }))
                      }
                      className="text-slate-400 transition-colors hover:text-rose-600 dark:text-[#6B7280] dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={newDeliverable}
                onChange={(e) => setNewDeliverable(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddDeliverable();
                }}
                placeholder="Add confirmed deliverable..."
                className="flex-1 rounded-lg border border-slate-900/12 bg-white/90 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500/40 focus:outline-none dark:border-white/[0.08] dark:bg-[#0A0B0E]/80 dark:text-[#F2F3F5] dark:placeholder:text-[#4B5563] dark:focus:border-amber-400/40"
              />
              <button
                type="button"
                onClick={handleAddDeliverable}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-900/10 bg-slate-900/[0.05] px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-amber-500/40 dark:border-white/10 dark:bg-white/[0.05] dark:text-[#F2F3F5] dark:hover:border-amber-400/40"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
}
