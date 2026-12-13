import { test, expect } from "vitest";
import { Store } from "../../src/store";
import { Accounts } from "../../src/accounts";
import pg from "pg";
test("simultaneous startup and shared test mailbox", async () => {
  const url = new URL(process.env.DATABASE_URL!);
  const schema = "shared_" + crypto.randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString: url.href });
  await admin.connect();
  await admin.query("create schema " + schema);
  url.searchParams.set("options", "-c search_path=" + schema);
  const copies = [new Store(url.href), new Store(url.href)];
  const old = process.env.EMAIL_PROVIDER;
  try {
    process.env.EMAIL_PROVIDER = "test";
    await Promise.all(copies.map((s) => s.init()));
    await new Accounts(copies[0]).send("x", "subject", "hello");
    expect(await new Accounts(copies[1]).mail("x")).toEqual([
      { to: "x", subject: "subject", text: "hello" },
    ]);
  } finally {
    if (old === undefined) delete process.env.EMAIL_PROVIDER;
    else process.env.EMAIL_PROVIDER = old;
    await Promise.all(copies.map((s) => s.stop()));
    await admin.query("drop schema " + schema + " cascade");
    await admin.end();
  }
});

test("fewest tables first, exclude busy nodes, take over with a fresh turn and fence stale saves", async () => {
  const url = new URL(process.env.DATABASE_URL!);
  const schema = "leases_" + crypto.randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString: url.href });
  await admin.connect();
  await admin.query("create schema " + schema);
  url.searchParams.set("options", "-c search_path=" + schema);
  const sensor = () => ({ cpu: 0.8, memory: 0.8, update() {} });
  const a = new Store(url.href, sensor()),
    b = new Store(url.href, sensor());
  try {
    await Promise.all([a.init(), b.init()]);
    const settings = {
      seats: Array(4).fill("open"),
      firstLeader: 0,
      clockSeconds: 30,
    };
    expect(await a.health()).toMatchObject({ cpu: 0.8, memory: 0.8 });
    const tables = await Promise.all(
      Array.from({ length: 8 }, () => a.create(settings, true)),
    );
    expect((await a.health()).tables).toBe(4);
    expect((await b.health()).tables).toBe(4);
    const owner = await a.owner(tables[0].id);
    const first = owner.node === a.node ? a : b;
    const second = first === a ? b : a;
    const game = await first.local(tables[0].id);
    await game.start();
    const card = game.view(0).hand[0];
    first.load.cpu = 0.801;
    await first.refresh();
    const extra = await a.create(settings, true);
    expect((await b.owner(extra.id)).node).toBe(second.node);
    second.load.memory = 0.801;
    await second.refresh();
    await expect(a.create(settings, true)).rejects.toThrow(/busy/);
    await a.db.query("update replicas set expires=now() where node=$1", [
      first.node,
    ]);
    await second.refresh();
    const restored = await second.local(game.id);
    expect(restored.view(0).remainingMs).toBeGreaterThan(29000);
    await expect(
      game.receive(0, { type: "play", cards: [card] }),
    ).rejects.toThrow();
    expect((await a.match(game.matchId)).status).toBe("playing");
    expect(restored.view(0).hand).toHaveLength(27);
  } finally {
    await Promise.all([a.stop(), b.stop()]);
    await admin.query("drop schema " + schema + " cascade");
    await admin.end();
  }
});
