// Wires the page together: loads the list, draws it, and keeps the ticks and chapter.
import { countDone, isPast, lastChapter, openParts, SIZES, visibleGroups, whenText } from "./lib/entries.js";
import { decodeProgress, encodeProgress, isProgressLink, loadProgress, mergeProgress, saveProgress } from "./lib/progress.js";
import { createTag } from "./lib/reveal.js";
import { countdown, hoursText } from "./lib/hours.js";
import { hasSpots } from "./lib/map.js";
import { createClockView } from "./clock-view.js";
import { createMapView } from "./map-view.js";

const $ = (id) => document.getElementById(id);
const storage = findStorage();
const COPIED_MS = 2000;

let entries = [];
let chapter = 1; // The one this tab shows. Another tab may have saved a different one.
let showSizes = false; // So are these two.
let hiddenSizes = new Set();
let progress; // What is saved, plus any edits that could not be.
let unsaved = []; // Those edits, oldest first.
let isLoading = false;
let addedLink = ""; // A link that has been added, but stays in the address until its progress is saved.
let copiedTimer;

// Where storage is blocked, even looking at it can throw.
function findStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function make(tag, properties, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}

// Screen readers may repeat text that is set again, so only set it when it differs.
function say(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

// A button that is hidden or disabled drops keyboard focus, so pass it to the chapter number.
function keepingFocus(update) {
  const focused = document.activeElement;
  update();
  if (focused.disabled || focused.closest("[hidden]")) $("chapter").focus();
}

// Saving

// Another tab may have saved since this one last looked, so start from what is there now.
function latestProgress() {
  const latest = loadProgress(storage);
  for (const edit of unsaved) edit(latest);
  return latest;
}

// An edit that cannot be saved is run again later, so it must not read the page when it runs.
function save(edit) {
  unsaved.push(edit);
  progress = latestProgress();
  const isSaved = saveProgress(storage, progress);
  if (isSaved) {
    unsaved = [];
    // Not before: until then, reloading the link is the only way to keep what it holds.
    if (addedLink && location.hash === addedLink) clearAddress();
  }
  say("saving", isSaved ? "" : "Progress can't be saved in this browser.");
}

// Progress links

function clearAddress() {
  history.replaceState(history.state, "", location.pathname + location.search);
}

// Adds the progress in the address, if there is any, and returns it.
function useLink() {
  const hash = location.hash;
  if (!isProgressLink(hash)) return null;
  const linked = decodeProgress(hash);
  if (!linked) {
    clearAddress();
    say("message", "That progress link is incomplete. Copy it again.");
    return null;
  }
  addedLink = hash;
  save((saved) => Object.assign(saved, mergeProgress(saved, linked)));
  say("message", "Progress added from your link.");
  return linked;
}

function progressLink() {
  return `${location.origin}${location.pathname}${encodeProgress({ ...progress, chapter })}`;
}

function showCopied(isCopied) {
  say("copy", isCopied ? "Copied" : "Copy my progress");
  say("copied", isCopied ? "Copied" : "");
}

async function copyLink() {
  // Another tab may have ticked something that this one has not heard about.
  progress = latestProgress();
  showTicks();
  const link = progressLink();
  try {
    await navigator.clipboard.writeText(link);
  } catch {
    // Blocked, or no clipboard at all: show the link to be copied by hand.
    $("link").value = link;
    $("link-box").hidden = false;
    $("link").focus();
    $("link").select();
    $("link").scrollTop = 0;
    return;
  }
  $("link-box").hidden = true;
  showCopied(true);
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(showCopied, COPIED_MS, false);
}

// Drawing

function drawPart(entry, { part, number }, isFirst) {
  const tick = `${entry.id}.${number}`;
  const name = entry.parts.length > 1 ? `Entry ${entry.id}, part ${number}` : `Entry ${entry.id}`;

  const box = make("input", { type: "checkbox", id: `tick-${tick}`, value: tick });
  box.setAttribute("aria-label", `${name}: ${part.place}, done`);
  const past = isPast(part, chapter);
  const canBeLost = !past && (part.until !== null || part.urgent);
  const lines = [
    ...(part.hours ? [make("p", { className: "hours", id: `hours-${tick}` }, hoursText(part.hours)), countdownLine(tick)] : []),
    make("p", { className: canBeLost ? "when can-be-lost" : "when", id: `when-${tick}` }, whenText(part, chapter).join(" · ")),
  ];
  box.setAttribute("aria-describedby", lines.map(({ id }) => id).join(" "));

  return make("div", { className: past ? "part past" : "part" },
    box,
    make("span", { className: "number" }, isFirst ? `#${entry.id}` : ""),
    make("div", { className: "text" },
      make("label", { className: "place", htmlFor: box.id }, part.place),
      ...lines,
    ),
  );
}

function countdownLine(tick) {
  const line = make("p", { className: "countdown", id: `countdown-${tick}` });
  line.dataset.tick = tick;
  return line;
}

// Fills in a countdown line, or empties it while there is nothing useful to say.
function showCountdown(line) {
  const { tick } = line.dataset;
  const [id, number] = tick.split(".").map(Number);
  const part = entries.find((entry) => entry.id === id).parts[number - 1];
  const minute = clock.minute();
  const isWanted = minute !== null && !isPast(part, chapter) && !progress.ticks.has(tick) && !progress.skipped.has(id);
  const { text, isOpen } = (isWanted && countdown(part.hours, minute)) || { text: "", isOpen: false };
  if (line.textContent !== text) line.textContent = text;
  line.classList.toggle("open", isOpen);
}

// The list's lines, and the one in the map's panel.
function showCountdowns() {
  for (const line of document.querySelectorAll(".countdown")) showCountdown(line);
}

function skipButton(entry, isSkipped) {
  const button = make("button", { type: "button", className: "skip", value: entry.id }, isSkipped ? "Undo" : "Skip");
  button.setAttribute("aria-label", isSkipped ? `Undo skipping entry ${entry.id}` : `Skip entry ${entry.id}`);
  return button;
}

function drawSkipped(entry) {
  const [{ part }] = openParts(entry, chapter);
  return make("li", { className: "skipped" },
    make("span", { className: "number" }, `#${entry.id}`),
    make("span", { className: "place" }, `Skipped: ${part.place}`),
    skipButton(entry, true),
  );
}

function drawEntry(entry) {
  const item = progress.skipped.has(entry.id) ? drawSkipped(entry) : drawListed(entry);
  item.dataset.entry = entry.id;
  return item;
}

function mapButton(entry) {
  const button = make("button", { type: "button", className: "map-button", value: entry.id }, "Map");
  button.setAttribute("aria-label", `Show entry ${entry.id} on the map`);
  return button;
}

function drawListed(entry) {
  const open = openParts(entry, chapter);
  const item = make("li", {}, ...open.map((openPart, index) => drawPart(entry, openPart, index === 0)));
  if (open.length < entry.parts.length) item.append(make("p", { className: "later" }, "More parts open later"));
  const kinds = [...["stuck", "clue"].filter((kind) => open.some(({ part }) => part[kind])), "spoiler"];
  if (showSizes) item.append(make("p", { className: "size" }, SIZES[entry.size]));
  item.append(make("div", { className: "tags" },
    skipButton(entry, false),
    make("div", { className: "tag-row" },
      ...(hasSpots(entry, chapter) ? [mapButton(entry)] : []),
      ...kinds.map((kind) => createTag({ entry, kind, chapter })),
    ),
  ));
  return item;
}

function drawArea(group) {
  return make("section", { className: "area" },
    make("h2", { className: "sign" }, group.area),
    make("ul", { role: "list" }, ...group.entries.map(drawEntry)),
  );
}

// The sizes left out of the list. None are while the tags are off, since nothing would say why.
const leftOut = () => (showSizes ? hiddenSizes : new Set());

// Updates in place, so that open tags stay open.
function showTicks() {
  for (const item of $("list").querySelectorAll("li")) {
    const entry = entries.find(({ id }) => id === Number(item.dataset.entry));
    if (item.classList.contains("skipped") !== progress.skipped.has(entry.id)) item.replaceWith(drawEntry(entry));
  }
  for (const box of $("list").querySelectorAll("input[type=checkbox]")) box.checked = progress.ticks.has(box.value);
  const { done, total } = countDone(entries, chapter, progress.ticks, { skipped: progress.skipped, hiddenSizes: leftOut() });
  say("count", `${done} of ${total} done`);
  if (!$("link-box").hidden) $("link").value = progressLink();
  mapView.refresh();
  showCountdowns();
}

function showChapter() {
  keepingFocus(() => {
    say("chapter", String(chapter));
    $("back").disabled = chapter === 1;
    $("next").hidden = chapter >= lastChapter(entries);
  });
  showList();
}

function showList() {
  const groups = visibleGroups(entries, chapter, leftOut());
  $("list").replaceChildren(...groups.map(drawArea));
  $("open-map").hidden = !groups.some((group) => group.entries.some((entry) => hasSpots(entry, chapter)));
  if (groups.length === 0) $("list").append(make("p", {}, "Every type is hidden. Tick one above to see entries."));
  showTicks();
}

function showSizeControls() {
  $("show-sizes").checked = showSizes;
  $("size-filter").hidden = !showSizes;
  for (const box of $("size-filter").querySelectorAll("input")) box.checked = !hiddenSizes.has(box.value);
}

function drawSizeFilter() {
  $("size-filter").append(...Object.entries(SIZES).map(([size, text]) =>
    make("label", {}, make("input", { type: "checkbox", value: size }), ` ${text}`)));
}

// The game clock

const clock = createClockView({ storage, onChange: () => { if (progress) showCountdowns(); } });

// The map

const mapView = createMapView({
  countdownLine,
  showCountdown,
  state: () => ({ entries, chapter, ticks: progress.ticks, skipped: progress.skipped, hiddenSizes: leftOut() }),
  showInList(id, number) {
    const item = $("list").querySelector(`li[data-entry="${id}"]`);
    item.scrollIntoView({ block: "start" });
    const target = item.classList.contains("skipped") ? item.querySelector(".skip") : $(`tick-${id}.${number}`);
    target.focus({ preventScroll: true });
  },
  // The button that opened the map may have been redrawn since, after another tab saved.
  standIn(id) {
    return $("list").querySelector(`li[data-entry="${id}"] :is(.map-button, .skip)`) ?? $("chapter");
  },
});

// Loading

async function load() {
  if (isLoading) return;
  isLoading = true;
  say("loading-text", "Loading the list…");
  try {
    // Checked with the host each time, so that the list and the hidden files agree after an update.
    const response = await fetch("data/entries.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("No list");
    entries = await response.json();
  } catch {
    say("loading-text", "Couldn't load the list.");
    $("retry").hidden = false;
    return;
  } finally {
    isLoading = false;
  }
  start();
}

function start() {
  // Changes nothing, but shows at once whether saving works.
  save(() => {});
  chapter = Math.min(progress.chapter, lastChapter(entries));
  ({ showSizes, hiddenSizes } = progress);
  showSizeControls();
  keepingFocus(() => {
    $("progress").hidden = false;
    $("tools").hidden = false;
    $("sizes").hidden = false;
    $("backup").hidden = false;
    $("loading").hidden = true;
  });
  showChapter();
  clock.show();
}

function goTo(newChapter) {
  chapter = newChapter;
  save((saved) => { saved.chapter = newChapter; });
  showChapter();
}

$("back").addEventListener("click", () => goTo(chapter - 1));
$("next").addEventListener("click", () => goTo(chapter + 1));
$("retry").addEventListener("click", load);
$("copy").addEventListener("click", copyLink);
$("open-map").addEventListener("click", () => mapView.open($("open-map")));

$("list").addEventListener("change", ({ target: box }) => {
  const { value, checked } = box;
  save(({ ticks }) => (checked ? ticks.add(value) : ticks.delete(value)));
  showTicks();
});

$("list").addEventListener("click", ({ target }) => {
  const map = target.closest(".map-button");
  if (map) return mapView.open(map, Number(map.value));
  const button = target.closest(".skip");
  if (!button) return;
  const id = Number(button.value);
  const isSkipping = !progress.skipped.has(id);
  save(({ skipped }) => (isSkipping ? skipped.add(id) : skipped.delete(id)));
  showTicks();
  // The button pressed has gone. The one that undoes it takes its place.
  $("list").querySelector(`li[data-entry="${id}"] .skip`).focus();
});

$("sizes").addEventListener("change", ({ target: box }) => {
  const { value: size, checked } = box;
  if (box.id === "show-sizes") {
    showSizes = checked;
    save((saved) => { saved.showSizes = checked; });
  } else {
    hiddenSizes = new Set(hiddenSizes);
    if (checked) hiddenSizes.delete(size);
    else hiddenSizes.add(size);
    save((saved) => (checked ? saved.hiddenSizes.delete(size) : saved.hiddenSizes.add(size)));
  }
  showSizeControls();
  showList();
});

// Another tab saved. Its ticks and skips show here, but its chapter and tags wait for a reload so nothing new appears unasked.
window.addEventListener("storage", () => {
  if (!progress) return;
  progress = latestProgress();
  showTicks();
});

// A link pasted into a tab that already has the page open changes only the hash.
window.addEventListener("hashchange", () => {
  if (!isProgressLink(location.hash)) return;
  const linked = useLink();
  if (linked && !$("progress").hidden) {
    const shown = Math.min(Math.max(chapter, linked.chapter), lastChapter(entries));
    // Redrawing closes open tags, so only do it for a new chapter.
    if (shown === chapter) {
      showTicks();
    } else {
      chapter = shown;
      showChapter();
    }
  }
  // The visitor may have scrolled well past it.
  $("message").scrollIntoView({ block: "nearest" });
});

drawSizeFilter();
useLink();
load();
