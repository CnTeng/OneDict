import { errorMessage } from "@common/error";
import { t } from "@common/i18n";
import type { IConfigStore } from "@common/services";
import { batch, computed, signal, useSignalEffect } from "@preact/signals";
import { useEffect, useMemo } from "preact/hooks";
import type * as z from "zod";

export type SettingsAction = "save" | "test" | "fetch" | "template" | "connect";

export interface SettingsStatus {
  level: "success" | "error" | "info";
  message: string;
}

interface ActionMessages<T> {
  pending: string;
  success: string | ((result: T) => string);
  onSuccess?: (result: T) => void;
}

export class SettingsStore<T extends Record<string, unknown>> {
  readonly config;
  readonly saved;
  readonly loading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  readonly busy = signal<SettingsAction | undefined>(undefined);
  readonly status = signal<SettingsStatus | undefined>(undefined);
  readonly dirty;

  private current?: { action: SettingsAction; controller: AbortController };
  private statusTimer?: ReturnType<typeof setTimeout>;
  private unsubscribe?: () => void;
  private disposed = false;

  constructor(
    private readonly configStore: IConfigStore<T>,
    private readonly schema: z.ZodType<T>,
  ) {
    const initial = schema.parse(undefined);
    this.config = signal<T>(initial);
    this.saved = signal<T>(initial);
    this.dirty = computed(
      () => JSON.stringify(this.config.value) !== JSON.stringify(this.saved.value),
    );

    let changed = false;
    this.unsubscribe = configStore.onDidChange((next) => {
      if (this.disposed) return;
      changed = true;
      batch(() => {
        if (!this.dirty.peek()) this.config.value = next;
        this.saved.value = next;
      });
    });

    void configStore.get().then(
      (next) => {
        if (this.disposed) return;
        batch(() => {
          if (!changed) {
            this.config.value = next;
            this.saved.value = next;
          }
          this.loading.value = false;
        });
      },
      (error: unknown) => {
        if (this.disposed) return;
        batch(() => {
          this.loadError.value = errorMessage(error);
          this.loading.value = false;
        });
      },
    );
  }

  change(patch: Partial<T>) {
    const busy = this.busy.peek();
    if (busy && busy !== "fetch") return;
    this.clearStatus();
    this.config.value = { ...this.config.peek(), ...patch };
  }

  commit(next: T) {
    batch(() => {
      this.config.value = next;
      this.saved.value = next;
    });
  }

  reset() {
    if (this.busy.peek()) return;
    batch(() => {
      this.showStatus("info", t("settings.restored"));
      this.config.value = this.schema.parse(undefined);
    });
  }

  save() {
    return this.runWithConfig("save", (next) => this.configStore.set(next));
  }

  test(operation: (next: T, signal: AbortSignal) => Promise<unknown>) {
    return this.runWithConfig("test", operation);
  }

  showStatus(level: SettingsStatus["level"], message: string) {
    clearTimeout(this.statusTimer);
    this.status.value = { level, message };
    if (level === "success") {
      this.statusTimer = setTimeout(() => {
        if (!this.disposed) this.status.value = undefined;
      }, 3000);
    }
  }

  clearStatus() {
    clearTimeout(this.statusTimer);
    this.status.value = undefined;
  }

  cancel(action?: SettingsAction) {
    if (!this.current || (action && this.current.action !== action)) return;
    this.current.controller.abort();
    this.current = undefined;
    this.busy.value = undefined;
  }

  runAction<R>(
    action: SettingsAction,
    operation: (signal: AbortSignal) => Promise<R>,
    messages: ActionMessages<R>,
  ) {
    if (this.disposed || this.current) return Promise.resolve();
    const request = { action, controller: new AbortController() };
    const { signal } = request.controller;
    this.current = request;
    batch(() => {
      this.busy.value = action;
      this.showStatus("info", messages.pending);
    });

    return operation(signal)
      .then((result) => {
        if (this.disposed || signal.aborted) return;
        if (this.current === request) {
          this.current = undefined;
          this.busy.value = undefined;
        }
        messages.onSuccess?.(result);
        this.showStatus(
          "success",
          typeof messages.success === "string" ? messages.success : messages.success(result),
        );
      })
      .catch((error: unknown) => {
        if (!this.disposed && !signal.aborted) this.showStatus("error", errorMessage(error));
      })
      .finally(() => {
        if (this.current !== request) return;
        this.current = undefined;
        if (!this.disposed && !signal.aborted) this.busy.value = undefined;
      });
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.statusTimer);
    this.current?.controller.abort();
    this.current = undefined;
    this.unsubscribe?.();
  }

  private runWithConfig(
    action: "save" | "test",
    operation: (next: T, signal: AbortSignal) => Promise<unknown>,
  ) {
    return this.runAction(
      action,
      async (signal) => {
        const parsed = this.schema.safeParse(this.config.peek());
        if (!parsed.success)
          throw new Error(parsed.error.issues[0]?.message ?? t("settings.check"));
        await operation(parsed.data, signal);
        return parsed.data;
      },
      {
        pending: t(action === "save" ? "settings.saving" : "settings.testing"),
        success: t(action === "save" ? "settings.saved" : "settings.connected"),
        onSuccess:
          action === "save"
            ? (next) => {
                batch(() => {
                  this.config.value = next;
                  this.saved.value = next;
                });
              }
            : undefined,
      },
    );
  }
}

export function useSettingsStore<T extends Record<string, unknown>>(
  configStore: IConfigStore<T>,
  schema: z.ZodType<T>,
  onDirtyChange?: (dirty: boolean) => void,
) {
  const store = useMemo(() => new SettingsStore(configStore, schema), [configStore, schema]);
  useSignalEffect(() => {
    onDirtyChange?.(store.dirty.value);
  });
  useEffect(() => () => store.dispose(), [store]);
  return store;
}
