import { Suspense } from "react";
import { ReviewScreen } from "@/components/screens/review";

// Rendered in the browser from bundled data + the visitor's overlay (specs/15 §1).
export const instant = false;

export default function Page() {
  return <Suspense><ReviewScreen /></Suspense>;
}
