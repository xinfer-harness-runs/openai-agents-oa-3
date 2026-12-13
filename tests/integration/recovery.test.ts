import { test, expect } from "vitest";
import { table, start, connect, restart } from "../fixture";
test("restart preserves the committed move and seat credentials and resets the clock", async () => {
  const t = await table({ clockSeconds: 12 });
  await start(t.tableId);
  const c = connect(t.seatTokens[0]);
  const v = await c.get();
  c.send({ type: "play", cards: [v.hand[0]] });
  const moved = await c.get();
  expect(moved.turn).toBe(1);
  await restart();
  const resumed = await connect(t.seatTokens[0]).get();
  expect(resumed).toEqual({ ...moved, remainingMs: expect.any(Number) });
  expect(resumed.remainingMs).toBeGreaterThan(11000);
  const follower = connect(t.seatTokens[1]);
  await follower.get();
  follower.send({ type: "pass" });
  expect((await follower.get()).turn).toBe(2);
});
