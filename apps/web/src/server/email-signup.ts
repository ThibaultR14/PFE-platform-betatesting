import "server-only";
import { canAdd, parseEmailSignup, type EmailSignupErrors } from "@microbeta/core";
import { getPrisma, registerTester } from "@microbeta/db";
import { enqueue, type JobSender } from "@microbeta/jobs";
import { testerCount } from "./quota";

/*
 * Inscription d'un testeur par email, sans Discord (#107), depuis le lien d'invitation. L'adresse
 * n'est pas vérifiée ici : le testeur est créé en `INVITED`, sans accord, et `send-welcome` lui
 * envoie le lien de sa page « Ma participation ». C'est là qu'il donne son accord.
 */

/**
 * L'inscription par email est proposée sauf avec `TESTER_EMAIL_SIGNUP="off"` : sans domaine vérifié
 * chez Resend, les emails ne partent qu'à l'adresse du compte Resend (docs/deploy.md).
 */
export function emailSignupEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.TESTER_EMAIL_SIGNUP !== "off";
}

export type EmailSignupOutcome =
  /** Inscription prise en compte. La même réponse, que l'adresse soit nouvelle ou déjà connue. */
  | { status: "emailSent" }
  | { status: "invalid"; errors: EmailSignupErrors }
  | { status: "closed" }
  | { status: "full" }
  | { status: "notFound" };

/**
 * Inscrit une adresse à la campagne et place l'envoi du mail de confirmation.
 *
 * La page est publique et n'importe qui peut y taper l'adresse d'un autre : la réponse ne dit jamais
 * si elle est déjà inscrite ou désinscrite.
 * - adresse nouvelle : testeur créé, si la campagne a de la place (`registerTester`) ;
 * - inscrite sans accord : le mail de confirmation est redemandé, la tâche limite le nombre d'envois
 *   (`core.mayResendConfirmation`) ;
 * - accord déjà donné, ou désinscrite : rien ne part, un désinscrit n'est pas réinscrit.
 *
 * Une campagne complète répond `full` à tout le monde, adresse connue ou pas, pour la même raison.
 */
export async function signUpByEmail({
  inviteCode,
  name,
  email,
  jobs,
}: {
  inviteCode: string;
  /** Les champs du formulaire, tels quels. */
  name: unknown;
  email: unknown;
  jobs: JobSender;
}): Promise<EmailSignupOutcome> {
  const parsed = parseEmailSignup({ name, email });
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors };

  const prisma = getPrisma();
  const campaign = await prisma.campaign.findUnique({
    where: { inviteCode },
    select: { id: true, status: true, owner: { select: { plan: true } } },
  });
  if (!campaign) return { status: "notFound" };
  if (campaign.status !== "ACTIVE") return { status: "closed" };
  if (!canAdd(campaign.owner.plan, "testersPerCampaign", await testerCount(campaign.id))) {
    return { status: "full" };
  }

  const existing = await prisma.tester.findFirst({
    where: { campaignId: campaign.id, channel: "EMAIL", email: parsed.value.email },
    select: { id: true, status: true },
  });
  if (existing) {
    if (existing.status === "INVITED") {
      await enqueue(jobs, "send-welcome", { testerId: existing.id });
    }
    return { status: "emailSent" };
  }

  const registered = await registerTester(prisma, {
    campaignId: campaign.id,
    channel: "EMAIL",
    displayName: parsed.value.displayName,
    email: parsed.value.email,
    source: "INVITE_LINK",
  });
  if (registered.status === "full") return { status: "full" };
  // `exists` : double clic, l'autre requête a créé le testeur et placé son mail.
  if (registered.status === "created") {
    await enqueue(jobs, "send-welcome", { testerId: registered.testerId });
  }
  return { status: "emailSent" };
}
