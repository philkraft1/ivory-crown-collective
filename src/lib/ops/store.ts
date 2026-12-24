import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Redis } from "@upstash/redis";
import { hasUpstashConfig, isProduction } from "@/lib/security/env";
import type { ChatMessage, Lead, OpsState } from "@/lib/ops/types";
import { newId, nowIso } from "@/lib/ops/ids";

const STATE_KEY = "icc:ops:state";
const LOCAL_PATH = path.join(process.cwd(), ".data", "ops-store.json");

let redis: Redis | null = null;
let redisDisabled = false;
let memory: OpsState | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function emptyState(): OpsState {
  return {
    leads: [],
    messages: [
      {
        id: newId("msg"),
        author: "system",
        text: "Ops room is open. Scout finds New Jersey businesses with no site or a weak site. Closer drafts outreach and waits for your approval.",
        createdAt: nowIso(),
      },
    ],
    dnc: [],
    run: { status: "idle", cancel: false, label: "" },
    sweepIndex: 0,
  };
}

function getRedis(): Redis | null {
  if (redisDisabled || !hasUpstashConfig()) return null;
  if (!redis) redis = Redis.fromEnv();
  return redis;
}

function disableRedisInDev(error: unknown) {
  if (isProduction()) return;
  redisDisabled = true;
  console.error("Ops Redis unavailable, using local store:", error);
}

async function withDevTimeout<T>(promise: Promise<T>): Promise<T> {
  if (isProduction()) return promise;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Ops Redis timed out.")), 1500);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function readLocal(): Promise<OpsState | null> {
  try {
    const raw = await readFile(LOCAL_PATH, "utf8");
    return JSON.parse(raw) as OpsState;
  } catch {
    return null;
  }
}

async function writeLocal(state: OpsState): Promise<void> {
  await mkdir(path.dirname(LOCAL_PATH), { recursive: true });
  await writeFile(LOCAL_PATH, JSON.stringify(state, null, 2), "utf8");
}

async function readLocalOrEmpty(): Promise<OpsState> {
  if (memory) return memory;
  memory = (await readLocal()) ?? emptyState();
  await writeLocal(memory);
  return memory;
}

async function readRedisState(client: Redis): Promise<OpsState> {
  const stored = await client.get<OpsState>(STATE_KEY);
  if (stored && Array.isArray(stored.leads)) return stored;
  const fresh = emptyState();
  await client.set(STATE_KEY, fresh);
  return fresh;
}

export async function readOpsState(): Promise<OpsState> {
  const client = getRedis();
  if (client) {
    try {
      return await withDevTimeout(readRedisState(client));
    } catch (error) {
      if (isProduction()) throw error;
      disableRedisInDev(error);
    }
  }

  if (isProduction()) {
    throw new Error("Ops store is not configured.");
  }

  return readLocalOrEmpty();
}

async function persist(state: OpsState): Promise<void> {
  const client = getRedis();
  if (client) {
    try {
      await withDevTimeout(client.set(STATE_KEY, state));
      return;
    } catch (error) {
      if (isProduction()) throw error;
      disableRedisInDev(error);
    }
  }
  if (isProduction()) {
    throw new Error("Ops store is not configured.");
  }
  memory = state;
  await writeLocal(state);
}

export async function updateOpsState(
  mutator: (state: OpsState) => OpsState | Promise<OpsState>,
): Promise<OpsState> {
  const run = writeQueue.then(async () => {
    const current = await readOpsState();
    const next = await mutator(structuredClone(current));
    await persist(next);
    return next;
  });
  writeQueue = run.then(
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
