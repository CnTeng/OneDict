import {
  type AiConfig,
  type AnkiConfig,
  type ConfigBackup,
  type ServerConfig,
  aiConfigSchema,
  ankiConfigSchema,
  configBackupSchema,
  serverConfigSchema,
} from "@common/config";
import { t } from "@common/i18n";
import type { IConfigService, IConfigStore, IFileService, IStorageAdapter } from "@common/services";
import { ConfigStore } from "./store";

const BACKUP_FILENAME = "onedict-config.json";

export class ConfigService implements IConfigService {
  readonly server: IConfigStore<ServerConfig>;
  readonly ai: IConfigStore<AiConfig>;
  readonly anki: IConfigStore<AnkiConfig>;

  constructor(
    storage: IStorageAdapter,
    private readonly file: IFileService,
  ) {
    this.server = new ConfigStore("extensions.onedict.config.server", serverConfigSchema, storage);
    this.ai = new ConfigStore("extensions.onedict.config.ai", aiConfigSchema, storage);
    this.anki = new ConfigStore("extensions.onedict.config.anki", ankiConfigSchema, storage);
  }

  readBackup(signal?: AbortSignal): Promise<ConfigBackup> {
    signal?.throwIfAborted();
    return this.file
      .read("json", signal)
      .then((text) => {
        signal?.throwIfAborted();
        return configBackupSchema.safeParse(JSON.parse(text));
      })
      .then((result) => {
        if (!result.success) throw new Error(t("config.invalidBackup"));
        return result.data;
      })
      .catch((error: unknown) => {
        if (error instanceof SyntaxError)
          throw new Error(t("config.invalidBackup"), { cause: error });
        throw error;
      });
  }

  async writeBackup(signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted();
    const [ai, anki] = await Promise.all([this.ai.get(), this.anki.get()]);
    signal?.throwIfAborted();
    const content = JSON.stringify(configBackupSchema.parse({ ai, anki }), null, 2);
    await this.file.write(BACKUP_FILENAME, content, signal);
  }

  async restoreBackup(backup: ConfigBackup): Promise<void> {
    const parsed = configBackupSchema.parse(backup);
    const results = await Promise.allSettled([this.ai.set(parsed.ai), this.anki.set(parsed.anki)]);
    if (results.some((result) => result.status === "rejected"))
      throw new Error(t("config.restoreFailed"));
  }
}
