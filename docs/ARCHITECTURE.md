# System Architecture — BriefReady Live

**Team:** Epoch Zero  
**Repository:** [https://github.com/jayesh-durge/BriefReady](https://github.com/jayesh-durge/BriefReady)

---

## 1. Current Repository State vs. Target Architecture

> [!IMPORTANT]
> **Implementation Status:** As of the latest repository inspection, `BriefReady` contains **no implemented application code, `package.json` files, backend routes, frontend components, or Chrome Extension files**.
>
> Everything described below reflects the **Planned Target Architecture** derived directly from the project proposal. Exact API paths, package names, and specific Speech-to-Text / Hugging Face model identifiers are intentionally omitted until implemented and verified in code.

---

## 2. High-Level Planned Architecture

```mermaid
flowchart TB
    subgraph ClientLayer["Client Layer (Jayesh Durge — Planned)"]
        WebApp["Web Application<br/>(React + Vite + TypeScript)<br/>- Pasted Client-Request Review<br/>- Editable Project Brief<br/>- Confirmed Deliverables Checklist"]
        Extension["Google Meet Chrome Extension<br/>(Side Panel UI)<br/>- Participant Consent Control<br/>- Live Transcript Display<br/>- Clarification Prompts & Approval UI"]
    end

    subgraph BackendLayer["Backend Service Layer — Node.js + TypeScript (Kamal Hariramani — Planned)"]
        SessionMgr["Session & Scope State Manager<br/>- Ordered Transcript Segments<br/>- Open Scope Decisions<br/>- Pending vs. Confirmed Brief State"]
        STTAdapter["Streaming Speech-to-Text Adapter<br/>- Finalized Segment Ingestion<br/>- Connection & Reconnect Lifecycle"]
        HFService["Hugging Face LLM Service<br/>- Backend-Only Credentials<br/>- Context: Transcript + Open Decisions"]
        ValidationPipeline["Validation & Reliability Pipeline<br/>1. Zod Schema Validation<br/>2. Source Quote Verification<br/>3. Duplicate Question Suppression<br/>4. Conflict / Vague Hold"]
    end

    subgraph ExternalServices["External Providers (Planned)"]
        STTProvider["Streaming Speech-to-Text Provider"]
        HFAPI["Hugging Face Inference API"]
    end

    ApprovalGate{{"Freelancer Human Approval Gate<br/>(Explicit Approve / Edit / Reject)"}}

    Extension -->|"Consent Confirmed + Audio / Stream"| STTAdapter
    STTAdapter <-->|"Audio Stream / Finalized Segments"| STTProvider
    STTAdapter -->|"Ordered Finalized Segments"| SessionMgr

    WebApp -->|"Pasted Client Text / Brief Edits"| SessionMgr
    SessionMgr -->|"Transcript + Open Scope Decisions"| HFService
    HFService <-->|"Prompt / Structured JSON Response"| HFAPI
    HFService --> ValidationPipeline
    ValidationPipeline -->|"Verified Questions & Proposed Decisions"| SessionMgr
    SessionMgr -->|"Questions, Source Quotes & Status"| ClientLayer

    ClientLayer -->|"Freelancer Decision Action"| ApprovalGate
    ApprovalGate -->|"Approved Changes Only"| SessionMgr
```

---

## 3. Component Breakdown (Planned)

### 3.1 Web Application (`React + Vite + TypeScript`)
- **Purpose:** Provides freelancers with a full-screen workspace to paste client messages/emails/RFPs, inspect scope classifications (`Confirmed`, `Unclear`, `Missing`), review evidence quotes, approve proposed decisions, and edit the final project brief and deliverables checklist.
- **Boundary:** Communicates strictly with the Node.js/TypeScript backend; never stores or calls Hugging Face or Speech-to-Text API keys directly.

### 3.2 Google Meet Chrome Extension (Side Panel)
- **Purpose:** Runs alongside an active Google Meet call so the freelancer can view clarification questions while the client is still on the call.
- **Consent Gate:** Must enforce explicit participant permission before initiating live audio capture or streaming transcription.
- **Boundary:** Captures/streams audio or session events only after consent, displays live finalized transcript segments, clarification prompts, and source evidence, and forwards freelancer approval actions to the backend.

### 3.3 Backend Services (`Node.js + TypeScript`)
- **Session & Open-Decision Manager:** Maintains per-session transcript segment ordering, tracks unresolved/open scope decisions, and separates **AI-proposed** items from **freelancer-confirmed** scope items.
- **Streaming Speech-to-Text Adapter:** Manages the connection lifecycle with the selected streaming STT provider, filters for finalized transcript segments, and handles timeouts or connection drops gracefully.
- **Hugging Face LLM Service:** Holds Hugging Face credentials securely on the server, combines newly finalized segments (or pasted requests) with open scope decisions, and requests structured clarification questions and proposed decisions.

### 3.4 Validation & Reliability Pipeline
Every AI response passes through strict backend safeguards before reaching the UI:
1. **`Zod` Schema Validation:** Rejects malformed JSON, missing fields, or unexpected types from the LLM.
2. **Source Quote Verification:** Verifies that any proposed decision's source quote actually appears in the session transcript or pasted client request. Unverified claims are blocked or downgraded.
3. **Duplicate Question Suppression:** Checks incoming questions against open or recently resolved scope decisions in the same session to avoid repetitive prompts during live calls.
4. **Conflict & Vagueness Protection:** Keeps ambiguous or contradictory client statements in an unresolved/`Unclear` state instead of letting AI guess or auto-confirm scope.

### 3.5 Human-in-the-Loop Approval Gate
- AI never writes directly to confirmed project deliverables.
- The freelancer must explicitly **approve**, **edit**, or **reject** proposed decisions before they update the **Editable Project Brief** and **Confirmed Deliverables Checklist**.

---

## 4. Data Flows (Planned)

### 4.1 Live Google Meet Transcription Flow

```mermaid
sequenceDiagram
    actor Freelancer
    participant Ext as Chrome Extension Side Panel
    participant BE as Node.js/TS Backend
    participant STT as Streaming STT Provider
    participant HF as Hugging Face LLM
    participant Val as Zod + Quote + Dedup Pipeline

    Freelancer->>Ext: Open side panel in Google Meet
    Freelancer->>Ext: Confirm participant consent
    Ext->>BE: Start session (consent = true)
    BE->>STT: Open streaming transcription session

    loop During Call
        Ext->>BE: Stream meeting audio
        STT-->>BE: Interim / Finalized transcript
        Note over BE: Ignore interim noise; accept finalized segments in order
        BE->>HF: Send finalized segment + open scope decisions
        HF-->>BE: Structured questions + proposed decisions + source quotes
        BE->>Val: Validate with Zod, verify quotes, suppress duplicates
        Val-->>BE: Verified updates (unresolved conflicts held)
        BE-->>Ext: Push transcript segment + verified questions + evidence
    end

    Freelancer->>Ext: Ask client & approve/edit decision
    Ext->>BE: Submit freelancer approval
    BE-->>Ext: Update Editable Brief & Deliverables Checklist
```

### 4.2 Pasted Client-Request Review Flow

1. Freelancer pastes a client email, message, or RFP into the React web app.
2. Web app sends the request text to the backend session/analysis service.
3. Backend sends the text (and any existing open decisions) to the Hugging Face LLM service.
4. The Validation & Reliability Pipeline (`Zod` + source quote verification + duplicate suppression) verifies every generated question and proposed decision against the pasted text.
5. Web app displays categorized scope items (`Confirmed`, `Unclear`, `Missing`), prioritized clarification questions, and exact source evidence quotes.
6. Freelancer approves or edits items to populate the Editable Project Brief and Confirmed Deliverables Checklist.

---

## 5. Planned API & Service Boundaries

Because no backend source files exist yet, exact HTTP routes, WebSocket events, and payload definitions are **not yet finalized in code**. The table below defines the planned service responsibilities agreed across the team:

| Service Boundary | Producer | Consumer | Responsibility |
| --- | --- | --- | --- |
| **Session Lifecycle & Consent** | Backend | Chrome Extension / Web App | Initialize session, enforce consent flag before STT activation, close/recover session. |
| **Transcript & Request Ingestion** | Chrome Extension / Web App | Backend | Receive pasted text or audio stream; output ordered finalized transcript segments. |
| **AI Scope Analysis** | Backend (HF + Pipeline) | Chrome Extension / Web App | Return `Zod`-validated clarification questions, source quote evidence, and open scope decisions. |
| **Freelancer Approval & Brief Update** | Chrome Extension / Web App | Backend | Accept explicit human approval/edits/rejections and persist confirmed brief & deliverables. |

---

## 6. Reliability & Security Architectural Rules

1. **No Client-Side Secrets:** Hugging Face and STT tokens must never exist in Vite environment variables (`VITE_*`) or Chrome Extension bundles.
2. **Consent Before Capture:** Backend and Extension must both block live transcription unless participant consent is explicitly recorded for the session.
3. **Fail Safe on AI Errors:** If Hugging Face times out or returns invalid JSON (`Zod` parse failure), the session preserves existing transcript and approved brief state and surfaces a recoverable warning.
4. **No Silent Scope Mutation:** Only explicit freelancer actions can mark a deliverable or deadline as confirmed.
