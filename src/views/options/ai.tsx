import { aiConfigSchema } from "@common/config";
import { t } from "@common/i18n";
import { useServices } from "@views/services";
import { IconButton } from "@views/ui/button";
import { Input } from "@views/ui/input";
import { Select } from "@views/ui/select";
import { Eye, EyeOff } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";
import { SettingsPage, SettingsRow } from "./form";
import { useSettingsStore } from "./store";

const explanationLanguages = [
  { value: "Chinese", label: "中文" },
  { value: "English", label: "English" },
  { value: "Japanese", label: "日本語" },
  { value: "Korean", label: "한국어" },
  { value: "French", label: "Français" },
  { value: "German", label: "German" },
  { value: "Spanish", label: "Español" },
];

export function AiSettings({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void }) {
  const { config: configService, ai: aiService } = useServices();
  const store = useSettingsStore(configService.ai, aiConfigSchema, onDirtyChange);
  const config = store.config.value;
  const [models, setModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [showApiKey, setShowApiKey] = useState(false);

  useEffect(() => {
    const parsed = aiConfigSchema.safeParse(config);
    if (!parsed.success || !parsed.data.baseUrl) {
      setModels([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        setLoadingModels(true);
        void aiService.listModels(parsed.data, controller.signal).then(
          (list) => {
            if (!controller.signal.aborted) {
              setModels(list);
              setLoadingModels(false);
            }
          },
          () => {
            if (!controller.signal.aborted) {
              setModels([]);
              setLoadingModels(false);
            }
          },
        );
      },
      reloadTick > 0 ? 0 : 500,
    );

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [config.baseUrl, config.apiKey, reloadTick, aiService]);

  const isZotero = "Zotero" in globalThis;
  const apiKeyProps = {
    id: "ai-key",
    name: "apiKey",
    value: config.apiKey,
    autocomplete: "off",
    spellcheck: false,
    class: isZotero ? undefined : "pr-10 [&::-ms-reveal]:hidden",
    onInput: (event: Event & { currentTarget: HTMLInputElement }) =>
      store.change({ apiKey: event.currentTarget.value }),
  };

  return (
    <SettingsPage
      title="AI"
      description={t("ai.description")}
      store={store}
      onTest={(next, signal) => aiService.testConnection(next, signal)}
    >
      <SettingsRow label={t("ai.baseUrl")} htmlFor="ai-url" description={t("ai.baseUrlHint")}>
        <Input
          id="ai-url"
          name="baseUrl"
          type="url"
          required
          value={config.baseUrl}
          onInput={(event) => store.change({ baseUrl: event.currentTarget.value })}
        />
      </SettingsRow>
      <SettingsRow label={t("ai.apiKey")} htmlFor="ai-key" description={t("ai.apiKeyHint")}>
        {isZotero ? (
          <Input type="password" {...apiKeyProps} />
        ) : (
          <div class="relative w-full">
            {showApiKey ? (
              <Input type="text" {...apiKeyProps} />
            ) : (
              <Input type="password" {...apiKeyProps} />
            )}
            <IconButton
              label={showApiKey ? "Hide API key" : "Show API key"}
              onClick={() => setShowApiKey((v) => !v)}
              class="absolute top-1/2 right-1.5 size-7 -translate-y-1/2"
            >
              {showApiKey ? <EyeOff class="size-4" /> : <Eye class="size-4" />}
            </IconButton>
          </div>
        )}
      </SettingsRow>
      <SettingsRow label={t("ai.model")} htmlFor="ai-model" description={t("ai.modelHint")}>
        <Select
          id="ai-model"
          name="model"
          value={config.model}
          disabled={loadingModels && !models.length}
          onFocus={() => {
            if (!models.length && !loadingModels) setReloadTick((n) => n + 1);
          }}
          onChange={(event) => store.change({ model: event.currentTarget.value })}
        >
          <option value="" selected={!config.model} disabled={!models.length}>
            {loadingModels && !models.length
              ? t("ai.fetching")
              : models.length
                ? t("common.selectOption")
                : t("ai.fetchFirst")}
          </option>
          {config.model && !models.includes(config.model) && (
            <option value={config.model}>{t("common.current", { value: config.model })}</option>
          )}
          {models.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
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
              {t("common.current", { value: config.responseLanguage })}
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
