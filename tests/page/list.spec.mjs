import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname } from "node:path";
import { expect, test } from "@playwright/test";
import { fixtureDraft } from "../fixtures/draft.mjs";
import { openPage } from "./helpers.mjs";

const TOWER = "Entry 1: Old water tower, done";
const WATER = "Entry 3: Open water, done";

const entry = (page, id) => page.locator(`[data-entry="${id}"]`);
const box = (page, name) => page.getByRole("checkbox", { name, exact: true });
const next = (page) => page.getByRole("button", { name: "Next chapter" });
const back = (page) => page.getByRole("button", { name: "Previous chapter" });
const chapter = (page) => page.locator("#chapter");
const count = (page) => page.locator("#count");
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("unspoiled.v1")));

test("starts at chapter 1 and hides later entries", async ({ page }) => {
  await openPage(page);
  await expect(count(page)).toHaveText("0 of 2 done");
  await expect(chapter(page)).toHaveText("1");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Coast", "North"]);
  await expect(entry(page, 1)).toContainText("Gone after Chapter 1");
  await expect(entry(page, 3)).toHaveText("#3Open waterNeeds a boatSkipMapStuck?Done it?Spoiler");
  const source = await page.content();
  for (const text of ['data-entry="2"', "Corner diner", "Bus depot", "Hill road lay-by"]) {
    expect(source).not.toContain(text);
  }
});

// The fixture's last part opens in chapter 3. The story goes on to chapter 5.
const goToEnd = async (page) => {
  while (await next(page).isVisible()) await next(page).click();
};

test("chapter switch reveals entries and stops at the last chapter", async ({ page }) => {
  await openPage(page);
  await expect(back(page)).toBeDisabled();
  const givesAwayTotal = /\bchapters\b|chapter \d+ of|\blast\b|\bfinal\b/i;

  await next(page).click();
  await expect(chapter(page)).toHaveText("2");
  await expect(count(page)).toHaveText("0 of 3 done");
  // Entry 1 can no longer be done, but may already have been.
  await expect(entry(page, 1)).toBeVisible();
  await expect(entry(page, 2)).toHaveText(
    "#2Corner dinerFrom Chapter 2Bus depotFrom Chapter 2More parts open laterSkipMapDone it?Spoiler",
  );
  await expect(box(page, "Entry 2, part 1: Corner diner, done")).toBeVisible();
  await expect(box(page, "Entry 2, part 2: Bus depot, done")).toBeVisible();
  expect(await page.content()).not.toContain("Hill road lay-by");
  expect(await page.innerText("body")).not.toMatch(/chapter 3/i);
  expect(await page.innerText("body")).not.toMatch(givesAwayTotal);

  await next(page).click();
  await expect(chapter(page)).toHaveText("3");
  await expect(box(page, "Entry 2, part 3: Hill road lay-by, done")).toBeVisible();
  await expect(entry(page, 2)).not.toContainText("More parts open later");

  // Nothing new opens after this, but a visitor on chapter 5 can still say so.
  await goToEnd(page);
  await expect(chapter(page)).toHaveText("5");
  await expect(next(page)).toHaveCount(0);
  await expect(count(page)).toHaveText("0 of 3 done");
  expect(await page.innerText("body")).not.toMatch(givesAwayTotal);

  for (let i = 0; i < 3; i++) await back(page).click();
  await expect(chapter(page)).toHaveText("2");
  await expect(next(page)).toBeVisible();
  await expect(entry(page, 2)).not.toContainText("Hill road lay-by");
});

test("an entry counts once every part is ticked", async ({ page }) => {
  await openPage(page);
  await next(page).click();
  await next(page).click();
  await box(page, "Entry 2, part 1: Corner diner, done").check();
  await box(page, "Entry 2, part 2: Bus depot, done").check();
  await expect(count(page)).toHaveText("0 of 3 done");
  await box(page, "Entry 2, part 3: Hill road lay-by, done").check();
  await expect(count(page)).toHaveText("1 of 3 done");
});

test("ticks and chapter survive a reload", async ({ page }) => {
  await openPage(page);
  await next(page).click();
  await box(page, WATER).check();
  await expect(count(page)).toHaveText("1 of 3 done");
  await page.reload();
  await expect(chapter(page)).toHaveText("2");
  await expect(box(page, WATER)).toBeChecked();
  await expect(box(page, TOWER)).not.toBeChecked();
  await expect(count(page)).toHaveText("1 of 3 done");

  await box(page, WATER).uncheck();
  await page.reload();
  await expect(count(page)).toHaveText("0 of 3 done");
  await expect(box(page, WATER)).not.toBeChecked();
});

test("a saved chapter beyond the last one shows the last one", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("unspoiled.v1", '{"chapter":99,"ticks":["3.1"]}'));
  await openPage(page);
  await expect(chapter(page)).toHaveText("5");
  await expect(next(page)).toHaveCount(0);
  await expect(count(page)).toHaveText("1 of 3 done");
  await back(page).click();
  await expect(chapter(page)).toHaveText("4");
});

test("greys out what may be gone, and it still works", async ({ page }) => {
  const draft = structuredClone(fixtureDraft);
  draft[2].parts[0].urgent = true;
  await openPage(page, { draft });
  const look = (id) => entry(page, id).locator(".part").first().evaluate((part) => ({
    place: getComputedStyle(part.querySelector(".place")).color,
    when: getComputedStyle(part.querySelector(".when")).color,
  }));
  const now = [await look(1), await look(3)];
  await expect(entry(page, 3)).toContainText("Don't put this off");

  await next(page).click();
  const usual = await look(2);
  for (const [index, id] of [1, 3].entries()) {
    const later = await look(id);
    expect(later.place).not.toBe(now[index].place);
    expect(later.when).not.toBe(now[index].when);
    expect(later.place).not.toBe(usual.place);
  }
  await expect(entry(page, 1)).toContainText("Gone after Chapter 1");
  await expect(entry(page, 3)).toContainText("May be gone by now");
  await expect(entry(page, 3)).not.toContainText("Don't put this off");

  await box(page, WATER).check();
  await expect(count(page)).toHaveText("1 of 3 done");
  await entry(page, 3).getByRole("button", { name: "Spoiler: reveal entry 3" }).click();
  await expect(entry(page, 3)).toContainText("Something soft drifts past.");
});

test("ticks made in two tabs are both kept", async ({ page, context }) => {
  const other = await context.newPage();
  await openPage(page);
  await openPage(other);
  await box(page, TOWER).check();
  await box(other, WATER).check();
  for (const tab of [page, other]) {
    await tab.reload();
    await expect(count(tab)).toHaveText("2 of 2 done");
    await expect(box(tab, TOWER)).toBeChecked();
    await expect(box(tab, WATER)).toBeChecked();
  }
});

test("a tab that has not heard from the other keeps its ticks and unticks", async ({ page, context }) => {
  const other = await context.newPage();
  // As when a phone has put the tab to sleep.
  await other.addInitScript(() => window.addEventListener("storage", (event) => event.stopImmediatePropagation()));
  await openPage(page);
  await box(page, TOWER).check();
  await openPage(other);
  await expect(box(other, TOWER)).toBeChecked();

  await box(page, TOWER).uncheck();
  await next(page).click();
  await box(page, "Entry 2, part 1: Corner diner, done").check();
  await box(other, WATER).check();
  expect(await saved(other)).toEqual({ chapter: 2, ticks: ["2.1", "3.1"] });
  await expect(box(other, TOWER)).not.toBeChecked();
  await expect(count(other)).toHaveText("1 of 2 done");
});

test("ticks from another tab appear in place, its chapter only after a reload", async ({ page, context }) => {
  const other = await context.newPage();
  await openPage(page);
  await openPage(other);
  await page.evaluate(() => { window.firstDrawn = document.querySelector('[data-entry="3"]'); });

  await next(other).click();
  await box(other, WATER).check();
  await expect(box(page, WATER)).toBeChecked();
  await expect(count(page)).toHaveText("1 of 2 done");
  await expect(chapter(page)).toHaveText("1");
  await expect(entry(page, 2)).toHaveCount(0);
  expect(await page.evaluate(() => window.firstDrawn.isConnected)).toBe(true);

  await box(page, TOWER).check();
  expect(await saved(page)).toEqual({ chapter: 2, ticks: ["3.1", "1.1"] });
  await page.reload();
  await expect(chapter(page)).toHaveText("2");
  await expect(entry(page, 2)).toBeVisible();
});

const CANNOT_SAVE = "Progress can't be saved in this browser.";

test("keeps other tabs' ticks after a failed save", async ({ page, context }) => {
  const other = await context.newPage();
  await openPage(page);
  await openPage(other);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      Storage.prototype.setItem = write;
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await box(page, TOWER).check();
  await expect(page.getByText(CANNOT_SAVE)).toBeVisible();
  await box(other, WATER).check();
  // Both show here, though only one of them is saved yet.
  await expect(box(page, WATER)).toBeChecked();
  await expect(box(page, TOWER)).toBeChecked();

  await next(page).click();
  await box(page, "Entry 2, part 1: Corner diner, done").check();
  await expect(page.getByText(CANNOT_SAVE)).toHaveCount(0);
  const { chapter: savedChapter, ticks } = await saved(page);
  expect(savedChapter).toBe(2);
  expect(ticks.sort()).toEqual(["1.1", "2.1", "3.1"]);
});

test("works with storage blocked", async ({ page }) => {
  await openPage(page, { blockStorage: true });
  await expect(page.getByText(CANNOT_SAVE)).toBeVisible();
  await box(page, TOWER).check();
  await box(page, WATER).check();
  await expect(count(page)).toHaveText("2 of 2 done");
  await next(page).click();
  await expect(count(page)).toHaveText("2 of 3 done");
  await expect(box(page, TOWER)).toBeChecked();
  await expect(box(page, WATER)).toBeChecked();
  await box(page, TOWER).uncheck();
  await expect(count(page)).toHaveText("1 of 3 done");
});

test("works when storage can be read but not written", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await openPage(page);
  await expect(page.getByText(CANNOT_SAVE)).toBeVisible();
  await box(page, TOWER).check();
  await box(page, WATER).check();
  await expect(count(page)).toHaveText("2 of 2 done");
});

test("says nothing about saving when it works", async ({ page }) => {
  await openPage(page);
  await box(page, WATER).check();
  await expect(count(page)).toHaveText("1 of 2 done");
  await expect(page.getByText(CANNOT_SAVE)).toHaveCount(0);
});

test("list fails to load", async ({ page }) => {
  const retry = page.getByRole("button", { name: "Try again" });
  const failures = [
    (route) => route.fulfill({ status: 404 }),
    (route) => route.abort("internetdisconnected"),
    (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Home</title>" }),
  ];
  let attempts = 0;
  await page.route("**/data/entries.json", (route) => {
    const fail = failures[attempts++];
    return fail ? fail(route) : route.fallback();
  });

  await openPage(page);
  // The advice is there to be read before the list is.
  await expect(page.getByText(HINT, { exact: true })).toBeVisible();
  for (let failed = 1; failed <= failures.length; failed++) {
    await expect.poll(() => attempts).toBe(failed);
    await expect(page.getByText("Couldn't load the list.")).toBeVisible();
    await expect(count(page)).toBeHidden();
    await retry.focus();
    await page.keyboard.press("Enter");
  }
  await expect(count(page)).toHaveText("0 of 2 done");
  await expect(page.getByText("Couldn't load the list.")).toHaveCount(0);
  await expect(retry).toHaveCount(0);
  await expect(chapter(page)).toBeFocused();
});

// Uses its own server, because the browser keeps nothing while a test answers for one.
test("an updated list shows even where browsers may keep the old one", async ({ page }) => {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
  let place = "Old pier";
  const server = createServer(({ url }, response) => {
    const path = url === "/" ? "/index.html" : url;
    const part = {
      place, chapter: 1, mayOpenEarlier: false, until: null, urgent: false, who: null, time: null,
      needs: [], edition: null, unconfirmed: false, stuck: false,
    };
    const body = path === "/data/entries.json"
      ? JSON.stringify([{ id: 1, area: "North", parts: [part] }])
      : readFileSync(new URL(`../../site${path}`, import.meta.url));
    response.writeHead(200, { "content-type": types[extname(path)], "cache-control": "max-age=600" }).end(body);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const home = `http://127.0.0.1:${server.address().port}/`;
    await page.goto(home);
    await expect(page.locator(".place")).toHaveText("Old pier");
    place = "New pier";
    await page.goto("about:blank");
    await page.goto(home);
    await expect(page.locator(".place")).toHaveText("New pier");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("nothing hidden is loaded or present", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await openPage(page);
  await box(page, WATER).check();
  await next(page).click();
  await next(page).click();
  await expect(chapter(page)).toHaveText("3");
  await page.waitForLoadState("networkidle");
  expect(requests.filter((url) => url.endsWith("/data/entries.json"))).toHaveLength(1);
  expect(requests.filter((url) => url.includes("/data/h/"))).toEqual([]);
  const source = await page.content();
  for (const word of ["Zebra", "Teapot", "Anchor"]) expect(source).not.toContain(word);
});

test("works from a sub-folder and asks no other site for anything", async ({ page }) => {
  await openPage(page);
  await expect(count(page)).toBeVisible();
  const home = new URL("/fans/list/", page.url()).href;
  await page.route(`${home}**`, async (route) => {
    const url = route.request().url();
    if (url.includes("/data/")) return route.fallback();
    return route.fulfill({ response: await route.fetch({ url: url.replace("/fans/list/", "/") }) });
  });
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(home);
  await expect(count(page)).toHaveText("0 of 2 done");
  expect(requests.length).toBeGreaterThan(3);
  expect(requests.filter((url) => !url.startsWith(home) && !url.startsWith("data:"))).toEqual([]);
});

test("fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openPage(page);
  for (const number of ["1", "2", "3", "4", "5"]) {
    await expect(chapter(page)).toHaveText(number);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    // It stays on screen while scrolling, so it must stay one row high.
    expect((await page.locator("#progress").boundingBox()).height).toBeLessThan(80);
    for (const target of await page.locator("button:visible, input:visible").all()) {
      const { width, height } = await target.boundingBox();
      expect(height).toBeGreaterThanOrEqual(44);
      expect(width).toBeGreaterThanOrEqual(44);
    }
    if (number !== "5") await next(page).click();
  }
});

test("works by keyboard", async ({ page }) => {
  await openPage(page);
  await expect(count(page)).toHaveText("0 of 2 done");
  // The - button is disabled at chapter 1, so + comes first.
  await page.keyboard.press("Tab");
  await expect(next(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Open the map" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Set game clock" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("checkbox", { name: "Show how much there is to do (a small hint)" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(box(page, WATER)).toBeFocused();
  await expect(box(page, WATER)).toHaveAccessibleName(WATER);
  await expect(box(page, WATER)).toHaveAccessibleDescription("Needs a boat");
  await page.keyboard.press("Space");
  await expect(box(page, WATER)).toBeChecked();
  await expect(count(page)).toHaveText("1 of 2 done");
  await expect(count(page)).toHaveRole("status");
});

test("keyboard focus stays with the chapter switch", async ({ page }) => {
  await openPage(page);
  await next(page).focus();
  await page.keyboard.press("Enter");
  await expect(chapter(page)).toHaveText("2");
  await expect(next(page)).toBeFocused();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
  await expect(chapter(page)).toHaveText("5");
  await expect(chapter(page)).toBeFocused();
  // A further press must not send the visitor back.
  await page.keyboard.press("Enter");
  await expect(chapter(page)).toHaveText("5");

  await page.keyboard.press("Shift+Tab");
  await expect(back(page)).toBeFocused();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Enter");
  await expect(chapter(page)).toHaveText("1");
  await expect(chapter(page)).toBeFocused();
});

const HINT = "The list is grouped by area, so the numbers aren't in order. " +
  "Later entries stay hidden until you get there, and grey ones may be gone by now. " +
  "Check Stuck? before you set off: it says what to bring or do first, never what you'll find. " +
  "Done it? is a small spoiler: who it's for or what you do, never how it goes. " +
  "If no hours are given, no guide mentions any. " +
  "Unconfirmed means the guides disagree or don't say for sure.";

test("shows the agreed wording", async ({ page }) => {
  await openPage(page);
  await expect(page).toHaveTitle("Unspoiled");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Unspoiled");
  for (const text of [
    "Where to go in GTA 6, without being told what's there.",
    HINT,
    "Unofficial fan page. Not affiliated with Rockstar Games or Take-Two Interactive.",
  ]) await expect(page.getByText(text, { exact: true })).toBeVisible();
});

test("says when a chapter is a cautious guess", async ({ page }) => {
  const draft = structuredClone(fixtureDraft);
  Object.assign(draft[1].parts[0], { mayOpenEarlier: true, unconfirmed: true });
  await openPage(page, { draft });
  await next(page).click();
  await expect(entry(page, 2)).toContainText("Opens by Chapter 2 · Unconfirmed");
  await expect(entry(page, 2)).not.toContainText("guides disagree");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("says why there is no list", async ({ page }) => {
    await openPage(page);
    // Text searches skip noscript, so go to it directly.
    const line = page.locator("noscript p");
    await expect(line).toBeVisible();
    await expect(line).toHaveText("This page needs JavaScript to show the list.", { useInnerText: true });
    await expect(page.getByRole("button")).toHaveCount(0);
  });
});
