// The full-screen map: draws the dots, zooms and pans, and fills the panel under them.
import { whenText } from "./lib/entries.js";
import { hoursText } from "./lib/hours.js";
import { LABELS } from "./lib/labels.js";
import { FRAME, LEVELS, mapSpots, squares } from "./lib/map.js";

const MIN_ZOOM = 1;
const MAX_ZOOM = 24;
const ENTRY_ZOOM = 5; // Closer than this, one spot shows too little around it.
const NUMBERS_ZOOM = 2; // Further out, numbers would hide the map and each other.
const STEP = 1.5;
const ROOM = 40; // Left clear around an entry's spots, in pixels.
const DRAG_PX = 4; // A mouse that moves less than this is still clicking.
const INTRO = "Each dot is an entry in the list. Zoom in to see the numbers. A circle means somewhere inside it. If something in the list isn't here, check its Stuck?.";

const $ = (id) => document.getElementById(id);

function make(tag, properties, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}

const percent = (value, of) => `${(value / of) * 100}%`;
// Where a point of the grid falls on the picture, as fractions of its width and height.
const onPicture = ({ x, y }) => ({ x: (x - FRAME.left) / FRAME.width, y: (y - FRAME.top) / FRAME.height });
const clamp = (zoom, max = MAX_ZOOM) => Math.min(Math.max(zoom, MIN_ZOOM), max);
const keyOf = ({ entry, part, number, spot }) => `${entry.id}.${number}.${part.spots.indexOf(spot)}`;

// state() gives what the list is showing now. The two countdown functions make and fill the list's own kind of line.
export function createMapView({ state, countdownLine, showCountdown, showInList, standIn }) {
  const dialog = $("map");
  const viewport = $("map-viewport");
  const layer = $("map-layer");

  let spots = [];
  let zoom = 1;
  let shownKey = null; // The spot in the panel.
  let opener = null;
  let openedFor = null; // The one entry on the map, or null for all of them.
  let afterClose = null;
  let isGoingBack = false;

  // Drawing

  function place(element, point) {
    const { x, y } = onPicture(point);
    element.style.left = percent(x, 1);
    element.style.top = percent(y, 1);
    return element;
  }

  // Loads a square's picture when it is about to come into sight. The browser's own lazy loading starts
  // so far ahead that it fetches nearly all of them.
  const loader = new IntersectionObserver((seen) => {
    for (const { isIntersecting, target } of seen) {
      if (!isIntersecting) continue;
      loader.unobserve(target);
      target.append(make("img", { src: target.dataset.src, alt: "", draggable: false }));
    }
  }, { root: viewport, rootMargin: "25%" });

  // The squares go over the picture of everything, which shows until they have loaded.
  const levels = LEVELS.map((level) => {
    const all = squares(level).map(({ src, x, y, across }) => {
      const square = place(make("div", { className: "map-square" }), { x, y });
      square.style.width = percent(across, FRAME.width);
      square.style.height = percent(across, FRAME.height);
      square.dataset.src = src;
      loader.observe(square);
      return square;
    });
    return { from: level.from, layer: make("div", { hidden: true }, ...all) };
  });
  $("map-picture").append(...levels.map(({ layer }) => layer));

  function drawCircle(found) {
    const circle = place(make("div", { className: "map-circle" }), found.spot);
    circle.classList.toggle("grey", found.isGrey);
    circle.style.width = percent(2 * found.spot.around, FRAME.width);
    circle.dataset.key = keyOf(found);
    circle.dataset.entry = found.entry.id;
    return circle;
  }

  function drawDot(found) {
    const { entry, part, number, spot, isGrey } = found;
    const dot = place(make("button", { type: "button", className: "map-dot" }, String(entry.id)), spot);
    dot.classList.toggle("grey", isGrey);
    const name = entry.parts.length > 1 ? `Entry ${entry.id}, part ${number}` : `Entry ${entry.id}`;
    dot.setAttribute("aria-label", `${name}: ${part.place}`);
    dot.dataset.key = keyOf(found);
    dot.dataset.entry = entry.id;
    return dot;
  }

  const labels = LABELS.map(({ text, x, y, kind, from, to = Infinity }) => {
    const label = place(make("span", { className: `map-label ${kind}` }, text), { x, y });
    return { label, from, to };
  });
  $("map-labels").replaceChildren(...labels.map(({ label }) => label));

  function draw() {
    const { entries, chapter, ...progress } = state();
    spots = mapSpots(entries, chapter, progress).filter(({ entry }) => openedFor === null || entry.id === openedFor);
    // Every circle goes under every dot.
    $("map-spots").replaceChildren(...spots.filter(({ spot }) => spot.around > 0).map(drawCircle), ...spots.map(drawDot));
    mark();
  }

  function mark() {
    for (const element of $("map-spots").children) {
      const isChosen = element.dataset.key === shownKey;
      element.classList.toggle("chosen", isChosen);
      if (element.matches("button")) element.setAttribute("aria-pressed", String(isChosen));
    }
    fillPanel();
  }

  function fillPanel() {
    const found = spots.find((spot) => keyOf(spot) === shownKey);
    if (!found) return $("map-panel").replaceChildren(make("p", {}, INTRO));

    const { entry, part, number, spot } = found;
    const { chapter, ticks, skipped } = state();
    const done = skipped.has(entry.id) ? "Skipped" : ticks.has(`${entry.id}.${number}`) && "Done";
    const button = make("button", { type: "button" }, "Show in the list");
    button.addEventListener("click", () => {
      afterClose = () => showInList(entry.id, number);
      dialog.close();
    });
    const left = part.hours && countdownLine(`${entry.id}.${number}`);
    if (left) {
      left.removeAttribute("id"); // The list has that one.
      left.setAttribute("aria-live", "off"); // The panel is read out when it changes, and this changes all the time.
      showCountdown(left);
    }
    $("map-panel").replaceChildren(...[
      make("p", { className: "place" }, `#${entry.id} ${part.place}`),
      part.hours && make("p", { className: "hours" }, hoursText(part.hours)),
      left,
      make("p", { className: "when" }, whenText(part, chapter).join(" · ")),
      done && make("p", {}, done),
      spot.around > 0 && make("p", {}, "Somewhere inside the circle"),
      button,
    ].filter(Boolean));
  }

  // Zooming

  // The layer's width at zoom 1, where the whole map fits.
  function fittedWidth() {
    const { width, height } = viewport.getBoundingClientRect();
    const padding = 2 * parseFloat(getComputedStyle(viewport).paddingTop);
    return Math.min(width - padding, ((height - padding) * FRAME.width) / FRAME.height);
  }

  function size(newZoom) {
    zoom = newZoom;
    const width = fittedWidth() * zoom;
    layer.style.width = `${width}px`;
    layer.style.height = `${(width * FRAME.height) / FRAME.width}px`;
    for (const { from, layer: pictures } of levels) pictures.hidden = width * devicePixelRatio < from;
    layer.classList.toggle("far", openedFor === null && zoom < NUMBERS_ZOOM);
    for (const { label, from, to } of labels) label.hidden = zoom < from || zoom >= to;
    $("map-out").setAttribute("aria-disabled", String(zoom <= MIN_ZOOM));
    $("map-in").setAttribute("aria-disabled", String(zoom >= MAX_ZOOM));
  }

  const middle = () => {
    const { left, top, width, height } = viewport.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  };

  // Where a point on the screen falls on the map, as fractions of its width and height.
  function onMap({ x, y }) {
    const { left, top, width, height } = layer.getBoundingClientRect();
    return { x: (x - left) / width, y: (y - top) / height };
  }

  // Scrolls so that this point of the map is at this point of the screen.
  function bring(point, { x, y }) {
    const { left, top, width, height } = layer.getBoundingClientRect();
    viewport.scrollBy({ left: left + point.x * width - x, top: top + point.y * height - y, behavior: "instant" });
  }

  function zoomTo(newZoom, from = middle(), to = from) {
    const point = onMap(from);
    size(clamp(newZoom));
    bring(point, to);
  }

  // The chosen dot, if it is in sight, or else the middle. So the buttons never lose the dot being looked at.
  function anchor() {
    const dot = $("map-spots").querySelector(".map-dot.chosen")?.getBoundingClientRect();
    if (!dot) return middle();
    const x = dot.left + dot.width / 2;
    const y = dot.top + dot.height / 2;
    const { left, right, top, bottom } = viewport.getBoundingClientRect();
    return x > left && x < right && y > top && y < bottom ? { x, y } : middle();
  }

  // Zooms in on all of an entry's spots, circles and all.
  function fit(found) {
    size(1);
    const edges = (axis) => [
      Math.min(...found.map(({ spot }) => spot[axis] - spot.around)),
      Math.max(...found.map(({ spot }) => spot[axis] + spot.around)),
    ];
    const [west, east] = edges("x");
    const [north, south] = edges("y");
    const { width, height } = viewport.getBoundingClientRect();
    const scale = fittedWidth() / FRAME.width;
    size(clamp(Math.min((width - 2 * ROOM) / ((east - west) * scale), (height - 2 * ROOM) / ((south - north) * scale)), ENTRY_ZOOM));
    bring(onPicture({ x: (west + east) / 2, y: (north + south) / 2 }), middle());
  }

  // Opening and closing

  function pushState() {
    // So that going back leaves the list where "Show in the list" put it.
    history.scrollRestoration = "manual";
    history.pushState({ map: true }, "");
  }

  function open(button, id = null) {
    opener = button;
    openedFor = id;
    shownKey = null;
    draw();
    if (id !== null) {
      shownKey = keyOf([...spots].sort((a, b) => a.number - b.number)[0]);
      mark();
    }
    dialog.showModal();
    if (id !== null) {
      fit(spots);
    } else {
      size(1);
      viewport.scrollTo(0, 0);
    }
    // If the last step back has not landed yet, the state is pushed once it has.
    if (!isGoingBack) pushState();
  }

  // Every way of closing ends here.
  dialog.addEventListener("close", () => {
    if (history.state?.map) {
      isGoingBack = true;
      history.back();
    }
    if (afterClose) afterClose();
    else (opener.isConnected ? opener : standIn(openedFor)).focus();
    afterClose = null;
  });

  window.addEventListener("popstate", () => {
    if (isGoingBack) {
      isGoingBack = false;
      history.scrollRestoration = "auto";
      if (dialog.open) pushState();
    } else if (dialog.open && !history.state?.map) {
      dialog.close();
    }
  });

  // Controls

  $("map-close").addEventListener("click", () => dialog.close());
  $("map-in").addEventListener("click", () => zoomTo(zoom * STEP, anchor()));
  $("map-out").addEventListener("click", () => zoomTo(zoom / STEP, anchor()));

  $("map-spots").addEventListener("click", ({ target }) => {
    const dot = target.closest(".map-dot");
    if (!dot) return;
    shownKey = dot.dataset.key;
    mark();
  });

  viewport.addEventListener("wheel", (event) => {
    event.preventDefault();
    // Some mice count in lines rather than pixels.
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    zoomTo(zoom * Math.exp(-delta * 0.002), { x: event.clientX, y: event.clientY });
  }, { passive: false });

  // Dragging with a mouse. Touch screens scroll the viewport by themselves.
  let drag = null;
  let hasDragged = false;

  viewport.addEventListener("pointerdown", (event) => {
    hasDragged = false;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
  });

  window.addEventListener("pointermove", ({ clientX, clientY, buttons }) => {
    if (!drag || buttons === 0) return;
    const x = clientX - drag.x;
    const y = clientY - drag.y;
    if (Math.hypot(x, y) > DRAG_PX) hasDragged = true;
    if (hasDragged) viewport.scrollTo({ left: drag.left - x, top: drag.top - y, behavior: "instant" });
  });

  window.addEventListener("pointerup", () => { drag = null; });

  // A drag that ends on a dot is not a tap on it.
  viewport.addEventListener("click", (event) => {
    if (hasDragged && event.detail > 0) event.stopPropagation();
    hasDragged = false;
  }, { capture: true });

  // Pinching. The point between the fingers stays between them, so two fingers also pan.
  let pinch = null;

  function fingers({ touches: [a, b] }) {
    return {
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
      apart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    };
  }

  viewport.addEventListener("touchmove", (event) => {
    if (event.touches.length !== 2) return;
    event.preventDefault();
    const now = fingers(event);
    if (pinch) zoomTo(zoom * (now.apart / pinch.apart), pinch, now);
    pinch = now;
  }, { passive: false });

  for (const type of ["touchstart", "touchend", "touchcancel"]) {
    viewport.addEventListener(type, () => { pinch = null; }, { passive: true });
  }

  // Safari's own pinch.
  viewport.addEventListener("gesturestart", (event) => event.preventDefault());

  // Turning a phone changes how big the whole map is.
  window.addEventListener("resize", () => {
    if (dialog.open) zoomTo(zoom);
  });

  return {
    open,
    // Another tab saved while the map is open.
    refresh() {
      if (!dialog.open) return;
      const focused = document.activeElement;
      const key = focused.dataset.key;
      const wasInPanel = $("map-panel").contains(focused);
      draw();
      if (key) $("map-spots").querySelector(`button[data-key="${key}"]`)?.focus({ preventScroll: true });
      if (wasInPanel) $("map-panel").querySelector("button")?.focus({ preventScroll: true });
    },
  };
}
