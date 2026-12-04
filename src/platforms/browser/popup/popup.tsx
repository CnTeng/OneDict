import { i18n } from "@common/i18n";
import type { LookupRequest, WordLookupTask } from "@common/types";
import { SearchBar } from "@views/components/search-bar";
import { LookupPanel } from "@views/lookup";
import { ServicesProvider, useServices } from "@views/services";
import { render } from "preact";
import { useState } from "preact/hooks";
import { createAppServices } from "../app";

function PopupApp() {
  const { dictionary } = useServices();
  const [lookup, setLookup] = useState<{
    id: number;
    request: LookupRequest;
    tasks: WordLookupTask[];
  }>();

  return (
    <div
      class="border-border/60 bg-background/96 text-foreground flex h-12 min-h-0 flex-col overflow-hidden border shadow-lg backdrop-blur-sm transition-[height] duration-300 ease-out data-[state=expanded]:h-120"
      data-state={lookup ? "expanded" : "collapsed"}
    >
      <SearchBar
        onOpenSettings={() => void chrome.runtime.openOptionsPage()}
        onSearch={(text) => {
          const request = { text };
          const tasks = dictionary.lookup(request);
          setLookup((current) => ({ id: (current?.id ?? 0) + 1, request, tasks }));
        }}
      />
      <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <LookupPanel key={lookup?.id} tasks={lookup?.tasks} request={lookup?.request} />
      </div>
    </div>
  );
}

function init() {
  void i18n.changeLanguage(chrome.i18n.getUILanguage());
  document.documentElement.lang = i18n.resolvedLanguage ?? "en";
  const app = document.createElement("div");
  render(
    <ServicesProvider services={createAppServices()}>
      <PopupApp />
    </ServicesProvider>,
    app,
  );
  document.body.append(app);
  window.addEventListener(
    "pagehide",
    () => {
      render(null, app);
      app.remove();
    },
    { once: true },
  );
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
