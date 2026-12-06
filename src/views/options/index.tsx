import { t } from "@common/i18n";
import { useServices } from "@views/services";
import { cn } from "cn";
import { Cloud, Info, type LucideIcon, Sparkles, Star } from "lucide-preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { AboutSettings } from "./about";
import { AiSettings } from "./ai";
import { AnkiSettings } from "./anki";
import { ServerSettings } from "./server";

const sections: readonly { id: string; label: string; icon: LucideIcon }[] = [
  { id: "server", label: "server.title", icon: Cloud },
  { id: "ai", label: "ai.title", icon: Sparkles },
  { id: "anki", label: "anki.title", icon: Star },
  { id: "about", label: "about.title", icon: Info },
];

interface OptionsPageProps {
  onOpenLink?: (url: string) => void;
}

export function OptionsPage({ onOpenLink }: OptionsPageProps) {
  const { config } = useServices();
  const [selectedId, setSelectedId] = useState("server");
  const [dirty, setDirty] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void config.syncWithServer(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, [config]);

  useEffect(() => {
    const view = root.current?.ownerDocument.defaultView;
    if (!dirty || !view) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    view.addEventListener("beforeunload", beforeUnload);
    return () => view.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);

  const selectSection = (id: string) => {
    if (id === selectedId) return;
    if (dirty && !root.current?.ownerDocument.defaultView?.confirm(t("settings.discard"))) return;
    setDirty(false);
    setSelectedId(id);
  };

  return (
    <div
      ref={root}
      class="bg-background border-border text-foreground flex w-full flex-col overflow-hidden rounded-3xl border shadow-sm sm:flex-row"
    >
      <nav
        aria-label={t("settings.sections")}
        class="bg-surface-low border-border/70 flex shrink-0 gap-1 overflow-x-auto border-b p-2.5 sm:w-40 sm:flex-col sm:border-r sm:border-b-0 sm:p-3"
      >
        {sections.map(({ id, label, icon: Icon }) => {
          const selected = id === selectedId;
          return (
            <button
              key={id}
              type="button"
              aria-current={selected ? "page" : undefined}
              onClick={() => selectSection(id)}
              class={cn(
                "focus-visible:ring-ring inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full px-3.5 py-2 text-sm font-medium transition-[background-color,color] outline-none focus-visible:ring-2",
                selected
                  ? "bg-primary-container text-primary-container-foreground"
                  : "text-muted-foreground hover:bg-surface-high hover:text-foreground",
              )}
            >
              <Icon class="size-4 shrink-0" />
              <span class="truncate">{t(label)}</span>
            </button>
          );
        })}
      </nav>

      <main key={selectedId} class="animate-sidebar-enter min-w-0 flex-1 px-5 py-6 sm:px-7">
        {selectedId === "server" ? (
          <ServerSettings onDirtyChange={setDirty} onOpenLink={onOpenLink} />
        ) : selectedId === "ai" ? (
          <AiSettings onDirtyChange={setDirty} />
        ) : selectedId === "anki" ? (
          <AnkiSettings onDirtyChange={setDirty} />
        ) : (
          <AboutSettings onOpenLink={onOpenLink} />
        )}
      </main>
    </div>
  );
}
