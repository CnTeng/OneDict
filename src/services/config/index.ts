import {
  type ConfigBackup,
  type WebdavConfig,
  aiConfigSchema,
  ankiConfigSchema,
  configBackupSchema,
  webdavConfigSchema,
} from "@common/config";
import { t } from "@common/i18n";
import type {
  ConfigBackupTarget,
  IAiConfigService,
  IAnkiConfigService,
  IConfigService,
  IFileService,
  IStorageAdapter,
  IWebdavConfigService,
} from "@common/services";
import { ConfigStore } from "./store";
import { WebdavBackup } from "./webdav";

const BACKUP_FILENAME = "onedict-config.json";

export class ConfigService implements IConfigService {
  readonly ai: IAiConfigService;
  readonly anki: IAnkiConfigService;
  readonly webdav: IWebdavConfigService;

  constructor(
    storage: IStorageAdapter,
    private readonly file: IFileService,
  ) {
    this.ai = new ConfigStore("extensions.onedict.config.ai", aiConfigSchema, storage);
    this.anki = new ConfigStore("extensions.onedict.config.anki", ankiConfigSchema, storage);
    this.webdav = new ConfigStore("extensions.onedict.config.webdav", webdavConfigSchema, storage);
  }

  testWebdav(config: WebdavConfig, signal?: AbortSignal): Promise<void> {
    return new WebdavBackup(config).test(signal);
  }

  readBackup(target: ConfigBackupTarget, signal?: AbortSignal): Promise<ConfigBackup> {
    signal?.throwIfAborted();
    const content =
      target.type === "local"
        ? this.file.read("json", signal)
        : new WebdavBackup(target.config).read(signal);
    return content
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

  async writeBackup(target: ConfigBackupTarget, signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted();
    const [ai, anki] = await Promise.all([this.ai.get(), this.anki.get()]);
    signal?.throwIfAborted();
    const content = JSON.stringify(configBackupSchema.parse({ ai, anki }), null, 2);
    if (target.type === "local") await this.file.write(BACKUP_FILENAME, content, signal);
    else await new WebdavBackup(target.config).write(content, signal);
  }

  async restoreBackup(backup: ConfigBackup): Promise<void> {
    const parsed = configBackupSchema.parse(backup);
    const results = await Promise.allSettled([this.ai.set(parsed.ai), this.anki.set(parsed.anki)]);
    if (results.some((result) => result.status === "rejected"))
      throw new Error(t("config.restoreFailed"));
  }
}
