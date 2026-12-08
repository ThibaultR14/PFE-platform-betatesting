import { signTesterLink } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { campaignWith, sendMicroTest } from "./support/data";
import { E2E_TESTER_LINK_SECRET } from "./support/env";
import { expect, test } from "./support/fixtures";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");

test("un lien et un PDF ajoutés au micro-test s'ouvrent depuis la page testeur", async ({
  page,
  owner,
  prisma,
  request,
}) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Inscription"]);
  const mt = microTests[0]!;
  await page.goto(`/app/campaigns/${campaign.id}/corpus/${mt.id}`);
  const section = page.getByTestId("microtest-resources");
  await expect(section.getByText(t("web.resources.empty"))).toBeVisible();

  // Un lien sans http(s) est refusé, la saisie est gardée.
  await section.getByRole("button", { name: t("web.resources.addLink") }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel(t("web.resources.form.url.label")).fill("figma.com/maquette");
  await dialog.getByLabel(t("web.resources.form.label.label")).fill("Maquette");
  await dialog.getByRole("button", { name: t("web.resources.form.submit") }).click();
  await expect(dialog.getByText(t("web.resources.errors.urlInvalid"))).toBeVisible();
  await dialog.getByLabel(t("web.resources.form.url.label")).fill("https://www.figma.com/maquette");
  await dialog.getByRole("button", { name: t("web.resources.form.submit") }).click();
  await expect(dialog).toBeHidden();

  // Un fichier qui n'est pas un PDF ni une image est refusé, même nommé .pdf.
  await section.getByRole("button", { name: t("web.resources.addFile") }).click();
  dialog = page.getByRole("dialog");
  const fileInput = dialog.getByLabel(t("web.resources.form.file.label"));
  await fileInput.setInputFiles({
    name: "faux.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("<html>pas un pdf</html>"),
  });
  await dialog.getByRole("button", { name: t("web.resources.form.submit") }).click();
  await expect(dialog.getByText(t("web.resources.errors.fileType"))).toBeVisible();
  await dialog
    .getByLabel(t("web.resources.form.file.label"))
    .setInputFiles({ name: "guide.pdf", mimeType: "application/pdf", buffer: PDF });
  await dialog.getByRole("button", { name: t("web.resources.form.submit") }).click();
  await expect(dialog).toBeHidden();

  await expect(section.getByTestId("resource-label")).toHaveText(["Maquette", "guide.pdf"]);
  await page.screenshot({ path: "test-results/documents-editor.png", fullPage: true });

  // Le porteur ouvre son fichier.
  const ownerHref = await section
    .getByRole("link", { name: t("web.resources.openLabel", { label: "guide.pdf" }) })
    .getAttribute("href");
  const ownerFile = await page.request.get(ownerHref!);
  expect(ownerFile.status()).toBe(200);
  expect(ownerFile.headers()["content-type"]).toBe("application/pdf");

  // Le corpus rappelle le nombre de documents.
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await expect(page.getByTestId("microtest-documents")).toHaveText(
    t("web.corpus.card.documentsMany", { count: 2 }),
  );

  // Le testeur voit les deux documents et ouvre le PDF, sans session porteur.
  const assignment = await sendMicroTest(prisma, campaign.id, mt.id);
  const token = await signTesterLink(
    { testerId: assignment.testerId, assignmentId: assignment.id },
    E2E_TESTER_LINK_SECRET,
  );
  await page.context().clearCookies();
  await page.goto(`/t/${token}`);
  const documents = page.getByTestId("tester-documents");
  const link = documents.getByRole("link", { name: /Maquette/ });
  await expect(link).toHaveAttribute("href", "https://www.figma.com/maquette");
  await expect(link).toHaveAttribute("target", "_blank");
  const fileLink = documents.getByRole("link", { name: /guide\.pdf/ });
  await expect(fileLink).toContainText("PDF");

  const testerFile = await page.request.get((await fileLink.getAttribute("href"))!);
  expect(testerFile.status()).toBe(200);
  expect(testerFile.headers()["content-type"]).toBe("application/pdf");
  expect(testerFile.headers()["x-content-type-options"]).toBe("nosniff");
  expect(Buffer.from(await testerFile.body()).equals(PDF)).toBe(true);

  // Sans lien signé valide, ni session porteur : rien.
  const resourceId = (await fileLink.getAttribute("href"))!.split("/").pop();
  expect((await page.request.get(`/t/${token}x/documents/${resourceId}`)).status()).toBe(404);
  // `request` n'a pas les cookies du navigateur (contrairement à `page.request`).
  const anonymous = await request.get(ownerHref!, { maxRedirects: 0 });
  expect(anonymous.status()).toBe(307);
});
