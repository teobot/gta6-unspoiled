// The hours a part is there: how they read, and how long until they start or end.

export const DAY = 24 * 60; // In game minutes, like every time here.
export const SECONDS_PER_MINUTE = 6; // Real seconds that one game minute takes. Guides agree, but only one timed it.

// Times that guides give only in words. The hours are a rough reading of the words, not facts.
const PERIODS = {
  night: { text: "At night", from: 21 * 60, to: 5 * 60 },
  daylight: { text: "In daylight", from: 7 * 60, to: 19 * 60 },
  morning: { text: "In the morning", from: 6 * 60, to: 12 * 60 },
  later: { text: "Afternoon or evening", from: 12 * 60, to: 21 * 60 },
  // Its hours give too much away to stand in the list.
  unsure: { text: "At certain hours, listed in Stuck?" },
};
// With no end known, it may last into the small hours.
const SMALL_HOURS = 5 * 60;

const isMinute = (value) => Number.isInteger(value) && value >= 0 && value < DAY;

// Either { from, to, toFinish } in minutes after midnight, where one end may be null, or { period, toFinish }.
// toFinish: it can be started at any time, and the hours are for finishing it.
export function isHours(value) {
  if (value === null || typeof value !== "object" || typeof value.toFinish !== "boolean") return false;
  const { from, to, period } = value;
  const fields = Object.keys(value).sort().join();
  if (fields === "period,toFinish") return Object.hasOwn(PERIODS, period);
  return fields === "from,to,toFinish"
    && [from, to].every((end) => end === null || isMinute(end))
    && from !== to;
}

export function clockText(minute) {
  const whole = Math.floor(minute);
  const hour = Math.floor(whole / 60);
  return `${hour % 12 || 12}:${String(whole % 60).padStart(2, "0")}${hour < 12 ? "am" : "pm"}`;
}

const shortText = (minute) =>
  ({ 0: "midnight", [DAY / 2]: "noon" })[minute] ?? clockText(minute).replace(":00", "");

export function hoursText({ from, to, period, toFinish }) {
  let text;
  if (period) text = PERIODS[period].text;
  else if (from === null) text = `Before ${shortText(to)}`;
  else if (to === null) text = `After ${shortText(from)}`;
  else if (toFinish) text = `Between ${shortText(from)} and ${shortText(to)}`;
  else text = `${shortText(from)} to ${shortText(to)}`;
  if (toFinish) return `Start any time, finish ${text[0].toLowerCase()}${text.slice(1)}`;
  return text[0].toUpperCase() + text.slice(1);
}

// Game minutes from one time of day to the next time it is another.
const until = (from, to) => (to - from + DAY) % DAY;

function realTime(gameMinutes, round) {
  const minutes = round((gameMinutes * SECONDS_PER_MINUTE) / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest > 0 ? ` ${rest} min` : ""}`;
}

const isUnderAMinute = (gameMinutes) => gameMinutes * SECONDS_PER_MINUTE < 60;

// What the game's time means for these hours, in real minutes, or null where the list can't say.
export function countdown({ from, to, period, toFinish }, minute) {
  const isLoose = period !== undefined;
  if (isLoose) ({ from, to } = PERIODS[period]);
  if (from === undefined) return null;

  const isOpen = from === null ? minute < to
    : to === null ? minute >= from
    : until(from, minute) < until(from, to);
  if (isOpen) {
    const open = toFinish ? `You can ${isLoose ? "probably " : ""}finish it now` : isLoose ? "Probably open now" : "Open now";
    if (isLoose || to === null) return { text: open, isOpen };
    const left = until(minute, to);
    // Rounded down, so that it never promises more than there is.
    return { text: `${open}, ${isUnderAMinute(left) ? "under a minute" : `about ${realTime(left, Math.floor)}`} left`, isOpen };
  }
  if (from === null) return { text: "Too late today", isOpen };
  if (to === null && minute < SMALL_HOURS) return { text: "May still be open", isOpen };
  const wait = until(minute, from);
  const time = isUnderAMinute(wait) ? "under a minute" : `${isLoose ? "roughly" : "about"} ${realTime(wait, Math.ceil)}`;
  return { text: `${toFinish ? "You can finish it" : "Opens"} in ${time}`, isOpen };
}
