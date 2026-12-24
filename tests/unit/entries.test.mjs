import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { countDone, lastChapter, openParts, visibleGroups, whenText } from "../../site/lib/entries.js";
import { packDraft } from "../../tools/draft.mjs";
import { fixtureDraft } from "../fixtures/draft.mjs";

let tmp;
let entries;
before(() => {
  tmp = mkdtempSync(join(tmpdir(), "unspoiled-"));
  packDraft(fixtureDraft, tmp);
  entries = JSON.parse(readFileSync(join(tmp, "site/data/entries.json"), "utf8"));
});
after(() => { rmSync(tmp, { recursive: true, force: true }); });

const plain = {
  place: "Old water tower", chapter: 1, mayOpenEarlier: false, until: null, urgent: false, who: null,
  time: null, needs: [], edition: null, unconfirmed: false, stuck: false,
};

// A bare entry: its id, area and the chapter each part opens in.
const entry = (id, area, ...chapters) => ({ id, area, parts: chapters.map((chapter) => ({ ...plain, chapter })) });
const shape = (groups) => groups.map((g) => [g.area, g.entries.map((e) => e.id)]);

describe("wording", () => {
  const cases = [
    [{}, ["Any time"]],
    [{ chapter: 2, who: "either" }, ["From Chapter 2"]],
    [{ who: "either" }, ["Any time"]],
    [{ chapter: 3, mayOpenEarlier: true }, ["Opens by Chapter 3"]],
    [{ chapter: 3, mayOpenEarlier: undefined }, ["From Chapter 3"]],
    [{ until: 1 }, ["Gone after Chapter 1"]],
    [{ urgent: true }, ["Don't put this off"]],
    [{ who: "Lucia" }, ["Lucia only"]],
    [{ who: "Jason" }, ["Jason only"]],
    [{ who: "both" }, ["Jason and Lucia together"]],
    [{ time: "At night", needs: ["a boat", "a rope"] }, ["At night", "Needs a boat and a rope"]],
    [{ needs: ["a boat"] }, ["Needs a boat"]],
    [{ needs: ["a boat", "a rope", "a torch"] }, ["Needs a boat, a rope and a torch"]],
    [{ edition: "Ultimate Edition" }, ["Ultimate Edition only"]],
    [{ unconfirmed: true }, ["Unconfirmed"]],
  ];
  for (const [change, expected] of cases) {
    test(JSON.stringify(change), () => assert.deepEqual(whenText({ ...plain, ...change }), expected));
  }
  test("everything at once keeps its order", () => {
    const full = {
      chapter: 2, until: 3, urgent: true, who: "both", time: "At night",
      needs: ["a boat"], edition: "Ultimate Edition", unconfirmed: true,
    };
    assert.deepEqual(whenText({ ...plain, ...full }), [
      "From Chapter 2", "Gone after Chapter 3", "Don't put this off", "Jason and Lucia together",
      "At night", "Needs a boat", "Ultimate Edition only", "Unconfirmed",
    ]);
  });
});

describe("filtering", () => {
  test("open parts are numbered from 1", () => {
    assert.deepEqual(openParts(entries[1], 2).map((p) => p.number), [1, 2]);
    assert.equal(openParts(entries[1], 2)[1].part, entries[1].parts[1]);
    assert.deepEqual(openParts(entries[1], 1), []);
  });
  test("a part keeps its number when an earlier one is not open yet", () => {
    assert.deepEqual(openParts(entry(1, "North", 3, 1), 1).map((p) => p.number), [2]);
  });
  test("entries that open later are hidden", () => {
    assert.deepEqual(shape(visibleGroups(entries, 1)), [["Coast", [3]], ["North", [1]]]);
    assert.deepEqual(shape(visibleGroups(entries, 2)), [["Coast", [3]], ["North", [1, 2]]]);
  });
  test("areas run A to Z, then entries by earliest chapter and id", () => {
    const list = [entry(10, "West", 1), entry(4, "East", 2), entry(9, "East", 3, 1), entry(2, "East", 2)];
    const before = structuredClone(list);
    assert.deepEqual(shape(visibleGroups(list, 3)), [["East", [9, 2, 4]], ["West", [10]]]);
    assert.deepEqual(list, before);
  });
  test("the last chapter is the latest one anything opens in", () => {
    assert.equal(lastChapter(entries), 3);
    assert.equal(lastChapter([]), 1);
  });
  test("an entry is done only when every part is ticked", () => {
    assert.deepEqual(countDone(entries, 2, new Set(["2.1", "2.2"])), { done: 0, total: 3 });
    assert.deepEqual(countDone(entries, 3, new Set(["2.1", "2.2", "2.3"])), { done: 1, total: 3 });
  });
  test("hidden entries are not counted, even when ticked", () => {
    assert.deepEqual(countDone(entries, 1, new Set(["1.1", "2.1", "2.2", "2.3"])), { done: 1, total: 2 });
  });
});
