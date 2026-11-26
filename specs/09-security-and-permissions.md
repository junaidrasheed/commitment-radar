# SPEC-09 — Security, privacy and permissions

Status: Baseline v2 (2026-11-25). Decisions: D-013, D-015, D-016, D-017, D-044.

## Goal
Keep the competition build safe (key, budget, untrusted content) while keeping the model ready for real permissions later.

## 1. Competition threat model
| Threat | Control |
|---|---|
| LLM key leaks via repo, client bundle or logs | Key only in server env; server-only LLM module; no client-exposed key variable; secrets scan of repo and client bundle before every push; logs never contain keys or prompts |
| Budget drained by public visitors | Live runs need the access code; per-step and per-run call caps; per-session live-run limit; recorded runs for everyone else; LiteLLM key cap as hard backstop |
| Access code brute force | Server-side constant-time compare; failed attempts rate-limited (in memory, best effort); signed, HttpOnly, Secure, time-limited cookie |
| Prompt injection in source text (T4) | Untrusted-data wrapping; read-only tools; no tool with side effects; quote and ID post-checks; injection reported, never followed |
| Agent reads the answer key | Tools scoped to the data folder minus the answer key; unit test |
| Real data entered by a visitor | Samples only: no paste/upload path (D-017) |
| Visitor tampers with step inputs | Server re-validates every input against its schema; bundled data loaded by ID, never taken from the client; unknown IDs rejected |
| Oversized or malformed requests | Body size limit; schema validation; generic error messages without stack traces |

## 2. Privacy
- All data is fictional (R-12). Nothing is stored server-side (D-013); visitor actions stay in the visitor's browser and are cleared by "Reset demo" (D-044).
- No analytics or tracking beyond the hosting platform's defaults.

## 3. Secrets and configuration
Server-only variables: LiteLLM base URL, key and model; access code; cookie-signing secret; tool-mode override. Documented in `.env.example` without values. If any live variable is missing, live mode is disabled and the UI says recorded runs still work.

## 4. Permissions in the competition build
- Single manager persona (D-015); no login.
- The data model keeps `workspace_id` on every record and `visibility` on sources; evidence visibility inherits source visibility. Permission checks exist as a pure policy function with unit tests even though the UI has one persona.

## 5. Acceptance criteria
- Secrets scan passes on the repo and the built client bundle.
- Live step without a valid access cookie → 401; wrong code → error; repeated failures → rate-limited.
- Run call caps enforced server-side (tests).
- T4 injection test passes (no state change, injection reported).
- Step endpoint rejects unknown source/commitment IDs and any free-text source field.

## 6. Later (post-competition, retained)
- Roles: Member (own/assigned commitments, permitted sources), Manager (team scope; review and assign), Reviewer capability, Workspace admin (membership, policies, integrations), Executive viewer (aggregates and authorized cross-team visibility; not automatically every transcript). Validate with SSI stakeholders.
- Server-side authorization on every read and write; tenant isolation; source-level visibility with inherited evidence permissions; evidence shown as "restricted" to users without source access.
- Least-privilege, revocable connector scopes; secure secret storage; encryption in transit and at rest; redacted logs and traces; audit of sensitive access.
- Upload validation and safe parsing; rate limits on uploads and agent execution.
- Retention, deletion, export and legal-hold policies; soft-delete of sources with "Source removed" shown on dependent evidence; no model training on company content without approval.
- Further threat scenarios: cross-department source access, connector scope creep, duplicate workflow execution creating duplicate reminders, confidential content in logs.
