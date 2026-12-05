import * as z from "zod";

export const contextSchema = z.object({
  context: z.string(),
  lang: z.string(),
});

export type Context = z.output<typeof contextSchema>;

export const textEntrySchema = z.object({
  text: z.string(),
  explanation: z.string(),
});

export type TextEntry = z.output<typeof textEntrySchema>;

export const exampleSchema = z.object({
  text: z.string(),
  translation: z.string().optional(),
});

export const definitionSchema = z.object({
  partOfSpeech: z.string().optional(),
  text: z.string(),
  examples: z.array(exampleSchema).optional(),
});

export const pronunciationSchema = z.object({
  text: z.string().optional(),
  audioUrl: z.string().optional(),
  type: z.string().optional(),
});

export const metadataSchema = z.looseObject({
  providerId: z.string(),
  providerName: z.string(),
  language: z.string().optional(),
  tags: z.array(z.string()).optional(),
  frequency: z.number().optional(),
});

export const wordEntrySchema = z.object({
  word: z.string(),
  definitions: z.array(definitionSchema),
  pronunciations: z.array(pronunciationSchema),
  metadata: metadataSchema,
});

export type Example = z.output<typeof exampleSchema>;
export type Definition = z.output<typeof definitionSchema>;
export type Pronunciation = z.output<typeof pronunciationSchema>;
export type Metadata = z.output<typeof metadataSchema>;
export type WordEntry = z.output<typeof wordEntrySchema>;

export type AiExplainMode = "language" | "domain";

export const lookupRequestSchema = z.object({
  text: z.string().min(1),
  context: contextSchema.optional(),
});

export type LookupRequest = z.output<typeof lookupRequestSchema>;

export interface WordLookupSource {
  providerId: string;
  providerName: string;
  providerIconUrl: string;
}

export type WordLookupResult =
  | { status: "found"; entry: WordEntry }
  | { status: "empty" }
  | { status: "failed"; error: unknown };

export interface WordLookupTask extends WordLookupSource {
  result: Promise<WordLookupResult>;
}
