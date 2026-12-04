import type { AnkiCardAssets, AnkiModel } from "@common/types";

export const ANKI_MODEL_NAME = "OneDict Word";
export const ANKI_TEXT_MODEL_NAME = "OneDict Text";
export const ANKI_TEMPLATE_VERSION = 6;
export const ANKI_TEXT_TEMPLATE_VERSION = 3;
export const ANKI_TEMPLATE_MARKER = `onedict-template:${ANKI_TEMPLATE_VERSION}`;
export const ANKI_TEXT_TEMPLATE_MARKER = `onedict-text-template:${ANKI_TEXT_TEMPLATE_VERSION}`;
export const ANKI_TAG = "onedict";
export const ANKI_AUDIO_FILENAME_PREFIX = "onedict";

export const createWordModel = (assets: AnkiCardAssets): AnkiModel => ({
  modelName: ANKI_MODEL_NAME,
  inOrderFields: [
    "word",
    "definition",
    "examples",
    "pronunciations",
    "audio",
    "metadata",
    "context",
    "version",
  ],
  css: `/* ${ANKI_TEMPLATE_MARKER} */\n${assets.css}`,
  cardTemplates: [assets.wordTemplate],
});

export const createTextModel = (assets: AnkiCardAssets): AnkiModel => ({
  modelName: ANKI_TEXT_MODEL_NAME,
  inOrderFields: ["text", "context", "explanation", "version"],
  css: `/* ${ANKI_TEXT_TEMPLATE_MARKER} */\n${assets.css}`,
  cardTemplates: [assets.textTemplate],
});
