import { once } from "node:events";
import { WebSocket } from "ws";
import { expect, test } from "vitest";
import { account, api, base } from "../fixture";

test("voice relays binary only to other seats in the same enabled room", async () => {
  const host = await account("Host"),
    guest = await account("Guest");
  const create = (roomVoice = true) =>
    api("tables", { private: true, roomVoice }, host.token, 201);
  const room = await create(),
    other = await create(),
    off = await create(false);
  const path = "tables/" + room.tableId;
  await api(path + "/invite", { email: guest.email }, host.token);
  const joined = await api(path + "/join", {}, guest.token);
  const sockets: WebSocket[] = [];
  function open({ tableId, seatToken }: typeof room) {
    const socket = new WebSocket(
      base.replace("http", "ws") +
        "/voice?id=" +
        tableId +
        "&token=" +
        seatToken,
    );
    sockets.push(socket);
    return socket;
  }
  try {
    for (const denied of [off, { ...room, seatToken: other.seatToken }]) {
      expect((await once(open(denied), "close"))[0]).toBe(4003);
    }
    const a = open(room),
      b = open({ ...room, ...joined }),
      c = open(other);
    await Promise.all([a, b, c].map((s) => once(s, "message")));
    const received: number[][] = [];
    for (const s of [a, b, c])
      s.on("message", (data) => received.push([...(data as Buffer)]));
    a.send("text");
    a.send(Buffer.from([7, 8]));
    await once(b, "message");
    b.send(Buffer.from([9]));
    await once(a, "message");
    expect(received).toEqual([
      [0, 7, 8],
      [1, 9],
    ]);
  } finally {
    sockets.forEach((s) => s.close());
  }
});
