import type { Voice } from '../core/types';

/**
 * 音频总监。
 *
 * 生产环境:播放构建期由神经网络 AI 语音(edge-tts / Azure)预生成的 mp3，
 *          支持「完整句子」和「语音原子拼接」两种模式（离线零延迟）。
 * 开发环境:没有 mp3 时回退到浏览器 speechSynthesis。
 * 音效:柔和温暖的绘本木琴 / 气泡 / 竖琴合成音效，不刺耳。
 *
 * 关键规则:
 *   1. 严格单通道互斥 —— 新语音播报前立刻强停当前音轨，绝不出现两个声音打架。
 *   2. 语音优先级高于音效 —— 读题时音效自动 duck，避免孩子听不清题。
 */

export type SfxName =
  | 'tap'
  | 'plant'
  | 'correct'
  | 'wrong'
  | 'sun'
  | 'burst'
  | 'win'
  | 'hit'
  | 'shield'
  | 'shootPea'
  | 'shootRapid'
  | 'shootIce'
  | 'shootFire'
  | 'shootVolt'
  | 'shootPierce'
  | 'shootPunch'
  | 'shootBounce'
  | 'boom'
  | 'boomIce';

const THROTTLED_SFX = new Set<SfxName>([
  'hit', 'shootPea', 'shootRapid', 'shootIce', 'shootFire',
  'shootVolt', 'shootPierce', 'shootPunch', 'shootBounce',
]);

interface VoiceManifestData {
  atoms?: Record<string, string>;
  texts?: Record<string, string>;
  seqs?: Record<string, string>;
}

/** 扫描首尾非静音采样，裁掉 edge-tts 原子自帶的 1.4s 前后留白，同时保留自然呼吸间隙 */
export function trimSilenceBounds(
  data: Float32Array,
  sampleRate: number,
  threshold = 0.012,
): { startSec: number; durationSec: number } {
  const totalSec = data.length / Math.max(1, sampleRate);
  if (data.length === 0 || totalSec <= 0.08) return { startSec: 0, durationSec: totalSec };
  let first = -1;
  let last = -1;
  for (let i = 0; i < data.length; i++) {
    if (Math.abs(data[i]) > threshold) {
      if (first === -1) first = i;
      last = i;
    }
  }
  if (first === -1 || last <= first) return { startSec: 0, durationSec: totalSec };
  const startSec = Math.max(0, first / sampleRate - 0.02);
  const endSec = Math.min(totalSec, last / sampleRate + 0.035);
  const durationSec = endSec - startSec;
  if (durationSec < 0.05) return { startSec: 0, durationSec: totalSec };
  return { startSec, durationSec };
}

export class AudioDirector {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private voiceManifest: Record<string, string> | null = null;
  private textManifest: Record<string, string> | null = null;
  private seqManifest: Record<string, string> | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private speaking = false;
  private voiceGen = 0;
  private currentSource: AudioBufferSourceNode | null = null;
  private gapTimer: ReturnType<typeof setTimeout> | null = null;
  private cancelWait: (() => void) | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastSfxAt = new Map<SfxName, number>();
  sfxOn = true;
  voiceOn = true;

  /** 首次用户手势后调用(浏览器自动播放策略) */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const win = window as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const Ctor = win.AudioContext ?? win.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.88;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  /** CI / 本地生成的 voice/manifest.json */
  async loadManifest(base = 'assets/voice/'): Promise<void> {
    try {
      const res = await fetch(`${base}manifest.json`);
      if (!res.ok) return;
      const raw = (await res.json()) as VoiceManifestData | Record<string, string>;
      if ('atoms' in raw && raw.atoms && typeof raw.atoms === 'object') {
        const data = raw as VoiceManifestData;
        this.voiceManifest = Object.fromEntries(
          Object.entries(data.atoms ?? {}).map(([k, v]) => [k, `${base}${v}`]),
        );
        this.textManifest = Object.fromEntries(
          Object.entries(data.texts ?? {}).map(([k, v]) => [k, `${base}${v}`]),
        );
        this.seqManifest = Object.fromEntries(
          Object.entries(data.seqs ?? {}).map(([k, v]) => [k, `${base}${v}`]),
        );
      } else {
        this.voiceManifest = Object.fromEntries(
          Object.entries(raw as Record<string, string>).map(([k, v]) => [k, `${base}${v}`]),
        );
        this.textManifest = null;
        this.seqManifest = null;
      }
    } catch {
      this.voiceManifest = null;
      this.textManifest = null;
      this.seqManifest = null;
    }
  }

  private async buffer(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const hit = this.buffers.get(url);
    if (hit) return hit;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(arr);
      this.buffers.set(url, buf);
      return buf;
    } catch {
      return null;
    }
  }

  /** 温暖圆润的木琴 / 竖琴音符 */
  private tone(
    freq: number,
    start: number,
    dur: number,
    gainPeak: number,
    type: OscillatorType = 'sine',
    endFreq?: number,
    addHarmonic = false,
  ): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + dur);
    }
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);

    if (addHarmonic) {
      const h = this.ctx.createOscillator();
      const hg = this.ctx.createGain();
      h.type = 'sine';
      h.frequency.setValueAtTime(freq * 2, start);
      hg.gain.setValueAtTime(0.0001, start);
      hg.gain.linearRampToValueAtTime(gainPeak * 0.28, start + 0.008);
      hg.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.55);
      h.connect(hg);
      hg.connect(this.master);
      h.start(start);
      h.stop(start + dur * 0.6);
    }
  }

  /** 柔和滤波白噪声：用于火苗呼噗声与卡通爆米花炸响 */
  private noiseBurst(
    start: number,
    dur: number,
    gainPeak: number,
    filterFreq: number,
    filterType: BiquadFilterType = 'bandpass',
    q = 1.6,
  ): void {
    if (!this.ctx || !this.master || !this.ctx.createBuffer || !this.ctx.createBiquadFilter) return;
    if (!this.noiseBuf) {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.35));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, start);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  sfx(name: SfxName): void {
    if (!this.sfxOn || !this.ctx || !this.master) return;
    if (THROTTLED_SFX.has(name)) {
      const now = Date.now();
      const prev = this.lastSfxAt.get(name) ?? -1e9;
      if (now - prev < 65) return;
      this.lastSfxAt.set(name, now);
    }
    const d = this.speaking ? 0.22 : 1;
    const t = this.ctx.currentTime;

    switch (name) {
      case 'tap':
        this.tone(740, t, 0.08, 0.14 * d, 'sine', 690, true);
        break;
      case 'plant':
        this.tone(320, t, 0.11, 0.18 * d, 'sine', 520);
        this.tone(523, t + 0.07, 0.14, 0.16 * d, 'sine', 659, true);
        break;
      case 'correct':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.tone(f, t + i * 0.065, 0.22, 0.18 * d, 'sine', undefined, true);
        });
        break;
      case 'wrong':
        this.tone(392, t, 0.12, 0.11 * d, 'sine', 349);
        this.tone(329.6, t + 0.1, 0.15, 0.1 * d, 'sine', 293.7);
        break;
      case 'sun':
        this.tone(880, t, 0.12, 0.13 * d, 'sine', undefined, true);
        this.tone(1174.66, t + 0.06, 0.18, 0.15 * d, 'sine', undefined, true);
        break;
      case 'burst':
        [523.25, 587.33, 659.25, 783.99, 880, 1046.5].forEach((f, i) => {
          this.tone(f, t + i * 0.055, 0.26, 0.17 * d, 'sine', undefined, true);
        });
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          this.tone(f, t + i * 0.09, 0.34, 0.19 * d, 'sine', undefined, true);
        });
        break;
      case 'hit':
        this.tone(165, t, 0.065, 0.09 * d, 'triangle', 78);
        break;
      case 'shield':
        this.tone(440, t, 0.15, 0.16 * d, 'sine', undefined, true);
        this.tone(659.25, t + 0.1, 0.22, 0.18 * d, 'sine', undefined, true);
        break;
      case 'shootPea':
        // 豆芽/双管/三头：轻快气泡“啵!”
        this.tone(540, t, 0.075, 0.13 * d, 'sine', 250);
        break;
      case 'shootRapid':
        // 连发菇/喷喷菇：俏皮小“噗!”
        this.tone(680, t, 0.05, 0.1 * d, 'sine', 360);
        break;
      case 'shootIce':
        // 冰豆/霜铃：清脆冰晶叮铃~
        this.tone(1240, t, 0.095, 0.11 * d, 'sine', 980, true);
        this.tone(1660, t + 0.03, 0.09, 0.07 * d, 'sine', 1320);
        break;
      case 'shootFire':
        // 火苗/火炬木：暖火“呼噗!”
        this.tone(240, t, 0.11, 0.1 * d, 'triangle', 140);
        this.noiseBurst(t, 0.11, 0.08 * d, 920, 'bandpass', 1.4);
        break;
      case 'shootVolt':
        // 电光豆：卡通电火花“滋哔!”
        this.tone(920, t, 0.045, 0.09 * d, 'triangle', 1480);
        this.tone(1320, t + 0.035, 0.055, 0.08 * d, 'triangle', 680);
        break;
      case 'shootPierce':
        // 签签豆：利落竹签“嗖!”
        this.tone(980, t, 0.085, 0.1 * d, 'sine', 420);
        this.noiseBurst(t, 0.06, 0.045 * d, 2400, 'bandpass', 2.2);
        break;
      case 'shootPunch':
        // 拳拳豆：弹力“咚啪!”重拳
        this.tone(230, t, 0.095, 0.15 * d, 'triangle', 85);
        this.tone(420, t + 0.015, 0.05, 0.08 * d, 'sine', 180);
        break;
      case 'shootBounce':
        // 弹力豆：橡胶球“boing~”
        this.tone(360, t, 0.11, 0.12 * d, 'sine', 760);
        break;
      case 'boom':
        // 爆米花/炸弹：柔和饱满“砰嘭!”
        this.tone(175, t, 0.24, 0.22 * d, 'sine', 48);
        this.noiseBurst(t, 0.22, 0.14 * d, 480, 'lowpass', 0.9);
        break;
      case 'boomIce':
        // 寒冰炸弹：冰爆叮咣清响
        this.tone(220, t, 0.2, 0.16 * d, 'sine', 70);
        [1046.5, 1318.5, 1568].forEach((f, i) => {
          this.tone(f, t + i * 0.03, 0.22, 0.1 * d, 'sine', undefined, true);
        });
        break;
    }
  }

  /** 播放一句话:严格单通道互斥，优先整句 AI MP3 → 全原子 AI MP3 拼接 → 系统 TTS 回退 */
  speak(voice: Voice | string | undefined): void {
    if (!this.voiceOn || !voice) return;
    this.unlock();
    const v: Voice = typeof voice === 'string' ? { text: voice } : voice;
    this.stopVoice();
    const gen = this.voiceGen;

    const seqKey = v.atoms && v.atoms.length > 1 ? v.atoms.join('|') : '';
    if (seqKey && this.seqManifest?.[seqKey]) {
      void this.playSequence([this.seqManifest[seqKey]], gen);
      return;
    }

    if (v.text && this.textManifest?.[v.text]) {
      void this.playSequence([this.textManifest[v.text]], gen);
      return;
    }

    if (this.voiceManifest && v.atoms?.length) {
      const urls = v.atoms.map((a) => this.voiceManifest![a]).filter(Boolean);
      if (urls.length > 0) {
        void this.playSequence(urls, gen);
        return;
      }
    }
    if (v.text) this.tts(v.text, gen);
  }

  private async playSequence(urls: string[], gen: number): Promise<void> {
    if (!this.ctx || !this.master || gen !== this.voiceGen) return;
    this.speaking = true;
    try {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
      if (gen !== this.voiceGen) return;

      const decoded = await Promise.all(urls.map((u) => this.buffer(u)));
      if (gen !== this.voiceGen) return;

      const isMulti = urls.length > 1;
      for (const buf of decoded) {
        if (gen !== this.voiceGen) return;
        if (!buf) continue;

        await new Promise<void>((resolve) => {
          if (gen !== this.voiceGen || !this.ctx || !this.master) {
            resolve();
            return;
          }
          this.stopCurrentSource();
          const src = this.ctx.createBufferSource();
          src.buffer = buf;
          src.connect(this.master);
          this.currentSource = src;

          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (this.currentSource === src) this.currentSource = null;
            this.cancelWait = null;
            resolve();
          };
          this.cancelWait = finish;

          src.onended = () => {
            if (this.currentSource === src) this.currentSource = null;
            finish();
          };

          if (typeof buf.getChannelData === 'function' && buf.numberOfChannels > 0) {
            const { startSec, durationSec } = trimSilenceBounds(buf.getChannelData(0), buf.sampleRate);
            if (isMulti) {
              src.start(0, startSec, durationSec);
            } else if (startSec > 0.06) {
              src.start(0, startSec);
            } else {
              src.start();
            }
          } else {
            src.start();
          }
        });
      }
    } finally {
      if (gen === this.voiceGen) {
        this.speaking = false;
      }
    }
  }

  private stopCurrentSource(): void {
    if (this.gapTimer !== null) {
      clearTimeout(this.gapTimer);
      this.gapTimer = null;
    }
    if (this.currentSource) {
      try {
        this.currentSource.onended = null;
        this.currentSource.stop();
        this.currentSource.disconnect();
      } catch {
        /* ignore already stopped source */
      }
      this.currentSource = null;
    }
    if (this.cancelWait) {
      const done = this.cancelWait;
      this.cancelWait = null;
      done();
    }
  }

  private tts(text: string, gen: number): void {
    try {
      const synth = window.speechSynthesis;
      if (!synth || gen !== this.voiceGen) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 0.92;
      u.pitch = 1.1;
      this.speaking = true;
      u.onend = () => {
        if (gen === this.voiceGen) this.speaking = false;
      };
      u.onerror = () => {
        if (gen === this.voiceGen) this.speaking = false;
      };
      synth.speak(u);
    } catch {
      /* WebView 无 TTS:正式版靠预生成 AI mp3,不影响可玩性 */
    }
  }

  stopVoice(): void {
    this.voiceGen++;
    this.speaking = false;
    this.stopCurrentSource();
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
  }

  get isSpeaking(): boolean {
    return this.speaking;
  }
}

export const audio = new AudioDirector();
