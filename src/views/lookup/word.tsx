import { errorMessage } from "@common/error";
import { t } from "@common/i18n";
import { WordDefinition } from "@views/card/definition";
import { WordMetadata } from "@views/card/metadata";
import { WordPronunciations } from "@views/card/pronunciations";
import { useServices } from "@views/services";
import { LoaderCircle, SearchX, TriangleAlert } from "lucide-preact";
import { AddButton } from "./add-button";
import { StatusMessage } from "./status";
import { type LookupStore, type WordLookupState, hasVisibleContent } from "./store";

export function WordLookup({ store, result }: { store: LookupStore; result?: WordLookupState }) {
  const { anki, audio } = useServices();
  if (!result) return <StatusMessage message={t("lookup.empty")} icon={SearchX} />;

  const { providerName, result: state } = result;
  if (state.status === "loading") {
    return (
      <StatusMessage
        message={t("lookup.providerLoading", { provider: providerName })}
        icon={LoaderCircle}
        spin
      />
    );
  }
  if (state.status === "failed") {
    return <StatusMessage message={errorMessage(state.error)} icon={TriangleAlert} error />;
  }
  if (state.status === "empty" || !hasVisibleContent(state.entry)) {
    const key = state.status === "empty" ? "lookup.providerEmpty" : "lookup.providerUnusable";
    return <StatusMessage message={t(key, { provider: providerName })} icon={SearchX} />;
  }

  const { entry } = state;
  const context = store.context.value;

  return (
    <section
      aria-label={t("lookup.providerResult", { provider: providerName })}
      class="min-h-0 flex-1 scrollbar-gutter-stable overflow-y-auto px-4 py-3"
    >
      <WordMetadata metadata={entry.metadata} class="mb-2.5" />
      <WordPronunciations
        pronunciations={entry.pronunciations}
        audioService={audio}
        class="mb-2.5 gap-3.5"
      />
      {entry.definitions.length > 0 && (
        <div class="divide-border flex flex-col divide-y">
          {entry.definitions.map((definition, index) => (
            <WordDefinition
              key={index}
              definition={definition}
              index={index}
              actions={
                <AddButton
                  key={JSON.stringify([entry.word, entry.metadata.providerId, definition, context])}
                  onAdd={() =>
                    anki.createWordNote({ ...entry, definitions: [definition] }, context)
                  }
                />
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
