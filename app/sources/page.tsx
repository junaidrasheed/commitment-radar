import { Suspense } from "react";
import { SourcesScreen } from "@/components/screens/sources";

export const instant = false;

export default function Page() {
  return <Suspense><SourcesScreen /></Suspense>;
}
