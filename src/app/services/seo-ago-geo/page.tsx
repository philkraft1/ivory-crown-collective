import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { SearchPackages } from "@/components/SearchPackages";
import { SEARCH_DOOR } from "@/lib/site";

export const metadata: Metadata = {
  title: SEARCH_DOOR.title,
  description: SEARCH_DOOR.lede,
  alternates: { canonical: SEARCH_DOOR.href },
};

export default function SearchPage() {
  return (
    <PageShell wide>
      <Link href="/" className="text-sm text-pearl/55 transition-colors hover:text-gold-bright">
        Home
      </Link>
      <h1 className="mt-6 max-w-3xl font-[family-name:var(--font-cinzel)] text-4xl font-semibold tracking-[-0.03em] text-pearl sm:text-5xl">
        A site, then the work that helps people find it.
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-pearl/70">{SEARCH_DOOR.lede}</p>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        <section>
          <h2 className="font-[family-name:var(--font-cinzel)] text-xl text-pearl">SEO</h2>
          <p className="mt-2 text-sm leading-relaxed text-pearl/65">
            Search engine optimization: pages, listings, and local details that help a person find
            the business on Google.
          </p>
        </section>
        <section>
          <h2 className="font-[family-name:var(--font-cinzel)] text-xl text-pearl">AGO</h2>
          <p className="mt-2 text-sm leading-relaxed text-pearl/65">
            AI generative optimization: pages written so generative tools can reuse a clear answer
            about the work, the place, and the next step.
          </p>
        </section>
        <section>
          <h2 className="font-[family-name:var(--font-cinzel)] text-xl text-pearl">GEO</h2>
          <p className="mt-2 text-sm leading-relaxed text-pearl/65">
            Generative engine optimization: the same facts, schema, and mentions that help an AI
            overview or assistant cite the business.
          </p>
        </section>
      </div>

      <div className="mt-14">
        <SearchPackages />
      </div>
    </PageShell>
  );
}
