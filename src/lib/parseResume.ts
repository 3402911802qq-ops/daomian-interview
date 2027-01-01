export const RESUME_ACCEPT = '.pdf,.docx,.txt,.md,.markdown';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function getExtension(filename: string): string {
  const index = filename.lastIndexOf('.');
  return index >= 0 ? filename.slice(index + 1).toLowerCase() : '';
}

function normalizeExtractedText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractPdf(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data });
  const doc = await loadingTask.promise;
  const pages: string[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      let pageText = '';
      for (const item of content.items) {
        if ('str' in item) {
          pageText += item.str;
          if (item.hasEOL) pageText += '\n';
        }
      }
      pages.push(pageText.trim());
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }
  return pages.join('\n\n');
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = (await import('mammoth/mammoth.browser.js')).default;
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

/** 从上传文件中提取纯文本简历。所有解析都在浏览器本地完成。 */
export async function extractResumeText(file: File): Promise<string> {
  if (file.size === 0) {
    throw new Error('文件是空的，请重新选择。');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('文件超过 10MB，请压缩后再上传，或直接粘贴简历文本。');
  }
  const ext = getExtension(file.name);
  let raw: string;
  try {
    if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
      raw = await file.text();
    } else if (ext === 'docx') {
      raw = await extractDocx(file);
    } else if (ext === 'pdf') {
      raw = await extractPdf(file);
    } else if (ext === 'doc') {
      throw new Error('暂不支持旧版 .doc，请在 Word 中另存为 .docx 或 PDF 后再上传。');
    } else {
      throw new Error('仅支持 PDF、DOCX、TXT、Markdown 格式。');
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('暂不支持')) throw error;
    if (error instanceof Error && error.message.startsWith('仅支持')) throw error;
    throw new Error('文件解析失败，可能是文件损坏或格式特殊。请尝试另存为 PDF，或直接粘贴文本。');
  }
  const text = normalizeExtractedText(raw);
  if (Array.from(text).length < 20) {
    throw new Error('没有读到足够的文字。扫描版 PDF 需要先做 OCR，或者直接粘贴简历文本。');
  }
  return text;
}
