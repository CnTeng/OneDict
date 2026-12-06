import type { AnkiCardAssets } from "@common/anki";
import type { IAppServices, IFileService, IStorageAdapter } from "@common/services";
import { AiService } from "./ai";
import { AnkiService } from "./anki";
import { AudioService } from "./audio";
import { ConfigService } from "./config";
import { DictionaryService } from "./dict";

interface AppServicesOptions {
  storage: IStorageAdapter;
  file: IFileService;
  ankiAssets: AnkiCardAssets;
  createAudioElement: () => HTMLAudioElement;
  logger?: ConstructorParameters<typeof AiService>[1];
}

export function createPlatformServices({
  storage,
  file,
  ankiAssets,
  createAudioElement,
  logger,
}: AppServicesOptions): () => IAppServices {
  const config = new ConfigService(storage, file);
  const services: IAppServices = {
    config,
    dictionary: new DictionaryService(),
    anki: new AnkiService(config.anki, config.server, ankiAssets),
    ai: new AiService(config.ai, logger),
    audio: new AudioService(createAudioElement),
  };

  return () => services;
}
