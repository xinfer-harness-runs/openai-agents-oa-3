import { chromium, type Page } from "playwright";
import { expect, test } from "vitest";
import { account, api, base } from "../fixture";

async function microphone(page: Page, token: string, frequency: number) {
  page.setDefaultTimeout(4000);
  await page.addInitScript(
    ({ token, frequency }) => {
      localStorage.token = token;
      const probe = ((window as any).probe = {
        denied: true,
        calls: 0,
        bytes: 0,
        tone: null as GainNode | null,
        outputs: [] as AnalyserNode[],
      });
      navigator.mediaDevices.getUserMedia = async () => {
        probe.calls++;
        if (probe.denied) throw new DOMException("Denied", "NotAllowedError");
        const ctx = new AudioContext();
        const tone = ctx.createOscillator(),
          mic = ctx.createMediaStreamDestination();
        tone.frequency.value = frequency;
        probe.tone = ctx.createGain();
        tone.connect(probe.tone).connect(mic);
        tone.start();
        return mic.stream;
      };
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function (data) {
        if (this.url.includes("/voice?"))
          probe.bytes += (data as ArrayBuffer).byteLength + 8;
        send.call(this, data);
      };
      // Tap the final speaker signal including the room gain.
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (
        dest: AudioNode,
        ...args: number[]
      ) {
        if (dest === this.context.destination) {
          const meter = this.context.createAnalyser();
          meter.smoothingTimeConstant = 0;
          connect.call(this, meter);
          probe.outputs.push(meter);
        }
        return Reflect.apply(connect, this, [dest, ...args]);
      } as typeof connect;
    },
    { token, frequency },
  );
  await page.goto(base);
}
const allow = (p: Page) =>
  p.evaluate(() => {
    (window as any).probe.denied = false;
  });
const bytes = (p: Page) => p.evaluate(() => (window as any).probe.bytes);
function level(p: Page, hz: number) {
  return p.evaluate(
    (hz) =>
      Math.max(
        -150,
        ...(window as any).probe.outputs.map((meter: AnalyserNode) => {
          const bins = new Float32Array(meter.frequencyBinCount);
          meter.getFloatFrequencyData(bins);
          return bins[
            Math.round((hz * meter.fftSize) / meter.context.sampleRate)
          ];
        }),
      ),
    hz,
  );
}
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
test("two microphones, refusal, live sound, silence, local gain and mute across start", async () => {
  const browser = await chromium.launch();
  try {
    const a = await browser.newPage(),
      b = await browser.newPage();
    const [host, guest] = await Promise.all([account("Jo"), account("Sam")]);
    await Promise.all([
      microphone(a, host.token, 440),
      microphone(b, guest.token, 880),
    ]);
    expect(
      await a.getByRole("checkbox", { name: "Room voice" }).isChecked(),
    ).toBe(true);
    const create = button(a, "Create private table");
    let created = 0;
    a.on("request", (r) => {
      if (r.url() === base + "/api/tables") created++;
    });
    await create.click();
    expect(await a.getByRole("alert").innerText()).toMatch(
      /^Room voice needs the microphone/,
    );
    expect(created).toBe(0);
    await allow(a);
    await create.click();
    await button(a, "Mute").waitFor();
    const path = new URL(a.url()).pathname;
    await api(path.slice(1) + "/invite", { email: guest.email }, host.token);
    await b.goto(base + path);
    await button(b, "中文").click();
    await button(b, "加入").click();
    expect(await b.getByRole("alert").innerText()).toMatch(
      /^房间语音需要麦克风/,
    );
    expect(
      (await api(path.slice(1), undefined, guest.token)).seatToken,
    ).toBeNull();
    await allow(b);
    await button(b, "加入").click();
    const mute = button(b, "静音"),
      volume = a.getByRole("slider", { name: "Room volume" });
    await mute.waitFor();
    expect(await volume.inputValue()).toBe("100");
    await expect.poll(() => level(b, 440)).toBeGreaterThan(-40);
    await expect.poll(() => level(a, 880)).toBeGreaterThan(-40);
    const start = await bytes(b);
    await b.waitForTimeout(1100);
    expect((await bytes(b)) - start).toBeGreaterThan(500);
    expect((await bytes(b)) - start).toBeLessThan(4400);
    await a.evaluate(() => {
      (window as any).probe.tone.gain.value = 0;
    });
    await expect.poll(() => level(b, 440)).toBeLessThan(-60);
    const silent = await bytes(a);
    expect(await level(b, 880)).toBeLessThan(-60); // Only the local mic is live.
    await a.waitForTimeout(450);
    expect(await bytes(a)).toBe(silent);
    await mute.click();
    await expect.poll(() => level(a, 880)).toBeLessThan(-60);
    await volume.fill("50");
    for (const i of [2, 3])
      await api(
        path.slice(1) + "/seats/" + i + "/ai",
        { kind: "bot" },
        host.token,
      );
    await button(a, "Start match").click();
    await Promise.all([a, b].map((p) => p.waitForURL("**/play/**")));
    expect(await mute.getAttribute("aria-pressed")).toBe("true");
    expect(await volume.inputValue()).toBe("50");
    expect(await level(a, 880)).toBeLessThan(-60);
    await mute.click();
    await expect.poll(() => level(a, 880)).toBeGreaterThan(-40);
    await volume.fill("0");
    await expect.poll(() => level(a, 880)).toBeLessThan(-60);
    await a.evaluate(() => {
      (window as any).probe.tone.gain.value = 1;
    });
    await expect.poll(() => level(b, 440)).toBeGreaterThan(-40);
  } finally {
    await browser.close();
  }
}, 30000);
