import { t } from "@common/i18n";
import type { IFileService } from "@common/services";

export class BrowserFileService implements IFileService {
  read(extension: string, signal?: AbortSignal): Promise<string> {
    signal?.throwIfAborted();
    const input = document.createElement("input");
    input.type = "file";
    input.accept = extension ? `.${extension}` : "";
    input.hidden = true;
    document.body.append(input);

    const cleanup = new AbortController();
    return new Promise<File>((resolve, reject) => {
      const opts = { once: true, signal: cleanup.signal };
      signal?.addEventListener("abort", () => reject(signal.reason), opts);
      input.addEventListener("cancel", () => reject(new Error(t("file.canceled"))), opts);
      input.addEventListener(
        "change",
        () => {
          const file = input.files?.[0];
          if (file) resolve(file);
          else reject(new Error(t("file.canceled")));
        },
        opts,
      );
      input.click();
    })
      .then((file) => file.text())
      .then((content) => {
        signal?.throwIfAborted();
        return content;
      })
      .finally(() => {
        cleanup.abort();
        input.remove();
      });
  }

  async write(filename: string, content: string, signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted();
    const url = URL.createObjectURL(new Blob([content], { type: "application/octet-stream" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
