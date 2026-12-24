// Loaded with --import, this makes a tool see import.meta.main as Node before 24.2 does: undefined.
import { registerHooks } from "node:module";

registerHooks({
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (!url.endsWith(".mjs")) return loaded;
    return { ...loaded, source: String(loaded.source).replaceAll("import.meta.main", "undefined") };
  },
});
