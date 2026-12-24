import { expect, test } from "@playwright/test";
import { scramble } from "../../site/lib/scramble.js";
import { fixtureDraft } from "../fixtures/draft.mjs";
import { openPage } from "./helpers.mjs";

const TITLE = "Velvet Anchor";
const WHAT = "Something soft drifts past.";
const STEPS = "Leave it, swim, wait.";
const FAILED = "Couldn't load this.";

const entry = (page, id) => page.locator(`[data-entry="${id}"]`);
const button = (page, name) => page.getByRole("button", { name, exact: true });
const spoiler = (page, id) => button(page, `Spoiler: reveal entry ${id}`);
const stuck = (page, id) => button(page, `Stuck? How to trigger entry ${id}`);
const lines = (page, id) => entry(page, id).locator(".tag-text p");
const retry = (page) => button(page, "Try again");
const next = (page) => button(page, "Next chapter");

// The hidden files asked for, as they are asked for.
function hiddenRequests(page) {
  const names = [];
  page.on("request", (request) => {
    if (request.url().includes("/data/h/")) names.push(request.url().split("/data/h/")[1]);
  });
  return names;
}

// Holds back every answer for one hidden file until released.
async function hold(page, file) {
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  await page.route(`**/data/h/${file}`, async (route) => {
    await released;
    await route.fallback();
  });
  return release;
}

test("spoiler loads only its own file on click", async ({ page }) => {
  const requests = hiddenRequests(page);
  await openPage(page);
  await spoiler(page, 3).hover();
  await spoiler(page, 3).focus();
  await page.waitForLoadState("networkidle");
  expect(requests).toEqual([]);
  expect(await page.content()).not.toContain(TITLE);

  await spoiler(page, 3).click();
  await expect(lines(page, 3)).toHaveText([TITLE, WHAT]);
  await expect(spoiler(page, 3)).toBeFocused();
  expect(requests).toEqual(["3-s.txt"]);
});

test("stuck shows steps and never the title", async ({ page }) => {
  const requests = hiddenRequests(page);
  await openPage(page);
  await stuck(page, 3).click();
  await expect(lines(page, 3)).toHaveText([STEPS]);
  expect(requests).toEqual(["3-k.txt"]);
  expect(await page.content()).not.toContain(TITLE);
  expect(await page.content()).not.toContain(WHAT);
});

test("stuck appears only where an open part has steps", async ({ page }) => {
  await openPage(page);
  await expect(entry(page, 3).locator(".tags button")).toHaveText(["Skip", "Map", "Stuck?", "Spoiler"]);
  await expect(entry(page, 1).locator(".tags button")).toHaveText(["Skip", "Map", "Spoiler"]);
});

const CLUE = "Nobody waved back.";
const clueDraft = structuredClone(fixtureDraft);
clueDraft[2].parts[0].clue = CLUE;
Object.assign(clueDraft[1].parts[1], { clue: "It was heavier than it looked." });
Object.assign(clueDraft[1].parts[2], { clue: "Two of them were left over." });
const clue = (page, id) => button(page, `Done it? A clue for entry ${id}`);

test("Done it? shows only the clue, and never loads the spoiler", async ({ page }) => {
  const requests = hiddenRequests(page);
  await openPage(page, { draft: clueDraft });
  expect(await page.content()).not.toContain(CLUE);
  await clue(page, 3).click();
  await expect(lines(page, 3)).toHaveText([CLUE]);
  expect(requests).toEqual(["3-c.txt"]);
  expect(await page.content()).not.toContain(TITLE);
  expect(await page.content()).not.toContain(WHAT);
});

test("Done it? stands before Spoiler, and only where an open part has a clue", async ({ page }) => {
  await openPage(page, { draft: clueDraft });
  await expect(entry(page, 3).locator(".tags button")).toHaveText(["Skip", "Map", "Stuck?", "Done it?", "Spoiler"]);
  await expect(entry(page, 1).locator(".tags button")).toHaveText(["Skip", "Map", "Spoiler"]);
});

test("clues keep their part numbers, and later parts stay hidden", async ({ page }) => {
  await openPage(page, { draft: clueDraft });
  await next(page).click();
  await clue(page, 2).click();
  await expect(lines(page, 2)).toHaveText(["Part 2: It was heavier than it looked.", "More parts open later"]);
  await next(page).click();
  await clue(page, 2).click();
  await expect(lines(page, 2)).toHaveText(["Part 2: It was heavier than it looked.", "Part 3: Two of them were left over."]);
});

for (const width of [360, 320]) {
  test(`five buttons take two tidy rows on a phone ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await openPage(page, { draft: clueDraft });
    const boxes = await entry(page, 3).locator(".tags button").evaluateAll((all) =>
      all.map((b) => ({ x: Math.round(b.getBoundingClientRect().x), y: Math.round(b.getBoundingClientRect().y), height: b.getBoundingClientRect().height })));
    expect(new Set(boxes.map(({ y }) => y)).size).toBe(2);
    const [skip, map, , , spoiler] = boxes;
    expect(skip.y).toBe(map.y);
    // Not stretched over both rows, which would put its word between them.
    expect(skip.height).toBe(map.height);
    // The second row starts under the first button, not under Skip.
    expect(spoiler.y).toBeGreaterThan(map.y);
    expect(Math.min(...boxes.filter(({ y }) => y === spoiler.y).map(({ x }) => x))).toBe(map.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    // Opened text goes under both rows, in line with the buttons.
    await clue(page, 3).click();
    await expect(lines(page, 3)).toHaveText([CLUE]);
    const text = await entry(page, 3).locator(".clue .tag-text").boundingBox();
    expect(Math.round(text.x)).toBe(map.x);
    expect(text.y).toBeGreaterThan((await button(page, "Spoiler: reveal entry 3").boundingBox()).y);
  });
}

test("closing removes the text from the page", async ({ page }) => {
  await openPage(page);
  await spoiler(page, 3).click();
  await stuck(page, 3).click();
  await expect(lines(page, 3)).toHaveText([STEPS, TITLE, WHAT]);

  await spoiler(page, 3).click();
  await expect(lines(page, 3)).toHaveText([STEPS]);
  expect(await page.content()).not.toContain(TITLE);
  await stuck(page, 3).click();
  await expect(lines(page, 3)).toHaveCount(0);
  expect(await page.content()).not.toContain(STEPS);
});

test("reloading closes everything", async ({ page }) => {
  await openPage(page);
  await spoiler(page, 3).click();
  await expect(lines(page, 3)).toHaveCount(2);
  await page.reload();
  await expect(spoiler(page, 3)).toHaveAttribute("aria-expanded", "false");
  await expect(lines(page, 3)).toHaveCount(0);
  expect(await page.content()).not.toContain(TITLE);
});

test("ticking leaves an open tag open, and ticking reveals nothing", async ({ page }) => {
  const requests = hiddenRequests(page);
  await openPage(page);
  const water = page.getByRole("checkbox", { name: "Entry 3: Open water, done", exact: true });
  await water.check();
  await page.waitForLoadState("networkidle");
  expect(requests).toEqual([]);
  await expect(page.locator(".tag-text p")).toHaveCount(0);

  await spoiler(page, 3).click();
  await expect(lines(page, 3)).toHaveText([TITLE, WHAT]);
  await water.uncheck();
  await water.check();
  await expect(lines(page, 3)).toHaveText([TITLE, WHAT]);
  await expect(spoiler(page, 3)).toHaveAttribute("aria-expanded", "true");
});

test("later parts stay hidden", async ({ page }) => {
  await openPage(page);
  await next(page).click();
  await spoiler(page, 2).click();
  await expect(lines(page, 2)).toHaveText([
    "Quiet Teapot",
    "Part 1: Order something to drink.",
    "Part 2: Carry a parcel across town.",
    "More parts open later",
  ]);
  expect(await page.content()).not.toContain("Return what was borrowed.");

  await next(page).click();
  await spoiler(page, 2).click();
  await expect(lines(page, 2)).toHaveText([
    "Quiet Teapot",
    "Part 1: Order something to drink.",
    "Part 2: Carry a parcel across town.",
    "Part 3: Return what was borrowed.",
  ]);
});

test("steps keep their part numbers and skip parts with none", async ({ page }) => {
  const part = (chapter, hasSteps) => ({
    place: "Pier", chapter, mayOpenEarlier: false, until: null, urgent: false, who: null, time: null,
    needs: [], edition: null, unconfirmed: false, stuck: hasSteps,
  });
  const entries = [{ id: 7, area: "Coast", parts: [part(1, false), part(1, true), part(2, true)] }];
  await page.route("**/data/entries.json", (route) => route.fulfill({ json: entries }));
  await page.route("**/data/h/7-k.txt", (route) => route.fulfill({ body: scramble({ parts: [null, "Knock twice.", "Whistle."] }) }));
  await openPage(page);
  await stuck(page, 7).click();
  await expect(lines(page, 7)).toHaveText(["Part 2: Knock twice.", "More parts open later"]);
});

const failures = {
  "a 404": (route) => route.fulfill({ status: 404 }),
  "no connection": (route) => route.abort("internetdisconnected"),
  "a normal web page": (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Home</title>" }),
  "data of the wrong shape": (route) => route.fulfill({ body: scramble({ title: "Nameless", parts: "no list" }) }),
  "a missing part": (route) => route.fulfill({ body: scramble({ title: "Nameless", parts: [] }) }),
};

for (const [what, fail] of Object.entries(failures)) {
  test(`failed load offers a retry: ${what}`, async ({ page }) => {
    let failing = true;
    await page.route("**/data/h/3-s.txt", (route) => (failing ? fail(route) : route.fallback()));
    await openPage(page);
    await spoiler(page, 3).click();
    await expect(lines(page, 3)).toHaveText([FAILED]);
    await expect(retry(page)).toBeVisible();
    expect(await page.content()).not.toContain("Nameless");

    // Closing and reopening tries again.
    await spoiler(page, 3).click();
    await expect(retry(page)).toHaveCount(0);
    await spoiler(page, 3).click();
    await expect(retry(page)).toBeVisible();

    await retry(page).focus();
    await page.keyboard.press("Enter");
    await expect(lines(page, 3)).toHaveText([FAILED]);
    await expect(spoiler(page, 3)).toBeFocused();

    failing = false;
    await retry(page).focus();
    await page.keyboard.press("Enter");
    await expect(lines(page, 3)).toHaveText([TITLE, WHAT]);
    await expect(retry(page)).toHaveCount(0);
    await expect(spoiler(page, 3)).toBeFocused();
  });
}

test("says it is loading only when the load is slow", async ({ page }) => {
  await page.clock.install({ time: 0 });
  const release = await hold(page, "3-s.txt");
  await openPage(page);
  await expect(spoiler(page, 3)).toBeVisible();
  await page.clock.pauseAt(60_000);
  await spoiler(page, 3).click();
  await page.clock.runFor(150);
  await expect(lines(page, 3)).toHaveCount(0);
  await page.clock.runFor(100);
  await expect(lines(page, 3)).toHaveText(["Loading…"]);
  release();
  await expect(lines(page, 3)).toHaveText([TITLE, WHAT]);
});

test("two quick clicks end closed", async ({ page }) => {
  // Held until both clicks are done, so that a busy machine cannot answer between them.
  const release = await hold(page, "3-s.txt");
  await openPage(page);
  await page.evaluate((title) => {
    new MutationObserver(() => { if (document.body.textContent.includes(title)) window.wasShown = true; })
      .observe(document.body, { childList: true, subtree: true });
  }, TITLE);
  const finished = page.waitForEvent("requestfinished", (request) => request.url().endsWith("3-s.txt"));
  await spoiler(page, 3).click();
  await spoiler(page, 3).click();
  await page.waitForTimeout(300);
  release();
  await finished;
  await page.waitForTimeout(300);
  await expect(spoiler(page, 3)).toHaveAttribute("aria-expanded", "false");
  await expect(lines(page, 3)).toHaveCount(0);
  expect(await page.evaluate(() => window.wasShown)).toBeUndefined();
});

test("an old load that fails late does not replace a newer one", async ({ page }) => {
  let failFirst;
  const first = new Promise((resolve) => { failFirst = resolve; });
  let asked = 0;
  await page.route("**/data/h/3-s.txt", async (route) => {
    if (++asked > 1) return route.fallback();
    await first;
    await route.abort();
  });
  await openPage(page);
  await spoiler(page, 3).click();
  await expect.poll(() => asked).toBe(1);
  await spoiler(page, 3).click();
  await spoiler(page, 3).click();
  await expect(lines(page, 3)).toHaveText([TITLE, WHAT]);
  const failed = page.waitForEvent("requestfailed");
  failFirst();
  await failed;
  await page.waitForTimeout(100);
  await expect(lines(page, 3)).toHaveText([TITLE, WHAT]);
});

test("labels name only the number", async ({ page }) => {
  await openPage(page);
  for (const tag of [spoiler(page, 3), stuck(page, 3)]) {
    await expect(tag).toHaveAttribute("aria-expanded", "false");
    await tag.focus();
    await page.keyboard.press("Enter");
    await expect(tag).toHaveAttribute("aria-expanded", "true");
    await expect(tag).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(tag).toHaveAttribute("aria-expanded", "false");
    await expect(tag).toBeFocused();
  }
});

test("results are announced politely", async ({ page }) => {
  await openPage(page);
  // The region has to be there before the text arrives, or it may not be read out.
  const region = entry(page, 3).locator(".spoiler [aria-live=polite]");
  await expect(region).toBeAttached();
  await spoiler(page, 3).click();
  await expect(region.locator("p")).toHaveText([TITLE, WHAT]);
});

test("open tags fit a phone, even with large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route("**/data/h/3-k.txt", (route) => route.fulfill({ status: 404 }));
  await openPage(page);
  await spoiler(page, 3).click();
  await stuck(page, 3).click();
  await expect(retry(page)).toBeVisible();
  await expect(lines(page, 3)).toHaveCount(3);
  for (const size of ["100%", "200%"]) {
    await page.evaluate((fontSize) => { document.documentElement.style.fontSize = fontSize; }, size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    for (const target of await page.locator(".tags button").all()) {
      expect((await target.boundingBox()).height).toBeGreaterThanOrEqual(44);
      const rows = await target.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getClientRects().length;
      });
      expect(rows).toBe(1);
    }
  }
});

test("closed, open and disabled buttons look different", async ({ page }) => {
  await openPage(page);
  const look = (target) => target.evaluate((element) => {
    const { borderTopColor: border, color, backgroundColor: fill } = getComputedStyle(element);
    return { border, color, fill };
  });
  // WCAG contrast between two opaque "rgb(r, g, b)" colours.
  const contrast = (a, b) => {
    const luminance = (rgb) => rgb.match(/\d+/g).slice(0, 3).map((value) => value / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };
  const road = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const disabled = await look(button(page, "Previous chapter"));
  const closed = await look(spoiler(page, 3));
  expect(closed.border).not.toBe(disabled.border);
  expect(closed.color).not.toBe(disabled.color);
  expect(contrast(closed.border, road)).toBeGreaterThanOrEqual(3);

  await spoiler(page, 3).click();
  const open = await look(spoiler(page, 3));
  // Filled in, with the text turned dark to match.
  expect(contrast(open.fill, road)).toBeGreaterThanOrEqual(3);
  expect(contrast(open.color, open.fill)).toBeGreaterThanOrEqual(4.5);
});
