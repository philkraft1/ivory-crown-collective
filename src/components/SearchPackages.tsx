"use client";

import { useMemo, useState } from "react";
import { CheckoutPanel, CheckoutTurnstile, useCheckoutActions } from "@/components/CheckoutPanel";
import { formatUsd, getOffering } from "@/lib/payments";
import {
  CARE_MONTH_OPTIONS,
  SEARCH_COMPARE_ROWS,
  SEARCH_MONTH_OPTIONS,
  SEARCH_TIERS,
  SITE_BUILD_OPTIONS,
  packageMailto,
} from "@/lib/search";
import { SITE } from "@/lib/site";

const goldButtonClass =
  "group relative inline-flex items-center justify-center overflow-hidden rounded-md px-5 py-3 font-[family-name:var(--font-cinzel)] text-xs font-semibold tracking-[0.14em] text-ink uppercase disabled:cursor-not-allowed disabled:opacity-50";

function GoldButton({
  children,
  disabled,
  onClick,
}: {
  children: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={`${goldButtonClass} w-full`}>
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(105deg,#f6d45a_0%,#e8b923_40%,#fff1a0_50%,#e8b923_60%,#c9971a_100%)] transition-transform duration-500 group-hover:scale-[1.03]"
      />
      <span className="relative">{children}</span>
    </button>
  );
}

function EmailPhil({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="inline-flex w-full items-center justify-center border border-gold/45 px-5 py-3 text-center font-[family-name:var(--font-cinzel)] text-xs tracking-[0.14em] text-gold-bright uppercase transition-colors hover:border-gold-hot hover:text-gold-hot"
    >
      Email Phil
    </a>
  );
}

export function SearchPackages() {
  return (
    <CheckoutPanel action="seo-ago-geo">
      <SearchPackageBody />
    </CheckoutPanel>
  );
}

function SearchPackageBody() {
  const { canPay, loadingId, error, start } = useCheckoutActions();
  const packages = SEARCH_TIERS.map((tier) => ({
    ...tier,
    bundle: getOffering(tier.bundleOfferingId),
    ongoing: getOffering(tier.ongoingOfferingId),
    site: getOffering(tier.siteOfferingId),
    search: getOffering(tier.searchOfferingId),
    care: getOffering(tier.careOfferingId),
  }));

  return (
    <div>
      <div className="space-y-3">
        <p className="text-sm text-pearl/60">
          {canPay
            ? "Pay the first invoice on Stripe, or email Phil if you want to talk first."
            : "Complete the check below to enable payment."}
        </p>
        <CheckoutTurnstile />
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        {packages.map((pack) => {
          const paying = loadingId === pack.bundleOfferingId;
          const first = pack.bundle ? formatUsd(pack.bundle.amountCents) : "";
          const later = pack.ongoing ? formatUsd(pack.ongoing.amountCents) : "";
          const mail = packageMailto(
            `${pack.name} package`,
            `I would like more information about the ${pack.name} package.\n\nFirst invoice: ${first}\nAfter launch: ${later} a month\n\nIncludes the ${pack.name} site, ${pack.name} search, and the matching month of care.`,
            SITE.email,
          );

          return (
            <article
              key={pack.id}
              className={`flex flex-col border px-6 py-7 ${
                pack.featured ? "border-gold/50 bg-white/[0.04]" : "border-gold/20"
              }`}
            >
              <p className={`text-xs tracking-[0.22em] uppercase ${pack.featured ? "text-gold" : "text-gold-bright"}`}>
                {pack.featured ? "Usual choice" : pack.audience}
              </p>
              <h3 className="mt-3 font-[family-name:var(--font-cinzel)] text-2xl font-semibold text-pearl">
                {pack.name}
              </h3>
              {pack.featured && (
                <p className="mt-1 text-sm text-pearl/60">{pack.audience}</p>
              )}
              <p className="mt-4 font-[family-name:var(--font-cinzel)] text-3xl text-gold-hot">{first}</p>
              <p className="mt-1 text-xs tracking-[0.14em] text-pearl/45 uppercase">First invoice</p>
              <p className="mt-3 text-sm text-pearl/60">Then {later} a month after launch</p>
              <p className="mt-4 text-sm leading-relaxed text-pearl/70">{pack.summary}</p>

              <IncludedList title="Website" items={pack.siteIncluded} />
              <IncludedList title="SEO, AGO, and GEO" items={pack.searchIncluded} />
              <IncludedList title="Monthly care" items={pack.careIncluded} />

              <div className="mt-6 flex flex-col gap-3">
                <GoldButton
                  disabled={!canPay || !pack.bundle || paying}
                  onClick={() => start(pack.bundleOfferingId)}
                >
                  {paying ? "Redirecting…" : `Pay ${first}`}
                </GoldButton>
                <EmailPhil href={mail} />
              </div>
            </article>
          );
        })}
      </div>

      <p className="mt-8 text-sm text-pearl/45 sm:hidden">Swipe sideways to compare the packages.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
          <caption className="sr-only">Pro, Ultra, and Ultimate packages compared</caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 w-36 bg-void py-4 pr-4 align-bottom text-xs font-medium text-pearl/45"
              >
                <span className="sr-only">Compare</span>
              </th>
              {packages.map((pack) => (
                <th
                  key={pack.id}
                  scope="col"
                  className={`min-w-40 px-4 py-4 align-bottom ${pack.featured ? "bg-white/[0.04]" : ""}`}
                >
                  <p className="font-[family-name:var(--font-cinzel)] text-xl font-semibold text-pearl">
                    {pack.name}
                  </p>
                  <p className="mt-2 font-[family-name:var(--font-cinzel)] text-2xl text-gold-hot">
                    {pack.bundle ? formatUsd(pack.bundle.amountCents) : ""}
                  </p>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SEARCH_COMPARE_ROWS.map((row) => (
              <tr key={row.label} className="border-t border-white/10">
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-void py-4 pr-4 text-left text-sm font-medium text-pearl/70"
                >
                  {row.label}
                </th>
                {row.values.map((value, index) => (
                  <td
                    key={`${row.label}-${packages[index]?.id}`}
                    className={`px-4 py-4 align-top leading-relaxed text-pearl/80 ${
                      packages[index]?.featured ? "bg-white/[0.04]" : ""
                    }`}
                  >
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-16">
        <h2 className="font-[family-name:var(--font-cinzel)] text-2xl font-semibold text-pearl">
          Later months
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-pearl/60">
          After the site is live, the next month is search plus care. Pay that month when it is due,
          the same way Monthly Care is paid.
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {packages.map((pack) => {
            const paying = loadingId === pack.ongoingOfferingId;
            const later = pack.ongoing ? formatUsd(pack.ongoing.amountCents) : "";
            return (
              <article key={pack.ongoingOfferingId} className="border border-white/10 px-5 py-5">
                <p className="font-[family-name:var(--font-cinzel)] text-lg text-pearl">{pack.name}</p>
                <p className="mt-2 font-[family-name:var(--font-cinzel)] text-2xl text-gold-hot">{later}</p>
                <div className="mt-4">
                  <GoldButton
                    disabled={!canPay || !pack.ongoing || paying}
                    onClick={() => start(pack.ongoingOfferingId)}
                  >
                    {paying ? "Redirecting…" : `Pay ${later}`}
                  </GoldButton>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <PackageBuilder />

      {error && (
        <p className="mt-6 text-sm text-red-300" role="alert">
          {error} Or email {SITE.founder.name} at{" "}
          <a className="underline" href={`mailto:${SITE.email}`}>
            {SITE.email}
          </a>
          .
        </p>
      )}

      <p className="mt-10 max-w-2xl text-sm leading-relaxed text-pearl/55">
        The first payment is a one-time Stripe checkout, the same kind used for Monthly Care. Later
        months are paid again when they are due. Search work does not promise a ranking, a map
        position, or a mention in an AI answer.
      </p>
      <p className="mt-4 text-xs tracking-[0.12em] text-pearl/40 uppercase">
        Powered by Stripe · Secure checkout
      </p>
    </div>
  );
}

function IncludedList({ title, items }: { title: string; items: readonly string[] }) {
  return (
    <>
      <h4 className="mt-6 text-xs tracking-[0.2em] text-gold uppercase">{title}</h4>
      <ul className="mt-3 space-y-2 text-sm leading-relaxed text-pearl/70">
        {items.map((item) => (
          <li
            key={item}
            className="relative pl-4 before:absolute before:top-[0.55em] before:left-0 before:h-1.5 before:w-1.5 before:rotate-45 before:bg-gold-hot"
          >
            {item}
          </li>
        ))}
      </ul>
    </>
  );
}

function PackageBuilder() {
  const { canPay, loadingId, start } = useCheckoutActions();
  const [siteId, setSiteId] = useState<(typeof SITE_BUILD_OPTIONS)[number]["id"]>("none");
  const [searchId, setSearchId] = useState<(typeof SEARCH_MONTH_OPTIONS)[number]["id"]>("none");
  const [careId, setCareId] = useState<(typeof CARE_MONTH_OPTIONS)[number]["id"]>("none");

  const selectedIds = useMemo(() => {
    const ids = [
      SITE_BUILD_OPTIONS.find((item) => item.id === siteId)?.offeringId,
      SEARCH_MONTH_OPTIONS.find((item) => item.id === searchId)?.offeringId,
      CARE_MONTH_OPTIONS.find((item) => item.id === careId)?.offeringId,
    ].filter((id): id is NonNullable<typeof id> => Boolean(id));
    return ids;
  }, [siteId, searchId, careId]);

  const lines = selectedIds
    .map((id) => getOffering(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const totalCents = lines.reduce((sum, item) => sum + item.amountCents, 0);
  const total = formatUsd(totalCents);
  const loadingKey = selectedIds.join(",");
  const paying = loadingId === loadingKey;
  const canSubmit = selectedIds.length > 0;
  const summary = lines.map((item) => `${item.title} (${formatUsd(item.amountCents)})`).join("\n");
  const mail = packageMailto(
    "Design Your Package",
    canSubmit
      ? `I would like more information about this package.\n\n${summary}\n\nDue now: ${total}`
      : "I would like more information about Design Your Package.",
    SITE.email,
  );

  return (
    <div className="mt-16 border-t border-white/10 pt-12">
      <h2 className="font-[family-name:var(--font-cinzel)] text-2xl font-semibold text-pearl">
        Design Your Package
      </h2>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-pearl/65">
        Choose only the pieces you want. The amount due now is the sum of those published prices.
        Skip the site if you already have one.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <ChoiceGroup
          legend="Website"
          name="site"
          value={siteId}
          options={SITE_BUILD_OPTIONS}
          onChange={setSiteId}
        />
        <ChoiceGroup
          legend="SEO, AGO, and GEO"
          name="search"
          value={searchId}
          options={SEARCH_MONTH_OPTIONS}
          onChange={setSearchId}
        />
        <ChoiceGroup
          legend="Monthly care"
          name="care"
          value={careId}
          options={CARE_MONTH_OPTIONS}
          onChange={setCareId}
        />
      </div>

      <div className="mt-8 max-w-xl border border-gold/25 px-6 py-6">
        <p className="text-xs tracking-[0.2em] text-pearl/45 uppercase">Due now</p>
        <p className="mt-2 font-[family-name:var(--font-cinzel)] text-3xl text-gold-hot">
          {canSubmit ? total : "$0"}
        </p>
        {canSubmit ? (
          <ul className="mt-4 space-y-1 text-sm text-pearl/65">
            {lines.map((item) => (
              <li key={item.id}>
                {item.title} · {formatUsd(item.amountCents)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-pearl/55">Choose at least one service.</p>
        )}
        <div className="mt-6 flex flex-col gap-3">
          <GoldButton
            disabled={!canPay || !canSubmit || paying}
            onClick={() => start(selectedIds)}
          >
            {paying ? "Redirecting…" : canSubmit ? `Pay ${total}` : "Pay first invoice"}
          </GoldButton>
          <EmailPhil href={mail} />
        </div>
      </div>
    </div>
  );
}

function ChoiceGroup<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: readonly { id: T; label: string; offeringId: string | null }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="border border-white/10 px-5 py-5">
      <legend className="px-1 font-[family-name:var(--font-cinzel)] text-lg text-pearl">{legend}</legend>
      <div className="mt-3 space-y-2">
        {options.map((option) => {
          const offering = option.offeringId ? getOffering(option.offeringId) : undefined;
          return (
            <label key={option.id} className="flex cursor-pointer items-start gap-3 text-sm text-pearl/75">
              <input
                type="radio"
                name={name}
                value={option.id}
                checked={value === option.id}
                onChange={() => onChange(option.id)}
                className="mt-1 accent-[#e8c547]"
              />
              <span>
                <span className="block text-pearl">{option.label}</span>
                {offering && (
                  <span className="text-pearl/50">{formatUsd(offering.amountCents)}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
