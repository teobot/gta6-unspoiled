// The visible wording, which entries show at a chapter, and how they are counted.

// The story's chapters. Nothing new opens in the last one, but a visitor can still be on it.
const STORY_CHAPTERS = 5;

// How much there is to do, never what it is.
export const SIZES = { watch: "Just watch", moment: "Quick moment", job: "Short job", mission: "Full mission" };

// "either" has no words: a character is only named when it matters.
const WHO = { Jason: "Jason only", Lucia: "Lucia only", both: "Jason and Lucia together" };

// "a", "a and b", "a, b and c"
const joined = (items) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

// Whether a visitor on this chapter may have missed it: its last chapter is over, or it can be
// lost at a moment no guide pins down and the chapter it opened in is over.
export function isPast(part, chapter) {
  return part.until !== null ? part.until < chapter : part.urgent && part.chapter < chapter;
}

// Everything about when, except the hours, which have a line of their own.
export function whenText(part, chapter = part.chapter) {
  const past = isPast(part, chapter);
  const lines = [
    part.chapter > 1 && (part.mayOpenEarlier ? `Opens by Chapter ${part.chapter}` : `From Chapter ${part.chapter}`),
    part.until !== null && `Gone after Chapter ${part.until}`,
    part.urgent && !past && "Don't put this off",
    part.until === null && past && "May be gone by now",
    part.who !== null && WHO[part.who],
    part.time,
    part.needs.length > 0 && `Needs ${joined(part.needs)}`,
    part.edition !== null && `${part.edition} only`,
    part.unconfirmed && "Unconfirmed",
  ].filter(Boolean);
  return lines.length > 0 || part.hours ? lines : ["Any time"];
}

// The parts that have opened by this chapter, keeping their own numbers.
export function openParts(entry, chapter) {
  return entry.parts
    .map((part, index) => ({ part, number: index + 1 }))
    .filter(({ part }) => part.chapter <= chapter);
}

const isOpen = (entry, chapter) => openParts(entry, chapter).length > 0;
const earliestChapter = (entry) => Math.min(...entry.parts.map((p) => p.chapter));

const NONE = new Set();

export function visibleGroups(entries, chapter, hiddenSizes = NONE) {
  const visible = entries
    .filter((entry) => isOpen(entry, chapter) && !hiddenSizes.has(entry.size))
    .sort((a, b) => a.area.localeCompare(b.area, "en") || earliestChapter(a) - earliestChapter(b) || a.id - b.id);
  // Not Map.groupBy, which older phone browsers lack.
  const groups = [];
  for (const entry of visible) {
    if (groups.at(-1)?.area !== entry.area) groups.push({ area: entry.area, entries: [] });
    groups.at(-1).entries.push(entry);
  }
  return groups;
}

export function lastChapter(entries) {
  return Math.max(STORY_CHAPTERS, ...entries.flatMap((entry) => entry.parts.map((p) => p.chapter)));
}

export function countDone(entries, chapter, ticks, { skipped = NONE, hiddenSizes = NONE } = {}) {
  const visible = entries.filter(
    (entry) => isOpen(entry, chapter) && !hiddenSizes.has(entry.size) && !skipped.has(entry.id),
  );
  const done = visible.filter((entry) => entry.parts.every((_, i) => ticks.has(`${entry.id}.${i + 1}`)));
  return { done: done.length, total: visible.length };
}
