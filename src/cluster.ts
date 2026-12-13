import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, type AddressInfo } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { proxy } from "./proxy.js";

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = (probe.address() as AddressInfo).port;
  probe.close();
  return port;
}
const children: ReturnType<typeof spawn>[] = [];
const copies = [];
for (let i = 1; i <= 2; i++) {
  const port = await freePort();
  const child = spawn(process.execPath, ["dist/server.js"], {
    stdio: "inherit",
    env: { ...process.env, COPY_NAME: "local-" + i, PORT: String(port) },
  });
  children.push(child);
  copies.push({ pid: child.pid, base: "http://127.0.0.1:" + port });
}
const gateway = proxy(copies.map((c) => new URL(c.base).host));
function stop() {
  for (const child of children) child.kill("SIGTERM");
  gateway.server.close();
  setTimeout(() => process.exit(), 1500);
}
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
while ((await gateway.discover()) !== 2) {
  if (children.some((c) => c.exitCode !== null)) {
    stop();
    throw Error("Cluster startup failed");
  }
  await wait(100);
}
gateway.server.listen(Number(process.env.PORT ?? 3000));
await once(gateway.server, "listening");
void gateway.poll();
console.log(
  "READY " +
    JSON.stringify({
      copies,
      proxy:
        "http://127.0.0.1:" + (gateway.server.address() as AddressInfo).port,
    }),
);
