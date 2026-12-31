"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import {
  listCallerVoices,
  loadCallerVoiceSettings,
  saveCallerVoiceSettings,
  speakWithBrowserVoice,
  splitSpokenChunks,
  whenCallerVoicesReady,
} from "@/lib/ops/caller-voice";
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

function activeCall(lead: Lead): CallRecord | undefined {
  return lead.calls?.find((call) => call.status === "active");
}

async function playNaturalSpeech(text: string, audioRef: { current: HTMLAudioElement | null }) {
  const chunks = splitSpokenChunks(text);
  for (const chunk of chunks) {
    const response = await fetch("/api/ops/speech", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: chunk }),
    });
    if (!response.ok) return false;
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audioRef.current = audio;
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error("audio"));
      void audio.play().catch(reject);
    }).finally(() => URL.revokeObjectURL(url));
  }
  return true;
}

export function CallerPractice({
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
  const call = activeCall(lead);
  const latest = lead.calls?.[0];
  const [reply, setReply] = useState("");
  const [listening, setListening] = useState(false);
  const [speechNote, setSpeechNote] = useState("");
  const [voiceURI, setVoiceURI] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const spokenRef = useRef("");
  const heardActiveRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canListen = Boolean(recognitionCtor());

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setVoiceURI(loadCallerVoiceSettings().voiceURI);
      setVoices(listCallerVoices());
    });
    const cancel = whenCallerVoicesReady(() => setVoices(listCallerVoices()));
    return () => {
      window.cancelAnimationFrame(frame);
      cancel();
    };
  }, []);

  async function speak(text: string) {
    audioRef.current?.pause();
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    if (speechLive) {
      try {
        const played = await playNaturalSpeech(text, audioRef);
        if (played) {
          setSpeechNote("Speaking with the natural Caller voice.");
          return;
        }
      } catch {
        // Fall through to the browser voice.
      }
    }
    speakWithBrowserVoice(text, voiceURI);
    setSpeechNote(
      speechLive
        ? "Natural speech was unavailable, so the browser voice spoke instead."
        : "Speaking with the best available browser voice.",
    );
  }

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
    void speak(lastCaller.text);
    // speak() reads the latest voice settings from closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call, latest, lead.updatedAt, speechLive, voiceURI]);

  useEffect(() => {
    const recognition = recognitionRef;
    const audio = audioRef;
    return () => {
      recognition.current?.stop();
      audio.current?.pause();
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
          Approve a practice call to rehearse the conversation here.{" "}
          {modelLive
            ? "A conversation model key is configured, so Caller can try a normal conversation."
            : "No conversation model key is configured. Caller is using the desk script."}{" "}
          {speechLive
            ? "Replies play in a natural voice."
            : "The desk uses the most natural browser voice it can find."}{" "}
          Live phone dialing stays off until a free carrier is configured.
        </p>
      </div>

      <label className="block text-sm text-pearl/70">
        Browser voice
        <select
          value={voiceURI}
          onChange={(event) => {
            const next = event.target.value;
            setVoiceURI(next);
            saveCallerVoiceSettings({ voiceURI: next });
          }}
          className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-pearl"
        >
          <option value="">Auto (most natural English)</option>
          {voices.map((voice) => (
            <option key={voice.voiceURI} value={voice.voiceURI}>
              {voice.name} ({voice.lang})
            </option>
          ))}
        </select>
      </label>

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
                if (lastCaller) void speak(lastCaller.text);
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
