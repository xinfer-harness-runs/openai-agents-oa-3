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
});
afterEach(() => page.close());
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
