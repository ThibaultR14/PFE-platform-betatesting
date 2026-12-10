import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

const DB = { DATABASE_URL: "postgresql://localhost/db" };

describe("loadConfig", () => {
  it("lit la base et les variables Discord", () => {
    const config = loadConfig({
      ...DB,
      DISCORD_BOT_TOKEN: "token",
      DISCORD_APPLICATION_ID: "app",
      DISCORD_HUB_GUILD_ID: "guild",
    });
    expect(config).toEqual({
      databaseUrl: DB.DATABASE_URL,
      discord: { token: "token", applicationId: "app", hubGuildId: "guild" },
      webUrl: null,
      testerLinkSecret: null,
      email: null,
    });
  });

  it("démarre sans Discord si aucune variable Discord n'est renseignée", () => {
    expect(loadConfig(DB)).toEqual({
      databaseUrl: DB.DATABASE_URL,
      discord: null,
      webUrl: null,
      testerLinkSecret: null,
      email: null,
    });
  });

  it("exige DATABASE_URL", () => {
    expect(() => loadConfig({})).toThrow("Variables d'environnement manquantes : DATABASE_URL");
  });

  it("liste les variables Discord manquantes quand une partie seulement est renseignée", () => {
    expect(() => loadConfig({ ...DB, DISCORD_BOT_TOKEN: "token" })).toThrow(
      "Variables d'environnement manquantes : DISCORD_APPLICATION_ID, DISCORD_HUB_GUILD_ID",
    );
  });

  it("lit PUBLIC_WEB_URL sans le / final", () => {
    expect(loadConfig({ ...DB, PUBLIC_WEB_URL: "https://microbeta.app/" }).webUrl).toBe(
      "https://microbeta.app",
    );
  });

  it("refuse une PUBLIC_WEB_URL invalide", () => {
    expect(() => loadConfig({ ...DB, PUBLIC_WEB_URL: "microbeta.app" })).toThrow("PUBLIC_WEB_URL");
    expect(() => loadConfig({ ...DB, PUBLIC_WEB_URL: "ftp://microbeta.app" })).toThrow(
      "PUBLIC_WEB_URL",
    );
  });

  it("lit TESTER_LINK_SECRET, facultative", () => {
    const secret = "s".repeat(32);
    expect(loadConfig({ ...DB, TESTER_LINK_SECRET: secret }).testerLinkSecret).toBe(secret);
    expect(loadConfig({ ...DB, TESTER_LINK_SECRET: "" }).testerLinkSecret).toBeNull();
  });

  it("refuse un TESTER_LINK_SECRET trop court", () => {
    expect(() => loadConfig({ ...DB, TESTER_LINK_SECRET: "court" })).toThrow("TESTER_LINK_SECRET");
  });

  it("lit la config Resend : RESEND_API_KEY et EMAIL_FROM", () => {
    const from = "Pipette <bot@pipette.app>";
    expect(loadConfig({ ...DB, RESEND_API_KEY: "re_123", EMAIL_FROM: from }).email).toEqual({
      apiKey: "re_123",
      from,
    });
  });

  it("sans RESEND_API_KEY, pas d'email, même avec EMAIL_FROM (valeur d'exemple)", () => {
    expect(loadConfig({ ...DB, EMAIL_FROM: "Pipette <bot@example.com>" }).email).toBeNull();
  });

  it("exige EMAIL_FROM avec RESEND_API_KEY", () => {
    expect(() => loadConfig({ ...DB, RESEND_API_KEY: "re_123" })).toThrow("EMAIL_FROM");
  });
});
