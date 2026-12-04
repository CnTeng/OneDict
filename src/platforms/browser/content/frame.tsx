import type { LookupRequest, WordLookupTask } from "@common/types";
import { lookupRequestSchema } from "@common/types/lookup";
import { LookupPanel } from "@views/lookup";
import { useServices } from "@views/services";
import { useLayoutEffect, useState } from "preact/hooks";
import * as z from "zod";
import { mountPage } from "../mount";

const lookupMessageSchema = z.object({
  action: z.literal("onedict:lookup"),
  data: lookupRequestSchema,
});

function FrameApp() {
  const { dictionary } = useServices();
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
      const tasks = dictionary.lookup(request);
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
  }, [dictionary]);

  return <LookupPanel key={lookup?.id} tasks={lookup?.tasks} request={lookup?.request} />;
}

mountPage(<FrameApp />, {
  class: "bg-background text-foreground flex h-full min-h-0 flex-col overflow-hidden",
});
