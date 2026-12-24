"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function OpsLogin({
  configured,
  showDevHint,
}: {
  configured: boolean;
  showDevHint: boolean;
}) {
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
    <main className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-5 py-10">
      <p className="text-sm tracking-wide text-gold">Ivory Crown Collective</p>
      <h1 className="mt-3 font-[family-name:var(--font-cinzel)] text-4xl text-pearl">
        Lead desk
      </h1>
      <p className="mt-3 text-pearl/70">
        Private workspace for finding local businesses, reviewing the ledger, and
        approving outreach. Bookmark this page or add it to your home screen.
      </p>
      <p className="mt-2 text-sm text-pearl/45">ivorycrowncollective.com/ops</p>

      {!configured ? (
        <div className="mt-8 rounded-xl border border-gold/30 bg-white/[0.03] p-5">
          <p className="font-medium text-pearl">This desk is not open yet.</p>
          <p className="mt-2 text-sm leading-relaxed text-pearl/65">
            Set <code className="text-gold-bright">OPS_PASSWORD</code> and the
            Upstash Redis keys in Netlify, then redeploy. After that, this page
            will ask for the password.
          </p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          <label className="block text-sm text-pearl/70">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-3 text-pearl outline-none focus:border-gold"
              autoComplete="current-password"
              autoFocus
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
            className="w-full rounded-lg bg-gold px-4 py-3 text-sm font-medium text-ink disabled:opacity-60"
          >
            {pending ? "Opening…" : "Open lead desk"}
          </button>
        </form>
      )}
    </main>
  );
}
