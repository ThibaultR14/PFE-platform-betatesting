import "server-only";
import {
  activeInOrder,
  beforeDeadline,
  OPEN_ASSIGNMENT_STATUSES,
  parseAnswer,
  questionOptions,
  questionSnapshot,
  readWebAnswer,
  signParticipationLink,
  statusAfterAnswer,
  verifyTesterLink,
  type AnswerError,
  type AnswerValue,
  type QuestionKind,
} from "@microbeta/core";
import {
  getPrisma,
  lookupNextNow,
  planNextAssignment,
  Prisma,
  type TesterChannel,
} from "@microbeta/db";
import { RESOURCE_ORDER, RESOURCE_SELECT, type ResourceRow } from "./resources";

/*
 * Page web du testeur (`/t/<jeton>`, W13) : secours sur Discord, seul moyen de répondre pour un
 * testeur par email (#107). Pas de compte : le testeur est identifié par le lien signé que le bot
 * lui a envoyé (testeur + assignment, 7 jours dans Discord, 180 par email). Les réponses sont
 * enregistrées comme celles de Discord, et la fin du micro-test planifie le suivant avec le même
 * code que le bot (`planNextAssignment`).
 */

export function testerLinkSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.TESTER_LINK_SECRET;
  if (!secret) throw new Error("TESTER_LINK_SECRET manquante : page web testeur indisponible.");
  return secret;
}

export interface PageQuestion {
  id: string;
  type: QuestionKind;
  prompt: string;
  /** Choix affichés (SINGLE, MULTI), numérotés à partir de 0. */
  options: string[];
  required: boolean;
  version: number;
  /** Déjà répondue (dans Discord ou sur le web) : affichée en lecture seule, sautée à l'envoi. */
  answered: { value: AnswerValue } | null;
}

/**
 * Pour un testeur par email : la page remplace les boutons du bot, elle mène donc à « Ma
 * participation ». `null` pour un testeur Discord.
 */
export interface EmailTesterLinks {
  /** Jeton de la page « Ma participation ». */
  participationToken: string;
  /** Le micro-test suivant peut être ouvert sans attendre le délai (#105). */
  canStartNext: boolean;
}

/** Ce que dit la page d'un micro-test terminé. */
export interface CompletedMicroTest {
  /** Envoi du suivant, s'il est planifié avant la date limite. */
  nextAt: Date | null;
  /** Le suivant est déjà envoyé ou commencé : celui-ci n'était pas le dernier. */
  nextStarted: boolean;
  emailTester: EmailTesterLinks | null;
}

export type TesterPage =
  | { status: "invalid" }
  | { status: "optedOut" }
  | { status: "notSent" }
  | ({ status: "completed" } & CompletedMicroTest)
  | {
      status: "open";
      testerName: string;
      campaignName: string;
      productUrl: string | null;
      microTest: { title: string; instructions: string | null; number: number; count: number };
      /** Documents du micro-test (#83) : liens, et fichiers servis par `/t/<jeton>/documents/<id>`. */
      resources: ResourceRow[];
      questions: PageQuestion[];
      emailTester: EmailTesterLinks | null;
    };

type Db = Prisma.TransactionClient | ReturnType<typeof getPrisma>;

/** Date du prochain micro-test planifié pour ce testeur, s'il tombe avant la date limite. */
async function nextScheduled(db: Db, testerId: string, deadline: Date | null) {
  const next = await db.assignment.findFirst({
    where: { testerId, status: "SCHEDULED" },
    orderBy: { scheduledAt: "asc" },
    select: { scheduledAt: true },
  });
  return next && beforeDeadline(deadline, next.scheduledAt) ? next.scheduledAt : null;
}

async function hasOpenMicroTest(db: Db, testerId: string): Promise<boolean> {
  const open = await db.assignment.count({
    where: { testerId, status: { in: [...OPEN_ASSIGNMENT_STATUSES] } },
  });
  return open > 0;
}

async function emailTesterLinks(
  tester: { id: string; channel: TesterChannel },
  secret: string,
  now: Date,
): Promise<EmailTesterLinks | null> {
  if (tester.channel !== "EMAIL") return null;
  const next = await lookupNextNow(getPrisma(), tester.id, "link", now);
  return {
    participationToken: await signParticipationLink(tester.id, secret, now),
    canStartNext: next.status === "decided" && next.decision.kind === "send",
  };
}

/** Ce que la page affiche pour ce jeton. Tout ce qui ne va pas donne `invalid`, sans détail. */
export async function openTesterPage(
  token: string,
  secret: string,
  now: Date = new Date(),
): Promise<TesterPage> {
  const claims = await verifyTesterLink(token, secret, now);
  if (!claims) return { status: "invalid" };
  const prisma = getPrisma();
  const assignment = await prisma.assignment.findUnique({
    where: { id: claims.assignmentId },
    select: {
      testerId: true,
      status: true,
      tester: { select: { id: true, displayName: true, status: true, channel: true } },
      microTest: {
        select: {
          id: true,
          title: true,
          instructions: true,
          campaign: {
            select: {
              name: true,
              productUrl: true,
              deadline: true,
              microTests: { select: { id: true, position: true, archivedAt: true } },
            },
          },
          questions: {
            select: {
              id: true,
              position: true,
              archivedAt: true,
              type: true,
              prompt: true,
              options: true,
              required: true,
              version: true,
            },
          },
          resources: { select: RESOURCE_SELECT, orderBy: RESOURCE_ORDER },
        },
      },
      answers: { select: { questionId: true, value: true } },
    },
  });
  if (!assignment || assignment.testerId !== claims.testerId) return { status: "invalid" };
  if (assignment.tester.status === "OPTED_OUT") return { status: "optedOut" };
  if (assignment.status === "SCHEDULED") return { status: "notSent" };
  const { campaign } = assignment.microTest;
  const emailTester = await emailTesterLinks(assignment.tester, secret, now);
  if (assignment.status === "COMPLETED" || assignment.status === "SKIPPED") {
    return {
      status: "completed",
      nextAt: await nextScheduled(prisma, claims.testerId, campaign.deadline),
      nextStarted: await hasOpenMicroTest(prisma, claims.testerId),
      emailTester,
    };
  }

  const answers = new Map(assignment.answers.map((a) => [a.questionId, a.value as AnswerValue]));
  const order = activeInOrder(campaign.microTests);
  const index = order.findIndex((mt) => mt.id === assignment.microTest.id);
  return {
    status: "open",
    testerName: assignment.tester.displayName,
    campaignName: campaign.name,
    productUrl: campaign.productUrl,
    microTest: {
      title: assignment.microTest.title,
      instructions: assignment.microTest.instructions,
      number: index + 1,
      count: order.length,
    },
    resources: assignment.microTest.resources,
    questions: activeInOrder(assignment.microTest.questions).map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.type === "SINGLE" || q.type === "MULTI" ? questionOptions(q.options) : [],
      required: q.required,
      version: q.version,
      answered: answers.has(q.id) ? { value: answers.get(q.id) ?? null } : null,
    })),
    emailTester,
  };
}

/** Ce que le formulaire envoie : pour chaque question, sa version affichée et ses valeurs. */
export type WebSubmission = ReadonlyMap<string, { version: number; values: readonly string[] }>;

export type SubmitResult =
  | ({ status: "completed" } & CompletedMicroTest)
  | { status: "errors"; errors: Record<string, AnswerError> }
  /** Le micro-test a changé depuis l'ouverture de la page : rien n'est enregistré, recharger. */
  | { status: "stale" }
  | { status: "invalid" | "optedOut" | "notSent" | "alreadyCompleted" };

const ANSWERABLE = new Set(["SENT", "IN_PROGRESS"]);

/**
 * Enregistre les réponses de la page web à toutes les questions encore sans réponse, puis termine
 * le micro-test et planifie le suivant. Même schéma que `recordAnswer` du bot : l'assignment est
 * verrouillé (`FOR UPDATE`), donc une réponse Discord simultanée passe avant ou après, jamais en
 * même temps. Tout ou rien : une seule erreur et rien n'est enregistré.
 */
export async function submitWebAnswers(
  token: string,
  secret: string,
  submission: WebSubmission,
  now: Date = new Date(),
): Promise<SubmitResult> {
  const claims = await verifyTesterLink(token, secret, now);
  if (!claims) return { status: "invalid" };
  const { assignmentId, testerId } = claims;

  const result = await getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Assignment" WHERE id = ${assignmentId} FOR UPDATE`;
    // Une requête à la fois : la transaction n'a qu'une connexion (voir recordAnswer du bot).
    const assignment = await tx.assignment.findUnique({
      where: { id: assignmentId },
      select: {
        testerId: true,
        status: true,
        microTestId: true,
        tester: { select: { id: true, status: true, channel: true } },
      },
    });
    if (!assignment || assignment.testerId !== testerId) return { status: "invalid" } as const;
    if (assignment.tester.status === "OPTED_OUT") return { status: "optedOut" } as const;
    if (assignment.status === "SCHEDULED") return { status: "notSent" } as const;
    if (!ANSWERABLE.has(assignment.status)) return { status: "alreadyCompleted" } as const;

    const microTest = await tx.microTest.findUniqueOrThrow({
      where: { id: assignment.microTestId },
      select: { campaignId: true, campaign: { select: { cadenceHours: true, deadline: true } } },
    });
    const questions = activeInOrder(
      await tx.question.findMany({ where: { microTestId: assignment.microTestId } }),
    );
    const answered = new Set(
      (await tx.answer.findMany({ where: { assignmentId }, select: { questionId: true } })).map(
        (a) => a.questionId,
      ),
    );
    const pending = questions.filter((q) => !answered.has(q.id));

    // Une question ajoutée, modifiée ou supprimée depuis l'ouverture de la page : on recharge.
    if (pending.some((q) => submission.get(q.id)?.version !== q.version))
      return { status: "stale" } as const;

    const errors: Record<string, AnswerError> = {};
    const rows: Prisma.AnswerCreateManyInput[] = [];
    for (const question of pending) {
      const values = submission.get(question.id)?.values ?? [];
      const parsed = parseAnswer(question, readWebAnswer(question.type, values));
      if (!parsed.ok) {
        errors[question.id] = parsed.error;
        continue;
      }
      rows.push({
        assignmentId,
        questionId: question.id,
        questionSnapshot: questionSnapshot(question),
        value: parsed.value === null ? Prisma.JsonNull : parsed.value,
        channel: "WEB",
      });
    }
    if (Object.keys(errors).length > 0) return { status: "errors", errors } as const;

    await tx.answer.createMany({ data: rows, skipDuplicates: true });
    // Un testeur inactif qui répond redevient actif (#26) : sinon le suivant ne partirait jamais.
    const testerStatus = statusAfterAnswer(assignment.tester.status);
    if (testerStatus !== assignment.tester.status) {
      await tx.tester.updateMany({
        where: { id: testerId, status: assignment.tester.status },
        data: { status: testerStatus },
      });
    }
    await tx.assignment.update({
      where: { id: assignmentId },
      data: { status: "COMPLETED", completedAt: now, currentQuestionIdx: questions.length },
    });
    const planned = await planNextAssignment(tx, {
      testerId,
      campaignId: microTest.campaignId,
      from: now,
      cadenceHours: microTest.campaign.cadenceHours,
    });
    const nextAt =
      planned && beforeDeadline(microTest.campaign.deadline, planned.scheduledAt)
        ? planned.scheduledAt
        : null;
    return { status: "completed", nextAt, tester: assignment.tester } as const;
  });
  if (result.status !== "completed") return result;
  // Après la transaction : le micro-test suivant doit être visible.
  const { tester, ...completed } = result;
  return {
    ...completed,
    nextStarted: await hasOpenMicroTest(getPrisma(), testerId),
    emailTester: await emailTesterLinks(tester, secret, now),
  };
}
