# Development Roadmap — BriefReady Live

**Team:** Epoch Zero  
**Repository:** [https://github.com/jayesh-durge/BriefReady](https://github.com/jayesh-durge/BriefReady)  
**Last Verified State:** Documentation baseline only (no runtime code, `package.json`, or tests committed yet).

---

## 1. Feature Status Summary

### Implemented (Verified in Repository)
- Git repository initialization (`main` branch).
- Documentation baseline:
  - `README.md`
  - `docs/ARCHITECTURE.md`
  - `docs/TEAM_WORK_DISTRIBUTION.md`
  - `docs/DEVELOPMENT_ROADMAP.md`

### Partially Implemented
- *None* (application implementation has not started yet).

### Pending / Planned Features
All product capabilities below are **planned** and remain **Not Started**:

| Category | Feature | Primary Owner | Priority |
| --- | --- | --- | --- |
| **Product Spec** | Requirement categories (`Confirmed`, `Unclear`, `Missing`), question priorities, brief schema, sample client requests | Keshava Kathane | P0 |
| **Backend Core** | Node.js + TypeScript service, session & open scope decision APIs, `.env.example` | Kamal Hariramani | P0 |
| **AI & Validation** | Hugging Face LLM integration, `Zod` schema validation, source quote verification | Kamal Hariramani | P0 |
| **Web App MVP** | React + Vite + TypeScript app, pasted client-request review, evidence viewer, editable brief & deliverables checklist | Jayesh Durge | P0 |
| **Chrome Extension** | Google Meet side panel UI, explicit participant consent gate, live transcript & question display | Jayesh Durge | P0 |
| **Live Transcription** | Streaming Speech-to-Text integration, finalized segment ordering, session lifecycle | Kamal Hariramani | P0 |
| **Integration** | Unified Web App + Chrome Extension + Backend state sync, loading/error/recovery states | Jayesh Durge & Kamal Hariramani | P1 |
| **Reliability** | Duplicate question suppression, conflicting/vague hold, API timeout & STT disconnect recovery | Kamal Hariramani | P1 |
| **Testing** | Reliability test suite covering 6 key edge cases + end-to-end verification | Kamal Hariramani & Keshava Kathane | P1 |
| **Demo & Polish** | Hackathon demo script, UI/accessibility polish, documentation sync with real scripts | Keshava Kathane & Jayesh Durge | P1 / P2 |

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
- Opening Google Meet with the unpacked Chrome Extension allows starting transcription after consent, displaying ordered finalized transcript segments, surfacing live clarification questions, and approving scope items.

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
