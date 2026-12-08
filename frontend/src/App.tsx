import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  FileCheck2,
  FileText,
  Layers3,
  LoaderCircle,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';

type ScopeField = 'deadline' | 'deliverables' | 'pages' | 'content_owner' | 'budget' | 'tech_stack' | 'design_style' | 'integrations' | 'target_audience' | 'other';
type DecisionStatus = 'pending_approval' | 'approved' | 'rejected' | 'unresolved';

interface Evidence {
  quote: string;
  transcriptSegmentId?: string;
}

interface TranscriptSegment {
  id: string;
  sequence: number;
  speaker: string;
  text: string;
  isFinal: boolean;
  receivedAt: string;
}

interface Question {
  id: string;
  question: string;
  relatedField: ScopeField;
  priority: 'high' | 'medium' | 'low';
  evidence: Evidence | null;
  status: 'open' | 'resolved' | 'suppressed';
}

interface Decision {
  id: string;
  field: ScopeField;
  value: string;
  evidence: Evidence;
  status: DecisionStatus;
  conflictReason: string | null;
}

interface ProjectBrief {
  projectName: string;
  summary: string;
  deadline: string | null;
  contentOwner: string | null;
  pages: string | null;
  budget: string | null;
  techStack: string | null;
  designStyle: string | null;
  integrations: string[];
  targetAudience: string | null;
  confirmedDeliverables: string[];
  notes: string[];
  updatedAt: string;
}

interface Session {
  id: string;
  sourceType: 'live_meet' | 'pasted_request';
  status: string;
  transcriptSegments: TranscriptSegment[];
  questions: Question[];
  proposedDecisions: Decision[];
  openScopeDecisions: { field: ScopeField; label: string; status: string; reason: string }[];
  brief: ProjectBrief;
  lastError: string | null;
}

interface Health {
  status: string;
  hfConfigured: boolean;
  hfModel: string;
  sttProvider: string;
  sttConfigured: boolean;
}

const API_STORAGE_KEY = 'briefready.apiBase';
const SESSION_STORAGE_KEY = 'briefready.sessionId';
const SAMPLE_REQUEST = 'We need a polished website for our new wellness studio. It should feel modern and make it easy for people to learn about classes and book a spot. We are hoping to launch in early summer. We can provide some photos, but we are not sure who is writing the class descriptions yet. It would be great to include payments if that fits the budget.';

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
  projectName: '', summary: '', deadline: null, contentOwner: null, pages: null,
  budget: null, techStack: null, designStyle: null, integrations: [],
  targetAudience: null, confirmedDeliverables: [], notes: [], updatedAt: '',
};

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
  const [requestText, setRequestText] = useState('');
  const [projectName, setProjectName] = useState('');
  const [briefDraft, setBriefDraft] = useState<ProjectBrief>(initialBrief);
  const [decisionDrafts, setDecisionDrafts] = useState<Record<string, string>>({});
  const [activeView, setActiveView] = useState<'review' | 'brief'>('review');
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
      setError((current) => current.includes('connect to the BriefReady API') ? '' : current);
      return result;
    } catch {
      setHealth(null);
      setError('Cannot connect to the BriefReady API. Start the backend and check the API address in settings.');
      return null;
    }
  }

  useEffect(() => {
    void refreshHealth();
    const savedId = localStorage.getItem(SESSION_STORAGE_KEY);
    if (savedId) {
      void request<{ session: Session }>(`/sessions/${encodeURIComponent(savedId)}`)
        .then(({ session: restored }) => {
          setSession(restored);
          setBriefDraft(restored.brief);
          setDecisionDrafts(Object.fromEntries(restored.proposedDecisions.map((decision) => [decision.id, decision.value])));
          setProjectName(restored.brief.projectName);
        })
        .catch(() => localStorage.removeItem(SESSION_STORAGE_KEY));
    }
  }, []);

  useEffect(() => {
    if (session) {
      setBriefDraft(session.brief);
      setDecisionDrafts((drafts) => ({
        ...Object.fromEntries(session.proposedDecisions.map((decision) => [decision.id, decision.value])),
        ...drafts,
      }));
      localStorage.setItem(SESSION_STORAGE_KEY, session.id);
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
        const created = await request<{ session: Session }>('/sessions', {
          method: 'POST',
          body: JSON.stringify({ sourceType: 'pasted_request', projectName: projectName.trim() || undefined }),
        });
        activeSession = created.session;
        setSession(activeSession);
      }
      const result = await request<{ session: Session }>(`/sessions/${activeSession.id}/analyze-text`, {
        method: 'POST',
        body: JSON.stringify({ text: requestText.trim(), speaker: 'Client' }),
      });
      setSession(result.session);
      setActiveView('review');
      setNotice('Request analyzed. Review the evidence before approving any scope.');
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
      const response = await request<{ session: Session }>(`/sessions/${session?.id}/decisions/${decision.id}/${action}`, {
        method: 'POST',
        body: JSON.stringify(action === 'approve' ? { resolvedValue: draftValue } : {}),
      });
      setSession(response.session);
      setNotice(action === 'approve' ? 'Decision approved and added to the project brief.' : 'Suggestion rejected.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update this decision.');
    } finally {
      setBusy('');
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
      const response = await request<{ session: Session }>(`/sessions/${session.id}/questions/generate`, { method: 'POST' });
      setSession(response.session);
      setNotice('Analysis refreshed.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to retry analysis.');
    } finally {
      setBusy('');
    }
  }

  function startNewRequest() {
    setSession(null);
    setRequestText('');
    setProjectName('');
    setBriefDraft(initialBrief);
    setDecisionDrafts({});
    setActiveView('review');
    setNotice('');
    setError('');
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }

  const openQuestions = session?.questions.filter((question) => question.status === 'open') ?? [];
  const pendingDecisions = session?.proposedDecisions.filter((decision) => decision.status === 'pending_approval' || decision.status === 'unresolved') ?? [];
  const openFields = session?.openScopeDecisions.filter((item) => item.status !== 'resolved') ?? [];
  const approvedCount = session?.proposedDecisions.filter((decision) => decision.status === 'approved').length ?? 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home" onClick={(event) => event.preventDefault()} aria-label="BriefReady home">
          <span className="brand-mark"><Layers3 size={19} strokeWidth={2.2} /></span>
          <span>briefready<span className="brand-period">.</span></span>
        </a>
        <div className="workspace-switcher">
          <span className="workspace-avatar">E</span>
          <span className="workspace-copy"><b>Epoch Studio</b><small>Freelancer workspace</small></span>
          <ChevronDown size={15} />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="main-nav" aria-label="Workspace">
          <button className={`nav-item ${activeView === 'review' ? 'active' : ''}`} onClick={() => setActiveView('review')}>
            <MessageSquareText size={17} /> <span>Scope review</span>
            {openQuestions.length > 0 && <span className="nav-count">{openQuestions.length}</span>}
          </button>
          <button className={`nav-item ${activeView === 'brief' ? 'active' : ''}`} onClick={() => setActiveView('brief')}>
            <FileText size={17} /> <span>Project brief</span>
          </button>
          <button className="nav-item" onClick={() => setSettingsOpen((open) => !open)}>
            <Settings2 size={17} /> <span>Connection settings</span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-note"><ShieldCheck size={16} /><span>Human-approved scope<br /><small>AI suggestions never auto-confirm.</small></span></div>
          <div className="profile-row"><span className="profile-avatar">JD</span><span><b>Jayesh Durge</b><small>Project lead</small></span><MoreHorizontal size={17} /></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><b>{activeView === 'review' ? 'Scope review' : 'Project brief'}</b></div>
          <div className="top-actions">
            <button className="connection" onClick={() => setSettingsOpen((open) => !open)} aria-label="Configure API connection" title="Configure API connection">
              <span className={`connection-dot ${health ? 'online' : ''}`} />
              <span>{health ? 'API connected' : 'API offline'}</span>
            </button>
            <button className="icon-button" onClick={() => void refreshHealth()} title="Check connection" aria-label="Check connection"><RefreshCw size={16} /></button>
            <button className="new-button" onClick={startNewRequest}><Plus size={16} /> <span>New review</span></button>
          </div>
        </header>

        {settingsOpen && <section className="settings-panel" aria-label="Connection settings">
          <div><b>Backend connection</b><small>Use the backend API base URL.</small></div>
          <form onSubmit={(event) => { event.preventDefault(); localStorage.setItem(API_STORAGE_KEY, apiBaseValue(apiBase)); setSettingsOpen(false); void refreshHealth(); }}>
            <input aria-label="Backend API URL" value={apiBase} onChange={(event) => setApiBase(event.target.value)} />
            <button className="button-dark" type="submit">Save address</button>
          </form>
        </section>}

        <div className="content-wrap">
          <div className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> CLIENT DISCOVERY</div>
              <h1>{activeView === 'review' ? 'Make the brief clear.' : 'A brief worth signing.'}</h1>
              <p>{activeView === 'review' ? 'Turn a client request into decisions you can stand behind.' : 'Keep approved scope in one place, ready to share.'}</p>
            </div>
            {session && <div className="session-chip"><span className="session-chip-dot" /> ACTIVE REVIEW <span className="session-short">{session.id.slice(0, 8)}</span></div>}
          </div>

          {error && <div className="alert error-alert" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')}><X size={16} /></button></div>}
          {notice && <div className="alert notice-alert" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Dismiss notice" onClick={() => setNotice('')}><X size={16} /></button></div>}

          {activeView === 'review' ? (
            <div className="review-layout">
              <section className="request-column">
                <div className="section-title-row">
                  <div><span className="section-index">01</span><h2>Client request</h2></div>
                  <span className="quiet-label">PASTED MESSAGE</span>
                </div>
                <form className="request-form" onSubmit={analyzeRequest}>
                  {!session && <label className="field-label" htmlFor="project-name">Project name <span>OPTIONAL</span></label>}
                  {!session && <input id="project-name" className="text-input project-input" placeholder="e.g. Northstar studio website" value={projectName} onChange={(event) => setProjectName(event.target.value)} />}
                  <label className="field-label request-label" htmlFor="request-text">{session ? 'Add more client context' : 'Paste the client’s words'} <span>{requestText.length.toLocaleString()} / 20,000</span></label>
                  <textarea id="request-text" maxLength={20000} value={requestText} onChange={(event) => setRequestText(event.target.value)} placeholder="Paste an email, message, or discovery-call notes…" />
                  {!session && <button className="sample-link" type="button" onClick={() => setRequestText(SAMPLE_REQUEST)}><Sparkles size={14} /> Try a sample request</button>}
                  <div className="request-form-footer">
                    <span><ShieldCheck size={14} /> Your API credentials stay on the backend</span>
                    <button className="button-primary" type="submit" disabled={!requestText.trim() || Boolean(busy)}>
                      {busy === 'analyze' ? <LoaderCircle className="spin" size={16} /> : <Sparkles size={16} />}
                      {busy === 'analyze' ? 'Reviewing…' : session ? 'Analyze context' : 'Analyze request'}
                      {busy !== 'analyze' && <ArrowRight size={15} />}
                    </button>
                  </div>
                </form>

                {session && <div className="transcript-block">
                  <div className="section-title-row transcript-title"><div><span className="section-index">02</span><h2>Source transcript</h2></div><span className="segment-count">{session.transcriptSegments.length} {session.transcriptSegments.length === 1 ? 'segment' : 'segments'}</span></div>
                  {session.transcriptSegments.length ? <div className="transcript-list">
                    {[...session.transcriptSegments].sort((a, b) => a.sequence - b.sequence).map((segment) => <article className="transcript-segment" key={segment.id}>
                      <div className="segment-meta"><span className="speaker-dot" />{segment.speaker}<time>{formatTime(segment.receivedAt)}</time></div>
                      <p>{segment.text}</p>
                    </article>)}
                  </div> : <div className="empty-inline"><MessageSquareText size={17} /><span>Transcript segments will appear here after analysis.</span></div>}
                </div>}

                {!session && <div className="intake-footnote"><span className="intake-icon"><FileCheck2 size={18} /></span><span><b>Evidence first, decisions second.</b><small>Every suggestion is tied to the exact words that surfaced it.</small></span><ArrowDownRight className="footnote-arrow" size={18} /></div>}
              </section>

              <section className="findings-column">
                {!session ? <div className="empty-analysis">
                  <div className="empty-art"><span className="art-sheet sheet-back" /><span className="art-sheet sheet-front"><span /><span /><span /></span><span className="art-spark"><Sparkles size={19} /></span></div>
                  <div className="empty-kicker">YOUR SCOPE DESK</div>
                  <h2>Clarity starts<br />with one good question.</h2>
                  <p>Submit a client request to find missing details, surface risks, and build an evidence-backed brief.</p>
                  <div className="empty-rule"><span /><small>NO ASSUMPTIONS. JUST BETTER QUESTIONS.</small><span /></div>
                </div> : <>
                  <div className="findings-header">
                    <div className="section-title-row"><div><span className="section-index">03</span><h2>Scope signals</h2></div><button className="icon-button subtle" onClick={() => void retryAnalysis()} title="Retry analysis" aria-label="Retry analysis" disabled={Boolean(busy)}><RotateCcw className={busy === 'retry' ? 'spin' : ''} size={16} /></button></div>
                    <div className="signal-summary"><div className="signal-number">{openQuestions.length.toString().padStart(2, '0')}</div><div><b>open questions</b><small>{pendingDecisions.length} suggestions need your review</small></div><ArrowDownRight size={20} /></div>
                  </div>

                  <div className="priority-strip"><span className="priority-mark" /><span>START HERE</span><b>Scope, timeline, ownership</b><span className="priority-tail">highest impact</span></div>

                  {openQuestions.length > 0 ? <div className="question-list">
                    {[...openQuestions].sort((a, b) => priorityOrder(a.priority) - priorityOrder(b.priority)).map((question, index) => <article className="question-item" key={question.id}>
                      <div className="question-number">{String(index + 1).padStart(2, '0')}</div>
                      <div className="question-body">
                        <div className="question-meta"><span className={`priority-tag ${question.priority}`}>{question.priority} priority</span><span>{fieldLabels[question.relatedField]}</span></div>
                        <h3>{question.question}</h3>
                        {question.evidence && <EvidenceQuote evidence={question.evidence} />}
                      </div>
                      <CircleHelp className="question-icon" size={17} />
                    </article>)}
                  </div> : <div className="empty-inline questions-empty"><CheckCircle2 size={18} /><span>No open questions right now. Add context to continue the review.</span></div>}

                  {pendingDecisions.length > 0 && <div className="decision-section">
                    <div className="decision-heading"><div><span className="section-index">04</span><h2>Proposed decisions</h2></div><span className="pending-count">{pendingDecisions.length} PENDING</span></div>
                    <div className="decision-list">
                      {pendingDecisions.map((decision) => <article className={`decision-card ${decision.status === 'unresolved' ? 'unresolved' : ''}`} key={decision.id}>
                        <div className="decision-card-top"><span className="decision-icon"><FileCheck2 size={16} /></span><span className="decision-field">{fieldLabels[decision.field]}</span><span className={`decision-state ${decision.status}`}>{decision.status === 'unresolved' ? 'Needs resolution' : 'Review suggestion'}</span></div>
                        {decision.conflictReason && <p className="conflict-note"><AlertCircle size={14} />{decision.conflictReason}</p>}
                        <label className="sr-only" htmlFor={`decision-${decision.id}`}>Edit proposed {fieldLabels[decision.field].toLowerCase()}</label>
                        <input id={`decision-${decision.id}`} className="decision-input" value={decisionDrafts[decision.id] ?? decision.value} onChange={(event) => setDecisionDrafts((drafts) => ({ ...drafts, [decision.id]: event.target.value }))} />
                        <EvidenceQuote evidence={decision.evidence} />
                        <div className="decision-actions"><button className="reject-button" onClick={() => void updateDecision(decision, 'reject')} disabled={Boolean(busy)}><X size={15} /> Reject</button><button className="approve-button" onClick={() => void updateDecision(decision, 'approve')} disabled={Boolean(busy) || !(decisionDrafts[decision.id] ?? decision.value).trim()}>{busy === `approve-${decision.id}` ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />} Approve & add to brief</button></div>
                      </article>)}
                    </div>
                  </div>}

                  <div className="open-fields-block">
                    <div className="decision-heading"><div><span className="section-index">05</span><h2>Still to clarify</h2></div><span className="pending-count">{openFields.length} OPEN</span></div>
                    {openFields.length ? <div className="open-field-list">{openFields.map((item, index) => <div className="open-field" key={`${item.field}-${index}`}><span className={`field-status ${item.status}`} /> <span><b>{item.label}</b><small>{item.reason}</small></span><ArrowRight size={14} /></div>)}</div> : <div className="empty-inline"><CheckCircle2 size={17} /><span>Every tracked scope field is resolved.</span></div>}
                  </div>
                </>}
              </section>
            </div>
          ) : (
            <section className="brief-page">
              {!session ? <div className="brief-empty"><FileText size={25} /><h2>No brief yet</h2><p>Analyze a client request first. Approved decisions and your own edits will collect here.</p><button className="button-primary" onClick={() => setActiveView('review')}>Start a review <ArrowRight size={15} /></button></div> : <>
                <div className="brief-topline"><div><div className="eyebrow"><span className="eyebrow-line" /> WORKING DOCUMENT</div><h2>{briefDraft.projectName || 'Untitled project'}</h2><p>Updated {session.brief.updatedAt ? formatDate(session.brief.updatedAt) : 'just now'} <span className="dot-separator">·</span> {approvedCount} approved {approvedCount === 1 ? 'decision' : 'decisions'}</p></div><div className="approval-stamp"><CheckCheck size={17} /><span>HUMAN<br />APPROVED</span></div></div>
                <form className="brief-form" onSubmit={saveBrief}>
                  <div className="brief-section-label"><span>PROJECT OVERVIEW</span><span>EDITABLE</span></div>
                  <div className="brief-grid">
                    <BriefField label="Project name" value={briefDraft.projectName} onChange={(value) => setBriefDraft({ ...briefDraft, projectName: value })} />
                    <BriefField label="Summary" value={briefDraft.summary} onChange={(value) => setBriefDraft({ ...briefDraft, summary: value })} multiline />
                  </div>
                  <div className="brief-section-label scope-label"><span>CONFIRMED SCOPE</span><span>APPROVED DECISIONS ONLY</span></div>
                  <div className="brief-grid two-col">
                    <BriefField label="Launch date" value={briefDraft.deadline ?? ''} onChange={(value) => setBriefDraft({ ...briefDraft, deadline: value || null })} />
                    <BriefField label="Content owner" value={briefDraft.contentOwner ?? ''} onChange={(value) => setBriefDraft({ ...briefDraft, contentOwner: value || null })} />
                    <BriefField label="Pages & content" value={briefDraft.pages ?? ''} onChange={(value) => setBriefDraft({ ...briefDraft, pages: value || null })} />
                    <BriefField label="Budget" value={briefDraft.budget ?? ''} onChange={(value) => setBriefDraft({ ...briefDraft, budget: value || null })} />
                    <BriefField label="Technology" value={briefDraft.techStack ?? ''} onChange={(value) => setBriefDraft({ ...briefDraft, techStack: value || null })} />
                    <BriefField label="Design direction" value={briefDraft.designStyle ?? ''} onChange={(value) => setBriefDraft({ ...briefDraft, designStyle: value || null })} />
                    <BriefField label="Integrations" value={briefDraft.integrations.join('\n')} onChange={(value) => setBriefDraft({ ...briefDraft, integrations: value ? [value] : [] })} multiline />
                    <BriefField label="Target audience" value={briefDraft.targetAudience ?? ''} onChange={(value) => setBriefDraft({ ...briefDraft, targetAudience: value || null })} />
                  </div>
                  <div className="brief-section-label scope-label"><span>CONFIRMED DELIVERABLES</span><span>ONE ITEM PER LINE</span></div>
                  <BriefField label="Deliverables checklist" value={briefDraft.confirmedDeliverables.join('\n')} onChange={(value) => setBriefDraft({ ...briefDraft, confirmedDeliverables: value ? [value] : [] })} multiline />
                  <div className="brief-section-label scope-label"><span>OPEN DECISIONS & NOTES</span><span>ONE ITEM PER LINE</span></div>
                  <BriefField label="Notes" value={briefDraft.notes.join('\n')} onChange={(value) => setBriefDraft({ ...briefDraft, notes: value ? [value] : [] })} multiline />
                  <div className="brief-form-footer"><span><ShieldCheck size={15} /> Only you can confirm project scope.</span><button type="submit" className="button-primary" disabled={Boolean(busy)}>{busy === 'save-brief' ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />} Save brief</button></div>
                </form>
              </>}
            </section>
          )}

          <footer className="page-footer"><span>BRIEFREADY LIVE</span><span>Clear scope. Better work.</span><a href="https://github.com/jayesh-durge/BriefReady" target="_blank" rel="noreferrer">Made for independent teams <ArrowRight size={12} /></a></footer>
        </div>
      </main>
    </div>
  );
}

function EvidenceQuote({ evidence }: { evidence: Evidence }) {
  return <blockquote className="evidence-quote"><span className="quote-mark">“</span><span>{evidence.quote}</span><span className="evidence-source">SOURCE</span></blockquote>;
}

function BriefField({ label, value, onChange, multiline = false }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean }) {
  return <label className={`brief-field ${multiline ? 'multiline' : ''}`}><span>{label}</span>{multiline ? <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={Math.min(5, Math.max(2, value.split('\n').length + 1))} /> : <input value={value} onChange={(event) => onChange(event.target.value)} />}</label>;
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
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'recently' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export default App;