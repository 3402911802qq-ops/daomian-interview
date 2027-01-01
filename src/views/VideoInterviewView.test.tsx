// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

const mocks = vi.hoisted(() => ({
  sessions: [] as Array<{
    callbacks: {
      onUpdate: (value: { finalText: string; partialText: string }) => void;
      onError?: (message: string) => void;
    };
    started: boolean;
    aborted: boolean;
    push: (finalText: string, partialText?: string) => void;
  }>,
  ttsCalls: [] as string[],
  ttsDelay: 0,
  streamStops: [] as Array<ReturnType<typeof vi.fn>>,
}));

vi.mock('../lib/localSpeech', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/localSpeech')>();
  class MockSpeechSession {
    callbacks: {
      onUpdate: (value: { finalText: string; partialText: string }) => void;
      onError?: (message: string) => void;
    };
    started = false;
    aborted = false;
    finalText = '';
    combinedText = '';

    constructor(
      _model: unknown,
      _context: unknown,
      _stream: unknown,
      callbacks: {
        onUpdate: (value: { finalText: string; partialText: string }) => void;
        onError?: (message: string) => void;
      },
    ) {
      this.callbacks = callbacks;
      mocks.sessions.push(this as unknown as (typeof mocks.sessions)[number]);
    }

    async start() {
      this.started = true;
    }

    push(finalText: string, partialText = '') {
      this.finalText = finalText;
      this.combinedText = `${finalText}${partialText}`;
      this.callbacks.onUpdate({ finalText, partialText });
    }

    abort() {
      this.aborted = true;
      this.callbacks.onUpdate({ finalText: this.finalText, partialText: '' });
    }

    async stopAndFlush() {
      return this.finalText;
    }
  }
  return {
    ...actual,
    loadLocalSpeechModel: vi.fn(async () => ({}) as never),
    LocalSpeechSession: MockSpeechSession,
  };
});

vi.mock('../lib/tts', () => ({
  loadSystemVoices: vi.fn(async () => [
    {
      name: 'Microsoft Huihui - Chinese (Simplified, PRC)',
      lang: 'zh-CN',
      localService: true,
      default: true,
    },
  ]),
  pickChineseVoice: (voices: unknown[]) => voices[0] ?? null,
  speakChinese: vi.fn((text: string, handlers: { onStart?: () => void; onEnd?: () => void }) => {
    mocks.ttsCalls.push(text);
    handlers.onStart?.();
    const timer = window.setTimeout(() => handlers.onEnd?.(), mocks.ttsDelay);
    return () => window.clearTimeout(timer);
  }),
}));

class MockAudioContext {
  state = 'running';
  async close() {
    return undefined;
  }
  async resume() {
    this.state = 'running';
  }
}

function makeStream() {
  const videoTrack = { kind: 'video', enabled: true, stop: vi.fn() };
  const audioTrack = { kind: 'audio', enabled: true, stop: vi.fn() };
  mocks.streamStops.push(videoTrack.stop, audioTrack.stop);
  return {
    getTracks: () => [videoTrack, audioTrack],
    getVideoTracks: () => [videoTrack],
    getAudioTracks: () => [audioTrack],
  };
}

beforeAll(() => {
  Object.defineProperty(window, 'scrollTo', { value: vi.fn(), writable: true });
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { value: vi.fn(), writable: true });
  Object.defineProperty(HTMLMediaElement.prototype, 'play', {
    value: vi.fn(async () => undefined),
    writable: true,
  });
  vi.stubGlobal('AudioContext', MockAudioContext);
});

beforeEach(() => {
  window.localStorage.clear();
  mocks.sessions.length = 0;
  mocks.ttsCalls.length = 0;
  mocks.streamStops.length = 0;
  mocks.ttsDelay = 0;
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: vi.fn(async () => makeStream()) },
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function enterVideoRoom(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await user.click(screen.getByRole('button', { name: /填入示例/ }));
  const videoMode = document.querySelectorAll('.mode-option')[1] as HTMLElement;
  await user.click(videoMode);
  expect(videoMode.getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('.start-button')?.textContent).toContain('开始视频面试');
  await user.click(screen.getByRole('button', { name: /快速热身/ }));
  await user.click(document.querySelector('.start-button') as HTMLElement);
  await waitFor(() => {
    expect(document.querySelector('.video-shell')).toBeTruthy();
  });
  await waitFor(() => {
    const primary = document.querySelector('.video-gate-actions .btn-primary') as HTMLButtonElement | null;
    expect(primary).toBeTruthy();
    expect(primary?.disabled).toBe(false);
    expect(primary?.textContent).toContain('开始视频面试');
  });
  const gate = document.querySelector('.video-gate') as HTMLElement;
  await user.click(gate.querySelector('.video-gate-actions .btn-primary') as HTMLElement);
  await waitFor(() => {
    expect(document.querySelector('.video-stage.is-ready')).toBeTruthy();
  });
}

describe('视频面试 · 实时语音对话', () => {
  it('设备检查通过后进入视频面试，摄像头/语音控制与键盘兜底都可用，并归档为视频记录', async () => {
    const user = userEvent.setup();
    await enterVideoRoom(user);

    expect(await screen.findByText('实时对话')).toBeInTheDocument();
    expect(screen.getByText(/LIVE · 视频面试/)).toBeInTheDocument();
    await waitFor(() => {
      expect(mocks.sessions.length).toBeGreaterThanOrEqual(1);
      expect(mocks.sessions[0].started).toBe(true);
    });
    expect(mocks.ttsCalls[0]).toContain('做个自我介绍');
    expect(screen.getByText(/正在聆听你的回答/)).toBeInTheDocument();

    // 摄像头开关
    await user.click(screen.getByRole('button', { name: '关闭摄像头' }));
    await waitFor(() => {
      expect(document.querySelector('.video-off')).toBeTruthy();
      expect(screen.getByRole('button', { name: '打开摄像头' })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: '打开摄像头' }));
    await waitFor(() => {
      expect(document.querySelector('.video-off')).toBeFalsy();
    });

    // 切到键盘，保留实时对话能力作为兜底
    await user.click(screen.getByRole('button', { name: '改用键盘' }));
    const keyboard = await screen.findByLabelText('视频面试键盘回答');
    const answer =
      '我负责上海区域新客拉新活动，通过社群分层和商家联合券，把首单转化率从 12% 提升到 19%，新客成本降低 18%。';
    fireEvent.change(keyboard, { target: { value: answer } });
    await user.click(screen.getByRole('button', { name: '发送回答' }));

    await waitFor(() => {
      expect(
        [...document.querySelectorAll('.message-row.candidate .candidate-bubble')].some((node) =>
          (node.textContent ?? '').includes('首单转化率从 12% 提升到 19%'),
        ),
      ).toBe(true);
    });
    await waitFor(
      () => {
        expect(document.querySelectorAll('.message-row.interviewer.kind-question').length).toBe(2);
        expect(document.querySelector('.typing-row')).toBeFalsy();
      },
      { timeout: 8000 },
    );
    expect((screen.getByLabelText('视频面试键盘回答') as HTMLTextAreaElement).value).toBe('');

    // 提前结束并生成视频面试归档
    await user.click(screen.getByRole('button', { name: /结束面试/ }));
    expect(await screen.findByText('要结束这场视频面试吗？')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '结束并查看报告' }));
    expect(await screen.findByText('本场综合得分', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getByText('提前结束')).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem('daomian.archives.v1') ?? '[]');
    expect(saved).toHaveLength(1);
    expect(saved[0].interviewMode).toBe('video');
    expect(saved[0].answers[0].answer).toBe(answer);
    expect(saved[0].report.earlyEnded).toBe(true);
    expect(screen.getByText(/视频面试/)).toBeInTheDocument();
    expect(window.localStorage.getItem('daomian.active.v1')).toBeNull();
  });

  it('语音识别结果实时展示，停顿约 3 秒自动发送，并自动进入下一轮与继续聆听', async () => {
    const user = userEvent.setup();
    await enterVideoRoom(user);
    await waitFor(() => {
      expect(mocks.sessions.length).toBe(1);
      expect(mocks.sessions[0].started).toBe(true);
      expect(screen.getByText(/正在聆听你的回答/)).toBeInTheDocument();
    });

    const firstSession = mocks.sessions[0];
    const partialText = '我负责上海区域的拉新活动';
    act(() => firstSession.push('', partialText));
    expect(document.querySelector('.transcript-text .interim')?.textContent).toBe(partialText);
    expect(screen.queryByRole('button', { name: '发送回答' })?.hasAttribute('disabled')).toBe(false);

    const finalText = '我负责上海区域新客拉新活动，把首单转化率从 12% 提升到 19%，新客成本降低 18%';
    act(() => firstSession.push(finalText, ''));
    await waitFor(() => {
      expect(document.querySelector('.transcript-text')?.textContent).toContain(finalText);
      expect(document.querySelector('.transcript-text .interim')).toBeFalsy();
    });

    // 没有点击发送：等待 3 秒静默后自动提交
    await waitFor(
      () => {
        expect(
          [...document.querySelectorAll('.message-row.candidate .candidate-bubble')].some((node) =>
            (node.textContent ?? '').includes('首单转化率从 12% 提升到 19%'),
          ),
        ).toBe(true);
      },
      { timeout: 6500 },
    );
    expect(firstSession.aborted).toBe(false);

    // 本地引擎生成下一题，面试官语音结束后麦克风自动重新开启，等待下一轮回答
    await waitFor(
      () => {
        expect(document.querySelectorAll('.message-row.interviewer.kind-question').length).toBe(2);
        expect(document.querySelector('.typing-row')).toBeFalsy();
      },
      { timeout: 9000 },
    );
    await waitFor(
      () => {
        expect(mocks.sessions.length).toBeGreaterThanOrEqual(2);
        expect(mocks.sessions[1].started).toBe(true);
        expect(screen.getByText(/正在聆听你的回答/)).toBeInTheDocument();
      },
      { timeout: 6000 },
    );
    expect(mocks.ttsCalls.length).toBeGreaterThanOrEqual(2);
    // 实时转写区已清空，不会残留上一轮回答
    expect(document.querySelector('.transcript-text')).toBeFalsy();

    await user.click(screen.getByRole('button', { name: /结束面试/ }));
    await user.click(await screen.findByRole('button', { name: '结束并查看报告' }));
    expect(await screen.findByText('本场综合得分', {}, { timeout: 10000 })).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem('daomian.archives.v1') ?? '[]');
    expect(saved).toHaveLength(1);
    expect(saved[0].interviewMode).toBe('video');
    expect(saved[0].answers[0].answer).toBe(finalText);
    expect(saved[0].answers[0].type).toBe('intro');
  });

  it('麦克风暂停会保留已识别文字且不自动发送，继续语音后可以接着识别', async () => {
    const user = userEvent.setup();
    await enterVideoRoom(user);
    await waitFor(() => {
      expect(mocks.sessions.length).toBe(1);
      expect(screen.getByText(/正在聆听你的回答/)).toBeInTheDocument();
    });
    const first = mocks.sessions[0];
    act(() => first.push('我负责上海区域新客拉新', '活动'));
    await waitFor(() => {
      expect(document.querySelector('.transcript-text')?.textContent).toContain('我负责上海区域新客拉新活动');
    });

    await user.click(screen.getByRole('button', { name: '暂停语音回答' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '继续语音回答' })).toBeInTheDocument();
      expect(screen.getByText('已暂停')).toBeInTheDocument();
      expect(document.querySelector('.live-transcript.is-listening')).toBeFalsy();
    });
    expect(document.querySelector('.transcript-text')?.textContent).toContain('我负责上海区域新客拉新活动');
    await new Promise((resolve) => setTimeout(resolve, 3300));
    expect(document.querySelectorAll('.message-row.candidate .candidate-bubble')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: '继续语音回答' }));
    await waitFor(() => {
      expect(mocks.sessions.length).toBe(2);
      expect(mocks.sessions[1].started).toBe(true);
      expect(document.querySelector('.live-transcript.is-listening')).toBeTruthy();
      expect(screen.getByText(/已识别到回答/)).toBeInTheDocument();
    });
    act(() => mocks.sessions[1].push('把首单转化率从 12% 提升到 19%', ''));
    await waitFor(() => {
      expect(document.querySelector('.transcript-text')?.textContent).toContain(
        '我负责上海区域新客拉新活动把首单转化率从 12% 提升到 19%',
      );
    });
    expect(screen.getByRole('button', { name: '发送回答' })).toBeEnabled();
  });
});
