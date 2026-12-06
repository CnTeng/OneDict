import { t } from "@common/i18n";
import { Button } from "@views/ui/button";
import { cn } from "cn";
import { CircleCheck, Info, PlugZap, RotateCcw, Save, TriangleAlert, X } from "lucide-preact";
import type { ComponentChildren } from "preact";
import type { SettingsStatus, SettingsStore } from "./store";

const statusClasses: Record<SettingsStatus["level"], string> = {
  success: cn("border-success/35 text-success"),
  error: cn("border-destructive/35 text-destructive"),
  info: cn("border-border text-foreground"),
};

const statusIcons = {
  success: CircleCheck,
  error: TriangleAlert,
  info: Info,
};

export function SettingsNotice({
  status,
  onDismiss,
}: {
  status?: SettingsStatus;
  onDismiss?: () => void;
}) {
  if (!status) return null;
  const Icon = statusIcons[status.level];
  return (
    <div
      role={status.level === "error" ? "alert" : "status"}
      class={cn(
        "bg-background/95 fixed bottom-5 left-1/2 z-50 flex max-w-[min(92vw,28rem)] -translate-x-1/2 items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-sm shadow-lg backdrop-blur-md",
        statusClasses[status.level],
      )}
    >
      <Icon class="size-4 shrink-0" />
      <span class="text-foreground min-w-0 leading-snug">{status.message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          class="text-muted-foreground hover:text-foreground -mr-1 ml-0.5 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors"
        >
          <X class="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function SettingsRow({
  label,
  htmlFor,
  description,
  children,
}: {
  label: string;
  htmlFor?: string;
  description?: string;
  children: ComponentChildren;
}) {
  if (htmlFor) {
    return (
      <div class="space-y-2 p-4">
        <div class="space-y-0.5">
          <label class="text-foreground block text-sm font-medium" for={htmlFor}>
            {label}
          </label>
          {description && (
            <p class="text-muted-foreground text-xs leading-relaxed">{description}</p>
          )}
        </div>
        <div class="min-w-0">{children}</div>
      </div>
    );
  }
  return (
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3">
      <div class="min-w-0 space-y-0.5">
        <span class="text-foreground text-sm font-medium">{label}</span>
        {description && <p class="text-muted-foreground text-xs leading-relaxed">{description}</p>}
      </div>
      <div class="min-w-0">{children}</div>
    </div>
  );
}

export function SettingsLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ComponentChildren;
}) {
  return (
    <section class="space-y-4">
      <div class="space-y-1">
        <h2 class="text-foreground text-xl font-semibold">{title}</h2>
        <p class="text-muted-foreground text-sm">{description}</p>
      </div>
      {children}
    </section>
  );
}

interface SettingsPageProps<T extends Record<string, unknown>> {
  title: string;
  description: string;
  store: SettingsStore<T>;
  onTest: (config: T, signal: AbortSignal) => Promise<unknown>;
  allowEditingWhileFetching?: boolean;
  footerActions?: ComponentChildren;
  children: ComponentChildren;
}

export function SettingsPage<T extends Record<string, unknown>>({
  title,
  description,
  store,
  onTest,
  allowEditingWhileFetching = false,
  footerActions,
  children,
}: SettingsPageProps<T>) {
  const loading = store.loading.value;
  const dirty = store.dirty.value;
  const loadError = store.loadError.value;
  const status = store.status.value;
  const busy = store.busy.value;

  if (loading) {
    return <p class="text-muted-foreground text-sm">{t("settings.loading", { title })}</p>;
  }

  return (
    <SettingsLayout title={title} description={description}>
      <SettingsNotice status={status} onDismiss={() => store.clearStatus()} />
      {loadError ? (
        <p role="alert" class="text-destructive text-sm">
          {t("settings.loadFailed", { title, error: loadError })}
        </p>
      ) : (
        <form
          aria-label={title}
          class="space-y-4"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            if (dirty && !busy) void store.save();
          }}
        >
          <fieldset
            disabled={Boolean(busy) && !(allowEditingWhileFetching && busy === "fetch")}
            class="divide-border bg-secondary divide-y rounded-2xl border-0"
          >
            <legend class="sr-only">{title}</legend>
            {children}
          </fieldset>
          <footer class="border-border flex flex-wrap gap-2 border-t pt-4">
            <Button
              variant="destructive"
              size="icon"
              label={t("settings.reset")}
              disabled={Boolean(busy)}
              onClick={() => store.reset()}
            >
              <RotateCcw class="size-4" />
            </Button>
            <div class="flex flex-1 flex-wrap justify-end gap-2">
              {footerActions}
              <Button
                size="icon"
                label={t("settings.test")}
                loading={busy === "test"}
                disabled={Boolean(busy)}
                onClick={() => void store.test(onTest)}
              >
                <PlugZap class="size-4" />
              </Button>
              <Button
                type="submit"
                variant="success"
                size="icon"
                label={dirty ? t("settings.dirty") : t("settings.save")}
                loading={busy === "save"}
                disabled={Boolean(busy) || !dirty}
              >
                <Save class="size-4" />
              </Button>
            </div>
          </footer>
        </form>
      )}
    </SettingsLayout>
  );
}
