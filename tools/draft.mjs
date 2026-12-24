// Turns a plain draft into the site's files and back.
// Nothing here may print or put in an error a title, a name or other hidden text.
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { SIZES } from "../site/lib/entries.js";
import { isHours } from "../site/lib/hours.js";
import { MAP } from "../site/lib/map.js";
import { scramble, unscramble } from "../site/lib/scramble.js";
import { findLeaks } from "./leaks.mjs";
import { isStarted } from "./started.mjs";

const isText = (value) => typeof value === "string" && value.trim() !== "";
const isTextOrNull = (value) => value === null || isText(value);
const isTextList = (value) => Array.isArray(value) && value.every(isText);
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isYesNo = (value) => typeof value === "boolean";
const isWithin = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

// A dot on the map, or a circle when "around" is more than 0.
const isSpot = (value) =>
  isObject(value)
  && Object.keys(value).sort().join() === "around,x,y"
  && isWithin(value.x, 0, MAP.width)
  && isWithin(value.y, 0, MAP.height)
  && isWithin(value.around, 0, MAP.width / 4);

// Field -> [test, what to say when it fails]
const ENTRY_FIELDS = {
  id: [(v) => Number.isInteger(v) && v >= 1, "id must be a whole number from 1"],
  area: [isText, "area is empty"],
  size: [(v) => isText(v) && Object.hasOwn(SIZES, v), `size must be one of ${Object.keys(SIZES).join(", ")}`],
  kind: [(v) => v === "mission" || v === "encounter", "kind must be mission or encounter"],
  title: [isText, "title is empty"],
  names: [isTextList, "names must be a list of words"],
  pickedBy: [isTextList, "pickedBy must be a list of web addresses"],
  parts: [(v) => Array.isArray(v) && v.length > 0, "needs at least one part"],
};

const CLUE_LENGTH = 60;

const PART_FIELDS = {
  place: [isText, "place is empty"],
  chapter: [(v) => Number.isInteger(v) && v >= 1, "chapter must be a whole number from 1"],
  mayOpenEarlier: [isYesNo, "mayOpenEarlier must be true or false"],
  until: [(v) => v === null || Number.isInteger(v), "until must be a chapter number or null"],
  urgent: [isYesNo, "urgent must be true or false"],
  who: [(v) => [null, "either", "Jason", "Lucia", "both"].includes(v), "who is not one of the listed values"],
  hours: [(v) => v === null || isHours(v), "hours must be null or in one of the two forms in site/lib/hours.js"],
  time: [isTextOrNull, "time must be text or null"],
  needs: [isTextList, "needs must be a list"],
  edition: [isTextOrNull, "edition must be text or null"],
  unconfirmed: [isYesNo, "unconfirmed must be true or false"],
  spots: [(v) => Array.isArray(v) && v.every(isSpot), "spots must be a list of { x, y, around } in whole map units"],
  what: [isText, "what is empty"],
  steps: [isTextOrNull, "steps must be text or null"],
  clue: [(v) => isText(v) && v.length <= CLUE_LENGTH, `clue must be one line of at most ${CLUE_LENGTH} characters`],
  sources: [isTextList, "sources must be a list of web addresses"],
  disagreement: [isTextOrNull, "disagreement must be text or null"],
};

function checkFields(object, fields, report) {
  for (const [name, [test, message]] of Object.entries(fields)) {
    if (!test(object[name])) report(message);
  }
  // Unknown fields would be silently lost on unpacking.
  if (Object.keys(object).some((name) => !Object.hasOwn(fields, name))) report("has an unexpected field");
}

// The site an address belongs to, or null if it is not a web address.
function siteOf(address) {
  try {
    const url = new URL(address);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function checkAddresses(addresses, needsTwoSites, field, report) {
  if (!isTextList(addresses)) return;
  const sites = addresses.map(siteOf);
  if (sites.includes(null)) report(`${field} holds something that is not a web address`);
  if (needsTwoSites && new Set(sites.filter(Boolean)).size < 2) report(`${field} needs two different sites`);
}

export function validateDraft(draft, existingIds) {
  if (!Array.isArray(draft)) return ["draft: must be a list of entries"];
  const problems = [];
  const seen = new Set();

  draft.forEach((entry, index) => {
    if (!isObject(entry)) {
      problems.push(`draft: item ${index + 1} is not an entry`);
      return;
    }
    // Only a number is safe to repeat back.
    const label = typeof entry.id === "number" ? entry.id : "?";
    const report = (message) => problems.push(`entry ${label}: ${message}`);

    checkFields(entry, ENTRY_FIELDS, report);
    if (seen.has(entry.id)) report("id is used more than once");
    seen.add(entry.id);
    checkAddresses(entry.pickedBy, entry.kind === "encounter", "pickedBy", report);

    if (!Array.isArray(entry.parts)) return;
    entry.parts.forEach((part, partIndex) => {
      const reportPart = (message) => report(`part ${partIndex + 1}: ${message}`);
      if (!isObject(part)) return reportPart("is not a part");
      checkFields(part, PART_FIELDS, reportPart);
      if (part.mayOpenEarlier === true && !(part.chapter > 1)) reportPart("mayOpenEarlier needs a chapter above 1");
      if (Number.isInteger(part.until) && part.until < part.chapter) reportPart("until is before chapter");
      checkAddresses(part.sources, part.unconfirmed !== true, "sources", reportPart);
    });
  });

  for (const id of existingIds) {
    if (!seen.has(id)) problems.push(`entry ${id}: is already listed and cannot be removed`);
  }
  return problems;
}

const paths = (root, id) => ({
  spoiler: join(root, "site/data/h", `${id}-s.txt`),
  stuck: join(root, "site/data/h", `${id}-k.txt`),
  clue: join(root, "site/data/h", `${id}-c.txt`),
  research: join(root, "research", `${id}.txt`),
});

const entriesPath = (root) => join(root, "site/data/entries.json");
const readEntries = (root) => JSON.parse(readFileSync(entriesPath(root), "utf8"));
const readHidden = (path) => unscramble(readFileSync(path, "utf8"));
const writeHidden = (path, value) => writeFileSync(path, scramble(value) + "\n");

const visiblePart = (p) => ({
  place: p.place,
  chapter: p.chapter,
  mayOpenEarlier: p.mayOpenEarlier,
  until: p.until,
  urgent: p.urgent,
  who: p.who,
  hours: p.hours,
  time: p.time,
  needs: p.needs,
  edition: p.edition,
  unconfirmed: p.unconfirmed,
  stuck: p.steps !== null,
  spots: p.spots,
});

// Saved ticks go by part number, so what is listed under a number has to stay under it.
function findMovedTicks(draft, listed, root) {
  const problems = [];
  for (const { id, parts: oldParts } of listed) {
    const { parts } = draft.find((entry) => entry.id === id);
    if (parts.length < oldParts.length) {
      problems.push(`entry ${id}: had ${oldParts.length} parts and now has ${parts.length}, which would move saved ticks`);
    }
    const oldTexts = readHidden(paths(root, id).spoiler).parts;
    parts.forEach(({ what }, i) => {
      const old = oldTexts.indexOf(what);
      if (old === -1 || what === oldTexts[i]) return;
      problems.push(`entry ${id}: part ${i + 1}: has the text part ${old + 1} had, which would move saved ticks`);
    });
  }
  return problems;
}

export function packDraft(draft, root) {
  const listed = existsSync(entriesPath(root)) ? readEntries(root) : [];
  let problems = validateDraft(draft, listed.map((e) => e.id));
  // Only a valid draft is safe to search.
  if (problems.length === 0) problems = [...findMovedTicks(draft, listed, root), ...findLeaks(draft, [])];
  if (problems.length > 0) throw Object.assign(new Error(problems.join("\n")), { problems });

  const entries = [...draft].sort((a, b) => a.id - b.id);
  mkdirSync(join(root, "site/data/h"), { recursive: true });
  mkdirSync(join(root, "research"), { recursive: true });

  for (const { id, title, kind, names, pickedBy, parts } of entries) {
    const path = paths(root, id);
    writeHidden(path.spoiler, { title, parts: parts.map((p) => p.what) });
    writeHidden(path.clue, { parts: parts.map((p) => p.clue) });
    if (parts.some((p) => p.steps !== null)) writeHidden(path.stuck, { parts: parts.map((p) => p.steps) });
    else rmSync(path.stuck, { force: true });
    writeHidden(path.research, {
      kind,
      names,
      pickedBy,
      parts: parts.map(({ sources, disagreement }) => ({ sources, disagreement })),
    });
  }

  const visible = entries.map(({ id, area, size, parts }) => ({ id, area, size, parts: parts.map(visiblePart) }));
  writeFileSync(entriesPath(root), JSON.stringify(visible, null, 2) + "\n");
}

export function unpackDraft(root) {
  return readEntries(root).map(({ id, area, size, parts }) => {
    const path = paths(root, id);
    const spoiler = readHidden(path.spoiler);
    const research = readHidden(path.research);
    const steps = parts.some((p) => p.stuck) ? readHidden(path.stuck).parts : [];
    // Lists packed before there were clues have no file for them.
    const clues = existsSync(path.clue) ? readHidden(path.clue).parts : [];
    return {
      id,
      area,
      size,
      kind: research.kind,
      title: spoiler.title,
      names: research.names,
      pickedBy: research.pickedBy,
      parts: parts.map(({ stuck, clue: _, ...visible }, i) => ({
        // Lists packed before these fields were added lack them.
        mayOpenEarlier: false,
        hours: null,
        spots: [],
        ...visible,
        what: spoiler.parts[i],
        steps: stuck ? steps[i] : null,
        clue: clues[i] ?? null,
        ...research.parts[i],
      })),
    };
  });
}

// The real location of a path, following links, even if the file is not there yet.
function realLocation(path) {
  if (existsSync(path)) return realpathSync.native(path);
  const parent = dirname(path);
  return parent === path ? path : join(realLocation(parent), basename(path));
}

function isInside(folder, path) {
  const rel = relative(realLocation(folder), realLocation(path));
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

function main([command, file]) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  if ((command !== "pack" && command !== "unpack") || !file) {
    throw new Error("Usage: node tools/draft.mjs pack|unpack <file>");
  }
  const draftPath = resolve(file);
  if (isInside(root, draftPath)) throw new Error("Keep drafts outside the project");

  if (command === "unpack") {
    const draft = unpackDraft(root);
    try {
      writeFileSync(draftPath, JSON.stringify(draft, null, 2) + "\n", { flag: "wx" });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      throw new Error("That file already exists. Choose another name, or delete it first.");
    }
    console.log(`Unpacked ${draft.length} entries`);
    return;
  }

  const text = readFileSync(draftPath, "utf8").replace(/^\uFEFF/, "");
  let draft;
  try {
    draft = JSON.parse(text);
  } catch {
    // The parser's message quotes the draft.
    throw new Error("The draft is not valid JSON");
  }
  packDraft(draft, root);
  console.log(`Packed ${draft.length} entries`);
}

if (isStarted(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
