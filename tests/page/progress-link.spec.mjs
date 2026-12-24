import { expect, test } from "@playwright/test";
import { openPage } from "./helpers.mjs";

const TOWER = "Entry 1: Old water tower, done";
const WATER = "Entry 3: Open water, done";
const DINER = "Entry 2, part 1: Corner diner, done";
const ADDED = "Progress added from your link.";
const INCOMPLETE = "That progress link is incomplete. Copy it again.";
const NOTE = "Copy a link to back up your ticks or move them to another device.";
const CANNOT_SAVE = "Progress can't be saved in this browser.";
const LINK = "#p=v1~2~2.1,3.1~x";

const box = (page, name) => page.getByRole("checkbox", { name, exact: true });
const next = (page) => page.getByRole("button", { name: "Next chapter" });
const chapter = (page) => page.locator("#chapter");
const count = (page) => page.locator("#count");
const copy = (page) => page.locator("#copy");
const linkBox = (page) => page.getByRole("textbox", { name: "Copy this link" });
const message = (page) => page.locator("#message");
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("unspoiled.v1")));

// As when a link is pasted into a tab that already has the page open: only the hash changes.
async function paste(page, hash) {
  await page.evaluate(() => { window.notReloaded = true; });
  await page.goto(`/${hash}`);
  expect(await page.evaluate(() => window.notReloaded)).toBe(true);
}

test("link restores progress in a clean browser", async ({ page }) => {
  await openPage(page, { hash: LINK });
  await expect(message(page)).toHaveText(ADDED);
  await expect(message(page)).toHaveRole("status");
  await expect(chapter(page)).toHaveText("2");
  await expect(box(page, DINER)).toBeChecked();
  await expect(box(page, WATER)).toBeChecked();
  await expect(box(page, TOWER)).not.toBeChecked();
  expect(await saved(page)).toEqual({ chapter: 2, ticks: ["2.1", "3.1"] });
});

test("a link re-encoded by another app still restores progress", async ({ page }) => {
  await openPage(page, { hash: "#p=v1%7E2%7E2.1%2C3.1%7Ex" });
  await expect(message(page)).toHaveText(ADDED);
  await expect(chapter(page)).toHaveText("2");
  await expect(box(page, DINER)).toBeChecked();
  await expect(box(page, WATER)).toBeChecked();
  expect(page.url()).not.toContain("#");
});

test("a link whose = was encoded works, opened or pasted", async ({ page }) => {
  await openPage(page, { hash: "#p%3Dv1~1~3.1~x" });
  await expect(message(page)).toHaveText(ADDED);
  await expect(box(page, WATER)).toBeChecked();
  expect(page.url()).not.toContain("#");
  await paste(page, "#p%3Dv1%7E2%7E2.1%7Ex");
  await expect(chapter(page)).toHaveText("2");
  await expect(box(page, DINER)).toBeChecked();
  expect(page.url()).not.toContain("#");
  await paste(page, "#p%3Dv1~2~2.1");
  await expect(message(page)).toHaveText(INCOMPLETE);
});

test("link adds ticks and never removes any", async ({ page }) => {
  await openPage(page);
  await next(page).click();
  await box(page, TOWER).check();
  await page.goto("about:blank");
  await openPage(page, { hash: "#p=v1~1~3.1~x" });
  await expect(box(page, TOWER)).toBeChecked();
  await expect(box(page, WATER)).toBeChecked();
  // Nor does it go back a chapter.
  await expect(chapter(page)).toHaveText("2");
});

test("link is used once", async ({ page }) => {
  await openPage(page, { hash: LINK });
  await expect(box(page, WATER)).toBeChecked();
  expect(page.url()).not.toContain("#");
  await box(page, WATER).uncheck();
  await page.reload();
  await expect(box(page, DINER)).toBeChecked();
  await expect(box(page, WATER)).not.toBeChecked();
});

test("link stays in the address until a save succeeds", async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    window.allowSaving = () => { Storage.prototype.setItem = write; };
    Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await openPage(page, { hash: LINK });
  await expect(box(page, WATER)).toBeChecked();
  expect(page.url()).toContain(LINK);
  await page.evaluate(() => window.allowSaving());
  await box(page, WATER).uncheck();
  expect(page.url()).not.toContain("#");
  expect((await saved(page)).ticks).toEqual(["2.1"]);
});

test("with storage blocked the link stays, so that a reload still works", async ({ page }) => {
  await openPage(page, { hash: LINK, blockStorage: true });
  for (let load = 0; load < 2; load++) {
    await expect(message(page)).toHaveText(ADDED);
    await expect(page.getByText(CANNOT_SAVE)).toBeVisible();
    await expect(chapter(page)).toHaveText("2");
    await expect(box(page, DINER)).toBeChecked();
    await expect(box(page, WATER)).toBeChecked();
    expect(page.url()).toContain(LINK);
    await page.reload();
  }
});

test("a link pasted into an open tab updates the ticks and chapter", async ({ page }) => {
  await openPage(page);
  await box(page, TOWER).check();
  await paste(page, LINK);
  await expect(message(page)).toHaveText(ADDED);
  await expect(chapter(page)).toHaveText("2");
  await expect(box(page, TOWER)).toBeChecked();
  await expect(box(page, DINER)).toBeChecked();
  await expect(box(page, WATER)).toBeChecked();
  await expect(count(page)).toHaveText("2 of 3 done");
  expect(page.url()).not.toContain("#");
});

test("a pasted link leaves open tags alone when the chapter stays", async ({ page }) => {
  await openPage(page);
  await page.getByRole("button", { name: "Spoiler: reveal entry 3" }).click();
  await paste(page, "#p=v1~1~3.1~x");
  await expect(box(page, WATER)).toBeChecked();
  await expect(page.getByText("Velvet Anchor")).toBeVisible();
});

test("the message for a pasted link comes into view below the bar", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 400 });
  await openPage(page);
  await expect(count(page)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await paste(page, LINK);
  await expect(message(page)).toBeInViewport({ ratio: 1 });
  const bar = await page.locator("#progress").boundingBox();
  expect((await message(page).boundingBox()).y).toBeGreaterThanOrEqual(bar.y + bar.height);
});

test("cut-short link changes nothing", async ({ page }) => {
  await openPage(page);
  await box(page, TOWER).check();
  const before = await saved(page);
  const check = async () => {
    await expect(message(page)).toHaveText(INCOMPLETE);
    await expect(box(page, TOWER)).toBeChecked();
    await expect(box(page, WATER)).not.toBeChecked();
    await expect(chapter(page)).toHaveText("1");
    expect(await saved(page)).toEqual(before);
    expect(page.url()).not.toContain("#");
  };
  await paste(page, "#p=v1~2~3.1");
  await check();
  await page.goto("about:blank");
  await openPage(page, { hash: "#p=v1~2~3.1," });
  await check();
});

test("some other hash is ignored", async ({ page }) => {
  await openPage(page, { hash: "#top" });
  await expect(count(page)).toHaveText("0 of 2 done");
  await paste(page, "#section");
  await expect(message(page)).toHaveText("");
  expect(page.url()).toContain("#section");
});

test("link is added even when the list fails to load", async ({ page }) => {
  let failing = true;
  await page.route("**/data/entries.json", (route) => (failing ? route.fulfill({ status: 404 }) : route.fallback()));
  await openPage(page, { hash: LINK });
  await expect(page.getByText("Couldn't load the list.")).toBeVisible();
  await expect(message(page)).toHaveText(ADDED);
  await expect(copy(page)).toBeHidden();
  expect(await saved(page)).toEqual({ chapter: 2, ticks: ["2.1", "3.1"] });
  failing = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(chapter(page)).toHaveText("2");
  await expect(box(page, WATER)).toBeChecked();
});

test.describe("copying", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });
  const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());

  test("copying works", async ({ page }) => {
    await page.clock.install();
    await openPage(page);
    await expect(page.getByText(NOTE, { exact: true })).toBeVisible();
    await expect(copy(page)).toHaveText("Copy my progress");
    await next(page).click();
    await box(page, WATER).check();
    await box(page, DINER).check();
    await copy(page).click();
    await expect(copy(page)).toHaveText("Copied");
    await expect(page.getByRole("status").filter({ hasText: "Copied" })).toHaveCount(1);
    expect(await clipboard(page)).toBe(`${new URL("/", page.url()).href}${LINK}`);
    await expect(linkBox(page)).toBeHidden();
    await page.clock.runFor(1500);
    await expect(copy(page)).toHaveText("Copied");
    await page.clock.runFor(1000);
    await expect(copy(page)).toHaveText("Copy my progress");
    await expect(page.getByRole("status").filter({ hasText: "Copied" })).toHaveCount(0);
  });

  test("the link keeps the sub-folder and drops any query and hash", async ({ page }) => {
    await openPage(page);
    const home = new URL("/fans/list/", page.url()).href;
    await page.route(`${home}**`, async (route) => {
      const url = route.request().url();
      if (url.includes("/data/")) return route.fallback();
      return route.fulfill({ response: await route.fetch({ url: url.replace("/fans/list/", "/") }) });
    });
    await page.goto(`${home}?from=chat#top`);
    await box(page, WATER).check();
    await copy(page).click();
    await expect(copy(page)).toHaveText("Copied");
    expect(await clipboard(page)).toBe(`${home}#p=v1~1~3.1~x`);
  });
});

const blocked = {
  "writing is refused": () => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException("No", "NotAllowedError"));
  },
  "there is no clipboard": () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  },
};

for (const [what, block] of Object.entries(blocked)) {
  test(`copying blocked: ${what}`, async ({ page }) => {
    await page.addInitScript(block);
    await openPage(page);
    await box(page, WATER).check();
    await expect(linkBox(page)).toBeHidden();
    await copy(page).click();
    const link = `${new URL("/", page.url()).href}#p=v1~1~3.1~x`;
    await expect(linkBox(page)).toHaveValue(link);
    await expect(linkBox(page)).toBeFocused();
    await expect(linkBox(page)).not.toBeEditable();
    const selected = await linkBox(page).evaluate((field) => field.value.slice(field.selectionStart, field.selectionEnd));
    expect(selected).toBe(link);
    await expect(copy(page)).toHaveText("Copy my progress");

    // A box left open keeps up with the ticks.
    await box(page, TOWER).check();
    await expect(linkBox(page)).toHaveValue(link.replace("~3.1~", "~1.1,3.1~"));
  });
}

test("copied link includes ticks from a tab this one has not heard from", async ({ page, context }) => {
  await page.addInitScript(() => {
    window.addEventListener("storage", (event) => event.stopImmediatePropagation());
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  const other = await context.newPage();
  await openPage(page);
  await openPage(other);
  await box(other, TOWER).check();
  await copy(page).click();
  await expect(linkBox(page)).toHaveValue(/#p=v1~1~1\.1~x$/);
});
