import "server-only";
import { answerExportRows, exportFileName, toCsv, type ExportLabels } from "@microbeta/core";
import { getPrisma } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { formatSortableDateTime } from "../lib/format";

/*
 * Export CSV de toutes les réponses d'une campagne (onglet Réponses). Le porteur ne peut exporter
 * que ses campagnes. L'email des testeurs n'est jamais exporté.
 */

function exportLabels(): ExportLabels {
  const h = (
    key:
      | "tester"
      | "microTest"
      | "question"
      | "type"
      | "version"
      | "answer"
      | "skipped"
      | "channel"
      | "date",
  ) => t(`web.results.export.headers.${key}`);
  return {
    headers: [
      h("tester"),
      h("microTest"),
      h("question"),
      h("type"),
      h("version"),
      h("answer"),
      h("skipped"),
      h("channel"),
      h("date"),
    ],
    types: {
      TEXT: t("web.questionTypes.TEXT"),
      RATING: t("web.questionTypes.RATING"),
      SINGLE: t("web.questionTypes.SINGLE"),
      MULTI: t("web.questionTypes.MULTI"),
      YESNO: t("web.questionTypes.YESNO"),
    },
    yes: t("web.results.yes"),
    no: t("web.results.no"),
    skippedYes: t("web.results.export.skippedYes"),
    channels: {
      DISCORD: t("web.results.export.channels.DISCORD"),
      WEB: t("web.results.export.channels.WEB"),
    },
    formatDate: formatSortableDateTime,
  };
}

/** Le fichier CSV et son nom, ou `null` si la campagne n'est pas au porteur. */
export async function exportCampaignAnswers(ownerId: string, campaignId: string, now = new Date()) {
  const prisma = getPrisma();
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, ownerId },
    select: { name: true },
  });
  if (!campaign) return null;

  const answers = await prisma.answer.findMany({
    where: { assignment: { tester: { campaignId } } },
    select: {
      value: true,
      questionSnapshot: true,
      channel: true,
      createdAt: true,
      question: {
        select: { position: true, microTest: { select: { position: true, title: true } } },
      },
      assignment: { select: { tester: { select: { displayName: true } } } },
    },
  });

  const rows = answerExportRows(
    answers.map((a) => ({
      testerName: a.assignment.tester.displayName,
      microTestPosition: a.question.microTest.position,
      microTestTitle: a.question.microTest.title,
      questionPosition: a.question.position,
      questionSnapshot: a.questionSnapshot,
      value: a.value,
      channel: a.channel,
      createdAt: a.createdAt,
    })),
    exportLabels(),
  );
  return {
    csv: toCsv(rows),
    fileName: exportFileName(campaign.name, formatSortableDateTime(now).slice(0, 10)),
    rowCount: rows.length - 1,
  };
}
