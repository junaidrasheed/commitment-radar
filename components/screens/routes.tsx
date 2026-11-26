"use client";
// Client wrappers that read dynamic route params in the browser.
import { useParams } from "next/navigation";
import { RunView } from "./activity";
import { CommitmentsScreen } from "./commitments";
import { SourceDetail } from "./sources";

export function CommitmentDetailRoute() {
  const { id } = useParams<{ id: string }>();
  return <CommitmentsScreen openId={decodeURIComponent(id)} />;
}
export function SourceDetailRoute() {
  const { id } = useParams<{ id: string }>();
  return <SourceDetail id={decodeURIComponent(id)} />;
}
export function RunViewRoute() {
  const { runId } = useParams<{ runId: string }>();
  return <RunView id={decodeURIComponent(runId)} />;
}
