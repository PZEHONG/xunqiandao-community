import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { StampDesigner } from './StampDesigner';
import { StampDisclaimer } from './StampDisclaimer';
import { StampFileEditor } from './StampFileEditor';
import { defaultStamp } from './stampArtwork';
import './stamp.css';

export default function InternshipStampPage() {
  const [settings, setSettings] = useState(defaultStamp);
  const [showDisclaimer, setShowDisclaimer] = useState(false);

  useEffect(() => {
    const title = document.title;
    document.title = '实习盖章 · 讯签到';
    window.scrollTo(0, 0);
    return () => { document.title = title; };
  }, []);

  return <div className="stamp-page">
    <header className="stamp-header">
      <div className="stamp-shell">
        <div className="stamp-header-nav">
          <Link to="/" className="stamp-home" aria-label="返回讯签到首页"><ArrowBackRounded /><img src="/next/xunqiandao-mascot-transparent.png" alt="" width="28" height="28" />讯签到</Link>
          <h1>实习盖章</h1>
        </div>
        <span className="stamp-privacy"><LockOutlined /> 免登录 · 文件仅在本机处理</span>
      </div>
    </header>
    <main className="stamp-shell stamp-main">
      <div className="stamp-workspace">
        <StampDesigner settings={settings} setSettings={setSettings} />
        <StampFileEditor settings={settings} />
      </div>
      <footer className="stamp-page-footer">
        <details className="stamp-help">
          <summary>使用帮助</summary>
          <p>默认样式采用国发〔1999〕25号规定的宋体、单位名称环排及圆形五角星样式。字高、角度和边框尺寸参考北京市地方标准 DB11/T 918—2021 的 42 mm 圆章。盖入文件时可调整实际大小。</p>
          <p>填写副标题后，按 42 mm 合同章版式将副标题横排在五角星下方，印章编号沿底部弧线排列。文字较长或调整位置时，预览会自动收紧排版，为文字和边框留出间距。</p>
          <p>修改设置可实时预览，新设置用于之后放置的印章。点击「在页面中央盖章」可在当前页添加印章，再拖动或使用方向键微调。选择印章后可调整大小和删除。更换文件会清空当前文件上的印章。图片统一导出为 PNG，动图按静态图片处理。</p>
        </details>
        <button className="stamp-quiet stamp-disclaimer-link" type="button" aria-haspopup="dialog" onClick={() => setShowDisclaimer(true)}>免责声明</button>
      </footer>
    </main>
    {showDisclaimer && <StampDisclaimer onClose={() => setShowDisclaimer(false)} />}
  </div>;
}
