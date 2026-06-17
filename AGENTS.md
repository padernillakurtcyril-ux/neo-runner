# AGENTS.md

## What lives here
This repository is built and maintained with the help of AI coding agents.

## Models in use
- Gemini (cloud) — used for content generation, brainstorming.
- Gemma 4 2B via Ollama or LM Studio (local) — used for offline work and code review.

## Responsible AI rules
- Every model output is reviewed by a human before it is merged.
- No personal data, credentials, or proprietary code is sent to a public model.
- AI assistance is disclosed in PR descriptions and in the README footer.
- Known limitations: small local models may hallucinate citations; we verify every citation against the source PDF.
- High-risk changes (auth, payments, student records) require a second human reviewer.

## Escalation
If a model produces something that looks wrong, stop and ask a human.

---

## Agent Guide: Project Overview & Codebase Map

To prepare this project for agentic coding, the following architecture, standards, and instructions are provided to help AI agents successfully navigate and modify the codebase.

### Project Architecture

The **Teachable Pixel Platformer** is an 8-bit retro platformer controlled by a user's webcam using TensorFlow.js and Google Teachable Machine models.

Key files and directories:
- [index.html](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/index.html) — HTML entry point. Includes the setup for dynamic script loading if needed.
- [vite.config.ts](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/vite.config.ts) — Configures Vite, React plugin, TailwindCSS Vite plugin, and alias path resolution. Note the HMR disable mechanism.
- [package.json](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/package.json) — Dependencies include React 19, Lucide icons, Motion, `@google/genai`, and Tailwind v4.
- [src/App.tsx](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/src/App.tsx) — Main dashboard rendering the retro cabinet UI. Connects the game and the Teachable Machine classification panel.
- `src/components/`
  - [RetroGameCanvas.tsx](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/src/components/RetroGameCanvas.tsx) — HTML5 Canvas-based platformer containing game loops, dino movement, physics, obstacles, coins, score tracking, and night cycle events.
  - [TeachablePanel.tsx](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/src/components/TeachablePanel.tsx) — Handles webcam access, loads the custom Teachable Machine model URL, runs the frame prediction loops, and emits `onJump` / `onDuck` triggers.
- `src/lib/`
  - [teachableLoader.ts](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/src/lib/teachableLoader.ts) — Script loader that pulls in TensorFlow.js (`tf.min.js`), Teachable Machine Image SDK (`teachablemachine-image.min.js`), and Pose SDK (`teachablemachine-pose.min.js`) from CDN dynamically.
  - [synth.ts](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/src/lib/synth.ts) — Synthesizes retro sounds (jump, coin, gameover, level-up) using the Web Audio API without needing external audio asset files.
- [src/types.ts](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/src/types.ts) — TypeScript type definitions for game statistics, active states, and custom objects.

### Development Environment & Commands

- **Install Dependencies:** `npm install`
- **Start Development Server:** `npm run dev` (starts on port 3000)
- **Check/Lint TypeScript:** `npm run lint` (runs `tsc --noEmit`)
- **Build Production Bundle:** `npm run build`
- **Preview Bundle:** `npm run preview`

> [!NOTE]
> When executing commands during automated edits or tests, set the environment variable `DISABLE_HMR=true` to save CPU resources and disable Vite file-watching, which prevents editor/HMR flickering.

### Agent Workflow Protocols

When tasking or planning changes, AI agents should follow these steps:

1. **Task Management in [TASKS.md](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/TASKS.md):**
   - Check the backlog under `## Now (today)` to see current active tasks.
   - When claiming a task, mark its checkbox as in progress `[/]` or completed `[x]`, and keep the task list updated.
   - Add new tasks to the backlog as needed using the format: `- [ ] TASK-XXX — title — owner — acceptance criteria`.

2. **Prompt Logging in [PROMPTS.md](file:///c:/Users/DTC%20USER/Desktop/Padernilla/neo-runner/PROMPTS.md):**
   - Every time a significant design prompt, refactoring effort, or model comparison is run, document the attempt in `PROMPTS.md`.
   - Provide the Date, Model used, Intent, Prompt text, and Output quality evaluation (1 to 5 stars).

3. **Coding Principles:**
   - **React 19 & TypeScript Strictness:** Make sure type safety is maintained. Do not use `any` unless absolutely necessary, and correctly define React hooks, state variables, and callbacks.
   - **Web Audio Context Security:** Web browsers require user interaction before activating the Web Audio API. Initialize the audio context on user action (e.g., clicking Start Game or calibration buttons) inside `synth.ts`.
   - **No Placeholders:** If assets, icons, or visual templates are needed, generate them dynamically or use CSS gradients / inline Canvas drawings to provide premium graphics.
