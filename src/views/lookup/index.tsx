import type { WordMemory } from "@common/anki";
import { t } from "@common/i18n";
import type { LookupRequest } from "@common/lookup";
import { WordMetadata } from "@views/card/metadata";
import { useServices } from "@views/services";
import { Editor } from "@views/ui/editor";
import { cn } from "cn";
import { BookCheck, History, LoaderCircle, Sparkles } from "lucide-preact";
import { useEffect, useId, useMemo, useRef } from "preact/hooks";
import { StatusMessage } from "./status";
import { AI_SOURCE_ID, LookupStore, type SourceTab } from "./store";
import { TextLookup } from "./text";
import { WordLookup } from "./word";

function SourceTabs({
  tabs,
  selectedId,
  onSelect,
}: {
  tabs: readonly SourceTab[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const id = useId();

  return (
    <div
      role="tablist"
      aria-label={t("lookup.sources")}
      class="glass-subtle border-border/60 flex shrink-0 scrollbar-none items-center gap-1 overflow-x-auto border-b px-3 py-1.5 [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab) => {
        const selected = tab.id === selectedId;
        const isAiTab = tab.id === AI_SOURCE_ID;
        const Icon = tab.icon;
        const ready = tab.state === "ready";
        const label = tab.statusLabel ? `${tab.label}: ${tab.statusLabel}` : tab.label;

        return (
          <button
            key={tab.id}
            id={`${id}-${tab.id}`}
            role="tab"
            type="button"
            aria-selected={selected}
            title={label}
            onClick={() => onSelect(tab.id)}
            class={cn(
              "focus-visible:ring-ring inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-[background-color,color,transform] outline-none focus-visible:ring-2 active:scale-95",
              selected
                ? isAiTab
                  ? "ai-tab-active"
                  : "bg-primary-container text-primary-container-foreground"
                : "text-muted-foreground hover:bg-foreground/8 hover:text-foreground",
              tab.state === "error" && !selected && "text-destructive",
            )}
          >
            {Icon ? (
              <Icon class={cn("size-3.5 shrink-0", tab.iconClass)} />
            ) : (
              <img
                alt=""
                src={tab.iconUrl}
                class={cn("size-3.5 shrink-0 rounded-xs object-contain", !ready && "opacity-55")}
              />
            )}
            <span class="max-w-24 truncate">{tab.label}</span>
            {tab.state === "pending" && (
              <span class="bg-primary/70 size-1.5 shrink-0 animate-pulse rounded-full" />
            )}
            {tab.state === "error" && (
              <span class="bg-destructive size-1.5 shrink-0 rounded-full" />
            )}
          </button>
        );
      })}
    </div>
  );
}

function MemoryBadge({ notes, lookupCount }: { notes: WordMemory[]; lookupCount: number }) {
  if (notes.length === 0) {
    if (lookupCount < 2) return null;
    const label = t("anki.memoryLookups", { count: lookupCount });
    return (
      <span
        title={label}
        class="bg-muted text-muted-foreground ring-border/60 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ring-1 ring-inset"
      >
        <History class="size-3 shrink-0 stroke-[2]" />
        <span>{label}</span>
      </span>
    );
  }
  const best = notes[0];
  const maxLapses = Math.max(...notes.map((n) => n.lapses));

  const isLeech = maxLapses >= 2;
  const label = isLeech
    ? t("anki.memoryLapses", { count: maxLapses })
    : best.state === "mature"
      ? t("anki.memoryMature", { days: best.intervalDays })
      : best.state === "young"
        ? t("anki.memoryYoung", { days: best.intervalDays })
        : best.state === "learning" || best.state === "relearning"
          ? t("anki.memoryLearning")
          : best.state === "suspended"
            ? t("anki.memorySuspended")
            : t("anki.memoryInAnki");

  const tone = isLeech
    ? "bg-destructive/12 text-destructive ring-destructive/20"
    : best.state === "mature"
      ? "bg-success/12 text-success ring-success/20"
      : best.state === "young" || best.state === "learning" || best.state === "relearning"
        ? "bg-primary-container/80 text-primary-container-foreground ring-primary/15"
        : "bg-muted text-muted-foreground ring-border/60";

  return (
    <span
      title={label}
      class={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ring-1 ring-inset",
        tone,
      )}
    >
      <BookCheck class="size-3 shrink-0 stroke-[2]" />
      <span>{label}</span>
    </span>
  );
}

export function LookupPanel({ request }: { request?: LookupRequest }) {
  const services = useServices();
  const panelRef = useRef<HTMLDivElement>(null);
  const store = useMemo(
    () => (request ? new LookupStore(request, services) : undefined),
    [request, services],
  );

  useEffect(() => () => store?.dispose(), [store]);

  useEffect(() => {
    const win = panelRef.current?.ownerDocument.defaultView;
    if (!store || !win) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      const index = Number(event.key) - 1;
      const target = store.sourceTabs.peek()[index];
      if (!target) return;
      event.preventDefault();
      store.select(target.id);
    };
    win.addEventListener("keydown", onKeyDown);
    return () => win.removeEventListener("keydown", onKeyDown);
  }, [store]);

  if (!store) return <StatusMessage message={t("lookup.loading")} icon={LoaderCircle} spin />;

  const isAi = store.isAiSelected.value;
  const selected = store.selectedWord.value;
  const metadata =
    !isAi && selected?.result.status === "found" ? selected.result.entry.metadata : undefined;
  const hasMetadata = Boolean(
    metadata && ((metadata.tags?.length ?? 0) > 0 || (metadata.frequency ?? 0) > 0),
  );

  return (
    <div ref={panelRef} class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <header class="glass-subtle flex shrink-0 items-center justify-between gap-3 px-4 pt-3 pb-1">
        <div class={cn("flex min-w-0 items-center gap-2", hasMetadata && "max-w-[60%] shrink-0")}>
          <h2 class="text-foreground min-w-0 truncate text-lg leading-tight font-medium tracking-tight">
            {store.request.text}
          </h2>
          <MemoryBadge notes={store.memory.value} lookupCount={store.lookupCount.value} />
        </div>
        {metadata && (
          <WordMetadata
            metadata={metadata}
            class="min-w-0 scrollbar-none flex-nowrap overflow-x-auto [&::-webkit-scrollbar]:hidden"
          />
        )}
      </header>

      <SourceTabs
        tabs={store.sourceTabs.value}
        selectedId={isAi ? AI_SOURCE_ID : (selected?.providerId ?? "")}
        onSelect={(id) => store.select(id)}
      />

      <div
        role="tabpanel"
        hidden={!isAi}
        class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        <TextLookup store={store} />
      </div>
      <div
        role="tabpanel"
        key={selected?.providerId}
        hidden={isAi}
        class="animate-sidebar-enter flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        {store.results.value.length === 0 ? (
          <StatusMessage message={t("lookup.aiHint")} icon={Sparkles} />
        ) : (
          <WordLookup store={store} result={selected} />
        )}
      </div>

      <div class="glass-subtle border-border/60 shrink-0 border-t">
        <Editor
          value={store.context.value}
          ariaLabel={t("context.label")}
          placeholder={t("context.placeholder")}
          onChanged={(value) => {
            store.context.value = value;
          }}
          class="h-20"
        />
      </div>
    </div>
  );
}
