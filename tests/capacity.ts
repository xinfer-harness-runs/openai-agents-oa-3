import type pg from "pg";

// Child servers sample the real host. In this suite's private schema, give the
// placement query a repeatable load for both registrations and heartbeats.
export async function setCapacity(db: pg.Client, busyCopy = "") {
  await db.query(`
    create function fixture_load() returns trigger language plpgsql as $$
    begin
      new.cpu := case when new.copy = TG_ARGV[0] then 0.9 else 0.2 end;
      new.memory := 0.3;
      return new;
    end $$;
  `);
  const { rows } = await db.query("select quote_literal($1::text) as name", [
    busyCopy,
  ]);
  await db.query(`
    create trigger fixture_load before insert or update on replicas
    for each row execute function fixture_load(${rows[0].name});
    update replicas set cpu=cpu;
  `);
}
