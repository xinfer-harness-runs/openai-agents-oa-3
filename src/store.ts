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
  async init() {
    await this.db.query(
      `create table if not exists games(id text primary key, snapshot jsonb not null)`,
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
