import { type ServerConfig, ankiConfigSchema } from "@common/config";
import { t } from "@common/i18n";
import { useServices } from "@views/services";
import { Button } from "@views/ui/button";
import { Input } from "@views/ui/input";
import { Select } from "@views/ui/select";
import { useEffect, useState } from "preact/hooks";
import { SettingsPage, SettingsRow } from "./form";
import { useSettingsStore } from "./store";

export function AnkiSettings({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void }) {
  const { config: configService, anki: ankiService } = useServices();
  const store = useSettingsStore(configService.anki, ankiConfigSchema, onDirtyChange);
  const config = store.config.value;
  const busy = store.busy.value;
  const [deckOptions, setDeckOptions] = useState<string[]>([]);
  const [loadingDecks, setLoadingDecks] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [server, setServer] = useState<ServerConfig | null>(null);
  const defaults = ankiConfigSchema.parse(undefined);
  const connectedToServer = Boolean(server?.url && server?.token);

  useEffect(() => {
    let active = true;
    void configService.server.get().then((value) => {
      if (active) setServer(value);
    });
    const unsubscribe = configService.server.onDidChange((value) => {
      if (active) setServer(value);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [configService.server]);

  useEffect(() => {
    if (!connectedToServer && !config.connectUrl.trim()) {
      setDeckOptions([]);
      return;
    }
    const controller = new AbortController();
    const load = () => {
      setLoadingDecks(true);
      void ankiService.getDecks(config, controller.signal).then(
        (decks) => {
          if (!controller.signal.aborted) {
            setDeckOptions(decks);
            setLoadingDecks(false);
          }
        },
        () => {
          if (!controller.signal.aborted) {
            setDeckOptions([]);
            setLoadingDecks(false);
          }
        },
      );
    };

    const timer = setTimeout(load, connectedToServer || reloadTick > 0 ? 0 : 400);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    const onWindowFocus = () => load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onWindowFocus);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onWindowFocus);
      controller.abort();
    };
  }, [connectedToServer, config.connectUrl, server?.url, server?.token, reloadTick, ankiService]);

  const syncTemplate = () =>
    store.runAction("template", (signal) => ankiService.syncTemplate(config, signal), {
      pending: t("anki.updatingTemplates"),
      success: t("anki.templatesUpdated"),
    });

  const description = connectedToServer
    ? server?.email
      ? t("server.statusConnectedAs", { email: server.email })
      : t("server.statusConnected")
    : t("anki.description");

  return (
    <SettingsPage
      title="Anki"
      description={description}
      store={store}
      onTest={async (next, signal) => {
        const decks = await ankiService.getDecks(next, signal);
        if (!signal.aborted) setDeckOptions(decks);
      }}
      footerActions={
        <Button
          title={t("anki.setupHint")}
          aria-label={t("anki.setupTemplate")}
          loading={busy === "template"}
          disabled={Boolean(busy)}
          onClick={() => void syncTemplate()}
        >
          {t("anki.setupTemplate")}
        </Button>
      }
    >
      {!connectedToServer && (
        <SettingsRow label={t("anki.connectUrl")} htmlFor="anki-url">
          <Input
            id="anki-url"
            name="connectUrl"
            type="url"
            required
            value={config.connectUrl}
            placeholder={defaults.connectUrl}
            onInput={(event) => store.change({ connectUrl: event.currentTarget.value })}
          />
        </SettingsRow>
      )}
      <SettingsRow label={t("anki.deck")} htmlFor="anki-deck" description={t("anki.deckHint")}>
        <Select
          id="anki-deck"
          name="deck"
          value={config.deck}
          disabled={loadingDecks && !deckOptions.length}
          onFocus={() => {
            if (!deckOptions.length && !loadingDecks) setReloadTick((n) => n + 1);
          }}
          onChange={(event) => store.change({ deck: event.currentTarget.value })}
        >
          <option value="" selected={!config.deck}>
            {loadingDecks && !deckOptions.length ? t("anki.connecting") : t("anki.noDeck")}
          </option>
          {config.deck && !deckOptions.includes(config.deck) && (
            <option value={config.deck}>{t("common.current", { value: config.deck })}</option>
          )}
          {deckOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </SettingsRow>
    </SettingsPage>
  );
}
