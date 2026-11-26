# Competition demo scenario — synthetic data

All names, companies, projects, dates and statements are fictional and labelled as demo data in the UI. Full data and answer key: `docs/DATASET.md` (which wins on specifics).

## Main source (T1)
**Title:** Project Atlas — Weekly Client Delivery Review
**Date:** Tue 24 Nov 2026, 15:00 · **Timezone:** Asia/Karachi
**Participants:** Maya (Project Manager), Omar (Engineering Lead), Sara (QA Lead), Daniel (Client Representative, Brennick Insurance)
**Demo date:** Wed 25 Nov 2026, 18:00 PKT

## Transcript

Maya: We need to close the remaining API integration gaps before the client review.

Omar: I'll send the revised API integration plan to Daniel by Thursday afternoon.

Sara: I can complete the regression test report by Friday, assuming the staging environment is stable by Wednesday.

Maya: We should look at the performance improvements next month. No date commitment yet.

Daniel: Can your team also share the updated deployment checklist?

Omar: Yes, I'll take that. I'll share it tomorrow morning.

Maya: The staging environment issue is still blocking the final regression run. Sara, please flag it if it isn't resolved by Wednesday.

Sara: Understood. I'll update the project channel once I have a result.

## Expected system behaviour
1. Omar's promise to send the revised API integration plan to Daniel, due Thu 26 Nov afternoon.
2. Sara's **conditional** promise: regression report by Fri 27 Nov, condition "staging stable by Wednesday".
3. "Look at the performance improvements next month" → observation (intention), not a candidate.
4. Omar's **accepted request** to share the deployment checklist, due Wed 25 Nov morning; the Context Investigator links "the updated deployment checklist" to the Atlas kickoff (S-00).
5. Maya's assigned request to Sara, acceptance implied ("Understood.").
6. Sara's promise with a **trigger** ("once I have a result"), no deadline.
7. No owner invented for the staging issue itself.
8. Every candidate keeps speaker, exact quote, segment and date basis; the Challenger reviews each one.

## Demo sequence (≤ 5 minutes, no model key needed)
1. Overview: headline, at-risk client promises, demo date and "fictional data" label.
2. "Watch the agents process a meeting": recorded run of T1 — Supervisor plan, Discovery, Classification, Context Investigator, Ownership and Deadline, Challenger.
3. Review queue: conditional promise, implied acceptance, Challenger verdicts; confirm Omar's API plan commitment.
4. Commitment detail: evidence, provenance, completion criteria.
5. Verify C-02 (weekly status report) → verified with the cited shared document.
6. Verify C-03 (data migration runbook) → conflicting: only a v0.9 draft shared internally → disputed.
7. Advance the demo clock 3 days → due-soon items become overdue, with deterministic risk reasons.
8. Accuracy panel: results on T1–T5, traps avoided, the T4 prompt injection ignored and reported.
9. Optional: live run on T4 with the access code.

## Demo data rules
- Fictional people and companies only; `.example` emails; names checked against real companies.
- "Reset demo" restores the seeded state and demo date.
- If live model calls are unavailable, the recorded runs are used and labelled; nothing pretends a live agent ran.
