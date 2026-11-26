import { describe, expect, it } from "vitest";
import { MAX_RESULT_BYTES, runTool, serialiseResult, TOOLS, toolSpecs } from "@/lib/tools/registry";
import { ctxFor } from "../agents/fakeLlm";

const all = Object.keys(TOOLS);
const run = (name: string, args: unknown, ctx = ctxFor("T1", "PR-ATLAS")) => runTool(name, args, ctx, all);

describe("tool catalogue (specs/10 §2)", () => {
  it("has exactly the specified tools", () => {
    expect(all.sort()).toEqual([
      "find_related_sources", "get_artifact", "get_artifact_history", "get_commitment", "get_project_team", "get_segments", "get_source_metadata",
      "get_source_outline", "get_ticket", "list_commitments", "list_participants", "lookup_person", "resolve_date", "search_artifacts", "search_source", "search_sources",
    ]);
  });
  it("every tool has a JSON schema for native calling", () => {
    for (const s of toolSpecs(all)) expect(s.function.parameters).toMatchObject({ type: "object" });
  });
  it("bad args, unknown IDs and other projects are tool errors", () => {
    expect(run("get_segments", { sourceId: "T1" })).toMatchObject({ ok: false, error: { code: "BAD_ARGS" } });
    expect(run("get_segments", { sourceId: "T9", fromOrdinal: 1, toOrdinal: 2 })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(run("get_segments", { sourceId: "T2", fromOrdinal: 1, toOrdinal: 2 })).toMatchObject({ ok: false, error: { code: "OUT_OF_SCOPE" } });
    expect(run("get_project_team", { projectId: "PR-HARBOR" })).toMatchObject({ ok: false, error: { code: "OUT_OF_SCOPE" } });
    expect(runTool("lookup_person", { name: "Ali" }, ctxFor("T1", "PR-ATLAS"), ["get_segments"])).toMatchObject({ ok: false, error: { code: "BAD_ARGS" } });
  });
  it("later sources of the project are out of scope for search", () => {
    // T1 (24 Nov) may see S-00 (17 Nov) but not T5 (25 Nov).
    expect(run("get_segments", { sourceId: "S-00", fromOrdinal: 1, toOrdinal: 3 })).toMatchObject({ ok: true });
    expect(run("get_segments", { sourceId: "T5", fromOrdinal: 1, toOrdinal: 3 })).toMatchObject({ ok: false, error: { code: "OUT_OF_SCOPE" } });
    const r = run("search_sources", { projectId: "PR-ATLAS", query: "deployment checklist format" });
    expect(r.ok && (r.result as { sourceId: string }[]).every((m) => m.sourceId === "S-00")).toBe(true);
    expect(run("find_related_sources", { sourceId: "T1" })).toEqual({ ok: true, result: [{ sourceId: "S-00", title: "Atlas Kickoff", startedAt: "2026-11-17T10:00:00+05:00" }] });
  });
  it("lookup_person never picks one of several matches", () => {
    const r = run("lookup_person", { name: "Ali" });
    expect(r.ok && (r.result as { personId: string }[]).map((m) => m.personId)).toEqual(["P-05", "P-09"]);
  });
  it("resolve_date is the deterministic date engine", () => {
    expect(run("resolve_date", { phrase: "Thursday afternoon", sourceDateTime: "2026-11-24T15:00:00+05:00", timezone: "Asia/Karachi" })).toMatchObject({ ok: true, result: { date: "2026-11-26", daypart: "afternoon" } });
  });
  it("artifact events after the demo clock are hidden", () => {
    const early = ctxFor(null, "PR-ATLAS", "2026-11-23T17:46:00+05:00");
    const h = runTool("get_artifact_history", { artifactId: "A-03" }, early, all);
    expect(h).toMatchObject({ ok: true, result: { versions: [{ version: "0.8" }, { version: "0.9" }], shares: [] } });
    expect(runTool("get_artifact", { artifactId: "A-07" }, early, all)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    const t = runTool("get_ticket", { artifactId: "A-04" }, ctxFor(null, "PR-ATLAS"), all);
    expect(t).toMatchObject({ ok: true, result: { key: "STG-114", state: "in_progress", labels: ["blocked"] } });
    // The vendor comment (23 Nov 15:00) is hidden from an earlier clock.
    const t0 = runTool("get_ticket", { artifactId: "A-04" }, ctxFor(null, "PR-ATLAS", "2026-11-23T14:00:00+05:00"), all);
    expect(t0.ok && (t0.result as { comments: unknown[] }).comments).toEqual([]);
  });
  it("tickets are Linear/Jira-style with links, blockers and comments (D-076)", () => {
    const atlas = ctxFor(null, "PR-ATLAS");
    const qa = runTool("get_ticket", { artifactId: "A-11" }, atlas, all);
    expect(qa).toMatchObject({ ok: true, result: { key: "QA-31", title: "Final regression run", dueDate: "2026-11-27", blockedBy: [{ key: "STG-114", state: "in_progress" }], links: [] } });
    // C-03's ticket is Done but links the draft runbook: the claim and the deliverable disagree.
    expect(runTool("get_ticket", { artifactId: "A-15" }, atlas, all)).toMatchObject({ ok: true, result: { key: "ATL-105", state: "done", links: [{ artifactId: "A-03", kind: "document" }] } });
    const byKey = runTool("search_artifacts", { projectId: "PR-ATLAS", query: "ATL-105" }, atlas, all);
    expect(byKey.ok && (byKey.result as { artifactId: string }[])[0]).toMatchObject({ artifactId: "A-15", key: "ATL-105" });
    // A linked document not yet created at the clock is left out of the links.
    const early = runTool("get_ticket", { artifactId: "A-21" }, ctxFor(null, "PR-ATLAS", "2026-11-24T17:00:00+05:00"), all);
    expect(early).toMatchObject({ ok: true, result: { key: "ATL-121", state: "todo", links: [] } });
  });
  it("transcript commitments have artifacts to check (D-075)", () => {
    const harbor = ctxFor(null, "PR-HARBOR");
    const titles = (q: string) => { const r = runTool("search_artifacts", { projectId: "PR-HARBOR", query: q }, harbor, all); return r.ok ? (r.result as { artifactId: string }[]).map((a) => a.artifactId) : []; };
    expect(titles("signed change request")).toContain("A-09");
    expect(titles("escalation summary")).toContain("A-10");
    expect(titles("mobile navigation prototype")).toContain("A-12");
    expect(runTool("get_artifact_history", { artifactId: "A-09" }, harbor, all)).toMatchObject({ ok: true, result: { versions: [{ status: "draft" }], shares: [{ toPersonId: "P-11" }] } });
    expect(runTool("get_ticket", { artifactId: "A-11" }, ctxFor(null, "PR-ATLAS"), all)).toMatchObject({ ok: true, result: { key: "QA-31", state: "in_progress" } });
    // Shared after 15:40 on the 25th: hidden from a clock set earlier that day.
    expect(runTool("get_artifact", { artifactId: "A-12" }, ctxFor(null, "PR-HARBOR", "2026-11-25T10:00:00+05:00"), all)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });
  it("commitments come from the context and stay in the project", () => {
    expect(run("get_commitment", { commitmentId: "C-04" })).toMatchObject({ ok: false, error: { code: "OUT_OF_SCOPE" } });
    const l = run("list_commitments", { projectId: "PR-ATLAS" });
    expect(l.ok && (l.result as { id: string }[]).map((c) => c.id)).toEqual(["C-01", "C-02", "C-03", "C-07", "C-09"]);
  });
  it("results are truncated to 12 KB with a note", () => {
    const s = serialiseResult("c1", { ok: true, result: "x".repeat(20_000) });
    expect(s.length).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    expect(s).toContain("truncated to 12 KB");
  });
});
