import { t } from "@common/i18n";
import type { AiExplainMode } from "@common/lookup";
import { useServices } from "@views/services";
import { IconButton } from "@views/ui/button";
import { Editor } from "@views/ui/editor";
import { MarkdownContent } from "@views/ui/markdown";
import { cn } from "cn";
import {
  Eye,
  GraduationCap,
  Languages,
  type LucideIcon,
  RefreshCw,
  Sparkles,
  SquarePen,
  TriangleAlert,
  X,
} from "lucide-preact";
import { AddButton } from "./add-button";
import { StatusMessage } from "./status";
import type { LookupStore } from "./store";

const AI_MODES: readonly { id: AiExplainMode; labelKey: string; icon: LucideIcon }[] = [
  { id: "language", labelKey: "ai.modeLanguage", icon: Languages },
  { id: "domain", labelKey: "ai.modeDomain", icon: GraduationCap },
];

function AiSkeleton() {
  return (
    <div role="status" aria-label={t("ai.generatingStatus")} class="space-y-3 py-2">
      <div class="text-muted-foreground flex items-center gap-2 text-xs font-medium">
        <Sparkles class="text-primary size-3.5 animate-pulse fill-current" />
        <span>{t("ai.generatingStatus")}</span>
      </div>
      <div class="space-y-2.5">
        <div class="ai-skeleton w-full" />
        <div class="ai-skeleton w-11/12" style={{ animationDelay: "120ms" }} />
        <div class="ai-skeleton w-4/5" style={{ animationDelay: "240ms" }} />
        <div class="ai-skeleton w-3/5" style={{ animationDelay: "360ms" }} />
      </div>
    </div>
  );
}

function ExplanationPreview({ store }: { store: LookupStore }) {
  const ai = store.ai.value;
  const streaming = ai.phase.value === "loading";
  const content =
    streaming && ai.streamed.value.trim() ? ai.streamed.value : (ai.draft.value ?? "");

  if (!content.trim()) {
    return (
      <div class="text-foreground wrap-break-text min-w-0 text-[0.95rem] leading-relaxed whitespace-pre-wrap">
        <span class="text-muted-foreground">{t("ai.emptyExplanation")}</span>
      </div>
    );
  }
  return (
    <div class="space-y-1">
      <MarkdownContent
        source={content}
        class="text-foreground wrap-break-text min-w-0 text-[0.95rem] leading-relaxed whitespace-pre-wrap"
      />
      {streaming && (
        <span aria-hidden="true" class="ai-shimmer inline-block h-1 w-10 rounded-full opacity-85" />
      )}
    </div>
  );
}

export function TextLookup({ store }: { store: LookupStore }) {
  const { anki } = useServices();
  const mode = store.aiMode.value;
  const ai = store.ai.value;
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
      class="relative flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {loading && <div aria-hidden="true" class="ai-shimmer h-0.5 w-full shrink-0" />}
      <div class="min-h-0 flex-1 scrollbar-gutter-stable overflow-y-auto px-4 py-3">
        <div class="mb-3 flex items-center justify-between gap-2">
          <div
            role="radiogroup"
            aria-label={t("ai.modeLabel")}
            title={t("ai.privacyHint")}
            class="bg-secondary/90 inline-flex shrink-0 items-center rounded-full p-0.5"
          >
            {AI_MODES.map(({ id, labelKey, icon: ModeIcon }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => store.selectAiMode(id)}
                  class={cn(
                    "focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-[background-color,color,transform] outline-none focus-visible:ring-2 active:scale-95",
                    active
                      ? "ai-pill shadow-xs"
                      : "text-muted-foreground hover:text-foreground border border-transparent",
                  )}
                >
                  <ModeIcon class="size-3.5 shrink-0" />
                  {t(labelKey)}
                </button>
              );
            })}
          </div>
          <div class="flex shrink-0 items-center gap-0.5">
            {phase !== "idle" && !loading && (
              <IconButton
                label={generated ? t("ai.regenerate") : t("ai.retry")}
                onClick={() => void ai.generate(true)}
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
                  key={JSON.stringify([store.request.text, mode, context, draft])}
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

        {generated && error && (
          <p role="alert" class="text-destructive mb-2 text-sm">
            {error}
          </p>
        )}

        {!hasContent ? (
          waiting && !error ? (
            <AiSkeleton />
          ) : (
            <StatusMessage
              class="min-h-40"
              error={Boolean(error)}
              icon={error ? TriangleAlert : X}
              message={error ?? t("ai.canceled")}
            />
          )
        ) : (
          <div class="flex flex-col gap-1 py-1">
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
      </div>
    </section>
  );
}
