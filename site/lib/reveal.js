// The Spoiler, Stuck? and Done it? tags. Each fetches its hidden file when opened and forgets it when closed.
import { openParts } from "./entries.js";
import { unscramble } from "./scramble.js";

const SLOW_MS = 200; // Faster loads than this say nothing, so that they do not flicker.

// Each accessible name starts with the visible text, so that voice control can find the button.
const KINDS = {
  spoiler: { text: "Spoiler", name: (id) => `Spoiler: reveal entry ${id}`, file: "s" },
  // field: the part's own word on whether the file has a line for it. A spoiler always does.
  stuck: { text: "Stuck?", name: (id) => `Stuck? How to trigger entry ${id}`, file: "k", field: "stuck" },
  // Should mean nothing to anyone who hasn't been there.
  clue: { text: "Done it?", name: (id) => `Done it? A clue for entry ${id}`, file: "c", field: "clue" },
};

const make = (tag, properties) => Object.assign(document.createElement(tag), properties);
const line = (textContent, className = "") => make("p", { textContent, className });

function checked(text) {
  if (typeof text !== "string" || text === "") throw new Error("Missing text");
  return text;
}

// The lines to show for the parts open at this chapter. Throws if the file is not the expected shape.
function hiddenLines(hidden, entry, kind, chapter) {
  if (!Array.isArray(hidden.parts)) throw new Error("Missing parts");
  const open = openParts(entry, chapter);
  const { field } = KINDS[kind];
  const wanted = field ? open.filter(({ part }) => part[field]) : open;
  const lines = wanted.map(({ number }) => {
    const text = checked(hidden.parts[number - 1]);
    return line(entry.parts.length > 1 ? `Part ${number}: ${text}` : text);
  });
  if (kind === "spoiler") lines.unshift(line(checked(hidden.title), "title"));
  if (open.length < entry.parts.length) lines.push(line("More parts open later", "later-parts"));
  return lines;
}

export function createTag({ entry, kind, chapter }) {
  const { text, name, file } = KINDS[kind];
  const button = make("button", { type: "button", textContent: text });
  button.setAttribute("aria-label", name(entry.id));
  button.setAttribute("aria-expanded", "false");
  // In the page before any text arrives, so that screen readers announce what does.
  const shown = make("div", { className: "tag-text" });
  shown.setAttribute("aria-live", "polite");
  const tag = make("div", { className: `tag ${kind}` });
  tag.append(button, shown);

  let isOpen = false;
  let latest = 0; // Goes up on every load and close, so that an older load knows to say nothing.

  async function load() {
    const mine = ++latest;
    shown.replaceChildren();
    const slow = setTimeout(() => {
      if (mine === latest) shown.replaceChildren(line("Loading…"));
    }, SLOW_MS);
    let content;
    try {
      // Checked with the host each time, so that a bad answer is not kept by the browser.
      const response = await fetch(`data/h/${entry.id}-${file}.txt`, { cache: "no-cache" });
      if (!response.ok) throw new Error("No file");
      content = hiddenLines(unscramble(await response.text()), entry, kind, chapter);
    } catch {
      content = [line("Couldn't load this."), retryButton()];
    }
    clearTimeout(slow);
    if (mine === latest) shown.replaceChildren(...content);
  }

  function retryButton() {
    const retry = make("button", { type: "button", textContent: "Try again" });
    retry.addEventListener("click", () => {
      // This button is about to go, and would take keyboard focus with it.
      button.focus();
      load();
    });
    return retry;
  }

  button.addEventListener("click", () => {
    isOpen = !isOpen;
    button.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) {
      load();
    } else {
      latest++;
      shown.replaceChildren();
    }
  });

  return tag;
}
