// The game's clock: guessing the time in the game from when it was last set.
import { DAY, SECONDS_PER_MINUTE } from "./hours.js";

export const CLOCK_KEY = "unspoiled.clock.v1"; // Apart from the ticks, so that neither can harm the other.
const RUNS_FOR_MS = 3 * 60 * 60 * 1000; // By then it has drifted too far to trust.

// minute: the game's time at `since`, a real time, or null while paused. ran: real time it has run before that.
export const startClock = (minute, now) => ({ minute, since: now, ran: 0, setAt: now });

// Never less than 0, as a device's own clock can be put back.
const running = ({ since }, now) => (since === null ? 0 : Math.max(0, now - since));

export const minuteAt = (clock, now) => (clock.minute + running(clock, now) / (SECONDS_PER_MINUTE * 1000)) % DAY;
export const hasRunOut = (clock, now) => clock.ran + running(clock, now) >= RUNS_FOR_MS;

export const pauseClock = (clock, now) =>
  ({ ...clock, minute: minuteAt(clock, now), since: null, ran: clock.ran + running(clock, now) });
export const resumeClock = (clock, now) => ({ ...clock, since: now });

// "842", "8:42", "8", "8:42pm" or "20:42", as minutes after midnight, or null. half is "am", "pm" or null.
export function readTime(text, half) {
  const match = /^(\d{1,2}?)(?:[:.]?(\d{2}))?\s*(am|pm)?$/i.exec(text.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  if (hour > 23 || minute > 59) return null;
  const isTwelveHour = hour >= 1 && hour <= 12;
  if (match[3] && !isTwelveHour) return null;
  if (!isTwelveHour) return hour * 60 + minute;
  const chosen = match[3]?.toLowerCase() ?? half;
  if (!chosen) return null;
  return ((hour % 12) + (chosen === "pm" ? 12 : 0)) * 60 + minute;
}

const isAmount = (value) => Number.isFinite(value) && value >= 0;

export function loadClock(storage) {
  try {
    const { minute, since, ran, setAt } = JSON.parse(storage.getItem(CLOCK_KEY));
    if (!isAmount(minute) || minute >= DAY || !(since === null || isAmount(since)) || !isAmount(ran) || !isAmount(setAt)) return null;
    return { minute, since, ran, setAt };
  } catch {
    return null; // Blocked, damaged or never set.
  }
}

// Where it can't be saved, it still runs until the page closes.
export function saveClock(storage, clock) {
  try {
    if (clock) storage.setItem(CLOCK_KEY, JSON.stringify(clock));
    else storage.removeItem(CLOCK_KEY);
  } catch {
    // Blocked or full.
  }
}
