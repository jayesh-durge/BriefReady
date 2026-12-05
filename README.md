# BriefReady Live

> **Ask the right scope questions while the client is still on the call.**

**Team:** Epoch Zero  
**Repository:** [https://github.com/jayesh-durge/BriefReady](https://github.com/jayesh-durge/BriefReady)  
**Repository Status:** Initialized (Documentation baseline created; application code not yet committed)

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
> **Repository Truth Notice:** At the time of writing, `https://github.com/jayesh-durge/BriefReady.git` contains no application source code, `package.json` files, or build artifacts yet. This README accurately separates the verified current state (**documentation baseline only**) from the **planned implementation** described in the project proposal.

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

- Initial repository setup and project documentation (`README.md` and `docs/` planning specifications).
- *No frontend, Chrome Extension, backend, transcription, or AI code is currently implemented in the repository.*

### Planned Features (From Project Proposal — Not Yet Implemented)

| Feature | Description | Status |
| --- | --- | --- |
| **Google Meet Chrome Extension** | Side panel interface inside Google Meet to view live transcript segments, questions, and scope status during calls. | Planned |
| **Live Transcription with Consent** | Streaming Speech-to-Text integration that starts only after participant permission is obtained and processes finalized transcript segments. | Planned |
| **AI-Generated Clarification Questions** | Backend Hugging Face LLM integration that generates prioritized, context-aware follow-up questions while tracking open scope decisions. | Planned |
| **Source Transcript Evidence** | Verifies proposed decisions and quotes against actual transcript text before displaying them to the user. | Planned |
| **Human Decision Approval** | Freelancer approval gate ensuring vague, conflicting, or unverified AI suggestions never alter confirmed scope automatically. | Planned |
| **Editable Project Brief** | Structured brief editor capturing project goals, scope boundaries, timelines, ownership, and open questions. | Planned |
| **Confirmed Deliverables Checklist** | Explicit checklist of deliverables approved by the freelancer. | Planned |
| **Pasted Client-Request Review** | Web application workflow allowing freelancers to paste emails, chat messages, or RFPs for scope gap analysis. | Planned |

---

## 5. System Architecture

Because no runtime source files exist in the repository yet, the architecture below represents the **planned target architecture** defined in the project proposal and detailed in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```mermaid
flowchart LR
    subgraph ClientSide["Client Interfaces (Planned)"]
        WebApp["React + Vite + TypeScript Web App<br/>(Pasted Request Review & Brief Editor)"]
        Extension["Google Meet Chrome Extension<br/>(Side Panel UI & Consent Control)"]
    end

    subgraph Backend["Backend Services — Node.js + TypeScript (Planned)"]
        API["REST / Streaming API<br/>(Session & Scope Management)"]
        STT["Streaming Speech-to-Text<br/>Provider Integration"]
        HF["Hugging Face Inference API<br/>(Context-Aware LLM)"]
        Pipeline["Validation & Reliability Pipeline<br/>(Zod Schema + Source Quote Check +<br/>Duplicate Suppression)"]
    end

    HumanGate{{"Freelancer Approval Gate<br/>(Human-in-the-Loop)"}}
    Brief["Editable Project Brief &<br/>Confirmed Deliverables Checklist"]

    Extension -->|"Consent + Audio / Session Events"| API
    WebApp -->|"Pasted Client Request / Brief Edits"| API
    API -->|"Audio Stream"| STT
    STT -->|"Finalized Transcript Segments"| API
    API -->|"Transcript + Open Decisions Context"| HF
    HF -->|"Structured Output"| Pipeline
    Pipeline -->|"Verified Questions & Proposed Decisions"| ClientSide
    ClientSide -->|"Approve / Edit / Reject"| HumanGate
    HumanGate -->|"Confirmed Scope Only"| Brief
```

> **Note:** Exact API endpoints, internal module paths, and specific Speech-to-Text / Hugging Face model identifiers are intentionally not fabricated here and will be added once implemented and verified in code.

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

No `package.json` or configuration files exist in the repository yet. The table below documents the **planned technology stack** specified in the project proposal:

| Layer | Planned Technology | Purpose | Repo Status |
| --- | --- | --- | --- |
| **Frontend Web App** | React, Vite, TypeScript | Pasted client-request review UI, transcript/evidence viewer, editable project brief, and deliverables checklist. | Planned |
| **Browser Extension** | Chrome Extension (Google Meet Side Panel) | In-call companion interface for consent, live transcript segments, and clarification prompts. | Planned |
| **Backend Runtime** | Node.js, TypeScript | Session management, API endpoints, transcription orchestration, and AI pipeline hosting. | Planned |
| **AI / LLM** | Hugging Face Inference API | Context-aware clarification question generation and structured scope decision proposals. | Planned (Agreed Provider) |
| **Live Transcription** | Streaming Speech-to-Text (STT) Provider | Real-time transcription returning finalized transcript segments (exact provider TBD during backend setup). | Planned |
| **Validation** | Zod | Strict runtime schema validation for structured LLM outputs. | Planned |

---

## 8. Repository Structure

### Current Actual Structure

```text
BriefReady/
├── README.md
└── docs/
    ├── ARCHITECTURE.md
    ├── DEVELOPMENT_ROADMAP.md
    └── TEAM_WORK_DISTRIBUTION.md
```

| Path | Description |
| --- | --- |
| `README.md` | Project overview, setup status, architecture summary, team roles, and documentation index. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Detailed breakdown of the current state vs. planned target architecture, data flows, and validation rules. |
| [docs/TEAM_WORK_DISTRIBUTION.md](docs/TEAM_WORK_DISTRIBUTION.md) | Individual responsibilities, feature ownership matrix, coordination plan, and prioritized tasks for all three teammates. |
| [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) | Implemented vs. pending features, milestones, and integration plan. |

---

## 9. Installation and Setup

### Prerequisites (Planned)

- **Git**
- **Node.js** (LTS version recommended once Node/TypeScript projects are scaffolded)
- **npm** (or package manager chosen when `package.json` is initialized)
- **Google Chrome** (for loading the unpacked Chrome Extension once built)
- **Hugging Face Account / API Token** (backend-only) and **Streaming STT Provider Credentials** (once selected)

### Clone Repository

```bash
git clone https://github.com/jayesh-durge/BriefReady.git
cd BriefReady
```

### Install, Run, and Build Status

> [!IMPORTANT]
> **Not Yet Configured:** Because the repository currently contains only documentation (no `package.json`, backend entry point, Vite config, or Chrome Extension `manifest.json`), dependency installation, frontend/backend start scripts, and unpacked extension loading commands do not exist yet.
>
> Once frontend, backend, and extension packages are initialized and committed, this section will be updated with the exact verified commands from `package.json`.

---

## 10. Environment Variables

No `.env`, `.env.example`, or configuration-loading code currently exists in the repository, so **no environment variable names are verified in code yet**.

Per security requirements, once backend configuration is implemented:
- All AI (Hugging Face) and Speech-to-Text API tokens/secrets **must reside strictly on the backend** and never be bundled into the React frontend or Chrome Extension.
- A verified `.env.example` (containing placeholder keys only, never real secrets) will be committed alongside the backend service.

---

## 11. API Documentation

**No API endpoints are implemented in the repository yet.**

Planned backend API responsibilities (to be specified with exact routes, request schemas, and `Zod`-validated response contracts when implemented):
- Session lifecycle management (start/stop session, participant consent state).
- Ingestion of pasted client requests and finalized live transcript segments.
- Triggering and returning validated clarification questions, source quote evidence, and open scope decisions.
- Explicit freelancer decision approval/rejection and project brief / deliverables checklist updates.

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

- **Implemented:** Repository initialization and project documentation baseline (`README.md`, `docs/ARCHITECTURE.md`, `docs/TEAM_WORK_DISTRIBUTION.md`, `docs/DEVELOPMENT_ROADMAP.md`).
- **In Progress:** Requirements definition and initial codebase scaffolding.
- **Planned:** Core MVP (pasted-request review + backend + Hugging Face + `Zod` + brief editor), Live Meeting Integration (Chrome Extension + streaming STT + consent flow), Reliability Hardening (quote verification, duplicate suppression, conflict handling, disconnect recovery), and Final Hackathon Demo.

See [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) for milestone details.

---

## 14. Testing

**No automated test suite or test scripts exist in the repository yet.**

Planned reliability and integration testing (detailed in [docs/TEAM_WORK_DISTRIBUTION.md](docs/TEAM_WORK_DISTRIBUTION.md)) covers:
- Delayed or out-of-order finalized transcript segments.
- Duplicate clarification question suppression.
- Conflicting client answers kept unresolved until freelancer review.
- Missing deadlines and missing content ownership detection.
- Invalid/malformed AI responses caught by `Zod` validation.
- Speech-to-Text disconnection, API timeout, and recovery handling.

---

## 15. Privacy and Security

Planned privacy and security safeguards built into the design:
- **Explicit Participant Consent:** Live transcription must not begin until meeting participant permission is confirmed.
- **Backend-Only Credentials:** Hugging Face and Speech-to-Text API keys are stored strictly on the backend—never exposed in client-side React code or the Chrome Extension.
- **Finalized Segment Handling:** Transcript processing operates on finalized segments with session-scoped context.
- **Human-in-the-Loop Gate:** AI proposals never modify confirmed deliverables or project scope without explicit freelancer approval.

---

## 16. Limitations

- **Pre-implementation state:** Application code (frontend, Chrome Extension, backend, transcription, AI integration, and tests) has not been committed yet.
- **Single-platform extension target:** Live meeting support is scoped to a Google Meet Chrome Extension; other conferencing platforms are out of scope for the hackathon MVP.
- **Network and third-party API dependency:** Live transcription and AI question generation will depend on external STT and Hugging Face inference availability and latency.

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
