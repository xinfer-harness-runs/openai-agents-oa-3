import { test, expect } from "vitest";
import pg from "pg";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { WebSocket } from "ws";

test("pnpm cluster routes seats, avoids a busy copy and survives owner death", async () => {
  const url = new URL(process.env.DATABASE_URL!);
  const schema = "cluster_" + crypto.randomUUID().replaceAll("-", "");
  const db = new pg.Client({ connectionString: url.href });
  await db.connect();
  await db.query("create schema " + schema);
  await db.query("set search_path=" + schema);
  url.searchParams.set("options", "-c search_path=" + schema);
  const child = spawn("pnpm", ["start:cluster"], {
    detached: true,
    env: { ...process.env, PORT: "0", DATABASE_URL: url.href, TEST_MODE: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  const sockets: WebSocket[] = [];
  try {
    for (
      let i = 0;
      i < 150 && !output.includes("READY ") && child.exitCode === null;
      i++
    )
      await wait(60);
    expect(output).toContain("READY ");
    const { proxy, copies } = JSON.parse(
      output.split("READY ")[1].split("\n")[0],
    );
    const [a, b] = copies;
    const call = async (
      base: string,
      path: string,
      body?: object,
      token = "",
      status = 200,
    ) => {
      const r = await fetch(base + path, {
        method: body ? "POST" : "GET",
        body: JSON.stringify(body),
        headers: { authorization: "Bearer " + token },
      });
      expect(r.status, path).toBe(status);
      return r.json();
    };
    const players = [];
    for (const { base } of copies) {
      const data = {
        email: crypto.randomUUID() + "@example.org",
        displayName: "player",
        password: "password1",
      };
      await call(base, "/api/signup", data, "", 201);
      const user = await call(base, "/api/signin", data);
      await call(proxy, "/api/users/" + user.userId, undefined, user.token);
      players.push(user);
    }
    await db.query(`create function mark_busy() returns trigger language plpgsql as $$ begin new.cpu=1;return new;end $$;
create trigger simulate before update on replicas for each row when (new.copy='local-1') execute function mark_busy();
update replicas set cpu=1 where copy='local-1'`);
    const t = await call(
      a.base,
      "/test/tables",
      {
        seats: [...players.map(({ userId }) => ({ userId })), "open", "open"],
        firstLeader: 0,
      },
      "",
      201,
    );
    const path = "/test/tables/" + t.tableId;
    expect(await call(proxy, path)).toEqual({ copy: "local-2" });
    await call(a.base, path + "/start", {});
    function connect(base: string, seat: number, table = t) {
      const ws = new WebSocket(
        base.replace("http", "ws") + "/ws?token=" + table.seatTokens[seat],
      );
      sockets.push(ws);
      return ws;
    }
    const state = async (ws: WebSocket) =>
      JSON.parse((await once(ws, "message"))[0].toString());
    const lead = connect(a.base, 0),
      old = connect(b.base, 1);
    const [first] = await Promise.all([state(lead), state(old)]);
    const closed = once(old, "close");
    const other = connect(proxy, 1);
    await state(other);
    expect((await closed)[0]).toBe(4001);
    const before = Date.now();
    lead.send(JSON.stringify({ type: "play", cards: [first.hand[0]] }));
    const [moved, follower] = await Promise.all([state(lead), state(other)]);
    expect(follower.turn).toBe(1);
    expect(Date.now() - before).toBeLessThan(1000);
    // Force a probe through an endpoint that has just stopped answering.
    const stale = once(other, "close");
    const late: unknown[] = [];
    other.on("message", (m) => late.push(m));
    process.kill(b.pid, "SIGSTOP");
    other.send(JSON.stringify({ type: "pass" }));
    const probe = await fetch(proxy + "/health?copy=local-2", {
      signal: AbortSignal.timeout(2200),
    });
    expect((await probe.json()).copy).toBe("local-1");
    await expect
      .poll(
        async () => (await fetch(a.base + path).then((r) => r.json())).copy,
        { timeout: 10000 },
      )
      .toBe("local-1");
    process.kill(b.pid, "SIGCONT");
    await stale;
    expect(late).toEqual([]);
    expect((await state(connect(a.base, 1))).turn).toBe(1);
    await expect
      .poll(
        async () =>
          await fetch(b.base + "/health")
            .then((r) => r.ok)
            .catch(() => false),
        { timeout: 5000 },
      )
      .toBe(true);
    const next = await call(
      proxy,
      "/test/tables",
      { seats: Array(4).fill("open"), firstLeader: 0 },
      "",
      201,
    );
    const nextPath = "/test/tables/" + next.tableId;
    await call(proxy, nextPath + "/start", {});
    const playing = connect(proxy, 0, next);
    const deal = await state(playing);
    playing.send(JSON.stringify({ type: "play", cards: [deal.hand[0]] }));
    const played = await state(playing);
    process.kill(b.pid, "SIGKILL");
    const killed = Date.now();
    // The reconnect can arrive before the failed owner's lease has expired.
    const early = await state(connect(proxy, 1, next));
    expect(early.turn).toBe(1);
    await expect
      .poll(
        async () =>
          (
            await fetch(proxy + nextPath)
              .then((r) => r.json())
              .catch(() => ({}))
          ).copy,
        { timeout: 12000, interval: 100 },
      )
      .toBe("local-1");
    const restored = await state(connect(proxy, 0, next));
    expect(restored).toMatchObject({ turn: 1, hand: played.hand });
    expect(restored.remainingMs).toBeGreaterThan(28000);
    expect(Date.now() - killed).toBeLessThan(15000);
    expect(
      (
        await call(
          proxy,
          "/test/tables",
          { seats: Array(4).fill("open") },
          "",
          503,
        )
      ).error,
    ).toBe("busy");
  } finally {
    for (const s of sockets) s.terminate();
    try {
      process.kill(-child.pid!, "SIGKILL");
    } catch {}
    await db.query("drop schema " + schema + " cascade");
    await db.end();
  }
}, 30000);
