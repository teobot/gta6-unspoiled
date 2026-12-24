import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { hasRunOut, loadClock, minuteAt, pauseClock, readTime, resumeClock, saveClock, startClock } from "../../site/lib/clock.js";

const at = (hour, minute = 0) => hour * 60 + minute;
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const T0 = 1_800_000_000_000;

describe("running", () => {
  test("a game minute takes 6 real seconds", () => {
    const clock = startClock(at(19), T0);
    assert.equal(minuteAt(clock, T0), at(19));
    assert.equal(minuteAt(clock, T0 + 6 * SECOND), at(19, 1));
    assert.equal(minuteAt(clock, T0 + 10 * MINUTE), at(20, 40));
  });
  test("it goes past midnight, more than once", () => {
    assert.equal(minuteAt(startClock(at(23, 50), T0), T0 + 2 * MINUTE), at(0, 10));
    assert.equal(minuteAt(startClock(at(23, 50), T0), T0 + 2 * MINUTE + 144 * MINUTE), at(0, 10));
  });
  test("it does not go backwards when the device's own clock does", () => {
    assert.equal(minuteAt(startClock(at(19), T0), T0 - HOUR), at(19));
  });
  test("pausing holds the time, and resuming goes on from it", () => {
    const paused = pauseClock(startClock(at(19), T0), T0 + MINUTE);
    assert.equal(minuteAt(paused, T0 + 5 * HOUR), at(19, 10));
    const resumed = resumeClock(paused, T0 + 5 * HOUR);
    assert.equal(minuteAt(resumed, T0 + 5 * HOUR), at(19, 10));
    assert.equal(minuteAt(resumed, T0 + 5 * HOUR + MINUTE), at(19, 20));
  });
  test("it runs out after three hours of running, not counting pauses", () => {
    const clock = startClock(at(19), T0);
    assert.equal(hasRunOut(clock, T0 + 3 * HOUR - 1), false);
    assert.equal(hasRunOut(clock, T0 + 3 * HOUR), true);
    const paused = pauseClock(clock, T0 + 2 * HOUR);
    assert.equal(hasRunOut(paused, T0 + 50 * HOUR), false);
    const resumed = resumeClock(paused, T0 + 50 * HOUR);
    assert.equal(hasRunOut(resumed, T0 + 51 * HOUR - 1), false);
    assert.equal(hasRunOut(resumed, T0 + 51 * HOUR), true);
  });
});

describe("reading what was typed", () => {
  for (const [text, half, minute] of [
    ["842", "pm", at(20, 42)], ["8:42", "pm", at(20, 42)], ["8.42", "am", at(8, 42)], [" 8:42 ", "am", at(8, 42)], ["8", "pm", at(20)],
    ["12", "am", 0], ["1201", "am", 1], ["1230", "pm", at(12, 30)], ["8:42pm", "am", at(20, 42)], ["8 PM", "am", at(20)],
    ["20:42", "am", at(20, 42)], ["2042", null, at(20, 42)], ["0:15", "pm", 15], ["0842", "pm", at(20, 42)],
    ["", "pm", null], ["961", "pm", null], ["2460", "pm", null], ["25", "am", null], ["12345", "am", null], ["soon", "am", null], ["-5", "am", null],
    ["13pm", "am", null], ["0am", "am", null],
  ]) test(`${JSON.stringify(text)} with ${half}`, () => assert.equal(readTime(text, half), minute));
  test("without am or pm a 12-hour time can't be read", () => assert.equal(readTime("8:42", null), null));
});

describe("saving", () => {
  const store = (value = null) => ({
    value,
    getItem() { return this.value; },
    setItem(_, text) { this.value = text; },
    removeItem() { this.value = null; },
  });
  test("a clock comes back as it was, running or paused", () => {
    const clock = startClock(at(19), T0);
    for (const saved of [clock, pauseClock(clock, T0 + MINUTE)]) {
      const storage = store();
      saveClock(storage, saved);
      assert.deepEqual(loadClock(storage), saved);
    }
  });
  test("turning it off leaves nothing behind", () => {
    const storage = store("{}");
    saveClock(storage, null);
    assert.equal(storage.value, null);
    assert.equal(loadClock(storage), null);
  });
  test("damaged or blocked storage gives no clock and no error", () => {
    const good = startClock(at(19), T0);
    for (const value of ["{", "null", "[]", "5", "{}", ...["minute", "since", "ran", "setAt"].flatMap((field) =>
      ["x", -1, undefined].map((bad) => JSON.stringify({ ...good, [field]: bad }))), JSON.stringify({ ...good, minute: 1440 })]) {
      assert.equal(loadClock(store(value)), null, value);
    }
    const blocked = { getItem() { throw new Error("Blocked"); }, setItem() { throw new Error("Blocked"); }, removeItem() { throw new Error("Blocked"); } };
    for (const storage of [null, blocked]) {
      assert.equal(loadClock(storage), null);
      saveClock(storage, good);
      saveClock(storage, null);
    }
  });
});
