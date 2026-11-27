# Commitment Radar — Visual Production Concept

**Document type:** UI/UX and visual production specification  
**Product:** Commitment Radar  
**Audience:** Product designers, frontend engineers, coding agents, competition judges and SSI management  
**Design objective:** Build a polished, credible enterprise application that makes agentic workflow automation understandable and demonstrable.

---

# 1. Product experience and visual positioning

## The product in one sentence

Commitment Radar is an intelligent operations command center that captures business commitments, establishes accountability, monitors progress, verifies completion and highlights risks before they become business problems.

## Visual identity

The application should feel like a combination of:

- An enterprise operations dashboard.
- A modern project intelligence platform.
- A carefully designed financial analytics product.
- An autonomous workflow system with transparent human oversight.

It should not look like:
- A generic AI chatbot.
- A conventional Kanban board.
- A generic CRM dashboard.
- A futuristic AI concept filled with glowing gradients and unnecessary animations.
- A developer monitoring console.

The experience should be approachable to a senior executive who has never used an agentic AI application, while providing enough operational depth to impress technically knowledgeable judges.

## Core design principles

1. **Clarity over decoration:** Every screen should answer a business question.
2. **Evidence over assumptions:** Every commitment should be traceable to its original source.
3. **AI with accountability:** Show what agents did, what evidence they used and where human approval is required.
4. **Actionable intelligence:** Surface risks and recommended actions rather than displaying metrics without context.
5. **Progressive disclosure:** Present a simple overview first; expose deeper operational details when requested.
6. **Human control:** AI can investigate, recommend and prepare actions, but restricted actions remain approval-gated.

---

# 2. Visual design direction

## Theme

Use a sophisticated light-first enterprise interface.

A dark theme can be considered later, but the primary competition experience should use a light interface because it improves readability, makes evidence and tables easier to scan, and feels appropriate for management software.

## Color palette

Updated 2026-11-27 (D-086, owner: "the design is looking pale and AI Slop"; chose the Operations direction). The earlier indigo/violet-on-cool-grey palette read as generic AI styling. Exact tokens: `specs/15` §5.

| Purpose | Color direction | Value |
|---|---|---|
| Primary | Near-black | `#0B0D12` |
| Signal (the one accent) | Burnt orange | `#C2410C` |
| Agent-made content | Violet, sparingly | `#6D5BD0` |
| Sidebar | Near-black | `#0E1116` |
| Main background | Neutral grey | `#F4F4F5` |
| Surface | White | `#FFFFFF` |
| Primary text | Zinc 900 | `#18181B` |
| Secondary text | Zinc 600 | `#52525B` |
| Borders | Zinc 200 | `#E4E4E7` |
| Success | Green | `#16A34A` |
| Warning | Amber | `#D97706` |
| Critical | Red | `#DC2626` |
| Informational | Blue | `#2563EB` |

The signal colour is used only for the primary action on a view, links, selection and the review-queue count, so it always means "act here".

Status colors must be consistent across charts, badges, timelines and commitment records.

Do not use colors as the only way of communicating status. Always combine them with text or icons.

## Typography

Use Geist (with Geist Mono for IDs, ticket keys and tool calls), D-086.

Suggested hierarchy:

| Element | Treatment |
|---|---|
| Page heading | 26–30px, semibold |
| Section heading | 16–19px, semibold |
| Card heading | 14–16px, medium |
| Body text | 13–14px |
| Supporting text | 12–13px |
| Table content | 13px |
| Metadata | 11–12px |

Avoid oversized typography. This is an information-dense enterprise application, not a marketing website.

## Layout and spacing

- Desktop-first design.
- Maximum use of available viewport width without making content feel stretched.
- Consistent 8px spacing system.
- Rounded corners between 8px and 12px.
- Subtle borders and restrained shadows.
- Clear separation between navigation, content and contextual detail.
- Tables should be compact but readable.
- Avoid excessive empty space in management dashboards.

---

# 3. Application shell

The application should use a persistent left sidebar, a compact top header and a flexible main content area.

## Sidebar

Suggested width: 240px expanded, approximately 68px collapsed.

**Brand area**
- Commitment Radar logo.
- Product name.

**Primary navigation**

1. Overview
2. Commitments
3. Review Queue
4. Sources
5. Agent Activity

The currently selected section should have a subtle indigo background, strong text contrast and a small navigation indicator.

Do not overload the sidebar with too many navigation items.

## Top header

The top header should include:

- Current page title or breadcrumb.

---

# 4. Primary screens

## Screen A — Management Overview

**Purpose:** Give management an immediate understanding of the organization's commitment health.

This is the most important screen in the application and should receive the greatest visual attention.

### Layout

The page starts with:

**Header**
- "Good morning" or "Operations Overview"
- Supporting text: "Here's the current state of organizational commitments."

**KPI row**

Each metric card should display:
- Main value.
- Comparison against the previous period, if real data exists.
- Small contextual explanation.
- Subtle visual indicator.

Do not invent performance improvements or percentages. If historical data is unavailable, show the current count without fabricated comparisons.

**Main content area**

Use a two-column layout.

Left column:
- Open commitments by status.

Right column:
- Priority Attention panel.
- Upcoming deadlines.
- High-risk commitments.
- Items awaiting management review.

**Lower section**

- Commitments by owner.
- Recent verified completions.
- Recent agent activity.

### Important visual behavior

A management user should be able to identify the following within seconds:

- What is overdue?
- What requires attention?
- What has recently been completed?
- Is the agent system actively processing work?

Use a restrained combination of cards, horizontal bars, charts and compact lists.

Avoid filling the page with unnecessary charts.

---

## Screen B — Commitments

**Purpose:** Provide the central operational workspace for every detected commitment.

This screen should feel like a structured business register rather than a basic task list.

### Header

- Page title: Commitments
- Supporting text: "Track ownership, deadlines and fulfillment across the organization."
- Search.
- Filters.

### Commitment table

Recommended columns:

| Column | Content |
|---|---|
| Commitment | Short, readable description |
| Owner | Person or unresolved ownership indicator |
| Due Date | Deadline and relative timing |
| Status | Current lifecycle state |
| Confidence | Extraction/resolution confidence where applicable |
| Source | Meeting |

Rows should have a subtle hover state.

Clicking a row should open a detailed commitment view, preferably in a right-side drawer on desktop.

### Filtering

Support filtering by:

- Status.
- Owner.
- Due date.
- Source.
- Risk level.

Filters should be composable.

The user should be able to combine multiple filters without losing context.

### Important distinction

Do not confuse extraction confidence with fulfillment status.

For example:
- A commitment can have high extraction confidence but unresolved ownership.
- A commitment can have a confirmed owner but an uncertain deadline.
- A commitment can be overdue but still awaiting verification.

These are separate business attributes and must remain visually distinct.

---

## Screen C — Commitment Detail

**Purpose:** Explain the complete lifecycle of an individual commitment.

This is where the product demonstrates its strongest value.

The detail view should use a large right-side drawer or dedicated detail page.

### Header

Display:
- Commitment description.
- Current status.
- Owner.
- Due date.
- Edit and action controls.

### Section 1 — Commitment summary

A clean summary of:
- What was promised.
- Who is responsible.
- Expected outcome.
- Deadline.
- Source.

### Section 2 — Original evidence

Show the original source with relevant text highlighted.

Example:

> "I'll send the revised client proposal by Thursday afternoon."

Display:
- Source name.
- Meeting or document date.
- Speaker.
- Timestamp or page reference where available.
- Extracted sentence.
- Link to original source.

Evidence should be visually distinguishable from AI-generated summaries.

### Section 3 — AI interpretation

Present structured findings:

- Commitment classification.
- Resolved owner.
- Resolved deadline.
- Confidence.
- Supporting evidence.
- Unresolved ambiguities.

Use concise explanations such as:

"Owner matched using the speaker identity and project context."

Do not expose hidden chain-of-thought or internal reasoning traces. Show the evidence, concise rationale and actions taken instead.

### Section 4 — Lifecycle timeline

A chronological timeline showing:

1. Commitment discovered.
2. Classification completed.
3. Owner and deadline resolved.
4. Human confirmation.
5. Progress updates.
6. Verification requested.
7. Completion verified.

Each event should show:
- Timestamp.
- Actor (person or agent).
- Action.
- Outcome.
- Evidence reference where applicable.

### Section 5 — Verification

Display the verification state prominently.

Never automatically mark a commitment completed simply because an agent found a potentially related document.

---

## Screen D — Review Queue

**Purpose:** Give humans control over uncertain or newly discovered commitments.

This is a critical screen for demonstrating responsible agentic automation.

### Header

"Review Queue"

Supporting text:

"Review extracted commitments and resolve items that require human confirmation."

### Queue categories

- New commitments.
- Uncertain owners.
- Uncertain deadlines.
- Ambiguous classifications.
- Possible duplicates.

### Review layout

Use a two-column interface.

Left:
- List of pending items.
- Review reason.
- Source information.
- Time waiting for review.

Right:
- Selected commitment.
- Original evidence.
- Agent interpretation.
- Suggested owner.
- Suggested deadline.
- Confidence and explanation.
- Available decisions.

### Human actions

- Confirm.
- Edit and confirm.
- Reject.
- Mark as duplicate.
- Request additional context.

Every decision should be recorded in the audit history.

The interface must make it clear which values came from the source and which were proposed by agents.

---

## Screen E — Sources

**Purpose:** Provide visibility into where commitments originate.

This screen manages ingested information.

### Source listing

Display:
- Source name.
- Meeting date.
- Processing status.
- Number of commitments discovered.
- Number awaiting review.
- Processing errors.

### Source detail

Show:
- Original content metadata.
- Processing timeline.
- Extracted commitments.
- Agent processing summary.
- Errors or warnings.
- Related commitments.

---

## Screen F — Agent Activity

**Purpose:** Make the multi-agent system visible and understandable without exposing technical internals unnecessarily.

This screen is an important differentiator for the competition.

It should not resemble a raw developer console.

### Header

"Agent Activity"

Supporting text:

"Monitor how AI agents investigate, interpret and manage organizational commitments."

### Overview metrics

- Active workflows.
- Completed workflows.
- Failed or retried tasks.

### Workflow activity

Show a chronological feed of workflow events.

Example:

**Commitment Discovery Agent**
- Identified 6 potential commitments.

**Classification Agent**
- Classified 4 as explicit commitments.
- Flagged 1 conditional statement.
- Flagged 1 tentative statement.

**Ownership Resolution Agent**
- Matched 3 owners.
- Sent 1 ambiguous owner for review.

**Deadline Resolution Agent**
- Resolved 2 deadlines.
- Flagged 1 missing deadline.

**Verification Agent**
- No verification action required yet.

### Workflow detail

Selecting a workflow should show:
- Initial trigger.
- Agent delegation sequence.
- Agent responsible for each step.
- Input and output summaries.
- Evidence references.
- Tool calls and their results.
- Retry attempts.
- Final workflow outcome.

Use a visual step timeline or connected workflow diagram.

The user should be able to see which agents collaborated and how their work contributed to the outcome.

### Important restrictions

Do not present fictional agent activity as real execution.

Do not show fabricated performance metrics.

Use actual execution records from the system. Synthetic demo workflows should be clearly identified as demo data.

---

# 5. Reusable component system

Build reusable components rather than implementing each screen independently.

Suggested component groups:

## Navigation
- ApplicationSidebar
- TopHeader
- Breadcrumbs

## Metrics
- MetricCard
- StatusSummary

## Commitments
- CommitmentTable
- CommitmentRow
- CommitmentStatus
- OwnerAvatar
- DueDateIndicator
- CommitmentDetailDrawer
- CommitmentTimeline
- EvidenceCard

## Review
- ReviewQueueList
- ReviewReason
- ConfidenceIndicator
- SuggestedValue
- ApprovalActions
- ReviewDecisionHistory

## Agent observability
- AgentActivityFeed
- AgentWorkflowTimeline
- AgentStepCard
- AgentStatus
- ToolExecutionCard

## Sources
- SourceCard
- SourceStatus
- SourceProcessingTimeline

## General
- EmptyState
- ErrorState
- LoadingSkeleton
- ConfirmationDialog
- FilterPanel
- SearchInput
- ToastNotification
- Pagination

All components should use consistent spacing, typography, colors and interaction behavior.

---

# 6. Interaction and motion design

The application should feel responsive and polished without unnecessary animation.

Recommended interactions:

- Sidebar collapse/expand.
- Smooth drawer opening and closing.
- Subtle row hover.
- Animated status transitions.
- Skeleton loading for tables and cards.
- Progress indicators during source processing.
- Timeline updates as workflow events arrive.
- Clear confirmation feedback after review decisions.
- Toast messages for successful and failed actions.

Use short transitions, generally around 150–250ms.

Avoid:
- Continuous decorative animations.
- Excessive gradients.
- Flashing agent indicators.
- Animations that delay user interaction.
- Fake live activity.

Agent activity should update from actual system events, not simulated timers.

---

# 7. Responsive behavior

Although the competition demo should prioritize desktop, the layout must remain usable on smaller screens.

## Desktop

- Full sidebar.
- Multi-column dashboard.
- Wide commitment table.
- Side drawer for detail views.

## Tablet

- Collapsible sidebar.
- Reduced dashboard columns.
- Selectively condensed tables.
- Detail view can become full-screen.

## Mobile

- Compact navigation.
- Stacked dashboard cards.
- Card-based commitment list.
- Full-screen commitment detail.
- Simplified review experience.

Do not attempt to squeeze the desktop table into a narrow mobile viewport.

---

# 8. States and edge cases

Every screen must account for:

- Initial loading.
- Empty data.
- No search results.
- Partial data.
- Processing in progress.
- Processing failed.
- Permission denied.
- Network interruption.
- Agent failure.
- Agent retry.
- Human approval pending.
- Stale data.
- Successful action.
- Rejected action.

Important examples:

**Awaiting review**

"This commitment was identified, but its owner needs confirmation before it can be tracked."

**Agent failure**

"Ownership resolution could not be completed. The original evidence is preserved and this item has been sent for review."

**No verification evidence**

"This commitment is marked as fulfilled by its owner but has not yet been independently verified."

The interface should never hide failures or present uncertain information as confirmed facts.

---

# 9. Demo experience and visual storytelling

The visual experience should support a coherent competition demonstration.

Recommended demo sequence:

1. Open the Management Overview and show the current commitment health.
2. Show the extraction workflow and the agents involved.
3. Open the Review Queue and demonstrate an ambiguous owner or deadline.
4. Confirm a commitment.
5. Open its detail view and show the source evidence and lifecycle timeline.
6. Demonstrate a verification request and the evidence-based completion process.
7. Return to the dashboard and show the updated operational picture.
8. Open Agent Activity to explain the delegation and execution history.

The demo should tell a business story:

"A commitment was made in a meeting. The system captured it, determined what was promised, identified the responsible person, established a deadline, requested human confirmation where needed, tracked progress and verified the outcome."

The audience should understand the value before being shown the underlying agent architecture.

---

# 10. Visual implementation priorities

Build the experience in this order:

**Priority 1 — Core application shell**
- Navigation.
- Header.
- Theme tokens.
- Typography.
- Reusable components.

**Priority 2 — Management Overview**
- KPI cards.
- Attention panel.
- Commitment health.
- Recent activity.

**Priority 3 — Commitment register**
- Table.
- Filters.
- Search.
- Detail drawer.
- Evidence and lifecycle timeline.

**Priority 4 — Review Queue**
- Pending items.
- Evidence comparison.
- Confirmation and rejection actions.

**Priority 5 — Agent Activity**
- Workflow feed.
- Agent delegation timeline.
- Execution details.

**Priority 6 — Sources**
- Source processing.

**Priority 7 — Responsive behavior and polish**
- Tablet/mobile.
- Empty and error states.
- Accessibility.
- Motion.
- Final visual refinement.

---

# 11. Design quality and acceptance criteria

The visual implementation is not complete until:

- All primary screens share a consistent visual language.
- Management can understand the dashboard without technical explanation.
- Commitment ownership, deadlines and statuses are immediately distinguishable.
- Every commitment can be traced to its source evidence.
- Uncertain agent findings are visually distinct from confirmed information.
- Human approval actions are clear and auditable.
- Agent activity is understandable to nontechnical users.
- Agent execution records reflect actual system events.
- Loading, empty, error and permission states are implemented.
- The experience works at desktop and tablet widths.
- No fabricated statistics, confidence values or execution events are displayed.
- The demo can be completed without relying on hidden developer tools.

**Final design principle:** Commitment Radar should make AI feel like a dependable operations team working behind the scenes, not a chatbot that happens to have access to company data.
