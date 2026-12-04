import { t } from "@common/i18n";
import { useServices } from "@views/services";
import { Badge } from "@views/ui/badge";
import { IconButton } from "@views/ui/button";
import { Editor } from "@views/ui/editor";
import { MarkdownContent } from "@views/ui/markdown";
import { Eye, LoaderCircle, RefreshCw, SquarePen, TriangleAlert, X } from "lucide-preact";
import { AddButton } from "./add-button";
import { StatusMessage } from "./status";
import type { LookupStore } from "./store";

function ExplanationPreview({ store }: { store: LookupStore }) {
  const { ai } = store;
  const content =
    ai.phase.value === "loading" && ai.streamed.value.trim()
      ? ai.streamed.value
      : (ai.draft.value ?? "");

  if (!content.trim()) {
    return (
      <div class="text-foreground wrap-break-text min-w-0 text-[0.95rem] leading-relaxed whitespace-pre-wrap">
        <span class="text-muted-foreground">{t("ai.emptyExplanation")}</span>
      </div>
    );
  }
  return (
    <MarkdownContent
      source={content}
      class="text-foreground wrap-break-text min-w-0 text-[0.95rem] leading-relaxed whitespace-pre-wrap"
    />
  );
}

export function TextLookup({ store }: { store: LookupStore }) {
  const { anki } = useServices();
  const { ai } = store;
  const draft = ai.draft.value;
  const phase = ai.phase.value;
  const error = ai.error.value;
  const editing = ai.editing.value;
  const hasContent = ai.hasContent.value;
  const context = store.context.value;

  const generated = draft !== undefined;
  const loading = phase === "loading";
  const waiting = loading || phase === "idle";
  const EditIcon = editing ? Eye : SquarePen;

  return (
    <section
      aria-label={t("ai.explanation")}
      aria-busy={loading}
      class="min-h-0 flex-1 scrollbar-gutter-stable overflow-y-auto px-4 py-3"
    >
      <div class="mb-2.5 flex items-center justify-between gap-3">
        <span title={t("ai.privacyHint")}>
          <Badge variant="secondary" class="text-[11px]">
            {generated ? t("ai.generated") : t("ai.explanation")}
          </Badge>
        </span>
        <div class="flex shrink-0 items-center gap-0.5">
          {phase !== "idle" && !loading && (
            <IconButton
              label={generated ? t("ai.regenerate") : t("ai.retry")}
              onClick={() => void ai.generate()}
            >
              <RefreshCw class="size-4" />
            </IconButton>
          )}
          {generated && (
            <>
              <IconButton
                label={editing ? t("ai.preview") : t("ai.edit")}
                disabled={loading}
                aria-pressed={editing}
                onClick={() => {
                  ai.editing.value = !editing;
                }}
              >
                <EditIcon class="size-4" />
              </IconButton>
              <AddButton
                key={JSON.stringify([store.request.text, context, draft])}
                disabled={!draft.trim() || loading}
                onAdd={() =>
                  anki.createTextNote({ text: store.request.text, explanation: draft }, context)
                }
              />
            </>
          )}
          {loading && (
            <IconButton label={t("ai.cancel")} onClick={() => ai.cancel()}>
              <X class="size-4" />
            </IconButton>
          )}
        </div>
      </div>

      {hasContent && loading && (
        <p role="status" class="text-muted-foreground mb-2 flex items-center gap-2 text-xs">
          <LoaderCircle class="size-3.5 animate-spin" />
          {t("ai.generatingStatus")}
        </p>
      )}
      {generated && error && (
        <p role="alert" class="text-destructive mb-2 text-sm">
          {error}
        </p>
      )}
      {!hasContent ? (
        <StatusMessage
          class="min-h-40"
          error={Boolean(error)}
          spin={waiting}
          icon={error ? TriangleAlert : waiting ? LoaderCircle : X}
          message={error ?? (waiting ? t("ai.generatingStatus") : t("ai.canceled"))}
        />
      ) : (
        <div class="flex flex-col gap-1 py-1.5">
          {editing && !loading ? (
            <div class="text-foreground wrap-break-text min-w-0 text-[0.95rem] leading-relaxed whitespace-pre-wrap">
              <Editor
                value={draft ?? ""}
                ariaLabel={t("ai.draft")}
                appearance="content"
                placeholder={t("ai.editorPlaceholder")}
                onChanged={(value) => {
                  ai.draft.value = value;
                }}
              />
            </div>
          ) : (
            <ExplanationPreview store={store} />
          )}
        </div>
      )}
    </section>
  );
}
