import { billingGateway, receiveStripeWebhook } from "@/server/billing";

/** Webhook Stripe : abonnements Pro (voir `server/billing.ts`). */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[billing] STRIPE_WEBHOOK_SECRET manquante : webhook refusé.");
    return new Response(null, { status: 500 });
  }
  // Corps brut : la signature porte sur les octets exacts envoyés par Stripe.
  const body = await request.text();
  const { status } = await receiveStripeWebhook(body, request.headers.get("stripe-signature"), {
    secret,
    gateway: billingGateway(),
  });
  return new Response(null, { status });
}
