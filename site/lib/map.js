// The map's grid, the pictures under it and which spots go on it.
import { isPast, openParts } from "./entries.js";

// The map's grid, shared by the pictures and every spot in the list.
// x runs from the west edge and y from the north edge, on one scale: 12.6 of the game's metres to a unit.
export const MAP = { width: 1000, height: 1429 };

// The part of the grid that the pictures show: a little more to the north, so that no island is cut off.
export const FRAME = { left: 0, top: -21, width: 1000, height: 1450 };

// Sharper pictures than map/all.webp, cut into squares, and the width in pixels from which the map needs them.
// The numbers are the ones the squares have in Open GTA 6 Map.
export const LEVELS = [
  { name: 1, rows: [1, 6], columns: [1, 4], from: 1900 },
  { name: 2, rows: [3, 12], columns: [3, 9], from: 3800 },
  { name: 3, rows: [6, 24], columns: [6, 18], from: 7600 },
];

// Where each of a level's squares goes on the grid.
export function squares({ name, rows, columns }) {
  // In the game's metres, square 0-0 starts at -16384, 16384, and a square of level 0 is 8192 across.
  const metres = 8192 / 2 ** name;
  const found = [];
  for (let row = rows[0]; row <= rows[1]; row++) {
    for (let column = columns[0]; column <= columns[1]; column++) {
      found.push({
        src: `map/${name}/${row}-${column}.webp`,
        x: (column * metres - 16384 + 9700) / 12.6,
        y: (row * metres - 16384 + 9400) / 12.6,
        across: metres / 12.6,
      });
    }
  }
  return found;
}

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
