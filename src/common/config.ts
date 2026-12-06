import * as z from "zod";
import { t } from "./i18n";

export const ankiBackendSchema = z.enum(["ankiConnect", "ankiBridge"]);

export type AnkiBackend = z.output<typeof ankiBackendSchema>;

export const ankiConfigSchema = z
  .object({
    backend: ankiBackendSchema.default("ankiConnect"),
    connectUrl: z.string().trim().default("http://127.0.0.1:8765"),
    bridgeUrl: z.string().trim().default("http://127.0.0.1:8766"),
    bridgeToken: z.string().trim().default(""),
    deck: z.string().default("Default"),
  })
  .prefault({});

export type AnkiConfig = z.output<typeof ankiConfigSchema>;

export const aiConfigSchema = z
  .object({
    baseUrl: z
      .url({ protocol: /^https?$/, abort: true, error: () => t("errors.apiUrl") })
      .refine(
        (value) => {
          const url = new URL(value);
          return !url.username && !url.password && !url.search && !url.hash;
        },
        { error: () => t("errors.apiUrl") },
      )
      .default("https://api.openai.com/v1"),
    model: z.string().trim().default(""),
    apiKey: z.string().trim().default(""),
    responseLanguage: z.string().trim().default("Chinese"),
  })
  .prefault({});

export type AiConfig = z.output<typeof aiConfigSchema>;

export const configBackupSchema = z.strictObject({
  ai: aiConfigSchema.unwrap(),
  anki: ankiConfigSchema.unwrap(),
});

export type ConfigBackup = z.output<typeof configBackupSchema>;
