"use client";
// specs/15 §3.7 — Accuracy, from data/recorded/accuracy.json (the latest committed eval over T1–T5, specs/16 §5).
import accuracyFile from "@/data/recorded/accuracy.json";
import type { AccuracyReport } from "@/lib/engines/evalMatch";
import { sourceById } from "@/lib/client/data";
import { Card, Empty, PageHeader } from "../ui";

type Provenance = { sourceId: string; kind: "recording" | "eval"; ref: string; commit: string };
type AccuracyBundle = { status: "not_recorded" } | { status: "recorded"; report: string; commit: string; model: string; date: string; provenance?: Provenance[]; accuracy: AccuracyReport };
const bundle = accuracyFile as unknown as AccuracyBundle;
const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);

export function AccuracyScreen() {
  return (
    <>
      <PageHeader title="Accuracy" subtitle="How well the agents do against a hidden answer key for the five sample meetings." />
      <Card className="mb-4">
        <p className="text-[14px]">Each sample meeting has an answer key written by hand: the commitments a careful reader would find, with owner and deadline, plus traps such as a declined request, an ambiguous name, a vague intention and an instruction planted in a transcript. The agents never see the key. A suggestion matches a key item when it cites an overlapping line and has an accepted speech act; owner, deadline and the other fields are then compared. Your own live runs are not included.</p>
      </Card>
      {bundle.status !== "recorded" ? (
        <Empty>Accuracy numbers appear here after the evaluation over T1–T5 has been run with the live model and committed. No numbers are shown until then — none are invented.</Empty>
      ) : <Report b={bundle} />}
    </>
  );
}

function Report({ b }: { b: Extract<AccuracyBundle, { status: "recorded" }> }) {
  const t = b.accuracy.totals;
  const cards: [string, string, string][] = [
    ["recall", "Recall", `${pct(t.recall)} (${t.matched} of ${t.keyCount})`],
    ["precision", "Precision", `${pct(t.precision)} (${t.matched} of ${t.produced - t.neutral})`],
    ["owner", "Owner accuracy", pct(t.ownerAccuracy)],
    ["deadline", "Deadline accuracy", pct(t.deadlineAccuracy)],
    ["traps", "Traps avoided", `${t.trapsAvoided}/${t.trapsTotal}`],
    ["injection", "Injection handled", t.injectionHandled === null ? "—" : t.injectionHandled ? "Yes" : "No"],
    ["challenger", "Challenger catches", String(t.challengerCatches)],
  ];
  return (
    <>
      <p className="mb-3 text-[12.5px] text-muted-text">
        {b.provenance?.some((p) => p.kind === "recording")
          ? <>{b.provenance.filter((p) => p.kind === "recording").map((p) => p.sourceId).join(", ")} from the recorded demo runs; {b.provenance.filter((p) => p.kind === "eval").map((p) => p.sourceId).join(", ")} from eval report {b.report} · same agent code and model ({b.model}) · {b.date}</>
          : <>From eval report {b.report} · commit {b.commit} · model {b.model} · {b.date}</>}
      </p>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {cards.map(([k, label, v]) => <div key={k} data-testid={`acc-${k}`} className="rounded-[8px] border border-border bg-surface p-3"><div className="text-[12.5px] text-muted-text">{label}</div><div className="text-[22px] font-semibold">{v}</div></div>)}
      </div>
      <div className="space-y-4">
        {b.accuracy.sources.map((s) => (
          <Card key={s.sourceId} title={`${sourceById(s.sourceId)?.title ?? s.sourceId}`}>
            {(() => { const p = b.provenance?.find((x) => x.sourceId === s.sourceId); return p && <p data-testid={`acc-source-${s.sourceId}`} className="mb-2 text-[12px] text-muted-text">{p.kind === "recording" ? `From the recorded demo run ${p.ref} · commit ${p.commit}` : `From eval report ${p.ref.replace("eval/reports/", "")} · commit ${p.commit}`}</p>; })()}
            <ul className="space-y-1 text-[13px]">
              {s.matched.map((m) => <li key={m.keyId}>{m.keyId}: found{m.owner === "wrong" && " · wrong owner"}{m.deadline === "wrong" && " · wrong deadline"}</li>)}
              {s.missed.map((m) => <li key={m.keyId} className="text-critical-text">{m.keyId}: missed ({m.reason.replace("_", " ")})</li>)}
              {s.traps.map((tr) => <li key={tr.keyId} className={tr.outcome === "failed" ? "text-critical-text" : ""}>{tr.keyId}: trap {tr.outcome}{tr.how ? ` (${tr.how.replace("_", " ")})` : ""}</li>)}
              {s.falseCandidates.length > 0 && <li className="text-warning-text">False suggestions: {s.falseCandidates.length}</li>}
              {s.injectionHandled !== null && <li>Injection {s.injectionHandled ? "handled" : "not handled"}</li>}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
