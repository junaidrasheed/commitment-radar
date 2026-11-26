// npm run data          → writes data/datasets/kestrel/** and data/answer-keys/*.json
// npm run check:data    → regenerates in memory and fails on any difference or invalid record (specs/17 §2)
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import {
  Artifact, AuditEvent, Client, Commitment, Person, Project, Segment, Source, Team, VerificationRecord, Workspace, type Evidence,
} from "@/lib/schemas";
import { AnswerKey } from "@/lib/schemas/eval";
import { buildEvidence, isEvidence, locateQuote } from "@/lib/engines/quotes";
import { noDeadline, resolveDate, toDeadline } from "@/lib/engines/dates";
import * as K from "./dataset/kestrel";

const ROOT = process.cwd();
const DS = "data/datasets/kestrel";
const fail = (msg: string): never => {
  throw new Error(msg);
};

// ---------- transcripts (docs/DATASET.md §5, verbatim) ----------
type Turn = { ordinal: number; speaker: string; text: string };
function parseTranscripts(md: string): Map<string, { participants: string[]; turns: Turn[] }> {
  const out = new Map<string, { participants: string[]; turns: Turn[] }>();
  const section = md.split(/^## 5\. Transcripts.*$/m)[1]?.split(/^## 6\./m)[0] ?? fail("DATASET.md §5 not found");
  const blocks = section.split(/^### /m).slice(1);
  for (const block of blocks) {
    const head = block.split("\n")[0]!;
    const id = head.split(" ")[0]!;
    const pm = head.match(/Participants:\s*(.+)$/) ?? fail(`no participants for ${id}`);
    const participants = pm[1]!.split(",").map((s) => s.trim());
    const turns: Turn[] = [];
    for (const line of block.split("\n")) {
      const m = line.match(/^\|\s*(\d{3})\s*\|\s*([^|]+?)\s*\|\s*(.+?)\s*\|\s*$/);
      if (m) turns.push({ ordinal: Number(m[1]), speaker: m[2]!, text: m[3]! });
    }
    turns.forEach((t, i) => t.ordinal === i + 1 || fail(`${id}: segment ordinals not consecutive at ${t.ordinal}`));
    out.set(id, { participants, turns });
  }
  return out;
}

function buildSource(meta: K.SourceMeta, tr: { participants: string[]; turns: Turn[] }) {
  const segments: Segment[] = [];
  let canonical = "";
  tr.turns.forEach((t, i) => {
    if (i > 0) canonical += "\n\n";
    canonical += `${t.speaker}: `;
    const start = canonical.length;
    canonical += t.text;
    const personId = K.speakerMap[t.speaker] ?? fail(`${meta.id}: unknown speaker ${t.speaker}`);
    segments.push({
      id: `${meta.id}-${String(t.ordinal).padStart(3, "0")}`, sourceId: meta.id, ordinal: t.ordinal, speakerLabel: t.speaker,
      speakerPersonId: personId, text: t.text, startOffset: start, endOffset: canonical.length,
    });
  });
  for (const s of segments) if (canonical.slice(s.startOffset, s.endOffset) !== s.text) fail(`${s.id}: offset mismatch`);
  const source: Source = {
    id: meta.id, projectId: meta.projectId, title: meta.title, sourceType: "meeting_transcript", startedAt: meta.startedAt,
    timezone: K.TZ, participants: tr.participants.map((label) => ({ label, personId: K.speakerMap[label] ?? null })),
    isFollowUpOf: meta.isFollowUpOf, checksum: createHash("sha256").update(canonical, "utf8").digest("hex"), visibility: "project",
    contextOnly: meta.contextOnly,
  };
  return { source: Source.parse(source), segments: z.array(Segment).parse(segments), canonical };
}

// ---------- seed-base (§6.1) ----------
function buildSeedBase(segById: Map<string, Segment>, sourceById: Map<string, Source>) {
  const commitments: Commitment[] = [];
  const audit: AuditEvent[] = [];
  let auditN = 0;
  const au = (e: Omit<AuditEvent, "id" | "atReal">) =>
    audit.push(AuditEvent.parse({ ...e, id: `AU-seed${String(++auditN).padStart(4, "0")}`, atReal: Date.parse(e.atDemo) }));
  const ev = (seg: Segment, quote: string, kind: Evidence["kind"]): Evidence => {
    const e = buildEvidence(seg, quote, kind);
    return isEvidence(e) ? e : fail(`${seg.id}: evidence quote not found: ${quote} (${e.error})`);
  };

  // D-077: each seeded commitment's ticket agrees with it (project, state, assignee).
  const STATE_OK: Record<string, string[]> = {
    open: ["backlog", "todo"], in_progress: ["in_progress", "in_review"], blocked: ["todo", "in_progress", "in_review"],
    done_reported: ["done"], verified: ["done"], cancelled: ["canceled"],
  };
  const artifactById = new Map(K.artifacts.map((a) => [a.id, a]));
  for (const c of K.seedCommitments) {
    const art = artifactById.get(c.trackerRef);
    if (!art?.ticket || art.projectId !== c.projectId) return fail(`${c.id}: trackerRef ${c.trackerRef} must be a ticket of ${c.projectId}`);
    const t = { ticket: art.ticket };
    const st = t.ticket.stateHistory.at(-1)!.state;
    if (!STATE_OK[c.state]!.includes(st)) fail(`${c.id} is ${c.state} but ${t.ticket.key} is ${st}`);
    if ((c.state === "blocked") !== t.ticket.labels.includes("blocked")) fail(`${c.id}: blocked state and ${t.ticket.key}'s blocked label disagree`);
    if (c.owedBy === "firm" && c.owner !== t.ticket.assigneePersonId) fail(`${c.id}: owner ${c.owner} is not ${t.ticket.key}'s assignee`);
  }
  for (const c of K.seedCommitments) {
    const seg = segById.get(c.segmentId) ?? fail(`${c.id}: unknown segment ${c.segmentId}`);
    const src = sourceById.get(seg.sourceId)!;
    const statement = ev(seg, seg.text, "statement");
    let deadline = noDeadline(K.TZ);
    const evidence = [statement];
    if (c.deadlinePhrase && c.deadlineQuote) {
      const dEv = ev(seg, c.deadlineQuote, "deadline");
      const r = resolveDate(c.resolveAs ?? c.deadlinePhrase, src.startedAt, K.TZ);
      if (!r.date) fail(`${c.id}: deadline phrase did not resolve`);
      deadline = toDeadline(c.deadlinePhrase, r, K.TZ, dEv);
      if (c.daypartOverride) deadline = { ...deadline, precision: "daypart", daypart: c.daypartOverride };
      evidence.push(dEv);
    }
    const created = src.startedAt;
    commitments.push(Commitment.parse({
      id: c.id, workspaceId: K.workspace.id, candidateId: null, projectId: c.projectId, title: c.title, description: c.description,
      owner: { personId: c.owner, teamId: null }, owedBy: c.owedBy, counterpartyPersonId: c.counterparty, deadline,
      condition: null, trigger: null, completionCriteria: c.criteria, state: c.state, stateReason: c.stateReason,
      doneReport: c.doneReport ?? null, rescheduleCount: 0, evidence, trackerRef: c.trackerRef, createdAt: created, updatedAt: c.stateAt ?? created,
    }));
    if (c.state !== "open" && c.stateAt) {
      if (c.state === "verified") continue; // recorded with its verification decision below
      au({
        atDemo: c.stateAt, actor: c.state === "cancelled" ? "manager" : "system", action: "commitment_transition", subjectType: "commitment",
        subjectId: c.id, before: { state: "open" }, after: { state: c.state }, reason: c.stateReason ?? c.doneReport?.note ?? null,
      });
    }
  }

  const verifications: VerificationRecord[] = [
    {
      id: "VR-seedc001", commitmentId: "C-01", method: "artifact_check", verdict: "verified",
      perCriterion: [{ criterion: "Environment access list shared with Daniel", status: "met",
        evidence: [{ artifactId: "A-13", version: null, shareAt: null, ticketState: "done" },
          { artifactId: "A-01", version: "1.0", shareAt: "2026-11-19T11:05:00+05:00", ticketState: null }],
        note: "ATL-101 is Done and links the final access list, version 1.0, shared with Daniel on 19 Nov at 11:05." }],
      rationale: "The final access list was shared with Daniel before the deadline.", runId: null, decision: "accepted",
      overrideVerdict: null, overrideReason: null, attestationNote: null, decidedAt: "2026-11-19T12:00:00+05:00", createdAt: "2026-11-19T12:00:00+05:00",
    },
    {
      id: "VR-seedc010", commitmentId: "C-10", method: "manager_attestation", verdict: "verified",
      perCriterion: [{ criterion: "Data dictionary shared with the team", status: "met", evidence: [], note: "Attested by the manager." }],
      rationale: "Manager attestation.", runId: null, decision: "accepted", overrideVerdict: null, overrideReason: null,
      attestationNote: "Seen in the team space", decidedAt: "2026-11-18T16:00:00+05:00", createdAt: "2026-11-18T16:00:00+05:00",
    },
  ].map((v) => VerificationRecord.parse(v));
  for (const v of verifications) {
    au({ atDemo: v.createdAt, actor: "manager", action: "verification_recorded", subjectType: "verification", subjectId: v.id,
      before: null, after: { commitmentId: v.commitmentId, method: v.method, verdict: v.verdict }, reason: null });
    au({ atDemo: v.decidedAt!, actor: "manager", action: "verification_decided", subjectType: "verification", subjectId: v.id,
      before: null, after: { decision: v.decision }, reason: null });
    au({ atDemo: v.decidedAt!, actor: "manager", action: "commitment_transition", subjectType: "commitment", subjectId: v.commitmentId,
      before: { state: "open" }, after: { state: "verified" }, reason: v.attestationNote });
  }
  audit.sort((a, b) => a.atReal - b.atReal || a.id.localeCompare(b.id));
  return { seedVersion: K.workspace.seedVersion, commitments, verifications, audit };
}

// ---------- assemble ----------
export function buildAll(): Map<string, string> {
  const md = readFileSync(join(ROOT, "docs/DATASET.md"), "utf8");
  const transcripts = parseTranscripts(md);
  const files = new Map<string, string>();
  const put = (path: string, value: unknown) => files.set(path, JSON.stringify(value, null, 2) + "\n");

  put(`${DS}/workspace.json`, {
    workspace: Workspace.parse(K.workspace), clients: z.array(Client).parse(K.clients), teams: z.array(Team).parse(K.teams),
  });
  put(`${DS}/people.json`, z.array(Person).parse(K.people));
  put(`${DS}/projects.json`, z.array(Project).parse(K.projects));
  const artifacts = z.array(Artifact).parse(K.artifacts);
  // D-076: tickets link documents and are blocked by tickets, all in the same project; keys are unique.
  const artById = new Map(artifacts.map((a) => [a.id, a]));
  if (artById.size !== artifacts.length) fail("duplicate artifact ID");
  const keys = artifacts.flatMap((a) => (a.ticket ? [a.ticket.key] : []));
  if (new Set(keys).size !== keys.length) fail("duplicate ticket key");
  for (const a of artifacts) {
    if ((a.kind === "ticket") !== (a.ticket !== null)) fail(`${a.id}: kind and ticket data disagree`);
    for (const [ids, kind] of [[a.ticket?.links ?? [], "document"], [a.ticket?.blockedBy ?? [], "ticket"]] as const) {
      for (const id of ids) {
        const t = artById.get(id);
        if (!t || t.kind !== kind || t.projectId !== a.projectId) fail(`${a.id}: ${id} must be a ${kind} of ${a.projectId}`);
      }
    }
  }
  put(`${DS}/artifacts.json`, artifacts);

  const segById = new Map<string, Segment>();
  const sourceById = new Map<string, Source>();
  for (const meta of K.sourceMeta) {
    const tr = transcripts.get(meta.id) ?? fail(`transcript ${meta.id} missing from DATASET.md`);
    const { source, segments } = buildSource(meta, tr);
    sourceById.set(source.id, source);
    for (const s of segments) segById.set(s.id, s);
    put(`${DS}/sources/${meta.id}.json`, { source, segments });
  }
  if (transcripts.size !== K.sourceMeta.length) fail("DATASET.md has transcripts without source metadata");

  put(`${DS}/seed-base.json`, buildSeedBase(segById, sourceById));

  for (const key of K.answerKeys) {
    const k = AnswerKey.parse(key);
    const refs = [...k.candidates, ...k.observations, ...k.traps, ...k.updates].flatMap((x) => x.segmentIds);
    for (const id of refs) if (!segById.has(id)) fail(`${k.sourceId}: answer key references unknown segment ${id}`);
    put(`data/answer-keys/${k.sourceId}.json`, k);
  }
  const total = K.answerKeys.reduce((n, k) => n + k.candidates.length, 0);
  if (total !== 15) fail(`answer key must have 15 key candidates, found ${total}`);
  return files;
}

/** Independent re-validation of the written files (offsets, checksums, evidence). */
function validateFiles(files: Map<string, string>) {
  for (const [path, text] of files) {
    if (!path.includes("/sources/")) continue;
    const { source, segments } = JSON.parse(text) as { source: Source; segments: Segment[] };
    const canonical = segments.map((s) => `${s.speakerLabel}: ${s.text}`).join("\n\n");
    const sum = createHash("sha256").update(canonical, "utf8").digest("hex");
    if (sum !== source.checksum) fail(`${source.id}: checksum mismatch`);
    for (const s of segments) if (canonical.slice(s.startOffset, s.endOffset) !== s.text) fail(`${s.id}: bad offsets`);
  }
  const segs = new Map<string, Segment>();
  for (const [path, text] of files) if (path.includes("/sources/")) for (const s of (JSON.parse(text) as { segments: Segment[] }).segments) segs.set(s.id, s);
  const seed = JSON.parse(files.get(`${DS}/seed-base.json`)!) as { commitments: Commitment[] };
  for (const c of seed.commitments) {
    for (const e of c.evidence) {
      const r = locateQuote(segs.get(e.segmentId), e.quote);
      if (!r.ok || r.startOffset !== e.startOffset || r.endOffset !== e.endOffset) fail(`${c.id}: evidence does not verify`);
    }
  }
}

function main() {
  const check = process.argv.includes("--check");
  const files = buildAll();
  validateFiles(files);
  if (!check) {
    for (const [path, text] of files) {
      mkdirSync(dirname(join(ROOT, path)), { recursive: true });
      writeFileSync(join(ROOT, path), text);
    }
    console.log(`data: wrote ${files.size} files`);
    return;
  }
  const problems: string[] = [];
  for (const [path, text] of files) {
    const abs = join(ROOT, path);
    if (!existsSync(abs)) problems.push(`missing: ${path}`);
    else if (readFileSync(abs, "utf8") !== text) problems.push(`out of date: ${path}`);
  }
  for (const dir of [`${DS}/sources`, "data/answer-keys"]) {
    if (!existsSync(join(ROOT, dir))) continue;
    for (const f of readdirSync(join(ROOT, dir))) if (!files.has(`${dir}/${f}`)) problems.push(`unexpected file: ${dir}/${f}`);
  }
  if (problems.length) {
    console.error(`check:data failed (run \`npm run data\` after changing docs/DATASET.md or scripts/dataset):\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`check:data ok (${files.size} files match docs/DATASET.md; checksums, offsets and seed evidence verified)`);
}

try {
  main();
} catch (e) {
  console.error(`data build failed: ${(e as Error).message}`);
  process.exit(1);
}
