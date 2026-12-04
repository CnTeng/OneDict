import type { WordEntry } from "@common/lookup";
import type { IDictionaryProvider } from "@common/services";
import ky, { type Options, type StandardSchemaV1 } from "ky";

function stripInlineHandlers(html: string): string {
  return html.replace(/<([a-z][a-z0-9-]*)(\s[^<>]*?)?>/gi, (tag) =>
    tag.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, ""),
  );
}

export abstract class DictionaryProvider implements IDictionaryProvider {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly iconUrl: string;
  abstract readonly supportedLanguages: readonly string[];

  abstract lookup(word: string): Promise<WordEntry | null>;

  protected fetchDocument(url: string, options?: Options): Promise<Document> {
    return ky
      .get(url, options)
      .text()
      .then((html) => new DOMParser().parseFromString(stripInlineHandlers(html), "text/html"));
  }

  protected fetchJson<Schema extends StandardSchemaV1>(
    schema: Schema,
    url: string,
    options?: Options,
  ) {
    return ky.get(url, options).json(schema);
  }

  protected normalizeText(text?: string | null): string {
    return text?.replace(/\s+/g, " ").trim() ?? "";
  }
}
