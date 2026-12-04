import type { WordEntry } from "@common/lookup";
import type { IAudioService } from "@common/services";
import { Context } from "@views/card/context";
import { WordDefinitions } from "@views/card/definition";
import { CardHeader } from "@views/card/header";
import { WordMetadata } from "@views/card/metadata";
import { WordPronunciations } from "@views/card/pronunciations";
import { CardLayout } from "./card-layout";

interface WordCardFrontProps {
  entry: WordEntry;
  context?: string;
  audioService: IAudioService;
}

export function WordCardFront({ entry, context, audioService }: WordCardFrontProps) {
  return (
    <CardLayout side="front">
      <CardHeader
        title={entry.word}
        source={entry.metadata.providerName}
        class="mb-4 justify-center"
      />
      <WordMetadata metadata={entry.metadata} class="mb-4 justify-center" />
      <WordPronunciations
        pronunciations={entry.pronunciations}
        audioService={audioService}
        class="text-foreground/60 justify-center gap-6 text-[1rem]"
      />
      <Context context={context} class="mt-3.5" />
    </CardLayout>
  );
}

interface WordCardBackProps {
  entry: WordEntry;
}

export function WordCardBack({ entry }: WordCardBackProps) {
  return (
    <CardLayout side="back">
      <div id="onedict-definitions">
        <WordDefinitions
          definitions={entry.definitions}
          toggleTranslation
          defaultTranslationVisible={false}
        />
      </div>
    </CardLayout>
  );
}
