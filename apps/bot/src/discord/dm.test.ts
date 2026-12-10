import { DiscordAPIError, HTTPError, RateLimitError, RESTJSONErrorCodes } from "discord.js";
import { describe, expect, it } from "vitest";
import { DmRejectedError, DmUnavailableError } from "../messaging";
import { toDmError, toMessageOptions } from "./dm";

function apiError(code: number, status = 403): DiscordAPIError {
  return new DiscordAPIError(
    { code, message: "refusé" },
    code,
    status,
    "POST",
    "/channels/1/messages",
    {},
  );
}

describe("toDmError", () => {
  it.each([
    RESTJSONErrorCodes.CannotSendMessagesToThisUser,
    RESTJSONErrorCodes.CannotSendMessagesToThisUserDueToHavingNoMutualGuilds,
    RESTJSONErrorCodes.UnknownUser,
  ])("traduit le code %i en DmUnavailableError", (code) => {
    const error = toDmError("42", apiError(code));
    expect(error).toBeInstanceOf(DmUnavailableError);
    expect((error as DmUnavailableError).discordUserId).toBe("42");
  });

  it.each([
    [RESTJSONErrorCodes.MissingAccess, 403],
    [RESTJSONErrorCodes.InvalidFormBodyOrContentType, 400],
  ])("traduit un autre refus de Discord (%i, HTTP %i) en DmRejectedError", (code, status) => {
    const original = apiError(code, status);
    const error = toDmError("42", original);
    expect(error).toBeInstanceOf(DmRejectedError);
    expect((error as DmRejectedError).cause).toBe(original);
  });

  it("laisse passer les erreurs passagères, pour qu'elles soient réessayées", () => {
    const rateLimit = new RateLimitError({
      global: false,
      hash: "h",
      limit: 5,
      majorParameter: "1",
      method: "POST",
      retryAfter: 30_000,
      route: "/channels/:id/messages",
      scope: "user",
      sublimitTimeout: 0,
      timeToReset: 30_000,
      url: "https://discord.com/api/v10/channels/1/messages",
    });
    const tooMany = apiError(0, 429);
    const server = new HTTPError(503, "Service Unavailable", "POST", "/channels/1/messages", {});
    const network = new Error("ECONNRESET");
    for (const error of [rateLimit, tooMany, server, network]) {
      expect(toDmError("42", error)).toBe(error);
    }
  });
});

describe("toMessageOptions", () => {
  it("passe les fichiers en pièces jointes discord.js", () => {
    const options = toMessageOptions({
      content: "Bonjour",
      components: [],
      files: [{ name: "guide.pdf", data: new Uint8Array([37, 80, 68, 70]) }],
    });
    expect(options.content).toBe("Bonjour");
    expect(options.files).toEqual([{ name: "guide.pdf", attachment: Buffer.from("%PDF") }]);
  });

  it("sans fichier, pas de champ files", () => {
    expect(toMessageOptions({ content: "Bonjour", components: [] })).toEqual({
      content: "Bonjour",
      components: [],
    });
  });
});
