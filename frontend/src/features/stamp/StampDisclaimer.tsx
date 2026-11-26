import { useEffect, useId, useRef, useState } from 'react';

export function StampDisclaimer({ onClose, onConfirm }: { onClose: () => void; onConfirm?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const description = useId();
  const [agreed, setAgreed] = useState(false);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  function confirm() {
    if (!dialog.current?.open || !agreed || !authorized) return;
    dialog.current.close();
    onConfirm?.();
  }

  return <dialog ref={dialog} className="stamp-disclaimer" aria-labelledby={heading} aria-describedby={description} onClose={onClose}>
    <h2 id={heading}>免责声明</h2>
    <ul id={description}>
      <li>本工具生成的图形印章<strong>仅供学习、测试和非正式演示</strong>，不能替代企业正式用章或经认证的电子签名。</li>
      <li>请勿将生成内容用于<strong>商业用途、正式文件、合同签署或违法违规活动</strong>。</li>
      <li>涉及企业名称、标识或印章时，应先取得该企业明确授权，并在授权范围内使用。使用者应依法承担因违规使用产生的相应责任。</li>
    </ul>
    {onConfirm && <fieldset className="stamp-disclaimer-checks">
      <legend className="stamp-sr-only">下载前确认</legend>
      <label><input type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)} /> 我已阅读并同意免责声明</label>
      <label><input type="checkbox" checked={authorized} onChange={event => setAuthorized(event.target.checked)} /> 我确认已取得相关企业对本次使用的明确授权</label>
    </fieldset>}
    <div className="stamp-disclaimer-actions">
      <button className="stamp-quiet" type="button" onClick={() => dialog.current?.close()}>{onConfirm ? '取消' : '我已知悉'}</button>
      {onConfirm && <button className="stamp-primary" type="button" disabled={!agreed || !authorized} onClick={confirm}>确认并下载</button>}
    </div>
  </dialog>;
}
