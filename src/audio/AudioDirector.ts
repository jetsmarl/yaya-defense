import type { Voice } from '../core/types';

/**
 * 音频总监。
 *
 * 生产环境:播放构建期由神经网络 AI 语音(edge-tts / Azure)预生成的 mp3，
 *          支持「完整句子」和「语音原子拼接」两种模式（离线零延迟）。
 * 开发环境:没有 mp3 时回退到浏览器 speechSynthesis。
 * 音效:柔和温暖的绘本木琴 / 气泡 / 竖琴合成音效，不刺耳。
 *
 * 关键规则:语音优先级高于音效 —— 读题时音效自动 duck，避免孩子听不清题。
 */

type SfxName = 'tap' | 'plant' | 'correct' | 'wrong' | 'sun' | 'burst' | 'win' | 'hit' | 'shield';

interface VoiceManifestData {
  atoms?: Record<string, string>;
  texts?: Record<string, string>;
}

export class AudioDirector {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private voiceManifest: Record<string, string> | null = null;
  private textManifest: Record<string, string> | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private speaking = false;
  private queue: string[] = [];
  sfxOn = true;
  voiceOn = true;

  /** 首次用户手势后调用(浏览器自动播放策略) */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
      } else {
        this.voiceManifest = Object.fromEntries(
          Object.entries(raw as Record<string, string>).map(([k, v]) => [k, `${base}${v}`]),
        );
        this.textManifest = null;
      }
    } catch {
      this.voiceManifest = null;
      this.textManifest = null;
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

  sfx(name: SfxName): void {
    if (!this.sfxOn || !this.ctx || !this.master) return;
    const d = this.speaking ? 0.22 : 1;
    const t = this.ctx.currentTime;

    switch (name) {
      case 'tap':
        // 温润小木琴轻点
        this.tone(740, t, 0.08, 0.14 * d, 'sine', 690, true);
        break;
      case 'plant':
        // 种下植物的气泡“啵~”声
        this.tone(320, t, 0.11, 0.18 * d, 'sine', 520);
        this.tone(523, t + 0.07, 0.14, 0.16 * d, 'sine', 659, true);
        break;
      case 'correct':
        // 明亮绘本大三和弦铃音
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.tone(f, t + i * 0.065, 0.22, 0.18 * d, 'sine', undefined, true);
        });
        break;
      case 'wrong':
        // 柔和木鱼轻提醒（绝不刺耳）
        this.tone(392, t, 0.12, 0.11 * d, 'sine', 349);
        this.tone(329.6, t + 0.1, 0.15, 0.1 * d, 'sine', 293.7);
        break;
      case 'sun':
        // 阳光铃铛闪耀音
        this.tone(880, t, 0.12, 0.13 * d, 'sine', undefined, true);
        this.tone(1174.66, t + 0.06, 0.18, 0.15 * d, 'sine', undefined, true);
        break;
      case 'burst':
        // 彩虹竖琴琶音
        [523.25, 587.33, 659.25, 783.99, 880, 1046.5].forEach((f, i) => {
          this.tone(f, t + i * 0.055, 0.26, 0.17 * d, 'sine', undefined, true);
        });
        break;
      case 'win':
        // 欢快凯旋风铃
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          this.tone(f, t + i * 0.09, 0.34, 0.19 * d, 'sine', undefined, true);
        });
        break;
      case 'hit':
        // 柔和软垫轻击，彻底告别尖锐方波
        this.tone(165, t, 0.065, 0.09 * d, 'triangle', 78);
        break;
      case 'shield':
        // 暖色护盾叮咚
        this.tone(440, t, 0.15, 0.16 * d, 'sine', undefined, true);
        this.tone(659.25, t + 0.1, 0.22, 0.18 * d, 'sine', undefined, true);
        break;
    }
  }

  /** 播放一句话:优先整句 AI MP3 → 全原子 AI MP3 拼接 → 系统 TTS 回退 */
  speak(voice: Voice | string | undefined): void {
    if (!this.voiceOn || !voice) return;
    this.unlock();
    const v: Voice = typeof voice === 'string' ? { text: voice } : voice;
    this.stopVoice();

    if (v.text && this.textManifest?.[v.text]) {
      void this.playSequence([this.textManifest[v.text]]);
      return;
    }

    if (this.voiceManifest && v.atoms?.length) {
      const urls = v.atoms.map((a) => this.voiceManifest![a]).filter(Boolean);
      if (urls.length === v.atoms.length) {
        void this.playSequence(urls);
        return;
      }
    }
    if (v.text) this.tts(v.text);
  }

  private async playSequence(urls: string[]): Promise<void> {
    if (!this.ctx || !this.master) return;
    this.speaking = true;
    this.queue = urls.slice();
    for (const url of urls) {
      if (!this.queue.length) break;
      const buf = await this.buffer(url);
      if (!buf || !this.queue.length) continue;
      await new Promise<void>((resolve) => {
        const src = this.ctx!.createBufferSource();
        src.buffer = buf;
        src.connect(this.master!);
        src.onended = () => setTimeout(resolve, 20);
        src.start();
      });
    }
    this.speaking = false;
  }

  private tts(text: string): void {
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 0.92;
      u.pitch = 1.1;
      this.speaking = true;
      u.onend = () => (this.speaking = false);
      synth.speak(u);
    } catch {
      /* WebView 无 TTS:正式版靠预生成 AI mp3,不影响可玩性 */
    }
  }

  stopVoice(): void {
    this.queue = [];
    this.speaking = false;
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
