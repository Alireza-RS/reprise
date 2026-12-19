// Runs on the audio thread. Collects the microphone's samples into blocks of
// 512 and hands each block to the page, with the audio-clock time at which
// the block ended. Plain JavaScript, because the browser loads this file as
// it is.
class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(512);
    this.filled = 0;
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) {
      let offset = 0;
      while (offset < channel.length) {
        const take = Math.min(channel.length - offset, this.block.length - this.filled);
        this.block.set(channel.subarray(offset, offset + take), this.filled);
        this.filled += take;
        offset += take;
        if (this.filled === this.block.length) {
          const out = this.block;
          // currentFrame counts samples since the context started; the block ends after this quantum's part.
          const endFrame = currentFrame + offset;
          this.port.postMessage({ samples: out, time: endFrame / sampleRate }, [out.buffer]);
          this.block = new Float32Array(512);
          this.filled = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('capture', CaptureProcessor);
