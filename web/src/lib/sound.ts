// Two-tone alert generated with Web Audio (no asset files). Browsers only allow sound after a user
// gesture, so the operator screen unlocks on the first click or key, and the guard app on "Start shift".

let ctx: AudioContext | null = null;

export function unlockAudio(): boolean {
  try {
    if (!ctx) ctx = new AudioContext();
    void ctx.resume();
    return true;
  } catch {
    return false;
  }
}

export function audioRunning(): boolean {
  return !!ctx && ctx.state === "running";
}

/** Plays the two-tone alert once (about 0,5 s). */
export function playTwoTone(): void {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state !== "running") void ctx.resume();
    const t0 = ctx.currentTime + 0.02;
    const tones: [number, number][] = [
      [880, 0],
      [660, 0.24],
    ];
    for (const [freq, at] of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t0 + at);
      gain.gain.linearRampToValueAtTime(0.18, t0 + at + 0.01);
      gain.gain.setValueAtTime(0.18, t0 + at + 0.19);
      gain.gain.linearRampToValueAtTime(0, t0 + at + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + 0.23);
    }
  } catch {
    /* no audio device: the visual alert still shows */
  }
}

export function attachAudioUnlock(): () => void {
  const on = () => unlockAudio();
  window.addEventListener("pointerdown", on);
  window.addEventListener("keydown", on);
  return () => {
    window.removeEventListener("pointerdown", on);
    window.removeEventListener("keydown", on);
  };
}
