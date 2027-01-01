// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { extractResumeText } from './parseResume';

describe('简历文件解析', () => {
  it('读取 TXT 简历并规整空白', async () => {
    const file = new File(['张三\n\n\n负责社群运营，把复购率从 18% 提升到 26%。  \n'], 'resume.txt', {
      type: 'text/plain',
    });
    const text = await extractResumeText(file);
    expect(text).toContain('张三');
    expect(text).toContain('复购率从 18% 提升到 26%');
    expect(text).not.toContain('\n\n\n');
  });

  it('在浏览器端解析 DOCX 简历', async () => {
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ children: [new TextRun('李四 · 商家运营候选人')] }),
            new Paragraph({ children: [new TextRun('负责 12 家门店的动销提升，把动销率从 52% 提升到 71%。')] }),
          ],
        },
      ],
    });
    const buffer = await Packer.toBuffer(doc);
    const file = new File([new Uint8Array(buffer)], 'resume.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const text = await extractResumeText(file);
    expect(text).toContain('李四');
    expect(text).toContain('动销率从 52% 提升到 71%');
  });

  it('对旧版 .doc 和空文件给出清晰提示', async () => {
    const docFile = new File(['legacy'], 'resume.doc', { type: 'application/msword' });
    await expect(extractResumeText(docFile)).rejects.toThrow(/暂不支持旧版/);
    const empty = new File([], 'resume.txt', { type: 'text/plain' });
    await expect(extractResumeText(empty)).rejects.toThrow(/文件是空的/);
  });
});
