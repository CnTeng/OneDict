import { t } from "@common/i18n";
import { aiConfigSchema } from "@common/types/config";
import { useServices } from "@views/services";
import { Input } from "@views/ui/input";
import { Select } from "@views/ui/select";
import { useEffect, useState } from "preact/hooks";
import { FetchedSelect } from "./fetched-select";
import { SettingsPage, SettingsRow } from "./form";
import { useSettingsStore } from "./store";

const explanationLanguages = [
  { value: "Chinese", label: "中文" },
  { value: "English", label: "English" },
  { value: "Japanese", label: "日本語" },
  { value: "Korean", label: "한국어" },
  { value: "French", label: "Français" },
  { value: "German", label: "Deutsch" },
  { value: "Spanish", label: "Español" },
];

export function AiSettings({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void }) {
  const { config: configService, ai: aiService } = useServices();
  const store = useSettingsStore(configService.ai, aiConfigSchema, onDirtyChange);
  const config = store.config.value;
  const busy = store.busy.value;
  const [models, setModels] = useState<string[]>([]);

  useEffect(() => {
    store.cancel("fetch");
    setModels([]);
  }, [config.baseUrl, config.apiKey, aiService, store]);

  const fetchModels = () =>
    store.runAction(
      "fetch",
      (signal) => aiService.listModels(aiConfigSchema.parse(config), signal),
      {
        pending: t("ai.fetching"),
        success: (list) => t("ai.modelsAvailable", { count: list.length }),
        onSuccess: setModels,
      },
    );

  return (
    <SettingsPage
      title="AI"
      description={t("ai.description")}
      store={store}
      onTest={(next, signal) => aiService.testConnection(next, signal)}
      allowEditingWhileFetching
    >
      <SettingsRow label={t("ai.baseUrl")} htmlFor="ai-url" description={t("ai.baseUrlHint")}>
        <Input
          id="ai-url"
          name="baseUrl"
          type="url"
          required
          value={config.baseUrl}
          onInput={(event) => {
            store.cancel("fetch");
            store.change({ baseUrl: event.currentTarget.value });
          }}
        />
      </SettingsRow>
      <SettingsRow label={t("ai.apiKey")} htmlFor="ai-key" description={t("ai.apiKeyHint")}>
        <Input
          id="ai-key"
          name="apiKey"
          type="password"
          value={config.apiKey}
          autocomplete="off"
          spellcheck={false}
          onInput={(event) => {
            store.cancel("fetch");
            store.change({ apiKey: event.currentTarget.value });
          }}
        />
      </SettingsRow>
      <SettingsRow label={t("ai.model")} htmlFor="ai-model" description={t("ai.modelHint")}>
        <FetchedSelect
          id="ai-model"
          value={config.model}
          options={models}
          loading={busy === "fetch"}
          placeholder={t("ai.fetchFirst")}
          fetchLabel={t("ai.fetchModels")}
          onChange={(model) => store.change({ model })}
          onFetch={() => void fetchModels()}
        />
      </SettingsRow>

      <SettingsRow label={t("ai.language")} htmlFor="ai-language">
        <Select
          id="ai-language"
          name="responseLanguage"
          value={config.responseLanguage}
          onChange={(event) => store.change({ responseLanguage: event.currentTarget.value })}
        >
          {!explanationLanguages.some(({ value }) => value === config.responseLanguage) && (
            <option value={config.responseLanguage}>
              {t("common.current", { value: config.responseLanguage || "Chinese" })}
            </option>
          )}
          {explanationLanguages.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </SettingsRow>
    </SettingsPage>
  );
}
