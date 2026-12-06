import { serverConfigSchema } from "@common/config";
import { t } from "@common/i18n";
import { serverPollConnect, serverStartConnect } from "@services/server/client";
import { useServices } from "@views/services";
import { Button } from "@views/ui/button";
import { Input } from "@views/ui/input";
import { CircleCheck, ExternalLink, LogIn, LogOut, TriangleAlert } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";
import { SettingsLayout, SettingsRow } from "./form";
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
  const connected = Boolean(config.token);
  const [deckCount, setDeckCount] = useState<number | "loading" | "error" | null>(null);

  useEffect(() => {
    if (!connected) {
      setDeckCount(null);
      return;
    }
    const controller = new AbortController();
    setDeckCount("loading");
    void ankiService.getDecks(undefined, controller.signal).then(
      (decks) => {
        if (!controller.signal.aborted) setDeckCount(decks.length);
      },
      () => {
        if (!controller.signal.aborted) setDeckCount("error");
      },
    );
    return () => controller.abort();
  }, [connected, config.url, config.token, ankiService]);

  const openUrl = (url: string) => {
    if (onOpenLink) onOpenLink(url);
    else globalThis.open?.(url, "_blank", "noopener,noreferrer");
  };

  const connect = () =>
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
                onClick={() => void connect()}
              >
                <LogIn class="size-4" />
                <span>{t("server.connect")}</span>
              </Button>
            </div>
          </SettingsRow>
        </div>
      )}

      {status && (
        <p
          role={status.level === "error" ? "alert" : "status"}
          class={
            status.level === "error"
              ? "text-destructive mt-3 text-sm"
              : status.level === "success"
                ? "text-success mt-3 text-sm"
                : "text-muted-foreground mt-3 text-sm"
          }
        >
          {status.message}
        </p>
      )}
    </SettingsLayout>
  );
}
