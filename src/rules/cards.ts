export const ranks = "2 3 4 5 6 7 8 9 10 J Q K A".split(" ");
const suits = [..."SHCD"];
export const deck = () =>
  Array(2)
    .fill([...ranks.flatMap((r) => suits.map((s) => r + s)), "SJ", "BJ"])
    .flat() as string[];
export const deal = (cards: string[]) =>
  [0, 1, 2, 3].map((i) => cards.filter((_, j) => j % 4 === i));
const rank = (c: string) => (c.endsWith("J") ? c : c.slice(0, -1));
function value(r: string, l: string) {
  return r === "BJ" ? 15 : r === "SJ" ? 14 : r === l ? 13 : ranks.indexOf(r);
}
export const weight = (c: string, l: string) => value(rank(c), l);

export type Reading = { kind: string; power: number; height: number };
type Pattern = Reading & { needs: string[]; suit?: string };
const catalogs = new Map<string, Pattern[]>();
// Enumerate rank requirements once per level. Only flushes constrain suits.
function patterns(level: string) {
  const cached = catalogs.get(level);
  if (cached) return cached;
  const list: Pattern[] = [];
  function add(
    kind: string,
    needs: string[],
    height: number,
    power = 0,
    suit?: string,
  ) {
    list.push({ kind, needs, height, power, suit });
  }
  for (const r of [...ranks, "SJ", "BJ"]) {
    const h = value(r, level);
    add("single", [r], h);
    add("pair", [r, r], h);
    if (h > 13) continue;
    add("triple", [r, r, r], h);
    for (const p of ranks) if (p !== r) add("house", [r, r, r, p, p], h);
    for (let n = 4; n <= 10; n++) add("bomb", Array(n).fill(r), h, n);
  }
  const run = ["A", ...ranks];
  for (const count of [1, 2, 3]) {
    const size = count === 1 ? 5 : 6 / count;
    for (let end = size; end <= run.length; end++) {
      const needs = run
        .slice(end - size, end)
        .flatMap((r) => Array(count).fill(r));
      add(["", "straight", "pairs", "triples"][count], needs, end);
      if (count === 1)
        for (const suit of suits) add("flush", needs, end, 5.5, suit);
    }
  }
  add("jokers", ["SJ", "SJ", "BJ", "BJ"], 0, 11);
  list.sort((a, b) => a.power - b.power || a.height - b.height);
  catalogs.set(level, list);
  return list;
}
function beats(p: Reading, top?: Reading) {
  return (
    !top ||
    p.power > top.power ||
    (p.kind === top.kind && p.power === top.power && p.height > top.height)
  );
}
function pick(hand: string[], level: string, p: Pattern) {
  const wild = level + "H",
    pool = hand.slice(),
    cards: string[] = [];
  for (const r of p.needs) {
    let i = pool.findIndex(
      (c) => c !== wild && rank(c) === r && (!p.suit || c.endsWith(p.suit)),
    );
    if (i < 0 && r !== "SJ" && r !== "BJ") i = pool.indexOf(wild);
    if (i < 0) return;
    cards.push(pool.splice(i, 1)[0]);
  }
  return cards;
}
export function read(
  cards: string[],
  level: string,
  top?: Reading,
): Reading | undefined {
  for (const p of patterns(level).toReversed()) {
    if (
      p.needs.length === cards.length &&
      beats(p, top) &&
      pick(cards, level, p)
    ) {
      const { kind, power, height } = p;
      return { kind, power, height };
    }
  }
}
export function hint(hand: string[], level: string, top?: Reading): string[] {
  // Lead longer ordinary groups first. Save wild hearts for responses.
  const options = patterns(level).filter(
    (p) => beats(p, top) && p.needs.length <= hand.length,
  );
  if (!top)
    options.sort(
      (a, b) => a.power - b.power || b.needs.length - a.needs.length,
    );
  for (const pool of top
    ? [hand]
    : [hand.filter((c) => c !== level + "H"), hand]) {
    for (const p of options) {
      const cards = pick(pool, level, p);
      if (cards) return cards;
    }
  }
  return [];
}
