import { readFileSync, existsSync } from "node:fs";
import { freemem, totalmem, cpus, availableParallelism } from "node:os";
const root = "/sys/fs/cgroup/";
const read = (file: string) => readFileSync(root + file, "utf8").trim();
function sample() {
  const time = performance.now();
  if (process.env.CONTAINERIZED && existsSync(root + "cpu.max")) {
    const [quota, period] = read("cpu.max").split(" ").map(Number);
    const cores = quota / period || availableParallelism();
    const usage = Number(read("cpu.stat").match(/usage_usec (\d+)/)![1]);
    return {
      total: time * cores,
      used: usage / 1000,
      memory:
        Number(read("memory.current")) /
        (Number(read("memory.max")) || totalmem()),
      time,
    };
  }
  if (process.env.CONTAINERIZED && existsSync(root + "cpu/cpu.cfs_quota_us")) {
    const quota = Number(read("cpu/cpu.cfs_quota_us"));
    const cores =
      quota > 0
        ? quota / Number(read("cpu/cpu.cfs_period_us"))
        : availableParallelism();
    return {
      total: time * cores,
      used: Number(read("cpuacct/cpuacct.usage")) / 1e6,
      memory:
        Number(read("memory/memory.usage_in_bytes")) /
        Math.min(totalmem(), Number(read("memory/memory.limit_in_bytes"))),
      time,
    };
  }
  const times = cpus().map((c) => c.times);
  const used = times.reduce((s, t) => s + t.user + t.nice + t.sys + t.irq, 0);
  return {
    total: used + times.reduce((s, t) => s + t.idle, 0),
    used,
    memory: 1 - freemem() / totalmem(),
    time,
  };
}
export class Load {
  private history = [sample()];
  cpu = 0;
  memory = this.history[0].memory;
  update() {
    const now = sample();
    while (this.history.length > 1 && this.history[1].time <= now.time - 5000)
      this.history.shift();
    const first = this.history[0];
    this.history.push(now);
    this.cpu = Math.max(
      0,
      (now.used - first.used) / (now.total - first.total) || 0,
    );
    this.memory = now.memory;
  }
}
