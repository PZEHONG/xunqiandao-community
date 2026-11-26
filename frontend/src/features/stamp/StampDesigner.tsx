import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { canvasBlob, contractTitleSpread, defaultStamp, downloadBlob, renderStamp, type StampSettings } from './stampArtwork';

const sections = ['内容', '字号', '字距 / 位置', '字体', '外观'] as const;

export function StampRange({ label, value, min, max, unit = '', step = 1, onChange }: {
  label: string; value: number; min: number; max: number; unit?: string; step?: number; onChange: (value: number) => void;
}) {
  const id = useId();
  return <div className="stamp-control">
    <label htmlFor={id}>{label}</label>
    <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={event => onChange(event.target.valueAsNumber)} />
    <output htmlFor={id}>{value}{unit}</output>
  </div>;
}

function Select({ label, value, onChange, children }: {
  label: string; value: string; onChange: (value: string) => void; children: ReactNode;
}) {
  const id = useId();
  return <div className="stamp-control stamp-select">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
  </div>;
}


function TextField({ label, value, placeholder, maxLength, onChange }: {
  label: string; value: string; placeholder: string; maxLength: number; onChange: (value: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return <div className="stamp-control stamp-text">
    <label htmlFor={id}>{label}</label>
    <input id={id} ref={input} value={value} placeholder={placeholder} maxLength={maxLength} onChange={event => onChange(event.target.value)} />
    <button type="button" className="stamp-icon" aria-label={(value ? '清空' : '添加') + label} onClick={() => {
      if (value) onChange('');
      input.current?.focus();
    }}>{value ? <CloseRounded /> : <AddRounded />}</button>
  </div>;
}

export function StampDesigner({ settings, setSettings }: {
  settings: StampSettings; setSettings: (settings: StampSettings) => void;
}) {
  const [section, setSection] = useState<typeof sections[number]>('内容');
  const [transparent, setTransparent] = useState(true);
  const [isExporting, setExporting] = useState(false);
  const [status, setStatus] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvas.current) renderStamp(canvas.current, settings, transparent);
  }, [settings, transparent]);

  function update<Key extends keyof StampSettings>(key: Key, value: StampSettings[Key]) {
    setSettings({ ...settings, [key]: value });
  }

  function range(key: { [Key in keyof StampSettings]: StampSettings[Key] extends number ? Key : never }[keyof StampSettings], label: string, min: number, max: number, unit?: string, step?: number) {
    return <StampRange label={label} value={Math.min(settings[key], max)} min={min} max={max} unit={unit} step={step} onChange={value => update(key, value)} />;
  }

  function font(key: 'titleFont' | 'subtitleFont' | 'serialFont', label: string) {
    return <Select label={label} value={settings[key]} onChange={value => update(key, value as StampSettings[typeof key])}>
      <option value="song">宋体</option><option value="hei">黑体</option><option value="kai">楷体</option>
      {key === 'serialFont' && <option value="arial">Arial</option>}
    </Select>;
  }

  async function saveStamp() {
    setExporting(true);
    setStatus('');
    try {
      downloadBlob(await canvasBlob(renderStamp(document.createElement('canvas'), settings, transparent)), '印章.png');
      setStatus('已生成印章 PNG，可在浏览器下载记录中查看。');
    } catch {
      setStatus('无法生成印章，请重试。');
    } finally {
      setExporting(false);
    }
  }

  return <section className="stamp-panel stamp-designer" aria-labelledby="stamp-design-heading">
    <div className="stamp-panel-head">
      <h2 id="stamp-design-heading">设计印章</h2>
      <button className="stamp-quiet" type="button" onClick={() => {
        setSettings(defaultStamp);
        setTransparent(true);
        setStatus('');
      }}><RestartAltRounded /> 重置印章</button>
    </div>

    <div className={'stamp-artwork' + (transparent ? ' is-transparent' : '')}>
      <canvas ref={canvas} aria-label="印章实时预览" role="img" />
      <label className="stamp-background"><input type="checkbox" checked={transparent} onChange={event => setTransparent(event.target.checked)} /> 透明背景</label>
    </div>

    <p className="stamp-preset-note">{settings.subtitle.trim() ? '当前排版参考北京 42 mm 合同章' : '默认样式参考北京 42 mm 单位圆章'}</p>

    <div className="stamp-sections" role="group" aria-label="印章设置">
      {sections.map(item => <button type="button" key={item} aria-pressed={section === item} onClick={() => setSection(item)}>{item}</button>)}
    </div>
    <div className="stamp-settings">
      {section === '内容' && <>
        <TextField label="标题" value={settings.title} placeholder="输入印章标题" maxLength={24} onChange={value => update('title', value)} />
        <TextField label="副标题" value={settings.subtitle} placeholder="输入副标题（可选）" maxLength={24} onChange={value => update('subtitle', value)} />
        <TextField label="编号" value={settings.serial} placeholder="输入编号（可选）" maxLength={24} onChange={value => update('serial', value)} />
        <Select label="做旧仿真" value={String(settings.wear)} onChange={value => update('wear', Number(value))}>
          <option value="0">不开启</option><option value="18">轻度</option><option value="42">中度</option><option value="72">重度</option>
        </Select>
        <Select label="防伪线" value={settings.line} onChange={value => update('line', value as StampSettings['line'])}>
          <option value="off">不显示</option><option value="wave">波浪线</option><option value="zigzag">锯齿线</option>
        </Select>
        {settings.line !== 'off' && <>
          {range('lineLength', '线条长度', 60, 340)}
          {range('lineOffset', '线条位置', -45, 55)}
        </>}
      </>}
      {section === '字号' && <>
        {range('titleSize', '标题字高', 1.5, 9, ' mm', 0.1)}
        {range('subtitleSize', '副标题字高', 1, 8.5, ' mm', 0.1)}
        {range('serialSize', '编号字高', 0.7, 3, ' mm', 0.1)}
      </>}
      {section === '字距 / 位置' && <>
        {range('titleSpread', '标题环排角度', 35, settings.subtitle.trim() ? contractTitleSpread : 310, '°')}
        {range('titleRadius', '标题环排半径', 9, 18, ' mm', 0.05)}
        {range('subtitleSpacing', '副标题间距', 0, 1.5, ' mm', 0.05)}
        {range('subtitleY', '副标题上缘距章心', 4.5, 13.5, ' mm', 0.1)}
        {range('serialSpacing', '编号中心字距', 1, 3, ' mm', 0.1)}
        {range('serialRadius', '编号环排半径', 12, 19, ' mm', 0.1)}
      </>}
      {section === '字体' && <>
        {font('titleFont', '标题字体')}
        {font('subtitleFont', '副标题字体')}
        {font('serialFont', '编号字体')}
      </>}
      {section === '外观' && <>
        <label className="stamp-control stamp-select"><span>印章颜色</span><input type="color" value={settings.color} onChange={event => update('color', event.target.value)} /></label>
        {range('border', '边框宽度', 0, 2, ' mm', 0.1)}
        {range('star', '五角星直径', 0, 16, ' mm', 0.1)}
        {range('opacity', '墨迹不透明度', 10, 100, '%')}
      </>}
    </div>
    <div className="stamp-designer-footer">
      <button className="stamp-secondary" type="button" disabled={isExporting} onClick={() => void saveStamp()}><FileDownloadOutlined /> 生成印章 PNG</button>
      {status && <p className="stamp-status" role="status">{status}</p>}
    </div>
  </section>;
}
