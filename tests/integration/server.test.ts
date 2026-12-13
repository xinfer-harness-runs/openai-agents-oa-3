import { expect, test, afterEach } from "vitest";
import { base, post, table, start } from "../fixture";
import { WebSocket } from "ws";
import { once } from "node:events";
import { deck, hint } from "../../src/rules/cards";
const clients: WebSocket[] = [];
afterEach(() => clients.splice(0).forEach((c) => c.close()));
function connect(token: string) {
  const socket = new WebSocket(
    base.replace("http", "ws") + "/ws?token=" + token,
  );
  clients.push(socket);
  const events: any[] = [];
  let notify: () => void;
  socket.on("message", (m) => {
    events.push(JSON.parse(m.toString()));
    notify?.();
  });
  return {
    socket,
    send: (data: any) =>
      socket.send(typeof data === "string" ? data : JSON.stringify(data)),
    async get() {
      if (!events.length) await new Promise<void>((r) => (notify = r));
      return events.shift();
    },
  };
}
test("health, independent tables, seat privacy, ordered errors and reconnect", async () => {
  expect(await (await fetch(base + "/health")).json()).toEqual({ ok: true });
  await once(connect("unknown").socket, "close");
  const [a, b] = await Promise.all([table({ deck: deck() }), table()]);
  const x = connect(a.seatTokens[0]),
    y = connect(a.seatTokens[1]),
    z = connect(b.seatTokens[0]);
  for (const c of [x, y, z]) expect((await c.get()).phase).toBe("waiting");
  await Promise.all([start(a.tableId), start(b.tableId)]);
  expect((await x.get()).hand[0]).toBe("2S");
  expect((await y.get()).hand[0]).toBe("2H");
  expect((await z.get()).tableId).toBe(b.tableId);
  for (const [client, msg, code] of [
    [y, "{", "badMessage"],
    [y, { type: "play" }, "badMessage"],
    [y, { type: "play", cards: ["X"] }, "notYourTurn"],
    [x, { type: "play", cards: ["2S", "2S", "2S"] }, "badCards"],
    [x, { type: "pass" }, "illegal"],
  ]) {
    client.send(msg);
    expect((await client.get()).code).toBe(code);
  }
  x.send({ type: "play", cards: ["2S"] });
  expect((await y.get()).turn).toBe(1);
  x.socket.close();
  expect((await connect(a.seatTokens[0]).get()).hand).toHaveLength(26);
  expect((await connect(b.seatTokens[0]).get()).turn).toBe(0);
});
test("leader waits, then follower passes automatically", async () => {
  const a = await table({ clockSeconds: 0.12 });
  await start(a.tableId);
  const c = connect(a.seatTokens[0]);
  const s = await c.get();
  expect((await c.get()).timeout).toEqual({ seat: 0, action: "wait" });
  c.send({ type: "play", cards: [s.hand[0]] });
  expect((await c.get()).timeout).toBeNull();
  expect((await c.get()).timeout).toEqual({ seat: 1, action: "pass" });
});
test("play alongside three bots until a match finishes", async () => {
  const a = await table({
    seats: ["open", "bot", "bot", "bot"],
    botDelayMs: 0,
    levels: ["A", "A"],
  });
  const c = connect(a.seatTokens[0]);
  await start(a.tableId);
  for (let step = 0; step < 5000; step++) {
    const s = await c.get();
    expect(s.type).toBe("state");
    if (s.phase === "matchOver") {
      expect(s.finished).toHaveLength(4);
      return;
    }
    if (s.phase === "handOver") await start(a.tableId);
    if (!s.pending.includes(0)) continue;
    if (s.phase === "play") {
      const cards = hint(s.hand, s.handLevel, s.reading);
      c.send(cards.length ? { type: "play", cards } : { type: "pass" });
    } else c.send({ type: s.phase, card: s.eligible[0] });
  }
  throw Error("match stalled");
}, 20000);
