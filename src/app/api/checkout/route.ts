import { NextResponse } from "next/server";
import { getOffering, randomIntegrationSuffix, type PayOffering } from "@/lib/payments";
import { checkoutIdempotencyKey } from "@/lib/security/idempotency";
import { clientIp } from "@/lib/security/rate-limit";
import { guardBrowserPost, readJsonBody } from "@/lib/security/request-guard";
import {
  checkoutBodySchema,
  isAllowedStripeCheckoutUrl,
} from "@/lib/security/schemas";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { SITE } from "@/lib/site";
import { getSiteUrl, getStripe } from "@/lib/stripe";

export function GET() {
  return NextResponse.json({ error: "Method not allowed." }, { status: 405 });
}

function resolveOfferings(offeringId?: string, offeringIds?: string[]): PayOffering[] | null {
  const ids = offeringIds?.length ? offeringIds : offeringId ? [offeringId] : [];
  const offerings = ids.map((id) => getOffering(id));
  if (offerings.some((item) => !item)) return null;
  return offerings as PayOffering[];
}

function checkoutServiceId(offerings: PayOffering[]): PayOffering["serviceId"] {
  if (offerings.some((item) => item.serviceId === "seo-ago-geo")) return "seo-ago-geo";
  if (offerings.every((item) => item.serviceId === "monthly-care")) return "monthly-care";
  return offerings[0]!.serviceId;
}

export async function POST(request: Request) {
  const blocked = await guardBrowserPost(request, "checkout");
  if (blocked) return blocked;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = checkoutBodySchema.safeParse(body.json);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message || "Invalid request.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const turnstile = await verifyTurnstile(
    parsed.data.turnstileToken,
    clientIp(request),
  );
  if (!turnstile.ok) {
    return NextResponse.json({ error: turnstile.error }, { status: 403 });
  }

  const offerings = resolveOfferings(parsed.data.offeringId, parsed.data.offeringIds);
  if (!offerings?.length) {
    return NextResponse.json({ error: "Unknown payment option." }, { status: 400 });
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      { error: "Payments are not configured yet. Contact us directly to pay." },
      { status: 503 },
    );
  }

  let origin: string;
  try {
    origin = getSiteUrl(request);
  } catch {
    return NextResponse.json(
      { error: "Payments are not configured yet. Contact us directly to pay." },
      { status: 503 },
    );
  }

  const serviceId = checkoutServiceId(offerings);
  const offeringKey = offerings.map((item) => item.id).join(",");
  const needsSiteLink =
    serviceId === "seo-ago-geo" || offerings.some((item) => item.serviceId === "monthly-care");

  try {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        line_items: offerings.map((offering) => ({
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: offering.amountCents,
            product_data: {
              name: offering.title,
              description: offering.description,
              metadata: {
                offeringId: offering.id,
                serviceId: offering.serviceId,
              },
            },
          },
        })),
        success_url: `${origin}/pay/success?session_id={CHECKOUT_SESSION_ID}`,
        customer_email: parsed.data.email,
        billing_address_collection: "auto",
        allow_promotion_codes: true,
        metadata: {
          offeringId: offeringKey,
          serviceId,
          founder: `${SITE.founder.name}, ${SITE.founder.title}`,
        },
        ...(needsSiteLink
          ? {
              custom_fields: [
                {
                  key: "month_list",
                  label: {
                    type: "custom" as const,
                    custom:
                      serviceId === "seo-ago-geo"
                        ? "Site link, or the business name if the site is new"
                        : "Site link and this month's list",
                  },
                  type: "text" as const,
                  optional: false,
                },
              ],
            }
          : serviceId === "it-solutions"
            ? {
                custom_fields: [
                  {
                    key: "systems",
                    label: {
                      type: "custom" as const,
                      custom: "Which systems should this cover?",
                    },
                    type: "text" as const,
                    optional: false,
                  },
                ],
              }
            : {}),
        cancel_url:
          serviceId === "it-solutions"
            ? `${origin}/services/it-solutions`
            : serviceId === "seo-ago-geo"
              ? `${origin}/services/seo-ago-geo`
              : `${origin}/pay/cancel`,
        integration_identifier: `icc-${serviceId}-${randomIntegrationSuffix()}`,
      },
      {
        idempotencyKey: checkoutIdempotencyKey(offeringKey, request),
      },
    );

    if (!session.url || !isAllowedStripeCheckoutUrl(session.url)) {
      return NextResponse.json({ error: "Could not start Checkout." }, { status: 502 });
    }

    return NextResponse.json({ url: session.url, id: session.id });
  } catch (error) {
    console.error("Stripe checkout error:", error);
    return NextResponse.json({ error: "Unable to start payment right now." }, { status: 502 });
  }
}
