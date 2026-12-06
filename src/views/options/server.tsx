import { ankiConfigSchema, serverConfigSchema } from "@common/config";
import { t } from "@common/i18n";
import { serverPollConnect, serverStartConnect } from "@services/server/client";
import { useServices } from "@views/services";
import { Button } from "@views/ui/button";
import { Input } from "@views/ui/input";
import { cn } from "cn";
import {
  CircleCheck,
  Cloud,
  ExternalLink,
  Laptop,
  LogIn,
  LogOut,
  TriangleAlert,
} from "lucide-preact";
import { useEffect, useState } from "preact/hooks";
import { SettingsLayout, SettingsNotice, SettingsRow } from "./form";
import { useSettingsStore } from "./store";

type ConnectionMode = "server" | "local";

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

function formatHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function ServerSettings({
  onDirtyChange,
  onOpenLink,
}: {
  onDirtyChange?: (dirty: boolean) => void;
  onOpenLink?: (url: string) => void;
}) {
  const { config: configService, anki: ankiService } = useServices();
  const store = useSettingsStore(configService.server, serverConfigSchema, onDirtyChange);
  const config = store.config.value;
  const busy = store.busy.value;
  const status = store.status.value;
  const defaults = serverConfigSchema.parse(undefined);
  const ankiDefaults = ankiConfigSchema.parse(undefined);
  const connected = Boolean(config.token);
  const [mode, setMode] = useState<ConnectionMode>("server");
  const [connectUrl, setConnectUrl] = useState(ankiDefaults.connectUrl);
  const [deckCount, setDeckCount] = useState<number | "loading" | "error" | null>(null);

  useEffect(() => {
    let active = true;
    void configService.anki.get().then((anki) => {
      if (active) setConnectUrl(anki.connectUrl);
    });
    return () => {
      active = false;
    };
  }, [configService.anki]);

  useEffect(() => {
    const checkLocal = !connected && mode === "local" && Boolean(connectUrl.trim());
    if (!connected && !checkLocal) {
      setDeckCount(null);
      return;
    }
    const controller = new AbortController();
    setDeckCount("loading");
    const timer = setTimeout(
      () => {
        const query = connected
          ? ankiService.getDecks(undefined, controller.signal)
          : configService.anki
              .get()
              .then((anki) => ankiService.getDecks({ ...anki, connectUrl }, controller.signal));
        void query.then(
          (decks) => {
            if (!controller.signal.aborted) setDeckCount(decks.length);
          },
          () => {
            if (!controller.signal.aborted) setDeckCount("error");
          },
        );
      },
      connected ? 0 : 300,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [connected, mode, config.url, config.token, connectUrl, configService.anki, ankiService]);

  const openUrl = (url: string) => {
    if (onOpenLink) onOpenLink(url);
    else globalThis.open?.(url, "_blank", "noopener,noreferrer");
  };

  const connectServer = () =>
    store.runAction(
      "connect",
      async (signal) => {
        const current = store.config.peek();
        const started = await serverStartConnect(current.url, detectClientName(), signal);
        openUrl(started.verification_url);

        const deadline = Date.now() + started.expires_in * 1000;
        while (Date.now() < deadline) {
          await sleep(1500, signal);
          const polled = await serverPollConnect(
            current.url,
            started.id,
            started.poll_secret,
            signal,
          );
          if (polled.status === "approved") {
            const next = { ...current, token: polled.token, email: polled.email };
            await configService.server.set(next);
            await configService.syncWithServer(signal).catch(() => undefined);
            return next;
          }
          if (polled.status === "expired") {
            throw new Error(t("errors.ankiBridgeConnectExpired"));
          }
        }
        throw new Error(t("errors.ankiBridgeConnectExpired"));
      },
      {
        pending: t("server.connecting"),
        success: t("server.connected"),
        onSuccess: (next) => store.commit(next),
      },
    );

  const connectLocal = () =>
    store.runAction(
      "connect",
      async (signal) => {
        const currentAnki = await configService.anki.get();
        const nextAnki = { ...currentAnki, connectUrl: connectUrl.trim() };
        const decks = await ankiService.getDecks(nextAnki, signal);
        await configService.anki.set(nextAnki);
        setDeckCount(decks.length);
      },
      {
        pending: t("anki.connecting"),
        success: t("server.localConnected"),
      },
    );

  const disconnect = () =>
    store.runAction(
      "save",
      async () => {
        const next = { ...store.config.peek(), token: "", email: "" };
        await configService.server.set(next);
        return next;
      },
      {
        pending: t("server.disconnecting"),
        success: t("server.disconnected"),
        onSuccess: (next) => store.commit(next),
      },
    );

  return (
    <SettingsLayout title={t("server.title")} description={t("server.description")}>
      {connected ? (
        <div class="space-y-4">
          <div class="divide-border bg-secondary divide-y rounded-2xl text-sm">
            <SettingsRow label={t("server.account")}>
              <div class="flex flex-wrap items-center gap-2.5">
                {config.email && (
                  <span
                    aria-hidden="true"
                    class="bg-primary-container text-primary-container-foreground ring-primary/15 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold uppercase ring-1 ring-inset"
                  >
                    {config.email[0]}
                  </span>
                )}
                <span class="font-medium">{config.email || t("server.statusConnected")}</span>
                <span class="bg-success/12 text-success ring-success/20 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset">
                  <CircleCheck class="size-3 stroke-[2.2]" />
                  <span>{t("server.online")}</span>
                </span>
              </div>
            </SettingsRow>
            <SettingsRow label={t("server.instance")}>
              <a
                href={config.url}
                target="_blank"
                rel="noopener noreferrer"
                class="text-foreground decoration-foreground/35 focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-sm underline underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2"
                onClick={(event) => {
                  event.preventDefault();
                  openUrl(config.url);
                }}
              >
                <span>{formatHost(config.url)}</span>
                <ExternalLink class="size-3.5" aria-hidden="true" />
              </a>
            </SettingsRow>
            <SettingsRow label={t("anki.deck")}>
              {deckCount === "loading" ? (
                <span class="text-muted-foreground">{t("server.checking")}</span>
              ) : deckCount === "error" ? (
                <span class="text-destructive inline-flex items-center gap-1">
                  <TriangleAlert class="size-3.5" />
                  <span>{t("server.unreachable")}</span>
                </span>
              ) : typeof deckCount === "number" ? (
                <span>{t("server.deckCount", { count: deckCount })}</span>
              ) : null}
            </SettingsRow>
          </div>

          <div class="flex items-center gap-2">
            <Button disabled={Boolean(busy)} onClick={() => openUrl(config.url)}>
              <ExternalLink class="size-4" />
              <span>{t("server.openDashboard")}</span>
            </Button>
            <Button
              variant="destructive"
              disabled={Boolean(busy)}
              onClick={() => void disconnect()}
            >
              <LogOut class="size-4" />
              <span>{t("server.disconnect")}</span>
            </Button>
          </div>
        </div>
      ) : (
        <div class="space-y-4">
          <div
            role="tablist"
            aria-label={t("server.title")}
            class="bg-secondary inline-flex rounded-full p-1"
          >
            {(
              [
                { id: "server", label: t("server.modeServer"), icon: Cloud },
                { id: "local", label: t("server.modeLocal"), icon: Laptop },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setMode(id)}
                  class={cn(
                    "focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full border-0 px-3.5 py-1.5 text-xs font-medium transition-[background-color,color] outline-none focus-visible:ring-2",
                    active
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground bg-transparent",
                  )}
                >
                  <Icon class="size-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {mode === "server" ? (
            <div class="bg-secondary rounded-2xl">
              <SettingsRow
                label={t("server.url")}
                htmlFor="onedict-server-url"
                description={t("server.statusDisconnected")}
              >
                <div class="flex items-center gap-2">
                  <Input
                    id="onedict-server-url"
                    name="url"
                    type="url"
                    required
                    value={config.url}
                    placeholder={defaults.url}
                    onInput={(event) => store.change({ url: event.currentTarget.value })}
                  />
                  <Button
                    loading={busy === "connect"}
                    disabled={Boolean(busy) || !config.url.trim()}
                    onClick={() => void connectServer()}
                  >
                    <LogIn class="size-4" />
                    <span>{t("server.connect")}</span>
                  </Button>
                </div>
              </SettingsRow>
            </div>
          ) : (
            <div class="space-y-3">
              <div class="bg-secondary rounded-2xl">
                <SettingsRow
                  label={t("anki.connectUrl")}
                  htmlFor="anki-connect-url"
                  description={t("server.localHint")}
                >
                  <div class="flex items-center gap-2">
                    <Input
                      id="anki-connect-url"
                      name="connectUrl"
                      type="url"
                      required
                      value={connectUrl}
                      placeholder={ankiDefaults.connectUrl}
                      onInput={(event) => setConnectUrl(event.currentTarget.value)}
                    />
                    <Button
                      loading={busy === "connect"}
                      disabled={Boolean(busy) || !connectUrl.trim()}
                      onClick={() => void connectLocal()}
                    >
                      <LogIn class="size-4" />
                      <span>{t("server.connect")}</span>
                    </Button>
                  </div>
                </SettingsRow>
              </div>
              {typeof deckCount === "number" && (
                <div class="text-muted-foreground flex items-center gap-2 text-xs">
                  <span class="bg-success/12 text-success ring-success/20 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ring-1 ring-inset">
                    <CircleCheck class="size-3 stroke-[2.2]" />
                    <span>{t("server.online")}</span>
                  </span>
                  <span>{t("server.deckCount", { count: deckCount })}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <SettingsNotice status={status} onDismiss={() => store.clearStatus()} />
    </SettingsLayout>
  );
}
