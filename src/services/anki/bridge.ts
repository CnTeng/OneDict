import type { AnkiCardAssets, AnkiModel, AnkiNote, WordMemory } from "@common/anki";
import { type ServerConfig, type SyncedConfig, syncedConfigSchema } from "@common/config";
import { t } from "@common/i18n";
import ky, { HTTPError, type Options, isNetworkError, isTimeoutError } from "ky";
import * as z from "zod";
import { createTextModel, createWordModel } from "./builtin";

const bridgeErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

const decksResponseSchema = z.object({
  decks: z.array(z.object({ id: z.number(), name: z.string() })),
});

const notetypesResponseSchema = z.object({
  notetypes: z.array(z.object({ id: z.number(), name: z.string(), fields: z.array(z.string()) })),
});

const notetypeFieldSchema = z.looseObject({
  name: z.string(),
  ord: z.number().nullable().optional(),
});

const notetypeTemplateSchema = z.looseObject({
  name: z.string(),
  qfmt: z.string(),
  afmt: z.string(),
  ord: z.number().nullable().optional(),
});

const notetypeSchema = z.looseObject({
  id: z.number().optional(),
  name: z.string(),
  css: z.string(),
  flds: z.array(notetypeFieldSchema),
  tmpls: z.array(notetypeTemplateSchema),
});

const mediaResponseSchema = z.object({ filename: z.string() });
const noteResponseSchema = z.object({ id: z.number() });
const memoryNoteSchema = z.object({
  note_id: z.number(),
  state: z.enum(["new", "learning", "relearning", "young", "mature", "suspended"]),
  interval_days: z.number(),
  reps: z.number(),
  lapses: z.number(),
  definition_text: z.string().nullable().optional(),
  has_context_field: z.boolean(),
  context: z.string().nullable().optional(),
});
const memoryResponseSchema = z.object({
  found: z.boolean(),
  notes: z.array(memoryNoteSchema),
});
const settingsResponseSchema = z.object({
  settings: syncedConfigSchema.nullable(),
  updated_at: z.number(),
});
const connectStartResponseSchema = z.object({
  id: z.string(),
  poll_secret: z.string(),
  verification_url: z.string(),
  expires_in: z.number(),
});
const connectPollResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("pending") }),
  z.object({ status: z.literal("approved"), email: z.string(), token: z.string() }),
  z.object({ status: z.literal("expired") }),
]);

export type BridgeConnectStart = z.output<typeof connectStartResponseSchema>;
export type BridgeConnectPoll = z.output<typeof connectPollResponseSchema>;

type BridgeNotetype = z.output<typeof notetypeSchema>;

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function normalizeBridgeUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) throw new Error(t("errors.ankiBridgeUrl"));
  return trimmed;
}

function createBridgeClient(config: ServerConfig, signal?: AbortSignal) {
  const baseUrl = normalizeBridgeUrl(config.url);
  const token = config.token.trim();
  if (!token) throw new Error(t("errors.ankiBridgeToken"));

  const client = ky.create({
    prefix: baseUrl,
    headers: { Authorization: `Bearer ${token}` },
    signal,
    retry: 0,
  });

  const handleError = async (error: unknown): Promise<never> => {
    if (isNetworkError(error) || isTimeoutError(error)) {
      throw new Error(t("errors.ankiBridgeConnection"), { cause: error });
    }
    if (error instanceof HTTPError) {
      const parsed = bridgeErrorSchema.safeParse(await error.response.json().catch(() => null));
      const code = parsed.success ? parsed.data.error.code : undefined;
      if (error.response.status === 401 || code === "unauthorized") {
        throw new Error(t("errors.ankiBridgeAuth"), { cause: error });
      }
      if (code === "sync_in_progress") {
        throw new Error(t("errors.ankiBridgeSyncing"), { cause: error });
      }
      if (parsed.success) {
        throw new Error(parsed.data.error.message, { cause: error });
      }
    }
    throw error;
  };

  return <S extends z.ZodType>(
    path: string,
    schema: S,
    options?: Options,
  ): Promise<z.output<S>> => {
    signal?.throwIfAborted();
    return client(path, options)
      .json()
      .then((data) => z.parse(schema, data))
      .catch(handleError);
  };
}

function buildNotetypeDraft(
  base: BridgeNotetype,
  model: AnkiModel,
  preserveOrds: boolean,
): BridgeNotetype {
  const existingFields = new Map(base.flds.map((field) => [field.name, field]));
  const existingTemplates = new Map(base.tmpls.map((tmpl) => [tmpl.name, tmpl]));
  const fieldProto = base.flds[0] ?? { name: "" };
  const tmplProto = base.tmpls[0] ?? { name: "", qfmt: "", afmt: "" };

  return {
    ...base,
    name: model.modelName,
    css: model.css,
    flds: model.inOrderFields.map((name) => {
      const existing = preserveOrds ? existingFields.get(name) : undefined;
      return existing ? { ...existing, name } : { ...fieldProto, name, ord: null };
    }),
    tmpls: model.cardTemplates.map(({ Name, Front, Back }) => {
      const existing = preserveOrds ? existingTemplates.get(Name) : undefined;
      return existing
        ? { ...existing, name: Name, qfmt: Front, afmt: Back }
        : { ...tmplProto, name: Name, qfmt: Front, afmt: Back, ord: null };
    }),
  };
}

async function postBridgePublic<S extends z.ZodType>(
  bridgeUrl: string,
  path: string,
  json: unknown,
  schema: S,
  signal?: AbortSignal,
): Promise<z.output<S>> {
  const baseUrl = normalizeBridgeUrl(bridgeUrl);
  try {
    const data = await ky.post(`${baseUrl}/${path}`, { json, signal, retry: 0 }).json();
    return z.parse(schema, data);
  } catch (error) {
    if (isNetworkError(error) || isTimeoutError(error)) {
      throw new Error(t("errors.ankiBridgeConnection"), { cause: error });
    }
    if (error instanceof HTTPError) {
      const parsed = bridgeErrorSchema.safeParse(await error.response.json().catch(() => null));
      if (parsed.success) throw new Error(parsed.data.error.message, { cause: error });
    }
    throw error;
  }
}

export function bridgeStartConnect(
  bridgeUrl: string,
  clientName: string,
  signal?: AbortSignal,
): Promise<BridgeConnectStart> {
  return postBridgePublic(
    bridgeUrl,
    "v1/auth/connect/start",
    { client_name: clientName },
    connectStartResponseSchema,
    signal,
  );
}

export function bridgePollConnect(
  bridgeUrl: string,
  id: string,
  pollSecret: string,
  signal?: AbortSignal,
): Promise<BridgeConnectPoll> {
  return postBridgePublic(
    bridgeUrl,
    "v1/auth/connect/poll",
    { id, poll_secret: pollSecret },
    connectPollResponseSchema,
    signal,
  );
}

export async function bridgeGetSettings(
  config: ServerConfig,
  signal?: AbortSignal,
): Promise<{ settings: SyncedConfig | null; updatedAt: number } | null> {
  if (!config.url.trim() || !config.token.trim()) return null;
  const request = createBridgeClient(config, signal);
  const res = await request("v1/settings", settingsResponseSchema);
  return { settings: res.settings, updatedAt: res.updated_at };
}

export async function bridgePutSettings(
  config: ServerConfig,
  settings: SyncedConfig,
  signal?: AbortSignal,
): Promise<number> {
  if (!config.url.trim() || !config.token.trim()) return 0;
  const request = createBridgeClient(config, signal);
  const res = await request("v1/settings", settingsResponseSchema, {
    method: "put",
    json: { settings },
  });
  return res.updated_at;
}

export async function bridgeGetDecks(
  config: ServerConfig,
  signal?: AbortSignal,
): Promise<string[]> {
  const request = createBridgeClient(config, signal);
  const { decks } = await request("v1/decks", decksResponseSchema);
  return decks.map((deck) => deck.name);
}

export async function bridgeGetWordMemory(
  config: ServerConfig,
  word: string,
  signal?: AbortSignal,
): Promise<WordMemory[]> {
  const trimmed = word.trim();
  if (!trimmed || !config.url.trim() || !config.token.trim()) return [];
  const request = createBridgeClient(config, signal);
  const res = await request(`v1/memory?word=${encodeURIComponent(trimmed)}`, memoryResponseSchema);
  if (!res.found) return [];
  return res.notes.map((item) => ({
    noteId: item.note_id,
    state: item.state,
    intervalDays: item.interval_days,
    reps: item.reps,
    lapses: item.lapses,
    definitionText: item.definition_text ?? undefined,
    hasContextField: item.has_context_field,
    context: item.context ?? undefined,
  }));
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function extractNoteDefinitionText(raw?: string): string {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw) as { text?: unknown };
    if (typeof parsed.text === "string") return normalizeText(parsed.text);
  } catch {
    // Plain text fallback
  }
  return normalizeText(raw);
}

export async function bridgeSyncModels(
  config: ServerConfig,
  assets: AnkiCardAssets,
  signal?: AbortSignal,
): Promise<void> {
  const request = createBridgeClient(config, signal);
  await request(
    `v1/media?filename=${encodeURIComponent(assets.script.filename)}`,
    mediaResponseSchema,
    {
      method: "post",
      body: base64ToBytes(assets.script.data),
    },
  );

  const { notetypes } = await request("v1/notetypes", notetypesResponseSchema);
  const byName = new Map(notetypes.map((item) => [item.name, item]));
  const templateBase = notetypes.find((item) => item.name === "Basic") ?? notetypes[0];
  let cachedBase: BridgeNotetype | undefined;

  for (const model of [createWordModel(assets), createTextModel(assets)]) {
    const existing = byName.get(model.modelName);
    if (existing) {
      const current = await request(`v1/notetypes/${existing.id}`, notetypeSchema);
      await request(`v1/notetypes/${existing.id}`, notetypeSchema, {
        method: "put",
        json: buildNotetypeDraft(current, model, true),
      });
      continue;
    }
    if (!templateBase) throw new Error(t("errors.ankiBridgeNoBaseModel"));
    cachedBase ??= await request(`v1/notetypes/${templateBase.id}`, notetypeSchema);
    await request("v1/notetypes", notetypeSchema, {
      method: "post",
      json: buildNotetypeDraft(cachedBase, model, false),
    });
  }
}

export async function bridgeCreateNote(
  config: ServerConfig,
  note: AnkiNote,
  model: AnkiModel,
  marker: string,
  signal?: AbortSignal,
): Promise<void> {
  const request = createBridgeClient(config, signal);

  // Seamless dedup + context append: if a card with the exact same word & definition
  // already exists, silently append the new context sentence instead of creating a duplicate.
  const word = note.fields.word?.trim();
  const incomingDef = extractNoteDefinitionText(note.fields.definition);
  if (word && incomingDef) {
    const existingNotes = await bridgeGetWordMemory(config, word, signal).catch(() => []);
    const matched = existingNotes.find(
      (item) => item.definitionText && normalizeText(item.definitionText) === incomingDef,
    );
    if (matched) {
      const addition = (note.fields.context ?? "").trim();
      const base = (matched.context ?? "").trim();
      if (matched.hasContextField && addition && !base.includes(addition)) {
        const merged = base ? `${base}\n\n${addition}` : addition;
        await request(`v1/notes/${matched.noteId}`, noteResponseSchema, {
          method: "patch",
          json: { fields: { context: merged } },
        });
      }
      return;
    }
  }

  const [{ decks }, { notetypes }] = await Promise.all([
    request("v1/decks", decksResponseSchema),
    request("v1/notetypes", notetypesResponseSchema),
  ]);

  const deck = decks.find((item) => item.name === note.deckName);
  if (!deck) throw new Error(t("errors.ankiDeck"));

  const summary = notetypes.find((item) => item.name === model.modelName);
  if (!summary) throw new Error(t("anki.templateOutdated", { model: model.modelName }));

  const detail = await request(`v1/notetypes/${summary.id}`, notetypeSchema);
  const fieldNames = new Set(detail.flds.map((field) => field.name));
  if (!model.inOrderFields.every((field) => fieldNames.has(field))) {
    throw new Error(t("anki.missingFields", { model: model.modelName }));
  }
  if (!detail.css.includes(marker)) {
    throw new Error(t("anki.templateOutdated", { model: model.modelName }));
  }
  const templateNames = new Set(detail.tmpls.map((tmpl) => tmpl.name));
  if (!model.cardTemplates.every(({ Name }) => templateNames.has(Name))) {
    throw new Error(t("anki.cardTypesOutdated", { model: model.modelName }));
  }

  const fields: Record<string, string> = Object.fromEntries(
    model.inOrderFields.map((field) => [field, note.fields[field] ?? ""]),
  );

  if (note.audio?.length) {
    const uploaded = await Promise.all(
      note.audio.map(async (item) => {
        if (!item.url || !item.filename) return "";
        const bytes = await ky.get(item.url, { signal }).arrayBuffer();
        const { filename } = await request(
          `v1/media?filename=${encodeURIComponent(item.filename)}`,
          mediaResponseSchema,
          { method: "post", body: bytes },
        );
        return `[sound:${filename}]`;
      }),
    );
    const soundTags = uploaded.filter(Boolean).join("");
    if (soundTags) fields.audio = `${fields.audio ?? ""}${soundTags}`;
  }

  await request("v1/notes", noteResponseSchema, {
    method: "post",
    json: {
      notetype_id: summary.id,
      deck_id: deck.id,
      fields,
      tags: note.tags ?? [],
      allow_duplicate: true,
    },
  });
}
