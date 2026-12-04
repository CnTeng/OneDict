import { t } from "@common/i18n";
import type { LookupRequest } from "@common/lookup";
import { useServices } from "@views/services";
import { Editor } from "@views/ui/editor";
import { Sidebar, SidebarPanel } from "@views/ui/sidebar";
import { LoaderCircle, Sparkles } from "lucide-preact";
import { useEffect, useMemo } from "preact/hooks";
import { StatusMessage } from "./status";
import { AI_SOURCE_ID, LookupStore } from "./store";
import { TextLookup } from "./text";
import { WordLookup } from "./word";

export function LookupPanel({ request }: { request?: LookupRequest }) {
  const services = useServices();
  const store = useMemo(
    () => (request ? new LookupStore(request, services) : undefined),
    [request, services],
  );

  useEffect(() => () => store?.dispose(), [store]);

  if (!store) return <StatusMessage message={t("lookup.loading")} icon={LoaderCircle} spin />;

  const isAi = store.isAiSelected.value;
  const selected = store.selectedWord.value;

  return (
    <Sidebar
      ariaLabel={t("lookup.sources")}
      items={store.sidebarItems.value}
      selectedId={isAi ? AI_SOURCE_ID : (selected?.providerId ?? "")}
      onSelect={(id) => store.select(id)}
    >
      <header class="border-border/80 bg-background/95 flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
        <h2 class="text-foreground min-w-0 truncate text-[1.1rem] leading-tight font-semibold tracking-tight">
          {store.request.text}
        </h2>
        <span class="text-muted-foreground min-w-0 truncate text-xs font-medium">
          {store.activeLabel.value}
        </span>
      </header>

      <SidebarPanel itemId={AI_SOURCE_ID} class="overflow-hidden">
        <TextLookup store={store} />
      </SidebarPanel>
      <SidebarPanel key={selected?.providerId} itemId={selected?.providerId} active={!isAi}>
        {store.results.value.length === 0 ? (
          <StatusMessage message={t("lookup.aiHint")} icon={Sparkles} />
        ) : (
          <WordLookup store={store} result={selected} />
        )}
      </SidebarPanel>

      <div class="border-border/80 bg-muted/80 shrink-0 border-t">
        <Editor
          value={store.context.value}
          ariaLabel={t("context.label")}
          placeholder={t("context.placeholder")}
          onChanged={(value) => {
            store.context.value = value;
          }}
          class="h-[20%] min-h-24"
        />
      </div>
    </Sidebar>
  );
}
