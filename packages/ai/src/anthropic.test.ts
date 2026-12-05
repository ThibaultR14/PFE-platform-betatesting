import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AnthropicProvider } from "./anthropic";
import { costUsd } from "./pricing";
import { AiUnavailableError } from "./provider";

const Schema = z.object({ answer: z.string() });

/** Client Anthropic branché sur une fausse API (aucun appel réseau, aucune nouvelle tentative). */
function clientReturning(status: number, body: unknown) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const client = new Anthropic({
    apiKey: "sk-ant-test",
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
  return { provider: new AnthropicProvider(client), calls };
}

function message(text: string, stop_reason = "end_turn", extra: Record<string, unknown> = {}) {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content: [{ type: "text", text }],
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 1000, output_tokens: 2000 },
    ...extra,
  };
}

const REQUEST = {
  model: "claude-haiku-5-5",
  system: "Système",
  prompt: "Demande",
  schema: Schema,
  maxTokens: 16_000,
};

describe("AnthropicProvider", () => {
  it("envoie une demande de sortie structurée et lit le JSON", async () => {
    const { provider, calls } = clientReturning(200, message('{"answer":"42"}'));
    const result = await provider.generate(REQUEST);

    expect(result).toEqual({
      status: "ok",
      output: { answer: "42" },
      usage: {
        model: "claude-haiku-5-5",
        inputTokens: 1000,
        outputTokens: 2000,
        costUsd: costUsd("claude-haiku-5-5", 1000, 2000),
      },
    });
    const body = calls[0]?.body;
    expect(body).toMatchObject({
      model: "claude-haiku-5-5",
      max_tokens: 16_000,
      system: "Système",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema" } },
      messages: [{ role: "user", content: "Demande" }],
    });
  });

  it("une sortie hors schéma est « invalid », avec l'usage de l'appel", async () => {
    const { provider } = clientReturning(200, message('{"autre":1}'));
    const result = await provider.generate(REQUEST);
    expect(result).toMatchObject({
      status: "invalid",
      usage: { inputTokens: 1000, outputTokens: 2000 },
    });
  });

  it("une réponse coupée est « truncated », un refus « refused »", async () => {
    const truncated = clientReturning(200, message('{"answer":', "max_tokens"));
    expect((await truncated.provider.generate(REQUEST)).status).toBe("truncated");

    const refused = clientReturning(
      200,
      message("", "refusal", {
        stop_details: { type: "refusal", category: "cyber", explanation: null },
      }),
    );
    expect(await refused.provider.generate(REQUEST)).toMatchObject({
      status: "refused",
      detail: "cyber",
    });
  });

  it("une erreur de l'API lève AiUnavailableError", async () => {
    const { provider } = clientReturning(529, {
      type: "error",
      error: { type: "overloaded_error", message: "Overloaded" },
    });
    await expect(provider.generate(REQUEST)).rejects.toBeInstanceOf(AiUnavailableError);
  });
});

describe("costUsd", () => {
  it("applique le prix du modèle, et celui du long contexte pour Haiku 5.5", () => {
    // 100 000 tokens d'entrée : encore le tarif normal. Au-delà : tarif long contexte.
    expect(costUsd("claude-haiku-5-5", 100_000, 1_000_000)).toBeCloseTo(0.01 + 0.5);
    expect(costUsd("claude-haiku-5-5", 200_000, 1_000_000)).toBeCloseTo(0.1 + 2.5);
    expect(costUsd("claude-sonnet-5-5", 3_000, 10_000)).toBeCloseTo(0.106);
  });

  it("refuse un modèle sans prix connu", () => {
    expect(() => costUsd("modele-inconnu", 1, 1)).toThrow(/Prix inconnu/);
  });
});
