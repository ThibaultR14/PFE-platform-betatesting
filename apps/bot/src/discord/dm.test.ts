import { DiscordAPIError, RESTJSONErrorCodes } from "discord.js";
import { describe, expect, it } from "vitest";
import { DmUnavailableError } from "../messaging";
import { toDmError, toMessageOptions } from "./dm";

function apiError(code: number): DiscordAPIError {
  return new DiscordAPIError(
    { code, message: "refusé" },
    code,
    403,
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

  it("laisse passer les autres erreurs, pour qu'elles soient réessayées", () => {
    const other = apiError(RESTJSONErrorCodes.MissingAccess);
    expect(toDmError("42", other)).toBe(other);
    const network = new Error("ECONNRESET");
    expect(toDmError("42", network)).toBe(network);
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
