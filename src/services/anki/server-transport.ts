import type { AnkiCardAssets, AnkiModel, AnkiNote, WordMemorySnapshot } from "@common/anki";
import type { ServerConfig } from "@common/config";
import { t } from "@common/i18n";
import { createServerClient, serverRecordLookup } from "@services/server/client";
import ky from "ky";
import * as z from "zod";
import { createTextModel, createWordModel } from "./builtin";
import type { AnkiTransport } from "./transport";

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
  lookup_count: z.number().optional(),
});

type ServerNotetype = z.output<typeof notetypeSchema>;

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildNotetypeDraft(
  base: ServerNotetype,
  model: AnkiModel,
  preserveOrds: boolean,
): ServerNotetype {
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

export function createServerTransport(config: ServerConfig): AnkiTransport {
  const getWordMemory = async (word: string, signal?: AbortSignal): Promise<WordMemorySnapshot> => {
    const trimmed = word.trim();
    if (!trimmed || !config.url.trim() || !config.token.trim()) {
      return { notes: [], lookupCount: 0 };
    }
    const request = createServerClient(config, signal);
    const res = await request(
      `v1/memory?word=${encodeURIComponent(trimmed)}`,
      memoryResponseSchema,
    );
    return {
      notes: res.found
        ? res.notes.map((item) => ({
            noteId: item.note_id,
            state: item.state,
            intervalDays: item.interval_days,
            reps: item.reps,
            lapses: item.lapses,
            definitionText: item.definition_text ?? undefined,
            hasContextField: item.has_context_field,
            context: item.context ?? undefined,
          }))
        : [],
      lookupCount: res.lookup_count ?? 0,
    };
  };

  return {
    async getDecks(signal?: AbortSignal): Promise<string[]> {
      const request = createServerClient(config, signal);
      const { decks } = await request("v1/decks", decksResponseSchema);
      return decks.map((deck) => deck.name);
    },

    async syncModels(assets: AnkiCardAssets, signal?: AbortSignal): Promise<void> {
      const request = createServerClient(config, signal);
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
      let cachedBase: ServerNotetype | undefined;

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
    },

    async createNote(
      note: AnkiNote,
      model: AnkiModel,
      marker: string,
      signal?: AbortSignal,
    ): Promise<void> {
      const request = createServerClient(config, signal);

      // Seamless dedup + context append: if a card with the exact same word & definition
      // already exists, silently append the new context sentence instead of duplicating.
      const word = note.fields.word?.trim();
      const incomingDef = extractNoteDefinitionText(note.fields.definition);
      if (word && incomingDef) {
        const { notes: existingNotes } = await getWordMemory(word, signal).catch(() => ({
          notes: [],
          lookupCount: 0,
        }));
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
    },

    getWordMemory,

    recordLookup(word: string, context?: string): Promise<number> {
      return serverRecordLookup(config, word, context);
    },
  };
}
