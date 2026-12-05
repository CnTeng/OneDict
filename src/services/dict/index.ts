import { resolveSupportedLanguages } from "@common/language";
import type { LookupRequest, WordLookupResult, WordLookupTask } from "@common/lookup";
import type { IDictionaryService } from "@common/services";
import QuickLRU from "quick-lru";
import { dictionaryProviders } from "./providers";

const CACHE_TTL_MS = 30 * 60 * 1000;

export class DictionaryService implements IDictionaryService {
  private readonly cache = new QuickLRU<string, WordLookupResult>({
    maxSize: 200,
    maxAge: CACHE_TTL_MS,
  });

  lookup({ text, context }: LookupRequest): WordLookupTask[] {
    const languages = resolveSupportedLanguages(
      text,
      [...new Set(dictionaryProviders.flatMap((provider) => provider.supportedLanguages))],
      context?.lang,
    );

    return dictionaryProviders
      .filter((provider) =>
        provider.supportedLanguages.some((language) => languages.includes(language)),
      )
      .map((provider) => {
        const source = {
          providerId: provider.id,
          providerName: provider.name,
          providerIconUrl: provider.iconUrl,
        };
        const language = provider.supportedLanguages.find((language) =>
          languages.includes(language),
        );
        const cacheKey = `${provider.id}:${language ?? ""}:${text.trim().toLowerCase()}`;
        const cached = this.cache.get(cacheKey);
        if (cached) return { ...source, result: Promise.resolve(cached) };

        const result = Promise.resolve()
          .then(() => provider.lookup(text))
          .then((entry): WordLookupResult => {
            const lookupResult: WordLookupResult = entry
              ? {
                  status: "found",
                  entry: {
                    ...entry,
                    metadata: { ...entry.metadata, ...(language ? { language } : {}) },
                  },
                }
              : { status: "empty" };
            this.cache.set(cacheKey, lookupResult);
            return lookupResult;
          })
          .catch((error: unknown): WordLookupResult => ({
            status: "failed",
            error,
          }));

        return { ...source, result };
      });
  }
}
