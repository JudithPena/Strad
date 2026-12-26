import { SeededRng } from "@chronicle/engine";
import { useGame, get, request } from "../store/gameStore";
class WebAudioEngine {
  ctx = new AudioContext();
  effects = this.ctx.createGain();
  ambient = this.ctx.createGain();
  noise = this.ctx.createBuffer(
    1,
    this.ctx.sampleRate * 3,
    this.ctx.sampleRate,
  );
  tracks = request<string[]>("/audio").catch(() => []);
  mood = "";
  loop?: AudioBufferSourceNode;
  bed?: GainNode;
  constructor() {
    this.ambient.connect(this.ctx.destination);
    this.effects.connect(this.ctx.destination);
    const data = this.noise.getChannelData(0);
    const noiseGenerator = new SeededRng(98214);
    for (let i = 0; i < data.length; i++)
      data[i] = noiseGenerator.nextInt(-32767, 32767) / 32767;
    this.sync();
  }
  source(hz: number, quality: number) {
    const source = this.ctx.createBufferSource(),
      filter = this.ctx.createBiquadFilter(),
      amp = this.ctx.createGain();
    source.buffer = this.noise;
    filter.type = "bandpass";
    filter.frequency.value = hz;
    filter.Q.value = quality;
    source.connect(filter).connect(amp);
    return { source, filter, amp };
  }
  burst(hz: number, seconds: number, level: number, offset = 0, q = 1) {
    const { source, amp, filter } = this.source(hz, q),
      t = this.ctx.currentTime + offset;
    filter.frequency.exponentialRampToValueAtTime(hz * 0.5, t + seconds);
    amp.connect(this.effects);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(level, t + Math.min(0.008, seconds / 4));
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    source.start(t);
    source.stop(t + seconds);
  }
  sound(type: string) {
    if (type === "THUNDER") this.burst(85, 2.95, 3);
    else if (type === "SPELL_CAST" || type === "FORGE") {
      this.burst(1700, 0.65, 0.7);
      this.burst(4150, 1.3, 0.9, 0.14, 75);
    } else if (type === "ATTACK" || type === "BREATH") {
      this.burst(210, 0.35, 2);
      this.burst(2480, 0.47, 1.1, 0.04, 14);
    } else if (type === "ROOM_ENTERED") this.burst(240, 0.8, 0.75);
    else if (type === "ITEM_TRANSFERRED" || type === "LEVEL_UP_APPLIED") {
      this.burst(4400, 0.43, 1, 0, 30);
      this.burst(3680, 0.3, 1, 0.05, 42);
    } else
      for (let n = 0; n < 5; n++)
        this.burst(1260 - n * 145, 0.082, 0.83 - n * 0.11, n * 0.075, 2);
  }
  sync() {
    const { view: v, muted, volume, ambientVolume } = get(),
      now = this.ctx.currentTime;
    this.effects.gain.setTargetAtTime(muted ? 0 : volume, now, 0.03);
    this.ambient.gain.setTargetAtTime(muted ? 0 : ambientVolume, now, 0.03);
    const mood = v?.combat
      ? v.speech?.audioMoodCue === "combat_boss"
        ? "combat_boss"
        : "combat_skirmish"
      : (v?.speech?.audioMoodCue ??
        (!v
          ? "peaceful"
          : v.map?.town
            ? "tavern"
            : v.scene.lighting === "darkness"
              ? "cave_tension"
              : "road"));
    if (mood === this.mood) return;
    this.mood = mood;
    this.bed?.gain.linearRampToValueAtTime(0, now + 1.5);
    this.loop?.stop(now + 1.6);
    const hz = {
      road: 465,
      peaceful: 370,
      tavern: 215,
      cave_tension: 105,
      dungeon_dread: 82,
      combat_skirmish: 145,
      combat_boss: 90,
      victory: 570,
    }[mood];
    const { source, filter, amp } = this.source(hz, 0.85);
    amp.connect(this.ambient);
    source.loop = true;
    source.start();
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(0.42, now + 1.5);
    const lfo = this.ctx.createOscillator(),
      depth = this.ctx.createGain();
    depth.gain.value = hz * 0.6;
    lfo.frequency.value = mood.startsWith("combat") ? 1.7 : 0.17;
    lfo.connect(depth).connect(filter.frequency);
    lfo.start();
    source.onended = () => lfo.stop();
    this.bed = amp;
    this.loop = source;
    void this.playLocal(mood, source);
  }
  async playLocal(mood: string, original: AudioBufferSourceNode) {
    const file = (await this.tracks).find((f) => f.startsWith(mood + "."));
    if (!file || this.loop !== original) return;
    try {
      const res = await fetch("/api/v1/audio/" + file);
      if (!res.ok) return;
      const buffer = await this.ctx.decodeAudioData(await res.arrayBuffer());
      if (this.loop !== original) return;
      const source = this.ctx.createBufferSource(),
        amp = this.ctx.createGain(),
        now = this.ctx.currentTime;
      source.buffer = buffer;
      source.loop = true;
      source.connect(amp).connect(this.ambient);
      amp.gain.setValueAtTime(0, now);
      amp.gain.linearRampToValueAtTime(0.45, now + 1.5);
      this.bed?.gain.cancelAndHoldAtTime(now);
      this.bed?.gain.linearRampToValueAtTime(0, now + 1.5);
      original.stop(now + 1.6);
      source.start();
      this.loop = source;
      this.bed = amp;
    } catch {
      /* Keep the procedural ambience when a local track cannot be decoded. */
    }
  }
}
let audio: WebAudioEngine | undefined;
function enable() {
  if (!window.AudioContext) return;
  audio ??= new WebAudioEngine();
  void audio.ctx.resume();
}
window.addEventListener("pointerdown", enable, { once: true });
window.addEventListener("keydown", enable, { once: true });
export function rollSound() {
  audio?.sound("DICE_ROLLED");
}
useGame.subscribe((state, last) => {
  if (!audio) return;
  audio.sync();
  const v = state.view;
  if (!v || v === last.view || last.view?.id !== v.id) return;
  const events = v.log.filter((t) => t.turn >= last.view!.turn);
  const cue = [
    "THUNDER",
    "FORGE",
    "SPELL_CAST",
    "BREATH",
    "ATTACK",
    "ROOM_ENTERED",
    "LEVEL_UP_APPLIED",
    "ITEM_TRANSFERRED",
    "DICE_ROLLED",
  ].find((k) => events.some((e) => e.kind === k));
  if (cue) audio.sound(cue);
});
