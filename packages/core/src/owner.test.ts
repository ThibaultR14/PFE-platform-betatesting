import { describe, expect, it } from "vitest";
import { discordAvatarUrl, ownerFromDiscordProfile } from "./owner";

const ID = "80351110224678912";

describe("ownerFromDiscordProfile", () => {
  it("prend le nom affiché, l'email vérifié et l'avatar", () => {
    expect(
      ownerFromDiscordProfile({
        id: ID,
        username: "lea_dev",
        discriminator: "0",
        global_name: "Léa",
        avatar: "8342729096ea3675442027381ff50dfe",
        email: "lea@example.com",
        verified: true,
      }),
    ).toEqual({
      discordId: ID,
      name: "Léa",
      email: "lea@example.com",
      avatarUrl: `https://cdn.discordapp.com/avatars/${ID}/8342729096ea3675442027381ff50dfe.png?size=128`,
    });
  });

  it("prend le pseudo sans nom affiché (vide ou absent)", () => {
    expect(ownerFromDiscordProfile({ id: ID, username: "lea_dev", global_name: null }).name).toBe(
      "lea_dev",
    );
    expect(ownerFromDiscordProfile({ id: ID, username: "lea_dev", global_name: "  " }).name).toBe(
      "lea_dev",
    );
  });

  it("ignore un email non vérifié ou absent", () => {
    expect(
      ownerFromDiscordProfile({
        id: ID,
        username: "lea",
        email: "lea@example.com",
        verified: false,
      }).email,
    ).toBeNull();
    expect(ownerFromDiscordProfile({ id: ID, username: "lea", verified: true }).email).toBeNull();
  });
});

describe("discordAvatarUrl", () => {
  it("utilise un GIF pour un avatar animé", () => {
    expect(discordAvatarUrl({ id: ID, avatar: "a_abc" })).toBe(
      `https://cdn.discordapp.com/avatars/${ID}/a_abc.gif?size=128`,
    );
  });

  it("calcule l'avatar par défaut à partir de l'id pour un nouveau pseudo", () => {
    // (80351110224678912 >> 22) % 6 = 19157197529 % 6 = 5
    expect(discordAvatarUrl({ id: ID, avatar: null, discriminator: "0" })).toBe(
      "https://cdn.discordapp.com/embed/avatars/5.png",
    );
  });

  it("calcule l'avatar par défaut à partir du discriminator pour un ancien pseudo", () => {
    expect(discordAvatarUrl({ id: ID, avatar: null, discriminator: "1337" })).toBe(
      "https://cdn.discordapp.com/embed/avatars/2.png",
    );
  });
});
