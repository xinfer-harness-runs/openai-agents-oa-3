import { test, expect, vi, afterEach } from "vitest";
import { Load } from "../../src/load";

const files = vi.hoisted(() => new Map<string, string>());
vi.mock("node:fs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs")>()),
  existsSync: (path: string) => files.has(path),
  readFileSync: (path: string) => files.get(path),
}));
afterEach(() => {
  files.clear();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
test.each([1, 2])(
  "cgroup v%i measures all processes over the last five seconds",
  (version) => {
    vi.stubEnv("CONTAINERIZED", "1");
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const set = (key: string, value: unknown) =>
      files.set("/sys/fs/cgroup/" + key, String(value));
    const sample = (millis: number) => {
      if (version === 2) {
        set("cpu.max", "50000 100000");
        set("cpu.stat", "usage_usec " + millis * 1000);
        set("memory.max", 100000000);
        set("memory.current", 84000000);
      } else {
        set("cpu/cpu.cfs_quota_us", 50000);
        set("cpu/cpu.cfs_period_us", 100000);
        set("cpuacct/cpuacct.usage", millis * 1000000);
        set("memory/memory.limit_in_bytes", 100000000);
        set("memory/memory.usage_in_bytes", 84000000);
      }
    };
    sample(0);
    const load = new Load();
    for (let i = 1; i <= 12; i++) {
      now = i * 500;
      sample(i <= 2 ? 0 : (i - 2) * 225);
      load.update();
    }
    expect(load.cpu).toBeCloseTo(0.9);
    expect(load.memory).toBeCloseTo(0.84);
  },
);
