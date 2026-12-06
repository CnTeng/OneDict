import type { AnkiCardAssets } from "@common/anki";
import type { AnkiConfig } from "@common/config";
import { t } from "@common/i18n";
import type { TextEntry, WordEntry } from "@common/lookup";
import type { IAnkiService, IConfigStore } from "@common/services";
import * as z from "zod";
import { bridgeCreateNote, bridgeGetDecks, bridgeSyncModels } from "./bridge";
import {
  ANKI_TEMPLATE_MARKER,
  ANKI_TEXT_TEMPLATE_MARKER,
  createTextModel,
  createWordModel,
} from "./builtin";
import { checkModel, syncModel } from "./model";
import {
  createTextNote,
  createTextNotePayload,
  createWordNote,
  createWordNotePayload,
} from "./note";
import { createAnkiRequest } from "./request";

const deckNamesSchema = z.array(z.string());

export class AnkiService implements IAnkiService {
  constructor(
    private readonly config: IConfigStore<AnkiConfig>,
    private readonly assets: AnkiCardAssets,
  ) {}

  private async resolveConfig(config?: AnkiConfig): Promise<AnkiConfig> {
    return config ?? (await this.config.get());
  }

  private async getNoteConfig(): Promise<AnkiConfig> {
    const config = await this.config.get();
    if (!config.deck) throw new Error(t("errors.ankiDeck"));
    return config;
  }

  async createWordNote(entry: WordEntry, context?: string): Promise<void> {
    const config = await this.getNoteConfig();
    const model = createWordModel(this.assets);
    if (config.backend === "ankiBridge") {
      await bridgeCreateNote(
        config,
        createWordNotePayload(config.deck, entry, context),
        model,
        ANKI_TEMPLATE_MARKER,
      );
      return;
    }
    const request = createAnkiRequest(config.connectUrl);
    await checkModel(request, model, ANKI_TEMPLATE_MARKER);
    await createWordNote(request, config.deck, entry, context);
  }

  async createTextNote(entry: TextEntry, context?: string): Promise<void> {
    const config = await this.getNoteConfig();
    const model = createTextModel(this.assets);
    if (config.backend === "ankiBridge") {
      await bridgeCreateNote(
        config,
        createTextNotePayload(config.deck, entry, context),
        model,
        ANKI_TEXT_TEMPLATE_MARKER,
      );
      return;
    }
    const request = createAnkiRequest(config.connectUrl);
    await checkModel(request, model, ANKI_TEXT_TEMPLATE_MARKER);
    await createTextNote(request, config.deck, entry, context);
  }

  async getDecks(config?: AnkiConfig, signal?: AbortSignal): Promise<string[]> {
    const resolved = await this.resolveConfig(config);
    if (resolved.backend === "ankiBridge") return bridgeGetDecks(resolved, signal);
    return createAnkiRequest(resolved.connectUrl, signal)("deckNames", deckNamesSchema);
  }

  async syncTemplate(config?: AnkiConfig, signal?: AbortSignal): Promise<void> {
    const resolved = await this.resolveConfig(config);
    if (resolved.backend === "ankiBridge") {
      await bridgeSyncModels(resolved, this.assets, signal);
      return;
    }
    await syncModel(createAnkiRequest(resolved.connectUrl, signal), this.assets);
  }
}
