import { t } from "@common/i18n";
import type { ComponentChildren } from "preact";
import { SettingsFooter } from "./footer";
import { SettingsNotice } from "./notice";
import type { SettingsDraft } from "./use-draft";

interface SettingsLayoutProps {
  title: string;
  description: string;
  children: ComponentChildren;
}

export function SettingsLayout({ title, description, children }: SettingsLayoutProps) {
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

interface SettingsPageProps<T extends Record<string, unknown>> extends SettingsLayoutProps {
  draft: SettingsDraft<T>;
  onTest: (config: T, signal: AbortSignal) => Promise<unknown>;
  allowEditingWhileFetching?: boolean;
  footerActions?: ComponentChildren;
  showConfigActions?: boolean;
}

export function SettingsPage<T extends Record<string, unknown>>({
  title,
  description,
  draft,
  onTest,
  allowEditingWhileFetching = false,
  footerActions,
  showConfigActions = true,
  children,
}: SettingsPageProps<T>) {
  const { loading, dirty, loadError, status, busy, reset, test, save } = draft;
  if (loading)
    return <p class="text-muted-foreground text-sm">{t("settings.loading", { title })}</p>;

  return (
    <SettingsLayout title={title} description={description}>
      <SettingsNotice
        status={
          loadError
            ? {
                level: "error",
                message: t("settings.loadFailed", {
                  title,
                  error: loadError,
                }),
              }
            : dirty
              ? {
                  level: status?.level ?? "info",
                  message: [status?.message, t("settings.dirty")].filter(Boolean).join(" "),
                }
              : status
        }
      />
      {!loadError && (
        <form
          aria-label={title}
          class="space-y-4"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            if (showConfigActions && dirty && !busy) void save();
          }}
        >
          <fieldset
            disabled={Boolean(busy) && !(allowEditingWhileFetching && busy === "fetch")}
            class="divide-border border-border divide-y rounded-md border"
          >
            <legend class="sr-only">{title}</legend>
            {children}
          </fieldset>
          <SettingsFooter
            busy={busy}
            dirty={dirty}
            onReset={showConfigActions ? reset : undefined}
            onTest={showConfigActions ? () => void test(onTest) : undefined}
            showSave={showConfigActions}
          >
            {footerActions}
          </SettingsFooter>
        </form>
      )}
    </SettingsLayout>
  );
}
