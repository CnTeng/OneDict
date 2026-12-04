import { i18n } from "@common/i18n";
import { ServicesProvider } from "@views/services";
import { type ComponentChildren, render } from "preact";
import { createAppServices } from "./app";

export function mountPage(
  content: ComponentChildren,
  options?: { class?: string; title?: () => string },
) {
  const mount = () => {
    void i18n.changeLanguage(chrome.i18n.getUILanguage());
    document.documentElement.lang = i18n.resolvedLanguage ?? "en";
    if (options?.title) document.title = options.title();

    const root = document.createElement("div");
    if (options?.class) root.className = options.class;
    render(<ServicesProvider services={createAppServices()}>{content}</ServicesProvider>, root);
    document.body.append(root);

    window.addEventListener(
      "pagehide",
      () => {
        render(null, root);
        root.remove();
      },
      { once: true },
    );
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
}
