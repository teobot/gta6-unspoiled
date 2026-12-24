// The map: what is on it, how it opens and closes, and how it zooms.
import { expect, test } from "@playwright/test";
import { fixtureDraft } from "../fixtures/draft.mjs";
import { openPage } from "./helpers.mjs";

const button = (page, name) => page.getByRole("button", { name, exact: true });
const box = (page, name) => page.getByRole("checkbox", { name, exact: true });
const next = (page) => button(page, "Next chapter");
const map = (page) => page.locator("#map");
const panel = (page) => page.locator("#map-panel");
const dots = (page) => page.locator(".map-dot");
const mapButton = (page, id) => button(page, `Show entry ${id} on the map`);
const openMap = (page) => button(page, "Open the map");
const TOWER = "Entry 1: Old water tower";
const WATER = "Entry 3: Open water";
const DINER = "Entry 2, part 1: Corner diner";
const INTRO = "Each dot is an entry in the list. Zoom in to see the numbers. A circle means somewhere inside it. If something in the list isn't here, check its Stuck?.";

const names = (page) => dots(page).evaluateAll((all) => all.map((dot) => dot.getAttribute("aria-label")).sort());
const widthOf = async (locator) => (await locator.boundingBox()).width;
const scrollWidth = (page) => page.evaluate(() => document.documentElement.scrollWidth);

test("an entry's Map button opens the map at its spots", async ({ page }) => {
  await openPage(page);
  await mapButton(page, 3).click();
  await expect(map(page)).toBeVisible();
  await expect(button(page, WATER)).toHaveAttribute("aria-pressed", "true");
  await expect(panel(page)).toHaveText("#3 Open waterNeeds a boatSomewhere inside the circleShow in the list");

  const viewport = await page.locator("#map-viewport").boundingBox();
  const dot = await button(page, WATER).boundingBox();
  // Centred, unless the map's edge stops it first, as it does across a wide screen.
  const atEdge = await page.locator("#map-viewport").evaluate((v) => v.scrollLeft >= v.scrollWidth - v.clientWidth - 1);
  const offCentre = Math.abs(dot.x + dot.width / 2 - (viewport.x + viewport.width / 2));
  expect(atEdge || offCentre < 24).toBe(true);
  expect(dot.x).toBeGreaterThanOrEqual(viewport.x);
  expect(dot.x + dot.width).toBeLessThanOrEqual(viewport.x + viewport.width);
  expect(Math.abs(dot.y + dot.height / 2 - (viewport.y + viewport.height / 2))).toBeLessThan(24);
  expect(await widthOf(page.locator("#map-layer"))).toBeGreaterThan(viewport.width);
});

test("an entry's Map button shows only that entry, and Open the map shows them all", async ({ page }) => {
  await openPage(page);
  await next(page).click();
  await next(page).click();
  await mapButton(page, 2).click();
  await expect(dots(page)).toHaveText(["2", "2", "2"]);
  await expect(page.locator(".map-circle")).toHaveCount(0);
  // Numbered however far out, as there is no crowd.
  for (let i = 0; i < 8; i++) await button(page, "Zoom out").click({ force: true });
  expect(await button(page, DINER).evaluate((dot) => getComputedStyle(dot).color)).not.toBe("rgba(0, 0, 0, 0)");

  // The marked dot is the one in the panel.
  await expect(page.locator(".map-dot.chosen")).toHaveCount(1);
  await expect(button(page, DINER)).toHaveAttribute("aria-pressed", "true");
  await page.locator(".map-dot:not(.chosen)").last().click({ force: true });
  await expect(button(page, DINER)).toHaveAttribute("aria-pressed", "false");
  await expect(panel(page)).toContainText("Hill road lay-by");
  await expect(dots(page)).toHaveCount(3);
  await button(page, "Close").click();

  await openMap(page).click();
  await expect(dots(page)).toHaveText(["1", "2", "2", "2", "3"]);
  await expect(page.locator(".map-dot.chosen")).toHaveCount(0);
});

test("the whole map opens with nothing chosen, and tapping a dot fills the panel", async ({ page }) => {
  await openPage(page);
  await openMap(page).click();
  await expect(panel(page)).toHaveText(INTRO);
  await expect(page.locator(".map-dot.chosen")).toHaveCount(0);
  await expect(dots(page)).toHaveText(["1", "3"]);
  const viewport = await page.locator("#map-viewport").boundingBox();
  expect(await widthOf(page.locator("#map-layer"))).toBeLessThanOrEqual(viewport.width);

  await button(page, TOWER).click();
  await expect(button(page, TOWER)).toHaveAttribute("aria-pressed", "true");
  await expect(panel(page)).toHaveText("#1 Old water towerGone after Chapter 1Show in the list");
});

test("no dot for a part that has not opened", async ({ page }) => {
  await openPage(page);
  await openMap(page).click();
  expect(await names(page)).toEqual([TOWER, WATER]);
  await button(page, "Close").click();

  await next(page).click();
  await openMap(page).click();
  expect(await names(page)).toEqual([TOWER, DINER, WATER]);
  expect(await map(page).innerHTML()).not.toContain("Hill road lay-by");
});

test("a hidden size is left off the map", async ({ page }) => {
  await openPage(page);
  await box(page, "Show how much there is to do (a small hint)").check();
  await box(page, "Just watch").uncheck();
  await openMap(page).click();
  expect(await names(page)).toEqual([TOWER]);
});

test("ticked and skipped entries are grey", async ({ page }) => {
  await openPage(page);
  await box(page, "Entry 1: Old water tower, done").check();
  await openMap(page).click();
  await expect(button(page, TOWER)).toHaveClass(/grey/);
  await expect(button(page, WATER)).not.toHaveClass(/grey/);
  await button(page, TOWER).click();
  await expect(panel(page)).toContainText("Done");
  await button(page, "Close").click();

  await button(page, "Skip entry 3").click();
  await openMap(page).click();
  await expect(button(page, WATER)).toHaveClass(/grey/);
  await expect(page.locator(".map-circle")).toHaveClass(/grey/);
  await button(page, WATER).click();
  await expect(panel(page)).toContainText("Skipped");
});

test("a tick in another tab shows on the open map", async ({ page, context }) => {
  await openPage(page);
  const other = await context.newPage();
  await openPage(other);
  await page.bringToFront();
  await openMap(page).click();
  await button(page, TOWER).click();
  await box(other, "Entry 1: Old water tower, done").check();
  await expect(button(page, TOWER)).toHaveClass(/grey/);
  await expect(panel(page)).toContainText("Done");
});

test("Show in the list goes to the entry's tick box, or its Undo button", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 420 });
  await openPage(page);
  await mapButton(page, 1).click();
  await button(page, "Show in the list").click();
  await expect(map(page)).toBeHidden();
  const tower = box(page, "Entry 1: Old water tower, done");
  await expect(tower).toBeFocused();
  await expect(tower).toBeInViewport();
  const bar = await page.locator("#progress").boundingBox();
  expect((await tower.boundingBox()).y).toBeGreaterThanOrEqual(bar.y + bar.height);
  await expect.poll(() => page.evaluate(() => history.state)).toBeNull();
  await expect(tower).toBeInViewport();

  await button(page, "Skip entry 1").click();
  await openMap(page).click();
  await button(page, TOWER).click();
  await button(page, "Show in the list").click();
  await expect(button(page, "Undo skipping entry 1")).toBeFocused();
});

for (const [way, close] of [
  ["the Close button", (page) => button(page, "Close").click()],
  ["Escape", (page) => page.keyboard.press("Escape")],
  ["the browser's Back button", (page) => page.goBack()],
]) {
  test(`${way} closes the map and gives focus back`, async ({ page }) => {
    await openPage(page);
    const start = await page.evaluate(() => history.length);
    for (const opener of [mapButton(page, 3), openMap(page), mapButton(page, 1)]) {
      await opener.click();
      await expect(map(page)).toBeVisible();
      await close(page);
      await expect(map(page)).toBeHidden();
      await expect(opener).toBeFocused();
      await expect.poll(() => page.evaluate(() => history.state)).toBeNull();
    }
    // One state each time, and none left over.
    expect(await page.evaluate(() => history.length)).toBe(start + 1);
    expect(new URL(page.url()).hash).toBe("");
  });
}

test.describe("on a sharp screen", () => {
  test.use({ deviceScaleFactor: 3 });

  test("sharper pictures load only once zoomed in, and only the ones in sight", async ({ page }) => {
    const asked = [];
    page.on("request", (request) => {
      const [, path] = new URL(request.url()).pathname.split("/map/");
      if (path) asked.push(path);
    });
    await openPage(page);
    expect(asked).toEqual([]);
    await openMap(page).click();
    await expect.poll(() => page.locator("#map-picture > img").evaluate((image) => image.naturalWidth)).toBe(1600);
    await expect.poll(() => asked).toContain("all.webp");
    expect(asked).toEqual(["all.webp"]);

    for (let i = 0; i < 6; i++) await button(page, "Zoom in").click({ force: true });
    const sharpest = page.locator('#map-picture img[src^="map/2/"]');
    await expect.poll(() => sharpest.evaluateAll((all) => all.filter((image) => image.naturalWidth === 1024).length)).toBeGreaterThan(0);
    // There are 70.
    expect(asked.filter((path) => path.startsWith("2/")).length).toBeLessThan(40);

    // The sharpest wait for the closest zooms. There are 247.
    const closest = () => asked.filter((path) => path.startsWith("3/")).length;
    for (let i = 0; i < 2; i++) await button(page, "Zoom in").click({ force: true });
    await expect.poll(closest).toBeGreaterThan(0);
    expect(closest()).toBeLessThan(80);

    // A square lies over the same ground in the picture of everything.
    const { src, x, y } = await sharpest.first().evaluate((image) => {
      const frame = document.getElementById("map-picture").getBoundingClientRect();
      const square = image.getBoundingClientRect();
      const unit = frame.width / 1000;
      return { src: image.getAttribute("src"), x: (square.left - frame.left) / unit, y: (square.top - frame.top) / unit - 21 };
    });
    const [row, column] = src.match(/\d+/g).slice(1).map(Number);
    expect(x).toBeCloseTo((column * 2048 - 16384 + 9700) / 12.6, 0);
    expect(y).toBeCloseTo((row * 2048 - 16384 + 9400) / 12.6, 0);
  });
});

test("numbers show once zoomed in", async ({ page }) => {
  await openPage(page);
  await openMap(page).click();
  const colour = () => button(page, TOWER).evaluate((dot) => getComputedStyle(dot).color);
  expect(await colour()).toBe("rgba(0, 0, 0, 0)");
  await button(page, "Zoom in").click();
  expect(await colour()).toBe("rgba(0, 0, 0, 0)");
  await button(page, "Zoom in").click();
  expect(await colour()).not.toBe("rgba(0, 0, 0, 0)");
});

test("zoom buttons and the wheel change the map's size, not the dots'", async ({ page }) => {
  await openPage(page);
  await openMap(page).click();
  const layer = page.locator("#map-layer");
  const circle = page.locator(".map-circle");
  const fitted = await widthOf(layer);
  const dot = await widthOf(button(page, TOWER));
  expect(dot).toBeGreaterThanOrEqual(24);
  // Radius 60 on a grid 1000 wide.
  expect((await widthOf(circle)) / fitted).toBeCloseTo(0.12, 2);

  await button(page, "Zoom in").click();
  expect((await widthOf(layer)) / fitted).toBeCloseTo(1.5, 2);
  expect((await widthOf(circle)) / fitted).toBeCloseTo(0.18, 2);
  expect(await widthOf(button(page, TOWER))).toBeCloseTo(dot, 1);

  for (let i = 0; i < 8; i++) await button(page, "Zoom in").click({ force: true });
  expect((await widthOf(layer)) / fitted).toBeCloseTo(24, 2);
  for (let i = 0; i < 8; i++) await button(page, "Zoom out").click({ force: true });
  expect((await widthOf(layer)) / fitted).toBeCloseTo(1, 2);

  // The point under the cursor stays there. Not one near an edge, which the map cannot scroll past.
  const before = await button(page, WATER).boundingBox();
  // Whole pixels, as a wheel event drops any fraction. Zooming multiplies the difference.
  const middle = ({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 });
  const at = { x: Math.round(middle(before).x), y: Math.round(middle(before).y) };
  await page.locator("#map-viewport").dispatchEvent("wheel", { deltaY: -900, clientX: at.x, clientY: at.y });
  const times = (await widthOf(layer)) / fitted;
  expect(times).toBeGreaterThan(3);
  const after = await button(page, WATER).boundingBox();
  for (const axis of ["x", "y"]) {
    const expected = at[axis] + (middle(before)[axis] - at[axis]) * times;
    expect(Math.abs(middle(after)[axis] - expected)).toBeLessThan(1.5);
  }
});

test("the zoom buttons keep the chosen dot where it is, if it is in sight", async ({ page }) => {
  await openPage(page);
  await mapButton(page, 3).click();
  const middle = async () => {
    const { x, y, width, height } = await button(page, WATER).boundingBox();
    return { x: x + width / 2, y: y + height / 2 };
  };
  const before = await middle();
  for (let i = 0; i < 4; i++) await button(page, "Zoom in").click({ force: true });
  const after = await middle();
  expect(Math.abs(after.x - before.x)).toBeLessThan(5);
  expect(Math.abs(after.y - before.y)).toBeLessThan(5);

  // Moved out of sight, it no longer holds the map: the middle does.
  const viewport = page.locator("#map-viewport");
  await viewport.evaluate((element) => element.scrollTo(element.scrollWidth * 0.3, element.scrollHeight * 0.3));
  const centre = () => viewport.evaluate((element) => {
    const layer = document.getElementById("map-layer").getBoundingClientRect();
    const { left, width } = element.getBoundingClientRect();
    return (left + width / 2 - layer.left) / layer.width;
  });
  const start = await centre();
  await button(page, "Zoom out").click();
  expect(Math.abs((await centre()) - start)).toBeLessThan(0.002);
});

test("place names show from their zoom, under the dots and out of the way", async ({ page }) => {
  // Invented here, so that the test does not depend on the real names. The first sits on a dot.
  const labels = [
    { text: "Near name", x: 200, y: 150, kind: "town", from: 1 },
    { text: "Far name", x: 500, y: 700, kind: "road", from: 3 },
    { text: "Wide name", x: 500, y: 700, kind: "county", from: 1, to: 3 },
  ];
  await page.route("**/lib/labels.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: `export const LABELS = ${JSON.stringify(labels)};` }));
  await openPage(page);
  await openMap(page).click();
  const near = page.getByText("Near name");
  const far = page.getByText("Far name");
  const wide = page.getByText("Wide name");
  await expect(near).toBeVisible();
  await expect(far).toBeHidden();
  await expect(wide).toBeVisible();
  await expect(page.locator("#map-labels")).toHaveAttribute("aria-hidden", "true");
  const height = (await near.boundingBox()).height;

  // Playwright refuses to click a dot that something else covers.
  await button(page, TOWER).click();
  await expect(button(page, TOWER)).toHaveAttribute("aria-pressed", "true");

  await button(page, "Zoom in").click();
  await button(page, "Zoom in").click();
  await expect(far).toBeHidden();
  await button(page, "Zoom in").click();
  await expect(far).toBeVisible();
  await expect(wide).toBeHidden();
  expect((await near.boundingBox()).height).toBeCloseTo(height, 1);
  await button(page, "Zoom out").click();
  await expect(far).toBeHidden();
});

test("dragging with the mouse pans, and is not a tap on a dot", async ({ page, isMobile }) => {
  test.skip(isMobile, "Touch screens scroll the viewport by themselves");
  await openPage(page);
  await openMap(page).click();
  const start = await button(page, WATER).boundingBox();
  await page.locator("#map-viewport").dispatchEvent("wheel", {
    deltaY: -900, clientX: Math.round(start.x + start.width / 2), clientY: Math.round(start.y + start.height / 2),
  });
  const before = await button(page, WATER).boundingBox();
  const x = before.x + before.width / 2;
  const y = before.y + before.height / 2;
  await button(page, "Zoom in").focus();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 50, { steps: 5 });
  await page.mouse.up();
  const after = await button(page, WATER).boundingBox();
  expect(after.x - before.x).toBeCloseTo(80, 0);
  expect(after.y - before.y).toBeCloseTo(50, 0);
  // A tap would have filled the panel.
  await expect(panel(page)).toHaveText(INTRO);
});

test("two fingers zoom the map", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Needs a touch screen");
  await openPage(page);
  await openMap(page).click();
  const layer = page.locator("#map-layer");
  const fitted = await widthOf(layer);
  const session = await page.context().newCDPSession(page);
  const touch = (type, apart) => session.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: apart ? [{ x: 180 - apart, y: 300, id: 1 }, { x: 180 + apart, y: 300, id: 2 }] : [],
  });
  await touch("touchStart", 40);
  for (const apart of [50, 60, 80, 100, 120]) await touch("touchMove", apart);
  await touch("touchEnd");
  await expect.poll(async () => (await widthOf(layer)) / fitted).toBeGreaterThan(2);
  expect(await page.evaluate(() => visualViewport.scale)).toBe(1);
});

test("the map fits a phone", async ({ page }) => {
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 640 });
    await openPage(page);
    expect(await scrollWidth(page)).toBe(width);
    await expect(mapButton(page, 3)).toBeVisible();
    // Without Stuck?, the buttons share one row. reveal.spec.mjs covers all five.
    const tops = await page.locator('li[data-entry="1"] .tags button').evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
    expect(tops.length).toBe(4);
    expect(new Set(tops).size).toBe(1);

    await mapButton(page, 3).click();
    await button(page, "Zoom in").click();
    expect(await scrollWidth(page)).toBe(width);
    expect(await map(page).evaluate((dialog) => dialog.scrollWidth)).toBe(width);
    for (const name of ["Zoom in", "Zoom out", "Close", "Show in the list"]) {
      const target = await button(page, name).boundingBox();
      expect(target.height).toBeGreaterThanOrEqual(44);
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.x + target.width).toBeLessThanOrEqual(width);
    }
    await button(page, "Close").click();
  }
});

test("an entry without spots has no Map button", async ({ page }) => {
  const draft = fixtureDraft.map((entry) => (entry.id !== 3 ? entry : { ...entry, parts: [{ ...entry.parts[0], spots: [] }] }));
  await openPage(page, { draft });
  await expect(mapButton(page, 1)).toBeVisible();
  await expect(mapButton(page, 3)).toHaveCount(0);
});

test("a list with no spots field still works, without any map buttons", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error));
  const entries = fixtureDraft.map(({ id, area, size, parts }) => ({
    id, area, size, parts: parts.map(({ spots, what, steps, sources, disagreement, ...part }) => ({ ...part, stuck: steps !== null })),
  }));
  await page.route("**/data/entries.json", (route) => route.fulfill({ json: entries }));
  await openPage(page);
  await expect(box(page, "Entry 3: Open water, done")).toBeVisible();
  await expect(page.getByRole("button", { name: /map/i })).toHaveCount(0);
  await box(page, "Entry 3: Open water, done").check();
  await expect(page.locator("#count")).toHaveText("1 of 2 done");
  expect(errors).toEqual([]);
});
