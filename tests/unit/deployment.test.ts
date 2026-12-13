import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
test("the default stack has two app replicas, private Postgres and a public proxy", () => {
  const { services, volumes } = parse(readFileSync("compose.yaml", "utf8"));
  expect(services.server.deploy.replicas).toBe(2);
  expect(services.server.environment.PORT).toBe("3000");
  expect(services.server.environment.DATABASE_URL).toContain("@db:5432/");
  expect(services.server.ports).toBeUndefined();
  expect(services.db.ports).toBeUndefined();
  expect(services.db.image).toMatch(/^postgres:16/);
  expect(Object.keys(volumes)).toContain(services.db.volumes[0].split(":")[0]);
  expect(services.proxy.ports[0]).toContain("8080:8080");
  expect(services.proxy.build).toEqual(services.server.build);
  expect(readFileSync("Dockerfile", "utf8")).toContain("pnpm build");
  expect(readFileSync("DEPLOY.md", "utf8")).toMatch(/HTTPS/);
});
