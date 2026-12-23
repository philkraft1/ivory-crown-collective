"use client";

import { SITE } from "@/lib/site";

type ContactIdentityProps = {
  size?: "md" | "sm";
  showDetails?: boolean;
};

export function ContactIdentity({ size = "md", showDetails = true }: ContactIdentityProps) {
  const { founder } = SITE;
  const frame = size === "sm" ? "h-16 w-16" : "h-28 w-28 sm:h-32 sm:w-32";

  const headshot = (
    <div
      className={`relative shrink-0 overflow-hidden border border-gold/40 bg-[radial-gradient(circle_at_30%_20%,rgba(245,215,106,0.18),#0a0a0a_70%)] ${frame}`}
    >
      <div className="flex h-full w-full items-center justify-center px-2 text-center">
        <span
          className={`font-[family-name:var(--font-cinzel)] font-semibold tracking-[0.12em] text-gold-bright ${
            size === "sm" ? "text-sm" : "text-2xl"
          }`}
        >
          {founder.initials}
        </span>
      </div>
    </div>
  );

  if (!showDetails) {
    return headshot;
  }

  return (
    <div className="flex items-center gap-5">
      {headshot}
      <div>
        <p className="font-[family-name:var(--font-cinzel)] text-xl font-semibold tracking-[-0.01em] text-pearl sm:text-2xl">
          {founder.name}
        </p>
        <p className="mt-1 text-xs tracking-[0.28em] text-gold-bright uppercase">
          {founder.title} · {SITE.name}
        </p>
      </div>
    </div>
  );
}
