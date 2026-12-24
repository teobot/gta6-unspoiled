// Opens the page with invented entries in place of the real list.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { packDraft } from "../../tools/draft.mjs";
import { fixtureDraft } from "../fixtures/draft.mjs";

// The packed files by address, such as "h/3-s.txt". Kept in memory so the folder can go at once.
function packFiles(draft) {
  const root = mkdtempSync(join(tmpdir(), "unspoiled-"));
  try {
    packDraft(draft, root);
    const data = join(root, "site/data");
    const names = readdirSync(data, { recursive: true }).filter((name) => extname(name) !== "");
    return new Map(names.map((name) => [name.replaceAll("\\", "/"), readFileSync(join(data, name), "utf8")]));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const fixtureFiles = packFiles(fixtureDraft);

export async function openPage(page, { hash = "", blockStorage = false, draft } = {}) {
  const files = draft ? packFiles(draft) : fixtureFiles;
  // Set on the context, so a test can still replace an answer with page.route.
  await page.context().route("**/data/**", (route) => {
    const name = new URL(route.request().url()).pathname.split("/data/")[1];
    if (!files.has(name)) return route.fulfill({ status: 404 });
    const contentType = extname(name) === ".json" ? "application/json" : "text/plain";
    return route.fulfill({ contentType, body: files.get(name) });
  });
  if (blockStorage) {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() { throw new DOMException("Blocked", "SecurityError"); },
      });
    });
  }
  await page.goto(`/${hash}`);
}
