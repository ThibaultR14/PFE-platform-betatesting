import { describe, expect, it, vi } from "vitest";
import { resendEmailSender } from "./resend";
import { EmailRejectedError } from "./sender";

const email = {
  to: "alice@example.com",
  subject: "Sujet",
  text: "Bonjour",
  idempotencyKey: "fallback-email/job-1",
};
const config = { apiKey: "re_test", from: "Pipette <bot@pipette.app>" };

function fakeFetch(response: Response) {
  return vi.fn<typeof fetch>(async () => response);
}

describe("resendEmailSender", () => {
  it("envoie l'email à l'API Resend, avec la clé et l'idempotence", async () => {
    const fetchImpl = fakeFetch(new Response(JSON.stringify({ id: "e1" }), { status: 200 }));

    await resendEmailSender(config, fetchImpl).send(email);

    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer re_test",
      "Idempotency-Key": "fallback-email/job-1",
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      from: config.from,
      to: ["alice@example.com"],
      subject: "Sujet",
      text: "Bonjour",
    });
  });

  it("joint la version HTML quand il y en a une", async () => {
    const fetchImpl = fakeFetch(new Response("{}", { status: 200 }));

    await resendEmailSender(config, fetchImpl).send({ ...email, html: "<p>Bonjour</p>" });

    const [, init] = fetchImpl.mock.calls[0] ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({
      text: "Bonjour",
      html: "<p>Bonjour</p>",
    });
  });

  it("clé d'idempotence déjà utilisée avec un autre contenu : l'email est déjà parti", async () => {
    const body = { name: "invalid_idempotent_request", message: "Same key, other payload" };
    const fetchImpl = fakeFetch(new Response(JSON.stringify(body), { status: 409 }));

    await expect(resendEmailSender(config, fetchImpl).send(email)).resolves.toBeUndefined();
  });

  it("même clé déjà en cours d'envoi : erreur ordinaire, pour un nouvel essai", async () => {
    const body = { name: "concurrent_idempotent_requests", message: "In progress" };
    const fetchImpl = fakeFetch(new Response(JSON.stringify(body), { status: 409 }));

    const sending = resendEmailSender(config, fetchImpl).send(email);

    await expect(sending).rejects.toThrow("In progress");
    await expect(sending).rejects.not.toBeInstanceOf(EmailRejectedError);
  });

  it("4xx : EmailRejectedError avec le message de Resend", async () => {
    const fetchImpl = fakeFetch(
      new Response(JSON.stringify({ message: "Invalid `to` field" }), { status: 422 }),
    );

    const sending = resendEmailSender(config, fetchImpl).send(email);

    await expect(sending).rejects.toBeInstanceOf(EmailRejectedError);
    await expect(sending).rejects.toMatchObject({ status: 422, reason: "Invalid `to` field" });
  });

  it.each([429, 500, 503])("%i : erreur ordinaire, pour un nouvel essai", async (status) => {
    const fetchImpl = fakeFetch(new Response("indisponible", { status }));

    const sending = resendEmailSender(config, fetchImpl).send(email);

    await expect(sending).rejects.toThrow(`Resend indisponible (${status})`);
    await expect(sending).rejects.not.toBeInstanceOf(EmailRejectedError);
  });
});
