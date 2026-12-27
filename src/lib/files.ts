import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth/mammoth.browser.min.js';
import type { DocumentItem } from '../types';
import { fileToDataUrl, uid } from './utils';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export const MAX_FILE_SIZE = 30 * 1024 * 1024;

export function fileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

export function isTextLike(name: string, mime = ''): boolean {
  const ext = fileExtension(name);
  return (
    mime.startsWith('text/') ||
    ['txt', 'md', 'markdown', 'csv', 'json', 'xml', 'html', 'htm', 'tex', 'log', 'yml', 'yaml', 'srt', 'vtt'].includes(ext)
  );
}

export async function extractTextFromFile(file: File): Promise<string> {
  const ext = fileExtension(file.name);
  const mime = file.type || '';

  if (isTextLike(file.name, mime)) {
    return (await file.text()).trim();
  }

  if (ext === 'pdf' || mime === 'application/pdf') {
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      let line = '';
      const lines: string[] = [];
      for (const item of content.items as Array<{ str?: string; hasEOL?: boolean }>) {
        line += item.str || '';
        if (item.hasEOL) {
          lines.push(line.trim());
          line = '';
        } else {
          line += ' ';
        }
      }
      if (line.trim()) lines.push(line.trim());
      pages.push(lines.join('\n'));
    }
    const text = pages.join('\n\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) {
      throw new Error('PDF này có thể là bản scan (hình ảnh) nên không trích xuất được chữ. Hãy dùng PDF có lớp văn bản hoặc nhập văn bản thủ công.');
    }
    return text;
  }

  if (ext === 'docx' || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const text = String(result.value || '').trim();
    if (!text) throw new Error('Tệp DOCX không có nội dung văn bản.');
    return text;
  }

  if (ext === 'doc') {
    throw new Error('Tệp .doc cũ chưa được hỗ trợ. Hãy lưu lại thành .docx hoặc PDF rồi thử lại.');
  }

  throw new Error(`Chưa hỗ trợ đọc văn bản từ tệp .${ext || 'này'}. Hỗ trợ: PDF, DOCX, TXT, MD, CSV, JSON, HTML.`);
}

export async function createDocumentItem(file: File): Promise<DocumentItem> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`Tệp "${file.name}" vượt quá 30 MB.`);
  }
  let text: string | undefined;
  try {
    text = await extractTextFromFile(file);
  } catch (error) {
    // Still allow storing non-text files (images, audio...) in the library.
    if (isTextLike(file.name, file.type) || ['pdf', 'docx', 'doc'].includes(fileExtension(file.name))) {
      throw error;
    }
  }
  let dataUrl: string | undefined;
  try {
    dataUrl = await fileToDataUrl(file);
  } catch {
    dataUrl = undefined;
  }
  return {
    id: uid('doc'),
    name: file.name,
    type: file.type || fileExtension(file.name) || 'application/octet-stream',
    size: file.size,
    text,
    dataUrl,
    addedAt: new Date().toISOString(),
  };
}

export function guessMimeFromName(name: string): string {
  const ext = fileExtension(name);
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    ogg: 'audio/ogg',
    webm: 'audio/webm',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    txt: 'text/plain',
    md: 'text/markdown',
    json: 'application/json',
  };
  return map[ext] || 'application/octet-stream';
}
