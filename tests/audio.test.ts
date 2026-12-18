import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioDirector, trimSilenceBounds } from '../src/audio/AudioDirector';

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('AudioDirector 严格单通道防打架', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('连续触发两段语音时，立刻打断前一段音轨并不重复叠播', async () => {
    const started: string[] = [];
    const stopped: string[] = [];
    let urlTag = '';

    class FakeSource {
      buffer: AudioBuffer | null = null;
      onended: (() => void) | null = null;
      private tag = urlTag;
      connect() {}
      disconnect() {}
      start() {
        started.push(this.tag);
      }
      stop() {
        stopped.push(this.tag);
      }
    }

    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      createGain() {
        return {
          gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
        };
      }
      createBufferSource() {
        return new FakeSource();
      }
      async resume() {}
      async decodeAudioData(arr: ArrayBuffer) {
        urlTag = new TextDecoder().decode(arr);
        return {} as AudioBuffer;
      }
    }

    const gate = { resolveC: null as (() => void) | null };
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.endsWith('manifest.json')) {
        return {
          ok: true,
          json: async () => ({ atoms: {}, texts: { 语音A: 'a.mp3', 语音B: 'b.mp3', 语音C: 'c.mp3' } }),
        };
      }
      if (url.endsWith('c.mp3')) {
        await new Promise<void>((r) => { gate.resolveC = r; });
      }
      return {
        ok: true,
        arrayBuffer: async () => new TextEncoder().encode(url).buffer,
      };
    }));

    const dir = new AudioDirector();
    await dir.loadManifest('assets/voice/');

    // 1. 正在播放 A 时切到 B：必须立刻停止 A 再播 B
    dir.speak('语音A');
    await flush();
    expect(started).toEqual(['assets/voice/a.mp3']);

    dir.speak('语音B');
    await flush();
    expect(stopped).toContain('assets/voice/a.mp3');
    expect(started).toEqual(['assets/voice/a.mp3', 'assets/voice/b.mp3']);

    // 2. C 还在异步加载时立刻被 A 覆盖：C 加载完后也不能启动，绝不并发叠播
    dir.speak('语音C');
    dir.speak('语音A');
    gate.resolveC?.();
    await flush();
    expect(started).not.toContain('assets/voice/c.mp3');

    dir.stopVoice();
    expect(dir.isSpeaking).toBe(false);
  });

  it('十种植物发射与爆炸音效均可正常合成且自带 65ms 节流防刷屏', () => {
    let oscStarted = 0;
    let noiseStarted = 0;
    class FakeAudioContext {
      state = 'running';
      currentTime = 1;
      sampleRate = 24000;
      destination = {};
      createGain() {
        return {
          gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
        };
      }
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
          start() { oscStarted++; },
          stop() {},
        };
      }
      createBuffer(_ch: number, len: number) {
        return { getChannelData: () => new Float32Array(len) } as unknown as AudioBuffer;
      }
      createBufferSource() {
        return { buffer: null, connect() {}, start() { noiseStarted++; }, stop() {} };
      }
      createBiquadFilter() {
        return { type: 'bandpass', frequency: { setValueAtTime() {} }, Q: { value: 1 }, connect() {} };
      }
    }

    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const dir = new AudioDirector();
    dir.unlock();

    const names = [
      'shootPea', 'shootRapid', 'shootIce', 'shootFire', 'shootVolt',
      'shootPierce', 'shootPunch', 'shootBounce', 'boom', 'boomIce',
    ] as const;
    for (const s of names) dir.sfx(s);
    const afterFirstPass = oscStarted;
    expect(afterFirstPass).toBeGreaterThanOrEqual(10);
    expect(noiseStarted).toBeGreaterThanOrEqual(3); // shootFire + shootPierce + boom

    // 同一帧内重复连发应被 65ms 节流拦截，避免同时种十株豆芽刺耳叠爆
    dir.sfx('shootPea');
    dir.sfx('shootPea');
    expect(oscStarted).toBe(afterFirstPass);
  });

  it('trimSilenceBounds 自动裁掉原子语音前后 1.4s 静音并保留自然呼吸', () => {
    const sr = 24000;
    const pcm = new Float32Array(sr * 2); // 2.0s 总长
    for (let i = Math.floor(sr * 0.25); i < Math.floor(sr * 0.65); i++) {
      pcm[i] = 0.25;
    }
    const { startSec, durationSec } = trimSilenceBounds(pcm, sr);
    expect(startSec).toBeCloseTo(0.23, 2);
    expect(durationSec).toBeCloseTo(0.455, 2);
  });

  it('多原子题干命中 manifest.seqs 时优先直接播放完整句 MP3', async () => {
    const fetched: string[] = [];
    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      createGain() {
        return { gain: { value: 1 }, connect() {} };
      }
      createBufferSource() {
        return { buffer: null, onended: null, connect() {}, disconnect() {}, start() {}, stop() {} };
      }
      async resume() {}
      async decodeAudioData() { return {} as AudioBuffer; }
    }
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      fetched.push(url);
      if (url.endsWith('manifest.json')) {
        return {
          ok: true,
          json: async () => ({
            atoms: { n_10: 'n_10.mp3', and: 'and.mp3', n_5: 'n_5.mp3', q_which_bigger_suffix: 'q.mp3' },
            texts: {},
            seqs: { 'n_10|and|n_5|q_which_bigger_suffix': 'seq_10_5.mp3' },
          }),
        };
      }
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) };
    }));

    const dir = new AudioDirector();
    await dir.loadManifest('assets/voice/');
    dir.speak({ atoms: ['n_10', 'and', 'n_5', 'q_which_bigger_suffix'], text: '10 和 5,哪个大?' });
    await flush();
    expect(fetched).toContain('assets/voice/seq_10_5.mp3');
    expect(fetched).not.toContain('assets/voice/n_10.mp3');
  });
});
