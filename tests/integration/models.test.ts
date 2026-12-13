import { expect, test, vi, afterEach } from "vitest";
import { connect, table, start } from "../fixture";
import { deck, deal, hint, weight } from "../../src/rules/cards";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
async function model(aiModel: string, delay = 10, clockSeconds = 3) {
  const t = await table({
    aiModel,
    seats: ["model", "model", "open", "open"],
    botDelayMs: delay,
    deck: deck(),
    clockSeconds,
  });
  expect(t.seatTokens.slice(0, 2)).toEqual([null, null]);
  const c = connect(t.seatTokens[2]);
  await c.get();
  await start(t.tableId);
  await c.get();
  return c;
}
const hand = deal(deck())[0];
test("fake model uses the seat hint", async () => {
  const c = await model("fake");
  expect((await c.get()).trick.top.cards).toEqual(hint(hand, "2"));
});
test.each([
  ["fake-illegal", 5],
  ["fake", 200],
] as const)(
  "invalid or late %s falls back to lowest single then pass",
  async (name, delay) => {
    const c = await model(name, delay, 0.1);
    const single = (await c.get()).trick.top.cards;
    expect(single).toHaveLength(1);
    expect(weight(single[0], "2")).toBe(
      Math.min(...hand.map((c) => weight(c, "2"))),
    );
    expect((await c.get()).lastPlays[1]).toBe("pass");
  },
);
test("Messages adapter submits only the seat view and plays its response", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "mock");
  const original = fetch;
  const requests: any[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation((url, options) => {
    if (String(url) !== "https://api.anthropic.com/v1/messages")
      return original(url, options);
    requests.push(JSON.parse(String(options?.body)));
    return Promise.resolve(
      Response.json({
        content: [
          {
            type: "text",
            text: JSON.stringify({ type: "play", cards: [hand[0]] }),
          },
        ],
      }),
    );
  });
  const c = await model("claude-test");
  expect((await c.get()).trick.top.cards).toEqual([hand[0]]);
  expect(requests[0].model).toBe("claude-test");
  expect(JSON.parse(requests[0].messages[0].content).hand).toEqual(hand);
});
