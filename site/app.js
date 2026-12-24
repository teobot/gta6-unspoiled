// Wires the page together: loads the list, draws it, and keeps the ticks and chapter.
import { countDone, isPast, lastChapter, openParts, visibleGroups, whenText } from "./lib/entries.js";
import { decodeProgress, encodeProgress, isProgressLink, loadProgress, mergeProgress, saveProgress } from "./lib/progress.js";
import { createTag } from "./lib/reveal.js";

const $ = (id) => document.getElementById(id);
const storage = findStorage();
const COPIED_MS = 2000;

let entries = [];
let chapter = 1; // The one this tab shows. Another tab may have saved a different one.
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
  return `${location.origin}${location.pathname}${encodeProgress({ chapter, ticks: progress.ticks })}`;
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
  box.setAttribute("aria-describedby", `when-${tick}`);

  const past = isPast(part, chapter);
  const canBeLost = !past && (part.until !== null || part.urgent);
  return make("div", { className: past ? "part past" : "part" },
    box,
    make("span", { className: "number" }, isFirst ? `#${entry.id}` : ""),
    make("div", { className: "text" },
      make("label", { className: "place", htmlFor: box.id }, part.place),
      make("p", { className: canBeLost ? "when can-be-lost" : "when", id: `when-${tick}` }, whenText(part, chapter).join(" · ")),
    ),
  );
}

function drawEntry(entry) {
  const open = openParts(entry, chapter);
  const item = make("li", {}, ...open.map((openPart, index) => drawPart(entry, openPart, index === 0)));
  item.dataset.entry = entry.id;
  if (open.length < entry.parts.length) item.append(make("p", { className: "later" }, "More parts open later"));
  const kinds = open.some(({ part }) => part.stuck) ? ["stuck", "spoiler"] : ["spoiler"];
  item.append(make("div", { className: "tags" }, ...kinds.map((kind) => createTag({ entry, kind, chapter }))));
  return item;
}

function drawArea(group) {
  return make("section", { className: "area" },
    make("h2", { className: "sign" }, group.area),
    make("ul", { role: "list" }, ...group.entries.map(drawEntry)),
  );
}

// Updates in place, so that open tags stay open.
function showTicks() {
  for (const box of $("list").querySelectorAll("input[type=checkbox]")) box.checked = progress.ticks.has(box.value);
  const { done, total } = countDone(entries, chapter, progress.ticks);
  say("count", `${done} of ${total} done`);
  if (!$("link-box").hidden) $("link").value = progressLink();
}

function showChapter() {
  keepingFocus(() => {
    say("chapter", String(chapter));
    $("back").disabled = chapter === 1;
    $("next").hidden = chapter >= lastChapter(entries);
  });
  $("list").replaceChildren(...visibleGroups(entries, chapter).map(drawArea));
  showTicks();
}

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
  keepingFocus(() => {
    $("progress").hidden = false;
    $("backup").hidden = false;
    $("loading").hidden = true;
  });
  showChapter();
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

$("list").addEventListener("change", ({ target: box }) => {
  const { value, checked } = box;
  save(({ ticks }) => (checked ? ticks.add(value) : ticks.delete(value)));
  showTicks();
});

// Another tab saved. Its ticks show here, but its chapter waits for a reload so nothing new appears unasked.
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

useLink();
load();
