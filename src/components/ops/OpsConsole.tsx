"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ChatMessage, Lead, RunState } from "@/lib/ops/types";
import { DEFAULT_CATEGORIES, DEFAULT_TOWNS_732 } from "@/lib/ops/territory";

type OpsPayload = {
  leads: Lead[];
  messages: ChatMessage[];
  run: RunState;
  placesLive?: boolean;
};

const STATUS_FILTERS = [
  "all",
  "bookmarked",
  "draft ready",
  "approved",
  "dismissed",
  "do not contact",
] as const;

export function OpsConsole({
  initialLeads,
  initialMessages,
  initialRun,
  placesLive,
}: {
  initialLeads: Lead[];
  initialMessages: ChatMessage[];
  initialRun: RunState;
  placesLive: boolean;
}) {
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>(initialLeads);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [run, setRun] = useState<RunState>(initialRun);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [category, setCategory] = useState("plumber");
  const [town, setTown] = useState("Howell");
  const [chatText, setChatText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState({
    name: "",
    type: "plumber",
    town: "Howell",
    phone: "",
    email: "",
    websiteUrl: "",
  });

  const selected = leads.find((lead) => lead.id === selectedId) ?? null;
  const visible = useMemo(
    () => (filter === "all" ? leads : leads.filter((lead) => lead.status === filter)),
    [filter, leads],
  );

  async function refresh() {
    const response = await fetch("/api/ops/state");
    if (response.status === 401) {
      router.replace("/ops/login");
      return;
    }
    if (!response.ok) {
      setError("Could not load the ops room.");
      return;
    }
    const json = (await response.json()) as OpsPayload;
    setLeads(json.leads);
    setMessages(json.messages);
    setRun(json.run);
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refresh();
    }, 2000);
    return () => window.clearInterval(timer);
    // Polling keeps the room in sync while Scout and Closer write.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  async function postJson(url: string, body?: unknown) {
    setBusy(true);
    setError("");
    const response = await fetch(url, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    setBusy(false);
    if (!response.ok) {
      const json = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(json?.error || "Request failed.");
      return null;
    }
    return response.json();
  }

  async function runSearch(sweep = false) {
    await postJson("/api/ops/search", { category, town, sweep });
    await refresh();
  }

  async function sendChat(event: FormEvent) {
    event.preventDefault();
    const text = chatText.trim();
    if (!text) return;
    setChatText("");
    await postJson("/api/ops/chat", { text });
    await refresh();
  }

  async function patchLead(id: string, body: Record<string, unknown>) {
    setBusy(true);
    const response = await fetch(`/api/ops/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (!response.ok) {
      setError("Could not update that lead.");
      return;
    }
    if (body.action === "dismiss" || body.action === "dnc") {
      setSelectedId(null);
    }
    await refresh();
  }

  async function addManual(event: FormEvent) {
    event.preventDefault();
    await postJson("/api/ops/leads", manual);
    setManualOpen(false);
    await refresh();
  }

  async function logout() {
    await fetch("/api/ops/logout", { method: "POST" });
    router.replace("/ops/login");
  }

  return (
    <div className="mx-auto flex min-h-svh max-w-7xl flex-col px-4 py-5 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <p className="text-sm text-gold">Ivory Crown Collective</p>
          <h1 className="font-[family-name:var(--font-cinzel)] text-3xl text-pearl">
            Lead ops
          </h1>
          <p className="mt-1 text-sm text-pearl/55">
            {placesLive
              ? "Live Google Places search is on."
              : "Fixture mode: add GOOGLE_PLACES_API_KEY for live New Jersey listings."}
            {run.status === "running" ? ` Running: ${run.label}.` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/ops/export"
            className="rounded-md border border-white/15 px-3 py-2 text-sm text-pearl/80"
          >
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => setManualOpen((open) => !open)}
            className="rounded-md border border-white/15 px-3 py-2 text-sm text-pearl/80"
          >
            Add lead
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-md border border-white/15 px-3 py-2 text-sm text-pearl/80"
          >
            Sign out
          </button>
        </div>
      </header>

      <section className="mt-4 flex flex-wrap items-end gap-3">
        <label className="text-sm text-pearl/70">
          Category
          <input
            list="ops-categories"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="mt-1 block rounded-md border border-white/15 bg-white/5 px-3 py-2 text-pearl"
          />
          <datalist id="ops-categories">
            {DEFAULT_CATEGORIES.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </label>
        <label className="text-sm text-pearl/70">
          Town
          <input
            list="ops-towns"
            value={town}
            onChange={(event) => setTown(event.target.value)}
            className="mt-1 block rounded-md border border-white/15 bg-white/5 px-3 py-2 text-pearl"
          />
          <datalist id="ops-towns">
            {DEFAULT_TOWNS_732.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => void runSearch(false)}
          className="rounded-md bg-gold px-4 py-2 text-sm font-medium text-ink disabled:opacity-60"
        >
          Search
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void runSearch(true)}
          className="rounded-md border border-gold/40 px-4 py-2 text-sm text-gold-bright disabled:opacity-60"
        >
          732 sweep
        </button>
      </section>

      {manualOpen && (
        <form onSubmit={(event) => void addManual(event)} className="mt-4 grid gap-3 rounded-lg border border-white/10 p-4 sm:grid-cols-3">
          {(["name", "type", "town", "phone", "email", "websiteUrl"] as const).map((field) => (
            <label key={field} className="text-sm text-pearl/70">
              {field}
              <input
                value={manual[field]}
                onChange={(event) => setManual({ ...manual, [field]: event.target.value })}
                className="mt-1 w-full rounded-md border border-white/15 bg-white/5 px-3 py-2 text-pearl"
              />
            </label>
          ))}
          <button type="submit" className="rounded-md bg-gold px-4 py-2 text-sm text-ink sm:col-span-3">
            Save lead
          </button>
        </form>
      )}

      {error && <p className="mt-3 text-sm text-gold-hot">{error}</p>}

      <div className="mt-5 grid flex-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="rounded-lg border border-white/10">
          <div className="flex flex-wrap gap-2 border-b border-white/10 p-3">
            {STATUS_FILTERS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setFilter(item)}
                className={`rounded-full px-3 py-1 text-xs ${
                  filter === item ? "bg-gold text-ink" : "border border-white/15 text-pearl/70"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="max-h-[70vh] overflow-auto">
            {visible.length === 0 ? (
              <p className="p-4 text-sm text-pearl/50">No leads in this view yet.</p>
            ) : (
              <ul>
                {visible.map((lead) => (
                  <li key={lead.id} className="border-b border-white/10">
                    <button
                      type="button"
                      onClick={() => setSelectedId(lead.id)}
                      className={`block w-full px-4 py-3 text-left ${
                        selectedId === lead.id ? "bg-white/[0.05]" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-pearl">{lead.name}</p>
                          <p className="text-xs text-pearl/50">
                            {lead.type} · {lead.town} · {lead.websiteState} · {lead.status}
                          </p>
                        </div>
                        <span className="text-gold-bright">{lead.rating}/10</span>
                      </div>
                      <p className="mt-2 text-sm text-pearl/65">{lead.reasons[0]}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="flex h-[70vh] min-h-[28rem] flex-col rounded-lg border border-white/10">
          <div className="border-b border-white/10 px-4 py-3">
            <h2 className="font-[family-name:var(--font-cinzel)] text-xl">Room</h2>
            <p className="text-xs text-pearl/50">You, Scout, and Closer.</p>
          </div>
          <div className="flex-1 space-y-3 overflow-auto p-4">
            {messages.map((message) => (
              <article key={message.id}>
                <p className="text-xs uppercase tracking-wide text-gold">{message.author}</p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-pearl/80">
                  {message.text}
                </p>
              </article>
            ))}
            <div ref={chatEndRef} />
          </div>
          <form onSubmit={(event) => void sendChat(event)} className="border-t border-white/10 p-3">
            <label className="sr-only" htmlFor="ops-chat">
              Message the room
            </label>
            <div className="flex gap-2">
              <input
                id="ops-chat"
                value={chatText}
                onChange={(event) => setChatText(event.target.value)}
                placeholder="search plumber in Howell"
                className="flex-1 rounded-md border border-white/15 bg-white/5 px-3 py-2 text-sm text-pearl"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-gold px-3 py-2 text-sm text-ink disabled:opacity-60"
              >
                Send
              </button>
            </div>
          </form>
        </section>
      </div>

      {selected && (
        <aside className="mt-4 rounded-lg border border-white/10 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-[family-name:var(--font-cinzel)] text-2xl">{selected.name}</h2>
              <p className="text-sm text-pearl/55">
                {selected.type} · {selected.town} · {selected.suggestedOffer} · {selected.status}
              </p>
            </div>
            <label className="text-sm text-pearl/70">
              Rating
              <input
                type="number"
                min={1}
                max={10}
                value={selected.rating}
                onChange={(event) =>
                  void patchLead(selected.id, { rating: Number(event.target.value) })
                }
                className="ml-2 w-16 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-pearl"
              />
            </label>
          </div>
          <p className="mt-3 text-sm text-pearl/75">{selected.pitchAngle}</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-pearl/70">
            {selected.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-pearl/60">
            {selected.phone || "No phone"} · {selected.email || "No email"} ·{" "}
            {selected.websiteUrl || "No website"}
          </p>
          {selected.draft && (
            <div className="mt-4 space-y-2 rounded-md bg-white/[0.03] p-3 text-sm text-pearl/75">
              <p className="text-gold">Call script</p>
              <p>{selected.draft.callScript}</p>
              <p className="text-gold">Email</p>
              <p className="font-medium">{selected.draft.emailSubject}</p>
              <p className="whitespace-pre-wrap">{selected.draft.emailBody}</p>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void patchLead(selected.id, { action: "draft" })}
              className="rounded-md border border-white/15 px-3 py-2 text-sm"
            >
              Draft outreach
            </button>
            <button
              type="button"
              onClick={() => void patchLead(selected.id, { action: "approve" })}
              className="rounded-md bg-gold px-3 py-2 text-sm text-ink"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => void patchLead(selected.id, { action: "dismiss" })}
              className="rounded-md border border-white/15 px-3 py-2 text-sm"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => void patchLead(selected.id, { action: "dnc" })}
              className="rounded-md border border-white/15 px-3 py-2 text-sm"
            >
              Do not contact
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
