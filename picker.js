/** Chọn ảnh và ô điền trực tiếp trên trang; không chiếm Enter hay gửi biểu mẫu của website. */
(() => {
  const api = globalThis.BkfAssist;
  let cleanup;
  /** Hủy lượt chọn đang mở, gỡ toàn bộ lớp phủ và listener. */
  api.cancelPicker = () => cleanup?.();
  /** Nhận callback cặp phần tử; cho người dùng chọn IMG/CANVAS/SVG rồi ô mã, Esc để hủy. */
  api.pick = (onPicked, onCancel = () => {}) => {
    api.cancelPicker();
    const host = document.createElement('bkf-assist-picker');
    const shadow = host.attachShadow({mode: 'closed'});
    const style = document.createElement('style');
    style.textContent = ':host{all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:14px Segoe UI,Arial}'
      + '.tip{position:fixed;top:12px;left:50%;transform:translateX(-50%);padding:14px 20px;border-radius:8px;'
      + 'background:#0a2c4c;color:white;box-shadow:0 4px 24px #0004;max-width:80vw;line-height:1.5}'
      + '.outline{position:fixed;border:3px solid #1467e8;border-radius:5px;box-sizing:border-box;background:#1467e818}';
    const tip = document.createElement('div'), outline = document.createElement('div');
    tip.className = 'tip'; outline.className = 'outline';
    tip.textContent = 'Đại Dương CAPTCHA · Bấm vào ảnh mã xác nhận. Nhấn Esc để hủy.';
    shadow.append(style, tip, outline); document.documentElement.append(host);
    let image = null;
    const targetOf = event => event.composedPath().find(node => node instanceof Element
      && (image ? api.safeInput(node, true) : api.safeImage(node)));
    const move = event => {
      const target = targetOf(event); outline.hidden = !target;
      if (target) {
        const r = target.getBoundingClientRect();
        Object.assign(outline.style, {left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px'});
      }
    };
    const click = event => {
      const target = targetOf(event);
      event.preventDefault(); event.stopImmediatePropagation();
      if (!target) return;
      if (!image) { image = target; tip.textContent = 'Đại Dương CAPTCHA · Bấm vào ô nhập mã xác nhận. Nhấn Esc để hủy.'; outline.hidden = true; }
      else { cleanup(); onPicked({image, input: target}); }
    };
    const key = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); cleanup(); onCancel(); }
    };
    cleanup = () => {
      document.removeEventListener('mousemove', move, true); document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', key, true); host.remove(); cleanup = null;
    };
    document.addEventListener('mousemove', move, true); document.addEventListener('click', click, true);
    document.addEventListener('keydown', key, true);
  };
})();
