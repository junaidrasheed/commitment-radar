import { ActivityScreen } from "@/components/screens/activity";
import { agentCatalogue } from "@/lib/server/agentCatalogue";

export const instant = false;

export default function Page() {
  return <ActivityScreen catalogue={agentCatalogue()} />;
}
