// Procedural Web Audio synthesizer for orbital drive rumble, harmonic scan echoes, and discovery chords.

export function createProceduralSpaceAudio() {
  let ctx = null;
  let muted = false;
  let thrustGain = null;
  let thrustOsc = null;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        ctx = new AudioCtor();
        thrustOsc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        thrustGain = ctx.createGain();
        thrustOsc.type = 'sawtooth';
        thrustOsc.frequency.value = 56;
        filter.type = 'lowpass';
        filter.frequency.value = 170;
        thrustGain.gain.value = 0;
        thrustOsc.connect(filter);
        filter.connect(thrustGain);
        thrustGain.connect(ctx.destination);
        thrustOsc.start();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function updateThrusterHum(intensity) {
    if (!ctx || !thrustGain || !thrustOsc) return;
    const target = muted ? 0 : Math.min(0.085, intensity * 0.075);
    thrustGain.gain.setTargetAtTime(target, ctx.currentTime, 0.06);
    thrustOsc.frequency.setTargetAtTime(52 + intensity * 40, ctx.currentTime, 0.08);
  }

  function playScanPingEcho(richness = 1) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    const baseFreq = 510 + richness * 75;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.25);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.4);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  function playDiscoveryChord(isRelic = false) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const notes = isRelic ? [392, 493.88, 587.33, 783.99] : [329.63, 440, 554.37];
    notes.forEach((freq, idx) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.075, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.65);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(t0);
      osc.stop(t0 + 0.68);
    });
  }

  function toggleMute() {
    muted = !muted;
    if (muted && thrustGain && ctx) {
      thrustGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    }
    return muted;
  }

  return {
    ensureContext,
    updateThrusterHum,
    playScanPingEcho,
    playDiscoveryChord,
    toggleMute,
    isMuted: () => muted,
  };
}
