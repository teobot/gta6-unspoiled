import { expect, test } from "@playwright/test";
import { fixtureDraft } from "../fixtures/draft.mjs";
import { openPage } from "./helpers.mjs";

const NOW = new Date("2026-12-24T12:00:00Z");
const hour = (value) => value * 60;

// Entry 1 is there from 9pm to 4am, and entry 3 only "at night".
const timedDraft = structuredClone(fixtureDraft);
timedDraft[0].parts[0].hours = { from: hour(21), to: hour(4), toFinish: false };
timedDraft[2].parts[0].hours = { period: "night", toFinish: false };

const entry = (page, id) => page.locator(`[data-entry="${id}"]`);
const button = (page, name) => page.getByRole("button", { name, exact: true });
const countdown = (page, id) => entry(page, id).locator(".countdown");
const time = (page) => page.locator("#clock-time");
const box = (page) => page.getByRole("dialog", { name: "What time is it in the game?" });
const input = (page) => box(page).getByRole("textbox", { name: "Game time" });

async function openTimed(page, options = {}) {
  await page.clock.install({ time: NOW });
  await openPage(page, { draft: timedDraft, ...options });
}

async function setClock(page, text, half) {
  await page.locator("#set-clock:visible, #clock-change:visible").click();
  await input(page).fill(text);
  if (half) await box(page).getByRole("radio", { name: half, exact: true }).check();
  await button(page, "Start").click();
}

test("hours stand on a line of their own, even without a clock", async ({ page }) => {
  await openTimed(page);
  await expect(entry(page, 1).locator(".hours")).toHaveText("9pm to 4am");
  await expect(entry(page, 1).locator(".when")).toHaveText("Gone after Chapter 1");
  await expect(countdown(page, 1)).toBeEmpty();
  await expect(page.locator("#clock")).toBeHidden();
  // The tick box describes itself with both lines.
  await expect(entry(page, 1).getByRole("checkbox")).toHaveAccessibleDescription("9pm to 4am Gone after Chapter 1");
});

test("a part with hours and nothing else says only its hours", async ({ page }) => {
  const draft = structuredClone(timedDraft);
  draft[0].parts[0].until = null;
  await openPage(page, { draft });
  await expect(entry(page, 1).locator(".text")).toHaveText("Old water tower9pm to 4am");
});

test("a clock that is set runs at the game's speed, and the list counts down", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  await expect(box(page)).toBeHidden();
  await expect(time(page)).toHaveText("8:00pm");
  await expect(button(page, "Change")).toBeFocused();
  await expect(countdown(page, 1)).toHaveText("Opens in about 6 min");
  await expect(countdown(page, 3)).toHaveText("Opens in roughly 6 min");
  await expect(entry(page, 1).getByRole("checkbox")).toHaveAccessibleDescription("9pm to 4am Opens in about 6 min Gone after Chapter 1");

  await page.clock.runFor(60_000);
  await expect(time(page)).toHaveText("8:10pm");
  await expect(countdown(page, 1)).toHaveText("Opens in about 5 min");
  await page.clock.runFor(5 * 60_000);
  await expect(time(page)).toHaveText("9:00pm");
  await expect(countdown(page, 1)).toHaveText(/^Open now, about 4[12] min left$/);
  await expect(countdown(page, 1)).toHaveClass(/open/);
  await expect(countdown(page, 3)).toHaveText("Probably open now");
});

test("typing works without a colon, with Enter, and with a 24-hour time", async ({ page }) => {
  await openTimed(page);
  await button(page, "Set game clock").click();
  await expect(input(page)).toBeFocused();
  await input(page).fill("842");
  await box(page).getByRole("radio", { name: "am", exact: true }).check();
  await input(page).press("Enter");
  await expect(time(page)).toHaveText("8:42am");
  await setClock(page, "20:42");
  await expect(time(page)).toHaveText("8:42pm");
});

test("a time that can't be read says what to type, and the clock stays as it was", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  await setClock(page, "9:75");
  await expect(box(page).getByRole("alert")).toHaveText("Type the game's time, like 8:42.");
  await expect(input(page)).toBeFocused();
  await button(page, "Cancel").click();
  await expect(time(page)).toHaveText("8:00pm");
  // Opened again, it starts clean.
  await button(page, "Change").click();
  await expect(input(page)).toHaveValue("");
  await expect(box(page).getByRole("alert")).toBeEmpty();
});

test("the first time, am or pm has to be chosen, and later it follows the clock", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:42");
  await expect(box(page).getByRole("alert")).toHaveText("Choose am or pm.");
  await box(page).getByRole("radio", { name: "pm", exact: true }).check();
  await button(page, "Start").click();
  await expect(time(page)).toHaveText("8:42pm");
  await setClock(page, "9:15");
  await expect(time(page)).toHaveText("9:15pm");
});

test("after a sleep, one tap sets the time you woke up", async ({ page }) => {
  await openTimed(page);
  for (const wake of ["7:00am", "12:30pm", "6:00pm", "12:01am"]) {
    await page.locator("#set-clock:visible, #clock-change:visible").click();
    await button(page, wake).click();
    await expect(box(page)).toBeHidden();
    await expect(time(page)).toHaveText(wake);
  }
});

test("pausing holds the time until it is resumed", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  await button(page, "Pause").click();
  await expect(button(page, "Resume")).toBeFocused();
  await expect(page.locator("#clock")).toContainText("Paused");
  await page.clock.runFor(10 * 60_000);
  await expect(time(page)).toHaveText("8:00pm");
  await button(page, "Resume").click();
  await page.clock.runFor(60_000);
  await expect(time(page)).toHaveText("8:10pm");
});

test("the clock is still right after a reload, and after the phone was locked", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  await page.clock.fastForward(10 * 60_000);
  await expect(time(page)).toHaveText("9:40pm");
  await page.reload();
  await expect(time(page)).toHaveText("9:40pm");
  await expect(countdown(page, 1)).toHaveText(/^Open now, about 3[78] min left$/);
});

test("after three hours it stops and says so", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  await page.clock.fastForward(3 * 60 * 60_000);
  await expect(page.locator("#clock")).toBeHidden();
  await expect(countdown(page, 1)).toBeEmpty();
  await expect(page.locator("#clock-note")).toHaveText("The game clock has stopped, because after three hours it's too far out to trust. Set it again.");
  await page.reload();
  await expect(page.locator("#clock-note")).toContainText("has stopped");
  await setClock(page, "7:00", "am");
  await expect(page.locator("#clock-note")).toBeEmpty();
  await expect(time(page)).toHaveText("7:00am");
});

test("turning it off takes the countdowns away and gives focus back", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  await button(page, "Change").click();
  await button(page, "Turn off").click();
  await expect(page.locator("#clock")).toBeHidden();
  await expect(countdown(page, 1)).toBeEmpty();
  await expect(button(page, "Set game clock")).toBeFocused();
  await page.reload();
  await expect(page.locator("#clock")).toBeHidden();
});

test("it says when it was set", async ({ page }) => {
  await openTimed(page);
  await button(page, "Set game clock").click();
  await expect(page.locator("#clock-age")).toBeHidden();
  await expect(button(page, "Turn off")).toBeHidden();
  await button(page, "Cancel").click();
  await setClock(page, "8:00", "pm");
  await page.clock.runFor(12 * 60_000);
  await button(page, "Change").click();
  await expect(page.locator("#clock-age")).toHaveText("Set 12 minutes ago.");
});

test("ticked, skipped and missed entries have no countdown", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  await entry(page, 3).getByRole("checkbox").check();
  await expect(countdown(page, 3)).toBeEmpty();
  await entry(page, 3).getByRole("checkbox").uncheck();
  await expect(countdown(page, 3)).toHaveText("Opens in roughly 6 min");
  await button(page, "Skip entry 3").click();
  await expect(countdown(page, 3)).toHaveCount(0);
  await button(page, "Undo skipping entry 3").click();
  await expect(countdown(page, 3)).toHaveText("Opens in roughly 6 min");
  await button(page, "Next chapter").click();
  await expect(entry(page, 1).locator(".hours")).toHaveText("9pm to 4am");
  await expect(countdown(page, 1)).toBeEmpty();
  await expect(countdown(page, 3)).toHaveText("Opens in roughly 6 min");
});

test("the map's panel shows the hours and the countdown", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  await button(page, "Show entry 1 on the map").click();
  const panel = page.locator("#map-panel");
  await expect(panel.locator(".hours")).toHaveText("9pm to 4am");
  await expect(panel.locator(".countdown")).toHaveText("Opens in about 6 min");
  await page.clock.runFor(60_000);
  await expect(panel.locator(".countdown")).toHaveText("Opens in about 5 min");
});

test("a clock set in one tab shows in another", async ({ page, context }) => {
  await openTimed(page);
  const other = await context.newPage();
  await openTimed(other);
  await setClock(page, "8:00", "pm");
  await expect(time(other)).toHaveText("8:00pm");
  await button(page, "Change").click();
  await button(page, "Turn off").click();
  await expect(other.locator("#clock")).toBeHidden();
});

test("a clock that could not be saved outlives a tick in another tab", async ({ page, context }) => {
  await page.addInitScript(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      if (key.includes("clock")) throw new DOMException("Full", "QuotaExceededError");
      setItem.call(this, key, value);
    };
  });
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  const other = await context.newPage();
  await openTimed(other);
  await entry(other, 3).getByRole("checkbox").check();
  await expect(entry(page, 3).getByRole("checkbox")).toBeChecked();
  await expect(page.locator("#clock")).toBeVisible();
  await expect(time(page)).toHaveText("8:00pm");
});

test("it works with storage blocked", async ({ page }) => {
  await openTimed(page, { blockStorage: true });
  await setClock(page, "8:00", "pm");
  await page.clock.runFor(60_000);
  await expect(time(page)).toHaveText("8:10pm");
});

test("the ticking time is not read out", async ({ page }) => {
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  const isLive = (locator) => locator.evaluate((element) =>
    !!element.closest('[aria-live="polite"], [aria-live="assertive"], [role="status"], [role="alert"], output'));
  expect(await isLive(time(page))).toBe(false);
  expect(await isLive(countdown(page, 1))).toBe(false);
  await button(page, "Show entry 1 on the map").click();
  await expect(page.locator("#map-panel .countdown")).toHaveAttribute("aria-live", "off");
});

for (const width of [360, 320]) {
  test(`the clock fits a phone ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await openTimed(page);
    const checkSizes = async (targets) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      for (const target of await targets.all()) {
        const { x, width: across, height } = await target.boundingBox();
        expect(height).toBeGreaterThanOrEqual(44);
        expect(across).toBeGreaterThanOrEqual(44);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + across).toBeLessThanOrEqual(width);
      }
    };
    await button(page, "Set game clock").click();
    await checkSizes(box(page).locator("button:visible, label:visible, input[type=text]"));
    // The wake-up buttons have to clear a phone's keyboard, which covers about the lower half.
    expect((await button(page, "12:01am").boundingBox()).y).toBeLessThan(330);
    await button(page, "12:30pm").click();
    await checkSizes(page.locator("#progress button:visible"));
    // It stays on screen while scrolling, so it may take two rows and no more.
    expect((await page.locator("#progress").boundingBox()).height).toBeLessThan(140);
    await button(page, "Pause").click();
    await checkSizes(page.locator("#progress button:visible"));
    expect((await page.locator("#progress").boundingBox()).height).toBeLessThan(140);
  });
}

test("jumping to an entry keeps it clear of the taller bar", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 500 });
  await openTimed(page);
  await setClock(page, "8:00", "pm");
  await button(page, "Show entry 1 on the map").click();
  await button(page, "Show in the list").click();
  const bar = await page.locator("#progress").boundingBox();
  const target = await entry(page, 1).getByRole("checkbox").boundingBox();
  expect(target.y).toBeGreaterThanOrEqual(bar.y + bar.height);
});
