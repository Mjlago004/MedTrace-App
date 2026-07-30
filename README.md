# MedTrace

Occupational health & critical-illness traceability for multi-contractor industrial
projects. Tracks chronic conditions, clinic encounters, fitness-to-work clearance,
non-response escalation, and a tamper-evident audit chain.

## Running locally

**Prerequisites:** Node.js 20+

```bash
npm install
cp .env.example .env.local        # add your GEMINI_API_KEY
npm run dev                       # http://localhost:3000
```

| Script              | Purpose                                            |
| ------------------- | -------------------------------------------------- |
| `npm run dev`       | Express + Vite dev server on port 3000             |
| `npm run typecheck` | `tsc --noEmit` under `strict`                      |
| `npm test`          | Unit tests for the logic layer (Vitest)            |
| `npm run build`     | Typecheck, then build client and bundle the server |
| `npm start`         | Serve the production build                         |

The AI endpoints return `503` when `GEMINI_API_KEY` is unset; every other feature
works without it.

## Architecture

```
src/
  lib/          Framework-free logic — no React imports, fully unit-tested
    clinical.ts   Vital-sign reference ranges, risk scoring, controlled vocabularies
    audit.ts      SHA-256 hash chaining and verification
    importer.ts   CSV parsing, normalisation, validation
    dates.ts      Date arithmetic and overdue calculation
    ids.ts        Collision-free identifier generation
    hooks.ts      Abortable async, debounce, dismissable, hotkey
  state/        Single reducer store; every mutation emits one audit entry
  components/
    ui/           Design-system primitives (Button, Modal, DataTable, Field, …)
    layout/       App shell
    <feature>/    Feature screens
```

**Why this shape.** Clinical rules — what counts as an elevated blood pressure, which
statuses restrict site access, how risk is scored — previously lived inline in each
screen and disagreed with one another. They now live in `lib/clinical.ts` once, which
makes them testable and makes disagreement impossible. Likewise every state mutation
flows through `state/store.tsx`, so emitting an audit record is structural rather than
something each handler has to remember.

## Audit chain

Each audit entry is a SHA-256 digest (Web Crypto) over a canonical serialisation of the
entry **plus its predecessor's hash**. Editing, removing or reordering any entry breaks
verification for that entry and everything after it. Use **Verify chain** on the Audit
trail screen; `npm test` covers the tamper, deletion and reorder cases.

On an insecure origin `crypto.subtle` is unavailable and a clearly-labelled
non-cryptographic fallback digest is used instead — the UI says so rather than implying
a guarantee it cannot provide.

## Personas

The persona switcher changes write access, and the restriction is enforced in the store
rather than only visually: `Auditor`, `Senior Management` and `Data Analyst` are
read-only. Only `Clinic Doctor` and `Super Admin` have their name pre-filled as the
signing physician; other personas must name the physician explicitly.

## Data

Seed data in `src/mockData.ts` is illustrative. There is no persistence layer — state
lives in memory for the session.
