# BriefReady Live — Build Progress & Decision Log

**Project:** BriefReady Live (`Team Epoch Zero`)  
**Workspace:** `apps/web` (React + Vite + TypeScript)  
**Methodology:** GRAVITAS (Ground → Plan → Scope → Verify with Evidence), GSD (Get Shit Done), Ralph Loop (Iterative build-verify-refine), Ponytail (Tight, clean, non-bloated execution)

---

## GRAVITAS Policy Record

```json
{
  "planning": "deep",
  "context_depth": "full-repo",
  "verification_depth": "full-chain",
  "delegation": "none",
  "reason_codes": ["greenfield-app", "multiple-files", "ui-architecture"]
}
```

---

## Major Architectural & Design Decisions

### 1. Monorepo Structure (`apps/web`)
- **Decision:** Scaffolded the web application in `apps/web/` rather than the repo root.
- **Why:** Keeps `README.md` and `docs/` clean and leaves room for `apps/backend` (Node.js + TypeScript) and `apps/extension` (Google Meet Chrome Extension) without root-level clutter.

### 2. Visual Direction — Precision Dark Studio (Anti-AI-Slop)
- **Decision:** Deep obsidian surfaces (`#0A0B0E`, `#111318`), 1px hairline borders (`rgba(255,255,255,0.08)`), restrained glassmorphism (`backdrop-blur-md` with subtle top-edge specular highlight), and semantic status accents:
  - **Confirmed:** Emerald (`#10B981`)
  - **Unclear:** Warm Amber (`#F59E0B`)
  - **Missing / Gap:** Coral Rose (`#F43F5E`)
- **Why:** Avoids generic purple/cyan neon AI gradients, oversized glowing blobs, and cookie-cutter SaaS templates. Uses crisp typography (`Instrument Sans` / `Inter` + `JetBrains Mono` for transcript quotes, timestamps, and schema IDs).

### 3. 3D & Motion Stack
- **Three.js (`three`, `@react-three/fiber`, `@react-three/drei`):** Interactive 3D "Scope Constellation" node-link geometry in the hero that responds subtly to pointer movement and scroll progress without hurting readability.
- **Spline (`@splinetool/react-spline`, `@splinetool/runtime`):** Dedicated `SplineScene` wrapper component with graceful fallback and error boundary so a `.splinecode` URL can be dropped in via props or env var at any time.
- **Smooth Scrolling (`lenis`):** Silky, inertia-damped vertical scrolling synchronized with section progress.
- **Icons (`lucide-react`) & ReactBits-inspired Primitives:** Custom local implementations of `SpotlightCard`, `BlurText`, `MagneticButton`, and `GridBackground` for zero-bloat, full-control motion.

### 4. Product Fidelity (From `docs/ARCHITECTURE.md` & `docs/DEVELOPMENT_ROADMAP.md` M1)
- **Human-in-the-Loop Gate:** AI proposals never auto-confirm scope. Every proposed decision requires explicit **Approve / Edit / Reject** by the freelancer.
- **Evidence-Grounded:** Every clarification question and proposed decision is paired with a verifiable source quote from the client request.
- **Zod-Validated Client Contract:** Client-side `Zod` schemas mirror the planned backend contract so the UI is ready to wire directly to `apps/backend` when built.

---

## Step-by-Step Execution Log

### Step 1: Initialize `progress.md` & Scaffold `apps/web`
- Created `progress.md` with GRAVITAS policy record and architectural decisions.
- Scaffolding Vite + React + TypeScript in `apps/web/`.

### Step 2: Dependency Installation (`apps/web`)
- Installed `three`, `@types/three`, `@splinetool/react-spline`, `@splinetool/runtime`, `lenis`, `lucide-react`, `zod`, `tailwindcss`, and `@tailwindcss/vite`.

### Step 3: Design System, Smooth Scroll & ReactBits Primitives
- Configured Tailwind CSS v4 in `apps/web/vite.config.ts` and `apps/web/src/index.css` with Precision Dark Studio tokens (`#0A0B0E`, `#111318`, hairline borders, restrained glassmorphism).
- Loaded `Instrument Sans` and `JetBrains Mono` in `apps/web/index.html`.
- Built `SpotlightCard.tsx`, `BlurText.tsx`, `MagneticButton.tsx`, and `useSmoothScroll.ts` (`Lenis`).

### Step 4: Three.js 3D Hero & Spline Wrapper
- Built `ScopeConstellation.tsx` using Three.js (`IcosahedronGeometry` wireframe, precision ring, semantic scope nodes, pointer parallax, WebGL fallback, and full resource disposal).
- Built `SplineScene.tsx` with lazy-loaded `@splinetool/react-spline`, `Suspense`, and `SplineErrorBoundary` so any `.splinecode` URL can be dropped in via props or `VITE_SPLINE_SCENE_URL`.

### Step 5: BriefReady Live M1 Workspace & Architecture Sections
- Created `Zod` schemas in `apps/web/src/types/scope.ts` matching the planned backend contract.
- Built `apps/web/src/data/sampleRequests.ts` with 3 anonymized sample client requests and a quote-verifying analyzer (`analyzeClientRequest`).
- Built `Navbar.tsx`, `HeroSection.tsx`, `WorkspaceSection.tsx` (with Source Evidence Highlighter, Human-in-the-Loop Approve/Edit/Reject controls, Editable Project Brief, Confirmed Deliverables Checklist, and Markdown export), `ArchitectureSection.tsx`, `Footer.tsx`, and `App.tsx`.

### Step 6: Verification (Ralph Loop)
- Fixed `oxlint` `react(set-state-in-effect)` warning in `ScopeConstellation.tsx` and lazy-loaded `@splinetool/react-spline` in `SplineScene.tsx`.
- Verified `tsc --noEmit`, `oxlint`, and `tsc -b && vite build` pass cleanly.

### Step 7: Repository Restructure (`frontend/` + `backend/`)
- Moved `apps/web/` to `frontend/` at repository root and removed empty `apps/`.
- Scaffolded `backend/` (`Node.js + TypeScript + Express + Zod`) with:
  - `backend/package.json`, `backend/tsconfig.json`, `backend/.env.example` (placeholders only)
  - `backend/src/index.ts`, `backend/src/schemas/scope.ts`, `backend/src/services/quoteVerifier.ts`, `backend/src/routes/sessions.ts`
- Verified `frontend/` (`tsc --noEmit`, `oxlint`, `vite build`) and `backend/` (`tsc --noEmit`, `tsc` build) both pass cleanly.

### Step 8: Light Mode & Navbar Theme Toggle
- Added `frontend/src/hooks/useTheme.ts` (`dark` / `light` persisted in `localStorage`).
- Added Tailwind v4 `@custom-variant dark (&:where(.dark, .dark *));` and dual CSS custom properties in `frontend/src/index.css` (Editorial Light Studio `#F7F6F2` + Precision Dark Studio `#0A0B0E`).
- Added Sun/Moon theme toggle button to `frontend/src/components/Navbar.tsx`.
- Updated `HeroSection.tsx`, `WorkspaceSection.tsx`, `ArchitectureSection.tsx`, `Footer.tsx`, `SpotlightCard.tsx`, and `ScopeConstellation.tsx` (Three.js wireframe & particle adaptation) for crisp contrast in both modes.
- Verified `tsc --noEmit`, `oxlint`, and `vite build` pass cleanly.

### Step 9: Default Light Theme + Sign Up / Login Page
- Changed default theme to `light` in `frontend/index.html` and `frontend/src/hooks/useTheme.ts`.
- Created `frontend/src/components/AuthPage.tsx` with Sign In / Create Account tabs, `Zod` form validation, password visibility toggle, and team role selection.
- Added `Login` button (and signed-in user pill + logout) to `frontend/src/components/Navbar.tsx` and wired view switching in `frontend/src/App.tsx`.
- Verified `tsc --noEmit`, `oxlint`, and `vite build` pass cleanly.
