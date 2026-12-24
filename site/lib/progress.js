// Ticks and chapter: saving them, and carrying them in a link.

const KEY = "unspoiled.v1";
const NUMBER = "[1-9]\\d*";
const TICK = `${NUMBER}\\.${NUMBER}`;
const isTick = (value) => typeof value === "string" && new RegExp(`^${TICK}$`).test(value);
const isChapter = (value) => Number.isSafeInteger(value) && value >= 1;
// The closing "~x" shows that a link was not cut short.
const LINK = new RegExp(`^#p=v1~(${NUMBER})~((?:${TICK}(?:,${TICK})*)?)~x$`);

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
    chapter: isChapter(saved?.chapter) ? saved.chapter : 1,
    ticks: new Set(Array.isArray(saved?.ticks) ? saved.ticks.filter(isTick) : []),
  };
}

export function saveProgress(storage, { chapter, ticks }) {
  try {
    storage.setItem(KEY, JSON.stringify({ chapter, ticks: [...ticks] }));
    return true;
  } catch {
    return false;
  }
}

export function encodeProgress({ chapter, ticks }) {
  return `#p=v1~${chapter}~${[...ticks].sort(byNumber).join(",")}~x`;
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
  if (!isChapter(chapter)) return null;
  return { chapter, ticks: new Set(match[2] ? match[2].split(",") : []) };
}

export function mergeProgress(a, b) {
  return { chapter: Math.max(a.chapter, b.chapter), ticks: new Set([...a.ticks, ...b.ticks]) };
}
