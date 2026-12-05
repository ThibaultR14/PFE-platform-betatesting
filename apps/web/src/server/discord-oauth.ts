import "server-only";

/*
 * Discord pour le lien d'invitation testeur : OAuth (`identify guilds.join`), puis ajout au
 * serveur commun. Séparé d'Auth.js, qui ne sert qu'aux porteurs. Côté serveur seulement : le jeton
 * du bot et le secret OAuth ne quittent jamais le serveur.
 */

const API = "https://discord.com/api/v10";
export const TESTER_OAUTH_SCOPES = "identify guilds.join";

export interface DiscordUser {
  id: string;
  displayName: string;
}

/** Ce que le flux d'invitation demande à Discord : permet de le simuler dans les tests. */
export interface DiscordApi {
  authorizeUrl(state: string, redirectUri: string): string;
  /** Échange le code OAuth contre un jeton d'accès. */
  exchangeCode(code: string, redirectUri: string): Promise<string>;
  getUser(accessToken: string): Promise<DiscordUser>;
  /** Ajoute l'utilisateur au serveur commun (sans effet s'il y est déjà). */
  addToHub(userId: string, accessToken: string): Promise<void>;
}

export class DiscordApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiscordApiError";
  }
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} manquante : lien d'invitation testeur indisponible.`);
  return value;
}

/** L'API Discord réelle (fetch). */
export class RealDiscordApi implements DiscordApi {
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  authorizeUrl(state: string, redirectUri: string): string {
    const params = new URLSearchParams({
      client_id: required(this.env, "AUTH_DISCORD_ID"),
      response_type: "code",
      redirect_uri: redirectUri,
      scope: TESTER_OAUTH_SCOPES,
      state,
      prompt: "none",
    });
    return `https://discord.com/oauth2/authorize?${params}`;
  }

  async exchangeCode(code: string, redirectUri: string): Promise<string> {
    const response = await fetch(`${API}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: required(this.env, "AUTH_DISCORD_ID"),
        client_secret: required(this.env, "AUTH_DISCORD_SECRET"),
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });
    if (!response.ok) throw new DiscordApiError(`oauth2/token : ${response.status}`);
    const body = (await response.json()) as { access_token?: unknown; scope?: unknown };
    if (typeof body.access_token !== "string")
      throw new DiscordApiError("oauth2/token : pas de jeton");
    return body.access_token;
  }

  async getUser(accessToken: string): Promise<DiscordUser> {
    const response = await fetch(`${API}/users/@me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw new DiscordApiError(`users/@me : ${response.status}`);
    const body = (await response.json()) as {
      id?: unknown;
      username?: unknown;
      global_name?: unknown;
    };
    if (typeof body.id !== "string") throw new DiscordApiError("users/@me : pas d'id");
    const name =
      typeof body.global_name === "string" && body.global_name
        ? body.global_name
        : typeof body.username === "string"
          ? body.username
          : body.id;
    return { id: body.id, displayName: name };
  }

  async addToHub(userId: string, accessToken: string): Promise<void> {
    const guildId = required(this.env, "DISCORD_HUB_GUILD_ID");
    const response = await fetch(`${API}/guilds/${guildId}/members/${userId}`, {
      method: "PUT",
      headers: {
        Authorization: `Bot ${required(this.env, "DISCORD_BOT_TOKEN")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ access_token: accessToken }),
    });
    // 201 : ajouté ; 204 : déjà membre.
    if (response.status !== 201 && response.status !== 204) {
      throw new DiscordApiError(`guilds/members : ${response.status} ${await response.text()}`);
    }
  }
}

/**
 * Discord simulé (`DISCORD_API=fake`) : tests E2E et développement sans application Discord.
 * L'« autorisation » revient directement sur le site avec un code inventé, qui sert aussi d'id.
 */
export class FakeDiscordApi implements DiscordApi {
  authorizeUrl(state: string, redirectUri: string): string {
    const code = `fake${Date.now()}${Math.floor(Math.random() * 1_000_000)}`;
    return `${redirectUri}?${new URLSearchParams({ code, state })}`;
  }

  async exchangeCode(code: string): Promise<string> {
    return `fake-token:${code}`;
  }

  async getUser(accessToken: string): Promise<DiscordUser> {
    const id = accessToken.replace(/^fake-token:/, "");
    return { id, displayName: "Testeur simulé" };
  }

  async addToHub(): Promise<void> {}
}

export function discordApi(env: NodeJS.ProcessEnv = process.env): DiscordApi {
  return env.DISCORD_API === "fake" ? new FakeDiscordApi() : new RealDiscordApi(env);
}

/** Secret du cookie de session d'invitation : celui d'Auth.js. */
export function joinSecret(env: NodeJS.ProcessEnv = process.env): string {
  return required(env, "AUTH_SECRET");
}
