import { pickHostVoice, whenHostVoicesReady } from "@/lib/host-voice";

export const CALLER_VOICE_STORAGE_KEY = "icc-ops-caller-voice";

export type CallerVoiceSettings = {
  voiceURI: string;
};

export function loadCallerVoiceSettings(): CallerVoiceSettings {
  if (typeof window === "undefined") return { voiceURI: "" };
  try {
    const raw = window.localStorage.getItem(CALLER_VOICE_STORAGE_KEY);
    if (!raw) return { voiceURI: "" };
    const parsed = JSON.parse(raw) as Partial<CallerVoiceSettings>;
    return { voiceURI: typeof parsed.voiceURI === "string" ? parsed.voiceURI : "" };
  } catch {
    return { voiceURI: "" };
  }
}

export function saveCallerVoiceSettings(settings: CallerVoiceSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CALLER_VOICE_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode still lets the current session speak.
  }
}

export function listCallerVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices();
}

export function whenCallerVoicesReady(onReady: () => void): () => void {
  return whenHostVoicesReady(onReady);
}

export function speakWithBrowserVoice(text: string, voiceURI: string): void {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.96;
  utterance.pitch = 1;
  const voice = pickHostVoice(window.speechSynthesis.getVoices(), voiceURI);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = "en-US";
  }
  window.speechSynthesis.speak(utterance);
}

export function splitSpokenChunks(text: string, max = 200): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];

  const chunks: string[] = [];
  let rest = clean;
  while (rest.length > max) {
    const slice = rest.slice(0, max);
    const breakAt = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("? "), slice.lastIndexOf("! "), slice.lastIndexOf(" "));
    const take = breakAt > 40 ? breakAt + 1 : max;
    chunks.push(rest.slice(0, take).trim());
    rest = rest.slice(take).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}
