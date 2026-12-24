// Ticks, skips and chapter: saving them, and carrying them in a link.
import { SIZES } from "./entries.js";

const KEY = "unspoiled.v1";
const NUMBER = "[1-9]\\d*";
const TICK = `${NUMBER}\\.${NUMBER}`;
const isTick = (value) => typeof value === "string" && new RegExp(`^${TICK}$`).test(value);
const isCount = (value) => Number.isSafeInteger(value) && value >= 1;
// Chapter, ticks, then skipped entries if there are any. The closing "~x" shows that a link was not cut short.
const LINK = new RegExp(`^#p=v1~(${NUMBER})~((?:${TICK}(?:,${TICK})*)?)(?:~(${NUMBER}(?:,${NUMBER})*))?~x$`);

const setOf = (list, isValid) => new Set(Array.isArray(list) ? list.filter(isValid) : []);
// Left out of what is saved when there is nothing to say.
const listOrNothing = (set) => (set.size > 0 ? [...set] : undefined);

// By entry number, then part number.
const byNumber = (a, b) => {
  const [entryA, partA] = a.split(".");
  const [entryB, partB] = b.split(".");
  return entryA - entryB || partA - partB;
};

export function loadProgress(storage) {
  let saved;
  try {
    saved = JSON.parse(storage.getItem(KEY));
  } catch {
    // Blocked or damaged: start fresh.
  }
  return {
    chapter: isCount(saved?.chapter) ? saved.chapter : 1,
    ticks: setOf(saved?.ticks, isTick),
    skipped: setOf(saved?.skipped, isCount),
    showSizes: saved?.showSizes === true,
    hiddenSizes: setOf(saved?.hiddenSizes, (size) => Object.hasOwn(SIZES, size)),
  };
}

export function saveProgress(storage, { chapter, ticks, skipped, showSizes, hiddenSizes }) {
  try {
    storage.setItem(KEY, JSON.stringify({
      chapter,
      ticks: [...ticks],
      skipped: listOrNothing(skipped),
      showSizes: showSizes || undefined,
      hiddenSizes: listOrNothing(hiddenSizes),
    }));
    return true;
  } catch {
    return false;
  }
}

export function encodeProgress({ chapter, ticks, skipped }) {
  const skips = skipped.size > 0 ? `~${[...skipped].sort((a, b) => a - b).join(",")}` : "";
  return `#p=v1~${chapter}~${[...ticks].sort(byNumber).join(",")}${skips}~x`;
}

// Whole or not. Some apps encode the "=" when they pass a link on.
export const isProgressLink = (hash) => /^#p(=|%3[Dd])/.test(hash);

export function decodeProgress(hash) {
  let text;
  try {
    // Some apps re-encode a link's punctuation when they pass it on.
    text = decodeURIComponent(hash);
  } catch {
    return null; // Cut off in the middle of a code.
  }
  const match = LINK.exec(text);
  if (!match) return null;
  const chapter = Number(match[1]);
  const skipped = match[3] ? match[3].split(",").map(Number) : [];
  if (![chapter, ...skipped].every(isCount)) return null;
  return { chapter, ticks: new Set(match[2] ? match[2].split(",") : []), skipped: new Set(skipped) };
}

export function mergeProgress(a, b) {
  return {
    chapter: Math.max(a.chapter, b.chapter),
    ticks: new Set([...a.ticks, ...b.ticks]),
    skipped: new Set([...a.skipped, ...b.skipped]),
  };
}
