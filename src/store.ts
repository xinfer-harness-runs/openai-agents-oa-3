import { Load } from "./load.js";
import { randomUUID } from "node:crypto";
import { hostname, networkInterfaces } from "node:os";
import pg from "pg";
import { Table, type Settings, type Snapshot } from "./table.js";

export class Busy extends Error {}
export class Store {
  readonly db: pg.Pool;
  private tables = new Map<string, Table>();

  constructor(
    url = process.env.DATABASE_URL,
    readonly load: Pick<Load, "cpu" | "memory" | "update"> = new Load(),
  ) {
    if (!url) throw Error("DATABASE_URL is required");
    this.db = new pg.Pool({ connectionString: url, max: 10 });
  }
  async transaction<T>(fn: (client: pg.PoolClient) => Promise<T>) {
    const client = await this.db.connect();
    const lost = () => {}; // A checked-out client can time out while this process is suspended.
    client.on("error", lost);
    try {
      await client.query(
        "begin; set local idle_in_transaction_session_timeout='3s'",
      );
      const result = await fn(client);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.off("error", lost);
      client.release();
    }
  }
  readonly copy = process.env.COPY_NAME || hostname();
  private timer?: NodeJS.Timeout;
  node: string = randomUUID();
  private last = performance.now();
  private stopped = false;
  onLoss = () => {};
  private address =
    (process.env.CONTAINERIZED
      ? Object.values(networkInterfaces())
          .flat()
          .find((a) => a?.family === "IPv4" && !a.internal)?.address
      : "127.0.0.1") +
    ":" +
    (process.env.PORT ?? 3000);
  get active() {
    return !this.stopped && performance.now() - this.last < 3500;
  }
  async health() {
    const count = await this.db.query(
      "select count(*) from placements where node=$1",
      [this.node],
    );
    return {
      ok: true,
      copy: this.copy,
      cpu: this.load.cpu,
      memory: this.load.memory,
      tables: Number(count.rows[0].count),
    };
  }
  async init() {
    await this.transaction(async (db) => {
      await db.query("select pg_advisory_xact_lock(982321)");
      if (
        (await db.query("select to_regclass('placements') as installed"))
          .rows[0].installed
      )
        return;
      await db.query(
        `create table if not exists test_mail(seq bigserial primary key,recipient text, message jsonb);create table if not exists games(id text primary key, snapshot jsonb not null);
 create table if not exists players(
 id text primary key,email text unique not null,password text not null,name text not null,
 confirmed boolean not null,rating integer not null default 1500,
 signup_code text,signup_until timestamptz,signup_tries integer default 0,
 reset_code text,reset_until timestamptz,reset_tries integer default 0);
 create table if not exists sessions(token text primary key,player text references players(id));
 create table if not exists rooms(id text primary key,creator text references players(id),seats jsonb not null,started boolean default false);
 alter table rooms add column if not exists voice boolean not null default false;
 create table if not exists invitations(seq bigserial primary key,room text references rooms(id),guest text references players(id),sent timestamptz);
 create unique index if not exists match_ids on games((snapshot->>'matchId'))`,
      );

      await db.query(`
      create table replicas(node text primary key, copy text,address text,cpu float,memory float,expires timestamptz);
      create table placements(id text primary key,node text);
      create index by_node on placements(node);
      create index seat_tokens on games using gin ((snapshot->'tokens'));
      insert into placements(id) select id from games union select id from rooms`);
    });
    await this.refresh();
    const tick = async () => {
      if (this.stopped) return;
      try {
        this.load.update();
        await this.refresh();
      } catch (err) {
        if (!this.stopped) console.error(err);
      }
      if (!this.stopped) this.timer = setTimeout(tick, 500);
    };
    this.timer = setTimeout(tick, 500);
  }
  // Never renew an expired identity. Pending writes retain the old identity.
  async refresh() {
    const start = performance.now();
    const beat = await this.db.query(
      `update replicas set expires=clock_timestamp()+interval '4 seconds',cpu=$2,memory=$3
      where node=$1 and expires>clock_timestamp()`,
      [this.node, this.load.cpu, this.load.memory],
    );
    if (this.stopped) return;
    if (!beat.rowCount || !this.active) {
      this.onLoss();
      for (const t of this.tables.values()) void t.stop();
      this.tables.clear();
      const previous = this.node;
      this.node = randomUUID();
      await this.transaction(async (db) => {
        await db.query(
          "delete from replicas where node=$1 or (address=$2 and copy=$3 and $4)",
          [previous, this.address, this.copy, !!process.env.PORT],
        );
        await db.query(
          "insert into replicas values($1,$2,$3,$4,$5,clock_timestamp()+interval '4 seconds')",
          [this.node, this.copy, this.address, this.load.cpu, this.load.memory],
        );
      });
    }
    this.last = start;
    // A placement is also the lock shared with the final rating transaction.
    await this.db.query(
      `update placements p set node=$1 where not exists
      (select 1 from replicas r where r.node=p.node and expires>clock_timestamp())`,
      [this.node],
    );
    await this.db.query(
      "delete from replicas where expires<=clock_timestamp()",
    );
    const { rows } = await this.db.query(
      `select snapshot from placements join games using(id)
      where node=$1 and not (id=any($2::text[]))`,
      [this.node, [...this.tables.keys()]],
    );
    for (const { snapshot } of rows) this.attach(snapshot);
  }
  async place(db: pg.PoolClient, id: string) {
    await db.query("select pg_advisory_xact_lock(982322)");
    const result = await db.query(
      `insert into placements(id,node)
      select $1,r.node from replicas r left join placements p using(node)
      where expires>clock_timestamp() and cpu<=0.8 and memory<=0.8
      group by r.node order by count(p.id),r.node limit 1 returning node`,
      [id],
    );
    if (!result.rowCount) throw new Busy("busy");
    return result.rows[0].node as string;
  }
  async owner(id: string) {
    return (
      await this.db.query(
        "select node,address,copy from placements join replicas using(node) where id=$1 and expires>clock_timestamp()",
        [id],
      )
    ).rows[0];
  }
  async seat(token: string) {
    return (
      await this.db.query(
        "select id from games where (snapshot->'tokens') ? $1",
        [token],
      )
    ).rows[0]?.id as string | undefined;
  }
  async local(id: string) {
    const existing = this.tables.get(id);
    if (existing) return existing;
    const node = this.node;
    const row = (
      await this.db.query(
        "select snapshot from games join placements using(id) where id=$1 and node=$2",
        [id, node],
      )
    ).rows[0];
    if (row && node === this.node) return this.attach(row.snapshot);
  }
  async match(matchId: string) {
    const snapshot: Snapshot = (
      await this.db.query(
        "select snapshot from games where snapshot->>'matchId'=$1",
        [matchId],
      )
    ).rows[0]?.snapshot;
    if (!snapshot) return;
    const seats = snapshot.settings.seats.map((s) =>
      typeof s === "string"
        ? { kind: s, userId: null }
        : { kind: "user", userId: s.userId },
    );
    const winner = snapshot.game.state.winner;
    return {
      matchId,
      tableId: snapshot.id,
      seats,
      winner,
      status: winner === null ? "playing" : "finished",
      rated: seats.every((s) => s.userId),
      ratingChanges: snapshot.ratingChanges ?? [],
    };
  }
  private async finish(
    db: pg.PoolClient,
    next: Snapshot,
    winner: number,
    ids: string[],
  ) {
    const { rows } = await db.query(
      "select id,rating from players where id=any($1) order by id for update",
      [ids],
    );
    const ratings = ids.map((id) => rows.find((r) => r.id === id)!.rating);
    const average = (team: number) => (ratings[team] + ratings[team + 2]) / 2;
    const expected =
      1 / (1 + 10 ** ((average(1 - winner) - average(winner)) / 400));
    const delta = Math.round(32 * (1 - expected));
    next.ratingChanges = ids.map((userId, i) => ({
      userId,
      before: ratings[i],
      after: ratings[i] + (i % 2 === winner ? delta : -delta),
    }));
    for (const change of next.ratingChanges)
      await db.query("update players set rating=$2 where id=$1", [
        change.userId,
        change.after,
      ]);
  }
  private attach(snapshot: Snapshot) {
    const existing = this.tables.get(snapshot.id);
    if (existing) return existing;
    const node = this.node;
    const table = new Table(snapshot, async (next) => {
      await this.transaction(async (db) => {
        const lock = await db.query(
          `select 1 from placements p join replicas r using(node)
          where p.id=$1 and p.node=$2 and expires>clock_timestamp() for share of p`,
          [next.id, node],
        );
        if (!lock.rowCount || !this.active || node !== this.node)
          throw Error("Ownership lost");
        const winner = next.game.state.winner;
        const ids = next.settings.seats.flatMap((s) =>
          typeof s === "string" ? [] : [s.userId],
        );
        if (winner !== null && ids.length === 4 && !next.ratingChanges)
          await this.finish(db, next, winner, ids);
        await db.query("update games set snapshot=$2 where id=$1", [
          next.id,
          next,
        ]);
      });
    });
    this.tables.set(table.id, table);
    if (this.active) table.resume();
    return table;
  }
  async create(settings: Settings, manual: boolean) {
    const s = Table.initial(settings, manual);
    const owner = await this.transaction(async (db) => {
      const node = await this.place(db, s.id);
      await db.query("insert into games values($1,$2)", [s.id, s]);
      return node;
    });
    if (owner === this.node) this.attach(s);
    return s;
  }
  async stop() {
    this.stopped = true;
    clearInterval(this.timer);
    await Promise.all([...this.tables.values()].map((t) => t.stop()));
    await this.db.query("delete from replicas where node=$1", [this.node]);
    await this.db.end();
  }
}
