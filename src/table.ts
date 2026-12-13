import { randomInt, randomUUID } from "node:crypto";
import { Game, allowed, type State } from "./rules/game.js";
import { deck, hint } from "./rules/cards.js";

interface Settings {
  seats: string[];
  levels?: string[];
  levelTeam?: number;
  firstLeader?: number;
  clockSeconds?: number;
  botDelayMs?: number;
  deck?: string[];
  displayName?: string;
}
type Timeout = { seat: number; action: string };
export interface View extends State {
  type: "state";
  tableId: string;
  matchId: string;
  seat: number;
  hand: string[];
  cardsLeft: number[];
  timeout: Timeout | null;
  remainingMs: number;
  clockSeconds: number;
  eligible: string[];
  displayName?: string;
}
function shuffle() {
  const cards = deck();
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
export class Table {
  readonly id = randomUUID();
  readonly matchId = randomUUID();
  readonly tokens: (string | null)[];
  readonly listeners = new Map<number, (state: View) => void>();
  private game: Game;
  private timeout: Timeout | null = null;
  private timers = new Map<number, NodeJS.Timeout>();
  private deadline = 0;
  private clock: number;
  nextDeck?: string[];
  constructor(
    private settings: Settings,
    readonly manual: boolean,
  ) {
    this.tokens = settings.seats.map((kind) =>
      kind === "bot" ? null : randomUUID(),
    );
    this.game = new Game(settings.levels, settings.levelTeam);
    this.clock = settings.clockSeconds ?? 30;
    this.nextDeck = settings.deck;
  }
  start() {
    if (!["waiting", "handOver"].includes(this.game.state.phase)) return false;
    this.game.start(
      this.nextDeck ?? shuffle(),
      this.settings.firstLeader ?? randomInt(4),
    );
    this.nextDeck = undefined;
    this.changed(null);
    return true;
  }
  view(seat: number): View {
    const s = this.game.state,
      hand = this.game.hands[seat];
    const giving = s.phase === "tribute" || s.phase === "returnTribute";
    return {
      ...s,
      type: "state",
      tableId: this.id,
      matchId: this.matchId,
      seat,
      hand,
      cardsLeft: this.game.hands.map((h) => h.length),
      timeout: this.timeout,
      clockSeconds: this.clock,
      remainingMs: Math.max(0, this.deadline - Date.now()),
      eligible:
        giving && s.pending.includes(seat)
          ? allowed(hand, s.handLevel!, s.phase === "returnTribute")
          : [],
      displayName: this.settings.displayName,
    };
  }
  receive(seat: number, action: unknown, timeout: Timeout | null = null) {
    const before = this.game.state.phase;
    const code = this.game.act(seat, action);
    if (code) return code;
    const sameExchange =
      (before === "tribute" || before === "returnTribute") &&
      before === this.game.state.phase;
    if (sameExchange) {
      clearTimeout(this.timers.get(seat));
      this.timers.delete(seat);
    }
    this.changed(timeout, sameExchange);
  }
  stop() {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
  private changed(timeout: Timeout | null, continueClock = false) {
    this.timeout = timeout;
    const s = this.game.state;
    if (!continueClock) {
      this.stop();
      this.deadline = s.pending.length ? Date.now() + 1000 * this.clock : 0;
    }
    for (const [seat, send] of this.listeners) send(this.view(seat));
    if (s.phase === "handOver" && !this.manual)
      this.timers.set(
        -1,
        setTimeout(() => this.start(), 5000),
      );
    for (const seat of s.pending) {
      if (this.timers.has(seat)) continue;
      const bot = !this.tokens[seat];
      const delay = bot
        ? Math.min(this.settings.botDelayMs ?? 800, this.clock * 1000)
        : this.clock * 1000;
      this.timers.set(
        seat,
        setTimeout(() => this.automate(this.view(seat), bot), delay),
      );
    }
  }
  // Automated seats see the same projection as connected players and submit
  // messages to the same validator. A waiting leader has no synthetic play.
  private automate(v: View, bot: boolean) {
    const { seat, phase } = v;
    if (phase === "play" && !bot && !v.trick.top) {
      this.timeout = { seat, action: "wait" };
      for (const [i, send] of this.listeners) send(this.view(i));
      return;
    }
    const cards =
      bot && phase === "play" ? hint(v.hand, v.handLevel!, v.reading) : [];
    const action =
      phase === "play"
        ? cards.length
          ? { type: "play", cards }
          : { type: "pass" }
        : { type: phase, card: v.eligible[0] };
    this.receive(seat, action, bot ? null : { seat, action: action.type });
  }
}
export interface Store {
  add(t: Table): void;
  get(id: string): Table | undefined;
  findSeat(token: string): [Table, number] | undefined;
  stop(): void;
}
export class MemoryStore implements Store {
  private tables = new Map<string, Table>();
  private seats = new Map<string, [Table, number]>();
  add(t: Table) {
    this.tables.set(t.id, t);
    t.tokens.forEach((token, i) => {
      if (token) this.seats.set(token, [t, i]);
    });
  }
  get(id: string) {
    return this.tables.get(id);
  }
  findSeat(token: string) {
    return this.seats.get(token);
  }
  stop() {
    for (const t of this.tables.values()) t.stop();
  }
}
