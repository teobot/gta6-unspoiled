import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { decodeProgress, encodeProgress, isProgressLink, loadProgress, mergeProgress, saveProgress } from "../../site/lib/progress.js";

const progress = (chapter, ...ticks) => ({ chapter, ticks: new Set(ticks), skipped: new Set() });
// What is saved also holds how the visitor likes the list shown.
const stored = (chapter, ...ticks) => ({ ...progress(chapter, ...ticks), showSizes: false, hiddenSizes: new Set() });
const empty = stored(1);

const memory = (initial) => {
  const items = new Map(initial === undefined ? [] : [["unspoiled.v1", initial]]);
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => { items.set(key, String(value)); },
  };
};
const fail = () => { throw new Error("blocked"); };
const blocked = [{ getItem: fail, setItem: fail }, new Proxy({}, { get: fail }), null];

describe("saving", () => {
  test("what is saved comes back, under one key", () => {
    const storage = memory();
    assert.equal(saveProgress(storage, stored(3, "2.1", "14.2")), true);
    assert.deepEqual([...storage.items.keys()], ["unspoiled.v1"]);
    assert.deepEqual(loadProgress(storage), stored(3, "2.1", "14.2"));
  });
  test("skipped entries and shown sizes come back", () => {
    const storage = memory();
    const full = { ...stored(2, "3.1"), skipped: new Set([8, 41]), showSizes: true, hiddenSizes: new Set(["watch"]) };
    assert.equal(saveProgress(storage, full), true);
    assert.deepEqual(loadProgress(storage), full);
  });
  test("damaged skips and sizes are dropped", () => {
    const text = JSON.stringify({ chapter: 2, ticks: [], skipped: [8, "9", 0, 1.5, null], showSizes: "yes", hiddenSizes: ["job", "huge", 3] });
    assert.deepEqual(loadProgress(memory(text)), { ...stored(2), skipped: new Set([8]), hiddenSizes: new Set(["job"]) });
    assert.deepEqual(loadProgress(memory('{"chapter":2,"skipped":8,"hiddenSizes":"job"}')), stored(2));
  });
  test("blocked storage is reported, not thrown", () => {
    for (const storage of blocked) {
      assert.equal(saveProgress(storage, progress(2, "1.1")), false);
      assert.deepEqual(loadProgress(storage), empty);
    }
  });
  test("empty or damaged storage gives a fresh start", () => {
    for (const text of [undefined, "", "{bad", "null", "7", '"a"', "[]", "{}"]) {
      assert.deepEqual(loadProgress(memory(text)), empty, String(text));
    }
  });
  test("the valid part of damaged data is kept", () => {
    for (const chapter of [0, 1.5, "2", null]) {
      const text = JSON.stringify({ chapter, ticks: ["3.1"] });
      assert.deepEqual(loadProgress(memory(text)), stored(1, "3.1"), text);
    }
    assert.deepEqual(loadProgress(memory('{"chapter":2,"ticks":"3.1"}')), stored(2));
    const mixed = JSON.stringify({ chapter: 2, ticks: ["3.1", "3", "0.1", "03.1", 4.1, null, ["5.1"], "6.1"] });
    assert.deepEqual(loadProgress(memory(mixed)), stored(2, "3.1", "6.1"));
  });
});

describe("progress links", () => {
  test("encodes chapter and ticks", () => {
    assert.equal(encodeProgress(progress(2, "14.1", "3.1")), "#p=v1~2~3.1,14.1~x");
    assert.equal(encodeProgress(progress(1)), "#p=v1~1~~x");
  });
  test("carries skipped entries, sorted, only when there are some", () => {
    const link = encodeProgress({ ...progress(2, "3.1"), skipped: new Set([41, 8]) });
    assert.equal(link, "#p=v1~2~3.1~8,41~x");
    assert.deepEqual(decodeProgress(link), { ...progress(2, "3.1"), skipped: new Set([8, 41]) });
    assert.deepEqual(decodeProgress("#p=v1~2~~8~x"), { ...progress(2), skipped: new Set([8]) });
    for (let length = 0; length < link.length; length++) assert.equal(decodeProgress(link.slice(0, length)), null);
    for (const bad of ["#p=v1~2~3.1~~x", "#p=v1~2~3.1~08~x", "#p=v1~2~3.1~0~x", "#p=v1~2~3.1~8,~x", "#p=v1~2~3.1~8.1~x"]) {
      assert.equal(decodeProgress(bad), null, bad);
    }
  });
  test("ticks are sorted as numbers", () => {
    assert.equal(encodeProgress(progress(1, "14.1", "2.10", "3.1", "2.2")), "#p=v1~1~2.2,2.10,3.1,14.1~x");
  });
  test("decodes what it encodes", () => {
    assert.deepEqual(decodeProgress("#p=v1~2~3.1,14.1~x"), progress(2, "3.1", "14.1"));
    assert.deepEqual(decodeProgress("#p=v1~2~~x"), progress(2));
    assert.deepEqual(decodeProgress("#p=v1~12~3.1,3.1~x"), progress(12, "3.1"));
  });
  test("a link cut short anywhere is rejected", () => {
    const link = "#p=v1~12~3.1,14.12~x";
    for (let length = 0; length < link.length; length++) {
      assert.equal(decodeProgress(link.slice(0, length)), null, link.slice(0, length));
    }
  });
  test("a link re-encoded by another app gives the same progress back", () => {
    const link = "#p=v1%7E2%7E3.1%2C14.1%7Ex";
    assert.deepEqual(decodeProgress(link), progress(2, "3.1", "14.1"));
  });
  test("a link is known by its start, even with the = encoded", () => {
    for (const hash of ["#p=v1~2~3.1~x", "#p=", "#p%3Dv1~2~3.1~x", "#p%3dv1%7e2"]) {
      assert.equal(isProgressLink(hash), true, hash);
    }
    for (const hash of ["", "#", "#top", "#p", "#p%", "#p%3", "#part=2", "#P=v1~2~3.1~x", "p=v1~2~3.1~x", "#x#p=v1"]) {
      assert.equal(isProgressLink(hash), false, hash);
    }
    assert.deepEqual(decodeProgress("#p%3Dv1%7E2%7E3.1%2C14.1%7Ex"), progress(2, "3.1", "14.1"));
  });
  test("a re-encoded link cut short anywhere is rejected", () => {
    const link = "#p=v1%7E12%7E3.1%2C14.12%7Ex";
    for (let length = 0; length < link.length; length++) {
      assert.equal(decodeProgress(link.slice(0, length)), null, link.slice(0, length));
    }
  });
  test("text that cannot be decoded is rejected, not thrown", () => {
    for (const hash of ["#p=v1~2~3.1%", "#p=v1~2~3.1~x%", "#p=v1%7E2%7E3.1%2", "#p=v1~2~%E0%A4~x"]) {
      assert.equal(decodeProgress(hash), null, hash);
    }
  });
  test("anything but the exact format is rejected", () => {
    const bad = [
      "", "#p=v1~2~3.1,14", "#p=v1~2~3.1,14.1", "#p=v1~0~3.1~x", "#p=v2~2~3.1~x",
      "v1~2~3.1~x", "#v1~2~3.1~x", "#p=v1~02~3.1~x", "#p=v1~2.5~3.1~x", "#p=v1~~3.1~x",
      "#p=v1~2~03.1~x", "#p=v1~2~3.01~x", "#p=v1~2~0.1~x", "#p=v1~2~3.0~x", "#p=v1~2~3.1.1~x",
      "#p=v1~2~3.1,~x", "#p=v1~2~,3.1~x", "#p=v1~2~3.1,,4.1~x", "#p=v1~2~3.1~x ", "#p=v1~2~3.1~x\n",
      " #p=v1~2~3.1~x", "#p=v1~2~3.1~x~x", "#p=v1%7E2%7E3.1%2C14", "#p=v1%257E2%257E3.1%257Ex", null, undefined,
    ];
    for (const hash of bad) assert.equal(decodeProgress(hash), null, JSON.stringify(hash));
  });
});

describe("merging", () => {
  test("takes the higher chapter and all ticks, changing neither input", () => {
    const a = progress(3, "1.1");
    const b = progress(2, "2.1", "1.1");
    const merged = mergeProgress(a, b);
    assert.deepEqual(merged, progress(3, "1.1", "2.1"));
    assert.deepEqual(mergeProgress(b, a), progress(3, "1.1", "2.1"));
    const skips = (...ids) => ({ ...progress(1), skipped: new Set(ids) });
    assert.deepEqual(mergeProgress(skips(8), skips(8, 41)), skips(8, 41));
    assert.notEqual(merged, a);
    assert.notEqual(merged.ticks, a.ticks);
    assert.deepEqual(a, progress(3, "1.1"));
    assert.deepEqual(b, progress(2, "2.1", "1.1"));
  });
});
