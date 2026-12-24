// The visible wording, which entries show at a chapter, and how they are counted.

// "either" has no words: a character is only named when it matters.
const WHO = { Jason: "Jason only", Lucia: "Lucia only", both: "Jason and Lucia together" };

// "a", "a and b", "a, b and c"
const joined = (items) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

export function whenText(part) {
  const lines = [
    part.chapter > 1 && (part.mayOpenEarlier ? `Opens by Chapter ${part.chapter}` : `From Chapter ${part.chapter}`),
    part.until !== null && `Gone after Chapter ${part.until}`,
    part.urgent && "Don't put this off",
    part.who !== null && WHO[part.who],
    part.time,
    part.needs.length > 0 && `Needs ${joined(part.needs)}`,
    part.edition !== null && `${part.edition} only`,
    part.unconfirmed && "Unconfirmed",
  ].filter(Boolean);
  return lines.length > 0 ? lines : ["Any time"];
}

// The parts that have opened by this chapter, keeping their own numbers.
export function openParts(entry, chapter) {
  return entry.parts
    .map((part, index) => ({ part, number: index + 1 }))
    .filter(({ part }) => part.chapter <= chapter);
}

const isOpen = (entry, chapter) => openParts(entry, chapter).length > 0;
const earliestChapter = (entry) => Math.min(...entry.parts.map((p) => p.chapter));

export function visibleGroups(entries, chapter) {
  const visible = entries
    .filter((entry) => isOpen(entry, chapter))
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
  return Math.max(1, ...entries.flatMap((entry) => entry.parts.map((p) => p.chapter)));
}

export function countDone(entries, chapter, ticks) {
  const visible = entries.filter((entry) => isOpen(entry, chapter));
  const done = visible.filter((entry) => entry.parts.every((_, i) => ticks.has(`${entry.id}.${i + 1}`)));
  return { done: done.length, total: visible.length };
}
