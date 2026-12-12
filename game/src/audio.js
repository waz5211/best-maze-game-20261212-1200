// audio.js — tiny WebAudio lantern chimes. No audio files, no network:
// every sound is a few oscillators shaped on the fly, and the whole
// soundscape can be muted with M.

export function createLanternAudio() {
  return { context: null, muted: false, master: null };
}

export function unlockAudio(audio) {
  if (audio.context) {
    if (audio.context.state === "suspended") audio.context.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  audio.context = new AudioCtor();
  audio.master = audio.context.createGain();
  audio.master.gain.value = 0.5;
  audio.master.connect(audio.context.destination);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
  return audio.muted;
}

function tone(audio, frequency, startOffset, duration, type, volume, glideTo) {
  if (!audio.context || audio.muted) return;
  const ctx = audio.context;
  const start = ctx.currentTime + startOffset;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (glideTo) oscillator.frequency.exponentialRampToValueAtTime(glideTo, start + duration);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(audio.master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

export function playStepTick(audio, alternate) {
  tone(audio, alternate ? 210 : 185, 0, 0.07, "triangle", 0.05);
}

export function playWallBump(audio) {
  tone(audio, 92, 0, 0.12, "sine", 0.14, 64);
}

export function playGemChime(audio, combo) {
  const base = 660 * Math.pow(2, Math.min(combo, 8) / 12);
  tone(audio, base, 0, 0.22, "sine", 0.16);
  tone(audio, base * 1.5, 0.05, 0.26, "sine", 0.1);
}

export function playKeyFanfare(audio) {
  tone(audio, 523.25, 0, 0.24, "triangle", 0.18);
  tone(audio, 659.25, 0.1, 0.24, "triangle", 0.18);
  tone(audio, 783.99, 0.2, 0.4, "triangle", 0.2);
}

export function playGateUnlocked(audio) {
  tone(audio, 392, 0, 0.5, "sine", 0.2);
  tone(audio, 587.33, 0.16, 0.5, "sine", 0.2);
  tone(audio, 783.99, 0.32, 0.8, "sine", 0.22);
}

export function playWispSting(audio) {
  tone(audio, 880, 0, 0.32, "sawtooth", 0.07, 220);
  tone(audio, 440, 0.04, 0.3, "square", 0.04, 130);
}

export function playLevelClear(audio) {
  const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
  notes.forEach((note, i) => tone(audio, note, i * 0.13, 0.42, "triangle", 0.18));
}

export function playGameOver(audio) {
  const notes = [392, 329.63, 261.63, 196];
  notes.forEach((note, i) => tone(audio, note, i * 0.22, 0.5, "sine", 0.18));
}

export function playUiClick(audio) {
  tone(audio, 740, 0, 0.08, "sine", 0.1);
}
