import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { countDone, isPast, lastChapter, openParts, visibleGroups, whenText } from "../../site/lib/entries.js";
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
const entry = (id, area, ...chapters) => ({ id, area, size: "job", parts: chapters.map((chapter) => ({ ...plain, chapter })) });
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
  test("hours have a line of their own, so the rest doesn't say Any time", () => {
    const hours = { from: 1260, to: 240, toFinish: false };
    assert.deepEqual(whenText({ ...plain, hours }), []);
    assert.deepEqual(whenText({ ...plain, hours, until: 1 }), ["Gone after Chapter 1"]);
  });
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

describe("what may be gone", () => {
  // [part, the chapter the visitor is on, past, wording]
  const cases = [
    [{ until: 2 }, 2, false, ["Gone after Chapter 2"]],
    [{ until: 2 }, 3, true, ["Gone after Chapter 2"]],
    [{ until: 2, urgent: true }, 2, false, ["Gone after Chapter 2", "Don't put this off"]],
    [{ until: 2, urgent: true }, 3, true, ["Gone after Chapter 2"]],
    [{ chapter: 2, urgent: true }, 2, false, ["From Chapter 2", "Don't put this off"]],
    [{ chapter: 2, urgent: true }, 3, true, ["From Chapter 2", "May be gone by now"]],
    [{ chapter: 2, unconfirmed: true }, 5, false, ["From Chapter 2", "Unconfirmed"]],
    [{}, 5, false, ["Any time"]],
  ];
  for (const [change, chapter, past, wording] of cases) {
    test(`${JSON.stringify(change)} in chapter ${chapter}`, () => {
      assert.equal(isPast({ ...plain, ...change }, chapter), past);
      assert.deepEqual(whenText({ ...plain, ...change }, chapter), wording);
    });
  }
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
  test("the chapters run to the end of the story, even where nothing new opens", () => {
    assert.equal(lastChapter(entries), 5);
    assert.equal(lastChapter([]), 5);
  });
  test("an entry is done only when every part is ticked", () => {
    assert.deepEqual(countDone(entries, 2, new Set(["2.1", "2.2"])), { done: 0, total: 3 });
    assert.deepEqual(countDone(entries, 3, new Set(["2.1", "2.2", "2.3"])), { done: 1, total: 3 });
  });
  test("a hidden size is not listed or counted", () => {
    const hidden = new Set(["watch"]);
    assert.deepEqual(shape(visibleGroups(entries, 2, hidden)), [["North", [1, 2]]]);
    assert.deepEqual(countDone(entries, 2, new Set(["1.1", "3.1"]), { hiddenSizes: hidden }), { done: 1, total: 2 });
    assert.deepEqual(visibleGroups(entries, 2, new Set(["watch", "job", "mission"])), []);
  });
  test("a skipped entry stays listed but is not counted, even when ticked", () => {
    assert.deepEqual(countDone(entries, 2, new Set(["1.1", "3.1"]), { skipped: new Set([3]) }), { done: 1, total: 2 });
  });
  test("hidden entries are not counted, even when ticked", () => {
    assert.deepEqual(countDone(entries, 1, new Set(["1.1", "2.1", "2.2", "2.3"])), { done: 1, total: 2 });
  });
});
