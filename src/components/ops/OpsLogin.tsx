"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function OpsLogin({ showDevHint }: { showDevHint: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const response = await fetch("/api/ops/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setPending(false);
    if (!response.ok) {
      const json = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(json?.error || "Could not sign in.");
      return;
    }
    router.replace("/ops");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center px-5">
      <p className="text-sm text-gold">Ivory Crown Collective</p>
      <h1 className="mt-3 font-[family-name:var(--font-cinzel)] text-4xl text-pearl">
        Ops room
      </h1>
      <p className="mt-3 text-pearl/65">
        Private ledger and chat for Scout and Closer.
      </p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <label className="block text-sm text-pearl/70">
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-2 w-full rounded-md border border-white/15 bg-white/5 px-3 py-2 text-pearl outline-none focus:border-gold"
            autoComplete="current-password"
          />
        </label>
        {showDevHint && (
          <p className="text-xs text-pearl/45">
            Local default password is icc-ops-dev until OPS_PASSWORD is set.
          </p>
        )}
        {error && <p className="text-sm text-gold-hot">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-gold px-4 py-2 text-sm font-medium text-ink disabled:opacity-60"
        >
          {pending ? "Signing in…" : "Enter"}
        </button>
      </form>
    </main>
  );
}
