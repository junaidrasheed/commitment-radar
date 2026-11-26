import { Suspense } from "react";
import { CommitmentDetailRoute } from "@/components/screens/routes";

export const instant = false;

export default function Page() {
  return <Suspense><CommitmentDetailRoute /></Suspense>;
}
