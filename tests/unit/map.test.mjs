import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { FRAME, hasSpots, LEVELS, MAP, mapSpots, squares } from "../../site/lib/map.js";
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

test("each level's squares cover the whole picture, without gaps, and are all there", () => {
  assert.ok(FRAME.left <= 0 && FRAME.left + FRAME.width >= MAP.width);
  assert.ok(FRAME.top <= 0 && FRAME.top + FRAME.height >= MAP.height);
  const site = new URL("../../site/", import.meta.url);
  for (const level of LEVELS) {
    const all = squares(level);
    const [{ across }] = all;
    const lefts = [...new Set(all.map(({ x }) => x))].sort((a, b) => a - b);
    const tops = [...new Set(all.map(({ y }) => y))].sort((a, b) => a - b);
    assert.equal(all.length, lefts.length * tops.length);
    for (const [starts, from, size] of [[lefts, FRAME.left, FRAME.width], [tops, FRAME.top, FRAME.height]]) {
      assert.ok(starts[0] <= from && starts[0] + across > from);
      assert.ok(starts.at(-1) < from + size && starts.at(-1) + across >= from + size);
      starts.slice(1).forEach((start, i) => assert.ok(Math.abs(start - starts[i] - across) < 1e-6));
    }
    assert.deepEqual(all.filter(({ src }) => !existsSync(new URL(src, site))), []);
    assert.equal(readdirSync(new URL(`map/${level.name}/`, site)).length, all.length);
  }
});

test("a square is where the game has it", () => {
  // Square 2, row 6, column 8 of Open GTA 6 Map starts at 512, 384 in its units, which is 0 m, 4096 m in the game's.
  const square = squares(LEVELS[1]).find(({ src }) => src === "map/2/6-8.webp");
  assert.ok(Math.abs(square.x * 12.6 - 9700 - 0) < 0.01);
  assert.ok(Math.abs(9400 - square.y * 12.6 - 4096) < 0.01);
  assert.ok(Math.abs(square.across * 12.6 - 64 * 32) < 0.01);
});

test("a part without a spots field has none", () => {
  const entries = fixtureDraft.map((entry) => ({ ...entry, parts: entry.parts.map(({ spots, ...part }) => part) }));
  assert.deepEqual(mapSpots(entries, 3), []);
  assert.equal(hasSpots(entries[0], 3), false);
  assert.equal(hasSpots(fixtureDraft[0], 3), true);
});
