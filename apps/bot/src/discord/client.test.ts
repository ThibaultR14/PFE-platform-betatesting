import { describe, expect, it } from "vitest";
import { RATE_LIMIT_WAIT_MAX_MS, rejectLongRateLimit } from "./client";

describe("rejectLongRateLimit", () => {
  it("laisse discord.js attendre une limite de débit courte", () => {
    expect(rejectLongRateLimit({ retryAfter: 2_000 })).toBe(false);
    expect(rejectLongRateLimit({ retryAfter: RATE_LIMIT_WAIT_MAX_MS })).toBe(false);
  });

  it("lève une erreur au-delà, pour que pg-boss réessaie la tâche plus tard", () => {
    expect(rejectLongRateLimit({ retryAfter: RATE_LIMIT_WAIT_MAX_MS + 1 })).toBe(true);
  });
});
