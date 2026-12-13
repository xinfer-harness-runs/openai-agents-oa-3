import pg from "pg";
import { Table, type Settings, type Snapshot } from "./table.js";

export class Store {
  readonly db: pg.Pool;
  private tables = new Map<string, Table>();
  private seats = new Map<string, [Table, number]>();
  constructor(url = process.env.DATABASE_URL) {
    if (!url) throw Error("DATABASE_URL is required");
    this.db = new pg.Pool({ connectionString: url, max: 10 });
  }
  async transaction<T>(fn: (client: pg.PoolClient) => Promise<T>) {
    const client = await this.db.connect();
    try {
      await client.query("begin");
      const result = await fn(client);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async init() {
    await this.db.query(
      `create table if not exists games(id text primary key, snapshot jsonb not null);
 create table if not exists players(
 id text primary key,email text unique not null,password text not null,name text not null,
 confirmed boolean not null,rating integer not null default 1500,
 signup_code text,signup_until timestamptz,signup_tries integer default 0,
 reset_code text,reset_until timestamptz,reset_tries integer default 0);
 create table if not exists sessions(token text primary key,player text references players(id))`,
    );
    const { rows } = await this.db.query("select snapshot from games");
    for (const { snapshot } of rows) this.attach(snapshot);
  }
  private attach(snapshot: Snapshot) {
    const table = new Table(snapshot, async (next) => {
      await this.db.query("update games set snapshot=$2 where id=$1", [
        next.id,
        next,
      ]);
    });
    this.tables.set(table.id, table);
    table.tokens.forEach((token, i) => {
      if (token) this.seats.set(token, [table, i]);
    });
    table.resume();
    return table;
  }
  async create(settings: Settings, manual: boolean) {
    const s = Table.initial(settings, manual);
    await this.db.query("insert into games values($1,$2)", [s.id, s]);
    return this.attach(s);
  }
  get(id: string) {
    return this.tables.get(id);
  }
  findSeat(token: string) {
    return this.seats.get(token);
  }
  async stop() {
    await Promise.all([...this.tables.values()].map((t) => t.stop()));
    await this.db.end();
  }
}
