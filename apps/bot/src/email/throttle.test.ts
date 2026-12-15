import { expect, it } from "vitest";
import { throttleEmails } from "./throttle";

it("espace les emails, et un échec ne bloque pas le suivant", async () => {
  let time = 0;
  const log: string[] = [];
  const throttled = throttleEmails(
    {
      async send({ to }) {
        log.push(`${to}@${time}`);
        if (to === "a") throw new Error("refusé");
      },
    },
    { intervalMs: 250, now: () => time, sleep: async (ms) => void (time += ms) },
  );
  const send = (to: string) => throttled.send({ to, subject: "s", text: "t", idempotencyKey: to });

  const results = await Promise.allSettled([send("a"), send("b"), send("c")]);

  expect(log).toEqual(["a@0", "b@250", "c@500"]);
  expect(results.map((r) => r.status)).toEqual(["rejected", "fulfilled", "fulfilled"]);
});
