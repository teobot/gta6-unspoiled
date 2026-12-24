import assert from "node:assert/strict";
import { test } from "node:test";
import { hasSpots, mapSpots } from "../../site/lib/map.js";
import { fixtureDraft } from "../fixtures/draft.mjs";

const label = ({ entry, number, isGrey }) => `${entry.id}.${number}${isGrey ? " grey" : ""}`;
const shown = (chapter, progress) => mapSpots(fixtureDraft, chapter, progress).map(label);

test("only parts that have opened are on the map", () => {
  assert.deepEqual(shown(1), ["1.1", "3.1"]);
  // Part 2 has no fixed place, and part 3 is not open. Entry 1 is past.
  assert.deepEqual(shown(2), ["1.1 grey", "2.1", "3.1"]);
  assert.deepEqual(shown(3), ["1.1 grey", "2.1", "2.3", "2.3", "3.1"]);
});

test("each spot comes with its entry, part and place on the grid", () => {
  const [first] = mapSpots(fixtureDraft, 1);
  assert.equal(first.entry, fixtureDraft[0]);
  assert.equal(first.part, fixtureDraft[0].parts[0]);
  assert.deepEqual(first.spot, { x: 200, y: 150, around: 0 });
});

test("ticked parts and skipped entries are grey, and grey ones come first", () => {
  assert.deepEqual(shown(3, { ticks: new Set(["2.3"]) }), ["1.1 grey", "2.3 grey", "2.3 grey", "2.1", "3.1"]);
  assert.deepEqual(shown(1, { skipped: new Set([3]) }), ["3.1 grey", "1.1"]);
});

test("hidden sizes are left out", () => {
  assert.deepEqual(shown(1, { hiddenSizes: new Set(["watch"]) }), ["1.1"]);
});

test("a part without a spots field has none", () => {
  const entries = fixtureDraft.map((entry) => ({ ...entry, parts: entry.parts.map(({ spots, ...part }) => part) }));
  assert.deepEqual(mapSpots(entries, 3), []);
  assert.equal(hasSpots(entries[0], 3), false);
  assert.equal(hasSpots(fixtureDraft[0], 3), true);
});
