import { OverviewScreen } from "@/components/screens/overview";

// Rendered in the browser from bundled data + the visitor's overlay (specs/15 §1); no server data to validate.
export const instant = false;

export default function Page() {
  return <OverviewScreen />;
}
