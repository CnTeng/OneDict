import type { AnkiCardAssets } from "@common/anki";
import bundle from "../index.tsx" with { type: "iife", name: "AnkiCard", base64: "true" };
import textBackHbs from "./text-back.hbs?raw";
import textFrontHbs from "./text-front.hbs?raw";
import backHbs from "./word-back.hbs?raw";
import frontHbs from "./word-front.hbs?raw";
import css from "./card.css?inline";

export const ANKI_CARD_ASSETS: AnkiCardAssets = {
  script: { filename: "_onedict.js", data: bundle },
  css,
  wordTemplate: {
    Name: "OneDict Word",
    Front: frontHbs,
    Back: backHbs,
  },
  textTemplate: {
    Name: "OneDict Text",
    Front: textFrontHbs,
    Back: textBackHbs,
  },
};
