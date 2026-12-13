import { test, expect, vi } from "vitest";
import { account, api, mail, restart, connect, start, table } from "../fixture";
import { deck } from "../../src/rules/cards";
test("private seats, invitations, creator permissions and unrated match", async () => {
  const [a, b, c] = await Promise.all(["Jo", "Sam", "Li"].map(account));
  const t = await api("tables", { private: true }, a.token, 201);
  const path = "tables/" + t.tableId + "/";
  await api(path + "join", {}, b.token, 403);
  await api(path + "invite", b, c.token, 403);
  await api(path + "invite", { email: "unknown@example.org" }, a.token, 404);
  await api(path + "invite", { email: b.email }, a.token);
  expect(await api("invitations", undefined, b.token)).toEqual([
    { tableId: t.tableId, creatorName: "Jo", creatorId: a.userId },
  ]);
  const joined = await api(path + "join", {}, b.token);
  expect(joined.seat).toBe(1);
  expect(await api(path + "join", {}, b.token)).toEqual(joined);
  await api(path + "start", {}, a.token, 409);
  await api(path + "seats/2/ai", { kind: "bot" }, b.token, 403);
  for (const i of [2, 3])
    await api(
      path + "seats/" + i + "/ai",
      { kind: i === 2 ? "bot" : "model" },
      a.token,
    );
  await api(path + "seats/2/ai", { kind: "bot" }, a.token, 409);
  const { matchId } = await api(path + "start", {}, a.token);
  expect(await api("invitations", undefined, b.token)).toEqual([]);
  expect((await connect(joined.seatToken).get()).hand).toHaveLength(27);
  expect(await api("matches/" + matchId, undefined, b.token)).toMatchObject({
    rated: false,
    status: "playing",
    winner: null,
    seats: [
      { userId: a.userId },
      { userId: b.userId },
      { kind: "bot" },
      { kind: "model" },
    ],
  });
});
test("rolling email limit survives restart and excludes refused invitations", async () => {
  const [a, b, c] = await Promise.all(["Alice", "Bo", "C"].map(account));
  const t = await api("tables", { private: true }, a.token, 201);
  const path = "tables/" + t.tableId + "/invite";
  vi.stubEnv("EMAIL_PROVIDER", "test");
  try {
    await Promise.all(
      Array.from({ length: 16 }, () => api(path, { email: b.email }, a.token)),
    );
    const messages = await mail(b.email);
    expect(messages).toHaveLength(16);
    expect(messages[0].text).toContain("Alice");
    expect(messages[0].text).toContain("/tables/" + t.tableId);
    await restart();
    await api(path, { email: c.email }, a.token, 429);
    expect(await mail(c.email)).toEqual([]);
    expect(await api("invitations", undefined, c.token)).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
  }
});
test("four account clients earn one rating change each at A", async () => {
  const players = await Promise.all(["A", "B", "C", "D"].map(account));
  const t = await table({
    seats: players.map(({ userId }) => ({ userId })),
    levels: ["A", "2"],
    deck: deck(),
  });
  await start(t.tableId);
  const clients = t.seatTokens.map(connect);
  for (let move = 0; move < 300; move++) {
    const states = await Promise.all(clients.map((c) => c.get()));
    const { phase, turn, trick } = states[0];
    if (phase === "matchOver") break;
    clients[turn].send(
      trick.top
        ? { type: "pass" }
        : { type: "play", cards: [states[turn].hand[0]] },
    );
  }
  const token = players[0].token;
  const match = await api("matches/" + t.matchId, undefined, token);
  expect(match).toMatchObject({ winner: 0, rated: true, status: "finished" });
  await restart();
  for (const [i, p] of players.entries()) {
    const after = i % 2 ? 1484 : 1516;
    expect(match.ratingChanges).toContainEqual({
      userId: p.userId,
      before: 1500,
      after,
    });
    expect((await api("users/" + p.userId, undefined, token)).rating).toBe(
      after,
    );
  }
});

test("private voice defaults on and each choice survives restart", async () => {
  const a = await account("Creator");
  const create = (options: object) =>
    api("tables", { private: true, ...options }, a.token, 201);
  const on = await create({});
  const off = await create({ roomVoice: false });
  await restart();
  for (const room of [on, off]) {
    expect(Object.keys(room).sort()).toEqual(["seat", "seatToken", "tableId"]);
    expect(
      (await api("tables/" + room.tableId, undefined, a.token)).roomVoice,
    ).toBe(room === on);
  }
});
