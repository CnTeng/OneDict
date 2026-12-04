import type { LookupRequest } from "@common/lookup";
import { LookupPanel } from "@views/lookup";
import { useState } from "preact/hooks";
import { mountPage } from "../mount";
import { SearchBar } from "./search-bar";

function PopupApp() {
  const [request, setRequest] = useState<LookupRequest>();

  return (
    <div
      class="border-border/60 bg-background/96 text-foreground flex h-12 min-h-0 flex-col overflow-hidden border shadow-lg backdrop-blur-sm transition-[height] duration-300 ease-out data-[state=expanded]:h-120"
      data-state={request ? "expanded" : "collapsed"}
    >
      <SearchBar
        onOpenSettings={() => void chrome.runtime.openOptionsPage()}
        onSearch={(text) => setRequest({ text })}
      />
      <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <LookupPanel request={request} />
      </div>
    </div>
  );
}

mountPage(<PopupApp />);
