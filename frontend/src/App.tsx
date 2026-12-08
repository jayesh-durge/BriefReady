import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  BarChart3,
  Bot,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  Copy,
  Download,
  FileCheck2,
  FileText,
  History,
  Layers3,
  ListTodo,
  LoaderCircle,
  Mail,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ActionItem,
  AskMeetingResponse,
  Decision,
  FollowUpDraft,
  Health,
  MeetingScorecard,
  ProjectBrief,
  Question,
  ScopeField,
  Session,
} from './types';

type ActiveView = 'review' | 'actions' | 'intelligence' | 'copilot' | 'brief' | 'memory';
type FollowUpTab = 'email' | 'recap' | 'tasks' | 'agenda';

const API_STORAGE_KEY = 'briefready.apiBase';
const SESSION_STORAGE_KEY = 'briefready.sessionId';
const SAMPLE_REQUEST =
  'We need a polished website for our new wellness studio. It should feel modern and make it easy for people to learn about classes and book a spot. We are hoping to launch by 18 January. We can provide some photos, but we are not sure who is writing the class descriptions yet. Jayesh will handle deployment after we send over the sitemap draft.';

const fieldLabels: Record<ScopeField, string> = {
  deadline: 'Launch date',
  deliverables: 'Deliverables',
  pages: 'Pages & content',
  content_owner: 'Content ownership',
  budget: 'Budget',
  tech_stack: 'Technology',
  design_style: 'Design direction',
  integrations: 'Integrations',
  target_audience: 'Audience',
  other: 'Other scope',
};

const initialBrief: ProjectBrief = {
  projectName: '',
  summary: '',
  deadline: null,
  contentOwner: null,
  pages: null,
  budget: null,
  techStack: null,
  designStyle: null,
  integrations: [],
  targetAudience: null,
  confirmedDeliverables: [],
  notes: [],
  updatedAt: '',
};

const ASK_SUGGESTIONS = [
  'What did we decide about the project?',
  'Who is responsible for the deployment?',
  'What deadlines were mentioned?',
  'What problems remain unresolved?',
];

function displayError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string') {
    return payload.message;
  }
  return fallback;
}

function apiBaseValue(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

function App() {
  const [apiBase, setApiBase] = useState(() => localStorage.getItem(API_STORAGE_KEY) || 'http://localhost:4000/api');
  const [health, setHealth] = useState<Health | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [sessionsHistory, setSessionsHistory] = useState<Session[]>([]);
  const [memoryQuery, setMemoryQuery] = useState('');
  const [requestText, setRequestText] = useState('');
  const [projectName, setProjectName] = useState('');
  const [language, setLanguage] = useState('en-US');
  const [vocabInput, setVocabInput] = useState('');
  const [speakerInput, setSpeakerInput] = useState('Client');
  const [briefDraft, setBriefDraft] = useState<ProjectBrief>(initialBrief);
  const [decisionDrafts, setDecisionDrafts] = useState<Record<string, string>>({});
  const [activeView, setActiveView] = useState<ActiveView>('review');
  const [highlightedSegmentId, setHighlightedSegmentId] = useState<string | null>(null);
  const [scorecard, setScorecard] = useState<MeetingScorecard | null>(null);
  const [askInput, setAskInput] = useState('');
  const [askHistory, setAskHistory] = useState<AskMeetingResponse[]>([]);
  const [followUp, setFollowUp] = useState<FollowUpDraft | null>(null);
  const [followUpTab, setFollowUpTab] = useState<FollowUpTab>('email');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${apiBaseValue(apiBase)}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(displayError(body, `Request failed (${response.status})`));
    return body as T;
  }

  async function refreshHealth() {
    try {
      const result = await request<Health>('/health');
      setHealth(result);
      setError((current) => (current.includes('connect to the BriefReady API') ? '' : current));
      return result;
    } catch {
      setHealth(null);
      setError('Cannot connect to the BriefReady API. Start the backend and check the API address in settings.');
      return null;
    }
  }

  async function refreshIntelligence(sessionId: string) {
    try {
      const res = await request<{ scorecard: MeetingScorecard }>(`/sessions/${encodeURIComponent(sessionId)}/intelligence`);
      setScorecard(res.scorecard);
    } catch {
      // Non-fatal
    }
  }

  async function loadSessionsMemory(query = memoryQuery) {
    try {
      const suffix = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
      const res = await request<{ sessions: Session[] }>(`/sessions${suffix}`);
      setSessionsHistory(res.sessions);
    } catch {
      // Non-fatal when offline
    }
  }

  useEffect(() => {
    void refreshHealth();
    void loadSessionsMemory('');
    const savedId = localStorage.getItem(SESSION_STORAGE_KEY);
    if (savedId) {
      void request<{ session: Session }>(`/sessions/${encodeURIComponent(savedId)}`)
        .then(({ session: restored }) => {
          setSession(restored);
          setBriefDraft(restored.brief);
          setDecisionDrafts(Object.fromEntries(restored.proposedDecisions.map((d) => [d.id, d.value])));
          setProjectName(restored.brief.projectName);
          void refreshIntelligence(restored.id);
        })
        .catch(() => localStorage.removeItem(SESSION_STORAGE_KEY));
    }
  }, []);

  useEffect(() => {
    if (session) {
      setBriefDraft(session.brief);
      setDecisionDrafts((drafts) => ({
        ...Object.fromEntries(session.proposedDecisions.map((d) => [d.id, d.value])),
        ...drafts,
      }));
      localStorage.setItem(SESSION_STORAGE_KEY, session.id);
      void refreshIntelligence(session.id);
    }
  }, [session]);

  async function analyzeRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requestText.trim()) return;
    setBusy('analyze');
    setError('');
    setNotice('');
    try {
      let activeSession = session;
      if (!activeSession) {
        const vocabularyHints = vocabInput
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean);
        const created = await request<{ session: Session }>('/sessions', {
          method: 'POST',
          body: JSON.stringify({
            sourceType: 'pasted_request',
            projectName: projectName.trim() || undefined,
            language,
            vocabularyHints,
          }),
        });
        activeSession = created.session;
        setSession(activeSession);
      }
      const result = await request<{ session: Session }>(`/sessions/${activeSession.id}/analyze-text`, {
        method: 'POST',
        body: JSON.stringify({ text: requestText.trim(), speaker: speakerInput.trim() || 'Client' }),
      });
      setSession(result.session);
      setRequestText('');
      setActiveView('review');
      void loadSessionsMemory();
      setNotice('Request analyzed with source evidence verification.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to analyze this request.');
    } finally {
      setBusy('');
    }
  }

  async function updateDecision(decision: Decision, action: 'approve' | 'reject') {
    setBusy(`${action}-${decision.id}`);
    setError('');
    setNotice('');
    try {
      const draftValue = decisionDrafts[decision.id]?.trim() || decision.value;
      const response = await request<{ session: Session }>(
        `/sessions/${session?.id}/decisions/${decision.id}/${action}`,
        {
          method: 'POST',
          body: JSON.stringify(action === 'approve' ? { resolvedValue: draftValue } : {}),
        }
      );
      setSession(response.session);
      setNotice(action === 'approve' ? 'Decision approved and added to the project brief.' : 'Suggestion rejected.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update this decision.');
    } finally {
      setBusy('');
    }
  }

  async function toggleActionItem(item: ActionItem) {
    if (!session) return;
    const nextStatus =
      item.status === 'pending' ? 'in_progress' : item.status === 'in_progress' ? 'completed' : 'pending';
    setBusy(`action-${item.id}`);
    try {
      const res = await request<{ session: Session }>(
        `/sessions/${session.id}/action-items/${item.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setSession(res.session);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update action item.');
    } finally {
      setBusy('');
    }
  }

  async function handleAskMeeting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !askInput.trim()) return;
    setBusy('ask');
    setError('');
    try {
      const result = await request<AskMeetingResponse>(`/sessions/${session.id}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question: askInput.trim() }),
      });
      setAskHistory((prev) => [result, ...prev]);
      setAskInput('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to query the meeting.');
    } finally {
      setBusy('');
    }
  }

  async function handleGenerateFollowUp() {
    if (!session) return;
    setBusy('follow-up');
    setError('');
    try {
      const result = await request<FollowUpDraft>(`/sessions/${session.id}/follow-up`, {
        method: 'POST',
      });
      setFollowUp(result);
      setNotice('Follow-up pack generated from verified session data.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to generate follow-up.');
    } finally {
      setBusy('');
    }
  }

  async function handleExportMarkdown() {
    if (!session) return;
    setBusy('export');
    try {
      const { markdown } = await request<{ markdown: string }>(
        `/sessions/${session.id}/export/markdown`
      );
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${(session.brief.projectName || 'briefready').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
      link.click();
      URL.revokeObjectURL(url);
      setNotice('Markdown brief exported with source evidence.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Export failed.');
    } finally {
      setBusy('');
    }
  }

  async function handleCopyBrief() {
    if (!session) return;
    try {
      const { markdown } = await request<{ markdown: string }>(
        `/sessions/${session.id}/export/markdown`
      );
      await navigator.clipboard.writeText(markdown);
      setNotice('Brief copied to clipboard as Markdown.');
    } catch {
      setError('Could not copy to clipboard.');
    }
  }

  async function saveBrief(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy('save-brief');
    setError('');
    setNotice('');
    const payload = {
      ...briefDraft,
      integrations: splitLines(briefDraft.integrations),
      confirmedDeliverables: splitLines(briefDraft.confirmedDeliverables),
      notes: splitLines(briefDraft.notes),
    };
    try {
      const response = await request<{ session: Session }>(`/sessions/${session.id}/brief`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setSession(response.session);
      setNotice('Project brief saved.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save the brief.');
    } finally {
      setBusy('');
    }
  }

  async function retryAnalysis() {
    if (!session) return;
    setBusy('retry');
    setError('');
    try {
      const response = await request<{ session: Session }>(`/sessions/${session.id}/questions/generate`, {
        method: 'POST',
      });
      setSession(response.session);
      setNotice('Analysis refreshed.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to retry analysis.');
    } finally {
      setBusy('');
    }
  }

  function jumpToTranscript(segmentId?: string | null) {
    if (!segmentId) return;
    setActiveView('review');
    setHighlightedSegmentId(segmentId);
    setTimeout(() => {
      document.getElementById(`seg-${segmentId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }

  function startNewRequest() {
    setSession(null);
    setRequestText('');
    setProjectName('');
    setBriefDraft(initialBrief);
    setDecisionDrafts({});
    setScorecard(null);
    setAskHistory([]);
    setFollowUp(null);
    setHighlightedSegmentId(null);
    setActiveView('review');
    setNotice('');
    setError('');
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }

  const openQuestions = session?.questions.filter((q) => q.status === 'open') ?? [];
  const pendingDecisions =
    session?.proposedDecisions.filter(
      (d) => d.status === 'pending_approval' || d.status === 'unresolved'
    ) ?? [];
  const openFields = session?.openScopeDecisions.filter((i) => i.status !== 'resolved') ?? [];
  const actionItems = session?.actionItems ?? [];
  const timeline = session?.timeline ?? [];
  const intelligence = session?.intelligence;
  const approvedCount = session?.proposedDecisions.filter((d) => d.status === 'approved').length ?? 0;

  const viewTitles: Record<ActiveView, { crumb: string; h1: string; sub: string }> = {
    review: {
      crumb: 'Scope & Copilot',
      h1: 'Make the brief clear.',
      sub: 'Live AI copilot, source evidence verification, and human-approved scope.',
    },
    actions: {
      crumb: 'Action Items',
      h1: 'Evidence-linked actions.',
      sub: 'Track owners, deadlines, and jump directly to supporting transcript quotes.',
    },
    intelligence: {
      crumb: 'Timeline & Scorecard',
      h1: 'Meeting intelligence.',
      sub: 'Interactive chronological timeline and measurable meeting indicators.',
    },
    copilot: {
      crumb: 'Ask & Follow-Up',
      h1: 'Ask your meeting.',
      sub: 'Transcript-grounded Q&A and editable client follow-up drafts.',
    },
    brief: {
      crumb: 'Project Brief',
      h1: 'A brief worth signing.',
      sub: 'Human-approved scope ready to export as Markdown or PDF.',
    },
    memory: {
      crumb: 'Meeting Memory',
      h1: 'Search past sessions.',
      sub: 'Revisit decisions, action items, and transcripts across meetings.',
    },
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home" onClick={(e) => e.preventDefault()} aria-label="BriefReady home">
          <span className="brand-mark"><Layers3 size={19} strokeWidth={2.2} /></span>
          <span>briefready<span className="brand-period">.</span></span>
        </a>
        <div className="workspace-switcher">
          <span className="workspace-avatar">E</span>
          <span className="workspace-copy"><b>Epoch Studio</b><small>Meeting intelligence</small></span>
          <ChevronDown size={15} />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="main-nav" aria-label="Workspace">
          <button className={`nav-item ${activeView === 'review' ? 'active' : ''}`} onClick={() => setActiveView('review')}>
            <MessageSquareText size={17} /> <span>Scope & copilot</span>
            {openQuestions.length > 0 && <span className="nav-count">{openQuestions.length}</span>}
          </button>
          <button className={`nav-item ${activeView === 'actions' ? 'active' : ''}`} onClick={() => setActiveView('actions')}>
            <ListTodo size={17} /> <span>Action items</span>
            {actionItems.length > 0 && <span className="nav-count">{actionItems.length}</span>}
          </button>
          <button className={`nav-item ${activeView === 'intelligence' ? 'active' : ''}`} onClick={() => setActiveView('intelligence')}>
            <BarChart3 size={17} /> <span>Timeline & score</span>
          </button>
          <button className={`nav-item ${activeView === 'copilot' ? 'active' : ''}`} onClick={() => setActiveView('copilot')}>
            <Bot size={17} /> <span>Ask & follow-up</span>
          </button>
          <button className={`nav-item ${activeView === 'brief' ? 'active' : ''}`} onClick={() => setActiveView('brief')}>
            <FileText size={17} /> <span>Project brief</span>
          </button>
          <button className={`nav-item ${activeView === 'memory' ? 'active' : ''}`} onClick={() => { setActiveView('memory'); void loadSessionsMemory(); }}>
            <History size={17} /> <span>Meeting memory</span>
          </button>
          <button className="nav-item" onClick={() => setSettingsOpen((open) => !open)}>
            <Settings2 size={17} /> <span>Connection</span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-note">
            <ShieldCheck size={16} />
            <span>Human-approved scope<br /><small>AI suggestions never auto-confirm.</small></span>
          </div>
          <div className="profile-row">
            <span className="profile-avatar">EZ</span>
            <span><b>Epoch Zero</b><small>Hackathon workspace</small></span>
            <MoreHorizontal size={17} />
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="crumb-slash">/</span>
            <b>{viewTitles[activeView].crumb}</b>
          </div>
          <div className="top-actions">
            <button className="connection" onClick={() => setSettingsOpen((o) => !o)} aria-label="Configure API connection">
              <span className={`connection-dot ${health ? 'online' : ''}`} />
              <span>{health ? `API connected · ${health.sttProvider}` : 'API offline'}</span>
            </button>
            <button className="icon-button" onClick={() => void refreshHealth()} title="Check connection" aria-label="Check connection">
              <RefreshCw size={16} />
            </button>
            <button className="new-button" onClick={startNewRequest}>
              <Plus size={16} /> <span>New session</span>
            </button>
          </div>
        </header>

        {settingsOpen && (
          <section className="settings-panel" aria-label="Connection settings">
            <div>
              <b>Backend connection</b>
              <small>API credentials remain strictly on the backend.</small>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                localStorage.setItem(API_STORAGE_KEY, apiBaseValue(apiBase));
                setSettingsOpen(false);
                void refreshHealth();
              }}
            >
              <input aria-label="Backend API URL" value={apiBase} onChange={(e) => setApiBase(e.target.value)} />
              <button className="button-dark" type="submit">Save address</button>
            </form>
          </section>
        )}

        <div className="content-wrap">
          <div className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> BRIEFREADY LIVE</div>
              <h1>{viewTitles[activeView].h1}</h1>
              <p>{viewTitles[activeView].sub}</p>
            </div>
            {session && (
              <div className="session-chip">
                <span className="session-chip-dot" />
                <span>{session.sourceType === 'live_meet' ? 'LIVE MEET' : 'REVIEW'}</span>
                <span className="session-short">{session.id.slice(0, 8)}</span>
              </div>
            )}
          </div>

          {error && (
            <div className="alert error-alert" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
              <button aria-label="Dismiss error" onClick={() => setError('')}><X size={16} /></button>
            </div>
          )}
          {notice && (
            <div className="alert notice-alert" role="status">
              <CheckCircle2 size={18} />
              <span>{notice}</span>
              <button aria-label="Dismiss notice" onClick={() => setNotice('')}><X size={16} /></button>
            </div>
          )}

          {activeView === 'review' && (
            <div className="review-layout">
              <section className="request-column">
                <div className="section-title-row">
                  <div><span className="section-index">01</span><h2>Client input</h2></div>
                  <span className="quiet-label">TRANSCRIPT OR REQUEST</span>
                </div>
                <form className="request-form" onSubmit={analyzeRequest}>
                  {!session && (
                    <>
                      <label className="field-label" htmlFor="project-name">Project name <span>OPTIONAL</span></label>
                      <input id="project-name" className="text-input project-input" placeholder="e.g. Northstar studio website" value={projectName} onChange={(e) => setProjectName(e.target.value)} />
                      <div className="inline-controls-grid">
                        <div>
                          <label className="field-label" htmlFor="lang-select">Language</label>
                          <select id="lang-select" className="text-input select-input" value={language} onChange={(e) => setLanguage(e.target.value)}>
                            <option value="en-US">English (US)</option>
                            <option value="en-GB">English (UK)</option>
                            <option value="multi">Multilingual (Auto)</option>
                            <option value="hi">Hindi</option>
                            <option value="es">Spanish</option>
                            <option value="fr">French</option>
                          </select>
                        </div>
                        <div>
                          <label className="field-label" htmlFor="vocab-input">Key terms</label>
                          <input id="vocab-input" className="text-input" placeholder="Deepgram, Stripe, React" value={vocabInput} onChange={(e) => setVocabInput(e.target.value)} />
                        </div>
                      </div>
                    </>
                  )}
                  {session && (
                    <div className="speaker-row">
                      <label className="field-label" htmlFor="speaker-input">Speaker</label>
                      <input id="speaker-input" className="text-input" value={speakerInput} onChange={(e) => setSpeakerInput(e.target.value)} />
                    </div>
                  )}
                  <label className="field-label request-label" htmlFor="request-text">
                    {session ? 'Add transcript turn or follow-up message' : 'Paste the client’s words'}
                    <span>{requestText.length.toLocaleString()} / 20,000</span>
                  </label>
                  <textarea id="request-text" maxLength={20000} value={requestText} onChange={(e) => setRequestText(e.target.value)} placeholder="Paste an email, message, or discovery-call transcript…" />
                  {!session && (
                    <button className="sample-link" type="button" onClick={() => setRequestText(SAMPLE_REQUEST)}>
                      <Sparkles size={14} /> Try a sample request
                    </button>
                  )}
                  <div className="request-form-footer">
                    <span><ShieldCheck size={14} /> Credentials stay on the backend</span>
                    <button className="button-primary" type="submit" disabled={!requestText.trim() || Boolean(busy)}>
                      {busy === 'analyze' ? <LoaderCircle className="spin" size={16} /> : <Sparkles size={16} />}
                      {busy === 'analyze' ? 'Analyzing…' : session ? 'Analyze turn' : 'Analyze request'}
                      {busy !== 'analyze' && <ArrowRight size={15} />}
                    </button>
                  </div>
                </form>

                {session && (
                  <div className="transcript-block">
                    <div className="section-title-row transcript-title">
                      <div><span className="section-index">02</span><h2>Source transcript</h2></div>
                      <span className="segment-count">{session.transcriptSegments.length} segments</span>
                    </div>
                    {session.transcriptSegments.length ? (
                      <div className="transcript-list">
                        {[...session.transcriptSegments]
                          .sort((a, b) => a.sequence - b.sequence)
                          .map((segment) => (
                            <article
                              id={`seg-${segment.id}`}
                              className={`transcript-segment ${highlightedSegmentId === segment.id ? 'highlighted' : ''}`}
                              key={segment.id}
                            >
                              <div className="segment-meta">
                                <span className="speaker-dot" />
                                <span>{segment.speaker}</span>
                                {typeof segment.confidence === 'number' && segment.confidence < 0.75 && (
                                  <span className="confidence-warn">Low confidence ({Math.round(segment.confidence * 100)}%)</span>
                                )}
                                <time>{formatTime(segment.receivedAt)}</time>
                              </div>
                              <p>{segment.text}</p>
                            </article>
                          ))}
                      </div>
                    ) : (
                      <div className="empty-inline"><MessageSquareText size={17} /><span>Transcript segments will appear here.</span></div>
                    )}
                  </div>
                )}
              </section>

              <section className="findings-column">
                {!session ? (
                  <div className="empty-analysis">
                    <div className="empty-art"><span className="art-sheet sheet-back" /><span className="art-sheet sheet-front"><span /><span /><span /></span><span className="art-spark"><Sparkles size={19} /></span></div>
                    <div className="empty-kicker">LIVE MEETING COPILOT</div>
                    <h2>Clarity starts<br />with one good question.</h2>
                    <p>Submit a client request or connect the Google Meet extension to surface verified decisions, action items, and questions.</p>
                    <div className="empty-rule"><span /><small>NO ASSUMPTIONS. JUST VERIFIED EVIDENCE.</small><span /></div>
                  </div>
                ) : (
                  <>
                    {intelligence?.executiveSummary && (
                      <div className="copilot-summary-card">
                        <div className="copilot-summary-head">
                          <span><Sparkles size={14} /> LIVE EXECUTIVE SUMMARY</span>
                          {intelligence.topics.length > 0 && (
                            <div className="topic-pills">
                              {intelligence.topics.slice(0, 4).map((t) => (
                                <span className="topic-pill" key={t}>{t}</span>
                              ))}
                            </div>
                          )}
                        </div>
                        <p>{intelligence.executiveSummary}</p>
                      </div>
                    )}

                    <div className="findings-header">
                      <div className="section-title-row">
                        <div><span className="section-index">03</span><h2>Scope signals</h2></div>
                        <button className="icon-button subtle" onClick={() => void retryAnalysis()} title="Retry analysis" aria-label="Retry analysis" disabled={Boolean(busy)}>
                          <RotateCcw className={busy === 'retry' ? 'spin' : ''} size={16} />
                        </button>
                      </div>
                      <div className="signal-summary">
                        <div className="signal-number">{openQuestions.length.toString().padStart(2, '0')}</div>
                        <div><b>open questions</b><small>{pendingDecisions.length} decisions pending · {actionItems.length} action items</small></div>
                        <ArrowDownRight size={20} />
                      </div>
                    </div>

                    {openQuestions.length > 0 ? (
                      <div className="question-list">
                        {[...openQuestions]
                          .sort((a, b) => priorityOrder(a.priority) - priorityOrder(b.priority))
                          .map((question, index) => (
                            <article className="question-item" key={question.id}>
                              <div className="question-number">{String(index + 1).padStart(2, '0')}</div>
                              <div className="question-body">
                                <div className="question-meta">
                                  <span className={`priority-tag ${question.priority}`}>{question.priority} priority</span>
                                  <span>{fieldLabels[question.relatedField]}</span>
                                </div>
                                <h3>{question.question}</h3>
                                {question.evidence && (
                                  <EvidenceQuote evidence={question.evidence} onJump={jumpToTranscript} />
                                )}
                              </div>
                              <CircleHelp className="question-icon" size={17} />
                            </article>
                          ))}
                      </div>
                    ) : (
                      <div className="empty-inline questions-empty">
                        <CheckCircle2 size={18} /><span>No open questions right now.</span>
                      </div>
                    )}

                    {pendingDecisions.length > 0 && (
                      <div className="decision-section">
                        <div className="decision-heading">
                          <div><span className="section-index">04</span><h2>Proposed decisions</h2></div>
                          <span className="pending-count">{pendingDecisions.length} PENDING</span>
                        </div>
                        <div className="decision-list">
                          {pendingDecisions.map((decision) => (
                            <article className={`decision-card ${decision.status === 'unresolved' ? 'unresolved' : ''}`} key={decision.id}>
                              <div className="decision-card-top">
                                <span className="decision-icon"><FileCheck2 size={16} /></span>
                                <span className="decision-field">{fieldLabels[decision.field]}</span>
                                <span className={`decision-state ${decision.status}`}>
                                  {decision.status === 'unresolved' ? 'Needs resolution' : 'Review suggestion'}
                                </span>
                              </div>
                              {decision.conflictReason && (
                                <p className="conflict-note"><AlertCircle size={14} />{decision.conflictReason}</p>
                              )}
                              <input
                                aria-label={`Edit proposed ${fieldLabels[decision.field]}`}
                                className="decision-input"
                                value={decisionDrafts[decision.id] ?? decision.value}
                                onChange={(e) => setDecisionDrafts((d) => ({ ...d, [decision.id]: e.target.value }))}
                              />
                              <EvidenceQuote evidence={decision.evidence} onJump={jumpToTranscript} />
                              <div className="decision-actions">
                                <button className="reject-button" onClick={() => void updateDecision(decision, 'reject')} disabled={Boolean(busy)}>
                                  <X size={15} /> Reject
                                </button>
                                <button className="approve-button" onClick={() => void updateDecision(decision, 'approve')} disabled={Boolean(busy)}>
                                  <Check size={15} /> Approve & add to brief
                                </button>
                              </div>
                            </article>
                          ))}
                        </div>
                      </div>
                    )}

                    {intelligence && intelligence.risksAndBlockers.length > 0 && (
                      <div className="open-fields-block">
                        <div className="decision-heading">
                          <div><span className="section-index">05</span><h2>Risks & blockers</h2></div>
                          <span className="pending-count">{intelligence.risksAndBlockers.length} FLAGGED</span>
                        </div>
                        <div className="open-field-list">
                          {intelligence.risksAndBlockers.map((risk) => (
                            <div className="open-field" key={risk.id}>
                              <AlertTriangle size={15} className="risk-icon" />
                              <span>
                                <b>{risk.description}</b>
                                <small>"{risk.evidence.quote}"</small>
                              </span>
                              <button className="jump-chip" type="button" onClick={() => jumpToTranscript(risk.evidence.transcriptSegmentId)}>Jump</button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="open-fields-block">
                      <div className="decision-heading">
                        <div><span className="section-index">06</span><h2>Still to clarify</h2></div>
                        <span className="pending-count">{openFields.length} OPEN</span>
                      </div>
                      {openFields.length ? (
                        <div className="open-field-list">
                          {openFields.map((item, idx) => (
                            <div className="open-field" key={`${item.field}-${idx}`}>
                              <span className={`field-status ${item.status}`} />
                              <span><b>{item.label}</b><small>{item.reason}</small></span>
                              <ArrowRight size={14} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="empty-inline"><CheckCircle2 size={17} /><span>Every tracked scope field is resolved.</span></div>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          )}

          {activeView === 'actions' && (
            <section className="panel-page">
              {!session ? (
                <div className="brief-empty">
                  <ListTodo size={25} />
                  <h2>No active session</h2>
                  <p>Analyze a request or start a Meet session to extract evidence-linked action items.</p>
                  <button className="button-primary" onClick={() => setActiveView('review')}>Go to scope review <ArrowRight size={15} /></button>
                </div>
              ) : actionItems.length === 0 ? (
                <div className="brief-empty">
                  <ClipboardCheck size={25} />
                  <h2>No action items extracted yet</h2>
                  <p>Action items appear automatically when concrete tasks are stated in the transcript.</p>
                </div>
              ) : (
                <div className="action-grid">
                  {actionItems.map((item) => (
                    <article className={`action-card ${item.status}`} key={item.id}>
                      <div className="action-card-top">
                        <button className="status-pill" onClick={() => void toggleActionItem(item)} disabled={busy === `action-${item.id}`}>
                          {item.status === 'completed' ? <CheckCircle2 size={14} /> : <CalendarClock size={14} />}
                          <span>{item.status.replace('_', ' ')}</span>
                        </button>
                        <span className={`priority-tag ${item.priority}`}>{item.priority}</span>
                        <span className={`evidence-badge ${item.evidenceStatus}`}>{item.evidenceStatus}</span>
                      </div>
                      <h3>{item.description}</h3>
                      <div className="action-meta">
                        <span><b>Owner:</b> {item.owner}</span>
                        <span><b>Deadline:</b> {item.deadline}</span>
                      </div>
                      <EvidenceQuote evidence={item.evidence} onJump={jumpToTranscript} />
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeView === 'intelligence' && (
            <section className="panel-page">
              {!session ? (
                <div className="brief-empty">
                  <BarChart3 size={25} />
                  <h2>No meeting intelligence yet</h2>
                  <p>Start a review session to view the interactive timeline and scorecard.</p>
                </div>
              ) : (
                <div className="intel-layout">
                  <div className="intel-card">
                    <div className="decision-heading">
                      <div><span className="section-index">01</span><h2>Meeting Intelligence Scorecard</h2></div>
                      <span className="pending-count">MEASURED</span>
                    </div>
                    {scorecard && (
                      <>
                        <div className="score-grid">
                          <div className="score-tile"><strong>{scorecard.actionItemCompletionPct}%</strong><span>Action completion</span><small>{scorecard.actionItemsCompleted}/{scorecard.actionItemsTotal} done · {scorecard.actionItemsUnassigned} unassigned</small></div>
                          <div className="score-tile"><strong>{scorecard.decisionsApproved}/{scorecard.decisionsCaptured}</strong><span>Decisions approved</span><small>{scorecard.decisionsPendingOrUnresolved} pending/unresolved</small></div>
                          <div className="score-tile"><strong>{scorecard.unresolvedQuestions}</strong><span>Open questions</span><small>{scorecard.totalQuestions} total surfaced</small></div>
                          <div className="score-tile"><strong>{scorecard.verifiedEvidenceRatePct}%</strong><span>Evidence verified</span><small>Grounded in finalized transcript</small></div>
                        </div>
                        {scorecard.speakerDistribution.length > 0 && (
                          <div className="speaker-dist">
                            <h4>Participation distribution</h4>
                            {scorecard.speakerDistribution.map((sp) => (
                              <div className="speaker-bar-row" key={sp.speaker}>
                                <span>{sp.speaker} ({sp.segments})</span>
                                <div className="bar-track"><div className="bar-fill" style={{ width: `${sp.sharePct}%` }} /></div>
                                <span>{sp.sharePct}%</span>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="formula-note">
                          <b>How scores are calculated:</b>
                          <small>Completion: {scorecard.formulas.actionItemCompletionPct} · Evidence: {scorecard.formulas.verifiedEvidenceRatePct}</small>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="intel-card">
                    <div className="decision-heading">
                      <div><span className="section-index">02</span><h2>Smart Meeting Timeline</h2></div>
                      <span className="pending-count">{timeline.length} EVENTS</span>
                    </div>
                    {timeline.length === 0 ? (
                      <div className="empty-inline"><span>Timeline events appear as transcript segments arrive.</span></div>
                    ) : (
                      <div className="timeline-list">
                        {timeline.map((ev) => (
                          <button
                            type="button"
                            className="timeline-item"
                            key={ev.id}
                            onClick={() => jumpToTranscript(ev.transcriptSegmentId)}
                          >
                            <span className={`timeline-dot ${ev.type}`} />
                            <div className="timeline-body">
                              <div className="timeline-top">
                                <span className="timeline-type">{ev.type.replace('_', ' ')}</span>
                                <time>{formatTime(ev.timestamp)}</time>
                              </div>
                              <b>{ev.title}</b>
                              <small>{ev.detail}</small>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {activeView === 'copilot' && (
            <section className="panel-page">
              {!session ? (
                <div className="brief-empty">
                  <Bot size={25} />
                  <h2>No active session</h2>
                  <p>Analyze a request first to ask grounded questions or generate follow-ups.</p>
                </div>
              ) : (
                <div className="intel-layout">
                  <div className="intel-card">
                    <div className="decision-heading">
                      <div><span className="section-index">01</span><h2>Ask Your Meeting</h2></div>
                      <span className="pending-count">TRANSCRIPT-GROUNDED</span>
                    </div>
                    <div className="chip-row">
                      {ASK_SUGGESTIONS.map((s) => (
                        <button key={s} type="button" className="prompt-chip" onClick={() => setAskInput(s)}>{s}</button>
                      ))}
                    </div>
                    <form className="ask-form" onSubmit={handleAskMeeting}>
                      <input
                        className="text-input"
                        placeholder="Ask about deadlines, owners, or decisions…"
                        value={askInput}
                        onChange={(e) => setAskInput(e.target.value)}
                      />
                      <button className="button-primary" type="submit" disabled={!askInput.trim() || busy === 'ask'}>
                        {busy === 'ask' ? <LoaderCircle className="spin" size={15} /> : <Send size={15} />} Ask
                      </button>
                    </form>
                    <div className="ask-results">
                      {askHistory.map((item, idx) => (
                        <article className="ask-answer" key={idx}>
                          <div className="ask-q"><b>Q:</b> {item.question}</div>
                          <p>{item.answer}</p>
                          <span className={`evidence-badge ${item.grounded ? 'verified' : 'unverified'}`}>
                            {item.grounded ? 'Grounded in transcript' : 'Not found in transcript'}
                          </span>
                          {item.evidence.map((ev, i) => (
                            <EvidenceQuote key={i} evidence={ev} onJump={jumpToTranscript} />
                          ))}
                        </article>
                      ))}
                    </div>
                  </div>

                  <div className="intel-card">
                    <div className="decision-heading">
                      <div><span className="section-index">02</span><h2>Smart Follow-Up Generator</h2></div>
                      <button className="button-dark" type="button" onClick={() => void handleGenerateFollowUp()} disabled={busy === 'follow-up'}>
                        {busy === 'follow-up' ? <LoaderCircle className="spin" size={14} /> : <Mail size={14} />} Generate follow-up
                      </button>
                    </div>
                    {!followUp ? (
                      <div className="empty-inline"><span>Click Generate follow-up to draft an editable email, recap, task list, and agenda.</span></div>
                    ) : (
                      <>
                        <div className="tab-row">
                          {(['email', 'recap', 'tasks', 'agenda'] as FollowUpTab[]).map((tab) => (
                            <button key={tab} type="button" className={`tab-btn ${followUpTab === tab ? 'active' : ''}`} onClick={() => setFollowUpTab(tab)}>
                              {tab.toUpperCase()}
                            </button>
                          ))}
                        </div>
                        <textarea
                          className="followup-editor"
                          rows={12}
                          value={
                            followUpTab === 'email'
                              ? followUp.followUpEmail
                              : followUpTab === 'recap'
                              ? followUp.meetingRecap
                              : followUpTab === 'tasks'
                              ? followUp.taskListMarkdown
                              : followUp.nextMeetingAgenda
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            setFollowUp((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    ...(followUpTab === 'email'
                                      ? { followUpEmail: val }
                                      : followUpTab === 'recap'
                                      ? { meetingRecap: val }
                                      : followUpTab === 'tasks'
                                      ? { taskListMarkdown: val }
                                      : { nextMeetingAgenda: val }),
                                  }
                                : null
                            );
                          }}
                        />
                        <div className="export-row">
                          <button
                            type="button"
                            className="button-primary"
                            onClick={() => {
                              const content =
                                followUpTab === 'email'
                                  ? followUp.followUpEmail
                                  : followUpTab === 'recap'
                                  ? followUp.meetingRecap
                                  : followUpTab === 'tasks'
                                  ? followUp.taskListMarkdown
                                  : followUp.nextMeetingAgenda;
                              void navigator.clipboard.writeText(content);
                              setNotice('Copied draft to clipboard.');
                            }}
                          >
                            <Copy size={14} /> Copy draft
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {activeView === 'brief' && (
            <section className="brief-page">
              {!session ? (
                <div className="brief-empty">
                  <FileText size={25} />
                  <h2>No brief yet</h2>
                  <p>Analyze a client request first. Approved decisions and your own edits will collect here.</p>
                  <button className="button-primary" onClick={() => setActiveView('review')}>Start a review <ArrowRight size={15} /></button>
                </div>
              ) : (
                <>
                  <div className="brief-topline">
                    <div>
                      <div className="eyebrow"><span className="eyebrow-line" /> WORKING DOCUMENT</div>
                      <h2>{briefDraft.projectName || 'Untitled project'}</h2>
                      <p>Updated {session.brief.updatedAt ? formatDate(session.brief.updatedAt) : 'just now'} · {approvedCount} approved</p>
                    </div>
                    <div className="export-row">
                      <button type="button" className="icon-button" onClick={() => void handleCopyBrief()} title="Copy Markdown"><Copy size={15} /></button>
                      <button type="button" className="icon-button" onClick={() => void handleExportMarkdown()} title="Download Markdown"><Download size={15} /></button>
                      <button type="button" className="icon-button" onClick={() => window.print()} title="Print / Save PDF"><Printer size={15} /></button>
                      <div className="approval-stamp"><CheckCheck size={17} /><span>HUMAN<br />APPROVED</span></div>
                    </div>
                  </div>
                  <form className="brief-form" onSubmit={saveBrief}>
                    <div className="brief-section-label"><span>PROJECT OVERVIEW</span><span>EDITABLE</span></div>
                    <div className="brief-grid">
                      <BriefField label="Project name" value={briefDraft.projectName} onChange={(v) => setBriefDraft({ ...briefDraft, projectName: v })} />
                      <BriefField label="Summary" value={briefDraft.summary} onChange={(v) => setBriefDraft({ ...briefDraft, summary: v })} multiline />
                    </div>
                    <div className="brief-section-label scope-label"><span>CONFIRMED SCOPE</span><span>APPROVED DECISIONS ONLY</span></div>
                    <div className="brief-grid two-col">
                      <BriefField label="Launch date" value={briefDraft.deadline ?? ''} onChange={(v) => setBriefDraft({ ...briefDraft, deadline: v || null })} />
                      <BriefField label="Content owner" value={briefDraft.contentOwner ?? ''} onChange={(v) => setBriefDraft({ ...briefDraft, contentOwner: v || null })} />
                      <BriefField label="Pages & content" value={briefDraft.pages ?? ''} onChange={(v) => setBriefDraft({ ...briefDraft, pages: v || null })} />
                      <BriefField label="Budget" value={briefDraft.budget ?? ''} onChange={(v) => setBriefDraft({ ...briefDraft, budget: v || null })} />
                      <BriefField label="Technology" value={briefDraft.techStack ?? ''} onChange={(v) => setBriefDraft({ ...briefDraft, techStack: v || null })} />
                      <BriefField label="Design direction" value={briefDraft.designStyle ?? ''} onChange={(v) => setBriefDraft({ ...briefDraft, designStyle: v || null })} />
                      <BriefField label="Integrations" value={briefDraft.integrations.join('\n')} onChange={(v) => setBriefDraft({ ...briefDraft, integrations: v ? [v] : [] })} multiline />
                      <BriefField label="Target audience" value={briefDraft.targetAudience ?? ''} onChange={(v) => setBriefDraft({ ...briefDraft, targetAudience: v || null })} />
                    </div>
                    <div className="brief-section-label scope-label"><span>CONFIRMED DELIVERABLES</span><span>ONE ITEM PER LINE</span></div>
                    <BriefField label="Deliverables checklist" value={briefDraft.confirmedDeliverables.join('\n')} onChange={(v) => setBriefDraft({ ...briefDraft, confirmedDeliverables: v ? [v] : [] })} multiline />
                    <div className="brief-section-label scope-label"><span>OPEN DECISIONS & NOTES</span><span>ONE ITEM PER LINE</span></div>
                    <BriefField label="Notes" value={briefDraft.notes.join('\n')} onChange={(v) => setBriefDraft({ ...briefDraft, notes: v ? [v] : [] })} multiline />
                    <div className="brief-form-footer">
                      <span><ShieldCheck size={15} /> Only you can confirm project scope.</span>
                      <button type="submit" className="button-primary" disabled={Boolean(busy)}>
                        {busy === 'save-brief' ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />} Save brief
                      </button>
                    </div>
                  </form>
                </>
              )}
            </section>
          )}

          {activeView === 'memory' && (
            <section className="panel-page">
              <div className="memory-search-bar">
                <Search size={16} />
                <input
                  className="text-input"
                  placeholder="Search meetings, decisions, action items, or topics…"
                  value={memoryQuery}
                  onChange={(e) => {
                    setMemoryQuery(e.target.value);
                    void loadSessionsMemory(e.target.value);
                  }}
                />
              </div>
              {sessionsHistory.length === 0 ? (
                <div className="brief-empty">
                  <History size={25} />
                  <h2>No matching meetings</h2>
                  <p>Sessions created in this backend instance appear here for quick search and comparison.</p>
                </div>
              ) : (
                <div className="memory-grid">
                  {sessionsHistory.map((item) => (
                    <article className={`memory-card ${session?.id === item.id ? 'active' : ''}`} key={item.id}>
                      <div className="memory-card-top">
                        <span className="quiet-label">{item.sourceType.toUpperCase()}</span>
                        <time>{item.updatedAt ? formatDate(item.updatedAt) : ''}</time>
                      </div>
                      <h3>{item.brief.projectName || 'Untitled session'}</h3>
                      <p>{item.intelligence?.executiveSummary || `${item.transcriptSegments.length} transcript segments captured.`}</p>
                      <div className="memory-stats">
                        <span>{item.proposedDecisions.length} decisions</span>
                        <span>{item.actionItems?.length ?? 0} actions</span>
                      </div>
                      <button
                        type="button"
                        className="button-dark"
                        onClick={() => {
                          setSession(item);
                          setActiveView('review');
                        }}
                      >
                        Open session <ArrowRight size={14} />
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          <footer className="page-footer">
            <span>BRIEFREADY LIVE</span>
            <span>Clear scope. Verified evidence.</span>
            <a href="https://github.com/jayesh-durge/BriefReady" target="_blank" rel="noreferrer">
              Team Epoch Zero <ArrowRight size={12} />
            </a>
          </footer>
        </div>
      </main>
    </div>
  );
}

function EvidenceQuote({
  evidence,
  onJump,
}: {
  evidence: { quote: string; transcriptSegmentId?: string; timestamp?: string };
  onJump?: (segmentId?: string) => void;
}) {
  return (
    <blockquote className="evidence-quote">
      <span className="quote-mark">“</span>
      <span>{evidence.quote}</span>
      {evidence.transcriptSegmentId && onJump ? (
        <button
          type="button"
          className="evidence-source jump-btn"
          onClick={() => onJump(evidence.transcriptSegmentId)}
          title="Jump to transcript segment"
        >
          SOURCE ↗
        </button>
      ) : (
        <span className="evidence-source">SOURCE</span>
      )}
    </blockquote>
  );
}

function BriefField({
  label,
  value,
  onChange,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
}) {
  return (
    <label className={`brief-field ${multiline ? 'multiline' : ''}`}>
      <span>{label}</span>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={Math.min(5, Math.max(2, value.split('\n').length + 1))}
        />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

function splitLines(value: string[] | string): string[] {
  const text = Array.isArray(value) ? value.join('\n') : value;
  return text.split('\n').map((item) => item.trim()).filter(Boolean);
}

function priorityOrder(priority: Question['priority']): number {
  return priority === 'high' ? 0 : priority === 'medium' ? 1 : 2;
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'recently'
    : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export default App;
