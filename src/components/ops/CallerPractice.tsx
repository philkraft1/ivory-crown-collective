"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { CallRecord, Lead } from "@/lib/ops/types";

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function recognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}

function activeCall(lead: Lead): CallRecord | undefined {
  return lead.calls?.find((call) => call.status === "active");
}

export function CallerPractice({
  lead,
  busy,
  onPatch,
}: {
  lead: Lead;
  busy: boolean;
  onPatch: (body: Record<string, unknown>) => void;
}) {
  const call = activeCall(lead);
  const latest = lead.calls?.[0];
  const [reply, setReply] = useState("");
  const [listening, setListening] = useState(false);
  const [speechNote, setSpeechNote] = useState("");
  const spokenRef = useRef("");
  const heardActiveRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const canListen = Boolean(recognitionCtor());

  useEffect(() => {
    if (call) heardActiveRef.current = true;
    const source = call ?? (heardActiveRef.current ? latest : undefined);
    const lastCaller = [...(source?.turns ?? [])]
      .reverse()
      .find((turn) => turn.speaker === "caller");
    if (!lastCaller) return;
    const key = `${lastCaller.createdAt}:${lastCaller.text}`;
    if (spokenRef.current === key) return;
    spokenRef.current = key;
    speak(lastCaller.text);
  }, [call, latest, lead.updatedAt]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, []);

  function submitReply(text: string) {
    const trimmed = text.trim();
    if (!trimmed || !call) return;
    setReply("");
    onPatch({ action: "call-reply", text: trimmed });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    submitReply(reply);
  }

  function listen() {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setSpeechNote("This browser cannot listen. Type the lead's reply instead.");
      return;
    }
    recognitionRef.current?.stop();
    const recognition = new Ctor();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const heard = event.results[0]?.[0]?.transcript?.trim() ?? "";
      if (heard) submitReply(heard);
    };
    recognition.onerror = () => {
      setListening(false);
      setSpeechNote("Could not hear that. Type the lead's reply instead.");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setSpeechNote("Listening as the lead…");
    setListening(true);
    recognition.start();
  }

  const blocked = lead.status === "dismissed" || lead.status === "do not contact";

  return (
    <div className="mt-4 space-y-3 rounded-lg border border-white/10 p-3">
      <div>
        <p className="text-gold">Caller</p>
        <p className="mt-1 text-sm text-pearl/65">
          Approve a practice call to rehearse the conversation here. The desk can
          speak and listen in the browser. Live phone dialing stays off until a
          free carrier is configured.
        </p>
      </div>

      {!call && (
        <button
          type="button"
          disabled={busy || blocked}
          onClick={() => onPatch({ action: "approve-call" })}
          className="rounded-lg bg-gold px-3 py-2 text-sm text-ink disabled:opacity-60"
        >
          Approve practice call
        </button>
      )}

      {blocked && !call && (
        <p className="text-sm text-pearl/50">This lead is blocked from outreach.</p>
      )}

      {(call || latest) && (
        <div className="space-y-2 rounded-lg bg-white/[0.03] p-3 text-sm text-pearl/75">
          <p className="text-xs uppercase tracking-wide text-pearl/45">
            {call ? "Practice call in progress" : `Last practice call · ${latest?.outcome}`}
          </p>
          {(call ?? latest)?.turns.map((turn) => (
            <p key={`${turn.createdAt}:${turn.speaker}:${turn.text}`}>
              <span className="text-gold">
                {turn.speaker === "caller" ? "Caller" : "Lead"}:
              </span>{" "}
              {turn.text}
            </p>
          ))}
        </div>
      )}

      {call && (
        <form onSubmit={onSubmit} className="space-y-2">
          <label className="block text-sm text-pearl/70">
            Reply as the lead
            <input
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              placeholder="Yes, I have a minute"
              className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-pearl"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy || !reply.trim()}
              className="rounded-lg bg-gold px-3 py-2 text-sm text-ink disabled:opacity-60"
            >
              Send reply
            </button>
            <button
              type="button"
              disabled={busy || listening || !canListen}
              onClick={listen}
              className="rounded-lg border border-white/15 px-3 py-2 text-sm disabled:opacity-60"
            >
              {listening ? "Listening…" : "Speak reply"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const lastCaller = [...call.turns]
                  .reverse()
                  .find((turn) => turn.speaker === "caller");
                if (lastCaller) speak(lastCaller.text);
              }}
              className="rounded-lg border border-white/15 px-3 py-2 text-sm disabled:opacity-60"
            >
              Hear Caller
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onPatch({ action: "call-end", outcome: "ended" })}
              className="rounded-lg border border-white/15 px-3 py-2 text-sm disabled:opacity-60"
            >
              End call
            </button>
          </div>
          {speechNote && <p className="text-xs text-pearl/50">{speechNote}</p>}
        </form>
      )}
    </div>
  );
}
