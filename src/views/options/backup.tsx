import { type ConfigBackup, webdavConfigSchema } from "@common/config";
import { t } from "@common/i18n";
import type { ConfigBackupTarget } from "@common/services";
import { useServices } from "@views/services";
import { Button } from "@views/ui/button";
import { Dialog } from "@views/ui/dialog";
import { Input } from "@views/ui/input";
import { Select } from "@views/ui/select";
import { FileInput, FileOutput } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";
import { SettingsNotice, SettingsPage, SettingsRow } from "./form";
import { type SettingsStatus, useSettingsStore } from "./store";

export function BackupSettings({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { config: configService } = useServices();
  const store = useSettingsStore(configService.webdav, webdavConfigSchema, onDirtyChange);
  const config = store.config.value;
  const busy = store.busy.value;
  const [destination, setDestination] = useState("local");
  const [settings, setSettings] = useState<ConfigBackup>();

  useEffect(() => {
    if (destination !== "webdav") return;
    store.cancel("test");
    store.cancel("import");
    store.cancel("export");
    setSettings(undefined);
  }, [destination, config.url, config.username, config.password, store]);

  const target: ConfigBackupTarget =
    destination === "local" ? { type: "local" } : { type: "webdav", config };

  const readBackup = () =>
    store.runAction("import", (signal) => configService.readBackup(target, signal), {
      pending: t(destination === "local" ? "config.reading" : "webdav.reading"),
      success: t("config.ready"),
      onSuccess: setSettings,
    });

  return (
    <>
      <SettingsPage
        title={t("config.title")}
        description={t("config.description")}
        store={store}
        showConfigActions={destination === "webdav"}
        onTest={(next, signal) => configService.testWebdav(next, signal)}
        footerActions={
          <>
            <Button
              disabled={Boolean(busy) || (destination === "webdav" && !config.url)}
              loading={busy === "export"}
              onClick={() =>
                void store.runAction(
                  "export",
                  (signal) => configService.writeBackup(target, signal),
                  {
                    pending: t(destination === "local" ? "config.exporting" : "webdav.exporting"),
                    success: t(destination === "local" ? "config.exported" : "webdav.exported"),
                  },
                )
              }
            >
              <FileOutput class="size-4" />
              {t("config.export")}
            </Button>
            <Button
              disabled={Boolean(busy) || (destination === "webdav" && !config.url)}
              loading={busy === "import"}
              onClick={() => void readBackup()}
            >
              <FileInput class="size-4" />
              {t("config.import")}
            </Button>
          </>
        }
      >
        <SettingsRow
          label={t("config.destination")}
          htmlFor="backup-destination"
          description={t(destination === "local" ? "config.fileHint" : "webdav.description")}
        >
          <Select
            id="backup-destination"
            name="destination"
            value={destination}
            onChange={(event) => {
              store.clearStatus();
              setDestination(event.currentTarget.value);
            }}
          >
            <option value="local">{t("config.local")}</option>
            <option value="webdav">{t("webdav.title")}</option>
          </Select>
        </SettingsRow>
        {destination === "webdav" && (
          <>
            <SettingsRow
              label={t("webdav.url")}
              htmlFor="webdav-url"
              description={t("webdav.urlHint")}
            >
              <Input
                id="webdav-url"
                name="url"
                type="url"
                value={config.url}
                placeholder="https://example.com/dav/"
                onInput={(event) => store.change({ url: event.currentTarget.value })}
              />
            </SettingsRow>
            <SettingsRow label={t("webdav.username")} htmlFor="webdav-username">
              <Input
                id="webdav-username"
                name="username"
                value={config.username}
                autoComplete="off"
                onInput={(event) => store.change({ username: event.currentTarget.value })}
              />
            </SettingsRow>
            <SettingsRow label={t("webdav.password")} htmlFor="webdav-password">
              <Input
                id="webdav-password"
                name="password"
                type="password"
                value={config.password}
                autoComplete="off"
                onInput={(event) => store.change({ password: event.currentTarget.value })}
              />
            </SettingsRow>
          </>
        )}
      </SettingsPage>

      {settings && (
        <ConfigImportDialog
          settings={settings}
          busy={Boolean(busy)}
          status={store.status.value?.level === "error" ? store.status.value : undefined}
          onClose={() => setSettings(undefined)}
          onImport={() =>
            store.runAction("import", () => configService.restoreBackup(settings), {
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
            <p>{settings.anki.connectUrl}</p>
            <p>{settings.anki.deck}</p>
          </div>
        </SettingsRow>
      </fieldset>
    </Dialog>
  );
}
