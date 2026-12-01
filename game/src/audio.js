// Synthesised sound effects, all WebAudio, no audio files and no network.
// Every call is a no-op until the player first interacts (browsers block
// audio before a gesture) and whenever sound is muted with M.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let ambient = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (!ctx || muted || !master) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, gain, cutoff) {
    const ctx = ensure();
    if (!ctx || muted || !master) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  return {
    /** Call from the first user gesture so later sounds are allowed. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    swing() {
      noise(0.12, 0.25, 2400);
    },
    chop() {
      noise(0.09, 0.5, 900);
      tone(150, 0.1, 'triangle', 0.35, 70);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.3, 990);
    },
    craft() {
      tone(392, 0.12, 'triangle', 0.3);
      setTimeout(() => tone(523, 0.12, 'triangle', 0.3), 90);
      setTimeout(() => tone(659, 0.18, 'triangle', 0.3), 180);
    },
    hurt() {
      tone(130, 0.18, 'sawtooth', 0.4, 70);
      noise(0.12, 0.3, 500);
    },
    hitCreature() {
      tone(220, 0.08, 'square', 0.25, 140);
      noise(0.06, 0.3, 1600);
    },
    kill() {
      tone(330, 0.14, 'triangle', 0.3, 110);
      setTimeout(() => tone(220, 0.2, 'triangle', 0.25, 90), 110);
    },
    eat() {
      tone(520, 0.07, 'square', 0.22);
      setTimeout(() => tone(640, 0.09, 'square', 0.22), 80);
    },
    howl() {
      tone(420, 1.1, 'sine', 0.12, 760);
      setTimeout(() => tone(760, 0.7, 'sine', 0.08, 340), 500);
    },
    dawnChime() {
      tone(523, 0.3, 'sine', 0.25);
      setTimeout(() => tone(784, 0.4, 'sine', 0.22), 160);
    },
    nightDrone() {
      tone(98, 0.9, 'sine', 0.16, 82);
      tone(147, 0.9, 'sine', 0.08, 123);
    },
    gameOver() {
      tone(392, 0.3, 'triangle', 0.3, 370);
      setTimeout(() => tone(311, 0.35, 'triangle', 0.3, 294), 280);
      setTimeout(() => tone(233, 0.7, 'triangle', 0.3, 196), 600);
    },
    denied() {
      tone(180, 0.12, 'square', 0.2, 140);
    },
    startAmbient() {
      const ctx = ensure();
      if (!ctx || ambient) return;
      const g = ctx.createGain();
      g.gain.value = 0.035;
      g.connect(master);
      const o1 = ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.value = 110;
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = 164.8;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.015;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      o1.connect(g);
      o2.connect(g);
      o1.start();
      o2.start();
      lfo.start();
      ambient = { o1, o2, lfo, g };
    },
    stopAmbient() {
      if (!ambient) return;
      try {
        ambient.o1.stop();
        ambient.o2.stop();
        ambient.lfo.stop();
        ambient.g.disconnect();
      } catch {
        // Already stopped.
      }
      ambient = null;
    },
  };
}
