import { t } from "@common/i18n";
import type { LookupRequest } from "@common/lookup";
import { extractContext } from "@common/selection";
import { autoUpdate, computePosition, flip, inline, offset, shift } from "@floating-ui/dom";
import { useSignal, useSignalEffect } from "@preact/signals";
import { Search } from "lucide-preact";
import type { DOMAttributes } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

const positionOptions = {
  placement: "right-start" as const,
  strategy: "fixed" as const,
  middleware: [inline(), offset(8), flip(), shift({ padding: 8 })],
};

export function ContentPopover({ host }: { host: HTMLElement }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const lookup = useSignal<{ range: Range; request: LookupRequest }>();
  const floating = useSignal<HTMLElement>();

  const popoverEvents: DOMAttributes<HTMLElement> = {
    onBeforeToggle: ({ currentTarget }) => {
      currentTarget.style.visibility = "hidden";
    },
    onToggle: ({ currentTarget, newState }) => {
      if (newState === "open") floating.value = currentTarget;
      else if (floating.peek() === currentTarget) floating.value = undefined;
    },
  };

  useSignalEffect(() => {
    const element = floating.value;
    const current = lookup.value;
    if (!element || !current) return;
    const { range } = current;
    const reference = {
      getBoundingClientRect: () => range.getBoundingClientRect(),
      getClientRects: () => range.getClientRects() ?? [],
      contextElement:
        range.commonAncestorContainer instanceof Element
          ? range.commonAncestorContainer
          : (range.commonAncestorContainer.parentElement ?? document.documentElement),
    };
    element.style.visibility = "hidden";
    return autoUpdate(reference, element, () => {
      if (lookup.peek() !== current || !element.matches(":popover-open")) return;
      if (range.collapsed || !range.getClientRects()?.length) {
        element.hidePopover();
        return;
      }
      void computePosition(reference, element, positionOptions).then(({ x, y }) => {
        if (lookup.peek() !== current || !element.matches(":popover-open")) return;
        Object.assign(element.style, { left: `${x}px`, top: `${y}px`, visibility: "visible" });
      });
    });
  });

  useLayoutEffect(() => {
    const button = buttonRef.current;
    const frame = frameRef.current;
    if (!button || !frame) return;

    const controller = new AbortController();
    const options = { signal: controller.signal };
    let frameReady = false;
    let sentRequest: LookupRequest | undefined;

    const sendLookup = () => {
      const request = lookup.peek()?.request;
      if (!frameReady || !request || !frame.matches(":popover-open")) return;
      if (sentRequest === request) return;
      frame.contentWindow?.postMessage({ action: "onedict:lookup", data: request }, frame.src);
      sentRequest = request;
    };

    window.addEventListener(
      "pointerdown",
      (event) => {
        if (!event.composedPath().includes(host) && button.matches(":popover-open")) {
          button.hidePopover();
        }
      },
      { ...options, capture: true },
    );
    document.addEventListener(
      "selectionchange",
      () => {
        if (!button.matches(":popover-open")) return;
        const selection = document.getSelection();
        if (selection?.type !== "Range" || !selection.toString().trim()) {
          button.hidePopover();
        }
      },
      options,
    );
    window.addEventListener(
      "click",
      (event) => {
        if (event.button !== 0 || event.composedPath().includes(host)) return;
        const selection = document.getSelection();
        if (selection?.type !== "Range") return;
        const text = selection.toString().trim();
        const range = selection.getRangeAt(0).cloneRange();
        if (!text || !range.getClientRects()?.length) return;
        const lang = document.documentElement.lang;
        frame.hidePopover();
        lookup.value = {
          range,
          request: { text, context: extractContext(range, lang) ?? { context: "", lang } },
        };
        button.showPopover();
      },
      { ...options, capture: true },
    );
    button.addEventListener(
      "click",
      () => {
        button.hidePopover();
        frame.showPopover();
      },
      options,
    );
    window.addEventListener(
      "message",
      (event) => {
        if (event.source === frame.contentWindow && event.data === "onedict:close")
          frame.hidePopover();
      },
      options,
    );
    frame.addEventListener(
      "load",
      () => {
        frameReady = true;
        sentRequest = undefined;
        sendLookup();
      },
      options,
    );
    frame.addEventListener("toggle", sendLookup, options);
    return () => controller.abort();
  }, [host, lookup]);

  return (
    <>
      <button
        {...popoverEvents}
        ref={buttonRef}
        type="button"
        class="onedict-floating-btn"
        popover="hint"
        title={t("search.lookup")}
        onMouseDown={(event) => event.preventDefault()}
      >
        <Search size={16} strokeWidth={2.25} />
      </button>
      <iframe
        {...popoverEvents}
        ref={frameRef}
        src={chrome.runtime.getURL("platforms/browser/content/frame.html")}
        title={t("search.lookup")}
        class="onedict-popover"
        popover="auto"
        loading="lazy"
      />
    </>
  );
}
