import { redirect } from "next/navigation";
import { OpsLogin } from "@/components/ops/OpsLogin";
import {
  opsAuthConfigured,
  readOpsSession,
  usingDevOpsPassword,
} from "@/lib/ops/auth";

export default async function OpsLoginPage() {
  if (await readOpsSession()) redirect("/ops");
  return (
    <OpsLogin
      configured={opsAuthConfigured()}
      showDevHint={usingDevOpsPassword()}
    />
  );
}
