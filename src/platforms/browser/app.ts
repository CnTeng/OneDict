import { ANKI_CARD_ASSETS } from "@platforms/anki/template";
import { createPlatformServices } from "@services/index";
import { BrowserStorage } from "./storage";

export const createAppServices = createPlatformServices({
  storage: new BrowserStorage(),
  ankiAssets: ANKI_CARD_ASSETS,
  createAudioElement: () => document.createElement("audio"),
});
