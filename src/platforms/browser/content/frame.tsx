import { i18n } from "@common/i18n";
import type { IAppServices, LookupRequest, WordLookupTask } from "@common/types";
import { lookupRequestSchema } from "@common/types/lookup";
import { LookupPanel } from "@views/lookup";
import { render } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import * as z from "zod";
import { createAppServices } from "../app";

const lookupMessageSchema = z.object({
  action: z.literal("onedict:lookup"),
  data: lookupRequestSchema,
});

function FrameApp({ services }: { services: IAppServices }) {
  const [lookup, setLookup] = useState<{
    id: number;
    request: LookupRequest;
    tasks: WordLookupTask[];
  }>();

  useLayoutEffect(() => {
    const controller = new AbortController();
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      const message = lookupMessageSchema.safeParse(event.data);
      if (!message.success) return;
      const request = message.data.data;
      const tasks = services.dictionary.lookup(request);
      setLookup((current) => ({
        id: (current?.id ?? 0) + 1,
        request,
        tasks,
      }));
    };
    window.addEventListener("message", onMessage, { signal: controller.signal });
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if (document.querySelector(":modal, :popover-open")) return;
        window.parent.postMessage("onedict:close", "*");
      },
      { signal: controller.signal },
    );
    return () => controller.abort();
  }, [services]);

  return (
    <LookupPanel
      key={lookup?.id}
      audioService={services.audio}
      tasks={lookup?.tasks}
      request={lookup?.request}
      ankiService={services.anki}
      aiService={services.ai}
    />
  );
}

const app = document.createElement("div");
app.className = "bg-background text-foreground flex h-full min-h-0 flex-col overflow-hidden";
const services = createAppServices();
void i18n.changeLanguage(chrome.i18n.getUILanguage());
document.documentElement.lang = i18n.resolvedLanguage ?? "en";
render(<FrameApp services={services} />, app);
document.body.append(app);
window.addEventListener(
  "pagehide",
  () => {
    render(null, app);
  },
  { once: true },
);
