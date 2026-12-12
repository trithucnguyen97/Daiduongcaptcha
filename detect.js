/** Tìm ảnh và ô CAPTCHA trong DOM/Shadow DOM mở; không đọc giá trị tài khoản, mật khẩu hay OTP. */
(() => {
  const api = globalThis.BkfAssist = globalThis.BkfAssist || {};
  const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
  const hint = element => normalize(['id', 'name', 'placeholder', 'aria-label', 'alt', 'title', 'class']
    .map(name => element.getAttribute(name) || '').join(' '));
  const codeHint = text => /captcha|capcha|vcode|checkcode|validatecode|security.?code|verification.?code|ma.?bao.?ve|ma.?xac.?nhan/.test(text)
    || /ma.?xac.?thuc|ma.?kiem.?tra/.test(text);
  const forbidden = text => /password|mat.?khau|username|user.?name|tai.?khoan|email|e-mail|\botp\b|one.?time/.test(text);

  /** Nhận phần tử; trả true khi hiển thị và có diện tích, kể cả phần tử trong shadow root mở. */
  function visible(element) {
    if (!element?.isConnected) return false;
    const r = element.getBoundingClientRect(), s = getComputedStyle(element);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  }

  /** Nhận root/selector; trả phần tử kể cả các shadow root mở, giới hạn kết quả để tránh quét vô hạn. */
  function queryAll(selector, root = document) {
    const found = [...root.querySelectorAll(selector)];
    for (const element of root.querySelectorAll('*')) {
      if (element.shadowRoot) found.push(...queryAll(selector, element.shadowRoot));
      if (found.length > 500) break;
    }
    return found.slice(0, 500);
  }

  /**
   * Nhận phần tử; trả true khi tâm phần tử đang bị lớp khác phủ (nền mờ của hộp thoại).
   * Lý do: hoadondientu có ô mã tra cứu nằm dưới hộp Đăng nhập; không được điền vào ô bị che (04/12).
   */
  function covered(element) {
    const r = element.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
    const root = element.getRootNode();
    const hit = (root.elementFromPoint ? root : document).elementFromPoint(x, y);
    if (!hit || hit === element || element.contains(hit) || hit.contains(element)) return false;
    // Nhãn nổi, biểu tượng nằm đè trong cùng cụm ô (≤ 2 cấp cha, không tính body/html) không tính là bị che.
    for (let p = element.parentElement, i = 0; p && i < 2 && p !== document.body && p !== document.documentElement;
      p = p.parentElement, i++) if (p.contains(hit)) return false;
    return true;
  }

  /**
   * Nhận ô; trả chữ nhãn. Ngoài input.labels còn tìm label[for=id] trong cùng form/hộp thoại:
   * trang dùng trùng id (hai ô «cvalue» ở hoadondientu) thì trình duyệt chỉ gắn nhãn cho ô đầu tiên.
   */
  function labelText(input) {
    const labels = new Set(input.labels || []);
    const box = input.id && input.closest('form, [role="dialog"], .ant-modal, .modal');
    if (box) box.querySelectorAll(`label[for="${CSS.escape(input.id)}"]`).forEach(label => labels.add(label));
    return [...labels].map(l => l.textContent).join(' ');
  }

  /** Nhận ô; chỉ chấp nhận ô văn bản CAPTCHA có nghĩa rõ, loại tài khoản/password/OTP và ô chỉ đọc. */
  function safeInput(input, explicit = false) {
    if (!(input instanceof HTMLInputElement) || !['text', 'search', ''].includes(input.type)) return false;
    if (input.disabled || input.readOnly || !visible(input)) return false;
    const label = labelText(input);
    const description = hint(input) + ' ' + normalize(label);
    if (forbidden(description) || input.autocomplete === 'one-time-code') return false;
    return explicit || codeHint(description);
  }

  /** Nhận phần tử; trả URL tuyệt đối khi nền CSS có đúng một ảnh url(...), ngược lại null. */
  function backgroundUrl(element) {
    if (!(element instanceof Element)) return null;
    const urls = [...getComputedStyle(element).backgroundImage.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/g)];
    if (urls.length !== 1) return null;
    try { return new URL(urls[0][2], document.baseURI).href; } catch { return null; }
  }

  /**
   * Nhận phần tử có ảnh nền; trả IMG đã tải cùng URL hoặc chuỗi data:image, ngược lại null.
   * Lý do: easyinvoice ẩn <img src="/Captcha/Show"> và hiện mã bằng nền CSS của div (12/12). Không tải lại URL
   * vì mỗi lần gọi có thể đổi mã phiên; chỉ dùng ảnh trang đã tải (nền và IMG cùng URL dùng chung một lần tải).
   */
  function backgroundSource(element) {
    const url = backgroundUrl(element);
    if (!url) return null;
    if (/^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/.test(url)) return url;
    return queryAll('img').find(img => img.complete && img.naturalWidth > 0 && (img.currentSrc || img.src) === url) || null;
  }

  /** Nhận phần tử ảnh; loại logo to/QR/icon, giữ IMG, SVG, CANVAS hoặc phần tử có ảnh nền lấy được, kích thước hợp lý. */
  function safeImage(image) {
    if (!(image instanceof Element) || !visible(image)) return false;
    if (!['IMG', 'CANVAS', 'svg'].includes(image.tagName) && !backgroundSource(image)) return false;
    const r = image.getBoundingClientRect();
    return r.width >= 30 && r.width <= 700 && r.height >= 12 && r.height <= 300 && !/qrcode|qr-code/.test(hint(image));
  }

  /** Nhận đường CSS đã lưu; trả phần tử hoặc null, không thực thi mã từ selector. */
  function resolve(selector) {
    try {
      let root = document, element;
      for (const part of selector.split(' >>> ')) {
        if (!root) return null;
        element = root.querySelector(part); root = element?.shadowRoot;
      }
      return element;
    } catch { return null; }
  }

  /** Nhận phần tử; tạo selector có thể lưu theo origin, không chứa giá trị người dùng nhập. */
  function selector(element) {
    const root = element.getRootNode();
    let path = '', current = element;
    while (current && current !== root) {
      if (current.id && root.querySelectorAll('#' + CSS.escape(current.id)).length === 1) {
        path = '#' + CSS.escape(current.id) + (path ? ' > ' + path : ''); break;
      }
      const tag = current.localName;
      const siblings = current.parentElement ? [...current.parentElement.children].filter(e => e.localName === tag) : [];
      const part = tag + (siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(current) + 1})` : '');
      path = part + (path ? ' > ' + path : ''); current = current.parentElement;
    }
    return root instanceof ShadowRoot ? selector(root.host) + ' >>> ' + path : path;
  }

  /** Nhận cấu hình trang; ưu tiên vùng chọn đã lưu, sau đó ghép từng ảnh gần đúng ô trong cùng form. */
  function detect(config = {}) {
    if (config.selection) {
      const image = resolve(config.selection.image), input = resolve(config.selection.input);
      if (safeImage(image) && safeInput(input, true)) return [{image, input}];
    }
    const inputs = queryAll('input').filter(input => safeInput(input) && !covered(input));
    // Phần tử ảnh nền chỉ lấy ứng viên có style nền trực tiếp hoặc tên gợi ý mã, tránh tính style toàn trang mỗi lượt quét.
    const backgrounds = queryAll('[style*="background"], [class*="captcha" i], [id*="captcha" i], [class*="capcha" i], [id*="capcha" i]')
      .filter(element => !['IMG', 'CANVAS', 'svg', 'INPUT'].includes(element.tagName));
    const images = [...new Set([...queryAll('img, canvas, svg'), ...backgrounds])].filter(image => safeImage(image) && !covered(image));
    const used = new Set(), pairs = [];
    for (const input of inputs.slice(0, 12)) {
      const rect = input.getBoundingClientRect();
      const candidates = images.filter(image => !used.has(image) && !image.contains(input)).map(image => {
        const r = image.getBoundingClientRect();
        const distance = Math.hypot(r.x + r.width / 2 - rect.x - rect.width / 2, r.y + r.height / 2 - rect.y - rect.height / 2);
        const background = !['IMG', 'CANVAS', 'svg'].includes(image.tagName);
        const source = background ? backgroundUrl(image) : image.getAttribute('src');
        const semantic = codeHint(hint(image) + ' ' + normalize(source));
        const sameForm = input.form && input.form.contains(image);
        return {image, score: (semantic ? 500 : 0) + (sameForm ? 200 : 0) - distance, distance, semantic, sameForm, background};
      // Ảnh nền không có tên gợi ý mã (icon, nút trang trí) chỉ dùng khi người dùng tự chọn bằng picker.
      }).filter(item => item.distance < 500 && (item.semantic || (!item.background && item.sameForm && item.distance < 260)));
      candidates.sort((a, b) => b.score - a.score);
      if (candidates[0]) { pairs.push({input, image: candidates[0].image}); used.add(candidates[0].image); }
    }
    return pairs;
  }
  Object.assign(api, {detect, safeInput, safeImage, selector, resolve, queryAll, backgroundSource});
})();
