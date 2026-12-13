import { test, expect, vi } from "vitest";
import { Table } from "../../src/table";
import { deck } from "../../src/rules/cards";

test("a model delayed beyond the clock cannot act if the timer fires a millisecond early", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const time = vi.spyOn(Date, "now").mockReturnValue(1000);
  const table = new Table(
    Table.initial(
      {
        seats: ["open", "model", "open", "open"],
        deck: deck(),
        firstLeader: 0,
        aiModel: "fake",
        clockSeconds: 0.1,
        botDelayMs: 200,
      },
      true,
    ),
    async () => {},
  );
  try {
    await table.start();
    const hand = table.view(0).hand;
    await table.receive(0, {
      type: "play",
      cards: [hand.find((c) => c.startsWith("3"))!],
    });
    time.mockReturnValue(1099);
    await vi.advanceTimersByTimeAsync(100);
    expect(table.view(0)).toMatchObject({
      turn: 2,
      timeout: { seat: 1, action: "pass" },
    });
  } finally {
    await table.stop();
    time.mockRestore();
    vi.useRealTimers();
  }
});
