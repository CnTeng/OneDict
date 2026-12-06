import type { AnkiCardAssets, AnkiModel, AnkiNote, WordMemorySnapshot } from "@common/anki";

export interface AnkiTransport {
  getDecks(signal?: AbortSignal): Promise<string[]>;
  syncModels(assets: AnkiCardAssets, signal?: AbortSignal): Promise<void>;
  createNote(note: AnkiNote, model: AnkiModel, marker: string, signal?: AbortSignal): Promise<void>;
  getWordMemory(word: string, signal?: AbortSignal): Promise<WordMemorySnapshot>;
  recordLookup(word: string, context?: string): Promise<number>;
}
