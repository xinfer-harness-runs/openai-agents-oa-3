import { request, type IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

// Keep the original WebSocket handshake and frames, including ping and close codes.
export function tunnel(
  req: IncomingMessage,
  client: Duplex,
  head: Buffer,
  address: string,
) {
  const upstream = request("http://" + address, {
    path: req.url,
    headers: req.headers,
    agent: false,
  });
  client.on("error", () => client.destroy());
  client.on("close", () => upstream.destroy());
  upstream.on("error", () => client.destroy());
  upstream.on("response", (res) => {
    res.destroy();
    client.destroy();
  });
  upstream.setTimeout(2500, () => upstream.destroy());
  upstream.on("upgrade", (res, peer, extra) => {
    peer.setTimeout(0);
    peer.on("error", () => peer.destroy());
    peer.on("close", () => client.destroy());
    client.on("close", () => peer.destroy());
    if (client.destroyed) return peer.destroy();
    client.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
        Object.entries(res.headers)
          .map(([k, v]) => k + ": " + v + "\r\n")
          .join("") +
        "\r\n",
    );
    if (head.length) peer.write(head);
    if (extra.length) client.write(extra);
    client.pipe(peer).pipe(client);
  });
  upstream.end();
}
