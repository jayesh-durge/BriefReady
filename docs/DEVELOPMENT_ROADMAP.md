# Development Roadmap — BriefReady Live

**Team:** Epoch Zero  
**Repository:** [https://github.com/jayesh-durge/BriefReady](https://github.com/jayesh-durge/BriefReady)  
**Last Verified State:** Backend, Hugging Face AI pipeline, `Zod` validation, source evidence verification, duplicate suppression, streaming STT adapter, REST/WebSocket APIs, 18 automated tests, React web app, and Chrome MV3 Meet side panel are implemented. Credential-backed live Meet transcription still requires a Chrome load-unpacked run with backend provider keys.

---

## 1. Feature Status Summary

### Implemented (Verified in Repository)
- Git repository initialization (`main`, `kamal/backend-ai`).
- Documentation baseline & backend API guide (`README.md`, `docs/ARCHITECTURE.md`, `docs/BACKEND_API.md`, `docs/TEAM_WORK_DISTRIBUTION.md`, `docs/DEVELOPMENT_ROADMAP.md`).
- **Backend & AI Pipeline (`backend/`):**
  - Node.js + TypeScript Express REST API & WebSocket server (`/api/*`, `/ws/transcription`).
  - Hugging Face Inference Providers LLM integration (`HuggingFaceService`) with configurable `HF_MODEL` and timeout handling.
  - `Zod` structured output & request validation (`aiSchemas.ts`).
  - Source evidence verification & conflict detection (`SourceEvidenceService`).
  - Duplicate clarification question suppression (`DuplicateSuppressionService`).
  - Human-in-the-loop approval & `ProjectBrief` management (`ScopeDecisionService`).
  - Consent-gated streaming STT adapter (`TranscriptionService`: `DeepgramStreamingClient` + `mock` mode).
  - 18 passing automated reliability & integration tests (`npm test`).
- **Web App (`frontend/`):**
  - React + Vite + TypeScript pasted-request scope review connected to the backend REST API.
  - Source transcript, prioritized clarification questions, evidence quotes, decision review, and editable project brief.
- **Chrome Extension (`extension/`):**
  - Manifest V3 side panel with toolbar action, backend/session persistence, and participant-consent confirmation.
  - User-initiated Meet tab audio capture resampled to mono 16 kHz linear PCM and streamed over the consent-gated WebSocket.
  - Live transcript/question display, reconnect/error states, and freelancer approve/reject actions.

### Partially Implemented
- *None*.

### Pending / Planned Features
| Category | Feature | Primary Owner | Priority |
| --- | --- | --- | --- |
| **Product Spec** | Requirement categories (`Confirmed`, `Unclear`, `Missing`), question priorities, sample client requests | Keshava Kathane | P0 |
| **Web App MVP** | React + Vite + TypeScript app, pasted client-request review, evidence viewer, editable brief & deliverables checklist | Jayesh Durge | Implemented |
| **Chrome Extension** | Google Meet side panel UI, explicit participant consent gate, live audio capture, live transcript & question display | Jayesh Durge | Implemented; needs Chrome/provider-key live run |
| **Integration** | Unified Web App + Chrome Extension + Backend state sync, loading/error/recovery states | Jayesh Durge & Kamal Hariramani | Implemented; full credential-backed E2E dry run pending |
| **Demo & Polish** | Hackathon demo script, UI/accessibility polish, live end-to-end rehearsal with real HF/Deepgram keys | Keshava Kathane & Jayesh Durge | P1 / P2 |

---

## 2. Prioritized Development Milestones

### Milestone 1 (M1): Requirements Contract & Core MVP (P0)
**Goal:** Deliver a working end-to-end **pasted client-request review** flow with AI clarification questions, `Zod` validation, source quote evidence, human approval, and an editable brief.

- **Keshava Kathane:**
  - Finalize requirement categories (`Confirmed`, `Unclear`, `Missing`), question prioritization rules, and project brief fields.
  - Provide 5+ anonymized sample client requests containing intentional ambiguities, missing deadlines, unclear content ownership, and conflicts.
- **Kamal Hariramani:**
  - Initialize Node.js + TypeScript backend and `.env.example`.
  - Implement Hugging Face Inference API integration with open-decision context.
  - Implement `Zod` validation and source quote verification against input text.
  - Enforce explicit freelancer approval before updating confirmed brief items.
- **Jayesh Durge:**
  - Initialize React + Vite + TypeScript web frontend.
  - Build pasted client-request review UI, evidence quote display, and decision status badges.
  - Build editable project brief, confirmed deliverables checklist, and Approve/Edit/Reject controls.

**M1 Exit Criteria:**
- A freelancer can paste a sample client request in the web app, see `Zod`-validated clarification questions with verified source quotes, approve/edit decisions, and update the deliverables checklist.

---

### Milestone 2 (M2): Google Meet Extension & Live Transcription (P0 / P1)
**Goal:** Enable real-time clarification during live Google Meet calls with participant consent.

- **Jayesh Durge:**
  - Create Chrome Extension (`manifest.json` + Google Meet side panel UI).
  - Implement mandatory participant consent confirmation before transcription can start.
  - Render live finalized transcript segments, clarification prompts, evidence quotes, and approval controls in the side panel.
- **Kamal Hariramani:**
  - Integrate streaming Speech-to-Text provider on the backend.
  - Process finalized transcript segments in session order and trigger incremental Hugging Face scope analysis.
  - Keep session state synchronized so approved decisions appear in the project brief.

**M2 Exit Criteria:**
- Extension build passes and the unpacked Chrome side panel enforces consent, streams captured Meet tab audio to the backend, displays ordered finalized transcript segments and questions, and supports decision approval. A live provider-backed rehearsal remains a demo verification task requiring `DEEPGRAM_API_KEY` and `HF_API_TOKEN`.

---

### Milestone 3 (M3): Reliability Hardening & Edge-Case Testing (P1)
**Goal:** Ensure BriefReady Live behaves predictably under messy real-world calls and API failures.

- **Kamal Hariramani:**
  - Implement duplicate clarification question suppression across consecutive transcript segments.
  - Keep vague and conflicting client answers unresolved (`Unclear`) rather than guessing.
  - Handle Hugging Face API timeouts, malformed LLM responses, and dropped STT connections cleanly.
  - Build and run reliability tests covering:
    1. Delayed / out-of-order transcript segments
    2. Duplicate question suppression
    3. Conflicting client answers
    4. Missing deadlines and content ownership
    5. Invalid AI responses (`Zod` guard)
    6. STT disconnection and recovery
- **Jayesh Durge:**
  - Implement clear loading, retry, disconnected-stream, and error recovery states in both the Web App and Chrome Extension.
- **Keshava Kathane:**
  - Validate AI output quality and edge-case behaviors against acceptance criteria.

**M3 Exit Criteria:**
- All 6 reliability test scenarios are verified and passing; dropped connections or malformed AI outputs do not corrupt confirmed scope or crash the UI.

---

### Milestone 4 (M4): Integration Sync, Documentation Update & Hackathon Demo (P1 / P2)
**Goal:** Polish the product, update repository documentation to reflect real verified scripts/endpoints, and rehearse the hackathon pitch.

- **All Teammates:**
  - Run full end-to-end integration dry runs across Web App, Chrome Extension, and Backend.
- **Keshava Kathane:**
  - Finalize the timed demo script and judge walkthrough checklist.
  - Update `README.md` with verified install/start/test scripts, actual `.env.example` keys, and implemented API endpoints.
- **Jayesh Durge:**
  - Polish responsive layout, side-panel legibility, keyboard accessibility, and visual hierarchy.

**M4 Exit Criteria:**
- Clean demo dry run with zero console/server errors and accurate documentation matching implemented code.

---

## 3. Team Integration Plan

To prevent merge conflicts and blocked dependencies during the hackathon:

1. **Contract-First Alignment (Hour 0–2):**
   - Keshava publishes the brief schema and sample client requests.
   - Kamal and Jayesh agree on JSON shapes for sessions, transcript segments, clarification questions, source quotes, and approval actions before coding UI/API integration.
2. **Parallel Core Development (M1):**
   - Kamal builds backend + Hugging Face + `Zod` + quote checks with mock/CLI requests.
   - Jayesh builds React UI using the agreed TypeScript types (temporarily stubbed if needed until backend routes are ready), then switches directly to Kamal's live API.
3. **Vertical Slice Integration Checkpoints:**
   - **Checkpoint A:** Web App pasted-request review connected to live backend + Hugging Face.
   - **Checkpoint B:** Chrome Extension side panel connected to backend session + streaming STT.
   - **Checkpoint C:** Full reliability & edge-case dry run + demo rehearsal.
4. **Git Hygiene:**
   - Keep frontend, extension, backend, and docs changes cleanly separated per feature branch or scoped commits.
   - Never commit `.env` files, API keys, or secrets; always commit `.env.example` placeholders only.

---

## 4. Future Scope (Post-Hackathon Possibilities)

These items are **not part of the hackathon MVP** and are documented purely as future possibilities:
- Multilingual live transcription and cross-language brief generation.
- Support for additional meeting platforms (Zoom, Microsoft Teams).
- Adaptive question prioritization weighted by project category and estimated budget risk.
- Project brief revision history, diff tracking, and client-ready export formats (PDF/Markdown/Notion).
