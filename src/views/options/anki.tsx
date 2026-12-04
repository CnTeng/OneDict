import { t } from "@common/i18n";
import { ankiConfigSchema } from "@common/types/config";
import { useServices } from "@views/services";
import { Button } from "@views/ui/button";
import { Input } from "@views/ui/input";
import { useEffect, useState } from "preact/hooks";
import { FetchedSelect } from "./fetched-select";
import { SettingsPage, SettingsRow } from "./form";
import { useSettingsStore } from "./store";

export function AnkiSettings({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void }) {
  const { config: configService, anki: ankiService } = useServices();
  const store = useSettingsStore(configService.anki, ankiConfigSchema, onDirtyChange);
  const config = store.config.value;
  const busy = store.busy.value;
  const [deckOptions, setDeckOptions] = useState<string[]>([]);

  useEffect(() => {
    store.cancel("fetch");
    setDeckOptions([]);
  }, [config.connectUrl, ankiService, store]);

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
      <SettingsRow label={t("anki.connectUrl")} htmlFor="anki-url">
        <Input
          id="anki-url"
          name="connectUrl"
          type="url"
          required
          value={config.connectUrl}
          placeholder={ankiConfigSchema.parse(undefined).connectUrl}
          onInput={(event) => store.change({ connectUrl: event.currentTarget.value })}
        />
      </SettingsRow>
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
