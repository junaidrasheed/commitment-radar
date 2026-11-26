# Commitment Radar

**Promise assurance for client delivery: an agentic app that finds the commitments made in client and delivery meetings, establishes who owns them and when they're due, challenges every one, and verifies — with evidence — whether they were actually delivered.**

Built for the SSI AI hackathon (solo entry, build weekend 27–29 Nov 2026). All data is fictional.

## Product vision

Commitment Radar turns promises made in meetings into traceable, evidence-backed work. It is not a meeting summariser or task manager: it distinguishes real commitments from discussion, resolves owners and deadlines without guessing, has a skeptic agent challenge each candidate, asks a manager to confirm, tracks each commitment, and checks completion claims against documents and tickets. Management sees which client promises are at risk this week and which were reported done without proof.

## Competition build at a glance
- A supervisor and nine specialist agents, plus deterministic engines for dates, state, risk, metrics and validation.
- Live on Vercel, no login; every visitor works in their own browser-local copy of a fictional workspace with a labelled demo date.
- Labelled recorded runs for everyone; live runs with an access code (small model budget).
- Measured accuracy against five labelled synthetic transcripts.

## Documentation map
- `AGENTS.md` — rules for AI coding agents, competition guardrails, checkpoints.
- `docs/RULES_SNAPSHOT.md` — official competition rules and organizer answers (top authority).
- `docs/COMPLIANCE.md` — rule/criterion → requirement → evidence matrix and release gate.
- `SPECS.md` — requirements index, MUST/SHOULD/COULD, journeys.
- `specs/01–10` — functional specifications (`specs/10` = agent contracts).
- `specs/11–18` — implementation specifications: schemas, API/runtime, engines, prompts, UI, eval/recording, testing, repo/ops.
- `docs/DATASET.md` — fictional workspace, full transcripts, seed state, artifacts and answer key.
- `docs/TECH_RECOMMENDATION.md` — technology choices and trade-offs (decided D-045…D-049).
- `ARCHITECTURE.md` — constraints, components, workflows, agents, data model, lifecycles.
- `DESIGN.md` — UX principles, screens, status language, demo experience.
- `VISUAL_PRODUCTION_CONCEPT.md` — visual production concept: visual identity, application shell, screens, component system, motion, responsive behaviour and design acceptance criteria (primary visual and UI/UX reference for the frontend).
- `PLAN.md` — weekend plan, checkpoints, tests, demo script.
- `DECISIONS.md` — append-only decision log.
- `docs/SPEC_REVIEW_2026-11-25.md` — the review that produced baseline v2.
- `docs/` — product brief, demo scenario, glossary.

## Status
Specification baseline v2 (2026-11-25). Implementation specs v1 written (`specs/11–18`); stack decided (D-045…D-049). No application code yet; implementation starts on the owner's go-ahead (CP-1).

## Important assumptions
This repository is a product and engineering blueprint for a competition demo, not a claim that SSI has approved access to any system or data. Production use would require validating workflows, roles, data access, privacy and hosting with SSI stakeholders (`ARCHITECTURE.md` §16).
