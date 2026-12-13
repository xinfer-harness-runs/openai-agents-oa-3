import { test, expect, vi, afterEach } from "vitest";
import { api, credentials, restart, mail } from "../fixture";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
test("20 concurrent registrations and logins, unique email and protected profiles", async () => {
  const people = Array.from({ length: 20 }, () => credentials());
  await api("signup", { ...people[0], password: "short" }, "", 400);
  const ids = await Promise.all(people.map((p) => api("signup", p, "", 201)));
  await api("signup", people[0], "", 409);
  const sessions = await Promise.all(people.map((p) => api("signin", p)));
  expect(sessions.map((s) => s.userId)).toEqual(ids.map((i) => i.userId));
  const { userId, token } = sessions[0];
  await api("users/" + userId, undefined, "", 401);
  expect(await api("users/" + userId, undefined, token)).toEqual({
    userId,
    rating: 1500,
    displayName: "Jo",
  });
  await api("practice", {}, "", 401);
  await api("password/forgot", people[0], "", 404);
}, 10000);
test("one-use codes, retry counts and token revocation survive restart", async () => {
  vi.stubEnv("EMAIL_PROVIDER", "test");
  const p = credentials(),
    { email } = p;
  const latest = async () =>
    (await mail(email)).at(-1).text.match(/\d{6}/g).join("");
  await api("signup", p, "", 201);
  await api("signin", p, "", 403);
  const first = await latest();
  for (let i = 0; i < 4; i++)
    await api("signup/confirm", { email, code: "wrong" }, "", 400);
  await restart();
  await api("signup/confirm", { email, code: "wrong" }, "", 400);
  await api("signup/confirm", { email, code: first }, "", 400);
  await api("signup", p, "", 201);
  const code = await latest();
  expect(code).toHaveLength(6);
  await api("signup/confirm", { email, code });
  await api("signup/confirm", { email, code }, "", 400);
  const session = await api("signin", p);
  await api("password/forgot", { email });
  const reset = { email, code: await latest(), password: "newpassword" };
  await restart();
  const path = "users/" + session.userId;
  await api(path, undefined, session.token);
  await api("password/reset", reset);
  await api(path, undefined, session.token, 401);
  await api("password/reset", reset, "", 400);
  await api("signin", p, "", 401);
  await api("signin", reset);
});
test("Turnstile is checked before validation", async () => {
  vi.stubEnv("TURNSTILE_SITE_KEY", "key").stubEnv(
    "TURNSTILE_SECRET_KEY",
    "secret",
  );
  const original = fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((url, o) =>
    String(url).startsWith("https://challenges.cloudflare.com/")
      ? Promise.resolve(
          Response.json({ success: String(o?.body).includes("response=pass") }),
        )
      : original(url, o),
  );
  await api("signup", {}, "", 403);
  await api("signin", { turnstileToken: "bad" }, "", 403);
  await api("signup", { ...credentials(), turnstileToken: "pass" }, "", 201);
});
