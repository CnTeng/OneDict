import type { AiConfig } from "@common/config";
import { t } from "@common/i18n";
import type { AiExplainMode, LookupRequest, TextEntry } from "@common/lookup";
import type { AiExplainOptions, IAiService, IConfigStore } from "@common/services";
import OpenAI from "openai";
import QuickLRU from "quick-lru";
import { explanationPrompt } from "./prompt";
import { REQUEST_TIMEOUT, readExplanation } from "./stream";

const CACHE_TTL_MS = 30 * 60 * 1000;

export class AiService implements IAiService {
  private readonly cache = new QuickLRU<string, TextEntry>({
    maxSize: 100,
    maxAge: CACHE_TTL_MS,
  });

  constructor(
    private readonly config: IConfigStore<AiConfig>,
    private readonly logger?: OpenAI["logger"],
  ) {}

  testConnection(config: AiConfig, signal?: AbortSignal): Promise<void> {
    return this.complete(config, 'Explain the word "hello" in one short sentence.', {
      signal,
    }).then(() => undefined);
  }

  async explain(
    { text, context }: LookupRequest,
    { mode = "language", force = false, signal, onContent }: AiExplainOptions = {},
  ): Promise<TextEntry> {
    const trimmed = text.trim();
    if (!trimmed) throw new Error(t("errors.textRequired"));
    const config = await this.config.get();
    const trimmedContext = context?.context.trim() ?? "";
    const cacheKey = JSON.stringify([
      mode,
      trimmed,
      trimmedContext,
      context?.lang ?? "",
      config.baseUrl,
      config.model,
      config.responseLanguage,
    ]);
    if (!force) {
      const cached = this.cache.get(cacheKey);
      if (cached) return cached;
    }

    const explanation = await this.complete(
      config,
      JSON.stringify({
        text: trimmed,
        context: trimmedContext,
        language: context?.lang,
      }),
      { mode, signal, onContent },
    );
    const entry: TextEntry = { text: trimmed, explanation };
    this.cache.set(cacheKey, entry);
    return entry;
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
