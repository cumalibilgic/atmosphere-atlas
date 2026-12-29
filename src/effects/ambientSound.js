/**
 * Optional ambient sound, synthesised with Web Audio (no audio files). Only ever started from a
 * click. Rain is band-passed noise, wind is low-passed noise with a slowly moving filter.
 */
export function createAmbientSound() {
  let ctx = null;
  let nodes = null;
  let volume = 0.35;
  let conditions = { rain: 0, wind: 0 };

  function noiseBuffer() {
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = 0.97 * last + 0.03 * (Math.random() * 2 - 1); // mix of white and brown noise
      data[i] = last * 2.2 + (Math.random() * 2 - 1) * 0.16;
    }
    return buffer;
  }

  function build() {
    const buffer = noiseBuffer();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const voice = (type, frequency, Q) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      Object.assign(filter, { type });
      filter.frequency.value = frequency;
      filter.Q.value = Q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(master);
      source.start(0, Math.random() * 3);
      return { filter, gain };
    };
    const rain = voice('bandpass', 2600, 0.5);
    const wind = voice('lowpass', 320, 1.4);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const depth = ctx.createGain();
    depth.gain.value = 130;
    lfo.connect(depth).connect(wind.filter.frequency);
    lfo.start();
    return { master, rain, wind };
  }

  function apply() {
    if (!nodes) return;
    const at = ctx.currentTime;
    nodes.master.gain.setTargetAtTime(volume * 0.9, at, 0.4);
    nodes.rain.gain.gain.setTargetAtTime(conditions.rain * 0.9, at, 1.2);
    nodes.wind.gain.gain.setTargetAtTime(conditions.wind, at, 1.2);
    nodes.wind.filter.frequency.setTargetAtTime(220 + conditions.wind * 420, at, 1.2);
  }

  return {
    supported: 'AudioContext' in globalThis,
    async start() {
      ctx ??= new AudioContext();
      nodes ??= build();
      await ctx.resume();
      apply();
    },
    stop() {
      if (!nodes) return;
      nodes.master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      setTimeout(() => ctx.suspend(), 700);
    },
    setVolume(v) {
      volume = v;
      apply();
    },
    set({ look, wind }) {
      const wet = look.kind === 'rain' || look.kind === 'storm';
      conditions = { rain: wet ? 0.25 + look.intensity * 0.65 : 0, wind: Math.min(1, 0.1 + (wind ?? 0) / 55) };
      apply();
    }
  };
}
