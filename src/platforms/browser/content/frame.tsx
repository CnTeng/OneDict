import type { LookupRequest } from "@common/types";
import { lookupRequestSchema } from "@common/types/lookup";
import { LookupPanel } from "@views/lookup";
import { useLayoutEffect, useState } from "preact/hooks";
import * as z from "zod";
import { mountPage } from "../mount";

const lookupMessageSchema = z.object({
  action: z.literal("onedict:lookup"),
  data: lookupRequestSchema,
});

function FrameApp() {
  const [request, setRequest] = useState<LookupRequest>();

  useLayoutEffect(() => {
    const controller = new AbortController();
    window.addEventListener(
      "message",
      (event: MessageEvent) => {
        if (event.source !== window.parent) return;
        const message = lookupMessageSchema.safeParse(event.data);
        if (message.success) setRequest(message.data.data);
      },
      { signal: controller.signal },
    );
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
  }, []);

  return <LookupPanel request={request} />;
}

mountPage(<FrameApp />, {
  class: "bg-background text-foreground flex h-full min-h-0 flex-col overflow-hidden",
});
