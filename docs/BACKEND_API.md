# Backend, AI & Live Transcription Documentation — BriefReady Live

**Maintainer:** Kamal Hariramani (Teammate 3, Team Epoch Zero)  
**Package Directory:** `backend/`  
**Runtime:** Node.js (`v24.17.0` verified) + TypeScript (`5.7.3`) + Express (`4.21.2`) + `ws` (`8.18.0`) + `zod` (`3.24.2`)

---

## 1. Backend Setup & Commands

```bash
cd backend
npm install
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
```

Verified `package.json` scripts in `backend/`:

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit -p tsconfig.json` | Type-check all backend TypeScript files without emitting artifacts. |
| `npm run build` | `tsc -p tsconfig.json` | Compile `src/**/*.ts` into `dist/**/*.js`. |
| `npm run start` | `node dist/server.js` | Run compiled production HTTP + WebSocket server. |
| `npm run dev` | `tsc -w -p tsconfig.json` | Watch-compile TypeScript source files during development. |
| `npm test` | `npm run build && node --test dist/tests/*.test.js` | Compile and run the automated reliability & integration test suite (`node:test`). |

---

## 2. Environment Variables (`backend/.env.example`)

All provider credentials remain strictly on the backend and are validated at startup via `Zod` (`backend/src/config/env.ts`). Error messages are automatically sanitized to redact `HF_API_TOKEN` and `DEEPGRAM_API_KEY`.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `4000` | HTTP and WebSocket server port (`1..65535`). |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated allowed browser origins (`chrome-extension://*` origins are also permitted). |
| `HF_API_TOKEN` | Yes (for live AI) | `""` | Hugging Face User Access Token used in `Authorization: Bearer ...` header. Never expose to frontend/extension. |
| `HF_API_URL` | No | `https://router.huggingface.co/v1/chat/completions` | Hugging Face Inference Providers OpenAI-compatible Chat Completions endpoint. |
| `HF_MODEL` | No | `Qwen/Qwen2.5-7B-Instruct` | Configurable Hugging Face model ID (supports `:fastest` / `:cheapest` router suffixes). |
| `HF_TIMEOUT_MS` | No | `15000` | Timeout in milliseconds for Hugging Face API requests (`AbortSignal.timeout`). |
| `STT_PROVIDER` | No | `deepgram` | Streaming Speech-to-Text provider (`deepgram` or `mock` for offline/local testing). |
| `DEEPGRAM_API_KEY` | Yes when `STT_PROVIDER=deepgram` | `""` | Deepgram API key sent server-side in WebSocket `Authorization: Token ...` header. |
| `DEEPGRAM_MODEL` | No | `nova-3` | Deepgram streaming model. |
| `DEEPGRAM_LANGUAGE` | No | `en-US` | Transcription language code. |

---

## 3. Hugging Face LLM Integration (`HuggingFaceService`)

- **Implementation:** `backend/src/services/HuggingFaceService.ts`
- **Endpoint:** `https://router.huggingface.co/v1/chat/completions` (OpenAI-compatible Hugging Face Inference Providers router).
- **Default Model Rationale (`Qwen/Qwen2.5-7B-Instruct`):**
  - Low inference latency suitable for live meeting turn-around.
  - Strong instruction following and JSON adherence (`response_format: { type: "json_object" }`).
  - Low cost across Hugging Face Inference Providers and easily swappable via `HF_MODEL` (e.g., `meta-llama/Llama-3.1-8B-Instruct` or adding `:fastest` / `:cheapest`).
- **Context Sent:**
  - `newFinalizedSegments` (unprocessed finalized segments only)
  - `recentContextSegments` (last 10 finalized segments)
  - `openScopeDecisions` (`missing`, `unclear`, `conflicting`, `pending_approval`)
  - `existingOpenQuestions` (open questions to prevent repeats)
- **Failure Handling:**
  - Enforces `HF_TIMEOUT_MS` via `AbortSignal.timeout`, throwing `AiTimeoutError` (`504`, `retryable: true`).
  - Rejects malformed JSON or schema violations via `AiAnalysisOutputSchema` (`Zod`), throwing `AiValidationError` (`502`, `retryable: true`) without marking segments as processed so callers can retry safely.

---

## 4. Structured Validation, Source Evidence & Duplicate Suppression

### 4.1 Zod Schemas (`backend/src/schemas/aiSchemas.ts`)
- `AiAnalysisOutputSchema` validates `{ items: [...] }`:
  - `question`: `string | null | undefined`
  - `relatedField`: enum (`deadline`, `deliverables`, `pages`, `content_owner`, `budget`, `tech_stack`, `design_style`, `integrations`, `target_audience`, `other`)
  - `priority`: enum (`high`, `medium`, `low`)
  - `evidence`: `{ quote: string, transcriptSegmentId?: string }`
  - `proposedDecision`: `{ field, value } | null | undefined`
  - `status`: `'pending_approval' | 'unresolved'`

### 4.2 Source Evidence Verification (`backend/src/services/SourceEvidenceService.ts`)
1. **Verbatim Quote Verification:** Matches `evidence.quote` against finalized transcript segments (checking `transcriptSegmentId` first, then session finalized segments) and rejects fabricated quotes.
2. **Proposal Support Verification:** Ensures proposed values (dates, budgets, page counts, single-valued fields) are supported by concrete tokens in the matched transcript text (including number-word equivalence such as `five` ↔ `5`). Vague phrases (e.g., `"We want to launch quickly."`) cannot support invented deadlines (e.g., `"18 January"`).
3. **Conflict Detection:** If a single-valued field (such as `deadline`) receives a new proposed value conflicting with an existing non-rejected decision, both decisions are marked `status: 'unresolved'` with `conflictReason` until the freelancer explicitly resolves the conflict.

### 4.3 Duplicate Question Suppression (`backend/src/services/DuplicateSuppressionService.ts`)
- Finalized segments track `processedForAi` so no segment is analyzed twice.
- Candidate questions are checked against currently open questions using exact normalized text, `relatedField` match (unless surfacing a newly detected conflict), and token Jaccard similarity (`>= 0.6`).

---

## 5. Streaming Speech-to-Text Integration (`TranscriptionService`)

### Provider Evaluation Summary
| Provider | Latency | Final/Interim Support | Complexity | Decision |
| --- | --- | --- | --- | --- |
| **Deepgram (`nova-3`)** | Very low (~300ms endpointing) | Native `is_final` & `interim_results=true` | Low (single WebSocket URL + Token header) | **Recommended & Implemented** (`DeepgramStreamingClient`) |
| AssemblyAI Realtime | Low | Partial vs Final transcripts | Moderate (session token exchange) | Supported later via `StreamingTranscriptionClient` interface |
| Browser Web Speech API | Low | Browser-dependent | High reliability variance | Not suitable for server-side pipeline |

### Implementation Details (`backend/src/services/TranscriptionService.ts`)
- Provider-agnostic `StreamingTranscriptionClient` interface with `DeepgramStreamingClient` and `MockStreamingClient`.
- Enforces `consentConfirmed === true` before opening a stream or accepting audio chunks.
- Separates interim updates (`isFinal: false`, stored in `interimTranscript` only) from finalized segments (`isFinal: true`, stored in sequence order and queued per session for AI processing).
- Does **not** store raw audio chunks in memory or on disk; binary frames are forwarded directly to the active STT stream.
- Handles unexpected STT disconnects (`sttStatus: 'disconnected'`), supports recovery (`reconnectStream`), and cleans up active sockets on session stop.

---

## 6. REST API Endpoints (`/api`)

Base URL (default): `http://localhost:4000/api`

| Method | Endpoint | Purpose | Request Body | Success Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Service status & non-secret config check | — | `200` `{ status, service, hfConfigured, hfModel, sttProvider, sttConfigured }` |
| `POST` | `/api/sessions` | Create a scope session | `{ sourceType?, consentConfirmed?, projectName? }` | `201` `{ session }` |
| `GET` | `/api/sessions/:sessionId` | Retrieve full session state | — | `200` `{ session }` |
| `POST` | `/api/sessions/:sessionId/consent` | Confirm or revoke participant consent | `{ consentConfirmed: boolean }` | `200` `{ session }` |
| `POST` | `/api/sessions/:sessionId/transcription/start` | Start live STT stream (requires consent) | — | `200` `{ sttStatus, session }` (or `403 CONSENT_REQUIRED`) |
| `POST` | `/api/sessions/:sessionId/transcription/reconnect` | Reconnect dropped STT stream | — | `200` `{ sttStatus, session }` |
| `POST` | `/api/sessions/:sessionId/transcript` | Ingest transcript segment (`isFinal` triggers AI when `autoAnalyze !== false`) | `{ segmentId?, sequence?, speaker?, text, isFinal?, autoAnalyze? }` | `200` `{ segment, duplicate, aiReport, session }` |
| `POST` | `/api/sessions/:sessionId/analyze-text` | Analyze pasted client request text | `{ text, speaker? }` | `200` `{ segment, aiReport, session }` |
| `POST` | `/api/sessions/:sessionId/questions/generate` | Process/retry pending finalized segments | — | `200` `{ aiReport, session }` |
| `GET` | `/api/sessions/:sessionId/decisions` | Get open scope decisions, open questions & proposals | — | `200` `{ openScopeDecisions, openQuestions, proposedDecisions }` |
| `POST` | `/api/sessions/:sessionId/decisions/:decisionId/approve` | Freelancer approves proposed decision (`resolvedValue` required if `unresolved`) | `{ resolvedValue? }` | `200` `{ session, decision }` |
| `POST` | `/api/sessions/:sessionId/decisions/:decisionId/reject` | Freelancer rejects proposed decision | `{ reason? }` | `200` `{ session, decision }` |
| `PATCH` | `/api/sessions/:sessionId/brief` | Manually edit `ProjectBrief` fields or deliverables | Partial `ProjectBrief` fields | `200` `{ brief, session }` |
| `POST` | `/api/sessions/:sessionId/stop` | Terminate session & clean up STT resources | — | `200` `{ session }` |

---

## 7. WebSocket Contract (`/ws/transcription`) — For Teammate 2 (Chrome Extension / Frontend)

- **URL:** `ws://localhost:4000/ws/transcription?sessionId=<sessionId>`
- **Precondition:** Session must exist and have `consentConfirmed === true` (otherwise socket closes with code `1008` and `CONSENT_REQUIRED`).
- **Client → Server Messages:**
  - Control JSON: `{ "type": "start" }` or `{ "type": "stop" }`
  - Binary frames: Raw audio `Buffer` / `ArrayBuffer` chunks forwarded directly to STT.
- **Server → Client Events:**
  - `{ "type": "ws.ready", "sessionId": "..." }`
  - `{ "type": "stt.started", "status": "connected" }`
  - `{ "type": "transcript.interim", "text": "..." }`
  - `{ "type": "transcript.final", "segment": { ... } }`
  - `{ "type": "questions.updated", "report": { ... } }`
  - `{ "type": "stt.disconnected", "reason": "..." }`
  - `{ "type": "stt.recovered", "status": "connected" }`
  - `{ "type": "ai.error", "error": "..." }`
  - `{ "type": "session.stopped" }`

---

## 8. Automated Reliability Testing

Test file: `backend/src/tests/reliability.test.ts` (uses Node.js built-in `node:test` and `node:assert/strict` with deterministic fetch/STT doubles so tests run without external API keys or network access).

Run command:
```bash
cd backend
npm test
```

Verified test cases (`13 passed, 0 failed`):
1. Clear deadline extraction with verified quote and `pending_approval` state.
2. Vague deadline question generation and rejection of hallucinated concrete dates.
3. Missing content ownership remaining open in `openScopeDecisions`.
4. Conflicting dates held as `unresolved` until explicit freelancer resolution.
5. Duplicate clarification question suppression across repeated transcript mentions.
6. Invalid Hugging Face response rejected by `Zod` validation.
7. Fabricated source evidence quote rejected by `SourceEvidenceService`.
8. Hugging Face API timeout returning retryable `504` (`AI_TIMEOUT`) and allowing clean retry.
9. Dropped transcription connection updating `sttStatus` to `disconnected` and supporting recovery.
10. Freelancer approval gate ensuring only approved decisions mutate `ProjectBrief` and preventing invalid state transitions.
11. Session termination closing active transcription streams and cleaning up resources.
12. API key security ensuring `HF_API_TOKEN` and `DEEPGRAM_API_KEY` are redacted and never exposed.
13. End-to-end HTTP/WebSocket integration test covering consent enforcement (`403`), out-of-order segment ordering, and binary audio streaming.
