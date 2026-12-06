import type { WordMemory } from "@common/anki";
import { errorMessage } from "@common/error";
import { t } from "@common/i18n";
import type {
  AiExplainMode,
  LookupRequest,
  WordEntry,
  WordLookupResult,
  WordLookupSource,
} from "@common/lookup";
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

  constructor(
    private readonly store: LookupStore,
    readonly mode: AiExplainMode,
  ) {}

  generate(force = false) {
    if (this.disposed || (this.controller && !this.controller.signal.aborted)) return;
    const controller = new AbortController();
    this.controller = controller;
    batch(() => {
      this.streamed.value = "";
      this.phase.value = "loading";
      this.error.value = undefined;
    });

    return this.store
      .explain(
        this.mode,
        controller.signal,
        (content) => {
          if (this.controller === controller && !controller.signal.aborted) {
            this.streamed.value = content;
          }
        },
        force,
      )
      .then((entry) => {
        if (this.controller !== controller || controller.signal.aborted) return;
        batch(() => {
          this.draft.value = entry.explanation;
          this.editing.value = false;
        });
      })
      .catch((reason: unknown) => {
        if (this.controller === controller && !controller.signal.aborted) {
          this.error.value = errorMessage(reason);
        }
      })
      .finally(() => {
        if (this.controller !== controller) return;
        this.controller = undefined;
        if (controller.signal.aborted) return;
        batch(() => {
          this.streamed.value = "";
          this.phase.value = "done";
        });
      });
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
  readonly aiMode = signal<AiExplainMode>("language");
  readonly context;
  private readonly aiStates: Record<AiExplainMode, AiLookupState>;

  readonly ai = computed(() => this.aiStates[this.aiMode.value]);
  readonly isAiSelected = computed(() => this.selectedId.value === AI_SOURCE_ID);
  readonly selectedWord = computed(
    () =>
      this.results.value.find((item) => item.providerId === this.selectedId.value) ??
      this.results.value[0],
  );
  readonly sourceTabs = computed<SourceTab[]>(() => {
    const aiStatus = this.ai.value.status.value;
    return [
      {
        id: AI_SOURCE_ID,
        label: "AI",
        icon: Sparkles,
        iconClass: aiStatus === "pending" ? "fill-current animate-pulse" : "fill-current",
        state: aiStatus,
        statusLabel: t(AI_STATUS_KEYS[aiStatus]),
      },
      ...this.results.value.map(toSourceTab),
    ];
  });

  readonly memory = signal<WordMemory[]>([]);
  readonly lookupCount = signal(0);

  private manualSelection = false;
  private disposed = false;
  private memoryController?: AbortController;

  constructor(
    readonly request: LookupRequest,
    private readonly services: Pick<IAppServices, "config" | "dictionary" | "ai" | "anki">,
  ) {
    this.context = signal(request.context?.context ?? "");
    this.aiStates = {
      language: new AiLookupState(this, "language"),
      domain: new AiLookupState(this, "domain"),
    };

    services.config.syncIfStale();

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

    if (request.text.trim().length > 0 && request.text.trim().length <= 64) {
      void this.refreshMemory();
      void services.anki.recordLookup(request.text, request.context?.context).then((count) => {
        if (!this.disposed && count > this.lookupCount.peek()) {
          this.lookupCount.value = count;
        }
      });
    }
  }

  refreshMemory() {
    this.memoryController?.abort();
    const controller = new AbortController();
    this.memoryController = controller;
    return this.services.anki.getWordMemory(this.request.text, controller.signal).then(
      (result) => {
        if (!this.disposed && !controller.signal.aborted) {
          batch(() => {
            this.memory.value = result.notes;
            this.lookupCount.value = Math.max(this.lookupCount.peek(), result.lookupCount);
          });
        }
      },
      () => undefined,
    );
  }

  select(id: string) {
    this.manualSelection = true;
    this.selectedId.value = id;
    if (id === AI_SOURCE_ID && this.ai.peek().phase.peek() === "idle") {
      void this.ai.peek().generate();
    }
  }

  selectAiMode(mode: AiExplainMode) {
    if (this.aiMode.peek() === mode) return;
    this.aiMode.value = mode;
    const state = this.aiStates[mode];
    if (state.phase.peek() === "idle") {
      void state.generate();
    }
  }

  explain(
    mode: AiExplainMode,
    signal: AbortSignal,
    onContent: (content: string) => void,
    force = false,
  ) {
    return this.services.ai.explain(
      {
        text: this.request.text,
        context: { context: this.context.peek(), lang: this.request.context?.lang ?? "" },
      },
      { mode, force, signal, onContent },
    );
  }

  dispose() {
    this.disposed = true;
    this.memoryController?.abort();
    this.aiStates.language.dispose();
    this.aiStates.domain.dispose();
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
