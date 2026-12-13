import { test, expect } from "vitest";
import { Store } from "../../src/store";
import { Accounts } from "../../src/accounts";
import pg from "pg";
test("simultaneous startup and shared test mailbox", async () => {
  const url = new URL(process.env.DATABASE_URL!);
  const schema = "shared_" + crypto.randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString: url.href });
  await admin.connect();
  await admin.query("create schema " + schema);
  url.searchParams.set("options", "-c search_path=" + schema);
  const copies = [new Store(url.href), new Store(url.href)];
  const old = process.env.EMAIL_PROVIDER;
  try {
    process.env.EMAIL_PROVIDER = "test";
    await Promise.all(copies.map((s) => s.init()));
    await new Accounts(copies[0]).send("x", "subject", "hello");
    expect(await new Accounts(copies[1]).mail("x")).toEqual([
      { to: "x", subject: "subject", text: "hello" },
    ]);
  } finally {
    if (old === undefined) delete process.env.EMAIL_PROVIDER;
    else process.env.EMAIL_PROVIDER = old;
    await Promise.all(copies.map((s) => s.stop()));
    await admin.query("drop schema " + schema + " cascade");
    await admin.end();
  }
});
