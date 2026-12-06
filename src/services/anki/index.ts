import type { AnkiCardAssets, WordMemorySnapshot } from "@common/anki";
import type { AnkiConfig, ServerConfig } from "@common/config";
import { t } from "@common/i18n";
import type { TextEntry, WordEntry } from "@common/lookup";
import type { IAnkiService, IConfigStore } from "@common/services";
import {
  ANKI_TEMPLATE_MARKER,
  ANKI_TEXT_TEMPLATE_MARKER,
  createTextModel,
  createWordModel,
} from "./builtin";
import { createConnectTransport } from "./connect-transport";
import { createTextNotePayload, createWordNotePayload } from "./note";
import { createServerTransport } from "./server-transport";
import type { AnkiTransport } from "./transport";

export class AnkiService implements IAnkiService {
  constructor(
    private readonly config: IConfigStore<AnkiConfig>,
    private readonly serverConfig: IConfigStore<ServerConfig>,
    private readonly assets: AnkiCardAssets,
  ) {}

  private async resolveTransport(config?: AnkiConfig): Promise<{
    config: AnkiConfig;
    transport: AnkiTransport;
  }> {
    const [resolved, server] = await Promise.all([
      config ?? this.config.get(),
      this.serverConfig.get(),
    ]);
    const transport =
      server.url && server.token
        ? createServerTransport(server)
        : createConnectTransport(resolved.connectUrl);
    return { config: resolved, transport };
  }

  private async resolveNoteTarget() {
    const target = await this.resolveTransport();
    if (!target.config.deck) throw new Error(t("errors.ankiDeck"));
    return target;
  }

  async createWordNote(entry: WordEntry, context?: string): Promise<void> {
    const { config, transport } = await this.resolveNoteTarget();
    await transport.createNote(
      createWordNotePayload(config.deck, entry, context),
      createWordModel(this.assets),
      ANKI_TEMPLATE_MARKER,
    );
  }

  async createTextNote(entry: TextEntry, context?: string): Promise<void> {
    const { config, transport } = await this.resolveNoteTarget();
    await transport.createNote(
      createTextNotePayload(config.deck, entry, context),
      createTextModel(this.assets),
      ANKI_TEXT_TEMPLATE_MARKER,
    );
  }

  async getWordMemory(word: string, signal?: AbortSignal): Promise<WordMemorySnapshot> {
    try {
      const { transport } = await this.resolveTransport();
      return await transport.getWordMemory(word, signal);
    } catch {
      return { notes: [], lookupCount: 0 };
    }
  }

  async recordLookup(word: string, context?: string): Promise<number> {
    try {
      const { transport } = await this.resolveTransport();
      return await transport.recordLookup(word, context);
    } catch {
      // Never block or surface errors for background lookup history.
      return 0;
    }
  }

  async getDecks(config?: AnkiConfig, signal?: AbortSignal): Promise<string[]> {
    const { transport } = await this.resolveTransport(config);
    return transport.getDecks(signal);
  }

  async syncTemplate(config?: AnkiConfig, signal?: AbortSignal): Promise<void> {
    const { transport } = await this.resolveTransport(config);
    await transport.syncModels(this.assets, signal);
  }
}
