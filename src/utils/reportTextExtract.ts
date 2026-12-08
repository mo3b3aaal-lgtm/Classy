/**
 * Turns a picked old report into the plain text the backfill parser reads.
 *
 * The reports Classy writes are PDFs with a real text layer, and that is the only
 * shape we can read exactly. A photo of a paper report has no text layer, so it is
 * refused by name instead of being guessed at.
 *
 * The text is rebuilt the way a person reads the page: runs that share a baseline
 * are one line, left to right. The parser keys on the ISO date, the clock time and
 * the counters, and those only line up when the page is put back together this way.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf';

export type ReportReadErrorCode = 'image' | 'empty' | 'broken' | 'password';

export class ReportReadError extends Error {
  code: ReportReadErrorCode;
  constructor(code: ReportReadErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'ReportReadError';
  }
}

export function isPdfFile(file: File): boolean {
  const name = file?.name || '';
  return /\.pdf$/i.test(name) || file?.type === 'application/pdf';
}

interface TextRun {
  x: number;
  y: number;
  str: string;
}

/** Runs that share a baseline become one line, left to right, top to bottom. */
function rebuildLines(items: unknown[]): string {
  const lines: Array<{ y: number; runs: TextRun[] }> = [];
  for (const raw of items) {
    const item = raw as { str?: unknown; transform?: number[] };
    if (!item || typeof item.str !== 'string' || !item.str) continue;
    const x = item.transform ? Number(item.transform[4]) : 0;
    const y = item.transform ? Math.round(Number(item.transform[5])) : 0;
    let line = lines.find((l) => Math.abs(l.y - y) <= 1);
    if (!line) {
      line = { y, runs: [] };
      lines.push(line);
    }
    line.runs.push({ x, y, str: item.str });
  }
  lines.sort((a, b) => b.y - a.y);
  return lines
    .map((l) =>
      l.runs
        .sort((a, b) => a.x - b.x)
        .map((r) => r.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join('\n');
}

export async function extractReportText(file: File): Promise<string> {
  if (!isPdfFile(file)) {
    throw new ReportReadError('image', 'الملف ده مش PDF');
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new ReportReadError('broken', 'مقدرتش أقرا الملف');
  }

  let doc: PDFDocumentProxy;
  try {
    // Loaded only when a report is actually picked: the reader is a megabyte the rest
    // of the app never needs, and his phone should not pay for it at every start.
    const [pdfjsLib, workerModule] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.js?url'),
    ]);
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
    doc = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false }).promise;
  } catch (err) {
    const name = String((err as { name?: string })?.name || '');
    if (/password/i.test(name)) {
      throw new ReportReadError('password', 'الملف محمي بكلمة سر');
    }
    throw new ReportReadError('broken', 'الملف تالف أو مش PDF سليم');
  }

  const pages: string[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(rebuildLines(content.items as unknown[]));
    }
  } finally {
    await doc.destroy().catch(() => undefined);
  }

  const text = pages.join('\n');
  if (!text.trim()) {
    throw new ReportReadError('empty', 'مفيش نص في الملف ده');
  }
  return text;
}
