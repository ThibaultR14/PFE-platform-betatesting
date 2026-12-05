import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { costUsd } from "./pricing";
import { AiUnavailableError, type AiProvider, type AiRequest, type AiResult } from "./provider";

/** Fournisseurs gratuits qui exposent une API compatible OpenAI (docs/decisions.md, 2026-12-05). */
export const OPENAI_COMPATIBLE = {
  groq: {
    label: "Groq",
    baseURL: "https://api.groq.com/openai/v1",
    apiKeyEnv: "GROQ_API_KEY",
    defaultModel: "openai/gpt-oss-120b",
    // L'offre gratuite plafonne à 8 000 tokens par minute : on garde de la marge pour l'entrée.
    maxOutputTokens: 6_000,
    reasoningEffort: "medium",
  },
  gemini: {
    label: "Gemini",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    apiKeyEnv: "GEMINI_API_KEY",
    defaultModel: "gemini-3.8-flash",
    maxOutputTokens: 16_000,
    reasoningEffort: "medium",
  },
} as const satisfies Record<string, OpenAiCompatibleConfig>;

export type OpenAiCompatibleName = keyof typeof OPENAI_COMPATIBLE;

export interface OpenAiCompatibleConfig {
  label: string;
  baseURL: string;
  apiKeyEnv: string;
  defaultModel: string;
  /** Plafond de tokens en sortie imposé par l'offre (appliqué à `AiRequest.maxTokens`). */
  maxOutputTokens: number;
  reasoningEffort?: "low" | "medium" | "high";
}

/**
 * Fournisseur pour les API compatibles OpenAI (Groq, Gemini). Sortie JSON imposée par un schéma
 * strict (`response_format: json_schema`), puis analysée par nous avec Zod : comme pour Claude, une
 * sortie hors schéma ne doit pas faire perdre l'usage de l'appel.
 */
export class OpenAiCompatibleProvider implements AiProvider {
  private readonly config: OpenAiCompatibleConfig;
  private client: OpenAI | undefined;

  constructor(config: OpenAiCompatibleConfig, client?: OpenAI) {
    this.config = config;
    this.client = client;
  }

  /** Client créé au premier appel : une clé absente devient une erreur « service indisponible ». */
  private getClient(): OpenAI {
    if (this.client) return this.client;
    const apiKey = process.env[this.config.apiKeyEnv];
    if (!apiKey) throw new AiUnavailableError(`${this.config.apiKeyEnv} n'est pas renseignée.`);
    this.client = new OpenAI({ baseURL: this.config.baseURL, apiKey });
    return this.client;
  }

  async generate<T>(request: AiRequest<T>): Promise<AiResult<T>> {
    const client = this.getClient();
    const format = zodResponseFormat(request.schema, "reponse");
    let completion: OpenAI.Chat.ChatCompletion;
    try {
      completion = await client.chat.completions.create({
        model: request.model,
        max_completion_tokens: Math.min(request.maxTokens, this.config.maxOutputTokens),
        ...(this.config.reasoningEffort ? { reasoning_effort: this.config.reasoningEffort } : {}),
        response_format: { type: format.type, json_schema: format.json_schema },
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.prompt },
        ],
      });
    } catch (error) {
      if (error instanceof OpenAI.APIError) {
        throw new AiUnavailableError(
          `API ${this.config.label} : ${error.status ?? "réseau"} ${error.message}`,
          { cause: error },
        );
      }
      throw error;
    }

    const inputTokens = completion.usage?.prompt_tokens ?? 0;
    const outputTokens = completion.usage?.completion_tokens ?? 0;
    const usage = {
      model: request.model,
      inputTokens,
      outputTokens,
      costUsd: costUsd(request.model, inputTokens, outputTokens),
    };

    const choice = completion.choices[0];
    if (!choice) return { status: "invalid", detail: "aucune réponse", usage };
    if (choice.message.refusal) {
      return { status: "refused", detail: choice.message.refusal, usage };
    }
    if (choice.finish_reason === "content_filter") {
      return { status: "refused", detail: "content_filter", usage };
    }
    if (choice.finish_reason === "length") {
      return { status: "truncated", detail: "max_completion_tokens", usage };
    }

    let json: unknown;
    try {
      json = JSON.parse(choice.message.content ?? "");
    } catch (error) {
      return {
        status: "invalid",
        detail: error instanceof Error ? error.message : String(error),
        usage,
      };
    }
    const parsed = request.schema.safeParse(json);
    return parsed.success
      ? { status: "ok", output: parsed.data, usage }
      : { status: "invalid", detail: parsed.error.message, usage };
  }
}
