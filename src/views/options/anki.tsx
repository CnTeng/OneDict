import { type AnkiBackend, ankiConfigSchema } from "@common/config";
import { t } from "@common/i18n";
import { bridgePollConnect, bridgeStartConnect } from "@services/anki/bridge";
import { useServices } from "@views/services";
import { Button } from "@views/ui/button";
import { Input } from "@views/ui/input";
import { Select } from "@views/ui/select";
import { LogIn } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";
import { FetchedSelect } from "./fetched-select";
import { SettingsPage, SettingsRow } from "./form";
import { useSettingsStore } from "./store";

function detectClientName(): string {
  if ("Zotero" in globalThis) return "OneDict (Zotero)";
  const ua = globalThis.navigator?.userAgent ?? "";
  if (ua.includes("Firefox")) return "OneDict (Firefox)";
  if (ua.includes("Chrome")) return "OneDict (Chrome)";
  return "OneDict";
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function AnkiSettings({
  onDirtyChange,
  onOpenLink,
}: {
  onDirtyChange?: (dirty: boolean) => void;
  onOpenLink?: (url: string) => void;
}) {
  const { config: configService, anki: ankiService } = useServices();
  const store = useSettingsStore(configService.anki, ankiConfigSchema, onDirtyChange);
  const config = store.config.value;
  const busy = store.busy.value;
  const [deckOptions, setDeckOptions] = useState<string[]>([]);
  const defaults = ankiConfigSchema.parse(undefined);
  const isBridge = config.backend === "ankiBridge";

  useEffect(() => {
    store.cancel("fetch");
    setDeckOptions([]);
  }, [config.backend, config.connectUrl, config.bridgeUrl, config.bridgeToken, ankiService, store]);

  const refreshDecks = () =>
    store.runAction("fetch", (signal) => ankiService.getDecks(config, signal), {
      pending: t("anki.connecting"),
      success: t("anki.connected"),
      onSuccess: setDeckOptions,
    });

  const syncTemplate = () =>
    store.runAction("template", (signal) => ankiService.syncTemplate(config, signal), {
      pending: t("anki.updatingTemplates"),
      success: t("anki.templatesUpdated"),
    });

  const connectBridge = () =>
    store.runAction(
      "connect",
      async (signal) => {
        const started = await bridgeStartConnect(config.bridgeUrl, detectClientName(), signal);
        if (onOpenLink) onOpenLink(started.verification_url);
        else globalThis.open?.(started.verification_url, "_blank", "noopener,noreferrer");

        const deadline = Date.now() + started.expires_in * 1000;
        while (Date.now() < deadline) {
          await sleep(1500, signal);
          const polled = await bridgePollConnect(
            config.bridgeUrl,
            started.id,
            started.poll_secret,
            signal,
          );
          if (polled.status === "approved") {
            const next = { ...store.config.peek(), bridgeToken: polled.token };
            await configService.anki.set(next);
            const decks = await ankiService.getDecks(next, signal).catch(() => []);
            return { next, decks };
          }
          if (polled.status === "expired") {
            throw new Error(t("errors.ankiBridgeConnectExpired"));
          }
        }
        throw new Error(t("errors.ankiBridgeConnectExpired"));
      },
      {
        pending: t("anki.bridgeConnecting"),
        success: t("anki.bridgeConnected"),
        onSuccess: ({ next, decks }) => {
          store.commit(next);
          if (decks.length > 0) setDeckOptions(decks);
        },
      },
    );

  return (
    <SettingsPage
      title="Anki"
      description={t("anki.description")}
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
      <SettingsRow label={t("anki.backend")} htmlFor="anki-backend">
        <Select
          id="anki-backend"
          name="backend"
          value={config.backend}
          onChange={(event) => store.change({ backend: event.currentTarget.value as AnkiBackend })}
        >
          <option value="ankiConnect">{t("anki.backendConnect")}</option>
          <option value="ankiBridge">{t("anki.backendBridge")}</option>
        </Select>
      </SettingsRow>
      {isBridge ? (
        <>
          <SettingsRow
            label={t("anki.bridgeUrl")}
            htmlFor="anki-bridge-url"
            description={
              config.bridgeToken ? t("anki.bridgeStatusConnected") : t("anki.bridgeStatusDisconnected")
            }
          >
            <div class="flex items-center gap-2">
              <Input
                id="anki-bridge-url"
                name="bridgeUrl"
                type="url"
                required
                value={config.bridgeUrl}
                placeholder={defaults.bridgeUrl}
                onInput={(event) => store.change({ bridgeUrl: event.currentTarget.value })}
              />
              <Button
                loading={busy === "connect"}
                disabled={Boolean(busy) || !config.bridgeUrl.trim()}
                onClick={() => void connectBridge()}
              >
                <LogIn class="size-4" />
                <span>
                  {config.bridgeToken ? t("anki.bridgeReconnect") : t("anki.bridgeConnect")}
                </span>
              </Button>
            </div>
          </SettingsRow>
        </>
      ) : (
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
        <FetchedSelect
          id="anki-deck"
          value={config.deck}
          options={deckOptions}
          loading={busy === "fetch"}
          placeholder={t("anki.fetchFirst")}
          fetchLabel={t("anki.fetchDecks")}
          emptyLabel={t("anki.noDeck")}
          onChange={(deck) => store.change({ deck })}
          onFetch={() => void refreshDecks()}
        />
      </SettingsRow>
    </SettingsPage>
  );
}
