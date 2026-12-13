import { writeFileSync } from "node:fs";
import { chromium, type Browser, type Page } from "playwright";
import {
  test,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
} from "vitest";
import { base, table, start } from "../fixture";
let browser: Browser, page: Page;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(() => browser.close());
beforeEach(async () => {
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(2200);
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
});
const executions: unknown[] = [];
afterEach(async () => {
  for (const script of await page.coverage.stopJSCoverage())
    if (script.url.endsWith("/main.js")) executions.push(script.functions);
  await page.close();
});
afterAll(() =>
  writeFileSync("dist/executions.json", JSON.stringify(executions)),
);
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
test.each([1280, 390])("home and guide at %i pixels", async (width) => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(base);
  expect(
    await page.evaluate(
      async () =>
        (await document.fonts.load('16px "Noto Sans SC Variable"', "掼蛋"))
          .length,
    ),
  ).toBeGreaterThan(0);
  await page.getByRole("textbox", { name: "Display name" }).fill("Jo");
  expect((await page.getByRole("navigation").boundingBox())?.height).toBe(
    width === 390 ? 50 : 64,
  );
  expect(await page.getByRole("navigation").innerText()).toContain("oa-2");
  await page.getByRole("link", { name: "About" }).click();
  await page.getByRole("heading", { name: "About Guandan" }).waitFor();
  await button("中文").click();
  await page.getByRole("heading", { name: "关于掼蛋" }).waitFor();
  expect(await page.locator("article").innerText()).toContain("逢人配");
  await page.reload();
  await button("English").waitFor();
  expect(await page.locator("html").getAttribute("lang")).toBe("zh-CN");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
});
const region = (name: string) =>
  page.getByRole("region", { name, exact: true });
const status = (name: string) =>
  page.getByRole("status", { name, exact: true });
test("practice starts from home with a visible hand", async () => {
  await page.goto(base);
  await page.getByRole("textbox", { name: "Display name" }).fill("River");
  await button("Start a table with three bots").click();
  await region("your hand").waitFor();
  expect(await region("your hand").getByRole("button").count()).toBe(27);
  expect(await region("you").innerText()).toContain("River");
});
test.each([390, 1280])(
  "stable layout and a complete bot hand at %i",
  async (width) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    let revision = 0;
    page.on("websocket", (ws) => ws.on("framereceived", () => revision++));
    const t = await table({
      seats: ["open", "bot", "bot", "bot"],
      botDelayMs: 20,
    });
    await start(t.tableId);
    await page.goto(base + "/play/" + t.tableId + "?token=" + t.seatTokens[0]);
    await status("turn")
      .getByText("Your turn")
      .or(page.getByText("Your turn", { exact: true }))
      .first()
      .waitFor();
    const layout = () =>
      Promise.all(
        ["partner", "previous opponent", "next opponent", "you", "your hand"]
          .map((n) => region(n).boundingBox())
          .concat(["Play", "Pass", "Hint"].map((n) => button(n).boundingBox())),
      );
    const initial = await layout();
    const [north, west, east, south, hand, play, pass, hint] = initial;
    expect(north.y).toBeLessThan(west.y);
    expect(south.y).toBeGreaterThan(east.y);
    expect(west.x).toBeLessThan(east.x);
    expect(play.y).toBeGreaterThanOrEqual(south.y + south.height);
    expect(hand.y).toBeGreaterThanOrEqual(play.y + play.height);
    expect(
      Math.abs((play.x + hint.x + hint.width) / 2 - width / 2),
    ).toBeLessThan(10);
    expect(hand.y + hand.height).toBeLessThanOrEqual(width === 390 ? 844 : 720);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
    await button("Hint").click();
    await button("中文").click();
    expect(
      await region("我的手牌").getByRole("button", { pressed: true }).count(),
    ).toBeGreaterThan(0);
    await button("English").click();
    for (let i = 0; i < 160; i++) {
      await page
        .getByText(/^(Your turn|Hand over)$/)
        .first()
        .waitFor();
      if ((await status("turn").innerText()) === "Hand over") {
        expect(await layout()).toEqual(initial);
        return;
      }
      await button("Hint").click();
      const selected = await region("your hand")
        .getByRole("button", { pressed: true })
        .count();
      const before = revision;
      await button(selected ? "Play" : "Pass").click();
      await expect.poll(() => revision).toBeGreaterThan(before);
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
    }
    throw Error("hand did not end");
  },
  30000,
);
test("overdue lead stays with player on reload and clears after play", async () => {
  const t = await table({ clockSeconds: 1 });
  await start(t.tableId);
  await page.goto(base + "/play/" + t.tableId + "?token=" + t.seatTokens[0]);
  await page.getByRole("alert").waitFor();
  await page.reload();
  expect(await page.getByRole("alert").innerText()).toMatch(/^Time is up/);
  expect(await page.getByRole("timer").innerText()).toBe("0");
  await button("Hint").click();
  await button("Play").click();
  await page.getByRole("alert").waitFor({ state: "hidden" });
});
