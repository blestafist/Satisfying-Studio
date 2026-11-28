export type SoundPreset = 'none' | 'pop' | 'chime' | 'pluck' | 'arcade' | 'custom';

export type SoundConfig = {
  preset: SoundPreset;
  volume: number;
  customBuffer: ArrayBuffer | null;
  customName: string;
};

export const DEFAULT_SOUND: SoundConfig = {
  preset: 'none',
  volume: 80,
  customBuffer: null,
  customName: '',
};

export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_VOICES = 8;
const PENTATONIC_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export function createSoundEngine() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let cachedSource: ArrayBuffer | null = null;
  let cachedBuffer: AudioBuffer | null = null;
  let decoding: Promise<AudioBuffer | null> | null = null;
  let activeVoices = 0;

  function ensureContext(): { ctx: AudioContext; master: GainNode } | null {
    if (typeof AudioContext === 'undefined') return null;
    if (!ctx) {
      ctx = new AudioContext();
      const compressor = ctx.createDynamicsCompressor();
      master = ctx.createGain();
      master.connect(compressor);
      compressor.connect(ctx.destination);
    }
    return { ctx, master: master! };
  }

  function unlock() {
    const ready = ensureContext();
    if (ready && ready.ctx.state === 'suspended') {
      void ready.ctx.resume();
    }
    return ready;
  }

  async function decodeCustom(raw: ArrayBuffer): Promise<AudioBuffer | null> {
    const ready = ensureContext();
    if (!ready) return null;
    if (cachedSource === raw && cachedBuffer) return cachedBuffer;
    cachedSource = raw;
    cachedBuffer = null;
    decoding = ready.ctx.decodeAudioData(raw.slice(0))
      .then((decoded) => {
        if (cachedSource === raw) cachedBuffer = decoded;
        return decoded;
      })
      .catch(() => null);
    return decoding;
  }

  function playSynth(audio: AudioContext, destination: AudioNode, preset: Exclude<SoundPreset, 'none' | 'custom'>, stepIndex: number) {
    const now = audio.currentTime;
    const gain = audio.createGain();
    const osc = audio.createOscillator();
    const semitone = PENTATONIC_SEMITONES[stepIndex % PENTATONIC_SEMITONES.length]!;
    const pitch = 2 ** (semitone / 12);

    if (preset === 'pop') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.6, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (preset === 'chime') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25 * pitch, now);
      const overtone = audio.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(1046.5 * pitch, now);
      const overGain = audio.createGain();
      overGain.gain.setValueAtTime(0.18, now);
      overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      overtone.connect(overGain);
      overGain.connect(gain);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.45, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(now);
      overtone.start(now);
      osc.stop(now + 0.35);
      overtone.stop(now + 0.24);
    } else if (preset === 'pluck') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(261.63 * pitch, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.5, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(392 * pitch, now);
      osc.frequency.setValueAtTime(523.25 * pitch, now + 0.04);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(now);
      osc.stop(now + 0.11);
    }

    activeVoices++;
    osc.onended = () => { activeVoices = Math.max(0, activeVoices - 1); };
  }

  function play(config: SoundConfig, stepIndex = 0) {
    if (config.preset === 'none' || config.volume <= 0) return;
    if (activeVoices >= MAX_VOICES) return;
    const ready = unlock();
    if (!ready) return;
    ready.master.gain.setValueAtTime(Math.min(1, Math.max(0, config.volume / 100)), ready.ctx.currentTime);

    if (config.preset === 'custom') {
      if (!config.customBuffer) return;
      const playBuffer = (buffer: AudioBuffer | null) => {
        if (!buffer || !ctx || !master || activeVoices >= MAX_VOICES) return;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(master);
        activeVoices++;
        source.onended = () => { activeVoices = Math.max(0, activeVoices - 1); };
        source.start();
      };
      if (cachedSource === config.customBuffer && cachedBuffer) {
        playBuffer(cachedBuffer);
      } else {
        void decodeCustom(config.customBuffer).then(playBuffer);
      }
      return;
    }

    playSynth(ready.ctx, ready.master, config.preset, stepIndex);
  }

  function dispose() {
    cachedSource = null;
    cachedBuffer = null;
    decoding = null;
    if (ctx) {
      void ctx.close();
      ctx = null;
      master = null;
    }
  }

  return { unlock, decodeCustom, play, dispose };
}
