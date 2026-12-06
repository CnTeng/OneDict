import type { AnkiCardAssets } from "@common/anki";
import type { IAppServices, IStorageAdapter } from "@common/services";
import { AiService } from "./ai";
import { AnkiService } from "./anki";
import { AudioService } from "./audio";
import { ConfigService } from "./config";
import { DictionaryService } from "./dict";

interface AppServicesOptions {
  storage: IStorageAdapter;
  ankiAssets: AnkiCardAssets;
  createAudioElement: () => HTMLAudioElement;
  logger?: ConstructorParameters<typeof AiService>[1];
}

export function createPlatformServices({
  storage,
  ankiAssets,
  createAudioElement,
  logger,
}: AppServicesOptions): () => IAppServices {
  const config = new ConfigService(storage);
  const services: IAppServices = {
    config,
    dictionary: new DictionaryService(),
    anki: new AnkiService(config.anki, config.server, ankiAssets),
    ai: new AiService(config.ai, logger),
    audio: new AudioService(createAudioElement),
  };

  return () => services;
}
