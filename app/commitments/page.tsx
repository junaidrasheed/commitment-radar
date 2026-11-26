import { Suspense } from "react";
import { CommitmentsScreen } from "@/components/screens/commitments";

// Rendered in the browser from bundled data + the visitor's overlay (specs/15 §1).
export const instant = false;

export default function Page() {
  return <Suspense><CommitmentsScreen /></Suspense>;
}
