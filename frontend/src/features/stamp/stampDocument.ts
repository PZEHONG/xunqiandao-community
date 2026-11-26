import type { PDFDocumentProxy } from 'pdfjs-dist';
import { canvasBlob, renderStamp, type StampSettings } from './stampArtwork';

export type StampFile = { kind: 'pdf'; pdf: PDFDocumentProxy } | { kind: 'image'; image: HTMLCanvasElement };
export type PagePreview = { canvas: HTMLCanvasElement; width: number; height: number };
export type StampPosition = { id: number; page: number; x: number; y: number; size: number; artwork: StampSettings; preview: string };

const MAX_FILE_SIZE = 64 * 1024 * 1024;
export const DEFAULT_STAMP_SIZE = 24;
const PDF_RESOURCES = import.meta.env.BASE_URL + 'pdf-assets/';

export async function openStampFile(file: File, signal: AbortSignal): Promise<StampFile> {
  if (file.size > MAX_FILE_SIZE) throw new Error('请选择 64 MB 以内的文件。');

  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const [{ getDocument, GlobalWorkerOptions }, { default: worker }] = await Promise.all([
      import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]);
    const data = new Uint8Array(await file.arrayBuffer());
    signal.throwIfAborted();
    GlobalWorkerOptions.workerSrc = worker;
    const task = getDocument({
      data,
      cMapUrl: PDF_RESOURCES + 'cmaps/',
      cMapPacked: true,
      standardFontDataUrl: PDF_RESOURCES + 'standard_fonts/',
      wasmUrl: PDF_RESOURCES + 'wasm/',
      iccUrl: PDF_RESOURCES + 'iccs/',
      isEvalSupported: false,
      enableXfa: false,
    });
    const destroy = () => { void task.destroy().catch(() => undefined); };
    signal.addEventListener('abort', destroy, { once: true });
    try {
      const pdf = await task.promise;
      signal.throwIfAborted();
      return { kind: 'pdf', pdf };
    } catch (error) {
      signal.removeEventListener('abort', destroy);
      destroy();
      if (signal.aborted) throw error;
      if (error instanceof Error && error.name === 'PasswordException') throw new Error('这个 PDF 需要密码，请先另存为可编辑的 PDF。');
      throw new Error('无法打开 PDF，请确认文件完整且可以正常阅读。');
    }
  }

  if (!/\.(png|jpe?g|webp|bmp|gif|avif)$/i.test(file.name) && !/^image\/(png|jpe?g|webp|bmp|gif|avif)$/i.test(file.type)) {
    throw new Error('请选择 PDF、PNG、JPG、WebP、BMP、GIF 或 AVIF 文件。');
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    if (image.naturalWidth * image.naturalHeight > 32_000_000 || Math.max(image.naturalWidth, image.naturalHeight) > 16000) {
      throw new Error('图片尺寸过大，请缩小后重新选择。');
    }
    const frame = createCanvas(image.naturalWidth, image.naturalHeight);
    frame.context.drawImage(image, 0, 0);
    return { kind: 'image', image: frame.canvas };
  } catch (error) {
    if (error instanceof Error && error.message.includes('尺寸过大')) throw error;
    throw new Error('无法打开图片，请确认格式正确且文件完整。');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('浏览器无法绘制文件。');
  return { canvas, context };
}

export async function previewStampPage(file: StampFile, pageNumber: number, signal: AbortSignal): Promise<PagePreview> {
  if (file.kind === 'image') {
    const { image } = file;
    const width = image.width;
    const height = image.height;
    const scale = Math.min(1, 1500 / Math.max(width, height));
    const { canvas, context } = createCanvas(width * scale, height * scale);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, width, height };
  }

  const page = await file.pdf.getPage(pageNumber);
  signal.throwIfAborted();
  const native = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 1500 / Math.max(native.width, native.height) });
  const { canvas } = createCanvas(viewport.width, viewport.height);
  const task = page.render({ canvas, viewport });
  const cancel = () => task.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await task.promise;
    return { canvas, width: native.width, height: native.height };
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

export function stampSize(size: number, width: number, height: number) {
  return Math.min(width, height) * size / 100;
}

export function keepStampOnPage(x: number, y: number, size: number, width: number, height: number) {
  const half = stampSize(size, width, height) / 2;
  const clamp = (position: number, margin: number) => Math.max(margin, Math.min(position, 1 - margin));
  return { x: clamp(x, half / width), y: clamp(y, half / height) };
}

export function stampPreview(artwork: StampSettings) {
  return renderStamp(document.createElement('canvas'), artwork).toDataURL('image/png');
}

export async function exportStampedFile(source: File, file: StampFile, marks: StampPosition[]) {
  const filename = source.name.replace(/\.[^.]+$/, '') + '-已盖章';
  if (file.kind === 'image') {
    const { image } = file;
    const { canvas, context } = createCanvas(image.width, image.height);
    context.drawImage(image, 0, 0);
    const stamp = document.createElement('canvas');
    for (const mark of marks) {
      const size = stampSize(mark.size, canvas.width, canvas.height);
      renderStamp(stamp, mark.artwork);
      context.drawImage(stamp, mark.x * canvas.width - size / 2, mark.y * canvas.height - size / 2, size, size);
    }
    return { blob: await canvasBlob(canvas), filename: filename + '.png' };
  }

  const { PDFDocument, radians } = await import('pdf-lib');
  let output;
  try {
    output = await PDFDocument.load(await source.arrayBuffer(), { updateMetadata: false });
  } catch (error) {
    if (error instanceof Error && error.message.includes('encrypted')) throw new Error('这个 PDF 禁止编辑，请先另存为可编辑的 PDF。');
    throw error;
  }
  const stamp = document.createElement('canvas');
  const pages = new Map<number, Awaited<ReturnType<typeof file.pdf.getPage>>>();
  for (const mark of marks) {
    const page = pages.get(mark.page) ?? await file.pdf.getPage(mark.page);
    pages.set(mark.page, page);
    const view = page.getViewport({ scale: 1 });
    const size = stampSize(mark.size, view.width, view.height);
    const left = view.width * mark.x - size / 2;
    const bottom = view.height * mark.y + size / 2;
    // The inverse PDF.js viewport handles crop-box offsets and page rotation.
    const [x, y] = view.convertToPdfPoint(left, bottom);
    const [rightX, rightY] = view.convertToPdfPoint(left + size, bottom);
    const edge = Math.hypot(rightX - x, rightY - y);
    const angle = Math.atan2(rightY - y, rightX - x);
    const ink = await canvasBlob(renderStamp(stamp, mark.artwork));
    const embedded = await output.embedPng(await ink.arrayBuffer());
    output.getPage(mark.page - 1).drawImage(embedded, { x, y, width: edge, height: edge, rotate: radians(angle) });
  }

  const bytes = await output.save({ updateFieldAppearances: false });
  return { blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), filename: filename + '.pdf' };
}
