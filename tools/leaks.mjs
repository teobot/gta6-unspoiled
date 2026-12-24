// Finds a title or name in anything a visitor sees without clicking Spoiler. Done it? may name its own entry only.
// Nothing here may print or put in an error the term it found.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isStarted } from "./started.mjs";

const PART_FIELDS = ["place", "time", "needs", "edition", "steps"];

// Makes two ways of writing the same text compare equal: accent encoding and curly apostrophes.
const plain = (text) => text.normalize("NFC").replace(/[\u2018\u2019]/g, "'");

const WORD = "[\\p{L}\\p{M}\\p{N}]";
const isWord = new RegExp(WORD, "u");
const END_PUNCTUATION = /^[\p{P}\s]+|[\p{P}\s]+$/gu;

// The term as literal whole words, without the punctuation at its ends, which people often leave off.
// A term that is all punctuation is kept as written. An end that is not a letter or number needs no boundary.
function pattern(term) {
  const written = plain(term);
  const chars = [...(written.replace(END_PUNCTUATION, "") || written.trim())];
  const before = isWord.test(chars[0]) ? `(?<!${WORD})` : "";
  const after = isWord.test(chars.at(-1)) ? `(?!${WORD})` : "";
  const words = chars.join("").split(/\s+/).map((word) => RegExp.escape(word));
  return new RegExp(before + words.join("\\s+") + after, "iu");
}

export function findLeaks(draft, pageFiles) {
  const hidden = draft.map(({ id, title, names }) => ({
    id,
    patterns: [title, ...names].map(pattern),
    // An ordinary word, written small, says nothing about another entry once it is behind a button.
    properNames: [title, ...names.filter((name) => /^\p{Lu}/u.test(name))].map(pattern),
  }));
  const leaks = [];

  // A field is one text, a list of texts, or null.
  const check = (value, where, kind = "patterns") => {
    const texts = [value].flat().filter((text) => text !== null).map(plain);
    for (const { id, [kind]: terms } of hidden) {
      if (terms.some((p) => texts.some((text) => p.test(text)))) leaks.push(`${where} gives away entry ${id}`);
    }
  };

  // A clue may name its own entry. Another entry can share that name, so take it out before looking.
  const withoutOwn = (clue, own) => own.reduce((text, p) => text.replace(new RegExp(p, "giu"), "\n"), plain(clue ?? ""));

  for (const [index, { id, area, parts }] of draft.entries()) {
    check(area, `entry ${id}: area`);
    parts.forEach((part, i) => {
      for (const field of PART_FIELDS) check(part[field], `entry ${id}, part ${i + 1}: ${field}`);
      check(withoutOwn(part.clue, hidden[index].patterns), `entry ${id}, part ${i + 1}: clue`, "properNames");
    });
  }
  for (const { name, text } of pageFiles) check(text, name);
  return leaks;
}

function readPageFiles(site) {
  return readdirSync(site, { recursive: true })
    .filter((path) => /\.(html|js|css)$/i.test(path))
    .sort()
    .map((path) => ({ name: path.replaceAll("\\", "/"), text: readFileSync(join(site, path), "utf8") }));
}

async function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  let draft = [];
  if (existsSync(join(root, "site/data/entries.json"))) {
    // Imported here because draft.mjs imports this file.
    const { unpackDraft } = await import("./draft.mjs");
    try {
      draft = unpackDraft(root);
    } catch (error) {
      // The parser's message quotes the list.
      if (error instanceof SyntaxError) throw new Error("site/data/entries.json is not valid JSON");
      throw error;
    }
  }
  const leaks = findLeaks(draft, readPageFiles(join(root, "site")));
  if (leaks.length === 0) return console.log("No leaks");
  console.log(leaks.join("\n"));
  process.exitCode = 1;
}

if (isStarted(import.meta.url)) {
  // Not awaited: draft.mjs could not load while this file was still loading.
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
