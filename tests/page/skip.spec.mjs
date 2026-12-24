// Skipping entries, and the tags that say how much there is to do.
import { expect, test } from "@playwright/test";
import { openPage } from "./helpers.mjs";

const entry = (page, id) => page.locator(`li[data-entry="${id}"]`);
const count = (page) => page.locator("#count");
const next = (page) => page.getByRole("button", { name: "Next chapter" });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const box = (page, name) => page.getByRole("checkbox", { name, exact: true });
const SHOW = "Show how much there is to do (a small hint)";
const SIZES = ["Just watch", "Quick moment", "Short job", "Full mission"];
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("unspoiled.v1")));

test("skipping shrinks an entry to one line, out of the total, until it is undone", async ({ page }) => {
  await openPage(page);
  await box(page, "Entry 3: Open water, done").check();
  await expect(count(page)).toHaveText("1 of 2 done");
  const height = (await entry(page, 3).boundingBox()).height;

  await button(page, "Skip entry 3").click();
  await expect(entry(page, 3)).toHaveText("#3Skipped: Open waterUndo");
  await expect(count(page)).toHaveText("0 of 1 done");
  await expect(button(page, "Undo skipping entry 3")).toBeFocused();
  expect((await entry(page, 3).boundingBox()).height).toBeLessThan(height / 2);
  expect(await saved(page)).toEqual({ chapter: 1, ticks: ["3.1"], skipped: [3] });

  await page.reload();
  await expect(entry(page, 3)).toContainText("Skipped");
  await button(page, "Undo skipping entry 3").click();
  await expect(button(page, "Skip entry 3")).toBeFocused();
  await expect(box(page, "Entry 3: Open water, done")).toBeChecked();
  await expect(count(page)).toHaveText("1 of 2 done");
  expect(await saved(page)).toEqual({ chapter: 1, ticks: ["3.1"] });
});

test("skipping one entry leaves open tags in others alone", async ({ page }) => {
  await openPage(page);
  await page.getByRole("button", { name: "Spoiler: reveal entry 3" }).click();
  await expect(entry(page, 3)).toContainText("Something soft drifts past.");
  await button(page, "Skip entry 1").click();
  await expect(entry(page, 3)).toContainText("Something soft drifts past.");
});

test("a skip in another tab shows here in place", async ({ page, context }) => {
  await openPage(page);
  const other = await context.newPage();
  await openPage(other);
  await button(other, "Skip entry 3").click();
  await expect(entry(page, 3)).toContainText("Skipped");
  await expect(count(page)).toHaveText("0 of 1 done");
  await button(page, "Undo skipping entry 3").click();
  await expect(entry(other, 3)).not.toContainText("Skipped");
});

test("a progress link carries skips and adds them", async ({ page }) => {
  await openPage(page, { hash: "#p=v1~2~1.1~3~x" });
  await expect(entry(page, 3)).toContainText("Skipped");
  await expect(count(page)).toHaveText("1 of 2 done");
  await page.evaluate(() => { location.hash = "#p=v1~2~~2~x"; });
  await expect(entry(page, 2)).toContainText("Skipped");
  await expect(entry(page, 3)).toContainText("Skipped");
});

test("tags stay out of the page until they are switched on", async ({ page }) => {
  await openPage(page);
  await next(page).click();
  await expect(box(page, SHOW)).not.toBeChecked();
  for (const size of SIZES) await expect(page.getByText(size, { exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(entry(page, 3)).not.toContainText("Just watch");
  expect(await page.locator("#list").innerHTML()).not.toMatch(/watch|moment|job|mission/i);

  await box(page, SHOW).check();
  await expect(entry(page, 1)).toContainText("Full mission");
  await expect(entry(page, 2)).toContainText("Short job");
  await expect(entry(page, 3)).toContainText("Just watch");
  await page.reload();
  await expect(box(page, SHOW)).toBeChecked();
  await expect(entry(page, 3)).toContainText("Just watch");

  await box(page, SHOW).uncheck();
  await expect(entry(page, 3)).not.toContainText("Just watch");
});

test("a whole type can be hidden, only while tags show", async ({ page }) => {
  await openPage(page);
  await next(page).click();
  await box(page, SHOW).check();
  await expect(page.getByRole("group", { name: "Which ones to list. This is how much there is to do, not how good it is." })).toBeVisible();
  for (const size of SIZES) await expect(box(page, size)).toBeChecked();
  await box(page, "Just watch").uncheck();
  await expect(entry(page, 3)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["North"]);
  await expect(count(page)).toHaveText("0 of 2 done");
  await expect(box(page, "Just watch")).toBeFocused();

  await page.reload();
  await expect(box(page, "Just watch")).not.toBeChecked();
  await expect(entry(page, 3)).toHaveCount(0);

  await box(page, SHOW).uncheck();
  await expect(entry(page, 3)).toBeVisible();
  await expect(count(page)).toHaveText("0 of 3 done");

  await box(page, SHOW).check();
  for (const size of SIZES.slice(1)) await box(page, size).uncheck();
  await expect(page.getByText("Every type is hidden. Tick one above to see entries.")).toBeVisible();
  await box(page, "Full mission").check();
  await expect(entry(page, 1)).toBeVisible();
});

test("the new controls fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openPage(page);
  await box(page, SHOW).check();
  await button(page, "Skip entry 1").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  for (const target of await page.locator("button:visible, input:visible").all()) {
    const { width, height } = await target.boundingBox();
    expect(height).toBeGreaterThanOrEqual(44);
    expect(width).toBeGreaterThanOrEqual(44);
  }
  // Skip, Map, Stuck? and Spoiler share one row.
  const tops = await entry(page, 3).locator(".tags button").evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});
