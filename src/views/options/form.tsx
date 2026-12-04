import { t } from "@common/i18n";
import { Button } from "@views/ui/button";
import { cn } from "cn";
import { CircleCheck, Info, PlugZap, RotateCcw, Save, TriangleAlert } from "lucide-preact";
import type { ComponentChildren } from "preact";
import type { SettingsStatus, SettingsStore } from "./store";

const statusClasses: Record<SettingsStatus["level"], string> = {
  success: cn(
    "bg-success/12 text-success border-[color-mix(in_srgb,var(--color-success)_45%,var(--color-border))]",
  ),
  error: cn(
    "bg-destructive/12 text-destructive border-[color-mix(in_srgb,var(--color-destructive)_45%,var(--color-border))]",
  ),
  info: cn(
    "bg-info/12 text-info border-[color-mix(in_srgb,var(--color-info)_45%,var(--color-border))]",
  ),
};

const statusIcons = {
  success: CircleCheck,
  error: TriangleAlert,
  info: Info,
};

export function SettingsNotice({ status }: { status?: SettingsStatus }) {
  if (!status) return null;
  const Icon = statusIcons[status.level];
  return (
    <div
      role={status.level === "error" ? "alert" : "status"}
      class={cn(
        "flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
        statusClasses[status.level],
      )}
    >
      <Icon class="mt-0.5 shrink-0" size={16} />
      <span>{status.message}</span>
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
  return (
    <div class="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(220px,320px)] sm:items-center">
      <div class="min-w-0 space-y-1">
        <label class="text-foreground text-sm font-medium" for={htmlFor}>
          {label}
        </label>
        {description && <p class="text-muted-foreground text-sm">{description}</p>}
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
  showConfigActions?: boolean;
  children: ComponentChildren;
}

export function SettingsPage<T extends Record<string, unknown>>({
  title,
  description,
  store,
  onTest,
  allowEditingWhileFetching = false,
  footerActions,
  showConfigActions = true,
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

  const noticeStatus: SettingsStatus | undefined = loadError
    ? { level: "error", message: t("settings.loadFailed", { title, error: loadError }) }
    : dirty
      ? {
          level: status?.level ?? "info",
          message: [status?.message, t("settings.dirty")].filter(Boolean).join(" "),
        }
      : status;

  return (
    <SettingsLayout title={title} description={description}>
      <SettingsNotice status={noticeStatus} />
      {!loadError && (
        <form
          aria-label={title}
          class="space-y-4"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            if (showConfigActions && dirty && !busy) void store.save();
          }}
        >
          <fieldset
            disabled={Boolean(busy) && !(allowEditingWhileFetching && busy === "fetch")}
            class="divide-border border-border divide-y rounded-md border"
          >
            <legend class="sr-only">{title}</legend>
            {children}
          </fieldset>
          <footer class="border-border flex flex-wrap gap-2 border-t pt-4">
            {showConfigActions && (
              <Button
                variant="destructive"
                size="icon"
                label={t("settings.reset")}
                disabled={Boolean(busy)}
                onClick={() => store.reset()}
              >
                <RotateCcw class="size-4" />
              </Button>
            )}
            <div class="flex flex-1 flex-wrap justify-end gap-2">
              {footerActions}
              {showConfigActions && (
                <>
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
                    label={t("settings.save")}
                    loading={busy === "save"}
                    disabled={Boolean(busy) || !dirty}
                  >
                    <Save class="size-4" />
                  </Button>
                </>
              )}
            </div>
          </footer>
        </form>
      )}
    </SettingsLayout>
  );
}
