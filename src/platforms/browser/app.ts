import { ANKI_CARD_ASSETS } from "@platforms/anki/template";
import { createPlatformServices } from "@services/index";
import { BrowserFileService } from "./file";
import { BrowserStorage } from "./storage";

export const createAppServices = createPlatformServices({
  storage: new BrowserStorage(),
  file: new BrowserFileService(),
  ankiAssets: ANKI_CARD_ASSETS,
  createAudioElement: () => document.createElement("audio"),
});
