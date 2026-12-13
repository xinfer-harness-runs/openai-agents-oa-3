import { test, expect } from "vitest";
import { deck, deal, read, weight, hint } from "../../src/rules/cards";
test("two decks and four interleaved hands", () => {
  const cards = deck();
  expect(cards.length).toBe(108);
  expect(new Set(cards).size).toBe(54);
  expect(deal(cards)[2]).toEqual(cards.filter((_, i) => i % 4 === 2));
  expect(weight("5C", "5")).toBeGreaterThan(weight("AS", "5"));
});
test("read combinations with wild hearts and natural sequences", () => {
  for (const [kind, cards] of Object.entries({
    single: "BJ",
    pair: "SJ SJ",
    triple: "5H 4S 5H",
    house: "7C 7S 8D 8S 5H",
    straight: "AS 2H 3D 4H 5C",
    pairs: "AS AC 2D 2C 3S 3H",
    triples: "KS KH 5H AS AD AC",
    bomb: "5H 9S 9H 9C",
    flush: "5H 6S 7S 8S 9S",
    jokers: "SJ BJ SJ BJ",
  }))
    expect(read(cards.split(" "), "5")?.kind, cards).toBe(kind);
  for (const bad of ["SJ BJ", "SJ 5H", "JS QH KD AS 2C", "SJ SJ 3H 3S 3C"])
    expect(read(bad.split(" "), "5")).toBeUndefined();
});
test("highest reading and bomb ladder", () => {
  const play = (s: string, top?: ReturnType<typeof read>) =>
    read(s.split(" "), "5", top);
  const high = play("5H 6C 7D 8S 9H");
  expect(play("6C 7D 8S 9H 10D", high)).toBeUndefined();
  let top = high;
  for (const s of [
    "AS AD AC AH",
    "5C 5D 5S 5H",
    "3S 3C 3H 3D 3S",
    "3S 4S 5S 6S 7S",
    "4C 4C 4D 4H 4S 4S",
    "BJ BJ SJ SJ",
  ]) {
    expect(play(s, top)).toBeTruthy();
    top = play(s, top);
  }
  expect(hint(["3D", "5H", "4C"], "5", play("3C 3D"))).toHaveLength(2);
});

test("wild hearts may stand for a jack in groups and runs", () => {
  expect(read(["5H", "JS"], "5")?.kind).toBe("pair");
  expect(read(["10S", "5H", "QS", "KS", "AS"], "5")?.kind).toBe("flush");
});
