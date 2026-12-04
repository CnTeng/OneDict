import type { AnkiCardAssets } from "@common/anki";
import type { AnkiConfig } from "@common/config";
import { t } from "@common/i18n";
import type { TextEntry, WordEntry } from "@common/lookup";
import type { IAnkiConfigService, IAnkiService } from "@common/services";
import { AnkiClient } from "./client";

export class AnkiService implements IAnkiService {
  constructor(
    private readonly config: IAnkiConfigService,
    private readonly assets: AnkiCardAssets,
  ) {}

  private async getAnki(config?: AnkiConfig, signal?: AbortSignal): Promise<AnkiClient> {
    return new AnkiClient((config ?? (await this.config.get())).connectUrl, this.assets, signal);
  }

  createWordNote(entry: WordEntry, context?: string): Promise<void> {
    return this.getNoteConfig().then((config) =>
      new AnkiClient(config.connectUrl, this.assets).createWordNote(config.deck, entry, context),
    );
  }

  createTextNote(entry: TextEntry, context?: string): Promise<void> {
    return this.getNoteConfig().then((config) =>
      new AnkiClient(config.connectUrl, this.assets).createTextNote(config.deck, entry, context),
    );
  }

  private getNoteConfig(): Promise<AnkiConfig> {
    return this.config.get().then((config) => {
      if (!config.deck) throw new Error(t("errors.ankiDeck"));
      return config;
    });
  }

  getDecks(config?: AnkiConfig, signal?: AbortSignal): Promise<string[]> {
    return this.getAnki(config, signal).then((anki) => anki.getDecks());
  }

  syncTemplate(config?: AnkiConfig, signal?: AbortSignal): Promise<void> {
    return this.getAnki(config, signal).then((anki) => anki.syncTemplate());
  }
}
