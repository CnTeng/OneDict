import {
  type AiConfig,
  type AnkiConfig,
  type ServerConfig,
  aiConfigSchema,
  ankiConfigSchema,
  serverConfigSchema,
  syncedConfigSchema,
} from "@common/config";
import type { IConfigService, IConfigStore, IStorageAdapter } from "@common/services";
import { serverGetSettings, serverPutSettings } from "@services/server/client";
import { ConfigStore } from "./store";

const STALE_SYNC_MS = 5 * 60 * 1000;

function withCloudPush<T>(store: IConfigStore<T>, push: () => void): IConfigStore<T> {
  return {
    get: () => store.get(),
    onDidChange: (listener) => store.onDidChange(listener),
    async set(config: T) {
      await store.set(config);
      push();
    },
  };
}

export class ConfigService implements IConfigService {
  readonly server: IConfigStore<ServerConfig>;
  readonly ai: IConfigStore<AiConfig>;
  readonly anki: IConfigStore<AnkiConfig>;

  private readonly rawAi: ConfigStore<AiConfig>;
  private readonly rawAnki: ConfigStore<AnkiConfig>;
  private lastSyncedAt = 0;
  private lastCheckedAt = 0;
  private inflightSync?: Promise<"pulled" | "pushed" | "skipped">;

  constructor(storage: IStorageAdapter) {
    this.server = new ConfigStore("extensions.onedict.config.server", serverConfigSchema, storage);
    this.rawAi = new ConfigStore("extensions.onedict.config.ai", aiConfigSchema, storage);
    this.rawAnki = new ConfigStore("extensions.onedict.config.anki", ankiConfigSchema, storage);

    const schedulePush = () => {
      void this.pushToServer().catch(() => undefined);
    };
    this.ai = withCloudPush(this.rawAi, schedulePush);
    this.anki = withCloudPush(this.rawAnki, schedulePush);
  }

  private async pushToServer(signal?: AbortSignal): Promise<void> {
    const server = await this.server.get();
    if (!server.url || !server.token) return;
    const [ai, anki] = await Promise.all([this.rawAi.get(), this.rawAnki.get()]);
    const updatedAt = await serverPutSettings(
      server,
      syncedConfigSchema.parse({ ai, anki }),
      signal,
    );
    if (updatedAt > 0) {
      this.lastSyncedAt = updatedAt;
      this.lastCheckedAt = Date.now();
    }
  }

  syncWithServer(signal?: AbortSignal): Promise<"pulled" | "pushed" | "skipped"> {
    if (this.inflightSync) return this.inflightSync;
    const task = this.runSync(signal).finally(() => {
      this.inflightSync = undefined;
    });
    this.inflightSync = task;
    return task;
  }

  syncIfStale(): void {
    if (this.inflightSync) return;
    if (Date.now() - this.lastCheckedAt < STALE_SYNC_MS) return;
    void this.syncWithServer().catch(() => undefined);
  }

  private async runSync(signal?: AbortSignal): Promise<"pulled" | "pushed" | "skipped"> {
    const server = await this.server.get();
    if (!server.url || !server.token) return "skipped";

    const remote = await serverGetSettings(server, signal);
    this.lastCheckedAt = Date.now();
    if (!remote) return "skipped";

    if (remote.settings) {
      if (remote.updatedAt !== this.lastSyncedAt) {
        await Promise.all([
          this.rawAi.set(remote.settings.ai),
          this.rawAnki.set(remote.settings.anki),
        ]);
        this.lastSyncedAt = remote.updatedAt;
      }
      return "pulled";
    }
    await this.pushToServer(signal);
    return "pushed";
  }
}
