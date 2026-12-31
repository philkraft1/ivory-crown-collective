"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CallerPractice } from "@/components/ops/CallerPractice";
import type { ChatMessage, Lead, LeadStatus, ModelQuota, PlacesQuota, RunState } from "@/lib/ops/types";
import { DEFAULT_CATEGORIES, DEFAULT_TOWNS_732 } from "@/lib/ops/territory";

type OpsPayload = {
  leads: Lead[];
  messages: ChatMessage[];
  run: RunState;
  placesLive?: boolean;
  placesQuota?: PlacesQuota;
  modelQuota?: ModelQuota;
  modelLive?: boolean;
  speechLive?: boolean;
};

type Pane = "leads" | "lead" | "room";

const STATUS_FILTERS = [
  "all",
  "bookmarked",
  "draft ready",
  "approved",
  "dismissed",
  "do not contact",
] as const;

const STATUS_LABEL: Record<(typeof STATUS_FILTERS)[number] | LeadStatus, string> = {
  all: "All",
  new: "New",
  bookmarked: "Saved",
  "draft ready": "Draft ready",
  approved: "Approved",
  dismissed: "Dismissed",
  "do not contact": "Do not contact",
};

const AUTHOR_LABEL: Record<ChatMessage["author"], string> = {
  you: "You",
  scout: "Scout",
  closer: "Closer",
  caller: "Caller",
  system: "Desk",
};

export function OpsConsole({
  initialLeads,
  initialMessages,
  initialRun,
  placesLive,
  initialQuota,
  initialModelQuota,
  initialModelLive = false,
  initialSpeechLive = false,
}: {
  initialLeads: Lead[];
  initialMessages: ChatMessage[];
  initialRun: RunState;
  placesLive: boolean;
  initialQuota: PlacesQuota;
  initialModelQuota: ModelQuota;
  initialModelLive?: boolean;
  initialSpeechLive?: boolean;
}) {
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>(initialLeads);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [run, setRun] = useState<RunState>(initialRun);
  const [quota, setQuota] = useState<PlacesQuota>(initialQuota);
  const [modelQuota, setModelQuota] = useState<ModelQuota>(initialModelQuota);
  const [modelLive, setModelLive] = useState(initialModelLive);
  const [speechLive, setSpeechLive] = useState(initialSpeechLive);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialLeads[0]?.id ?? null,
  );
  const [pane, setPane] = useState<Pane>("leads");
  const [category, setCategory] = useState("plumber");
  const [town, setTown] = useState("Howell");
  const [chatText, setChatText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const lastMessageIdRef = useRef<string | null>(
    initialMessages[initialMessages.length - 1]?.id ?? null,
  );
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
  const counts = useMemo(() => {
    const next: Record<string, number> = { all: leads.length };
    for (const status of STATUS_FILTERS) {
      if (status === "all") continue;
      next[status] = leads.filter((lead) => lead.status === status).length;
    }
    return next;
  }, [leads]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return leads
      .filter((lead) => (filter === "all" ? true : lead.status === filter))
      .filter((lead) => {
        if (!needle) return true;
        return [lead.name, lead.type, lead.town, lead.phone, lead.email]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      })
      .slice()
      .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
  }, [filter, leads, query]);

  async function refresh() {
    const response = await fetch("/api/ops/state");
    if (response.status === 401) {
      router.replace("/ops/login");
      return;
    }
    if (!response.ok) {
      setError("Could not load the lead desk.");
      return;
    }
    const json = (await response.json()) as OpsPayload;
    setLeads((current) =>
      current.length === json.leads.length &&
      current.every(
        (lead, index) =>
          lead.id === json.leads[index]?.id &&
          lead.updatedAt === json.leads[index]?.updatedAt,
      )
        ? current
        : json.leads,
    );
    setMessages((current) =>
      current.length === json.messages.length &&
      current.every((message, index) => message.id === json.messages[index]?.id)
        ? current
        : json.messages,
    );
    setRun(json.run);
    if (json.placesQuota) setQuota(json.placesQuota);
    if (json.modelQuota) setModelQuota(json.modelQuota);
    if (typeof json.modelLive === "boolean") setModelLive(json.modelLive);
    if (typeof json.speechLive === "boolean") setSpeechLive(json.speechLive);
    setSelectedId((current) => current ?? json.leads[0]?.id ?? null);
    return json;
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
    const scroller = chatScrollRef.current;
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
  }, []);

  useEffect(() => {
    const latestId = messages[messages.length - 1]?.id ?? null;
    if (!latestId || latestId === lastMessageIdRef.current) return;
    lastMessageIdRef.current = latestId;
    const scroller = chatScrollRef.current;
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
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
    setNotice(sweep ? "Sweeping the 732 towns…" : `Searching ${category} in ${town}…`);
    const json = (await postJson("/api/ops/search", { category, town, sweep })) as
      | {
          kept?: number;
          skipped?: number;
          leads?: Lead[];
          mode?: string;
          skippedReasons?: string[];
          placesQuota?: PlacesQuota;
        }
      | null;
    const state = await refresh();
    if (json) {
      if (json.placesQuota) setQuota(json.placesQuota);
      const kept = json.kept ?? 0;
      setNotice(
        json.mode === "quota"
          ? json.skippedReasons?.[0] || "Today's free Google Places searches are used up."
          : kept
            ? `Saved ${kept} new lead${kept === 1 ? "" : "s"}.`
            : "No new leads this time. They may already be in the ledger.",
      );
      if (kept > 0) {
        const newest = (json.leads ?? state?.leads ?? [])
          .slice()
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        if (newest) setSelectedId(newest.id);
      }
    } else {
      setNotice("");
    }
    setPane("leads");
  }

  async function sendChat(text = chatText) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setChatText("");
    await postJson("/api/ops/chat", { text: trimmed });
    await refresh();
    setPane("room");
  }

  async function patchLead(id: string, body: Record<string, unknown>) {
    setBusy(true);
    setError("");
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
    if (
      body.action === "approve" ||
      body.action === "approve-call" ||
      body.action === "call-reply" ||
      body.action === "call-end"
    ) {
      const json = (await response.json().catch(() => null)) as {
        note?: string;
      } | null;
      if (json?.note) setNotice(json.note);
      if (body.action === "approve") setPane("room");
    }
    if (body.action === "dismiss" || body.action === "dnc") {
      setSelectedId(null);
      setPane("leads");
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

  function openLead(id: string) {
    setSelectedId(id);
    setPane("lead");
  }

  return (
    <div className="mx-auto flex min-h-svh max-w-[90rem] flex-col px-4 py-4 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <p className="text-sm text-gold">Ivory Crown Collective</p>
          <h1 className="font-[family-name:var(--font-cinzel)] text-3xl text-pearl">
            Lead desk
          </h1>
          <p className="mt-1 max-w-xl text-sm text-pearl/60">
            Scout finds New Jersey businesses with no site or a weak site. Closer
            drafts a call and email. Caller can rehearse the conversation after
            you approve a practice call. Nothing goes out until you approve it.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/ops/export"
            className="rounded-lg border border-white/15 px-3 py-2 text-sm text-pearl/80"
          >
            Download CSV
          </a>
          <button
            type="button"
            onClick={() => setManualOpen((open) => !open)}
            className="rounded-lg border border-white/15 px-3 py-2 text-sm text-pearl/80"
          >
            Add a lead
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-lg border border-white/15 px-3 py-2 text-sm text-pearl/80"
          >
            Sign out
          </button>
        </div>
      </header>

      <section className="mt-4 grid gap-3 sm:grid-cols-4">
        <Stat label="Saved" value={counts.bookmarked ?? 0} />
        <Stat label="Drafts waiting" value={counts["draft ready"] ?? 0} />
        <Stat label="Approved" value={counts.approved ?? 0} />
        <Stat
          label="Search source"
          value={placesLive ? "Live" : "Sample"}
          hint={
            placesLive
              ? `${quota.remaining} free Places searches left today. Daily cap ${quota.dailyCap}, monthly cap ${quota.monthlyCap}.`
              : process.env.NODE_ENV === "production"
                ? "Add GOOGLE_PLACES_API_KEY for live listings."
                : "Add a Places key for live New Jersey listings."
          }
        />
      </section>

      <section className="mt-4 rounded-xl border border-white/10 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm text-pearl/70">
            Business type
            <input
              list="ops-categories"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="mt-1 block w-44 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-pearl"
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
              className="mt-1 block w-44 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-pearl"
            />
            <datalist id="ops-towns">
              {DEFAULT_TOWNS_732.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </label>
          <button
            type="button"
            disabled={busy || (placesLive && quota.remaining <= 0)}
            onClick={() => void runSearch(false)}
            className="rounded-lg bg-gold px-4 py-2 text-sm font-medium text-ink disabled:opacity-60"
          >
            Find leads
          </button>
          <button
            type="button"
            disabled={busy || (placesLive && quota.remaining <= 0)}
            onClick={() => void runSearch(true)}
            className="rounded-lg border border-gold/40 px-4 py-2 text-sm text-gold-bright disabled:opacity-60"
          >
            Sweep 732 towns
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {DEFAULT_CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`rounded-full px-3 py-1 text-xs ${
                category === item ? "bg-gold text-ink" : "border border-white/15 text-pearl/70"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {DEFAULT_TOWNS_732.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTown(item)}
              className={`rounded-full px-3 py-1 text-xs ${
                town === item ? "bg-gold text-ink" : "border border-white/15 text-pearl/70"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        {!placesLive && (
          <p className="mt-3 text-sm text-pearl/55">
            {process.env.NODE_ENV === "production"
              ? "Live listing search is off until GOOGLE_PLACES_API_KEY is set in Vercel Production. You can still add a lead with a real email and approve outreach from phil@."
              : "Sample listings are on. Try auto repair in Freehold, landscaper in Jackson, or tax preparer in Lakewood."}
          </p>
        )}
        {placesLive && (
          <p className="mt-3 text-sm text-pearl/55">
            {quota.remaining > 0
              ? `${quota.remainingToday} of ${quota.dailyCap} free searches left today. ${quota.remainingThisMonth} of ${quota.monthlyCap} left this month.`
              : quota.remainingThisMonth <= 0
                ? "This month's free Google Places searches are used up. Scout will search again next month."
                : "Today's free Google Places searches are used up. Scout will search again tomorrow."}
          </p>
        )}
        {(run.status === "running" || notice) && (
          <p className="mt-3 text-sm text-gold-bright">
            {notice || `Working: ${run.label}`}
          </p>
        )}
      </section>

      {manualOpen && (
        <form
          onSubmit={(event) => void addManual(event)}
          className="mt-4 grid gap-3 rounded-xl border border-white/10 p-4 sm:grid-cols-3"
        >
          {(
            [
              ["name", "Business name"],
              ["type", "Type"],
              ["town", "Town"],
              ["phone", "Phone"],
              ["email", "Email"],
              ["websiteUrl", "Website"],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="text-sm text-pearl/70">
              {label}
              <input
                value={manual[field]}
                onChange={(event) => setManual({ ...manual, [field]: event.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-pearl"
              />
            </label>
          ))}
          <button type="submit" className="rounded-lg bg-gold px-4 py-2 text-sm text-ink sm:col-span-3">
            Save lead
          </button>
        </form>
      )}

      {error && <p className="mt-3 text-sm text-gold-hot">{error}</p>}

      <div className="mt-4 flex gap-2 lg:hidden">
        {(
          [
            ["leads", "Leads"],
            ["lead", "Lead"],
            ["room", "Room"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setPane(id)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm ${
              pane === id ? "bg-gold text-ink" : "border border-white/15 text-pearl/70"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid flex-1 gap-4 lg:grid-cols-[minmax(16rem,0.9fr)_minmax(18rem,1.1fr)_minmax(16rem,0.9fr)]">
        <section
          className={`rounded-xl border border-white/10 ${pane === "leads" ? "block" : "hidden lg:block"}`}
        >
          <div className="space-y-3 border-b border-white/10 p-3">
            <label className="block text-sm text-pearl/70">
              Search the ledger
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name, town, or phone"
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-pearl"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {STATUS_FILTERS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={`rounded-full px-3 py-1 text-xs ${
                    filter === item ? "bg-gold text-ink" : "border border-white/15 text-pearl/70"
                  }`}
                >
                  {STATUS_LABEL[item]} {counts[item] ?? 0}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-[62vh] overflow-auto">
            {visible.length === 0 ? (
              <div className="p-4 text-sm text-pearl/55">
                <p>No leads in this view yet.</p>
                <p className="mt-2">Pick a type and town, then tap Find leads.</p>
              </div>
            ) : (
              <ul>
                {visible.map((lead) => (
                  <li key={lead.id} className="border-b border-white/10">
                    <button
                      type="button"
                      onClick={() => openLead(lead.id)}
                      className={`block w-full px-4 py-3 text-left ${
                        selectedId === lead.id ? "bg-white/[0.05]" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-pearl">{lead.name}</p>
                          <p className="text-xs text-pearl/50">
                            {lead.type} · {lead.town}
                          </p>
                        </div>
                        <span className="text-gold-bright">{lead.rating}/10</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] uppercase tracking-wide">
                        <span className="rounded-full border border-white/15 px-2 py-0.5 text-pearl/60">
                          {STATUS_LABEL[lead.status]}
                        </span>
                        <span className="rounded-full border border-white/15 px-2 py-0.5 text-pearl/60">
                          {lead.websiteState}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-pearl/65">{lead.reasons[0]}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section
          className={`rounded-xl border border-white/10 p-4 ${pane === "lead" ? "block" : "hidden lg:block"}`}
        >
          {selected ? (
            <LeadDetail
              lead={selected}
              busy={busy}
              modelLive={modelLive}
              speechLive={speechLive}
              onPatch={(body) => void patchLead(selected.id, body)}
            />
          ) : (
            <div className="flex h-full min-h-[20rem] flex-col justify-center text-sm text-pearl/55">
              <p className="font-[family-name:var(--font-cinzel)] text-2xl text-pearl">
                Pick a lead
              </p>
              <p className="mt-2">
                Open a business to see why it scored, call or email from here, and
                approve a draft.
              </p>
            </div>
          )}
        </section>

        <section
          className={`flex h-[70vh] min-h-[28rem] flex-col rounded-xl border border-white/10 ${
            pane === "room" ? "flex" : "hidden lg:flex"
          }`}
        >
          <div className="border-b border-white/10 px-4 py-3">
            <h2 className="font-[family-name:var(--font-cinzel)] text-xl">Room</h2>
            <p className="text-xs text-pearl/50">
              {modelLive
                ? `A conversation model key is configured. Scout, Closer, and Caller share this chat. ${modelQuota.remaining} model replies left today.`
                : "No conversation model key is configured. Free-form questions will say so. Desk commands still work."}
            </p>
          </div>
          <div ref={chatScrollRef} className="flex-1 space-y-3 overflow-auto p-4">
            {messages.map((message) => (
              <article
                key={message.id}
                className={`rounded-lg px-3 py-2 ${
                  message.author === "you" ? "bg-gold/10" : "bg-white/[0.03]"
                }`}
              >
                <p className="text-xs uppercase tracking-wide text-gold">
                  {AUTHOR_LABEL[message.author]}
                </p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-pearl/80">
                  {message.text}
                </p>
              </article>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-white/10 px-3 pt-3">
            {[
              `search ${category} in ${town}`,
              "sweep 732",
              "what do we have",
              selected ? `call ${selected.name}` : "call",
              "stop",
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={
                  busy ||
                  (prompt === "call" && !selected) ||
                  (placesLive &&
                    quota.remaining <= 0 &&
                    (prompt.startsWith("search ") || prompt === "sweep 732"))
                }
                onClick={() => void sendChat(prompt)}
                className="rounded-full border border-white/15 px-3 py-1 text-xs text-pearl/70"
              >
                {prompt}
              </button>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void sendChat();
            }}
            className="p-3"
          >
            <label className="sr-only" htmlFor="ops-chat">
              Message the room
            </label>
            <div className="flex gap-2">
              <input
                id="ops-chat"
                value={chatText}
                onChange={(event) => setChatText(event.target.value)}
                placeholder="Ask Scout, Closer, or Caller"
                className="flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-pearl"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-gold px-3 py-2 text-sm text-ink disabled:opacity-60"
              >
                Send
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-pearl/45">{label}</p>
      <p className="mt-1 text-2xl text-pearl">{value}</p>
      {hint && <p className="mt-1 text-xs text-pearl/45">{hint}</p>}
    </div>
  );
}

function LeadDetail({
  lead,
  busy,
  modelLive,
  speechLive,
  onPatch,
}: {
  lead: Lead;
  busy: boolean;
  modelLive: boolean;
  speechLive: boolean;
  onPatch: (body: Record<string, unknown>) => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-cinzel)] text-2xl">{lead.name}</h2>
          <p className="text-sm text-pearl/55">
            {lead.type} · {lead.town} · {lead.suggestedOffer} · {STATUS_LABEL[lead.status]}
          </p>
        </div>
        <label className="text-sm text-pearl/70">
          Need
          <input
            type="number"
            min={1}
            max={10}
            value={lead.rating}
            onChange={(event) => onPatch({ rating: Number(event.target.value) })}
            className="ml-2 w-16 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-pearl"
          />
          <span className="ml-1 text-pearl/45">/10</span>
        </label>
      </div>

      <p className="mt-3 text-sm text-pearl/75">{lead.pitchAngle}</p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-pearl/70">
        {lead.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>

      <div className="mt-4 flex flex-wrap gap-2">
        {lead.phone && (
          <a
            href={`tel:${lead.phone}`}
            className="rounded-lg border border-white/15 px-3 py-2 text-sm"
          >
            Call {lead.phone}
          </a>
        )}
        {lead.email && (
          <a
            href={`mailto:${lead.email}`}
            className="rounded-lg border border-white/15 px-3 py-2 text-sm"
          >
            Email {lead.email}
          </a>
        )}
        {lead.websiteUrl && (
          <a
            href={lead.websiteUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-white/15 px-3 py-2 text-sm"
          >
            Open website
          </a>
        )}
        {!lead.phone && !lead.email && !lead.websiteUrl && (
          <p className="text-sm text-pearl/50">No phone, email, or website on file.</p>
        )}
      </div>

      <label className="mt-4 block text-sm text-pearl/70">
        Outreach email
        <input
          key={`${lead.id}:${lead.email}`}
          type="email"
          defaultValue={lead.email}
          disabled={busy}
          placeholder="name@business.com"
          onBlur={(event) => {
            const next = event.target.value.trim();
            if (next !== lead.email) onPatch({ email: next });
          }}
          className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-pearl"
        />
      </label>

      {lead.draft && (
        <div className="mt-4 space-y-2 rounded-lg bg-white/[0.03] p-3 text-sm text-pearl/75">
          <p className="text-gold">Call script</p>
          <p>{lead.draft.callScript}</p>
          <p className="text-gold">Email draft</p>
          <p className="font-medium">{lead.draft.emailSubject}</p>
          <p className="whitespace-pre-wrap">{lead.draft.emailBody}</p>
        </div>
      )}

      <CallerPractice
        lead={lead}
        busy={busy}
        modelLive={modelLive}
        speechLive={speechLive}
        onPatch={onPatch}
      />

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onPatch({ action: "draft" })}
          className="rounded-lg border border-white/15 px-3 py-2 text-sm disabled:opacity-60"
        >
          Draft outreach
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onPatch({ action: "approve" })}
          className="rounded-lg bg-gold px-3 py-2 text-sm text-ink disabled:opacity-60"
        >
          Approve email
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onPatch({ action: "dismiss" })}
          className="rounded-lg border border-white/15 px-3 py-2 text-sm disabled:opacity-60"
        >
          Dismiss
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Stop all outreach to ${lead.name}?`)) {
              onPatch({ action: "dnc" });
            }
          }}
          className="rounded-lg border border-white/15 px-3 py-2 text-sm disabled:opacity-60"
        >
          Do not contact
        </button>
      </div>
    </div>
  );
}
