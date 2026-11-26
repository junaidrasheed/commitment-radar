# SPEC-06 — Drafts (clarification, reminders, escalations)

Status: Baseline v2 (2026-11-25). Decisions: D-007, D-022, D-030. Agent contract: `specs/10` §3.9.

## Goal
Help the manager follow up quickly, without the product ever sending anything.

## Competition scope
- **Clarification drafts (MUST):** when a candidate is marked "Needs clarification", Communication Drafting writes a short question to the proposed owner if internal, else the internal counterparty, else the project's manager (`Project.managerPersonId`), based on the reviewer's question and the evidence.
- **Reminder and escalation drafts (SHOULD):** for commitments flagged by risk rules, drafts to the owner (reminder) or the owner's team manager (escalation).
- **Drafts only (D-030):** there is no approval step and no send step. The UI shows the draft with recipient, reason, evidence and a "Copy text" button, labelled "Draft — Commitment Radar never sends messages".
- Recipients must be internal people (client contacts are rejected by a post-check). Client-owed commitments get reminders addressed to the internal counterparty to chase, not to the client.
- Drafts can be edited or discarded by the manager; edits are audited.

## Acceptance criteria
- A clarification draft is created when a candidate is parked for clarification.
- No draft can be addressed to an external person.
- No send action exists anywhere in the UI or API.
- Draft text contains no facts or dates absent from the commitment/evidence (post-check on dates and names).

## Later (post-competition, retained)
- Sending through email/calendar/chat connectors only after explicit approval by an authorized approver who is not the requester.
- Approval bound to the exact draft version and recipient; any change requires new approval.
- Record approval, send attempt, result and provider message ID; visible, retryable failures; respect opt-outs and communication policy.
- Configurable reminder cadence and escalation policy by commitment type/team; no autonomous client or senior-management escalation.
