import OpenAI from "openai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { FakeProvider } from "./fake";
import { AnthropicProvider } from "./anthropic";
import { generationConfig } from "./index";
import { OPENAI_COMPATIBLE, OpenAiCompatibleProvider } from "./openai-compatible";
import { AiUnavailableError } from "./provider";

const Schema = z.object({ answer: z.string() });

/** Client OpenAI branché sur une fausse API (aucun appel réseau, aucune nouvelle tentative). */
function clientReturning(status: number, body: unknown) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const client = new OpenAI({
    apiKey: "gsk-test",
    baseURL: OPENAI_COMPATIBLE.groq.baseURL,
    maxRetries: 0,
    fetch: async (url, init) => {
      calls.push({
        url: String(url),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    },
  });
  return { provider: new OpenAiCompatibleProvider(OPENAI_COMPATIBLE.groq, client), calls };
}

function completion(
  content: string | null,
  finish_reason = "stop",
  message: Record<string, unknown> = {},
) {
  return {
    id: "chatcmpl-test",
    object: "chat.completion",
    created: 0,
    model: "openai/gpt-oss-120b",
    choices: [
      {
        index: 0,
        finish_reason,
        message: { role: "assistant", content, refusal: null, ...message },
      },
    ],
    usage: { prompt_tokens: 1000, completion_tokens: 2000, total_tokens: 3000 },
  };
}

const REQUEST = {
  model: "openai/gpt-oss-120b",
  system: "Système",
  prompt: "Demande",
  schema: Schema,
  maxTokens: 16_000,
};

const USAGE = { model: "openai/gpt-oss-120b", inputTokens: 1000, outputTokens: 2000, costUsd: 0 };

describe("OpenAiCompatibleProvider", () => {
  it("demande un JSON au schéma strict, plafonne la sortie et lit la réponse", async () => {
    const { provider, calls } = clientReturning(200, completion('{"answer":"42"}'));
    const result = await provider.generate(REQUEST);

    expect(result).toEqual({ status: "ok", output: { answer: "42" }, usage: USAGE });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://api.groq.com/openai/v1/chat/completions");
    const body = calls[0]!.body;
    expect(body).toMatchObject({
      model: "openai/gpt-oss-120b",
      max_completion_tokens: OPENAI_COMPATIBLE.groq.maxOutputTokens,
      reasoning_effort: "medium",
      messages: [
        { role: "system", content: "Système" },
        { role: "user", content: "Demande" },
      ],
      response_format: { type: "json_schema", json_schema: { name: "reponse", strict: true } },
    });
    const format = body.response_format as { json_schema: { schema: Record<string, unknown> } };
    expect(format.json_schema.schema).toMatchObject({
      type: "object",
      required: ["answer"],
      additionalProperties: false,
    });
  });

  it("une sortie hors schéma ou illisible est « invalid », usage conservé", async () => {
    const offSchema = await clientReturning(200, completion('{"answer":42}')).provider.generate(
      REQUEST,
    );
    expect(offSchema).toMatchObject({ status: "invalid", usage: USAGE });

    const broken = await clientReturning(200, completion("{pas du json")).provider.generate(
      REQUEST,
    );
    expect(broken).toMatchObject({ status: "invalid", usage: USAGE });
  });

  it("réponse coupée → truncated ; refus → refused", async () => {
    const cut = await clientReturning(200, completion('{"ans', "length")).provider.generate(
      REQUEST,
    );
    expect(cut).toMatchObject({ status: "truncated", usage: USAGE });

    const refused = await clientReturning(
      200,
      completion(null, "stop", { refusal: "Je ne peux pas." }),
    ).provider.generate(REQUEST);
    expect(refused).toMatchObject({ status: "refused", detail: "Je ne peux pas.", usage: USAGE });

    const filtered = await clientReturning(
      200,
      completion(null, "content_filter"),
    ).provider.generate(REQUEST);
    expect(filtered).toMatchObject({ status: "refused", usage: USAGE });
  });

  it("erreur de l'API (quota, clé) → AiUnavailableError", async () => {
    const { provider } = clientReturning(429, {
      error: { message: "Rate limit reached", type: "tokens" },
    });
    await expect(provider.generate(REQUEST)).rejects.toThrow(AiUnavailableError);
    await expect(provider.generate(REQUEST)).rejects.toThrow(/API Groq : 429/);
  });

  describe("sans client fourni", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("clé absente → AiUnavailableError, sans appel réseau", async () => {
      vi.stubEnv("GROQ_API_KEY", "");
      const provider = new OpenAiCompatibleProvider(OPENAI_COMPATIBLE.groq);
      await expect(provider.generate(REQUEST)).rejects.toThrow(/GROQ_API_KEY/);
    });
  });
});

describe("generationConfig", () => {
  it("Groq par défaut, avec son modèle gratuit", () => {
    const config = generationConfig({});
    expect(config.provider).toBeInstanceOf(OpenAiCompatibleProvider);
    expect(config.model).toBe("openai/gpt-oss-120b");
  });

  it("choisit le fournisseur et le modèle d'après AI_PROVIDER et AI_GENERATE_MODEL", () => {
    expect(generationConfig({ AI_PROVIDER: "gemini" }).model).toBe("gemini-3.8-flash");
    expect(
      generationConfig({ AI_PROVIDER: "gemini", AI_GENERATE_MODEL: "gemini-3.5-flash-lite" }).model,
    ).toBe("gemini-3.5-flash-lite");

    const anthropic = generationConfig({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "x" });
    expect(anthropic.provider).toBeInstanceOf(AnthropicProvider);
    expect(anthropic.model).toBe("claude-haiku-5-5");

    const fake = generationConfig({ AI_PROVIDER: "fake" });
    expect(fake.provider).toBeInstanceOf(FakeProvider);
    expect(fake.model).toBe("fake");
  });

  it("refuse un fournisseur inconnu ou un modèle sans prix", () => {
    expect(() => generationConfig({ AI_PROVIDER: "openai" })).toThrow(/AI_PROVIDER=openai/);
    expect(() => generationConfig({ AI_GENERATE_MODEL: "llama-9" })).toThrow(/prix inconnu/);
  });
});
