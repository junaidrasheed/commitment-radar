# Official rules snapshot (source of truth for competition rules)

**Provenance.** Rules captured on 2026-11-02 from the SSI AI hackathon site (pages `/`, `/use-cases`, `/rules`, `/guide`, `/submit`) during the earlier *Unbilled* exploration, carried over here unchanged because they are competition-wide. Organizer answers to Q-1…Q-5 recorded by the owner on 2026-11-25.

**Re-verify every item at kickoff (Fri 27 Nov 2026, 00:00 PKT).** If the live site differs from this file, the live site wins: update this file and `COMPLIANCE.md` the same day and tell the owner.

Each rule has an ID used by `COMPLIANCE.md`, `SPECS.md` and `PLAN.md`.

## Eligibility and format
| ID | Rule (paraphrased closely from the site) |
|---|---|
| R-01 | Individual work: one person, one product, one entry. Built in your own repo, deployed from your own Vercel account. |
| R-02 | Registered on the portal with an SSI email (done; confirmed by the owner 2026-11-25). |
| R-03 | Build weekend **Fri 27 Nov 00:00 PKT → Sun 29 Nov 23:59 PKT**: build and deploy a live agentic AI app. |
| R-04 | Submissions close **Sun 29 Nov 2026, 23:59 PKT**. Resubmission allowed; the latest one is evaluated. |

## What every entry must do
| ID | Rule |
|---|---|
| R-10 | Agentic AI solution: agents that **plan, call tools or APIs and act on the results**, live through the organizer-provided LiteLLM key, **not a single prompt**. |
| R-11 | Multi-agent workflows (distinct roles handing work to each other) are strongly encouraged and **score higher**. |
| R-12 | **Public or made-up data only.** No client, customer or internal company data, not even for testing. |
| R-13 | **Live on Vercel**: a working public URL evaluators can open and use. |
| R-14 | Build in **JavaScript (Next.js) or Python (FastAPI/Flask)**. Streamlit and Gradio are not allowed. |
| R-15 | Working core first: get one agent flow working end to end, then add agents, tools and polish. Showing each agent's steps in the app helps evaluators score orchestration. |

## Guardrails
| ID | Rule |
|---|---|
| R-20 | Store the LiteLLM key as a Vercel environment variable (`.env.local` locally). **Never commit it.** |
| R-21 | Call LiteLLM **only from server code**. Never from page code; never in a `NEXT_PUBLIC_*` (or equivalent client-exposed) variable. |
| R-22 | Use **Accept Edits** mode in Cursor / Claude Code, not full auto. Review changes. Don't let an AI agent run unattended on the work laptop. |
| R-23 | Don't share keys between participants. If the key leaks, tell the organizers immediately. |
| R-24 | Tools: Cursor or Claude Code to build; LiteLLM key for model access (spend cap per key, usage tracked); Vercel Hobby (free). |

## Submission
| ID | Rule |
|---|---|
| R-30 | Submit on the portal: **GitHub repo URL**, **live Vercel URL**, **project summary ≤ 600 characters** (what you built, who it's for, 1–3 standout points). |
| R-31 | Use the **short production `.vercel.app` domain**, not a deployment-specific URL (those can show a Vercel login wall). |
| R-32 | GitHub repo must be **public** and contain **no API keys** (search the repo for `sk-`). |
| R-33 | Open the live URL in a private/incognito window and use the main feature end to end before submitting. Last deployment shows **Ready**. |
| R-34 | **Keep the app deployed and working until winners are announced** (mid-December 2026). Evaluators open the live URL directly over the following weeks. |

## Judging (five criteria, counted equally; panel = SSI upper management)
| ID | Criterion | Site's own wording |
|---|---|---|
| J-1 | Completeness (including multi-agent orchestration) | "Does it work end to end? Multi-agent orchestration counts here." "The more real work your agents do (planning, using tools, checking each other's results), the stronger your Completeness score." |
| J-2 | Creativity & uniqueness | "Is the idea fresh and specific?" |
| J-3 | Technical execution | "Clean build, sensible agents, API key kept out of the code." |
| J-4 | Presentation & live product | "Live on Vercel and easy to demo." |
| J-5 | Business value of the proposed solution | "Would someone at SSI or a client actually use it?" |

## Platform limits called out by the guide (Vercel Hobby)
| ID | Limit | Implication for Commitment Radar |
|---|---|---|
| L-1 | 5 minutes per request (504 after). | One agent step per request; the page drives the sequence. |
| L-2 | Nothing kept between requests; files written to disk vanish. | All data bundled as files; visitor state lives in the browser (D-013, D-014). |
| L-3 | 4.5 MB per request/response. | Requests carry only the step's inputs; bundled data is loaded server-side. |
| L-4 | Every agent call spends the capped key budget; rate limits apply. | Hard call caps per step and per run; recorded runs for everyday viewing. |
| L-5 | Tool calling depends on the model. | The agent runtime must work with or without native tool calling. |
| L-6 | Anyone with the URL spends your budget. | Live runs behind an access code (D-016). |

## Organizer answers (recorded by the owner, 2026-11-25)
| Q | Question | Answer |
|---|---|---|
| Q-1 | Is pre-kickoff work allowed, including code? | **Yes.** Code may be written before 27 Nov. (Implementation in this repo still waits for the owner's explicit go-ahead.) |
| Q-2 | Which models are enabled; tool calling / JSON mode? | **LiteLLM only; the key (and model list) will be shared on Friday 27 Nov.** Tool-calling and JSON-mode support unknown until then. **Update 2026-11-26 (organizer feedback, relayed by the owner):** the gateway will offer Claude Sonnet 5.5 and Haiku models. |
| Q-3 | Is a clearly labelled recorded run acceptable as a demo fallback? | **Yes.** |
| Q-4 | Is a live-run access code printed in the submission summary acceptable? | **Yes.** |
| Q-5 | Key spend cap; active through December? | **Low: about $5–10 in total.** Exact figure to be shared by the owner. Treat as the budget for the whole competition, including evaluation. **Update 2026-11-26 (owner):** **$25 in total, a one-off spend cap** for the whole product (probe, evaluation, recordings and every judge's live run); no room for trial-and-error testing on the key. |
