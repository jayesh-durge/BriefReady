# Team Work Distribution — BriefReady Live

**Team:** Epoch Zero  
**Project:** BriefReady Live  
**Repository:** [https://github.com/jayesh-durge/BriefReady](https://github.com/jayesh-durge/BriefReady)  
**Baseline Status:** Repository initialized (no application code committed yet; all engineering tasks below are currently `Not Started`).

---

## 1. Individual Roles, Responsibilities & Deliverables

### Teammate 1 — Keshava Kathane
**Role:** Product Planning, Research, Requirements Analysis, and Documentation

#### Responsibilities
- Research real-world freelancer and small agency discovery-call pain points.
- Collect and anonymize realistic client request examples (vague, conflicting, missing deadlines/ownership).
- Define requirement categories: **Confirmed**, **Unclear**, and **Missing**.
- Define prioritization criteria for AI-generated clarification questions (high scope/budget/timeline impact first).
- Design the structured project brief schema and scope fields (goals, deliverables, timeline, ownership, exclusions, open decisions).
- Define clear acceptance criteria for AI output quality and human-approval behavior.
- Prepare end-to-end test scenarios and the live hackathon demo script/workflow.
- Maintain repository documentation and coordinate requirement contracts with Frontend and Backend teammates.

#### Deliverables
- Requirement specification (`Confirmed` / `Unclear` / `Missing` definitions & scope rules).
- Anonymized sample client requests dataset for testing and demo.
- Clarification question prioritization rubric.
- Project brief structure & acceptance criteria specification.
- Hackathon demo script and walkthrough checklist.
- Maintained project documentation (`docs/` and `README.md` updates).

---

### Teammate 2 — Jayesh Durge
**Role:** Frontend Development, UI/UX, and Chrome Extension Interface

#### Responsibilities
- Scaffold and develop the React + Vite + TypeScript web application.
- Build the pasted client-request review interface for asynchronous scope analysis.
- Build the Google Meet Chrome Extension side panel interface (including participant consent trigger/status).
- Display ordered transcript segments and AI-generated clarification questions clearly.
- Display source transcript evidence quotes and decision statuses (`Confirmed`, `Unclear`, `Missing`, pending approval).
- Implement editable project brief sections, confirmed deliverables checklist, and freelancer approval/rejection controls.
- Integrate both the web app and Chrome Extension UI with backend APIs.
- Implement robust loading, empty, error, disconnection, and recovery UI states.
- Ensure accessibility (keyboard navigation, readable contrast, clear status indicators) and responsive layout.

#### Deliverables
- React + Vite + TypeScript web application interface.
- Google Meet Chrome Extension side panel UI.
- Transcript segment and clarification question display components with source evidence highlighting.
- Editable project brief and confirmed deliverables checklist with human approval controls.
- End-to-end frontend-to-backend integration with error/recovery states.

---

### Teammate 3 — Kamal Hariramani
**Role:** Backend Development, Live Transcription, Hugging Face AI Integration, and Reliability Testing

#### A. Backend Development
- Scaffold and develop Node.js + TypeScript backend services.
- Build APIs for session management, pasted-request analysis, transcript segment ingestion, AI question generation, and freelancer decision updates.
- Connect both the web frontend and Chrome Extension to backend services.
- Manage call sessions and open scope decisions state.
- Implement structured error handling, timeouts, and backend-only configuration management.

#### B. Live Transcription
- Integrate a streaming Speech-to-Text (STT) provider.
- Process finalized transcript segments only (avoiding unstable interim noise in AI triggers).
- Handle transcription delays, network drops, and connection failures gracefully.
- Maintain transcript segment ordering and clean session start/stop lifecycle.

#### C. Hugging Face AI Integration
- Integrate the selected Hugging Face Inference API/model on the backend.
- Generate context-aware clarification questions from finalized transcript segments and pasted client requests.
- Include existing open scope decisions in the AI prompt context so questions stay relevant.
- Generate structured proposed scope decisions paired with exact source evidence quotes.
- Keep Hugging Face credentials strictly on the backend.
- Avoid hardcoding unverified model assumptions; make model selection configurable and verifiable.

#### D. Validation and Reliability
- Use `Zod` for strict runtime validation of all AI/LLM structured outputs.
- Verify proposed source quotes directly against actual transcript/request text before surfacing to UI.
- Prevent repeated/duplicate clarification questions across incoming transcript segments.
- Keep vague and conflicting client decisions unresolved until clarified.
- Enforce the freelancer approval gate before any confirmed scope or deliverable is updated.
- Handle Hugging Face/STT API timeouts, malformed LLM responses, and dropped connections cleanly.

#### E. Testing
- Test delayed or out-of-order finalized transcript segments.
- Test duplicate clarification question suppression.
- Test conflicting client answers within a session.
- Test detection of missing deadlines and unclear content/asset ownership.
- Test invalid/malformed AI responses against `Zod` schema guards.
- Test transcription disconnections and session recovery.

#### Deliverables
- Node.js + TypeScript backend API service.
- Streaming Speech-to-Text transcription integration.
- Hugging Face Inference API integration.
- `Zod` structured output schemas and validation layer.
- Source quote verification and duplicate question suppression modules.
- Automated/scripted reliability test suite covering failure and edge cases.

---

## 2. Team Coordination & Collaboration Model

1. **Requirements Contract First:** **Keshava Kathane** defines requirement categories (`Confirmed`, `Unclear`, `Missing`), brief fields, question priorities, and expected structured AI output examples before/alongside backend and frontend implementation.
2. **Backend & AI Pipeline:** **Kamal Hariramani** implements the backend APIs, streaming STT pipeline, Hugging Face integration, `Zod` validation, source quote verification, and duplicate suppression matching Keshava's output contract.
3. **Frontend & Extension UI:** **Jayesh Durge** builds the web interface and Chrome Extension side panel consuming Kamal's backend APIs and rendering Keshava's brief structure and evidence states.
4. **Joint Integration & Demo:** All three teammates collaborate on end-to-end integration testing, edge-case validation, and the final hackathon demo.

---

## 3. Feature Ownership & Responsibility Matrix

Each feature has **one primary owner** to avoid duplicate or ambiguous ownership.

| Feature | Primary Owner | Supporting Teammate | Dependencies | Deliverable | Current Status |
| --- | --- | --- | --- | --- | --- |
| Requirement Categories & Brief Spec | Keshava Kathane | Kamal Hariramani | None | Requirement spec & brief schema | Not Started |
| Sample Client Requests & Question Priorities | Keshava Kathane | Jayesh Durge | Requirement spec | Anonymized test requests & priority rubric | Not Started |
| Demo Script & Acceptance Criteria | Keshava Kathane | Jayesh Durge, Kamal Hariramani | All MVP features | Demo script & acceptance checklist | Not Started |
| Web App Shell & Pasted-Request Review UI | Jayesh Durge | Keshava Kathane | Brief spec, Backend analysis API | React/Vite/TS pasted-request page | Not Started |
| Editable Project Brief & Deliverables Checklist UI | Jayesh Durge | Keshava Kathane | Brief spec, Approval API | Brief editor & checklist components | Not Started |
| Transcript, Question & Evidence Display + Approval Controls | Jayesh Durge | Kamal Hariramani | Backend response schema | Evidence cards & approve/reject controls | Not Started |
| Google Meet Chrome Extension Side Panel & Consent UI | Jayesh Durge | Kamal Hariramani | Session & STT APIs | Chrome Extension side panel (`manifest.json` + UI) | Not Started |
| Backend Core API & Session/Open-Decision State | Kamal Hariramani | Jayesh Durge | Brief spec | Node.js/TS backend service & API contracts | Not Started |
| Hugging Face LLM Integration | Kamal Hariramani | Keshava Kathane | Backend API, Question priority spec | Context-aware question & decision generator | Not Started |
| `Zod` Validation, Quote Verification & Duplicate Suppression | Kamal Hariramani | Keshava Kathane | Hugging Face LLM output | Validation & reliability pipeline | Not Started |
| Live Streaming STT Transcription & Ordering | Kamal Hariramani | Jayesh Durge | Backend session lifecycle, Extension consent | Streaming STT handler & segment ordering | Not Started |
| Reliability & Edge-Case Test Suite | Kamal Hariramani | Keshava Kathane | Backend + AI + STT pipeline | Reliability tests for timeouts, conflicts, duplicates | Not Started |

---

## 4. Actionable Task Breakdown (GitHub Issues Plan)

> All tasks below reflect planned hackathon work and are currently **Not Started** (no code exists in the repository yet).

### Group 1: Core MVP

#### Issue 1: Define Requirement Categories, Brief Schema & Question Priorities
- **Assigned Teammate:** Keshava Kathane
- **Priority:** P0
- **Dependencies:** None
- **Description:** Define exact rules for `Confirmed`, `Unclear`, and `Missing` items, project brief fields (goals, deliverables, deadlines, ownership, exclusions), and ranking rules for clarification questions.
- **Acceptance Criteria:**
  - Documented specification defines all brief fields and status transitions.
  - At least 5 anonymized sample client requests cover missing deadlines, vague UI requests, unclear content ownership, and conflicting statements.
  - Both Frontend and Backend teammates sign off on the data fields.
- **Expected Output:** Requirements & sample dataset document in `docs/`.

#### Issue 2: Scaffold Backend Service & Session / Scope Management APIs
- **Assigned Teammate:** Kamal Hariramani
- **Priority:** P0
- **Dependencies:** Issue 1
- **Description:** Initialize the Node.js + TypeScript backend, configure `.env.example` (no secrets), and implement core session state, open scope decisions tracking, and brief update APIs.
- **Acceptance Criteria:**
  - Backend starts cleanly with TypeScript build/dev scripts in `package.json`.
  - Session state tracks transcript segments, open questions, proposed decisions, and approved brief items.
  - Freelancer approval is strictly required before any item moves to confirmed scope.
- **Expected Output:** Working backend package with documented endpoints and `.env.example`.

#### Issue 3: Implement Hugging Face Inference Integration & Prompt Context
- **Assigned Teammate:** Kamal Hariramani
- **Priority:** P0
- **Dependencies:** Issue 1, Issue 2
- **Description:** Connect backend to the Hugging Face Inference API to analyze pasted requests or finalized transcript segments alongside open scope decisions, returning structured clarification questions and proposed decisions with source quotes.
- **Acceptance Criteria:**
  - Hugging Face token is read exclusively from backend environment variables.
  - Prompt includes existing open scope decisions to maintain context.
  - Handles API errors and timeouts without crashing the backend.
- **Expected Output:** Hugging Face LLM service module on the backend.

#### Issue 4: Implement `Zod` Validation & Source Quote Verification
- **Assigned Teammate:** Kamal Hariramani
- **Priority:** P0
- **Dependencies:** Issue 3
- **Description:** Enforce strict `Zod` schemas on Hugging Face outputs and verify that every proposed source quote matches actual transcript/request text; keep vague or conflicting items unresolved.
- **Acceptance Criteria:**
  - Malformed or non-conforming LLM outputs are caught and handled safely.
  - Proposed decisions without valid matching source quotes are flagged/rejected.
  - Conflicting or vague answers remain `Unclear` / unresolved rather than auto-confirmed.
- **Expected Output:** `Zod` schema definitions and quote verification utility.

#### Issue 5: Scaffold React + Vite + TypeScript Web App & Pasted-Request Review UI
- **Assigned Teammate:** Jayesh Durge
- **Priority:** P0
- **Dependencies:** Issue 1
- **Description:** Initialize the React + Vite + TypeScript frontend and build the pasted client-request submission page displaying `Confirmed`, `Unclear`, and `Missing` items, clarification questions, and source quotes.
- **Acceptance Criteria:**
  - Frontend builds and runs cleanly via `package.json` scripts.
  - Users can paste a client request, submit it to the backend, and inspect questions with source quote evidence.
  - Loading and API error states are clearly presented.
- **Expected Output:** Web application UI for pasted client-request review.

#### Issue 6: Build Editable Project Brief, Deliverables Checklist & Approval Controls
- **Assigned Teammate:** Jayesh Durge
- **Priority:** P0
- **Dependencies:** Issue 2, Issue 5
- **Description:** Implement UI controls allowing freelancers to approve, edit, or reject proposed scope decisions, manually edit project brief fields, and manage the confirmed deliverables checklist.
- **Acceptance Criteria:**
  - Proposed decisions show explicit Approve / Edit / Reject controls.
  - Approving a decision updates the project brief and deliverables checklist via backend state.
  - Unapproved AI suggestions remain visually distinct from confirmed deliverables.
- **Expected Output:** Interactive project brief editor and deliverables checklist UI.

---

### Group 2: Integration (Live Google Meet & Transcription)

#### Issue 7: Build Google Meet Chrome Extension Side Panel & Consent Flow
- **Assigned Teammate:** Jayesh Durge
- **Priority:** P0
- **Dependencies:** Issue 2
- **Description:** Create the Chrome Extension (`manifest.json` + side panel UI) for Google Meet with explicit participant consent confirmation before starting live transcription, plus display for transcript segments and clarification prompts.
- **Acceptance Criteria:**
  - Extension loads unpacked in Chrome and opens as a side panel on Google Meet.
  - Transcription cannot start until the consent confirmation checkbox/action is completed.
  - Side panel displays live finalized transcript segments, clarification questions, evidence quotes, and decision statuses.
- **Expected Output:** Chrome Extension directory with `manifest.json` and side panel UI.

#### Issue 8: Integrate Streaming Speech-to-Text & Finalized Segment Lifecycle
- **Assigned Teammate:** Kamal Hariramani
- **Priority:** P0
- **Dependencies:** Issue 2, Issue 7
- **Description:** Connect backend to the selected streaming STT provider, accept audio/stream events only when session consent is active, and process finalized transcript segments in strict session order.
- **Acceptance Criteria:**
  - Only finalized transcript segments trigger AI scope analysis.
  - Transcript segments preserve sequence order and timestamps per session.
  - Session stop/start cleanly closes or resets STT connections.
- **Expected Output:** Streaming STT service and session segment pipeline.

#### Issue 9: Connect Web App, Chrome Extension & Backend End-to-End
- **Assigned Teammate:** Jayesh Durge (with Kamal Hariramani)
- **Priority:** P1
- **Dependencies:** Issue 5, Issue 6, Issue 7, Issue 8
- **Description:** Wire real-time extension session updates to the backend and synchronize approved scope items with the web app's editable project brief and deliverables checklist.
- **Acceptance Criteria:**
  - Actions taken in the Chrome Extension side panel persist on the backend and appear in the brief view.
  - Loading, empty, and error recovery states function smoothly across both interfaces.
- **Expected Output:** Unified end-to-end flow between Extension, Web App, and Backend.

---

### Group 3: Reliability & Edge-Case Hardening

#### Issue 10: Implement Duplicate Clarification Question Suppression
- **Assigned Teammate:** Kamal Hariramani
- **Priority:** P1
- **Dependencies:** Issue 3, Issue 4
- **Description:** Prevent the AI pipeline from repeatedly surfacing questions that are already open, recently asked, or resolved within the same session.
- **Acceptance Criteria:**
  - Equivalent or near-duplicate questions across consecutive transcript segments are suppressed.
  - Open scope decisions remain tracked without flooding the UI.
- **Expected Output:** Duplicate suppression logic integrated into backend AI orchestration.

#### Issue 11: Handle Timeouts, Dropped STT Connections & Recovery UI
- **Assigned Teammate:** Kamal Hariramani (Backend) & Jayesh Durge (UI Recovery)
- **Priority:** P1
- **Dependencies:** Issue 8, Issue 9
- **Description:** Implement backend retry/fallback handling for Hugging Face timeouts and dropped STT streams, plus clear reconnect/retry indicators in the UI.
- **Acceptance Criteria:**
  - Dropped STT connection notifies the UI without losing existing transcript segments or approved brief data.
  - Hugging Face timeout or invalid JSON response surfaces a recoverable warning without crashing the session.
- **Expected Output:** Resilient error handling on backend and recovery UX on frontend/extension.

#### Issue 12: Execute Reliability & Edge-Case Test Suite
- **Assigned Teammate:** Kamal Hariramani (with Keshava Kathane supplying scenarios)
- **Priority:** P1
- **Dependencies:** Issue 1, Issue 4, Issue 10, Issue 11
- **Description:** Create and run test cases covering delayed transcript segments, duplicate question suppression, conflicting client answers, missing deadlines/ownership, invalid AI outputs, and STT disconnection recovery.
- **Acceptance Criteria:**
  - All 6 reliability scenarios have repeatable test cases or verification scripts.
  - Test results and verified commands are documented in `README.md`.
- **Expected Output:** Passing reliability test suite and documented test instructions.

---

### Group 4: Final Demo & Polish

#### Issue 13: Finalize Hackathon Demo Script, Walkthrough Data & Documentation Sync
- **Assigned Teammate:** Keshava Kathane
- **Priority:** P1
- **Dependencies:** Issue 9, Issue 12
- **Description:** Prepare a timed live demo script covering consent, live Meet call or realistic simulated call, clarification question surfacing, source evidence verification, freelancer approval, and final brief export/checklist.
- **Acceptance Criteria:**
  - Demo script aligns 1:1 with working implemented features.
  - `README.md`, `.env.example`, and setup instructions reflect actual verified commands and paths.
- **Expected Output:** Finalized demo script and up-to-date repository documentation.

#### Issue 14: End-to-End Dry Run & UI/Accessibility Polish
- **Assigned Teammate:** Jayesh Durge (with Keshava Kathane & Kamal Hariramani)
- **Priority:** P2
- **Dependencies:** Issue 9, Issue 13
- **Description:** Conduct full-team dry runs of both the Google Meet extension workflow and pasted-request review workflow; fix visual alignment, contrast, keyboard focus, and responsiveness issues.
- **Acceptance Criteria:**
  - Full demo completes cleanly end-to-end without console errors or unhandled rejections.
  - Side panel and web app remain legible and responsive at standard viewport and side-panel widths.
- **Expected Output:** Demo-ready application and verified dry-run sign-off.
