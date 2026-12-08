// All sound is synthesised with WebAudio: no audio files, no network. A kick thump, a
// referee whistle, a crowd cheer built from filtered noise, and a soft click.
export function createSoundBank() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  /** Unlock audio from a user gesture; safe to call before any sound plays. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(frequency, seconds, type, gainValue, slideTo) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
      if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + seconds);
    } catch {
      // Sound is garnish: a failure never stops the game.
    }
  }

  function noise(seconds, gainValue, filterFrequency) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const length = Math.floor(ctx.sampleRate * seconds);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFrequency;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
    } catch {
      // Sound is garnish: a failure never stops the game.
    }
  }

  return {
    unlock,
    /** A boot hitting the ball; louder and lower with more power. */
    kick(power) {
      tone(150 + power * 60, 0.12, 'sine', 0.25 + power * 0.3, 60);
      noise(0.06, 0.12, 900);
    },
    pass() {
      tone(220, 0.07, 'sine', 0.14, 130);
    },
    /** The crowd roars when the ball crosses the line. */
    cheer() {
      noise(1.6, 0.5, 700);
      noise(1.2, 0.3, 1400);
    },
    /** One peep for kick-off, three for full time. */
    whistle(times) {
      for (let i = 0; i < times; i += 1) {
        window.setTimeout(() => tone(2350, 0.28, 'square', 0.08), i * 340);
      }
    },
    click() {
      tone(660, 0.05, 'triangle', 0.1);
    },
  };
}
