# BriefReady Live

> **Ask the right scope questions while the client is still on the call.**

**Team:** Epoch Zero  
**Repository:** [https://github.com/jayesh-durge/BriefReady](https://github.com/jayesh-durge/BriefReady)  
**Repository Status:** Backend (`backend/`), AI/Validation Pipeline, Live STT Adapter, Reliability Tests, React Web App (`frontend/`), and Google Meet Side Panel (`extension/`) Implemented

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Problem Statement](#2-problem-statement)
3. [Solution](#3-solution)
4. [Key Features](#4-key-features)
5. [System Architecture](#5-system-architecture)
6. [Application Workflow](#6-application-workflow)
7. [Technology Stack](#7-technology-stack)
8. [Repository Structure](#8-repository-structure)
9. [Installation and Setup](#9-installation-and-setup)
10. [Environment Variables](#10-environment-variables)
11. [API Documentation](#11-api-documentation)
12. [Team Work Distribution](#12-team-work-distribution)
13. [Development Roadmap](#13-development-roadmap)
14. [Testing](#14-testing)
15. [Privacy and Security](#15-privacy-and-security)
16. [Limitations](#16-limitations)
17. [Future Scope](#17-future-scope)
18. [Contributors](#18-contributors)
19. [License](#19-license)

---

## 1. Project Overview

**BriefReady Live** is a hackathon project by **Team Epoch Zero** designed for **freelancers and small web development teams**.

During client discovery calls or initial project chats, clients often describe what they want in high-level, ambiguous terms. BriefReady Live aims to listen to live meetings (with explicit participant permission) or review pasted client requests, surface high-impact clarification questions while the client is still on the call, verify every AI suggestion against exact transcript quotes, and require explicit freelancer approval before updating the official project brief.

> [!NOTE]
> **Repository Truth Notice:** The **Node.js + TypeScript backend** (`backend/`), including Hugging Face LLM integration, `Zod` validation, source evidence verification, duplicate suppression, streaming Speech-to-Text (`Deepgram` + `mock`), REST/WebSocket APIs, and automated reliability tests, is implemented and verified. The **React/Vite web app** (`frontend/`) supports pasted-request review, evidence-backed questions, decision approval, and brief editing. The **Chrome MV3 side panel** (`extension/`) supports consent-gated Meet tab audio capture, live transcript review, and decision approval.

---

## 2. Problem Statement

Freelancers and small web development teams frequently lose time, margin, and client trust due to unclear early-stage requirements:

- **Vague client requirements:** Phrases like *"make it modern,"* *"add a dashboard,"* or *"we need user accounts"* leave critical functionality undefined.
- **Missing deadlines and ownership:** Delivery timelines, milestone dates, and responsibility for copy, images, branding, and hosting are often left unspoken.
- **Unclear deliverables:** Without explicit boundaries, it is unclear what is included in the base quote versus out-of-scope extras.
- **Conflicting decisions:** Clients may change preferences mid-call or contradict earlier emails, creating hidden scope conflicts.
- **Cost of assumptions:** Guessing what a client meant leads to inaccurate estimates, unpaid revisions, scope creep, and delayed launches.

---

## 3. Solution

BriefReady Live helps freelancers **clarify scope in real time during client calls** and **review pasted client messages** before committing to estimates:

1. **Real-Time Clarification:** Captures finalized speech-to-text segments (with participant consent) and identifies ambiguous, missing, or conflicting scope items while the client is still available to answer.
2. **Evidence-Grounded AI:** Uses a backend LLM pipeline (planned via Hugging Face Inference API) with structured schema validation (`Zod`) and source-quote verification so suggestions are anchored to what was actually said.
3. **Human-in-the-Loop Approval:** AI never silently overwrites confirmed scope. Every proposed decision remains pending until the freelancer explicitly reviews the source transcript quote and approves, edits, or rejects it.
4. **Structured Output:** Produces an editable project brief and confirmed deliverables checklist with clear **Confirmed**, **Unclear**, and **Missing** requirement tracking.

---

## 4. Key Features

### Implemented Features (Verified in Repository)

- **Backend API & Session Management (`backend/`):** Express REST API + WebSocket streaming server managing sessions, ordered finalized transcript segments, open scope decisions, and `ProjectBrief` updates.
- **Hugging Face LLM Integration (`HuggingFaceService`):** Connects to Hugging Face Inference Providers (`https://router.huggingface.co/v1/chat/completions`) with configurable `HF_MODEL`, server-only `HF_API_TOKEN`, timeouts, and retryable error handling.
- **Zod Structured Output Validation (`aiSchemas.ts`):** Validates AI responses, enum fields, evidence objects, and API request payloads.
- **Source Evidence Verification & Conflict Guard (`SourceEvidenceService`):** Verifies verbatim quotes against finalized transcripts, rejects fabricated quotes or unsupported concrete dates from vague statements, and marks conflicting values as `unresolved`.
- **Duplicate Question Suppression (`DuplicateSuppressionService`):** Prevents repeated AI processing of finalized segments and suppresses repetitive clarification questions.
- **Human-in-the-Loop Approval Gate (`ScopeDecisionService`):** Requires explicit freelancer approval (`approve`/`reject`) before updating `ProjectBrief` fields or `confirmedDeliverables`.
- **Live Streaming Transcription (`TranscriptionService`):** Consent-gated streaming Speech-to-Text adapter supporting Deepgram (`nova-3`) and `mock` mode, interim vs. finalized separation, disconnect detection, reconnect recovery, and resource cleanup.
- **Automated Reliability Test Suite (`backend/src/tests/reliability.test.ts`):** 13 passing tests covering deadlines, conflicts, duplicates, invalid JSON, fabricated evidence, timeouts, disconnects, consent, and secret redaction.

### Planned Features (Not Yet Implemented)

| Feature | Description | Status |
| --- | --- | --- |
| **Google Meet Chrome Extension** | Side panel interface inside Google Meet to capture audio after consent and display live transcript segments, questions, and scope status during calls. | Implemented (`extension/`) |
| **Frontend Web App** | React + Vite + TypeScript UI for pasted client-request review, transcript/evidence display, editable project brief, and deliverables checklist. | Implemented (`frontend/`) |

---

## 5. System Architecture

The **Backend & AI Pipeline** (`backend/`), **React Web App** (`frontend/`), and **Google Meet Chrome Side Panel** (`extension/`) are implemented. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/BACKEND_API.md](docs/BACKEND_API.md) for details.

```mermaid
flowchart LR
    subgraph ClientSide["Client Interfaces (Planned)"]
        WebApp["React + Vite + TypeScript Web App<br/>(Pasted Request Review & Brief Editor)"]
        Extension["Google Meet Chrome Extension<br/>(Side Panel UI & Consent Control)"]
    end

    subgraph Backend["Backend Services — Node.js + TypeScript (Implemented in backend/)"]
        API["Express REST API (/api) &<br/>WebSocket (/ws/transcription)"]
        STT["TranscriptionService<br/>(DeepgramStreamingClient / Mock)"]
        HF["HuggingFaceService<br/>(router.huggingface.co/v1)"]
        Pipeline["Validation & Reliability Pipeline<br/>(Zod + SourceEvidenceService +<br/>DuplicateSuppressionService)"]
    end

    HumanGate{{"Freelancer Approval Gate<br/>(ScopeDecisionService)"}}
    Brief["ProjectBrief &<br/>Confirmed Deliverables"]

    Extension -->|"Consent + Audio / WS Events"| API
    WebApp -->|"Pasted Client Request / Brief Edits"| API
    API -->|"Audio Stream"| STT
    STT -->|"Finalized Transcript Segments"| API
    API -->|"Transcript + Open Decisions Context"| HF
    HF -->|"Structured Output"| Pipeline
    Pipeline -->|"Verified Questions & Proposed Decisions"| ClientSide
    ClientSide -->|"Approve / Edit / Reject"| HumanGate
    HumanGate -->|"Confirmed Scope Only"| Brief
```

---

## 6. Application Workflow

The planned end-to-end workflow during a live client call:

1. **Start Google Meet Session:** Freelancer opens Google Meet and launches the BriefReady Live Chrome Extension side panel.
2. **Obtain Consent & Start Transcription:** Freelancer obtains explicit meeting participant permission before enabling live streaming transcription.
3. **Process Finalized Transcript Segments:** Finalized speech-to-text segments are ordered by session lifecycle and forwarded to the backend.
4. **Generate Follow-Up Questions:** The backend sends finalized transcript context plus existing open scope decisions to the Hugging Face LLM to identify gaps (missing deadlines, unclear deliverables, content ownership, conflicting answers).
5. **Verify Source Evidence:** Backend validation (`Zod`) checks schema integrity, verifies proposed quotes against actual transcript text, suppresses duplicate questions, and keeps vague or conflicting decisions unresolved.
6. **Freelancer Approval:** The freelancer reviews the clarification prompt and source quote in the UI, asks the client on the call, and explicitly approves or edits the resulting decision.
7. **Update Project Brief:** Only approved decisions update the editable project brief and confirmed deliverables checklist.

*(An alternate workflow allows pasting written client requests directly into the web application to run steps 4–7 without live audio.)*

---

## 7. Technology Stack

| Layer | Technology | Purpose | Repo Status |
| --- | --- | --- | --- |
| **Frontend Web App** | React, Vite, TypeScript | Pasted client-request review UI, transcript/evidence viewer, editable project brief, and deliverables checklist. | **Implemented** (`frontend/`) |
| **Browser Extension** | Chrome Extension Manifest V3 | Google Meet side panel for consent, tab audio transcription, live questions/evidence, and freelancer decisions. | **Implemented** (`extension/`) |
| **Backend Runtime** | Node.js, TypeScript, Express, `ws` | Session management, REST APIs, WebSocket audio streaming, and AI orchestration. | **Implemented** (`backend/`) |
| **AI / LLM** | Hugging Face Inference Providers (`router.huggingface.co/v1`) | Context-aware clarification question generation and structured scope decision proposals (`HF_MODEL`, default `Qwen/Qwen2.5-7B-Instruct`). | **Implemented** (`backend/`) |
| **Live Transcription** | Deepgram Streaming WebSocket (`nova-3`) + `mock` | Real-time streaming transcription returning interim and finalized segments (`is_final`). | **Implemented** (`backend/`) |
| **Validation** | `zod` | Strict runtime schema validation for LLM structured outputs, env vars, and API payloads. | **Implemented** (`backend/`) |

---

## 8. Repository Structure

```text
BriefReady/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── app.ts
│       ├── server.ts
│       ├── config/
│       │   └── env.ts
│       ├── routes/
│       │   └── sessionRoutes.ts
│       ├── schemas/
│       │   └── aiSchemas.ts
│       ├── services/
│       │   ├── DuplicateSuppressionService.ts
│       │   ├── HuggingFaceService.ts
│       │   ├── QuestionGenerationService.ts
│       │   ├── ScopeDecisionService.ts
│       │   ├── SourceEvidenceService.ts
│       │   └── TranscriptionService.ts
│       ├── tests/
│       │   └── reliability.test.ts
│       ├── types/
│       │   └── domain.ts
│       └── ws/
│           └── transcriptionWs.ts
├── extension/
│   ├── package.json
│   ├── public/
│   │   ├── background.js
│   │   └── manifest.json
│   └── src/
│       ├── App.tsx
│       ├── main.tsx
│       └── styles.css
├── frontend/
│   ├── package.json
│   ├── index.html
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx
│       ├── main.tsx
│       └── styles.css
└── docs/
    ├── ARCHITECTURE.md
    ├── BACKEND_API.md
    ├── DEVELOPMENT_ROADMAP.md
    └── TEAM_WORK_DISTRIBUTION.md
```

| Path | Description |
| --- | --- |
| `backend/` | Node.js + TypeScript backend, Hugging Face LLM integration, `Zod` schemas, source evidence verification, duplicate suppression, streaming STT, and reliability tests. |
| `extension/` | Chrome Manifest V3 Google Meet side panel with consent confirmation, tab audio capture, and live session review. |
| [docs/BACKEND_API.md](docs/BACKEND_API.md) | Complete backend setup, environment variables, Hugging Face & Deepgram integration details, REST/WebSocket contracts, and test guide. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture breakdown, data flows, and validation rules. |
| [docs/TEAM_WORK_DISTRIBUTION.md](docs/TEAM_WORK_DISTRIBUTION.md) | Individual responsibilities, feature ownership matrix, coordination plan, and tasks. |
| [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) | Implemented vs. pending features, milestones, and integration plan. |

---

## 9. Installation and Setup

### Prerequisites

- **Git**
- **Node.js** (tested on `v24.17.0`) and **npm** (tested on `11.13.0`)
- **Hugging Face User Access Token** (`HF_API_TOKEN`, backend-only)
- **Deepgram API Key** (`DEEPGRAM_API_KEY`, backend-only when `STT_PROVIDER=deepgram`; or use `STT_PROVIDER=mock` for offline development)
- **Google Chrome** (for the planned Chrome Extension once built)

### Clone & Start Backend

```bash
git clone https://github.com/jayesh-durge/BriefReady.git
cd BriefReady/backend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run build
npm start
```

### Start the Web App

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The app connects to `http://localhost:4000/api` by default; change the backend API URL from **Connection settings** when needed. Hugging Face and transcription provider credentials remain backend-only.

### Build and Load the Chrome Extension

```bash
cd extension
npm install
npm run build
```

In Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `extension/dist`. Open a Google Meet tab and click the BriefReady toolbar icon to open the side panel. Configure the backend URL in the panel if it is not `http://localhost:4000/api`, then confirm participant consent before starting capture. Live Deepgram transcription also requires `DEEPGRAM_API_KEY` in the backend environment; Hugging Face analysis requires `HF_API_TOKEN`.

---

## 10. Environment Variables

Backend environment template: [backend/.env.example](backend/.env.example) (never commit `.env` or real secrets).

| Variable | Description |
| --- | --- |
| `PORT` | Backend HTTP/WebSocket port (default `4000`). |
| `CORS_ORIGIN` | Allowed frontend origin(s), comma-separated (default `http://localhost:5173`; `chrome-extension://*` allowed). |
| `HF_API_TOKEN` | Backend-only Hugging Face API token. |
| `HF_API_URL` | Hugging Face OpenAI-compatible router URL (default `https://router.huggingface.co/v1/chat/completions`). |
| `HF_MODEL` | Configurable Hugging Face model ID (default `Qwen/Qwen2.5-7B-Instruct`). |
| `HF_TIMEOUT_MS` | Hugging Face request timeout in ms (default `15000`). |
| `STT_PROVIDER` | Streaming Speech-to-Text provider (`deepgram` or `mock`). |
| `DEEPGRAM_API_KEY` | Backend-only Deepgram API key. |
| `DEEPGRAM_MODEL` | Deepgram streaming model (default `nova-3`). |
| `DEEPGRAM_LANGUAGE` | Transcription language code (default `en-US`). |

---

## 11. API Documentation

Implemented backend REST endpoints under `/api` and WebSocket streaming at `/ws/transcription`:

- `GET /api/health` — Non-secret server and provider configuration status.
- `POST /api/sessions` & `GET /api/sessions/:sessionId` — Create and retrieve scope sessions.
- `POST /api/sessions/:sessionId/consent` — Confirm/revoke participant consent.
- `POST /api/sessions/:sessionId/transcription/start` & `/reconnect` — Consent-gated live STT stream lifecycle.
- `POST /api/sessions/:sessionId/transcript` & `/analyze-text` & `/questions/generate` — Transcript ingestion and AI analysis.
- `GET /api/sessions/:sessionId/decisions` — Retrieve open scope decisions, questions, and proposals.
- `POST /api/sessions/:sessionId/decisions/:decisionId/approve` & `/reject` — Freelancer approval/rejection actions.
- `PATCH /api/sessions/:sessionId/brief` — Manual project brief & deliverables editing.
- `POST /api/sessions/:sessionId/stop` — Terminate session and clean up STT resources.
- `WS /ws/transcription?sessionId=...` — Consent-gated binary audio streaming & real-time session events.

See [docs/BACKEND_API.md](docs/BACKEND_API.md) for full request/response schemas and status codes.

---

## 12. Team Work Distribution

Team **Epoch Zero** divides ownership cleanly across product/requirements, frontend/extension UI, and backend/AI/transcription reliability:

| Teammate | Primary Role | Core Focus Areas |
| --- | --- | --- |
| **Keshava Kathane** | Product Planning, Research, Requirements Analysis & Documentation | Requirement categories (`Confirmed`, `Unclear`, `Missing`), question prioritization rules, brief schema/fields, anonymized sample requests, test scenarios, demo script, docs. |
| **Jayesh Durge** | Frontend Development, UI/UX & Chrome Extension Interface | React/Vite/TypeScript web app, pasted-request review UI, Google Meet Chrome Extension side panel, transcript & evidence display, brief editing, approval controls, loading/error states. |
| **Kamal Hariramani** | Backend Development, Live Transcription, Hugging Face AI & Reliability Testing | Node.js/TypeScript backend APIs, streaming STT integration, Hugging Face LLM integration, `Zod` validation, source quote verification, duplicate suppression, reliability test cases. |

For the full feature ownership matrix, coordination rules, and P0/P1/P2 GitHub task breakdown, see [docs/TEAM_WORK_DISTRIBUTION.md](docs/TEAM_WORK_DISTRIBUTION.md).

---

## 13. Development Roadmap

- **Implemented:** Documentation baseline (`README.md`, `docs/`) and the Node.js/TypeScript backend (`backend/`) with Hugging Face LLM integration, `Zod` validation, source evidence verification, duplicate suppression, streaming Deepgram/`mock` STT, REST/WebSocket APIs, and 13 automated reliability tests.
- **Planned / Pending:** React + Vite + TypeScript web frontend, Google Meet Chrome Extension side panel, and full cross-component integration & demo rehearsal.

See [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) for milestone details.

---

## 14. Testing

Verified automated reliability and API integration tests live in `backend/src/tests/reliability.test.ts` (`node:test`):

```bash
cd backend
npm test
```

Latest verified run: **13 passed, 0 failed**, covering:
- Clear deadline extraction vs. vague deadline question generation (rejecting hallucinated dates).
- Missing content ownership kept open in `openScopeDecisions`.
- Conflicting dates held unresolved until explicit freelancer resolution.
- Duplicate clarification question suppression across repeated mentions.
- Invalid Hugging Face responses rejected by `Zod`, fabricated quotes rejected by `SourceEvidenceService`, and retryable `504` timeout handling.
- Dropped STT connection recovery, freelancer approval gate, session cleanup, consent enforcement (`403`), out-of-order segment ordering, WebSocket audio forwarding, and secret redaction.

---

## 15. Privacy and Security

Implemented backend safeguards + planned client safeguards:
- **Explicit Participant Consent:** Backend REST (`POST /api/sessions/:id/transcription/start` returns `403 CONSENT_REQUIRED`) and WebSocket (`/ws/transcription`) block live streaming unless `consentConfirmed === true`.
- **Backend-Only Credentials:** `HF_API_TOKEN` and `DEEPGRAM_API_KEY` reside strictly on the backend and are redacted via `sanitizeErrorMessage` in error payloads.
- **No Raw Audio Storage:** Binary audio frames are forwarded directly to the active STT stream without storing raw audio files or buffers.
- **Human-in-the-Loop Gate:** AI proposals never modify `ProjectBrief` fields or `confirmedDeliverables` without explicit freelancer approval.

---

## 16. Limitations

- **Frontend & Extension Pending:** React/Vite frontend and Google Meet Chrome Extension UI are not yet committed in this repository.
- **In-Memory Session State:** Backend currently keeps sessions in memory (`Map<string, ScopeSession>`) as appropriate for the hackathon MVP without a database.
- **Single-platform extension target:** Live meeting support is scoped to a Google Meet Chrome Extension; other conferencing platforms are out of scope for the hackathon MVP.
- **Network and third-party API dependency:** Live transcription and AI question generation depend on Deepgram and Hugging Face inference availability, latency, and valid API credentials.

---

## 17. Future Scope

Potential post-hackathon enhancements (planned future possibilities only):
- Multilingual live transcription and cross-language scope summaries.
- Support for additional meeting platforms (Zoom, Microsoft Teams).
- Smarter adaptive question prioritization based on project type and budget impact.
- Project brief version history, revision diffs, and client-ready export formats.

---

## 18. Contributors

**Team Epoch Zero**

- **Keshava Kathane** — Product Planning, Research, Requirements Analysis & Documentation
- **Jayesh Durge** — Frontend Development, UI/UX & Chrome Extension Interface
- **Kamal Hariramani** — Backend Development, Live Transcription, Hugging Face AI Integration & Reliability Testing

---

## 19. License

No `LICENSE` file is currently present in the repository (`license: null` in repository metadata). A license should be added by the repository maintainers before public distribution.
