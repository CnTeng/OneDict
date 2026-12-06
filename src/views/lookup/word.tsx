import { errorMessage } from "@common/error";
import { t } from "@common/i18n";
import { WordDefinition } from "@views/card/definition";
import { WordPronunciations } from "@views/card/pronunciations";
import { useServices } from "@views/services";
import { SearchX, TriangleAlert } from "lucide-preact";
import { AddButton, type AddButtonMode } from "./add-button";
import { StatusMessage } from "./status";
import { type LookupStore, type WordLookupState, hasVisibleContent } from "./store";

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function WordSkeleton({ provider }: { provider: string }) {
  return (
    <div
      role="status"
      aria-label={t("lookup.providerLoading", { provider })}
      class="min-h-0 flex-1 space-y-4 overflow-hidden px-4 py-3 motion-safe:animate-pulse"
    >
      <div class="flex items-center gap-2">
        <div class="bg-muted h-5 w-14 rounded-full" />
        <div class="bg-muted h-5 w-20 rounded-full" />
      </div>
      <div class="divide-border space-y-4 divide-y">
        <div class="space-y-2 pt-1">
          <div class="bg-muted h-3.5 w-11/12 rounded-full" />
          <div class="bg-muted h-3.5 w-3/4 rounded-full" />
        </div>
        <div class="space-y-2 pt-4">
          <div class="bg-muted h-3.5 w-5/6 rounded-full" />
          <div class="bg-muted h-3.5 w-2/3 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function WordLookup({ store, result }: { store: LookupStore; result?: WordLookupState }) {
  const { anki, audio } = useServices();
  if (!result) return <StatusMessage message={t("lookup.empty")} icon={SearchX} />;

  const { providerName, result: state } = result;
  if (state.status === "loading") return <WordSkeleton provider={providerName} />;
  if (state.status === "failed") {
    return <StatusMessage message={errorMessage(state.error)} icon={TriangleAlert} error />;
  }
  if (state.status === "empty" || !hasVisibleContent(state.entry)) {
    const key = state.status === "empty" ? "lookup.providerEmpty" : "lookup.providerUnusable";
    return <StatusMessage message={t(key, { provider: providerName })} icon={SearchX} />;
  }

  const { entry } = state;
  const context = store.context.value;
  const trimmedContext = context.trim();
  const memoryNotes = store.memory.value;

  const getButtonMode = (defText: string): AddButtonMode => {
    const normalized = normalizeText(defText);
    if (!normalized) return "add";
    const matched = memoryNotes.find(
      (item) => item.definitionText && normalizeText(item.definitionText) === normalized,
    );
    if (!matched) return "add";
    if (
      matched.hasContextField &&
      trimmedContext &&
      !(matched.context ?? "").includes(trimmedContext)
    ) {
      return "append";
    }
    return "saved";
  };

  return (
    <section
      aria-label={t("lookup.providerResult", { provider: providerName })}
      class="min-h-0 flex-1 scrollbar-gutter-stable overflow-y-auto px-4 py-3"
    >
      <WordPronunciations pronunciations={entry.pronunciations} audioService={audio} class="mb-2" />
      {entry.definitions.length > 0 && (
        <div class="divide-border flex flex-col divide-y">
          {entry.definitions.map((definition, index) => {
            const mode = getButtonMode(definition.text);
            return (
              <WordDefinition
                key={index}
                definition={definition}
                index={index}
                actions={
                  <AddButton
                    key={JSON.stringify([
                      entry.word,
                      entry.metadata.providerId,
                      definition,
                      context,
                    ])}
                    mode={mode}
                    onAdd={async () => {
                      await anki.createWordNote({ ...entry, definitions: [definition] }, context);
                      void store.refreshMemory();
                    }}
                  />
                }
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
