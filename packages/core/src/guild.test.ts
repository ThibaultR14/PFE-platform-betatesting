import { describe, expect, it } from "vitest";
import { discordBotInviteUrl, discordChannelUrl } from "./guild";

describe("discordBotInviteUrl", () => {
  it("demande les scopes bot et applications.commands, sans permission", () => {
    const url = new URL(discordBotInviteUrl("123456789012345678"));
    expect(url.origin + url.pathname).toBe("https://discord.com/oauth2/authorize");
    expect(url.searchParams.get("client_id")).toBe("123456789012345678");
    expect(url.searchParams.get("scope")).toBe("bot applications.commands");
    expect(url.searchParams.get("permissions")).toBe("0");
    expect(url.searchParams.has("redirect_uri")).toBe(false);
  });
});

describe("discordChannelUrl", () => {
  it("mène au salon du serveur", () => {
    expect(discordChannelUrl("111", "222")).toBe("https://discord.com/channels/111/222");
  });

  it("encode des ids inattendus plutôt que de casser le chemin", () => {
    expect(discordChannelUrl("1/2", "3?4")).toBe("https://discord.com/channels/1%2F2/3%3F4");
  });
});
