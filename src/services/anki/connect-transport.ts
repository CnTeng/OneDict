import type { AnkiCardAssets, AnkiModel, AnkiNote, WordMemorySnapshot } from "@common/anki";
import * as z from "zod";
import { checkModel, syncModel } from "./model";
import { createAnkiRequest } from "./request";
import type { AnkiTransport } from "./transport";

const deckNamesSchema = z.array(z.string());
const noteIdSchema = z.number();

export function createConnectTransport(connectUrl: string): AnkiTransport {
  return {
    getDecks(signal?: AbortSignal): Promise<string[]> {
      return createAnkiRequest(connectUrl, signal)("deckNames", deckNamesSchema);
    },

    syncModels(assets: AnkiCardAssets, signal?: AbortSignal): Promise<void> {
      return syncModel(createAnkiRequest(connectUrl, signal), assets);
    },

    async createNote(
      note: AnkiNote,
      model: AnkiModel,
      marker: string,
      signal?: AbortSignal,
    ): Promise<void> {
      const request = createAnkiRequest(connectUrl, signal);
      await checkModel(request, model, marker);
      await request("addNote", noteIdSchema, { note });
    },

    async getWordMemory(): Promise<WordMemorySnapshot> {
      return { notes: [], lookupCount: 0 };
    },

    async recordLookup(): Promise<number> {
      return 0;
    },
  };
}
