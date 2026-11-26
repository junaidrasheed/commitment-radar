import { Suspense } from "react";
import { SourceDetailRoute } from "@/components/screens/routes";

export const instant = false;

export default function Page() {
  return <Suspense><SourceDetailRoute /></Suspense>;
}
