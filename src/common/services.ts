import type { WordMemory } from "./anki";
import type { AiConfig, AnkiConfig, ConfigBackup, ServerConfig } from "./config";
import type {
  AiExplainMode,
  LookupRequest,
  Pronunciation,
  TextEntry,
  WordEntry,
  WordLookupTask,
} from "./lookup";

export type StorageValue = string | number | boolean | object | null;

export interface IStorageAdapter {
  get(key: string): Promise<unknown>;
  set(key: string, value: StorageValue): Promise<void>;
  subscribe(key: string, listener: (value: unknown) => void): () => void;
}

export interface IConfigStore<T> {
  get(): Promise<T>;
  set(config: T): Promise<void>;
  onDidChange(listener: (config: T) => void): () => void;
}

export interface IFileService {
  read(extension: string, signal?: AbortSignal): Promise<string>;
  write(filename: string, content: string, signal?: AbortSignal): Promise<void>;
}

export interface IConfigService {
  readonly server: IConfigStore<ServerConfig>;
  readonly anki: IConfigStore<AnkiConfig>;
  readonly ai: IConfigStore<AiConfig>;
  readBackup(signal?: AbortSignal): Promise<ConfigBackup>;
  writeBackup(signal?: AbortSignal): Promise<void>;
  restoreBackup(backup: ConfigBackup): Promise<void>;
}

export interface AiExplainOptions {
  mode?: AiExplainMode;
  force?: boolean;
  signal?: AbortSignal;
  onContent?: (content: string) => void;
}

export interface IAiService {
  testConnection(config: AiConfig, signal?: AbortSignal): Promise<void>;
  explain(request: LookupRequest, options?: AiExplainOptions): Promise<TextEntry>;
  listModels(config: AiConfig, signal?: AbortSignal): Promise<string[]>;
}

export interface IDictionaryService {
  lookup(request: LookupRequest): WordLookupTask[];
}

export interface IAudioService {
  canPlay(pronunciation: Pronunciation, index: number): boolean;
  play(pronunciation: Pronunciation, index: number): Promise<void>;
}

export interface IAnkiService {
  createWordNote(entry: WordEntry, context?: string): Promise<void>;
  createTextNote(entry: TextEntry, context?: string): Promise<void>;
  getWordMemory(word: string, signal?: AbortSignal): Promise<WordMemory[]>;
  getDecks(config?: AnkiConfig, signal?: AbortSignal): Promise<string[]>;
  syncTemplate(config?: AnkiConfig, signal?: AbortSignal): Promise<void>;
}

export interface IAppServices {
  readonly config: IConfigService;
  readonly dictionary: IDictionaryService;
  readonly anki: IAnkiService;
  readonly ai: IAiService;
  readonly audio: IAudioService;
}
