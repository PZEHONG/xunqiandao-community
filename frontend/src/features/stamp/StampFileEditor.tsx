import { useEffect, useRef, useState, type PointerEvent } from 'react';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import AddCircleOutlineRounded from '@mui/icons-material/AddCircleOutlineRounded';
import NavigateBeforeRounded from '@mui/icons-material/NavigateBeforeRounded';
import NavigateNextRounded from '@mui/icons-material/NavigateNextRounded';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { downloadBlob, type StampSettings } from './stampArtwork';
import { StampRange } from './StampDesigner';
import { StampDisclaimer } from './StampDisclaimer';
import {
  DEFAULT_STAMP_SIZE, exportStampedFile, keepStampOnPage, openStampFile, previewStampPage, stampPreview, stampSize,
  type PagePreview, type StampFile, type StampPosition,
} from './stampDocument';

const acceptedFiles = '.pdf,.png,.jpg,.jpeg,.webp,.bmp,.gif,.avif';

function DocumentCanvas({ canvas }: { canvas: HTMLCanvasElement }) {
  const slot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = slot.current;
    element?.replaceChildren(canvas);
    return () => { if (element?.contains(canvas)) element.replaceChildren(); };
  }, [canvas]);
  return <div ref={slot} className="stamp-document-canvas" aria-hidden="true" />;
}

function LoadedFile({ original, settings }: { original: File; settings: StampSettings }) {
  const [source, setSource] = useState<StampFile>();
  const [preview, setPreview] = useState<PagePreview & { page: number }>();
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  const [confirmingDownload, setConfirmingDownload] = useState(false);
  const [marks, setMarks] = useState<StampPosition[]>([]);
  const [selectedID, setSelectedID] = useState<number>();
  const nextID = useRef(1);
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; id: number; offsetX: number; offsetY: number } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void openStampFile(original, controller.signal).then(result => {
      if (!controller.signal.aborted) setSource(result);
    }, problem => {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : '无法打开文件。');
    });
    return () => controller.abort();
  }, [original]);

  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    void previewStampPage(source, page, controller.signal).then(result => {
      if (!controller.signal.aborted) setPreview({ ...result, page });
    }, () => {
      if (!controller.signal.aborted) setError('无法预览该页，请切换页面或更换文件。');
    });
    return () => controller.abort();
  }, [source, page]);

  const visible = preview?.page === page ? preview : undefined;
  const selected = marks.find(mark => mark.page === page && mark.id === selectedID);
  const totalPages = source?.kind === 'pdf' ? source.pdf.numPages : 1;
  const visibleMarks = marks.filter(mark => mark.page === page);

  function changePage(next: number) {
    setError('');
    setSelectedID(undefined);
    setPage(next);
  }

  function addMark() {
    if (!visible || exporting) return;
    const id = nextID.current++;
    const position = keepStampOnPage(0.5, 0.5, DEFAULT_STAMP_SIZE, visible.width, visible.height);
    const mark = { ...position, id, page, size: DEFAULT_STAMP_SIZE, artwork: settings, preview: stampPreview(settings) };
    setMarks(previous => [...previous, mark]);
    setSelectedID(id);
    setStatus('');
  }

  function updateMark(id: number, update: Partial<Pick<StampPosition, 'x' | 'y' | 'size'>>) {
    if (!visible || exporting) return;
    setMarks(previous => previous.map(mark => {
      if (mark.id !== id) return mark;
      const next = { ...mark, ...update };
      return { ...next, ...keepStampOnPage(next.x, next.y, next.size, visible.width, visible.height) };
    }));
    setStatus('');
  }

  function removeMark(id: number) {
    setMarks(previous => previous.filter(mark => mark.id !== id));
    setSelectedID(undefined);
    setStatus('');
  }

  function beginDrag(event: PointerEvent<HTMLButtonElement>, mark: StampPosition) {
    const box = surface.current?.getBoundingClientRect();
    if (!box || exporting || event.button !== 0) return;
    setSelectedID(mark.id);
    drag.current = {
      id: mark.id, pointer: event.pointerId,
      offsetX: (event.clientX - box.left) / box.width - mark.x,
      offsetY: (event.clientY - box.top) / box.height - mark.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function dragMark(event: PointerEvent<HTMLButtonElement>) {
    const box = surface.current?.getBoundingClientRect();
    const gesture = drag.current;
    if (!box || !gesture || gesture.pointer !== event.pointerId) return;
    updateMark(gesture.id, {
      x: (event.clientX - box.left) / box.width - gesture.offsetX,
      y: (event.clientY - box.top) / box.height - gesture.offsetY,
    });
  }

  async function saveFile() {
    if (!source || exporting || !marks.length) return;
    setExporting(true);
    setStatus('');
    try {
      const { blob, filename } = await exportStampedFile(original, source, marks);
      downloadBlob(blob, filename);
      setStatus('已导出，可在浏览器下载记录中查看。');
    } catch (problem) {
      const encrypted = problem instanceof Error && problem.message.startsWith('这个 PDF');
      setStatus(encrypted ? problem.message : '导出失败，请重试或更换文件。');
    } finally {
      setExporting(false);
    }
  }

  return <>
    <div className="stamp-file-meta">
      <span><DescriptionOutlined /> <span title={original.name}>{original.name}</span></span>
      {totalPages > 1 && <div className="stamp-paginator" aria-label="PDF 分页">
        <button className="stamp-icon" type="button" aria-label="上一页" disabled={page === 1 || exporting} onClick={() => changePage(page - 1)}><NavigateBeforeRounded /></button>
        <span aria-live="polite">{page} / {totalPages}</span>
        <button className="stamp-icon" type="button" aria-label="下一页" disabled={page === totalPages || exporting} onClick={() => changePage(page + 1)}><NavigateNextRounded /></button>
      </div>}
    </div>

    <div className="stamp-file-view">
      {error && <p role="alert" className="stamp-error">{error}</p>}
      {!visible && !error && <p role="status">正在打开预览…</p>}
      {visible && <div
        className="stamp-document"
        ref={surface}
        style={{ aspectRatio: visible.width + ' / ' + visible.height, width: 'min(100%, ' + Math.max(1, Math.round(570 * visible.width / visible.height)) + 'px)' }}
      >
        <DocumentCanvas canvas={visible.canvas} />
        {visibleMarks.map((mark, index) => <button
          className="stamp-position"
          type="button"
          key={mark.id}
          aria-label={'第 ' + page + ' 页的印章 ' + (index + 1)}
          aria-pressed={mark.id === selectedID}
          style={{ left: mark.x * 100 + '%', top: mark.y * 100 + '%', width: stampSize(mark.size, visible.width, visible.height) / visible.width * 100 + '%' }}
          disabled={exporting}
          onClick={() => setSelectedID(mark.id)}
          onPointerDown={event => beginDrag(event, mark)}
          onPointerMove={dragMark}
          onLostPointerCapture={() => { drag.current = null; }}
          onKeyDown={event => {
            const step = event.shiftKey ? 0.025 : 0.005;
            const directions: Record<string, [number, number]> = {
              ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
            };
            const direction = directions[event.key];
            if (direction) {
              event.preventDefault();
              updateMark(mark.id, { x: mark.x + direction[0], y: mark.y + direction[1] });
            } else if (event.key === 'Delete' || event.key === 'Backspace') {
              event.preventDefault();
              removeMark(mark.id);
            }
          }}
        ><img src={mark.preview} alt="" draggable={false} /></button>)}
      </div>}
    </div>

    <div className="stamp-placement">
      <div className="stamp-placement-summary">
        <button className="stamp-quiet" type="button" disabled={!visible || exporting} onClick={addMark}><AddCircleOutlineRounded /> 在页面中央盖章</button>
        <span aria-live="polite">共 {marks.length} 枚印章</span>
      </div>
      {selected && <div className="stamp-placement-actions">
        <StampRange label="印章大小" min={5} max={80} value={selected.size} unit="%" onChange={size => updateMark(selected.id, { size })} />
        <button className="stamp-quiet stamp-danger" type="button" disabled={exporting} onClick={() => removeMark(selected.id)}><DeleteOutlineRounded /> 移除</button>
      </div>}
    </div>

    <div className="stamp-file-footer">
      <p>{status || '拖动印章可移动，选中后可调整大小。'}</p>
      <button className="stamp-primary" type="button" aria-haspopup="dialog" disabled={!marks.length || exporting} onClick={() => setConfirmingDownload(true)}>
        <FileDownloadOutlined /> {exporting ? '正在导出…' : '下载盖章文件'}
      </button>
    </div>
    <span className="stamp-sr-only" role="status">{status}</span>
    {confirmingDownload && <StampDisclaimer onClose={() => setConfirmingDownload(false)} onConfirm={() => void saveFile()} />}
  </>;
}

export function StampFileEditor({ settings }: { settings: StampSettings }) {
  const [upload, setUpload] = useState<{ revision: number; file: File }>();
  const [dropActive, setDropActive] = useState(false);
  const [choiceError, setChoiceError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  function choose(files: FileList | null) {
    if (!files?.length) return;
    if (files.length !== 1) {
      setChoiceError('每次请选择一个 PDF 或图片。');
      return;
    }
    const file = files[0];
    setChoiceError('');
    setUpload(previous => ({ revision: (previous?.revision ?? 0) + 1, file }));
  }

  return <section className="stamp-panel stamp-file" aria-labelledby="stamp-file-heading">
    <div className="stamp-panel-head">
      <h2 id="stamp-file-heading">文件盖章</h2>
      {upload && <button type="button" className="stamp-quiet" onClick={() => input.current?.click()}><CloudUploadOutlined /> 更换文件</button>}
    </div>
    <input className="stamp-sr-only" aria-label="选择 PDF 或图片" tabIndex={-1} ref={input} type="file" accept={acceptedFiles} onChange={event => {
      choose(event.target.files);
      event.target.value = '';
    }} />
    {choiceError && <p className="stamp-error" role="alert">{choiceError}</p>}
    {upload ? <LoadedFile key={upload.revision} original={upload.file} settings={settings} /> : <>
      <div
        className={'stamp-upload' + (dropActive ? ' is-dragging' : '')}
        onDragOver={event => { event.preventDefault(); setDropActive(true); }}
        onDragLeave={event => { if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDropActive(false); }}
        onDrop={event => { event.preventDefault(); setDropActive(false); choose(event.dataTransfer.files); }}
      >
        <span className="stamp-upload-icon"><CloudUploadOutlined /></span>
        <h3>上传 PDF 或图片</h3>
        <p>拖放文件到这里，或点击下方按钮选择。</p>
        <button className="stamp-primary" type="button" onClick={() => input.current?.click()}>选择文件</button>
        <span className="stamp-file-types">PDF、PNG、JPG、WebP、BMP、GIF、AVIF · 最大 64 MB</span>
      </div>
      <div className="stamp-upload-guide">
        <DescriptionOutlined />
        <p>上传后点击「在页面中央盖章」添加印章，再拖动印章调整位置。PDF 支持逐页盖章。</p>
      </div>
    </>}
  </section>;
}
