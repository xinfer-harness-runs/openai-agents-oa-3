import { deal, weight, ranks, read, type Reading } from "./cards.js";
type Exchange = {
  from: number;
  to: number;
  card: string;
  returned: string | null;
};
type Tribute = { givers: number[]; refused: boolean; exchanges: Exchange[] };
type Phase =
  "waiting" | "tribute" | "returnTribute" | "play" | "handOver" | "matchOver";
type Play = { cards: string[] };
export interface State {
  phase: Phase;
  levels: string[];
  handLevel: string | null;
  pending: number[];
  turn: number | null;
  trick: { leader: number | null; top: (Play & { seat: number }) | null };
  lastPlays: (Play | "pass" | null)[];
  finished: number[];
  winner: number | null;
  lastFinished: number[] | null;
  tribute: Tribute | null;
  offers: Record<number, string>;
  started: boolean;
  reading?: Reading;
}
export function allowed(hand: string[], level: string, returning: boolean) {
  const sorted = hand.toSorted((a, b) => weight(a, level) - weight(b, level));
  if (returning) {
    const low = sorted.filter((c) => Number(c.slice(0, -1)) <= 10);
    return low.length
      ? low
      : sorted.filter((c) => weight(c, level) === weight(sorted[0], level));
  }
  const eligible = sorted.filter((c) => c !== level + "H");
  return eligible.filter(
    (c) => weight(c, level) === weight(eligible.at(-1)!, level),
  );
}
const next = (seat: number) => (seat + 1) % 4;
export class Game {
  hands: string[][] = [[], [], [], []];
  state: State;
  private passes = 0;
  constructor(
    levels = ["2", "2"],
    private levelTeam = 0,
  ) {
    this.state = {
      levels,
      phase: "waiting",
      handLevel: null,
      pending: [],
      turn: null,
      trick: { leader: null, top: null },
      lastPlays: Array(4).fill(null),
      finished: [],
      winner: null,
      lastFinished: null,
      tribute: null,
      offers: {},
      started: false,
    };
  }
  start(cards: string[], leader: number) {
    this.hands = deal(cards);
    const s = this.state,
      order = s.finished;
    s.handLevel = s.levels[this.levelTeam];
    s.finished = [];
    s.started = false;
    s.offers = {};
    s.lastPlays = Array(4).fill(null);
    s.trick = { leader: null, top: null };
    s.reading = undefined;
    if (!order.length) return this.lead(leader);
    s.lastFinished = order;
    const givers = order.slice(order[0] % 2 === order[1] % 2 ? 2 : 3);
    const refused =
      givers.flatMap((i) => this.hands[i]).filter((c) => c === "BJ").length ===
      2;
    s.tribute = { givers, refused, exchanges: [] };
    if (refused) return this.lead(order[0]);
    s.phase = "tribute";
    s.pending = givers.slice();
    s.turn = null;
  }
  private lead(seat: number) {
    const s = this.state;
    s.phase = "play";
    s.turn = seat;
    s.pending = [seat];
    s.trick = { leader: seat, top: null };
    s.reading = undefined;
    s.lastPlays = Array(4).fill(null);
  }
  // Validate the entire request before touching a hand or changing the turn.
  act(seat: number, message: unknown) {
    if (!message || typeof message !== "object" || !("type" in message))
      return "badMessage";
    const { type } = message;
    let cards: string[];
    if (type === "play" && "cards" in message && Array.isArray(message.cards))
      cards = message.cards;
    else if (type === "pass") cards = [];
    else if (
      (type === "tribute" || type === "returnTribute") &&
      "card" in message &&
      typeof message.card === "string"
    )
      cards = [message.card];
    else return "badMessage";
    const s = this.state,
      level = s.handLevel!;
    if (
      s.phase !== (type === "pass" ? "play" : type) ||
      !s.pending.includes(seat)
    )
      return "notYourTurn";
    const left = this.hands[seat].slice();
    for (const c of cards) {
      const index = left.indexOf(c);
      if (index < 0) return "badCards";
      left.splice(index, 1);
    }
    if (type === "tribute" || type === "returnTribute") {
      if (
        !allowed(this.hands[seat], level, type === "returnTribute").includes(
          cards[0],
        )
      )
        return "illegal";
      this.hands[seat] = left;
      this.exchange(seat, cards[0]);
      return;
    }
    if (type === "pass") {
      if (!s.trick.top) return "illegal";
      s.lastPlays[seat] = "pass";
      const owner = s.trick.top.seat;
      if (
        ++this.passes ===
        this.hands.filter((h, i) => i !== owner && h.length).length
      ) {
        return this.lead(this.hands[owner].length ? owner : (owner + 2) % 4);
      }
    } else {
      const reading = read(cards, level, s.reading);
      if (!reading) return "illegal";
      this.passes = 0;
      s.started = true;
      s.reading = reading;
      s.trick.top = { seat, cards };
      s.lastPlays[seat] = { cards };
      this.hands[seat] = left;
      if (!left.length) {
        s.finished.push(seat);
        if (s.finished.includes((seat + 2) % 4)) return this.finish(seat);
      }
    }
    do {
      seat = next(seat);
    } while (!this.hands[seat].length);
    s.turn = seat;
    s.pending = [seat];
  }
  private finish(last: number) {
    const s = this.state;
    for (let i = next(last); i !== last; i = next(i))
      if (!s.finished.includes(i)) s.finished.push(i);
    const first = s.finished[0],
      team = first % 2;
    this.levelTeam = team;
    const gain = 4 - s.finished.indexOf((first + 2) % 4);
    if (s.levels[team] === "A" && s.handLevel === "A" && gain >= 2)
      s.winner = team;
    s.levels[team] = ranks[Math.min(12, ranks.indexOf(s.levels[team]) + gain)];
    s.phase = s.winner === null ? "handOver" : "matchOver";
    s.turn = null;
    s.pending = [];
  }
  private exchange(seat: number, card: string) {
    const s = this.state,
      t = s.tribute!,
      order = s.lastFinished!;
    s.pending = s.pending.filter((i) => i !== seat);
    if (s.phase === "tribute") {
      s.offers[seat] = card;
      if (s.pending.length) return;
      const score = (i: number) => weight(s.offers[i], s.handLevel!);
      const sorted = t.givers.toSorted(
        (a, b) => score(b) - score(a) || (a === next(order[0]) ? -1 : 1),
      );
      t.exchanges = sorted.map((from, i) => {
        const to = order[i],
          card = s.offers[from];
        this.hands[to].push(card);
        return { from, to, card, returned: null };
      });
      s.phase = "returnTribute";
      s.pending = t.exchanges.map((e) => e.to);
    } else {
      const pair = t.exchanges.find((e) => e.to === seat)!;
      pair.returned = card;
      this.hands[pair.from].push(card);
      if (!s.pending.length) this.lead(t.exchanges[0].from);
    }
  }
}
