import { type ServerConfig, type SyncedConfig, syncedConfigSchema } from "@common/config";
import { t } from "@common/i18n";
import ky, {
  type Options,
  type StandardSchemaV1,
  type StandardSchemaV1InferOutput,
  isHTTPError,
  isNetworkError,
  isTimeoutError,
} from "ky";
import * as z from "zod";

const serverErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

const connectStartResponseSchema = z.object({
  id: z.string(),
  poll_secret: z.string(),
  verification_url: z.string(),
  expires_in: z.number(),
});

const connectPollResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("pending") }),
  z.object({ status: z.literal("approved"), email: z.string(), token: z.string() }),
  z.object({ status: z.literal("expired") }),
]);

const settingsResponseSchema = z.object({
  settings: syncedConfigSchema.nullable(),
  updated_at: z.number(),
});

export type ServerConnectStart = z.output<typeof connectStartResponseSchema>;
export type ServerConnectPoll = z.output<typeof connectPollResponseSchema>;
export type ServerRequest = <S extends StandardSchemaV1>(
  path: string,
  schema: S,
  options?: Options,
) => Promise<StandardSchemaV1InferOutput<S>>;

function normalizeServerUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) throw new Error(t("errors.ankiBridgeUrl"));
  return trimmed;
}

async function handleServerError(error: unknown, authenticated: boolean): Promise<never> {
  if (isNetworkError(error) || isTimeoutError(error)) {
    throw new Error(t("errors.ankiBridgeConnection"), { cause: error });
  }
  if (isHTTPError(error)) {
    const parsed = serverErrorSchema.safeParse(await error.response.json().catch(() => null));
    const code = parsed.success ? parsed.data.error.code : undefined;
    if (authenticated && (error.response.status === 401 || code === "unauthorized")) {
      throw new Error(t("errors.ankiBridgeAuth"), { cause: error });
    }
    if (code === "sync_in_progress") {
      throw new Error(t("errors.ankiBridgeSyncing"), { cause: error });
    }
    if (parsed.success) {
      throw new Error(parsed.data.error.message, { cause: error });
    }
  }
  throw error;
}

export function createServerClient(config: ServerConfig, signal?: AbortSignal): ServerRequest {
  const baseUrl = normalizeServerUrl(config.url);
  const token = config.token.trim();
  if (!token) throw new Error(t("errors.ankiBridgeToken"));

  const client = ky.create({
    prefix: baseUrl,
    headers: { Authorization: `Bearer ${token}` },
    signal,
    retry: 0,
  });

  return <S extends StandardSchemaV1>(
    path: string,
    schema: S,
    options?: Options,
  ): Promise<StandardSchemaV1InferOutput<S>> => {
    signal?.throwIfAborted();
    return client(path, options)
      .json(schema)
      .catch((error) => handleServerError(error, true));
  };
}

async function postPublic<S extends StandardSchemaV1>(
  serverUrl: string,
  path: string,
  json: unknown,
  schema: S,
  signal?: AbortSignal,
): Promise<StandardSchemaV1InferOutput<S>> {
  const baseUrl = normalizeServerUrl(serverUrl);
  try {
    return await ky.post(`${baseUrl}/${path}`, { json, signal, retry: 0 }).json(schema);
  } catch (error) {
    return handleServerError(error, false);
  }
}

export function serverStartConnect(
  serverUrl: string,
  clientName: string,
  signal?: AbortSignal,
): Promise<ServerConnectStart> {
  return postPublic(
    serverUrl,
    "v1/auth/connect/start",
    { client_name: clientName },
    connectStartResponseSchema,
    signal,
  );
}

export function serverPollConnect(
  serverUrl: string,
  id: string,
  pollSecret: string,
  signal?: AbortSignal,
): Promise<ServerConnectPoll> {
  return postPublic(
    serverUrl,
    "v1/auth/connect/poll",
    { id, poll_secret: pollSecret },
    connectPollResponseSchema,
    signal,
  );
}

export async function serverGetSettings(
  config: ServerConfig,
  signal?: AbortSignal,
): Promise<{ settings: SyncedConfig | null; updatedAt: number } | null> {
  if (!config.url.trim() || !config.token.trim()) return null;
  const request = createServerClient(config, signal);
  const res = await request("v1/settings", settingsResponseSchema);
  return { settings: res.settings, updatedAt: res.updated_at };
}

export async function serverPutSettings(
  config: ServerConfig,
  settings: SyncedConfig,
  signal?: AbortSignal,
): Promise<number> {
  if (!config.url.trim() || !config.token.trim()) return 0;
  const request = createServerClient(config, signal);
  const res = await request("v1/settings", settingsResponseSchema, {
    method: "put",
    json: { settings },
  });
  return res.updated_at;
}

const recordLookupResponseSchema = z.object({
  word: z.string(),
  count: z.number(),
});

export async function serverRecordLookup(
  config: ServerConfig,
  word: string,
  context = "",
): Promise<number> {
  const cleanWord = word.trim();
  if (!cleanWord || !config.url.trim() || !config.token.trim()) return 0;
  const request = createServerClient(config);
  const res = await request("v1/lookups", recordLookupResponseSchema, {
    method: "post",
    json: { word: cleanWord, context: context.trim() },
  });
  return res.count;
}
