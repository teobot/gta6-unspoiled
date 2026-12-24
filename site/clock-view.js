// The game clock on the page: the time in the bar, and the box to set it.
import { CLOCK_KEY, hasRunOut, loadClock, minuteAt, pauseClock, readTime, resumeClock, saveClock, startClock } from "./lib/clock.js";
import { clockText } from "./lib/hours.js";

const TICK_MS = 1000;
const $ = (id) => document.getElementById(id);

function agoText(ms) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "less than a minute";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}

// onChange runs whenever the time shown may have moved.
export function createClockView({ storage, onChange }) {
  const box = $("clock-box");
  const input = $("clock-input");
  const halves = [...box.querySelectorAll("input[type=radio]")];

  let clock = loadClock(storage);

  const isOn = () => clock !== null && !hasRunOut(clock, Date.now());
  const minute = () => (isOn() ? minuteAt(clock, Date.now()) : null);

  // Only touches what differs, as it runs every second.
  function put(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function show() {
    const now = minute();
    $("clock").hidden = now === null;
    $("set-clock").hidden = now !== null;
    put($("clock-note"), clock && now === null
      ? "The game clock has stopped, because after three hours it's too far out to trust. Set it again." : "");
    if (now !== null) {
      const isPaused = clock.since === null;
      put($("clock-time"), clockText(now));
      put($("clock-label"), isPaused ? "Paused at" : "Game time");
      put($("clock-pause"), isPaused ? "Resume" : "Pause");
    }
    onChange();
  }

  function change(newClock) {
    clock = newClock;
    saveClock(storage, clock);
    show();
  }

  function close() {
    box.close();
    // The button that opened the box may have gone.
    (isOn() ? $("clock-change") : $("set-clock")).focus({ preventScroll: true });
  }

  function set(newMinute) {
    change(startClock(newMinute, Date.now()));
    close();
  }

  function open() {
    const now = minute();
    input.value = "";
    put($("clock-error"), "");
    // The time has most likely moved only a little, so am or pm is probably still right.
    for (const half of halves) half.checked = now !== null && clockText(now).endsWith(half.value);
    $("clock-age").hidden = now === null;
    if (now !== null) put($("clock-age"), `Set ${agoText(Date.now() - clock.setAt)} ago.`);
    $("clock-off").hidden = now === null;
    box.showModal();
    input.focus();
  }

  box.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const half = halves.find(({ checked }) => checked)?.value ?? null;
    const typed = readTime(input.value, half);
    if (typed !== null) return set(typed);
    const lacksHalf = readTime(input.value, "am") !== null;
    put($("clock-error"), lacksHalf ? "Choose am or pm." : "Type the game's time, like 8:42.");
    (lacksHalf ? halves[0] : input).focus();
  });
  for (const button of box.querySelectorAll("[data-minute]")) {
    button.addEventListener("click", () => set(Number(button.dataset.minute)));
  }
  $("clock-off").addEventListener("click", () => {
    change(null);
    close();
  });
  $("clock-cancel").addEventListener("click", close);
  $("set-clock").addEventListener("click", open);
  $("clock-change").addEventListener("click", open);
  $("clock-pause").addEventListener("click", () => {
    const step = clock.since === null ? resumeClock : pauseClock;
    change(step(clock, Date.now()));
  });

  // Another tab may have set it. A key of null means that everything was cleared.
  window.addEventListener("storage", ({ key }) => {
    if (key !== null && key !== CLOCK_KEY) return;
    clock = loadClock(storage);
    show();
  });
  // The time is worked out from when the clock was set, so a phone that was locked only has to look again.
  document.addEventListener("visibilitychange", show);
  setInterval(() => { if (clock?.since) show(); }, TICK_MS);

  return { minute, show };
}
