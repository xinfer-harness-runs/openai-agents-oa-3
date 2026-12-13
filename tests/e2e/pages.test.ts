import { account } from "../fixture";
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
import { vi } from "vitest";
import { base, table, start, credentials, mail } from "../fixture";
let browser: Browser, page: Page;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(() => browser.close());
beforeEach(async () => {
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(2200);
  await page.coverage.startJSCoverage();
});
async function beforeNavigation() {
  // Save the current document's counters before Chromium unloads it.
  await capture();
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
}
const executions: unknown[] = [];
async function capture() {
  for (const script of await page.coverage.stopJSCoverage())
    if (script.url.endsWith("/main.js")) executions.push(script.functions);
}
afterEach(async () => {
  await capture();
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
  await page.getByRole("link", { name: "Sign up" }).click();
  await page.getByRole("textbox", { name: "Display name" }).fill("Jo");
  await page.goto(base);
  await page.getByRole("link", { name: "Sign in" }).waitFor();
  expect(
    await page
      .getByRole("heading")
      .evaluate((el) => getComputedStyle(el).fontFamily),
  ).toMatch(/Georgia, (("[^"]*[Ss]erif[^"]*"|"Times New Roman"), )?serif/);
  expect((await page.getByRole("navigation").boundingBox())?.height).toBe(
    width === 390 ? 50 : 64,
  );
  expect(await page.getByRole("navigation").innerText()).toContain("oa-2");
  await beforeNavigation();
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
  const { email, password } = credentials();
  await page.getByRole("link", { name: "Sign up" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("textbox", { name: "Display name" }).fill("River");
  await beforeNavigation();
  await button("Sign up").click();
  await button("Sign in").waitFor();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await beforeNavigation();
  await button("Sign in").click();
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
  await button("Hint").click();
  await page.getByRole("alert").waitFor();
  expect(
    await region("your hand").getByRole("button", { pressed: true }).count(),
  ).toBeGreaterThan(0);
  await page.reload();
  expect(await page.getByRole("alert").innerText()).toMatch(/^Time is up/);
  expect(await page.getByRole("timer").innerText()).toBe("0");
  await button("Hint").click();
  await button("Play").click();
  await page.getByRole("alert").waitFor({ state: "hidden" });
});

import { deck } from "../../src/rules/cards";
import { connect, post } from "../fixture";
test("give and return double tribute, including the received card marker", async () => {
  const t = await table({ deck: deck() });
  const cs = t.seatTokens.map(connect);
  const states = () => Promise.all(cs.map((c) => c.get()));
  await states();
  await start(t.tableId);
  let views = await states();
  while (views[0].phase === "play") {
    const { turn, trick } = views[0];
    cs[turn].send(
      trick.top
        ? { type: "pass" }
        : { type: "play", cards: [views[turn].hand[0]] },
    );
    views = await states();
  }
  const future = deck().sort((a, b) => Number(b === "BJ") - Number(a === "BJ"));
  await post("/test/tables/" + t.tableId + "/deck", { deck: future });
  await start(t.tableId);
  views = await states();
  const sit = (seat: number) =>
    page.goto(base + "/play/" + t.tableId + "?token=" + t.seatTokens[seat]);
  await sit(1);
  expect(await status("tribute").innerText()).toContain("Give your highest");
  await button("big joker").click();
  await button("Play").click();
  await region("you").getByRole("img", { name: "big joker" }).waitFor();
  cs[3].send({ type: "tribute", card: views[3].eligible[0] });
  await sit(0);
  expect(await status("tribute").innerText()).toContain("Return a card");
  expect(await region("you").innerText()).toContain("1st");
  expect(await button("big joker").first().isDisabled()).toBe(true);
  expect(
    await region("your hand")
      .locator('button[aria-description="Received"]')
      .count(),
  ).toBe(1);
  await button("Hint").click();
  await button("Play").click();
  await region("you").getByRole("img").waitFor();
  expect(await status("tribute").innerText()).toContain("returned");
  await button("中文").click();
  expect(await status("进贡").innerText()).toContain("还贡");
});
test("ten-card bomb stays readable on phone and desktop", async () => {
  const pool = deck();
  const bomb = pool.filter((c) => c.startsWith("10") || c === "2H");
  const rest = pool.filter((c) => !bomb.includes(c));
  const cards = pool.map((_, i) =>
    i % 4 === 1 && bomb.length ? bomb.pop() : rest.pop(),
  );
  const t = await table({ deck: cards, firstLeader: 1 });
  await start(t.tableId);
  const c = connect(t.seatTokens[1]);
  const view = await c.get();
  c.send({ type: "play", cards: view.hand.slice(0, 10) });
  expect((await c.get()).turn).toBe(2);
  await page.goto(base + "/play/" + t.tableId + "?token=" + t.seatTokens[0]);
  const side = region("next opponent");
  await side.waitFor();
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    const boxes = await side.getByRole("img").evaluateAll((els) =>
      els.map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().toJSON();
      }),
    );
    expect(boxes).toHaveLength(10);
    const bounds = await side.boundingBox();
    for (let i = 0; i < boxes.length; i++) {
      expect(boxes[i].left).toBeGreaterThanOrEqual(
        i ? boxes[i - 1].right : bounds.x,
      );
      expect(boxes[i].right).toBeLessThanOrEqual(bounds.x + bounds.width);
    }
  }
});
test("email confirmation and password reset on a bilingual phone", async () => {
  vi.stubEnv("EMAIL_PROVIDER", "test");
  try {
    const { email, password } = credentials();
    const code = async () => (await mail(email)).at(-1).text.match(/\d{6}/)[0];
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + "/signup");
    await button("中文").click();
    await page.getByLabel("邮箱").fill(email);
    await page.getByLabel("密码").fill(password);
    await page.getByLabel("昵称").fill("乔");
    await button("注册").click();
    await button("确认").waitFor();
    await page.getByLabel("验证码").fill(await code());
    await beforeNavigation();
    await button("确认").click();
    await page.getByRole("link", { name: "忘记密码？" }).click();
    await button("English").click();
    await page.getByLabel("Email").fill(email);
    await button("Send code").click();
    await button("Reset password").waitFor();
    await page.getByLabel("Code").fill(await code());
    await page.getByLabel("New password").fill("changed888");
    await beforeNavigation();
    await button("Reset password").click();
    await button("Sign in").waitFor();
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
  } finally {
    vi.unstubAllEnvs();
  }
});
test("two invited players play alongside a model and a bot", async () => {
  vi.stubEnv("AI_MODEL", "fake");
  const guest = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(6500);
  guest.setDefaultTimeout(6500);
  try {
    const [a, b] = await Promise.all([account("Jo"), account("Sam")]);
    for (const [p, player] of [
      [page, a],
      [guest, b],
    ] as const) {
      await p.addInitScript(
        (token) => (localStorage.token = token),
        player.token,
      );
      await p.goto(base);
      await p.getByRole("list", { name: "Invitations" }).waitFor();
    }
    await beforeNavigation();
    await page.getByRole("checkbox", { name: "Room voice" }).uncheck();
    await button("Create private table").click();
    await page.getByLabel("Invite by email").fill(b.email);
    await button("Invite").click();
    await guest.getByRole("link", { name: "Jo", exact: true }).click();
    await guest.getByRole("button", { name: "中文" }).click();
    await guest.getByRole("button", { name: "加入", exact: true }).click();
    await page.getByRole("list", { name: "seats" }).getByText("Sam").waitFor();
    await button("Add AI player").click();
    await page.getByText("AI player", { exact: true }).waitFor();
    await button("Add bot").click();
    await page.getByText("bot", { exact: true }).waitFor();
    await beforeNavigation();
    await button("Start match").click();
    await guest.getByRole("region", { name: "我的手牌" }).waitFor();
    expect(await guest.getByRole("slider").count()).toBe(0);
    expect(
      await guest.getByRole("region", { name: "我", exact: true }).innerText(),
    ).toContain("Sam");
    await region("your hand").waitFor();
    const active = await Promise.race([
      page
        .getByText("Your turn", { exact: true })
        .waitFor()
        .then(() => page),
      guest
        .getByText("轮到你出牌", { exact: true })
        .waitFor()
        .then(() => guest),
    ]);
    const btn = (en: string, cn: string) =>
      active.getByRole("button", {
        name: active === guest ? cn : en,
        exact: true,
      });
    await btn("Hint", "提示").click();
    const move = (await btn("Play", "出牌").isEnabled())
      ? btn("Play", "出牌")
      : btn("Pass", "过");
    await move.click();
    await active
      .locator("button:disabled")
      .filter({ hasText: active === guest ? "提示" : "Hint" })
      .waitFor();
  } finally {
    await guest.close();
    vi.unstubAllEnvs();
  }
}, 20000);
