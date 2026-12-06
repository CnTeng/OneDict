import type { ConfigBackup } from "@common/config";
import { errorMessage } from "@common/error";
import { t } from "@common/i18n";
import { useServices } from "@views/services";
import { Button } from "@views/ui/button";
import { Dialog } from "@views/ui/dialog";
import { FileInput, FileOutput } from "lucide-preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { SettingsLayout, SettingsNotice, SettingsRow } from "./form";
import type { SettingsStatus } from "./store";

type BackupAction = "export" | "import";

export function BackupSettings() {
  const { config: configService } = useServices();
  const [busy, setBusy] = useState<BackupAction>();
  const [status, setStatus] = useState<SettingsStatus>();
  const [settings, setSettings] = useState<ConfigBackup>();
  const controllerRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timerRef.current);
      controllerRef.current?.abort();
    },
    [],
  );

  const showStatus = (level: SettingsStatus["level"], message: string) => {
    clearTimeout(timerRef.current);
    setStatus({ level, message });
    if (level === "success") {
      timerRef.current = setTimeout(() => setStatus(undefined), 3000);
    }
  };

  const runAction = <R,>(
    action: BackupAction,
    operation: (signal: AbortSignal) => Promise<R>,
    messages: { pending: string; success: string; onSuccess?: (result: R) => void },
  ) => {
    if (controllerRef.current) return Promise.resolve();
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(action);
    showStatus("info", messages.pending);

    return operation(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        messages.onSuccess?.(result);
        showStatus("success", messages.success);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) showStatus("error", errorMessage(error));
      })
      .finally(() => {
        if (controllerRef.current !== controller) return;
        controllerRef.current = null;
        if (!controller.signal.aborted) setBusy(undefined);
      });
  };

  return (
    <>
      <SettingsLayout title={t("config.title")} description={t("config.description")}>
        <SettingsNotice status={status} />
        <div class="bg-secondary rounded-2xl">
          <SettingsRow label={t("config.local")} description={t("config.fileHint")}>
            <div class="flex flex-wrap justify-end gap-2">
              <Button
                disabled={Boolean(busy)}
                loading={busy === "export"}
                onClick={() =>
                  void runAction("export", (signal) => configService.writeBackup(signal), {
                    pending: t("config.exporting"),
                    success: t("config.exported"),
                  })
                }
              >
                <FileOutput class="size-4" />
                {t("config.export")}
              </Button>
              <Button
                disabled={Boolean(busy)}
                loading={busy === "import"}
                onClick={() =>
                  void runAction("import", (signal) => configService.readBackup(signal), {
                    pending: t("config.reading"),
                    success: t("config.ready"),
                    onSuccess: setSettings,
                  })
                }
              >
                <FileInput class="size-4" />
                {t("config.import")}
              </Button>
            </div>
          </SettingsRow>
        </div>
      </SettingsLayout>

      {settings && (
        <ConfigImportDialog
          settings={settings}
          busy={Boolean(busy)}
          status={status?.level === "error" ? status : undefined}
          onClose={() => setSettings(undefined)}
          onImport={() =>
            runAction("import", () => configService.restoreBackup(settings), {
              pending: t("config.restoring"),
              success: t("config.restored"),
              onSuccess: () => setSettings(undefined),
            })
          }
        />
      )}
    </>
  );
}

interface ConfigImportDialogProps {
  settings: ConfigBackup;
  busy: boolean;
  status?: SettingsStatus;
  onClose: () => void;
  onImport: () => Promise<void>;
}

export function ConfigImportDialog({
  settings,
  busy,
  status,
  onClose,
  onImport,
}: ConfigImportDialogProps) {
  return (
    <Dialog
      open
      title={t("config.import")}
      description={t("config.ready")}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={onClose}
      actions={
        <>
          <Button autoFocus disabled={busy} onClick={onClose}>
            {t("config.cancel")}
          </Button>
          <Button variant="success" loading={busy} onClick={() => void onImport()}>
            {t("config.confirmImport")}
          </Button>
        </>
      }
    >
      <SettingsNotice status={status} />
      <fieldset class="divide-border bg-background/70 divide-y rounded-2xl border-0">
        <SettingsRow label={t("ai.title")}>
          <div class="space-y-1 text-sm break-all">
            <p>{settings.ai.baseUrl}</p>
            <p>
              {settings.ai.model || "—"} · {settings.ai.responseLanguage}
            </p>
            <p class="text-muted-foreground">
              {t(settings.ai.apiKey ? "config.keyIncluded" : "config.noKey")}
            </p>
          </div>
        </SettingsRow>
        <SettingsRow label={t("anki.title")}>
          <div class="space-y-1 text-sm break-all">
            <p>
              {settings.anki.backend === "ankiBridge"
                ? settings.anki.bridgeUrl
                : settings.anki.connectUrl}
            </p>
            <p>{settings.anki.deck}</p>
          </div>
        </SettingsRow>
      </fieldset>
    </Dialog>
  );
}
