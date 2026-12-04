import { errorMessage } from "@common/error";
import { t } from "@common/i18n";
import type { LookupRequest, WordEntry, WordLookupResult, WordLookupSource } from "@common/lookup";
import type { IAppServices } from "@common/services";
import { batch, computed, signal } from "@preact/signals";
import { type LucideIcon, Sparkles } from "lucide-preact";

export const AI_SOURCE_ID = "onedict:ai";

export type SourceTabState = "pending" | "ready" | "idle" | "error";

export type SourceTab = {
  id: string;
  label: string;
  state: SourceTabState;
  statusLabel: string;
} & (
  | { iconUrl: string; icon?: never; iconClass?: never }
  | { icon: LucideIcon; iconUrl?: never; iconClass?: string }
);

export type WordLookupState = WordLookupSource & {
  result: { status: "loading" } | WordLookupResult;
};

const AI_STATUS_KEYS: Record<SourceTabState, string> = {
  pending: "ai.generating",
  ready: "ai.ready",
  error: "ai.failed",
  idle: "ai.start",
};

export function hasVisibleContent(entry: WordEntry) {
  return (
    entry.definitions.length > 0 ||
    entry.pronunciations.length > 0 ||
    (entry.metadata.tags?.length ?? 0) > 0 ||
    (entry.metadata.frequency ?? 0) > 0
  );
}

function toSourceTab(result: WordLookupState): SourceTab {
  const base = {
    id: result.providerId,
    label: result.providerName,
    iconUrl: result.providerIconUrl,
  };
  if (result.result.status === "loading")
    return { ...base, state: "pending", statusLabel: t("lookup.pending") };
  if (result.result.status === "failed")
    return { ...base, state: "error", statusLabel: t("common.error") };
  if (result.result.status === "found" && hasVisibleContent(result.result.entry))
    return { ...base, state: "ready", statusLabel: t("lookup.result") };
  return { ...base, state: "idle", statusLabel: t("lookup.empty") };
}

class AiLookupState {
  readonly draft = signal<string | undefined>(undefined);
  readonly streamed = signal("");
  readonly phase = signal<"idle" | "loading" | "done" | "canceled">("idle");
  readonly error = signal<string | undefined>(undefined);
  readonly editing = signal(false);

  readonly status = computed<SourceTabState>(() =>
    this.phase.value === "loading"
      ? "pending"
      : this.error.value
        ? "error"
        : this.draft.value !== undefined
          ? "ready"
          : "idle",
  );
  readonly hasContent = computed(
    () =>
      this.draft.value !== undefined ||
      (this.phase.value === "loading" && Boolean(this.streamed.value.trim())),
  );

  private controller?: AbortController;
  private disposed = false;

  constructor(private readonly store: LookupStore) {}

  async generate() {
    if (this.disposed || (this.controller && !this.controller.signal.aborted)) return;
    const controller = new AbortController();
    this.controller = controller;
    batch(() => {
      this.streamed.value = "";
      this.phase.value = "loading";
      this.error.value = undefined;
    });

    try {
      const entry = await this.store.explain(controller.signal, (content) => {
        if (this.controller === controller && !controller.signal.aborted) {
          this.streamed.value = content;
        }
      });
      if (this.controller !== controller || controller.signal.aborted) return;
      batch(() => {
        this.draft.value = entry.explanation;
        this.editing.value = false;
      });
    } catch (reason: unknown) {
      if (this.controller === controller && !controller.signal.aborted) {
        this.error.value = errorMessage(reason);
      }
    } finally {
      if (this.controller === controller) {
        this.controller = undefined;
        if (!controller.signal.aborted) {
          batch(() => {
            this.streamed.value = "";
            this.phase.value = "done";
          });
        }
      }
    }
  }

  cancel() {
    this.controller?.abort();
    this.controller = undefined;
    batch(() => {
      this.streamed.value = "";
      this.phase.value = "canceled";
    });
  }

  dispose() {
    this.disposed = true;
    this.controller?.abort();
    this.controller = undefined;
  }
}

export class LookupStore {
  readonly results = signal<WordLookupState[]>([]);
  readonly selectedId = signal("");
  readonly context;
  readonly ai;

  readonly isAiSelected = computed(() => this.selectedId.value === AI_SOURCE_ID);
  readonly selectedWord = computed(
    () =>
      this.results.value.find((item) => item.providerId === this.selectedId.value) ??
      this.results.value[0],
  );
  readonly sourceTabs = computed<SourceTab[]>(() => [
    {
      id: AI_SOURCE_ID,
      label: "AI",
      icon: Sparkles,
      iconClass: this.ai.status.value === "pending" ? "fill-current animate-pulse" : "fill-current",
      state: this.ai.status.value,
      statusLabel: t(AI_STATUS_KEYS[this.ai.status.value]),
    },
    ...this.results.value.map(toSourceTab),
  ]);

  private manualSelection = false;
  private disposed = false;

  constructor(
    readonly request: LookupRequest,
    private readonly services: Pick<IAppServices, "dictionary" | "ai">,
  ) {
    this.context = signal(request.context?.context ?? "");
    this.ai = new AiLookupState(this);

    const tasks = services.dictionary.lookup(request);
    this.results.value = tasks.map(({ providerId, providerName, providerIconUrl }) => ({
      providerId,
      providerName,
      providerIconUrl,
      result: { status: "loading" },
    }));
    this.selectedId.value = tasks[0]?.providerId ?? AI_SOURCE_ID;

    for (const task of tasks) {
      void task.result.then((result) => this.applyResult(task.providerId, result));
    }
  }

  select(id: string) {
    this.manualSelection = true;
    this.selectedId.value = id;
    if (id === AI_SOURCE_ID && this.ai.phase.peek() === "idle") {
      void this.ai.generate();
    }
  }

  explain(signal: AbortSignal, onContent: (content: string) => void) {
    return this.services.ai.explain(
      {
        text: this.request.text,
        context: { context: this.context.peek(), lang: this.request.context?.lang ?? "" },
      },
      signal,
      onContent,
    );
  }

  dispose() {
    this.disposed = true;
    this.ai.dispose();
  }

  private applyResult(providerId: string, result: WordLookupResult) {
    if (this.disposed) return;
    const next = this.results
      .peek()
      .map((item) => (item.providerId === providerId ? { ...item, result } : item));
    const selected = next.find((item) => item.providerId === this.selectedId.peek());
    const entry = result.status === "found" ? result.entry : null;
    const selectedEntry = selected?.result.status === "found" ? selected.result.entry : null;
    const shouldAutoSelect =
      !this.manualSelection &&
      entry &&
      hasVisibleContent(entry) &&
      (!selectedEntry || !hasVisibleContent(selectedEntry));

    batch(() => {
      this.results.value = next;
      if (shouldAutoSelect) this.selectedId.value = providerId;
    });
  }
}
