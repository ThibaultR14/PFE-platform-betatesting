import { RESOURCE_LIMITS, signTesterLink, type ResourceFileInput } from "@microbeta/core";
import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { addMicroTest, getOwnerCorpus } from "./microtests";
import { upsertOwner } from "./owner";
import { getOwnerMicroTest } from "./questions";
import {
  addFileResource,
  addLinkResource,
  ownerResourceFile,
  removeResource,
  reorderResources,
  testerResourceFile,
} from "./resources";
import { openTesterPage } from "./tester-page";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const SECRET = "secret-de-test-des-liens-testeurs-assez-long";
const ownerIds: string[] = [];
const now = new Date();

const PDF = new Uint8Array([...new TextEncoder().encode("%PDF-1.7\n"), 1, 2, 3]);
const pdfInput: ResourceFileInput = {
  label: "Guide",
  fileName: "guide.pdf",
  mimeType: "application/pdf",
  sizeBytes: PDF.length,
};

async function owner() {
  const user = await upsertOwner({
    discordId: `8${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(user.id);
  return user;
}

async function setup() {
  const user = await owner();
  const campaign = await createCampaign(user.id, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: null,
    deadline: null,
    welcomeMessage: null,
  });
  const add = (title: string) =>
    addMicroTest(user.id, campaign.id, { title, instructions: null, estimatedMinutes: 5 }).then(
      (mt) => mt!,
    );
  return { owner: user, campaign, mt: await add("Inscription"), other: await add("Profil") };
}

/** Un testeur à qui `microTestId` a été envoyé (ou seulement planifié), et son lien signé. */
async function testerLink(
  campaignId: string,
  microTestId: string,
  options: { status?: "SENT" | "SCHEDULED"; optedOut?: boolean } = {},
) {
  const tester = await prisma.tester.create({
    data: {
      campaignId,
      discordUserId: `9${Date.now()}${Math.random()}`,
      displayName: "Bob",
      source: "INVITE_LINK",
      status: options.optedOut ? "OPTED_OUT" : "ACTIVE",
      consentAt: now,
    },
  });
  const status = options.status ?? "SENT";
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId,
      scheduledAt: now,
      status,
      sentAt: status === "SENT" ? now : null,
    },
  });
  return signTesterLink({ testerId: tester.id, assignmentId: assignment.id }, SECRET, now);
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("documents d'un micro-test", () => {
  it("ajoute un lien et un fichier, dans l'ordre, visibles dans l'éditeur, le corpus et la page testeur", async () => {
    const s = await setup();
    const link = await addLinkResource(s.owner.id, s.mt.id, {
      label: "Maquette",
      url: "https://figma.com/file/abc",
    });
    const file = await addFileResource(s.owner.id, s.mt.id, pdfInput, PDF);
    expect(link.status).toBe("added");
    expect(file.status).toBe("added");

    const editor = await getOwnerMicroTest(s.owner.id, s.campaign.id, s.mt.id);
    expect(editor?.resources).toMatchObject([
      { kind: "LINK", label: "Maquette", url: "https://figma.com/file/abc", fileName: null },
      { kind: "FILE", label: "Guide", fileName: "guide.pdf", mimeType: "application/pdf" },
    ]);
    // Le contenu du fichier n'est jamais chargé avec la liste.
    expect(editor?.resources[1]).not.toHaveProperty("file");

    const corpus = await getOwnerCorpus(s.owner.id, s.campaign.id);
    expect(corpus?.active.map((mt) => mt.resourceCount)).toEqual([2, 0]);

    const token = await testerLink(s.campaign.id, s.mt.id);
    const page = await openTesterPage(token, SECRET, now);
    expect(page.status === "open" && page.resources.map((r) => r.label)).toEqual([
      "Maquette",
      "Guide",
    ]);
  });

  it("refuse au-delà de la limite, et sur le micro-test d'un autre porteur ou archivé", async () => {
    const s = await setup();
    for (let i = 0; i < RESOURCE_LIMITS.perMicroTestMax; i++) {
      await addLinkResource(s.owner.id, s.mt.id, { label: `L${i}`, url: "https://a.fr/" });
    }
    expect(await addFileResource(s.owner.id, s.mt.id, pdfInput, PDF)).toEqual({
      status: "tooMany",
    });

    const intruder = await owner();
    expect(
      await addLinkResource(intruder.id, s.other.id, { label: "x", url: "https://a.fr/" }),
    ).toEqual({ status: "notFound" });

    await prisma.microTest.update({ where: { id: s.other.id }, data: { archivedAt: now } });
    expect(
      await addLinkResource(s.owner.id, s.other.id, { label: "x", url: "https://a.fr/" }),
    ).toEqual({ status: "notFound" });
  });

  it("retire et range les documents du porteur seulement", async () => {
    const s = await setup();
    const a = await addLinkResource(s.owner.id, s.mt.id, { label: "A", url: "https://a.fr/" });
    const b = await addFileResource(s.owner.id, s.mt.id, pdfInput, PDF);
    if (a.status !== "added" || b.status !== "added") throw new Error("ajout");

    const intruder = await owner();
    expect(await removeResource(intruder.id, a.id)).toBe(false);
    expect(await reorderResources(intruder.id, s.mt.id, [b.id, a.id])).toBe(false);
    expect(await reorderResources(s.owner.id, s.mt.id, [b.id])).toBe(false);

    expect(await reorderResources(s.owner.id, s.mt.id, [b.id, a.id])).toBe(true);
    const reordered = await getOwnerMicroTest(s.owner.id, s.campaign.id, s.mt.id);
    expect(reordered?.resources.map((r) => r.label)).toEqual(["Guide", "A"]);

    expect(await removeResource(s.owner.id, b.id)).toBe(true);
    expect(await prisma.microTestFile.count({ where: { resourceId: b.id } })).toBe(0);
  });

  it("sert le fichier au porteur de la campagne seulement", async () => {
    const s = await setup();
    const file = await addFileResource(s.owner.id, s.mt.id, pdfInput, PDF);
    const link = await addLinkResource(s.owner.id, s.mt.id, { label: "A", url: "https://a.fr/" });
    if (file.status !== "added" || link.status !== "added") throw new Error("ajout");

    const served = await ownerResourceFile(s.owner.id, s.campaign.id, file.id);
    expect(served).toMatchObject({ fileName: "guide.pdf", mimeType: "application/pdf" });
    expect([...(served?.data ?? [])]).toEqual([...PDF]);

    const intruder = await owner();
    expect(await ownerResourceFile(intruder.id, s.campaign.id, file.id)).toBeNull();
    expect(await ownerResourceFile(s.owner.id, "autre-campagne", file.id)).toBeNull();
    // Un lien n'a pas de fichier.
    expect(await ownerResourceFile(s.owner.id, s.campaign.id, link.id)).toBeNull();
  });

  it("sert le fichier au testeur du lien signé, pour son micro-test seulement", async () => {
    const s = await setup();
    const mine = await addFileResource(s.owner.id, s.mt.id, pdfInput, PDF);
    const elsewhere = await addFileResource(s.owner.id, s.other.id, pdfInput, PDF);
    if (mine.status !== "added" || elsewhere.status !== "added") throw new Error("ajout");

    const token = await testerLink(s.campaign.id, s.mt.id);
    expect(await testerResourceFile(token, SECRET, mine.id, now)).toMatchObject({
      fileName: "guide.pdf",
    });
    expect(await testerResourceFile(token, SECRET, elsewhere.id, now)).toBeNull();
    expect(await testerResourceFile(`${token}x`, SECRET, mine.id, now)).toBeNull();

    const notSent = await testerLink(s.campaign.id, s.mt.id, { status: "SCHEDULED" });
    expect(await testerResourceFile(notSent, SECRET, mine.id, now)).toBeNull();
    const optedOut = await testerLink(s.campaign.id, s.mt.id, { optedOut: true });
    expect(await testerResourceFile(optedOut, SECRET, mine.id, now)).toBeNull();
  });
});
