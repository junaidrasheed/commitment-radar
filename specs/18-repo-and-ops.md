# SPEC-18 — Repository conventions, deployment and operations

Status: **Implementation spec v1 (2026-11-25).** Decisions: D-045…D-049. Applies from CP-1 (owner's go-ahead).

## 1. Bootstrap (P1-1)
1. `create-next-app` with TypeScript, ESLint, Tailwind, App Router, no `src/`, import alias `@/*`. Record Next.js/React versions in DECISIONS.
2. Install only the approved dependencies (D-049): runtime `openai`, `zod`, `luxon`, the Radix primitives needed (dialog, tabs, tooltip, dropdown-menu), one icon set; dev `typescript`, `eslint`, `vitest`, `tsx`, `@types/luxon`. Anything else needs approval.
3. Node 24.x (current LTS, supported by Vercel); pinned with `engines` and `.nvmrc` (D-054). Tailwind v4 runs through `@tailwindcss/postcss` (`postcss.config.mjs`).
4. Copy `AGENTS.md`, docs and specs into the repo; add `CLAUDE.md` containing only `@AGENTS.md`.
5. Public GitHub repo under the owner's personal account; import into Vercel Hobby.

## 2. Layout
```
app/
  layout.tsx, globals.css (tokens, specs/15 §5), page.tsx (Overview)
  review/, commitments/, commitments/[id]/, sources/, sources/[id]/, activity/, activity/[runId]/, accuracy/
  api/step/route.ts, api/access/route.ts, api/health/route.ts
components/ ui/ (primitives), review/, commitments/, sources/, activity/, accuracy/, layout/
lib/
  schemas/      zod (specs/11)                         — isomorphic
  engines/      text, quotes, dates, directory, candidateRule, plan, assemble, dedupe,
                lifecycle, risk, metrics, budget*, effective, evalMatch   (*server-only)
  agents/       runtime.ts, llm.ts, prompts/ (specs/14), <agent>.ts × 10   — server-only
  tools/        registry.ts + one file per tool family                    — server-only
  state/        graphs.ts, runner.ts, reducer.ts, overlay.ts, replay.ts, storage.ts
  server/       access.ts, rateLimit.ts, loadData.ts                       — server-only
data/
  datasets/kestrel/ workspace.json, people.json, projects.json, sources/*.json (segments), artifacts.json, seed-base.json (C-01…C-10, verification records, audit)
  seed/         seed.json (generated: seed-base + T2 candidates from rec-wf1-t2; an output, excluded from the recording gate)
  answer-keys/  T1.json … T5.json            (eval only; never imported by lib/agents or lib/tools)
  recorded/     rec-*.ndjson, accuracy.json
scripts/ build-data.ts, seed.ts, eval.ts, record-run.ts, accuracy.ts, check-secrets.ts, check-prompts.ts (check:data is `build-data.ts --check`), dataset/kestrel.ts (authored records; transcripts are parsed verbatim from docs/DATASET.md §5)
tests/ (vitest)  eval/reports/  docs/  specs/
```
Server-only modules start with `import "server-only"`.

## 3. Scripts (`package.json`)
| Script | Command / purpose |
|---|---|
| `dev`, `build`, `start` | Next.js |
| `typecheck` | `tsc --noEmit` |
| `lint` | `eslint .` |
| `test` | `vitest run` |
| `data` | `tsx scripts/build-data.ts` — builds `data/datasets/kestrel` from the authored transcript/artifact sources, computes segments and checksums |
| `prompts` | `tsx scripts/gen-prompts.ts` — regenerates `lib/agents/prompts/**` verbatim from `specs/14`; a unit test fails if they drift |
| `seed` | `tsx scripts/seed.ts` — builds `data/seed/seed.json` from `seed-base.json` plus the T2 candidates/observations in `rec-wf1-t2` |
| `eval` | `tsx --env-file=.env.local scripts/eval.ts` (spends budget) |
| `record` | `tsx --env-file=.env.local scripts/record-run.ts` (spends budget) |
| `accuracy` | `tsx scripts/accuracy.ts` |
| `check:secrets`, `check:prompts`, `check:data` | `specs/17` §2 |
| `check` | typecheck + lint + test + check:secrets + check:prompts + check:data (before every push) |

## 4. Code conventions
- TypeScript `strict`, `noUncheckedIndexedAccess`; no `any` without a comment.
- Named exports except Next.js route/page files.
- Library functions return `Result<T> = { ok: true, value: T } | { ok: false, error: AppError }`; throw only for programmer errors.
- Dates: ISO strings in the domain; Luxon only inside `lib/engines/dates.ts` and formatting helpers; no `Date.now()`/`new Date()` in `lib/engines` (lint rule `no-restricted-syntax`).
- Logging: `console.error(code, stepId, correlationId)` only; never prompts, model output, source text, keys or the access code.
- Display names for agents in one map (`lib/agents/names.ts`): Supervisor, Discovery, Classification, Context Investigator, Ownership, Deadline, Challenger, Verification, Drafting, Risk & Escalation; engine step "Engine (no AI)".
- Commits small, present tense, with the owner's attribution trailer; `npm run check` passes before every push to `main`.

## 5. Environment variables (`.env.example`)
| Name | Required | Notes |
|---|---|---|
| `LITELLM_BASE_URL`, `LITELLM_API_KEY`, `LITELLM_MODEL` | live | From the organizers (Fri 27 Nov); `LITELLM_MODEL` = the strong model (Claude Sonnet 5.5) |
| `LITELLM_MODEL_FAST` | optional | The fast model (Claude Haiku 5.5) for fast-tier agents (`specs/10` §4); unset → `LITELLM_MODEL` |
| `ACCESS_CODE` | live | Letters and digits, ≥ 12 chars; printed in the submission summary |
| `ACCESS_COOKIE_SECRET` | live | ≥ 32 random bytes, hex |
| `AGENT_TOOL_MODE` | optional | `native` / `json`; default `auto` |
| `MAX_LLM_CALLS_PER_RUN` | optional | lowers workflow caps only |
| `NEXT_PUBLIC_COMMIT_SHA` | build | set automatically from `VERCEL_GIT_COMMIT_SHA`; not secret; not in `.env.example` |
Missing live variables → live disabled, recorded mode works.

## 6. Vercel project
Framework Next.js; production branch `main`; Node per §1.3; env vars for Production and Preview; Deployment Protection **off** for Production; short `.vercel.app` domain chosen by the owner at P0-2 and recorded in DECISIONS; step route `maxDuration = 300`; region default (or nearest the LiteLLM gateway if known).

## 7. Release procedure (Sunday, P4)
1. Freeze agents/tools/engines/schemas/data after the final eval (that eval's report feeds `npm run accuracy`).
2. `npm run check && npm run build`; push to `main`; wait for Ready.
3. `npm run record` for each recorded run → `npm run seed` → `npm run accuracy`; commit (only `data/recorded`, `data/seed` change).
4. On that commit: `npm run check && npm run build`, then the browser checklist (`specs/17` §3); paste outputs into COMPLIANCE; push; wait for Ready.
5. `/api/health`: version = HEAD, `liveEnabled: true`; recording gate (`specs/16` §4) passes.
6. Incognito checks (`specs/17` §5).
7. Summary ≤ 600 chars from `data/recorded/accuracy.json` + access code; submit; record confirmation and spend to date.

## 8. Operations until results (R-34)
Weekly (6, 13, 20 Dec and the day before results): `/api/health`; `/api/health?deep=1` with the cookie; recorded run plays in incognito; spend checked. Problems: budget/auth errors → live mode already degrades gracefully, tell the organizers, don't change code; broken deploy → Vercel instant rollback; key leak → tell organizers, rotate in Vercel, redeploy. No feature work on `main` after submission.
