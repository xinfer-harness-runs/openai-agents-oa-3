import { setCapacity } from "../capacity";
import { test, expect } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import pg from "pg";
import { WebSocket } from "ws";
test("SIGKILL restores a committed hand and SIGTERM exposes unhealthy status before exit", async () => {
  const url = new URL(process.env.DATABASE_URL!);
  const schema = "restart_" + crypto.randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString: url.href });
  await admin.connect();
  await admin.query("create schema " + schema);
  url.searchParams.set("options", "-c search_path=" + schema);
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  probe.close();
  const base = "http://127.0.0.1:" + port;
  let child: ChildProcess;
  async function launch() {
    child = spawn(process.execPath, ["dist/server.js"], {
      env: {
        ...process.env,
        DATABASE_URL: url.href,
        PORT: String(port),
        TEST_MODE: "1",
      },
      stdio: "inherit",
    });
    for (let i = 0; i < 100; i++) {
      if (
        await fetch(base + "/health")
          .then((r) => r.ok)
          .catch(() => false)
      )
        return;
      await wait(40);
    }
    throw Error("process did not start");
  }
  const state = async (ws: WebSocket) =>
    JSON.parse((await once(ws, "message"))[0].toString());
  try {
    await launch();
    await admin.query("set search_path=" + schema);
    await setCapacity(admin);
    const table = await (
      await fetch(base + "/test/tables", {
        method: "POST",
        body: JSON.stringify({ seats: Array(4).fill("open"), firstLeader: 0 }),
      })
    ).json();
    await fetch(base + "/test/tables/" + table.tableId + "/start", {
      method: "POST",
    });
    const seat = () =>
      new WebSocket(
        "ws://127.0.0.1:" + port + "/ws?token=" + table.seatTokens[0],
      );
    const player = seat();
    const initial = await state(player);
    player.send(JSON.stringify({ type: "play", cards: [initial.hand[0]] }));
    const moved = await state(player);
    const killed = once(child, "exit");
    child.kill("SIGKILL");
    await killed;
    await launch();
    expect(await state(seat())).toMatchObject({ hand: moved.hand, turn: 1 });
    const exited = once(child, "exit");
    child.kill("SIGTERM");
    await wait(80);
    expect(
      await fetch(base + "/health")
        .then((r) => r.status)
        .catch(() => 0),
    ).toBe(503);
    expect((await exited)[0]).toBe(0);
  } finally {
    child?.kill("SIGKILL");
    await admin.query("drop schema " + schema + " cascade");
    await admin.end();
  }
}, 15000);
