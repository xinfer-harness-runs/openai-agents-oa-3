// Runs on the audio thread. Keep silent frames off the main thread and network.
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  port: MessagePort;
}
declare function registerProcessor(
  name: string,
  ctor: typeof AudioWorkletProcessor,
): void;

class Capture extends AudioWorkletProcessor {
  private frame = new Float32Array(Math.round(sampleRate * 0.06));
  private offset = 0;
  private energy = 0;

  process(inputs: Float32Array[][]) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      this.frame[this.offset++] = sample;
      this.energy += sample * sample;
      if (this.offset === this.frame.length) {
        // RMS gate around -50 dBFS after browser noise suppression.
        if (this.energy > this.offset * 0.00001)
          this.port.postMessage(this.frame);
        this.offset = this.energy = 0;
      }
    }
    return true;
  }
}
registerProcessor("capture", Capture);
