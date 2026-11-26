import { Suspense } from "react";
import { RunViewRoute } from "@/components/screens/routes";

export const instant = false;

export default function Page() {
  return <Suspense><RunViewRoute /></Suspense>;
}
