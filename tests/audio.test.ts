import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioDirector } from '../src/audio/AudioDirector';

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
});
