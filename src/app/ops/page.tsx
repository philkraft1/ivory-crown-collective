import { redirect } from "next/navigation";
import { OpsConsole } from "@/components/ops/OpsConsole";
import { readOpsSession } from "@/lib/ops/auth";
import { modelConfigured, speechConfigured } from "@/lib/ops/model";
import { quotaFromModelUsage } from "@/lib/ops/model-quota";
import { placesConfigured } from "@/lib/ops/places";
import { quotaFromUsage } from "@/lib/ops/places-quota";
import { readOpsState } from "@/lib/ops/store";

export default async function OpsPage() {
  if (!(await readOpsSession())) redirect("/ops/login");
  const state = await readOpsState();
  return (
    <OpsConsole
      initialLeads={state.leads}
      initialMessages={state.messages}
      initialRun={state.run}
      placesLive={placesConfigured()}
      initialQuota={quotaFromUsage(state.placesUsage)}
      initialModelQuota={quotaFromModelUsage(state.modelUsage)}
      initialModelLive={modelConfigured()}
      initialSpeechLive={speechConfigured()}
    />
  );
}
