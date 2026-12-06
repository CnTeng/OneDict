export interface AnkiModelTemplate {
  Name: string;
  Front: string;
  Back: string;
}

export interface AnkiCardAssets {
  readonly script: { filename: string; data: string };
  readonly css: string;
  readonly wordTemplate: AnkiModelTemplate;
  readonly textTemplate: AnkiModelTemplate;
}

export interface AnkiModel {
  modelName: string;
  inOrderFields: string[];
  css: string;
  cardTemplates: AnkiModelTemplate[];
}

interface AnkiMedia {
  url?: string;
  filename?: string;
  fields?: string[];
}

export interface AnkiNote {
  deckName: string;
  modelName: string;
  fields: Record<string, string>;
  tags?: string[];
  audio?: AnkiMedia[];
  picture?: AnkiMedia[];
}

export type WordMemoryState = "new" | "learning" | "relearning" | "young" | "mature" | "suspended";

export interface WordMemory {
  noteId: number;
  state: WordMemoryState;
  intervalDays: number;
  reps: number;
  lapses: number;
  definitionText?: string;
  hasContextField: boolean;
  context?: string;
}

export interface WordMemorySnapshot {
  notes: WordMemory[];
  lookupCount: number;
}
