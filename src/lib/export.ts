import { DIMENSIONS, LEVEL_NAMES, ROLES } from '../data/roles';
import type { InterviewArchive, MemoryProfile } from '../types';
import { downloadText, formatDate, formatDuration } from './utils';

function reportMarkdown(archive: InterviewArchive): string {
  const role = ROLES[archive.role];
  const lines: string[] = [];
  lines.push('# 到面 · 面试评估报告');
  lines.push('');
  lines.push(`- 目标岗位：${role.name}`);
  lines.push(`- 经验层级：${LEVEL_NAMES[archive.level]}`);
  lines.push(`- 面试时间：${formatDate(archive.createdAt)}`);
  lines.push(`- 用时：${formatDuration(archive.durationSec)}`);
  lines.push(`- 完成轮次：${archive.report.completedRounds} / ${archive.report.plannedRounds}${archive.report.earlyEnded ? '（提前结束）' : ''}`);
  lines.push(`- 综合得分：**${archive.report.overall} / 100**`);
  lines.push(`- 评估结论：**${archive.report.verdict.label}**`);
  lines.push('');
  lines.push('## 面试官总评');
  lines.push('');
  lines.push(archive.report.verdict.summary);
  lines.push('');
  lines.push('## 能力维度');
  lines.push('');
  lines.push('| 维度 | 得分 | 评估 |');
  lines.push('| --- | ---: | --- |');
  for (const item of archive.report.dimensions) {
    lines.push(`| ${DIMENSIONS[item.key].label} | ${item.score} | ${item.comment} |`);
  }
  lines.push('');
  lines.push('## 做得好的地方');
  lines.push('');
  for (const item of archive.report.strengths) {
    lines.push(`- **${DIMENSIONS[item.key].label} · ${item.title}**：${item.detail}`);
  }
  lines.push('');
  lines.push('## 待提升的地方');
  lines.push('');
  for (const item of archive.report.gaps) {
    lines.push(`- **${DIMENSIONS[item.key].label} · ${item.title}**：${item.detail}`);
  }
  lines.push('');
  lines.push('## 下一步训练');
  lines.push('');
  archive.report.nextSteps.forEach((step, index) => {
    lines.push(`${index + 1}. ${step}`);
  });
  lines.push('');
  lines.push('## 面试问答逐题复盘');
  lines.push('');
  archive.answers.forEach((item, index) => {
    lines.push(
      `### ${index + 1}. 第 ${item.round} 轮 · ${item.title}${item.kind === 'followup' ? '（追问）' : ''}`,
    );
    lines.push('');
    lines.push(`**面试官提问**：${item.prompt}`);
    lines.push('');
    lines.push('**我的回答**');
    lines.push('');
    lines.push(`> ${item.answer.replace(/\n/g, '\n> ')}`);
    lines.push('');
    lines.push(`**本题估分**：${item.evaluation.score} / 100`);
    lines.push('');
    lines.push('**亮点**');
    item.evaluation.strengths.forEach((text) => lines.push(`- ${text}`));
    lines.push('');
    lines.push('**可以更好**');
    item.evaluation.improvements.forEach((text) => lines.push(`- ${text}`));
    lines.push('');
    if (item.coach && item.coach.length > 0) {
      lines.push('**参考思路**');
      item.coach.forEach((text) => lines.push(`- ${text}`));
      lines.push('');
    }
  });
  lines.push('## 面试官记忆');
  lines.push('');
  lines.push(archive.memoryNote);
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('本报告由「到面」生成。本地引擎的估分用于练习参考，不等同于真实企业的录用决定。');
  lines.push('');
  return lines.join('\n');
}

function memoryMarkdown(archives: InterviewArchive[], profile: MemoryProfile): string {
  const lines: string[] = [];
  lines.push('# 到面 · 面试记忆档案');
  lines.push('');
  lines.push(`- 导出时间：${formatDate(new Date().toISOString())}`);
  lines.push(`- 模拟场次：${profile.sessionCount}`);
  lines.push(`- 平均得分：${profile.avgScore}`);
  lines.push(`- 累计作答：${profile.totalAnswers} 次`);
  lines.push('');
  lines.push('## 长期记忆摘要');
  lines.push('');
  profile.insights.forEach((insight) => lines.push(`- ${insight}`));
  lines.push('');
  lines.push('## 能力维度平均分');
  lines.push('');
  for (const key of Object.keys(profile.dimensionAverages) as (keyof typeof profile.dimensionAverages)[]) {
    lines.push(`- ${DIMENSIONS[key].label}：${profile.dimensionAverages[key]}`);
  }
  lines.push('');
  lines.push('## 历次面试记录');
  lines.push('');
  [...archives]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .forEach((archive, index) => {
      lines.push(`### ${index + 1}. ${formatDate(archive.createdAt)} · ${ROLES[archive.role].name}`);
      lines.push('');
      lines.push(`- 得分：${archive.report.overall} / 100（${archive.report.verdict.label}）`);
      lines.push(`- 用时：${formatDuration(archive.durationSec)}；完成 ${archive.report.completedRounds} / ${archive.report.plannedRounds} 轮`);
      lines.push(`- 总评：${archive.report.verdict.summary}`);
      lines.push(`- 记忆点：${archive.memoryNote}`);
      lines.push('');
      archive.answers.forEach((item, answerIndex) => {
        lines.push(`${answerIndex + 1}. **${item.title}**（${item.evaluation.score} 分）`);
        lines.push(`   - 问：${item.prompt}`);
        lines.push(`   - 答：${item.answer.replace(/\n/g, ' ')}`);
      });
      lines.push('');
    });
  lines.push('---');
  lines.push('');
  lines.push('所有记录仅保存在导出时所在的浏览器中；本文件为手动导出的备份。');
  lines.push('');
  return lines.join('\n');
}

export function downloadReportMarkdown(archive: InterviewArchive): void {
  const filename = `到面面试报告-${ROLES[archive.role].shortName}-${formatDate(archive.createdAt, false).replace(/\./g, '-')}.md`;
  downloadText(filename, reportMarkdown(archive), 'text/markdown;charset=utf-8');
}

export function downloadMemoryMarkdown(archives: InterviewArchive[], profile: MemoryProfile): void {
  const date = formatDate(new Date().toISOString(), false).replace(/\./g, '-');
  downloadText(
    `到面面试记忆档案-${date}.md`,
    memoryMarkdown(archives, profile),
    'text/markdown;charset=utf-8',
  );
}

export function serializeArchives(archives: InterviewArchive[]): string {
  return JSON.stringify(
    {
      app: 'daomian-interview',
      version: 1,
      exportedAt: new Date().toISOString(),
      archives,
    },
    null,
    2,
  );
}

function splitPlaceholderRuns(
  text: string,
  base: { size?: number; bold?: boolean },
  docx: typeof import('docx'),
): import('docx').TextRun[] {
  const { TextRun } = docx;
  const parts = text.split(/(【[^】]*】)/g).filter((part) => part.length > 0);
  return parts.map(
    (part) =>
      new TextRun({
        text: part,
        font: 'Microsoft YaHei',
        size: base.size ?? 21,
        bold: base.bold || (part.startsWith('【') && part.endsWith('】')),
        color: part.startsWith('【') && part.endsWith('】') ? 'B45309' : '1F2933',
      }),
  );
}

/** 把简历改写稿导出为可继续编辑的 Word 文档，待补充占位会以橙色标记。 */
export async function downloadRevisedResumeDocx(text: string, filename: string): Promise<void> {
  const docx = await import('docx');
  const { AlignmentType, BorderStyle, Document, Packer, Paragraph, TextRun } = docx;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const firstContentIndex = lines.findIndex((line) => line.trim().length > 0);
  const sectionRegex = /^(个人简介|自我评价|工作经历|项目经历|实习经历|教育经历|技能与证书|技能|证书|个人信息|求职意向|【.*】)$/;
  const children: import('docx').Paragraph[] = [];

  lines.forEach((rawLine, index) => {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      children.push(new Paragraph({ children: [new TextRun({ text: '', size: 10 })] }));
      return;
    }
    if (index === firstContentIndex) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 160 },
          children: [new TextRun({ text: line.trim(), font: 'Microsoft YaHei', size: 34, bold: true, color: '173F34' })],
        }),
      );
      return;
    }
    if (sectionRegex.test(line.trim())) {
      children.push(
        new Paragraph({
          spacing: { before: 260, after: 100 },
          border: { bottom: { color: 'D9D4C8', style: BorderStyle.SINGLE, size: 6, space: 4 } },
          children: [new TextRun({ text: line.trim(), font: 'Microsoft YaHei', size: 24, bold: true, color: '173F34' })],
        }),
      );
      return;
    }
    if (/^[-•*·●○▪▫]\s+/.test(line.trim())) {
      children.push(
        new Paragraph({
          spacing: { after: 80 },
          indent: { left: 360, hanging: 180 },
          children: [
            new TextRun({ text: '• ', font: 'Microsoft YaHei', size: 21, bold: true, color: 'E8A23A' }),
            ...splitPlaceholderRuns(line.trim().replace(/^[-•*·●○▪▫]\s+/, ''), {}, docx),
          ],
        }),
      );
      return;
    }
    children.push(
      new Paragraph({
        spacing: { after: 80 },
        children: splitPlaceholderRuns(line.trim(), {}, docx),
      }),
    );
  });

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: 'Microsoft YaHei', size: 21, color: '1F2933' },
          paragraph: { spacing: { line: 320 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
