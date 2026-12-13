import { expect, test } from "vitest";
import { Game, allowed } from "../../src/rules/game";
import { deck } from "../../src/rules/cards";
function setup(level = "2") {
  const game = new Game([level, "2"]);
  game.start(deck(), 0);
  game.hands = [["3C"], ["4C"], ["5C"], ["6C"]];
  return game;
}
test("skips finishers and transfers lead, promotes partners by three and caps at ace", () => {
  const g = setup("Q");
  expect(g.act(0, { type: "pass" })).toBe("illegal");
  g.act(0, { type: "play", cards: ["3C"] });
  for (const s of [1, 2, 3]) g.act(s, { type: "pass" });
  expect(g.state.turn).toBe(2);
  g.act(2, { type: "play", cards: ["5C"] });
  expect(g.state.finished).toEqual([0, 2, 3, 1]);
  expect(g.state.levels).toEqual(["A", "2"]);
  expect(g.state.phase).toBe("handOver");
});
test.each([
  ["2", "4", "handOver"],
  ["A", "A", "matchOver"],
])("partner third at %s", (level, next, phase) => {
  const g = setup(level);
  for (const s of [0, 1, 2])
    g.act(s, { type: "play", cards: g.hands[s].slice() });
  expect(g.state.levels[0]).toBe(next);
  expect(g.state.phase).toBe(phase);
});
test("fourth stays at A", () => {
  const g = setup("A");
  g.act(0, { type: "play", cards: ["3C"] });
  g.act(1, { type: "play", cards: ["4C"] });
  g.act(2, { type: "pass" });
  g.act(3, { type: "play", cards: ["6C"] });
  expect(g.state.phase).toBe("handOver");
  expect(g.state.finished).toEqual([0, 1, 3, 2]);
});
test("legal tribute selection and fallback", () => {
  expect(allowed(["3H", "3S", "AS"], "3", false)).toEqual(["3S"]);
  expect(allowed(["3H", "10D", "AS"], "3", true)).toEqual(["10D", "3H"]);
  expect(allowed(["AS", "JD", "JS"], "J", true)).toEqual(["AS"]);
});
test("tied double tribute, return and refusal", () => {
  const g = setup();
  g.state.finished = [0, 2, 3, 1];
  g.start(["3D", "BJ", "4H", "BJ"], 0);
  expect(g.state.tribute?.refused).toBe(true);
  expect(g.state.turn).toBe(0);
  g.state.finished = [0, 2, 3, 1];
  g.start(["3D", "AC", "4H", "AS"], 0);
  expect(g.act(3, { type: "tribute", card: "AS" })).toBeUndefined();
  g.act(1, { type: "tribute", card: "AC" });
  expect(g.hands[0]).toContain("AC");
  expect(g.act(0, { type: "returnTribute", card: "AC" })).toBe("illegal");
  g.act(0, { type: "returnTribute", card: "3D" });
  g.act(2, { type: "returnTribute", card: "4H" });
  expect(g.hands).toEqual([["AC"], ["3D"], ["AS"], ["4H"]]);
  expect(g.state.turn).toBe(1);
});
