import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock3,
  FileCheck2,
  Headphones,
  LoaderCircle,
  MessageSquareText,
  Mic,
  MicOff,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from 'lucide-react';

type ScopeField = 'deadline' | 'deliverables' | 'pages' | 'content_owner' | 'budget' | 'tech_stack' | 'design_style' | 'integrations' | 'target_audience' | 'other';

interface Evidence { quote: string; transcriptSegmentId?: string }
interface Question { id: string; question: string; relatedField: ScopeField; priority: 'high' | 'medium' | 'low'; evidence: Evidence | null; status: 'open' | 'resolved' | 'suppressed' }
interface Decision { id: string; field: ScopeField; value: string; evidence: Evidence; status: 'pending_approval' | 'approved' | 'rejected' | 'unresolved'; conflictReason: string | null }
interface Segment { id: string; sequence: number; speaker: string; text: string; isFinal: boolean; confidence?: number | null; receivedAt: string }
interface ActionItem { id: string; description: string; owner: string; deadline: string; status: string; evidenceStatus: string }
interface ScopeItem { field: ScopeField; label: string; status: string; reason: string }
interface Session {
  id: string;
  consentConfirmed: boolean;
  language?: string;
  status: string;
  sttStatus: string;
  transcriptSegments: Segment[];
  interimTranscript: string | null;
  questions: Question[];
  proposedDecisions: Decision[];
  actionItems?: ActionItem[];
  openScopeDecisions: ScopeItem[];
  brief: { projectName: string; confirmedDeliverables: string[] };
  lastError: string | null;
}
interface WireEvent { type?: string; text?: string; error?: string; reason?: string; segment?: Segment; status?: string }

const DEFAULT_API = 'http://localhost:4000/api';
const STORAGE_KEYS = { apiBase: 'briefready.apiBase', sessionId: 'briefready.meetSessionId' };
const labels: Record<ScopeField, string> = {
  deadline: 'Deadline', deliverables: 'Deliverables', pages: 'Pages / scope size', content_owner: 'Content ownership',
  budget: 'Budget', tech_stack: 'Technology', design_style: 'Design direction', integrations: 'Integrations',
  target_audience: 'Target audience', other: 'Other scope',
};

function normalizedApiBase(value: string) { return value.trim().replace(/\/+$/, ''); }
function toWebSocketBase(value: string) { return normalizedApiBase(value).replace(/^http:/, 'ws:').replace(/^https:/, 'wss:').replace(/\/api$/, ''); }

async function storedValues(): Promise<Record<string, string>> {
  return chrome.storage.local.get([STORAGE_KEYS.apiBase, STORAGE_KEYS.sessionId]) as Promise<Record<string, string>>;
}

async function persist(values: Record<string, string | undefined>) {
  await chrome.storage.local.set(values);
}

async function removeStored(key: string) {
  await chrome.storage.local.remove(key);
}

function captureActiveTab(): Promise<MediaStream> {
  return new Promise((resolve, reject) => {
    chrome.tabCapture.capture({ audio: true, video: false }, (stream) => {
      const captureError = chrome.runtime.lastError;
      if (captureError || !stream) {
        reject(new Error(captureError?.message || 'Chrome could not capture this tab. Try opening the side panel from Google Meet.'));
        return;
      }
      resolve(stream);
    });
  });
}

function encodeMonoPcm16(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const ratio = sampleRate / 16000;
  const outputLength = Math.floor(samples.length / ratio);
  const output = new ArrayBuffer(outputLength * 2);
  const view = new DataView(output);
  for (let outputIndex = 0; outputIndex < outputLength; outputIndex += 1) {
    const start = Math.floor(outputIndex * ratio);
    const end = Math.min(Math.floor((outputIndex + 1) * ratio), samples.length);
    let total = 0;
    for (let sourceIndex = start; sourceIndex < end; sourceIndex += 1) total += samples[sourceIndex];
    const average = total / Math.max(1, end - start);
    const clipped = Math.max(-1, Math.min(1, average));
    view.setInt16(outputIndex * 2, clipped < 0 ? clipped * 0x8000 : clipped * 0x7fff, true);
  }
  return output;
}

function App() {
  const [apiBase, setApiBase] = useState(DEFAULT_API);
  const [apiDraft, setApiDraft] = useState(DEFAULT_API);
  const [session, setSession] = useState<Session | null>(null);
  const [projectName, setProjectName] = useState('');
  const [language, setLanguage] = useState('en-US');
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentSaving, setConsentSaving] = useState(false);
  const [listening, setListening] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('idle');
  const [activeTabUrl, setActiveTabUrl] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [decisionDrafts, setDecisionDrafts] = useState<Record<string, string>>({});
  const socketRef = useRef<WebSocket | null>(null);
  const mediaRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);

  async function apiRequest<T>(path: string, init?: RequestInit, base = apiBase): Promise<T> {
    const response = await fetch(`${normalizedApiBase(base)}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = body && typeof body.message === 'string' ? body.message : `Request failed (${response.status})`;
      throw new Error(message);
    }
    return body as T;
  }

  function applySession(next: Session) {
    setSession(next);
    setConsentChecked(next.consentConfirmed);
    setDecisionDrafts(Object.fromEntries(next.proposedDecisions.map((decision) => [decision.id, decision.value])));
    void persist({ [STORAGE_KEYS.sessionId]: next.id });
  }

  async function refreshSession(sessionId = session?.id) {
    if (!sessionId) return;
    const result = await apiRequest<{ session: Session }>(`/sessions/${encodeURIComponent(sessionId)}`);
    applySession(result.session);
  }

  useEffect(() => {
    let cancelled = false;
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (!cancelled) setActiveTabUrl(tab?.url ?? '');
    });
    void storedValues().then(async (saved) => {
      const base = saved[STORAGE_KEYS.apiBase] || DEFAULT_API;
      if (cancelled) return;
      setApiBase(base);
      setApiDraft(base);
      const sessionId = saved[STORAGE_KEYS.sessionId];
      if (!sessionId) return;
      try {
        const result = await apiRequest<{ session: Session }>(`/sessions/${encodeURIComponent(sessionId)}`, undefined, base);
        if (!cancelled) applySession(result.session);
      } catch {
        if (!cancelled) await removeStored(STORAGE_KEYS.sessionId);
      }
    });
    return () => { cancelled = true; stopLocalCapture(); };
  }, []);

  useEffect(() => {
    const stopWhenPanelCloses = () => {
      stopLocalCapture();
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.close();
      if (session && session.status !== 'stopped') {
        void fetch(`${normalizedApiBase(apiBase)}/sessions/${session.id}/stop`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
        });
      }
    };
    window.addEventListener('pagehide', stopWhenPanelCloses);
    return () => window.removeEventListener('pagehide', stopWhenPanelCloses);
  }, [apiBase, session]);

  function stopLocalCapture() {
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (contextRef.current) {
      void contextRef.current.close();
      contextRef.current = null;
    }
    mediaRef.current?.getTracks().forEach((track) => track.stop());
    mediaRef.current = null;
    setListening(false);
  }

  async function updateConsent(checked: boolean) {
    setError('');
    setNotice('');
    setConsentChecked(checked);
    setConsentSaving(true);
    try {
      let activeSession = session;
      if (!activeSession) {
        const created = await apiRequest<{ session: Session }>('/sessions', {
          method: 'POST',
          body: JSON.stringify({ sourceType: 'live_meet', projectName: projectName.trim() || undefined, language }),
        });
        activeSession = created.session;
      }
      const result = await apiRequest<{ session: Session }>(`/sessions/${activeSession.id}/consent`, {
        method: 'POST',
        body: JSON.stringify({ consentConfirmed: checked }),
      });
      applySession(result.session);
      setNotice(checked ? 'Consent recorded. Audio capture stays off until you start.' : 'Consent withdrawn.');
    } catch (caught) {
      setConsentChecked(false);
      setError(caught instanceof Error ? caught.message : 'Could not update consent.');
    } finally {
      setConsentSaving(false);
    }
  }

  async function createFreshSession() {
    const result = await apiRequest<{ session: Session }>('/sessions', {
      method: 'POST',
      body: JSON.stringify({ sourceType: 'live_meet', projectName: projectName.trim() || undefined, language }),
    });
    applySession(result.session);
    setConnectionStatus('idle');
    setNotice('New Meet session is ready. Confirm participant consent to continue.');
  }

  async function startCapture() {
    if (!session || !session.consentConfirmed) return;
    setError('');
    setNotice('');
    setBusy('start');
    setConnectionStatus('connecting');
    let stream: MediaStream | null = null;
    try {
      if (!activeTabUrl.startsWith('https://meet.google.com/')) {
        throw new Error('Open this side panel from an active Google Meet tab to capture meeting audio.');
      }

      stream = await captureActiveTab();
      mediaRef.current = stream;
      const context = new AudioContext();
      contextRef.current = context;
      await context.resume();
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      const silentGain = context.createGain();
      silentGain.gain.value = 0;
      source.connect(context.destination);
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(context.destination);
      processorRef.current = processor;

      const socketUrl = `${toWebSocketBase(apiBase)}/ws/transcription?sessionId=${encodeURIComponent(session.id)}`;
      const socket = new WebSocket(socketUrl);
      socket.binaryType = 'arraybuffer';
      socketRef.current = socket;
      socket.onopen = () => socket.send(JSON.stringify({ type: 'start' }));
      socket.onmessage = (event) => {
        let payload: WireEvent;
        try { payload = JSON.parse(String(event.data)) as WireEvent; } catch { return; }
        if (payload.type === 'ws.ready') return;
        if (payload.type === 'stt.started' || payload.type === 'stt.connected' || payload.type === 'stt.recovered') {
          setConnectionStatus('connected');
          setListening(true);
          setBusy('');
          processor.onaudioprocess = (audioEvent) => {
            if (socket.readyState !== WebSocket.OPEN) return;
            const samples = audioEvent.inputBuffer.getChannelData(0);
            const pcm = encodeMonoPcm16(samples, context.sampleRate);
            if (pcm.byteLength) socket.send(pcm);
          };
          return;
        }
        if (payload.type === 'transcript.interim') {
          setInterim(payload.text || '');
          return;
        }
        if (payload.type === 'transcript.final') {
          setInterim('');
          void refreshSession();
          return;
        }
        if (payload.type === 'questions.updated') {
          void refreshSession();
          return;
        }
        if (payload.type === 'stt.disconnected' || payload.type === 'stt.error') {
          setConnectionStatus('disconnected');
          stopLocalCapture();
          socketRef.current = null;
          socket.close();
          setError(payload.reason || payload.error || 'Transcription disconnected. Reconnect to continue.');
          void refreshSession();
          return;
        }
        if (payload.type === 'ai.error') {
          setError(payload.error || 'AI analysis could not complete. Transcript capture remains available.');
          void refreshSession();
          return;
        }
        if (payload.type === 'error') {
          setConnectionStatus('error');
          setBusy('');
          stopLocalCapture();
          socketRef.current = null;
          socket.close();
          setError(payload.error || 'The transcription connection returned an error.');
        }
        if (payload.type === 'session.stopped') {
          setConnectionStatus('stopped');
          stopLocalCapture();
        }
      };
      socket.onerror = () => {
        setConnectionStatus('disconnected');
        setBusy('');
        stopLocalCapture();
        socketRef.current = null;
        setError('The backend WebSocket could not connect. Check the API address and backend status.');
      };
      socket.onclose = () => {
        if (socketRef.current === socket) {
          socketRef.current = null;
          setConnectionStatus('disconnected');
          stopLocalCapture();
        }
      };
    } catch (caught) {
      stream?.getTracks().forEach((track) => track.stop());
      stopLocalCapture();
      setConnectionStatus('error');
      setBusy('');
      setError(caught instanceof Error ? caught.message : 'Unable to start tab audio capture.');
    }
  }

  async function reconnect() {
    if (!session) return;
    setBusy('reconnect');
    setError('');
    try {
      const result = await apiRequest<{ sttStatus: string; session: Session }>(`/sessions/${session.id}/transcription/reconnect`, { method: 'POST' });
      applySession(result.session);
      setConnectionStatus(result.sttStatus);
      setNotice('Transcription stream reconnected. Start capture again from this Meet tab.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Reconnect failed.');
    } finally {
      setBusy('');
    }
  }

  async function endSession() {
    if (!session) return;
    setBusy('stop');
    try {
      stopLocalCapture();
      socketRef.current?.close();
      socketRef.current = null;
      const result = await apiRequest<{ session: Session }>(`/sessions/${session.id}/stop`, { method: 'POST' });
      applySession(result.session);
      setConnectionStatus('stopped');
      setNotice('Session ended. Transcript and approved decisions are saved.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not end the session.');
    } finally {
      setBusy('');
    }
  }

  async function decide(decision: Decision, action: 'approve' | 'reject') {
    if (!session) return;
    setBusy(`${action}-${decision.id}`);
    setError('');
    try {
      const value = decisionDrafts[decision.id]?.trim() || decision.value;
      const result = await apiRequest<{ session: Session }>(`/sessions/${session.id}/decisions/${decision.id}/${action}`, {
        method: 'POST',
        body: JSON.stringify(action === 'approve' ? { resolvedValue: value } : {}),
      });
      applySession(result.session);
      setNotice(action === 'approve' ? 'Decision approved and added to the project brief.' : 'Suggestion rejected.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Decision update failed.');
    } finally {
      setBusy('');
    }
  }

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = normalizedApiBase(apiDraft);
    setApiBase(value);
    void persist({ [STORAGE_KEYS.apiBase]: value });
    setSettingsOpen(false);
    setNotice('Backend address saved.');
  }

  const openQuestions = session?.questions.filter((question) => question.status === 'open') ?? [];
  const pendingDecisions = session?.proposedDecisions.filter((decision) => decision.status === 'pending_approval' || decision.status === 'unresolved') ?? [];
  const segments = [...(session?.transcriptSegments ?? [])].sort((a, b) => a.sequence - b.sequence).slice(-8);

  return (
    <div className="extension-shell">
      <header className="panel-header">
        <div className="brand"><span className="brand-mark"><Sparkles size={16} /></span><span>briefready<span className="brand-dot">.</span></span><small>MEET</small></div>
        <button className="icon-button" onClick={() => setSettingsOpen((open) => !open)} title="Connection settings" aria-label="Connection settings"><ChevronDown size={16} /></button>
      </header>

      {settingsOpen && <form className="settings-popover" onSubmit={saveSettings}><label htmlFor="api-base">Backend API address</label><input id="api-base" value={apiDraft} onChange={(event) => setApiDraft(event.target.value)} /><button type="submit">Save address</button></form>}

      <main className="panel-content">
        <section className="session-heading">
          <div className="overline"><span /> LIVE SCOPE SESSION</div>
          {session ? <><h1>{session.brief.projectName || projectName || 'Meet discovery'}</h1><p className="session-id">SESSION {session.id.slice(0, 8).toUpperCase()} · {session.language ?? language}</p></> : <>
            <label className="sr-only" htmlFor="project-name">Project name</label>
            <input id="project-name" className="project-name" placeholder="Name this discovery call" value={projectName} onChange={(event) => setProjectName(event.target.value)} />
            <label className="sr-only" htmlFor="meet-lang">Transcription language</label>
            <select id="meet-lang" className="project-name" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="en-US">English (US)</option>
              <option value="en-GB">English (UK)</option>
              <option value="multi">Multilingual (Auto)</option>
              <option value="hi">Hindi</option>
              <option value="es">Spanish</option>
              <option value="fr">French</option>
            </select>
            <p className="session-id">READY WHEN YOU ARE</p>
          </>}
        </section>

        <div className={`connection-banner ${connectionStatus}`}>
          <span className="status-light" />
          <span className="connection-copy"><b>{statusTitle(connectionStatus, listening)}</b><small>{statusDescription(connectionStatus, listening)}</small></span>
          {connectionStatus === 'connected' && <Radio size={16} className="live-icon" />}
          {connectionStatus === 'disconnected' && <button className="reconnect-button" onClick={() => void reconnect()} disabled={Boolean(busy)}>{busy === 'reconnect' ? <LoaderCircle className="spin" size={14} /> : <RefreshCw size={14} />} Reconnect</button>}
        </div>

        {!session || !session.consentConfirmed ? <section className="consent-panel">
          <div className="consent-heading"><span className="consent-icon"><ShieldCheck size={18} /></span><div><h2>Participant consent</h2><p>Confirm everyone has agreed before recording begins.</p></div></div>
          <label className="consent-check"><input type="checkbox" checked={consentChecked} disabled={consentSaving || listening || session?.status === 'stopped'} onChange={(event) => void updateConsent(event.target.checked)} /><span className="custom-check"><Check size={12} /></span><span>I have obtained consent from all meeting participants.</span></label>
          <div className="privacy-line"><MicOff size={14} /><span>No audio is captured until you start the session.</span></div>
        </section> : <section className="capture-controls">
          <div className="capture-intro"><Headphones size={17} /><span>Capturing audio from this Meet tab</span></div>
          {!listening ? <button className="start-button" onClick={() => void startCapture()} disabled={Boolean(busy) || session.status === 'stopped'}>
            {busy === 'start' ? <LoaderCircle className="spin" size={17} /> : <Mic size={17} />}
            {busy === 'start' ? 'Connecting…' : session.status === 'stopped' ? 'Session ended' : 'Start live transcription'}
          </button> : <button className="stop-button" onClick={() => void endSession()} disabled={Boolean(busy)}>{busy === 'stop' ? <LoaderCircle className="spin" size={16} /> : <Square size={13} fill="currentColor" />} End session</button>}
          {session.status === 'stopped' && <button className="new-session-button" onClick={() => void createFreshSession()}><Plus size={14} /> Start a new session</button>}
          {session.status !== 'stopped' && <div className="privacy-line"><Mic size={14} /><span>Only Google Meet tab audio is streamed to your backend.</span></div>}
        </section>}

        {error && <div className="inline-alert error" role="alert"><AlertCircle size={15} /><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')}><X size={14} /></button></div>}
        {notice && <div className="inline-alert success" role="status"><CheckCircle2 size={15} /><span>{notice}</span><button aria-label="Dismiss notice" onClick={() => setNotice('')}><X size={14} /></button></div>}

        {interim && <div className="interim-caption"><span className="pulse-dot" />{interim}</div>}

        <section className="panel-section transcript-section">
          <div className="section-heading"><div><span className="section-symbol"><MessageSquareText size={15} /></span><h2>Transcript</h2></div><span>{session?.transcriptSegments.length ?? 0}</span></div>
          {segments.length ? <div className="segment-list">{segments.map((segment) => <article className="segment" key={segment.id}><div><span className="speaker-mark" />{segment.speaker}{typeof segment.confidence === 'number' && segment.confidence < 0.75 && <small> ({Math.round(segment.confidence * 100)}%)</small>}<time>{formatTime(segment.receivedAt)}</time></div><p>{segment.text}</p></article>)}</div> : <div className="panel-empty"><MicOff size={16} /><span>Finalized speech will appear here.</span></div>}
        </section>

        <section className="panel-section questions-section">
          <div className="section-heading"><div><span className="section-symbol question-symbol"><Sparkles size={15} /></span><h2>Clarifications</h2></div><span className="question-total">{openQuestions.length} OPEN</span></div>
          {openQuestions.length ? <div className="question-list">{openQuestions.map((question) => <article className="question" key={question.id}>
            <div className="question-top"><span className={`priority-dot ${question.priority}`} /><span className={`priority-label ${question.priority}`}>{question.priority} priority</span><span className="field-name">{labels[question.relatedField]}</span></div>
            <p>{question.question}</p>
            {question.evidence && <Evidence evidence={question.evidence} />}
          </article>)}</div> : <div className="panel-empty"><Circle size={14} /><span>Questions appear as the client clarifies scope.</span></div>}
        </section>

        {pendingDecisions.length > 0 && <section className="panel-section decision-section">
          <div className="section-heading"><div><span className="section-symbol decision-symbol"><FileCheck2 size={15} /></span><h2>Approval queue</h2></div><span className="question-total">{pendingDecisions.length} PENDING</span></div>
          <div className="decision-list">{pendingDecisions.map((decision) => <article className="decision" key={decision.id}>
            <div className="decision-top"><b>{labels[decision.field]}</b><span>{decision.status === 'unresolved' ? 'RESOLVE' : 'PROPOSED'}</span></div>
            {decision.conflictReason && <p className="conflict-note">{decision.conflictReason}</p>}
            <label className="sr-only" htmlFor={`proposal-${decision.id}`}>Edit proposed value for {labels[decision.field]}</label>
            <input id={`proposal-${decision.id}`} value={decisionDrafts[decision.id] ?? decision.value} onChange={(event) => setDecisionDrafts((drafts) => ({ ...drafts, [decision.id]: event.target.value }))} />
            <Evidence evidence={decision.evidence} />
            <div className="decision-actions"><button className="reject-action" onClick={() => void decide(decision, 'reject')} disabled={Boolean(busy)}><X size={14} /> Reject</button><button className="approve-action" onClick={() => void decide(decision, 'approve')} disabled={Boolean(busy)}>{busy === `approve-${decision.id}` ? <LoaderCircle className="spin" size={14} /> : <Check size={14} />} Approve</button></div>
          </article>)}</div>
        </section>}

        {session && <section className="panel-section scope-section">
          <div className="section-heading"><div><span className="section-symbol scope-symbol"><Clock3 size={15} /></span><h2>Open scope</h2></div><span className="question-total">{session.openScopeDecisions.filter((item) => item.status !== 'resolved').length}</span></div>
          <div className="scope-list">{session.openScopeDecisions.filter((item) => item.status !== 'resolved').map((item, index) => <div className="scope-item" key={`${item.field}-${index}`}><span className={`scope-indicator ${item.status}`} /><span><b>{item.label}</b><small>{item.reason}</small></span></div>)}</div>
        </section>}

        <footer className="panel-footer"><span><ShieldCheck size={14} /> Consent-first capture</span><a href="http://localhost:5173" target="_blank" rel="noreferrer">Open full brief <ArrowUpRight size={13} /></a></footer>
      </main>
    </div>
  );
}

function Evidence({ evidence }: { evidence: Evidence }) {
  return <blockquote className="evidence"><span>“</span><p>{evidence.quote}</p></blockquote>;
}

function statusTitle(status: string, listening: boolean) {
  if (listening) return 'Transcription live';
  if (status === 'connecting') return 'Connecting to backend';
  if (status === 'disconnected') return 'Connection interrupted';
  if (status === 'stopped') return 'Session ended';
  if (status === 'error') return 'Could not start';
  return 'Ready to connect';
}

function statusDescription(status: string, listening: boolean) {
  if (listening) return 'Finalized segments are being processed';
  if (status === 'connecting') return 'Opening a consented transcription stream';
  if (status === 'disconnected') return 'Your saved transcript is still available';
  if (status === 'stopped') return 'Session data remains available for review';
  if (status === 'error') return 'Check the Meet tab and backend connection';
  return 'No audio is being captured';
}

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

export default App;