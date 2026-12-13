import { resolve4 } from "node:dns/promises";
import { createServer, request } from "node:http";
import { tunnel } from "./tunnel.js";

export function proxy(local?: string[]) {
  let live = new Map<string, string>();
  let cursor = 0;
  async function discover() {
    const candidates =
      local ?? (await resolve4("server")).map((ip) => ip + ":3000");
    const next = new Map<string, string>();
    await Promise.all(
      candidates.map(async (address) => {
        try {
          const response = await fetch("http://" + address + "/health", {
            signal: AbortSignal.timeout(850),
          });
          const data = await response.json();
          if (response.ok && data.ok) next.set(data.copy, address);
        } catch {}
      }),
    );
    live = next;
    return live.size;
  }
  function pick(path: string) {
    const hint = new URL(path, "http://localhost").searchParams.get("copy");
    return (hint && live.get(hint)) || [...live.values()][cursor++ % live.size];
  }
  const server = createServer(async (req, res) => {
    const address = pick(req.url!);
    if (!address) {
      res.writeHead(503);
      res.end();
      return;
    }
    const chunks: Buffer[] = [];
    try {
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 131072) {
          res.writeHead(413);
          res.end();
          return;
        }
        chunks.push(chunk);
      }
    } catch {
      return res.destroy();
    }
    const send = (target: string, retry: boolean) => {
      const upstream = request(
        "http://" + target,
        { method: req.method, path: req.url, headers: req.headers },
        (incoming) => {
          if (
            retry &&
            incoming.statusCode === 503 &&
            incoming.headers["x-draining"] === "1"
          ) {
            incoming.resume();
            return fallback();
          }
          res.writeHead(incoming.statusCode!, incoming.headers);
          incoming.on("error", () => res.destroy());
          incoming.pipe(res);
        },
      );
      function fallback() {
        const other = [...live.values()].find((v) => v !== target);
        if (other && retry) return send(other, false);
        res.writeHead(503);
        res.end();
      }
      upstream.on("error", (err: NodeJS.ErrnoException) => {
        if (res.headersSent) return res.destroy();
        if (err.code === "ECONNREFUSED" || req.method === "GET")
          return fallback();
        res.destroy();
      });
      upstream.setTimeout(req.method === "GET" ? 1000 : 30000, () =>
        upstream.destroy(Error("Upstream timeout")),
      );
      upstream.end(Buffer.concat(chunks));
    };
    send(address, true);
  });
  server.on("upgrade", (req, socket, head) => {
    socket.on("error", () => socket.destroy());
    const deadline = performance.now() + 7000;
    function attempt() {
      if (socket.destroyed) return;
      if (performance.now() > deadline) return socket.destroy();
      const address = pick(req.url!);
      const retry = () => setTimeout(attempt, 350 + Math.random() * 300);
      if (!address) return retry();
      tunnel(req, socket, head, address, retry);
    }
    attempt();
  });
  let closed = false;
  let timer: NodeJS.Timeout;
  async function poll() {
    try {
      await discover();
    } catch {
      live.clear();
    }
    if (!closed) timer = setTimeout(poll, 350);
  }
  server.on("close", () => {
    closed = true;
    clearTimeout(timer);
  });
  return { server, discover, poll };
}
