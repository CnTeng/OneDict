import type { AnkiCardAssets } from "@common/anki";
import type { AnkiConfig } from "@common/config";
import { t } from "@common/i18n";
import type { TextEntry, WordEntry } from "@common/lookup";
import type { IAnkiService, IConfigStore } from "@common/services";
import * as z from "zod";
import {
  ANKI_TEMPLATE_MARKER,
  ANKI_TEXT_TEMPLATE_MARKER,
  createTextModel,
  createWordModel,
} from "./builtin";
import { checkModel, syncModel } from "./model";
import { createTextNote, createWordNote } from "./note";
import { type AnkiRequest, createAnkiRequest } from "./request";

const deckNamesSchema = z.array(z.string());

export class AnkiService implements IAnkiService {
  constructor(
    private readonly config: IConfigStore<AnkiConfig>,
    private readonly assets: AnkiCardAssets,
  ) {}

  private async getRequest(config?: AnkiConfig, signal?: AbortSignal): Promise<AnkiRequest> {
    return createAnkiRequest((config ?? (await this.config.get())).connectUrl, signal);
  }

  private async getNoteConfig(): Promise<AnkiConfig> {
    const config = await this.config.get();
    if (!config.deck) throw new Error(t("errors.ankiDeck"));
    return config;
  }

  async createWordNote(entry: WordEntry, context?: string): Promise<void> {
    const config = await this.getNoteConfig();
    const request = createAnkiRequest(config.connectUrl);
    await checkModel(request, createWordModel(this.assets), ANKI_TEMPLATE_MARKER);
    await createWordNote(request, config.deck, entry, context);
  }

  async createTextNote(entry: TextEntry, context?: string): Promise<void> {
    const config = await this.getNoteConfig();
    const request = createAnkiRequest(config.connectUrl);
    await checkModel(request, createTextModel(this.assets), ANKI_TEXT_TEMPLATE_MARKER);
    await createTextNote(request, config.deck, entry, context);
  }

  async getDecks(config?: AnkiConfig, signal?: AbortSignal): Promise<string[]> {
    const request = await this.getRequest(config, signal);
    return request("deckNames", deckNamesSchema);
  }

  async syncTemplate(config?: AnkiConfig, signal?: AbortSignal): Promise<void> {
    const request = await this.getRequest(config, signal);
    await syncModel(request, this.assets);
  }
}
