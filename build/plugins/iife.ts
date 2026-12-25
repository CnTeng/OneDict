import { type Plugin, type ResolvedConfig, build } from "vite";

const VIRTUAL_PREFIX = "\0iife:";

interface IifeOptions {
  entry: string;
  name: string;
  base64: boolean;
}

export function iifePlugin(): Plugin {
  let viteConfig: ResolvedConfig;

  return {
    name: "vite-plugin-iife",
    enforce: "pre",

    config() {
      return {
        build: {
          rolldownOptions: {
            experimental: { importAttributes: true },
          },
        },
      };
    },

    configResolved(config) {
      viteConfig = config;
    },

    async resolveId(source, importer, options) {
      if (options.attributes?.type !== "iife") return null;

      const resolved = await this.resolve(source, importer, { skipSelf: true, attributes: {} });
      if (!resolved) return null;

      const name = options.attributes.name;
      if (!name) throw new Error(`IIFE import requires a global name: ${source}`);

      const base64 = options.attributes.base64 === "true";
      return {
        id: `${VIRTUAL_PREFIX}${JSON.stringify({ entry: resolved.id, name, base64 } satisfies IifeOptions)}`,
        attributes: {},
      };
    },

    async load(id) {
      if (!id.startsWith(VIRTUAL_PREFIX)) return null;

      const { entry, name, base64 } = JSON.parse(id.slice(VIRTUAL_PREFIX.length)) as IifeOptions;

      const result = await build({
        configFile: false,
        root: viteConfig.root,
        input: entry,
        plugins: [iifePlugin()],
        build: {
          lib: {
            formats: ["iife"],
            name,
          },
          write: false,
          minify: true,
        },
        resolve: {
          alias: viteConfig.resolve.alias,
          tsconfigPaths: viteConfig.resolve.tsconfigPaths,
        },
        logLevel: "silent",
      });

      const output = Array.isArray(result) ? result[0] : result;
      const chunk = "output" in output ? output.output[0] : null;
      if (!chunk || !("code" in chunk)) {
        throw new Error(`Failed to bundle IIFE: ${entry}`);
      }

      return {
        code: `export default ${JSON.stringify(base64 ? Buffer.from(chunk.code).toString("base64") : chunk.code)};`,
        map: null,
      };
    },
  };
}
