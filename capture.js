/** Lấy đúng ảnh đang hiển thị, không tải lại URL CAPTCHA vì có thể làm đổi phiên mã trên máy chủ. */
(() => {
  const api = globalThis.BkfAssist;
  /** Nhận ảnh DOM; trả data URI trong bộ nhớ, lỗi CORS/ảnh chưa tải thì chuyển sang nhập tay. */
  api.capture = async image => {
    if (image.tagName === 'svg') {
      const clone = image.cloneNode(true);
      const rect = image.getBoundingClientRect();
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', image.getAttribute('width') || Math.round(rect.width));
      clone.setAttribute('height', image.getAttribute('height') || Math.round(rect.height));
      const bytes = new TextEncoder().encode(new XMLSerializer().serializeToString(clone));
      if (bytes.length > 200000) throw new Error('Ảnh quá lớn. Hãy nhập mã bằng tay.');
      return 'data:image/svg+xml;base64,' + btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
    }
    let source = image;
    if (!['IMG', 'CANVAS'].includes(image.tagName)) {
      // Mã hiển thị bằng ảnh nền CSS: vẽ IMG trang đã tải cùng URL (hoặc giải data:image), không tải lại URL mã.
      const found = api.backgroundSource(image);
      if (!found) throw new Error('Chưa lấy được ảnh nền mã từ trang. Bạn nhập mã bằng tay.');
      if (typeof found === 'string') {
        if (found.startsWith('data:image/svg+xml;base64,')) return found;
        source = await new Promise((resolve, reject) => {
          const decoded = new Image();
          decoded.onload = () => resolve(decoded);
          decoded.onerror = () => reject(new Error('Không giải được ảnh nền mã. Bạn nhập mã bằng tay.'));
          decoded.src = found;
        });
      } else source = found;
    }
    if (source.tagName === 'IMG') {
      if (!source.complete || !source.naturalWidth) throw new Error('Đang chờ ảnh mã tải xong.');
      if ((source.currentSrc || source.src).startsWith('data:image/svg+xml;base64,')) return source.currentSrc || source.src;
    }
    const w = source.naturalWidth || source.width, h = source.naturalHeight || source.height;
    if (w < 8 || h < 8 || w > 2048 || h > 512 || w * h > 1000000) throw new Error('Ảnh mã có kích thước chưa hỗ trợ.');
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(source, 0, 0);
    try {
      const data = canvas.toDataURL('image/png');
      if (data.length > 1500000) throw new Error('size');
      return data;
    } catch {
      throw new Error('Trang chặn đọc ảnh từ nguồn khác (CORS). Bạn cần nhập mã bằng tay.');
    } finally { canvas.width = 0; canvas.height = 0; }
  };
  /** Nhận data URI; dấu vân tay cục bộ dùng chống đọc lặp, không ghi ảnh hay mã xuống đĩa. */
  api.fingerprint = data => {
    let hash = 2166136261;
    for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ data.charCodeAt(i), 16777619);
    return data.length + ':' + (hash >>> 0);
  };
})();
