// The map's grid and which spots go on it.
import { isPast, openParts } from "./entries.js";

// The map's grid, shared by the drawing in map.svg and every spot in the list.
// x runs from the west edge and y from the north edge, on one scale.
export const MAP = { width: 1000, height: 1429 };

// A part with no fixed place, or from a list made before the map, has no spots.
const spotsOf = (part) => part.spots ?? [];

export function hasSpots(entry, chapter) {
  return openParts(entry, chapter).some(({ part }) => spotsOf(part).length > 0);
}

const NONE = new Set();

// Every spot the map shows at this chapter. Grey ones come first, so that the others draw on top.
export function mapSpots(entries, chapter, { ticks = NONE, skipped = NONE, hiddenSizes = NONE } = {}) {
  const spots = entries
    .filter((entry) => !hiddenSizes.has(entry.size))
    .flatMap((entry) => openParts(entry, chapter).flatMap(({ part, number }) => {
      const isGrey = ticks.has(`${entry.id}.${number}`) || skipped.has(entry.id) || isPast(part, chapter);
      return spotsOf(part).map((spot) => ({ entry, part, number, spot, isGrey }));
    }));
  return spots.sort((a, b) => Number(b.isGrey) - Number(a.isGrey));
}
