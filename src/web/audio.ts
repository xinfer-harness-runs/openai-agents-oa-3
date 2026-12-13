const format = { codec: "opus", sampleRate: 48000, numberOfChannels: 1 };
const frameDuration = 60000; // microseconds

// One decoder and playback cursor per speaker so concurrent voices mix.
function speaker(ctx: AudioContext, gain: GainNode) {
  let next = 0;
  const decoder = new AudioDecoder({
    error: () => {},
    output(frame) {
      const buffer = ctx.createBuffer(
        1,
        frame.numberOfFrames,
        frame.sampleRate,
      );
      frame.copyTo(buffer.getChannelData(0), {
        planeIndex: 0,
        format: "f32-planar",
      });
      frame.close();
      if (ctx.state !== "running" || next > ctx.currentTime + 0.3) return;
      if (next < ctx.currentTime) next = ctx.currentTime + 0.075;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      source.start(next);
      next += buffer.duration;
    },
  });
  decoder.configure(format);
  return decoder;
}

export async function microphone() {
  const ctx = new AudioContext({ sampleRate: format.sampleRate });
  let stream: MediaStream | undefined;
  try {
    // Start both while the seating click still carries user activation.
    void ctx.resume();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
      },
    });
    await ctx.audioWorklet.addModule("/capture.js");
    return new Call(ctx, stream);
  } catch (error) {
    stream?.getTracks().forEach((t) => t.stop());
    void ctx.close();
    throw error;
  }
}

export class Call {
  private gain: GainNode;
  private socket?: WebSocket;
  private encoder: AudioEncoder;
  private speakers = new Map<number, AudioDecoder>();
  private capture: AudioWorkletNode;
  private retry?: number;
  private closed = false;
  private muted = false;
  private resume = () => {
    void this.ctx.resume();
  };

  constructor(
    private ctx: AudioContext,
    private stream: MediaStream,
  ) {
    this.gain = ctx.createGain();
    this.gain.connect(ctx.destination);
    this.encoder = new AudioEncoder({
      error: () => this.close(),
      output: (chunk) => {
        const socket = this.socket;
        if (
          this.muted ||
          !socket ||
          socket.readyState !== WebSocket.OPEN ||
          socket.bufferedAmount > 480 ||
          chunk.byteLength > 150
        )
          return;
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        socket.send(data);
      },
    });
    this.encoder.configure({
      ...format,
      bitrate: 16000,
      bitrateMode: "constant",
      opus: { frameDuration },
    });
    this.capture = new AudioWorkletNode(ctx, "capture", {
      numberOfOutputs: 0,
      channelCount: 1,
      channelCountMode: "explicit",
    });
    let timestamp = 0;
    this.capture.port.onmessage = ({
      data,
    }: MessageEvent<Float32Array<ArrayBuffer>>) => {
      if (this.muted || !this.socket || this.encoder.encodeQueueSize > 3)
        return;
      const frame = new AudioData({
        ...format,
        data,
        format: "f32",
        timestamp,
        numberOfFrames: data.length,
      });
      timestamp += frameDuration;
      this.encoder.encode(frame);
      frame.close();
    };
    ctx.createMediaStreamSource(stream).connect(this.capture);
    document.addEventListener("click", this.resume);
  }

  connect(id: string, token: string, delay = 400) {
    const url = new URL("/voice", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    url.search = new URLSearchParams({ id, token }).toString();
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.binaryType = "arraybuffer";
    socket.onmessage = ({ data }) => {
      if (typeof data === "string") {
        delay = 400;
        return;
      }
      const [seat] = new Uint8Array(data);
      let decoder = this.speakers.get(seat);
      if (!decoder || decoder.state === "closed") {
        decoder = speaker(this.ctx, this.gain);
        this.speakers.set(seat, decoder);
      }
      decoder.decode(
        new EncodedAudioChunk({
          type: "key",
          timestamp: Math.round(performance.now() * 1000),
          data: new Uint8Array(data, 1),
        }),
      );
    };
    socket.onclose = ({ code }) => {
      if (this.closed) return;
      if (code === 4001 || code === 4003) return this.close();
      this.retry = window.setTimeout(
        () => this.connect(id, token, Math.min(8000, delay * 2)),
        delay * (1 + Math.random()),
      );
    };
  }
  mute(value: boolean) {
    this.muted = value;
    for (const track of this.stream.getAudioTracks()) track.enabled = !value;
  }
  volume(value: number) {
    this.gain.gain.value = value / 100;
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    document.removeEventListener("click", this.resume);
    clearTimeout(this.retry);
    this.stream.getTracks().forEach((t) => t.stop());
    this.capture.port.close();
    this.socket?.close();
    if (this.encoder.state !== "closed") this.encoder.close();
    for (const decoder of this.speakers.values())
      if (decoder.state !== "closed") decoder.close();
    void this.ctx.close();
  }
}
