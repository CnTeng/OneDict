import type { AiConfig } from "@common/config";
import { t } from "@common/i18n";
import type { AiExplainMode, LookupRequest, TextEntry } from "@common/lookup";
import type { AiExplainOptions, IAiConfigService, IAiService } from "@common/services";
import OpenAI from "openai";
import { explanationPrompt } from "./prompt";
import { REQUEST_TIMEOUT, readExplanation } from "./stream";

export class AiService implements IAiService {
  constructor(
    private readonly config: IAiConfigService,
    private readonly logger?: OpenAI["logger"],
  ) {}

  testConnection(config: AiConfig, signal?: AbortSignal): Promise<void> {
    return this.complete(config, 'Explain the word "hello" in one short sentence.', {
      signal,
    }).then(() => undefined);
  }

  async explain(
    { text, context }: LookupRequest,
    { mode = "language", signal, onContent }: AiExplainOptions = {},
  ): Promise<TextEntry> {
    const trimmed = text.trim();
    if (!trimmed) throw new Error(t("errors.textRequired"));
    const config = await this.config.get();
    const explanation = await this.complete(
      config,
      JSON.stringify({
        text: trimmed,
        context: context?.context.trim() ?? "",
        language: context?.lang,
      }),
      { mode, signal, onContent },
    );
    return { text: trimmed, explanation };
  }

  async listModels(config: AiConfig, signal?: AbortSignal): Promise<string[]> {
    signal?.throwIfAborted();
    return this.createClient(config)
      .models.list({ signal, timeout: 15_000 })
      .catch((error: unknown) => this.handleError(error, signal, true))
      .then(({ data }) => {
        const models = [...new Set(data.map(({ id }) => id.trim()).filter(Boolean))].sort();
        if (!models.length) throw new Error(t("errors.noModels"));
        return models;
      });
  }

  private createClient(config: AiConfig) {
    return new OpenAI({
      baseURL: config.baseUrl.replace(/\/+$/, ""),
      // The SDK requires a key; omit authentication for keyless local providers.
      apiKey: config.apiKey || "local",
      defaultHeaders: config.apiKey ? undefined : { Authorization: null },
      dangerouslyAllowBrowser: true,
      logger: this.logger,
      timeout: REQUEST_TIMEOUT,
      maxRetries: 0,
      fetchOptions: { redirect: "error", credentials: "omit" },
    });
  }

  private handleError(error: unknown, signal?: AbortSignal, models = false): never {
    if (signal?.aborted || error instanceof OpenAI.APIUserAbortError) throw error;
    if (error instanceof OpenAI.APIConnectionTimeoutError) {
      throw new Error(t("errors.aiTimeout"), { cause: error });
    }
    if (error instanceof OpenAI.APIConnectionError) {
      throw new Error(t("errors.aiConnection"), {
        cause: error,
      });
    }
    if (models && error instanceof OpenAI.APIError && [404, 405, 501].includes(error.status ?? 0)) {
      throw new Error(t("errors.modelsUnavailable"), { cause: error });
    }
    throw error;
  }

  private async complete(
    config: AiConfig,
    input: string,
    {
      mode = "language",
      signal,
      onContent,
    }: { mode?: AiExplainMode; signal?: AbortSignal; onContent?: (content: string) => void } = {},
  ): Promise<string> {
    signal?.throwIfAborted();
    if (!config.model) throw new Error(t("errors.aiModel"));
    const stream = this.createClient(config).chat.completions.stream(
      {
        model: config.model,
        messages: [
          {
            role: "system",
            content: explanationPrompt(config.responseLanguage || "Chinese", mode),
          },
          { role: "user", content: input },
        ],
      },
      { signal },
    );
    return readExplanation(stream, signal, onContent).catch((error: unknown) =>
      this.handleError(error, signal),
    );
  }
}
