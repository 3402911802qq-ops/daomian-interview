import { describe, expect, it } from 'vitest';
import { cleanRecognizedText, joinTranscript } from './localSpeech';

describe('离线语音识别文本整理', () => {
  it('去掉中文词语之间由识别引擎添加的空格', () => {
    expect(cleanRecognizedText('我 负责 上海 区域 的 拉新 活动')).toBe('我负责上海区域的拉新活动');
    expect(cleanRecognizedText('把 首单 转化率 从 百分之十二 提升 到 百分之十九')).toBe(
      '把首单转化率从百分之十二提升到百分之十九',
    );
  });

  it('中英混排时保留英文单词之间的空格', () => {
    expect(cleanRecognizedText('gmv 提升 到 100 万')).toBe('gmv提升到100万');
    expect(cleanRecognizedText('roi 和 ltv')).toBe('roi和ltv');
    expect(cleanRecognizedText('roi ltv')).toBe('roi ltv');
  });

  it('连续片段按语言习惯拼接', () => {
    expect(joinTranscript('我负责上海区域', '的拉新活动')).toBe('我负责上海区域的拉新活动');
    expect(joinTranscript('', '第一段')).toBe('第一段');
    expect(joinTranscript('达到', '')).toBe('达到');
    expect(joinTranscript('goal', 'setting')).toBe('goal setting');
  });
});
