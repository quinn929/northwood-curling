// WebAudio synthesized curling acoustics: granite slide rumble, broom sweep swish,
// crisp granite collision clack, brass end bell, and warm club applause.

export function createAudioEngine() {
  let ctx = null;
  let noiseBuffer = null;
  let slideSource = null;
  let slideFilter = null;
  let slideGain = null;
  let sweepSource = null;
  let sweepFilter = null;
  let sweepGain = null;
  let muted = false;
  let unlocked = false;

  function ensureContext() {
    if (muted) return false;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();

      // 2-second white noise buffer for ice slide and broom sweep synthesis
      const len = ctx.sampleRate * 2;
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      slideSource = ctx.createBufferSource();
      slideSource.buffer = noiseBuffer;
      slideSource.loop = true;
      slideFilter = ctx.createBiquadFilter();
      slideFilter.type = 'bandpass';
      slideFilter.frequency.value = 140;
      slideFilter.Q.value = 1.6;
      slideGain = ctx.createGain();
      slideGain.gain.value = 0;
      slideSource.connect(slideFilter).connect(slideGain).connect(ctx.destination);
      slideSource.start();

      sweepSource = ctx.createBufferSource();
      sweepSource.buffer = noiseBuffer;
      sweepSource.loop = true;
      sweepFilter = ctx.createBiquadFilter();
      sweepFilter.type = 'bandpass';
      sweepFilter.frequency.value = 1750;
      sweepFilter.Q.value = 2.1;
      sweepGain = ctx.createGain();
      sweepGain.gain.value = 0;
      sweepSource.connect(sweepFilter).connect(sweepGain).connect(ctx.destination);
      sweepSource.start();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    unlocked = true;
    return true;
  }

  function updateMotion(speed, sweeping, timeSec) {
    if (!unlocked || !ctx || muted) {
      if (slideGain && ctx) slideGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (sweepGain && ctx) sweepGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
      return;
    }

    const now = ctx.currentTime;
    const norm = Math.min(1, speed / 6.5);
    slideFilter.frequency.setTargetAtTime(95 + norm * 220, now, 0.05);
    slideGain.gain.setTargetAtTime(norm > 0.03 ? 0.035 + norm * 0.075 : 0, now, 0.06);

    if (sweeping && speed > 0.1) {
      const pulse = 0.55 + 0.45 * Math.sin(timeSec * 22);
      sweepFilter.frequency.setTargetAtTime(1400 + pulse * 950, now, 0.03);
      sweepGain.gain.setTargetAtTime(0.055 * pulse, now, 0.03);
    } else {
      sweepGain.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  function playCollision(speed = 2.0) {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const amp = Math.min(0.42, 0.09 + speed * 0.065);

    // Granite modal ping
    for (const freq of [1180, 1740, 2680]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, now + 0.14);
      gain.gain.setValueAtTime(amp * (freq === 1180 ? 0.5 : 0.25), now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    }
  }

  function playEndBell() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    for (const freq of [523.25, 783.99, 1046.5]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.75);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.78);
    }
  }

  function setMuted(next) {
    muted = next;
    if (muted && ctx) {
      slideGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      sweepGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock: ensureContext,
    updateMotion,
    playCollision,
    playEndBell,
    setMuted,
    isMuted,
  };
}
