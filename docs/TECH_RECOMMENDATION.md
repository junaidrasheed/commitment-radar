# Technical recommendation (Phase 6) — for discussion

Status: **DECIDED (2026-11-25).** Framework D-045, model client + own runtime D-046, UI D-047, Luxon D-048, everything else incl. the dependency list D-049. Open only: exact budget (O-009) and the Friday model probe (O-010).

## 0. What is already fixed (not up for choice)
| Fixed by | Constraint |
|---|---|
| R-13, R-14, R-24 | Next.js or FastAPI/Flask on Vercel Hobby |
| R-10, R-20, R-21, Q-2 | Organizer LiteLLM key, server-only; model list arrives Fri 27 Nov |
| L-1…L-3 | ≤ 5 min per request, no state between requests, ≤ 4.5 MB payloads |
| D-013, D-014 | No database or object storage; all data bundled; visitor state in browser storage |
| D-015, D-016, D-017 | No login; access code for live runs; samples only |
| D-036, D-037 | Works with and without native tool calling; hard call caps; ~$5–10 total |

So the real choices are: language/framework shape, how to talk to the model, how much agent framework to use, UI building blocks, date/validation libraries, streaming format, how runs are driven and recorded, and the test/eval tooling.

## 1. Summary of recommendations
| Area | Recommendation | Main alternative |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript (strict), single app** | FastAPI backend + separate frontend |
| Model access | **`openai` SDK pointed at the LiteLLM base URL** | Vercel AI SDK with an OpenAI-compatible provider |
| Agent orchestration | **Own small runtime + deterministic workflow graphs** (no agent framework) | Vercel AI SDK tool loop; LangGraph.js; OpenAI Agents SDK |
| Validation / schemas | **zod** (agent outputs, tool args, API bodies, data files) | valibot; JSON Schema + ajv |
| Agent shared state | **Typed run state (blackboard) held in the browser; steps declare inputs/outputs** | Server-side state store (ruled out by D-013) |
| Streaming | **NDJSON over a streamed `fetch` response, one request per step** | Server-Sent Events |
| Durable execution | **Browser run driver + retryable steps; no queue, no cron** | Vercel cron / external queue (ruled out) |
| Visitor state | **`localStorage`, versioned JSON overlay, reducer-based** | IndexedDB; sessionStorage |
| UI | **Tailwind CSS + a few copied-in accessible primitives (Radix via shadcn/ui pattern)** | Plain Tailwind only; a full component kit |
| Dates | **Luxon** (IANA time zones, durations) | date-fns v4 + @date-fns/tz; Temporal polyfill |
| Access control | **Access code → HMAC-signed HttpOnly cookie, Node `crypto`** | Vercel password protection (paid); auth library |
| Hosting | **Vercel Hobby, Node.js runtime, `maxDuration` 300 on the step route** | Edge runtime |
| Tests | **Vitest (unit/integration with a fake LLM), Playwright (e2e on recorded runs), tsx scripts for eval/recording** | Jest; Cypress |
| Observability | **Own run-event log (UI + downloadable) + Vercel runtime logs with error codes only** | Langfuse/Helicone/LangSmith (external data flow) |

Estimated dependency list (runtime): `next`, `react`, `react-dom`, `openai`, `zod`, `luxon`, a handful of Radix primitives, an icon set. Dev: `typescript`, `eslint`, `vitest`, `@playwright/test`, `tsx`, types. Each needs owner approval (AGENTS.md §3).

## 2. Framework: Next.js vs FastAPI
**Next.js (recommended).** One language and one deployment for UI, step endpoint, scripts and shared engines. The deterministic engines (lifecycle, risk, metrics, eval matcher) must run in the browser over the visitor overlay *and* on the server/scripts — only possible without duplication in TypeScript. First-class on Vercel; route handlers stream; `maxDuration` configurable.
**FastAPI.** Python is pleasant for LLM work, but the UI still needs a JS framework, so you'd maintain two languages, duplicate engine logic (browser needs it), and run Python serverless functions alongside Next.js on Hobby. Not worth it for a solo weekend.

## 3. Model access and strategy
- **Client:** the `openai` SDK with `baseURL` = LiteLLM, `apiKey` from env, explicit timeout (60 s), SDK retries off (our runtime retries per `specs/10` §1.7). LiteLLM exposes an OpenAI-compatible API, so this is the most direct, least-surprise path, and it supports both native `tools` and a JSON mode.
- **Alternative:** Vercel AI SDK (`generateText`/tools/structured output) with an OpenAI-compatible provider. Nicer streaming helpers and zod-typed tools, but its tool loop assumes native tool calling; our JSON-action fallback (D-036) and exact event schema would be custom anyway, and it adds an abstraction that changes often.
- **Friday probe (O-010):** list models via the gateway, then for each candidate model test: native tool call round-trip, JSON-only response, latency, and whether the gateway reports cost (LiteLLM proxies commonly return a response-cost header — verify). Record results in DECISIONS.
- **Model choice rule:** pick the cheapest model that passes the T1 eval at target; use one model for all agents unless measurements show a specific agent (likely Classification or Challenger) needs a stronger one. `temperature` 0 where supported.
- **Cost estimate method (no prices assumed):** an extraction run ≈ 6–7 steps, ~15–25 calls, roughly 2–5k input and 0.3–1k output tokens per call → ~50–120k input and ~5–20k output tokens per run. Multiply by the chosen model's per-token prices on Friday to set D-037 caps and how many eval runs the budget allows. If one extraction run costs more than ~1% of the budget, switch to a cheaper model or trim prompts before building further.
- **Budget controls in code:** per-step and per-run call caps; per-session live-run limit; `max_tokens` per agent; batch work per step (one Discovery call per source, not per segment); recorded runs by default.

## 4. Agent orchestration framework
**Recommendation: no agent framework; a small in-house runtime (~300–500 lines) + declarative workflow graphs.**
- What the runtime does: build messages (preamble + agent prompt + wrapped data), run the tool loop in native or JSON mode, enforce caps, validate with zod, run post-checks, one repair retry, emit typed events.
- What the graph does: for each workflow, a list of steps with dependencies, conditions from the validated plan, and concurrency ≤ 3 (Ownership ‖ Deadline).
- Why: the hard requirements (step-per-request on serverless, browser-held state, dual tool mode, exact event schema for recordings, strict caps, verified quotes) are exactly the parts frameworks don't give you; frameworks mainly add an in-process loop and checkpoint store that don't fit L-1/L-2/D-013.

| Option | Fit | Why not (for this build) |
|---|---|---|
| LangGraph.js | Graphs, checkpoints, human-in-the-loop | Checkpointing wants a persistent store; long in-process runs; heavier dependency surface; still needs custom JSON fallback |
| OpenAI Agents SDK | Handoffs, tools, tracing | Assumes native tool calling and OpenAI-style hosted tracing; runs agents in one process |
| Vercel AI SDK | Tool loop, streaming, typed tools | Reasonable second choice; native-tools assumption; we'd still write the graph, caps and events |
| Mastra / others | Workflows, agents | New dependency to learn under time pressure; same persistence assumptions |

Judges see orchestration through the plan, lanes, tool calls and handoffs — that comes from our event design, not from the framework name.

## 5. Agent communication and shared state
- **Blackboard run state** (`RunState`): `{runId, workflow, plan, steps: {id → {status, output, events}}, budget}`; every step declares which prior outputs it reads; the runner passes only those to the server (well under 4.5 MB).
- **Contracts** are zod schemas shared by browser, server and scripts; changing one changes both sides in one commit.
- **Handoffs** are explicit events (`handoff {from, to, items}`) so the timeline shows collaboration, e.g. Challenger flags → review queue.
- **Bundled data** is loaded server-side by ID; clients never send source text; browser-held commitment state needed by tools (e.g. `list_commitments`) is sent as a validated, size-limited summary.

## 6. Background jobs and durable execution
- **No background jobs.** The browser run driver sequences steps; each step is one request (target < 60 s, abort at 240 s).
- **Resumability:** completed step outputs are kept in browser state; an interrupted or failed step is retried from there; steps are idempotent (outputs replace, never append).
- **Recording:** a Node script drives the same runner against the production URL with the access code and writes the event log (with header: commit, model, tool mode, call counts) into the repo.
- **Eval:** a Node script runs the same step handlers in-process over T1–T5 and writes a report; capped by `--max-llm-calls`.
- **Risk "jobs"** are just pure functions evaluated on render against the demo clock — no scheduler needed.
- Trade-off: if the visitor closes the tab mid-run, the run stops (acceptable; live runs are rare and short).

## 7. Visitor state
- `localStorage` key per workspace and seed version holding the overlay (decisions, commitments, transitions, verification records, drafts, audit events, live-run results, clock offset). Expected size: tens of KB.
- One reducer applies actions and run events; the same reducer powers replay, so recorded and live behave identically.
- Wrapped in try/catch with an in-memory fallback and a notice (private mode, blocked storage).
- IndexedDB only if run logs push the overlay past ~1–2 MB (unlikely).

## 8. UI building blocks
- **Tailwind CSS** for layout and tokens (CSS variables for colours; light mode only).
- **Accessible primitives** (dialog/sheet, tabs, tooltip, dropdown) from Radix, copied in via the shadcn/ui pattern so we own the code and keep the dependency set small.
- Tables, chips, evidence quote and agent lanes are our own components.
- No chart library in MUST (no trend chart); simple bars in CSS if needed.
- Alternative: plain Tailwind with hand-built dialogs (fewer deps, more accessibility work and risk).

## 9. Dates and time zones
- **Luxon** for parsing, IANA zones (Asia/Karachi), weekday arithmetic and period ends; mature and timezone-first.
- The date normaliser is our own deterministic module on top (phrase patterns: weekdays, "tomorrow", dayparts, "end of day", "by the 27th", "next <weekday>" ambiguity, "next week"); unit-tested against the dataset.
- `now` is always an argument (demo clock); a lint rule or review check forbids `Date.now()`/`new Date()` in engines.
- Alternatives: date-fns v4 with its tz package (lighter, tree-shakable, slightly more ceremony with zones); Temporal polyfill (future-proof, larger, less familiar).

## 10. Authentication and authorization
- No user auth (D-015).
- **Access code:** `POST` with the code → constant-time compare → `HttpOnly; Secure; SameSite=Lax` cookie containing issued-at + HMAC (Node `crypto`), 12 h lifetime; failed attempts rate-limited in memory (best effort per instance); live step route rejects requests without a valid cookie.
- **Per-session live-run limit:** counter in the signed cookie (tamper-proof, resettable only by expiry) plus in-memory per-instance counts; the LiteLLM key cap is the hard backstop.
- **Permission policy functions** (pure, tested) exist for the later role model but the UI has one persona.
- Alternative considered: Vercel Deployment Protection/password — would block judges from the recorded experience and isn't on Hobby.

## 11. External integrations
None in the competition build (D-028: mock artifact store as bundled JSON). The tool layer is written behind interfaces (`ArtifactStore`, `Directory`, `SourceRepository`) so later adapters (SharePoint/Drive, Jira/Linear, email/calendar) slot in without changing agents.

## 12. Hosting and deployment
- Vercel Hobby, production branch `main`, short `.vercel.app` domain, Deployment Protection off for production.
- Step route: Node.js runtime (the `openai` SDK and `crypto` need Node), `maxDuration = 300`, `dynamic = force-dynamic`, `Cache-Control: no-store`.
- Pages are static or server-rendered from bundled data; recorded runs imported at build time.
- Region: default, or nearest to the LiteLLM gateway if the organizers say where it is.
- Node version: current LTS supported by Vercel at kickoff, pinned via `engines` and `.nvmrc`.
- Release: gate in `docs/COMPLIANCE.md`; rollback via Vercel instant rollback; weekly health checks until results.

## 13. Testing
| Layer | Tool | Scope |
|---|---|---|
| Unit | Vitest | date normaliser, quote verifier, directory matcher, candidate rule, lifecycle, risk + clock, metrics, plan validator, post-checks, tool isolation, access cookie, caps |
| Agent runtime | Vitest + fake LLM | both tool modes, caps, retry, invalid output, injection wrapping |
| API | Vitest (route handlers called directly) | auth, validation, caps, timeouts, NDJSON framing |
| E2E | Playwright (recorded mode, no LLM) | judge path, review, verify C-02/C-03, clock advance, accuracy, reset, 1280/768 px, keyboard |
| Live eval | tsx script | T1–T5 accuracy, calls, cost; capped |
| Static | `tsc --noEmit`, ESLint, secrets scan, prompt-leak scan | every commit |

## 14. Observability
- Run events are the observability backbone: shown in the UI, downloadable as NDJSON, embedded in recordings and eval reports.
- Server logs (Vercel runtime logs): error code, step ID, run correlation ID, duration, call counts — never prompts, source text, keys or the access code.
- Cost: per-call usage (tokens) from responses, plus gateway cost header if available; shown per run and summed in eval reports; owner tracks spend against D-037.
- No third-party tracing service (would send data and keys to another vendor and add setup); reconsider post-competition.

## 15. Proposed repository layout (for reference only)
```
app/                 pages (overview, review, commitments, sources, activity, accuracy) + api/{step,access,health}
components/          ui primitives, review cards, evidence, lanes, timeline
lib/agents/          prompts, runtime, per-agent definitions (server-only)
lib/tools/           read-only tools over bundled data (server-only)
lib/engines/         dates, quotes, directory, lifecycle, risk, metrics, plan, dedupe, eval (isomorphic)
lib/schemas/         zod contracts
lib/state/           overlay reducer, storage, run driver, replay
data/                workspace, people, sources (+ segmented JSON), artifacts, answer keys, recorded runs
scripts/             segment-sources, eval, record-run, check-secrets, check-prompts
tests/  e2e/
```

## 16. Questions for the owner
1. Next.js single app (vs FastAPI)?
2. `openai` SDK + own runtime (vs Vercel AI SDK or an agent framework)?
3. UI: Tailwind + copied-in Radix primitives (vs plain Tailwind)?
4. Dates: Luxon (vs date-fns + tz)?
5. Approve the dependency list in §1 (each addition later needs approval)?
