// specs/13 §5 — which speech acts become candidates.
import type { AcceptanceStatus, SpeechAct } from "@/lib/schemas";

export function isCandidate(speechAct: SpeechAct, acceptance: AcceptanceStatus): boolean {
  switch (speechAct) {
    case "promise":
    case "accepted_request":
    case "assigned_request":
      return true;
    case "offer":
      return acceptance === "explicit" || acceptance === "implied";
    default:
      return false;
  }
}

export function needsAcceptanceReview(speechAct: SpeechAct, acceptance: AcceptanceStatus): boolean {
  return speechAct === "assigned_request" && acceptance === "not_evidenced";
}
