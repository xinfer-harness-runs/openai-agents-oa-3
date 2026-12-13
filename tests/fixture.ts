import { afterAll, beforeAll } from "vitest";
import { createApp } from "../src/app";
import { once } from "node:events";
export let base: string;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  app = createApp(true, "OA-2");
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  base = "http://127.0.0.1:" + app.address().port;
});
afterAll(() => app?.close());
export async function post(path: string, data = {}) {
  const res = await fetch(base + path, {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}
export const table = (options = {}) =>
  post("/test/tables", {
    seats: Array(4).fill("open"),
    firstLeader: 0,
    ...options,
  });
export const start = (id: string) => post("/test/tables/" + id + "/start");
