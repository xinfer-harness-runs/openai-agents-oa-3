import { WebSocket } from "ws";
import type { Store } from "./store.js";

export class VoiceRelay {
  private rooms = new Map<string, Map<number, WebSocket>>();
  constructor(private store: Store) {}

  async join(socket: WebSocket, id: string, token: string) {
    const { rows } = await this.store.db.query(
      `select position - 1 as seat from rooms,
       jsonb_array_elements(seats) with ordinality as members(member,position)
       where id=$1 and voice and member->>'kind'='user' and member->>'token'=$2`,
      [id, token],
    );
    if (socket.readyState !== WebSocket.OPEN) return;
    if (!rows.length) return socket.close(4003);
    const seat = Number(rows[0].seat);
    const peers = this.rooms.get(id) ?? new Map<number, WebSocket>();
    this.rooms.set(id, peers);
    peers.get(seat)?.close(4001);
    peers.set(seat, socket);
    socket.on("close", () => {
      if (peers.get(seat) !== socket) return;
      peers.delete(seat);
      if (!peers.size) this.rooms.delete(id);
    });
    socket.on("message", (data, binary) => {
      if (
        !binary ||
        peers.get(seat) !== socket ||
        !Buffer.isBuffer(data) ||
        data.length > 400
      )
        return;
      const packet = Buffer.concat([Buffer.from([seat]), data]);
      for (const peer of peers.values()) {
        if (
          peer !== socket &&
          peer.readyState === WebSocket.OPEN &&
          peer.bufferedAmount < 1600
        )
          peer.send(packet);
      }
    });
    socket.send("ready");
  }
}
