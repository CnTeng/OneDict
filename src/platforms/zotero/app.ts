import { ANKI_CARD_ASSETS } from "@platforms/anki/template";
import { createPlatformServices } from "@services/index";
import { ZoteroFileService } from "./file";
import { ZoteroStorage } from "./storage";

export const createAppServices = createPlatformServices({
  storage: new ZoteroStorage(),
  file: new ZoteroFileService(),
  ankiAssets: ANKI_CARD_ASSETS,
  createAudioElement: () =>
    Zotero.getMainWindow().document.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "audio",
    ) as HTMLAudioElement,
  logger: {
    error: (message) => Zotero.log(message, "error"),
    warn: (message) => Zotero.log(message, "warning"),
    info: (message) => Zotero.debug(message),
    debug: (message) => Zotero.debug(message),
  },
});
