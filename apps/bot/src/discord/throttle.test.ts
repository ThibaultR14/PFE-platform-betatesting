import { describe, expect, it } from "vitest";
import type { DmMessage } from "../messaging";
import { throttleDms } from "./throttle";

const message: DmMessage = { content: "Bonjour", components: [] };

/** Horloge simulée : `sleep` avance le temps au lieu d'attendre. */
function fakeClock() {
  let time = 1_000_000;
  return {
    now: () => time,
    sleep: async (ms: number) => {
      time += ms;
    },
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe("throttleDms", () => {
  it("envoie un message à la fois, espacés d'au moins l'intervalle", async () => {
    const clock = fakeClock();
    const log: { to: string; at: number; event: "start" | "end" }[] = [];
    const throttled = throttleDms(
      {
        async send(to) {
          log.push({ to, at: clock.now(), event: "start" });
          clock.advance(100); // un envoi prend 100 ms
          await Promise.resolve();
          log.push({ to, at: clock.now(), event: "end" });
        },
      },
      { intervalMs: 1_000, now: clock.now, sleep: clock.sleep },
    );

    await Promise.all(["a", "b", "c"].map((to) => throttled.send(to, message)));

    // Jamais deux envois en même temps : chaque début suit la fin du précédent.
    expect(log.map((e) => `${e.event}:${e.to}`)).toEqual([
      "start:a",
      "end:a",
      "start:b",
      "end:b",
      "start:c",
      "end:c",
    ]);
    const starts = log.filter((e) => e.event === "start").map((e) => e.at);
    const [first = 0] = starts;
    expect(starts).toEqual([first, first + 1_000, first + 2_000]);
  });

  it("n'attend pas quand l'intervalle est déjà passé", async () => {
    const clock = fakeClock();
    const starts: number[] = [];
    const throttled = throttleDms(
      { send: async () => void starts.push(clock.now()) },
      { intervalMs: 1_000, now: clock.now, sleep: clock.sleep },
    );

    await throttled.send("a", message);
    clock.advance(5_000);
    await throttled.send("b", message);

    const [first = 0] = starts;
    expect(starts).toEqual([first, first + 5_000]);
  });

  it("rend l'erreur à son appelant sans bloquer les envois suivants", async () => {
    const clock = fakeClock();
    const sent: string[] = [];
    const throttled = throttleDms(
      {
        async send(to) {
          if (to === "a") throw new Error("Discord : 503");
          sent.push(to);
        },
      },
      { intervalMs: 1_000, now: clock.now, sleep: clock.sleep },
    );

    const first = throttled.send("a", message);
    const second = throttled.send("b", message);

    await expect(first).rejects.toThrow("503");
    await expect(second).resolves.toBeUndefined();
    expect(sent).toEqual(["b"]);
  });
});
