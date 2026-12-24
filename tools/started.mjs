// Tells a tool whether it was started directly, or only imported by a test or another tool.
// Not import.meta.main: before Node 24.2 it is undefined, and a tool that trusted it would silently do nothing.
import { existsSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function isStarted(moduleUrl) {
  const started = process.argv[1]; // Not always a file: "node -e" puts its first argument here.
  if (!started || !existsSync(started)) return false;
  // One file can be spelled several ways: through a link, in other letter case, or as a short Windows name.
  return realpathSync.native(started) === realpathSync.native(fileURLToPath(moduleUrl));
}
