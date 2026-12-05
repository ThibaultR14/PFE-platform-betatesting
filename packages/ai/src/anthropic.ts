import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { costUsd } from "./pricing";
import { AiUnavailableError, type AiProvider, type AiRequest, type AiResult } from "./provider";

/**
 * Fournisseur Claude (API Anthropic). La clé vient de `ANTHROPIC_API_KEY` (côté serveur seulement).
 *
 * On appelle `messages.create` avec le format JSON produit par `zodOutputFormat`, puis on analyse
 * nous-mêmes : `messages.parse()` lève une erreur quand la sortie ne respecte pas le schéma, et
 * l'usage de cet appel (facturé) serait perdu pour `AiUsage`.
 */
export class AnthropicProvider implements AiProvider {
  private readonly client: Anthropic;

  constructor(client: Anthropic = new Anthropic()) {
    this.client = client;
  }

  async generate<T>(request: AiRequest<T>): Promise<AiResult<T>> {
    const format = zodOutputFormat(request.schema);
    let message: Anthropic.Message;
    try {
      message = await this.client.messages.create({
        model: request.model,
        max_tokens: request.maxTokens,
        // Réflexion adaptative (active par défaut sur les modèles actuels) ; effort explicite.
        thinking: { type: "adaptive" },
        output_config: { effort: "medium", format: { type: format.type, schema: format.schema } },
        system: request.system,
        messages: [{ role: "user", content: request.prompt }],
      });
    } catch (error) {
      if (error instanceof Anthropic.APIError) {
        throw new AiUnavailableError(`API Claude : ${error.status ?? "réseau"} ${error.message}`, {
          cause: error,
        });
      }
      throw error;
    }

    const usage = {
      model: message.model,
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
      costUsd: costUsd(request.model, message.usage.input_tokens, message.usage.output_tokens),
    };

    if (message.stop_reason === "refusal") {
      return { status: "refused", detail: message.stop_details?.category ?? "refusal", usage };
    }
    if (message.stop_reason === "max_tokens") {
      return { status: "truncated", detail: `max_tokens (${request.maxTokens})`, usage };
    }
    const text = message.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("");
    try {
      return { status: "ok", output: format.parse(text), usage };
    } catch (error) {
      return {
        status: "invalid",
        detail: error instanceof Error ? error.message : String(error),
        usage,
      };
    }
  }
}
