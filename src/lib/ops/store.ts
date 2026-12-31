import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Redis } from "@upstash/redis";
import { hasUpstashConfig, isProduction } from "@/lib/security/env";
import type { ChatMessage, Lead, OpsState } from "@/lib/ops/types";
import { newId, nowIso } from "@/lib/ops/ids";

const STATE_KEY = "icc:ops:state";
const LOCAL_PATH = path.join(process.cwd(), ".data", "ops-store.json");

type OpsRuntime = {
  redis: Redis | null;
  writeQueue: Promise<void>;
};

const globalOps = globalThis as typeof globalThis & {
  __iccOpsRuntime?: OpsRuntime;
};

function runtime(): OpsRuntime {
  if (!globalOps.__iccOpsRuntime) {
    globalOps.__iccOpsRuntime = {
      redis: null,
      writeQueue: Promise.resolve(),
    };
  }
  return globalOps.__iccOpsRuntime;
}

function emptyState(): OpsState {
  return {
    leads: [],
    messages: [
      {
        id: newId("msg"),
        author: "system",
        text: "Ops room is open. Scout finds New Jersey businesses with no site or a weak site. Closer drafts outreach and waits for your approval. Caller can run a practice call after you approve it.",
        createdAt: nowIso(),
      },
    ],
    dnc: [],
    run: { status: "idle", cancel: false, label: "" },
    sweepIndex: 0,
    placesUsage: { day: "", dayCount: 0, month: "", monthCount: 0 },
    modelUsage: { day: "", dayCount: 0, month: "", monthCount: 0 },
  };
}

function withDefaults(state: OpsState): OpsState {
  const next: OpsState = {
    ...state,
    placesUsage: state.placesUsage ?? {
      day: "",
      dayCount: 0,
      month: "",
      monthCount: 0,
    },
    modelUsage: state.modelUsage ?? {
      day: "",
      dayCount: 0,
      month: "",
      monthCount: 0,
    },
  };
  const leads = next.leads.map((lead) => ({
    ...lead,
    calls: lead.calls ?? [],
  }));
  if (!isProduction()) return { ...next, leads };
  return {
    ...next,
    leads: leads.filter((lead) => lead.source !== "fixture"),
  };
}

function getRedis(): Redis | null {
  if (!isProduction() || !hasUpstashConfig()) return null;
  const current = runtime();
  if (!current.redis) current.redis = Redis.fromEnv();
  return current.redis;
}

async function readLocal(): Promise<OpsState | null> {
  try {
    const raw = await readFile(LOCAL_PATH, "utf8");
    return withDefaults(JSON.parse(raw) as OpsState);
  } catch {
    return null;
  }
}

async function writeLocal(state: OpsState): Promise<void> {
  await mkdir(path.dirname(LOCAL_PATH), { recursive: true });
  await writeFile(LOCAL_PATH, JSON.stringify(state, null, 2), "utf8");
}

async function readLocalOrEmpty(): Promise<OpsState> {
  const stored = await readLocal();
  if (stored) return stored;
  const fresh = emptyState();
  await writeLocal(fresh);
  return fresh;
}

async function readRedisState(client: Redis): Promise<OpsState> {
  const stored = await client.get<OpsState>(STATE_KEY);
  if (stored && Array.isArray(stored.leads)) return withDefaults(stored);
  const fresh = emptyState();
  await client.set(STATE_KEY, fresh);
  return fresh;
}

export async function readOpsState(): Promise<OpsState> {
  const client = getRedis();
  if (client) return readRedisState(client);

  if (isProduction()) {
    throw new Error("Ops store is not configured.");
  }

  return readLocalOrEmpty();
}

async function persist(state: OpsState): Promise<void> {
  const client = getRedis();
  if (client) {
    await client.set(STATE_KEY, state);
    return;
  }
  if (isProduction()) {
    throw new Error("Ops store is not configured.");
  }
  await writeLocal(state);
}

export async function updateOpsState(
  mutator: (state: OpsState) => OpsState | Promise<OpsState>,
): Promise<OpsState> {
  const currentRuntime = runtime();
  const run = currentRuntime.writeQueue.then(async () => {
    const current = await readOpsState();
    const next = await mutator(structuredClone(current));
    await persist(next);
    return next;
  });
  currentRuntime.writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function appendMessage(
  message: Omit<ChatMessage, "id" | "createdAt"> & { id?: string; createdAt?: string },
): Promise<ChatMessage> {
  const saved: ChatMessage = {
    id: message.id ?? newId("msg"),
    author: message.author,
    text: message.text,
    createdAt: message.createdAt ?? nowIso(),
    leadId: message.leadId,
  };
  await updateOpsState((state) => {
    state.messages.push(saved);
    if (state.messages.length > 400) {
      state.messages = state.messages.slice(-400);
    }
    return state;
  });
  return saved;
}

export async function upsertLead(lead: Lead): Promise<Lead> {
  await updateOpsState((state) => {
    const index = state.leads.findIndex((item) => item.id === lead.id);
    if (index >= 0) state.leads[index] = lead;
    else state.leads.unshift(lead);
    return state;
  });
  return lead;
}

export function findLead(state: OpsState, id: string): Lead | undefined {
  return state.leads.find((lead) => lead.id === id);
}
