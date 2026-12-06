import type { AnkiNote } from "@common/anki";
import { t } from "@common/i18n";
import type { Definition, Example, Pronunciation, TextEntry, WordEntry } from "@common/lookup";
import * as z from "zod";
import {
  ANKI_AUDIO_FILENAME_PREFIX,
  ANKI_MODEL_NAME,
  ANKI_TAG,
  ANKI_TEMPLATE_VERSION,
  ANKI_TEXT_MODEL_NAME,
  ANKI_TEXT_TEMPLATE_VERSION,
} from "./builtin";
import type { AnkiRequest } from "./request";

const noteIdSchema = z.number();

function encodeFieldText(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function serializeField(value: unknown): string {
  return value === undefined ? "" : JSON.stringify(value, null, 2);
}

function createDefinitionFields(definition?: Definition): {
  definition: Omit<Definition, "examples"> | undefined;
  examples: Example[] | undefined;
} {
  if (!definition) return { definition: undefined, examples: undefined };
  const { examples, ...value } = definition;
  return { definition: value, examples };
}

function createAudioItems(word: string, pronunciations: Pronunciation[]) {
  const timestamp = Date.now();
  return pronunciations.flatMap((pronunciation, index) => {
    if (!pronunciation.audioUrl) return [];
    return {
      url: pronunciation.audioUrl,
      filename: `${ANKI_AUDIO_FILENAME_PREFIX}_${word}${pronunciation.type ? `_${pronunciation.type}` : ""}_${timestamp}_${index}.mp3`,
      fields: ["audio"],
    };
  });
}

export function createWordNotePayload(
  deckName: string,
  entry: WordEntry,
  context?: string,
): AnkiNote {
  const audio = createAudioItems(entry.word, entry.pronunciations);
  const { definition, examples } = createDefinitionFields(entry.definitions[0]);

  return {
    deckName,
    modelName: ANKI_MODEL_NAME,
    fields: {
      word: entry.word,
      definition: serializeField(definition),
      examples: serializeField(examples),
      pronunciations: serializeField(entry.pronunciations),
      metadata: serializeField(entry.metadata),
      context: context ?? "",
      version: serializeField(ANKI_TEMPLATE_VERSION),
    },
    tags: [ANKI_TAG],
    ...(audio.length > 0 ? { audio } : {}),
  };
}

export function createTextNotePayload(
  deckName: string,
  entry: TextEntry,
  context?: string,
): AnkiNote {
  if (!entry.text.trim() || !entry.explanation.trim()) throw new Error(t("errors.textCard"));
  return {
    deckName,
    modelName: ANKI_TEXT_MODEL_NAME,
    fields: {
      text: encodeFieldText(entry.text.trim()),
      context: encodeFieldText(context?.trim() ?? ""),
      explanation: encodeFieldText(entry.explanation.trim()),
      version: serializeField(ANKI_TEXT_TEMPLATE_VERSION),
    },
    tags: [ANKI_TAG, "ai"],
  };
}

async function createNote(request: AnkiRequest, note: AnkiNote): Promise<void> {
  await request("addNote", noteIdSchema, { note });
}

export async function createWordNote(
  request: AnkiRequest,
  deckName: string,
  entry: WordEntry,
  context?: string,
): Promise<void> {
  await createNote(request, createWordNotePayload(deckName, entry, context));
}

export async function createTextNote(
  request: AnkiRequest,
  deckName: string,
  entry: TextEntry,
  context?: string,
): Promise<void> {
  await createNote(request, createTextNotePayload(deckName, entry, context));
}
