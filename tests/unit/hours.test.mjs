import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { clockText, countdown, hoursText, isHours } from "../../site/lib/hours.js";

const at = (hour, minute = 0) => hour * 60 + minute;
const hours = (from, to, toFinish = false) => ({ from, to, toFinish });
const period = (name, toFinish = false) => ({ period: name, toFinish });

describe("what counts as hours", () => {
  const good = [
    hours(at(21), at(4)), hours(null, at(16)), hours(at(21), null), hours(0, at(5), true),
    period("night"), period("daylight"), period("morning"), period("later"), period("unsure"), period("night", true),
  ];
  for (const value of good) test(`${JSON.stringify(value)} does`, () => assert.equal(isHours(value), true));
  const bad = [
    null, "9pm", [], {}, hours(null, null), hours(at(9), at(9)), hours(-1, at(4)), hours(at(24), at(4)), hours(1.5, at(4)),
    { from: at(9), to: at(10) }, { ...hours(at(9), at(10)), note: "Zebra" }, period("Zebra"), period("toString"),
    { ...period("night"), from: at(9) },
  ];
  for (const value of bad) test(`${JSON.stringify(value)} does not`, () => assert.equal(isHours(value), false));
});

test("the clock reads like the game's own", () => {
  for (const [minute, text] of [
    [0, "12:00am"], [1, "12:01am"], [at(9, 5), "9:05am"], [at(12, 30), "12:30pm"], [at(19, 20), "7:20pm"], [at(23, 59), "11:59pm"],
    [at(19, 20) + 0.9, "7:20pm"],
  ]) assert.equal(clockText(minute), text);
});

describe("wording of the hours", () => {
  for (const [value, text] of [
    [hours(at(21), at(4)), "9pm to 4am"],
    [hours(0, at(5)), "Midnight to 5am"],
    [hours(at(12), at(13)), "Noon to 1pm"],
    [hours(at(21, 30), 0), "9:30pm to midnight"],
    [hours(null, at(16)), "Before 4pm"],
    [hours(at(21), null), "After 9pm"],
    [hours(at(21), null, true), "Start any time, finish after 9pm"],
    [hours(at(19), at(6), true), "Start any time, finish between 7pm and 6am"],
    [period("night"), "At night"],
    [period("night", true), "Start any time, finish at night"],
    [period("daylight"), "In daylight"],
    [period("morning"), "In the morning"],
    [period("later"), "Afternoon or evening"],
    [period("unsure"), "At certain hours, listed in Stuck?"],
  ]) test(text, () => assert.equal(hoursText(value), text));
});

// One game minute is 6 real seconds, so 10 game minutes are 1 real minute.
describe("countdown, in real minutes", () => {
  const night = hours(at(21), at(4));
  for (const [what, value, now, text, isOpen] of [
    ["before it opens", night, at(20), "Opens in about 6 min", false],
    ["the minute it opens", night, at(21), "Open now, about 42 min left", true],
    ["past midnight", night, at(3, 30), "Open now, about 3 min left", true],
    ["nearly over", night, at(3, 55), "Open now, under a minute left", true],
    ["the minute it closes", night, at(4), "Opens in about 1 h 42 min", false],
    ["about to open", night, at(20, 55), "Opens in under a minute", false],
    ["exactly an hour away", night, at(11), "Opens in about 1 h", false],
    ["a wait is rounded up", night, at(20, 45), "Opens in about 2 min", false],
    ["what is left is rounded down", night, at(3, 45), "Open now, about 1 min left", true],
    ["ends at midnight", hours(at(21, 30), 0), at(23), "Open now, about 6 min left", true],
    ["ends at midnight, and it is midnight", hours(at(21, 30), 0), 0, "Opens in about 2 h 9 min", false],
    ["no start, in time", hours(null, at(16)), at(10), "Open now, about 36 min left", true],
    ["no start, too late", hours(null, at(16)), at(16), "Too late today", false],
    ["no end, open", hours(at(21), null), at(22), "Open now", true],
    ["no end, after midnight", hours(at(21), null), at(2), "May still be open", false],
    ["no end, by day", hours(at(21), null), at(10), "Opens in about 1 h 6 min", false],
    ["a loose time, open", period("night"), at(23), "Probably open now", true],
    ["a loose time, not yet", period("night"), at(20), "Opens in roughly 6 min", false],
    ["finishing, open", hours(at(19), at(6), true), at(5), "You can finish it now, about 6 min left", true],
    ["finishing, not yet", hours(at(19), at(6), true), at(18), "You can finish it in about 6 min", false],
    ["finishing, no end", hours(at(21), null, true), at(22), "You can finish it now", true],
    ["finishing, loose", period("night", true), at(23), "You can probably finish it now", true],
    ["finishing, loose, not yet", period("night", true), at(20), "You can finish it in roughly 6 min", false],
  ]) test(what, () => assert.deepEqual(countdown(value, now), { text, isOpen }));
  test("hours nobody shows here have no countdown", () => assert.equal(countdown(period("unsure"), at(12)), null));
});
