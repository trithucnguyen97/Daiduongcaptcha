/* Đại Dương CAPTCHA — content.bundle.js v1.0.7 (đã ký; build 2026-12-14T09:50:08.345Z) */
globalThis.__ddcPayload = "1.0.7";
try { document.documentElement.setAttribute("data-ddc-payload", "1.0.7"); } catch (e) {}
// ---- detect.js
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

// ---- capture.js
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

// ---- picker.js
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

// ---- etax-refresh.js
/** Đổi ảnh mã chưa đọc chắc (cổng thuế, CGV): đúng nút làm mới, tối đa hai lần cho mỗi lượt người dùng, không gửi form. */
(() => {
  const api = globalThis.BkfAssist;
  let attempts = 0, halted = false;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

  /** Khởi tạo lượt mới chỉ khi người dùng đọc lại, tự đổi ảnh hoặc thay cấu hình. */
  api.resetEtaxRefresh = () => { attempts = 0; halted = false; };

  /** Nhận phần tử; kiểm đúng biểu tượng làm mới đã quan sát trên eTax, không suy đoán nút Đăng nhập. */
  function isEtaxIcon(element) {
    if (!(element instanceof HTMLImageElement)) return false;
    try { return new URL(element.currentSrc || element.src, location.href).pathname.endsWith('/bab/lam_moi.png'); }
    catch { return false; }
  }

  /**
   * Nút đổi ảnh đã kiểm theo cổng. Mỗi mục: cụm chứa ảnh+ô+nút, nút trong cụm, ảnh hiện tại trong cụm,
   * nút người dùng vừa bấm (click thật) và ô mã thuộc cụm đó.
   * dichvucong (13/12): hộp «Nhập thông tin đăng nhập» #modalLdap, ảnh img#image-capt, ô input[name=captcha],
   * nút #btnReloadCaptcha chỉ gọi reloadCaptcha() (đổi src ảnh), không gửi form.
   */
  const SITES = {
    'https://thuedientu.gdt.gov.vn': {
      cluster: ({image, input}) => image.id === 'safecode' && input.id === 'vcode' ? input.closest('.khung_nhap_mxn') : null,
      button: container => [...container.querySelectorAll('img[onclick]')].find(isEtaxIcon) || null,
      image: container => container.querySelector('img#safecode'),
      clicked: target => isEtaxIcon(target) ? target.closest('.khung_nhap_mxn')?.querySelector('input#vcode') : null,
    },
    'https://dichvucong.gdt.gov.vn': {
      cluster: ({image, input}) => image.id === 'image-capt' && input.name === 'captcha' ? input.closest('.modal-content') : null,
      button: container => container.querySelector('button#btnReloadCaptcha'),
      image: container => container.querySelector('img#image-capt'),
      clicked: target => target instanceof Element && target.closest('button#btnReloadCaptcha')
        ? target.closest('.modal-content')?.querySelector('input[name="captcha"]') : null,
    },
    // cgv.vn (14/12, Magento): ảnh img.captcha-img#<formId>, ô input[name="captcha[<formId>]"] cùng form,
    // nút img.captcha-reload trong cùng khung ảnh gọi captcha.refresh() (POST /captcha/refresh, chỉ đổi src ảnh).
    'https://www.cgv.vn': {
      cluster: ({image, input}) => image.classList.contains('captcha-img') && image.id
        && input.name === `captcha[${image.id}]` ? input.closest('form') : null,
      button: container => container.querySelector('img.captcha-img')?.parentElement?.querySelector('img.captcha-reload') || null,
      image: container => container.querySelector('img.captcha-img'),
      clicked: target => target instanceof Element && target.closest('img.captcha-reload')
        ? target.closest('form')?.querySelector('input[name^="captcha["]') : null,
    },
  };
  const site = () => Object.hasOwn(SITES, location.origin) ? SITES[location.origin] : null;

  /** Nhận click thật; trả ô mã thuộc cùng cụm làm mới để hủy lượt tự động cũ khi người dùng tự đổi ảnh. */
  api.manualEtaxRefreshInput = event => {
    if (!event.isTrusted) return null;
    return site()?.clicked(event.target) || null;
  };

  /** Nhận cặp ảnh/ô; tìm nút làm mới trong đúng cụm và đang thấy, không bấm nút gửi hoặc liên kết khác. */
  function refreshIcon(pair) {
    const rules = site();
    const container = rules?.cluster(pair);
    if (!container?.contains(pair.image) || !container.contains(pair.input)) return null;
    const icon = rules.button(container);
    if (!icon) return null;
    const rect = icon.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.x < 0 || rect.y < 0 || rect.right > innerWidth || rect.bottom > innerHeight) return null;
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return hit && icon.contains(hit) ? icon : null;
  }

  /**
   * Nhận cặp, cấu hình và guard kiểm trạng thái hiện tại; trả changed/limited/stopped/skipped/unchanged.
   * Chỉ bấm nút làm mới sau OCR null; chờ ảnh thực sự đổi, dừng nếu người dùng gõ hoặc website không phản hồi.
   */
  api.tryEtaxRefresh = async (pair, config, {fingerprint, guard, status}) => {
    if (!site() || config.origin !== location.origin || !config.autoRefresh) return 'skipped';
    if (halted || attempts >= 2) return 'limited';
    const icon = refreshIcon(pair);
    if (!icon) return 'skipped';
    status(`Chưa đọc chắc. Chuẩn bị đổi ảnh ${attempts + 1}/2…`);
    await pause(1200);
    if (!guard() || refreshIcon(pair) !== icon) return 'stopped';
    try {
      if (api.fingerprint(await api.capture(pair.image)) !== fingerprint) return 'changed';
    } catch { return 'stopped'; }
    attempts++;
    status(`Đang đổi ảnh ${attempts}/2 và chờ mã mới…`);
    icon.click();
    // Không tải lại URL ảnh. Đọc pixel của ảnh website vừa cấp, kể cả khi website thay phần tử IMG.
    const deadline = performance.now() + 5000;
    while (performance.now() < deadline) {
      await pause(180);
      if (!guard()) return 'stopped';
      const container = site().cluster(pair);
      const image = container && site().image(container);
      if (!image?.complete || !image.naturalWidth) continue;
      try {
        if (api.fingerprint(await api.capture(image)) !== fingerprint) return 'changed';
      } catch { /* Ảnh có thể đang đổi nguồn; chỉ chờ trong hạn, không phát sinh thêm request. */ }
    }
    halted = true;
    return 'unchanged';
  };
})();

// ---- mst-status.js
/**
 * Tra cứu MST (tracuunnt.gdt.gov.vn): tô badge cho ô ở cột «Trạng thái MST».
 *   xanh lá: «NNT đang hoạt động…»;  cam: «tạm ngừng hoạt động»;  đỏ: các trạng thái «ngừng hoạt động» còn lại.
 * Dòng ngừng hoạt động tô nền đỏ nhạt (tạm ngừng: cam nhạt) cho cả dòng. Trạng thái khác giữ nguyên. Cột địa chỉ có nút «Chép». Dòng có MST (hoặc tên) trùng 100% với điều kiện vừa tra được làm nổi bật.
 * Chỉ đổi giao diện: giữ nguyên chữ trong ô (vẫn bôi đen/sao chép được), không gửi gì đi, không đụng ô mã xác nhận.
 * Bảng kết quả (14/12): hàng tiêu đề «STT | MST | Tên người nộp thuế | Địa chỉ… | Cơ quan thuế quản lý | Trạng thái MST»;
 * sau khi tra, trang trả lại ô MST/tên với value= điều kiện đã gửi (defaultValue, không đổi khi người dùng gõ tiếp).
 */
(() => {
  if (location.origin !== 'https://tracuunnt.gdt.gov.vn' || globalThis.__ddcMstStatus) return;
  globalThis.__ddcMstStatus = true;
  const MARK = 'data-ddc-mst-status', MATCH = 'data-ddc-mst-match', COPY = 'data-ddc-mst-copy', TINT = 'data-ddc-mst-row';
  const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0111\u0110]/g, 'd').replace(/\s+/g, ' ').trim().toLowerCase();
  // Thứ tự quan trọng: «tạm ngừng» phải kiểm trước «ngừng hoạt động».
  const KINDS = [
    {name: 'active', test: /^nnt dang hoat dong\b/, background: '#16a34a'},
    {name: 'paused', test: /\btam ngung hoat dong\b/, background: '#ea580c', row: {background: '#ffedd5', color: '#9a3412'}},
    {name: 'stopped', test: /\bngung hoat dong\b/, background: '#dc2626', row: {background: '#fee2e2', color: '#991b1b'}},
  ];

  /** Nhận một hàng; trả vị trí cột thật của từng ô (tính colspan) để khớp ô dữ liệu với ô tiêu đề. */
  function columns(row) {
    const out = [];
    let at = 0;
    for (const cell of row.cells) { out.push([at, cell]); at += Math.max(1, cell.colSpan || 1); }
    return out;
  }
  const cellAt = (row, at) => at == null ? null : columns(row).find(([index]) => index === at)?.[1] || null;
  const headerAt = (row, label) => columns(row).find(([, cell]) => normalize(cell.textContent) === label)?.[0];

  /** Bọc nội dung ô vào badge theo loại; chỉ làm một lần cho mỗi ô. Câu dài được xuống dòng trong badge. */
  function badge(cell, kind) {
    cell.setAttribute(MARK, kind.name);
    const span = document.createElement('span');
    span.style.cssText = `display:inline-block;padding:3px 10px;border-radius:12px;background:${kind.background};`
      + 'color:#fff;font-weight:600;line-height:1.4';
    span.append(...cell.childNodes);
    cell.append(span);
    // Tô cả dòng (nền nhạt + chữ đậm màu) để nhìn lướt cũng thấy chi nhánh đã ngừng.
    const row = kind.row && cell.parentElement;
    if (!row) return;
    row.setAttribute(TINT, kind.name);
    for (const td of row.cells) { td.style.background = kind.row.background; td.style.color = kind.row.color; }
  }

  /** Điều kiện đã tra (giá trị trang trả về trong ô form, không phải chữ người dùng đang gõ dở). */
  function searched() {
    const value = name => document.querySelector(`form[name="myform"] input[name="${name}"]`)?.defaultValue || '';
    return {mst: value('mst').replace(/\s+/g, ''), name: normalize(value('fullname'))};
  }

  /** Làm nổi bật dòng trùng 100%: nền vàng, viền cam, kèm nhãn nhỏ không bị chọn khi sao chép. */
  function highlight(row, cell) {
    row.setAttribute(MATCH, '');
    for (const td of row.cells) {
      if (!row.hasAttribute(TINT)) td.style.background = '#fef3c7';
      td.style.borderTop = td.style.borderBottom = '3px solid #f59e0b';
    }
    row.cells[0].style.borderLeft = '3px solid #f59e0b';
    row.cells[row.cells.length - 1].style.borderRight = '3px solid #f59e0b';
    const tag = document.createElement('span');
    tag.textContent = '★ Đúng điều kiện tra';
    tag.style.cssText = 'display:inline-block;margin-top:4px;padding:1px 8px;border-radius:999px;background:#f59e0b;'
      + 'color:#fff;font-size:11px;font-weight:700;white-space:nowrap;user-select:none';
    cell.append(document.createElement('br'), tag);
  }

  /** Chép chữ vào bộ nhớ tạm; trang cũ không có navigator.clipboard thì dùng ô ẩn + execCommand. */
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    area.remove();
    return ok;
  }

  /** Thêm nút «Chép» sau địa chỉ; chép đúng chữ địa chỉ trang hiển thị (gộp khoảng trắng), không kèm chữ của nút. */
  function copyButton(cell) {
    const text = cell.textContent.replace(/\s+/g, ' ').trim();
    cell.setAttribute(COPY, '');
    if (!text) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '⧉ Chép';
    button.title = 'Chép địa chỉ';
    button.style.cssText = 'margin-left:6px;padding:1px 8px;border:1px solid #2563eb;border-radius:999px;background:#eff6ff;'
      + 'color:#1d4ed8;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;user-select:none;vertical-align:middle';
    let reset;
    button.addEventListener('click', async event => {
      event.preventDefault(); event.stopPropagation();
      const ok = await copyText(text);
      button.textContent = ok ? '✓ Đã chép' : 'Chưa chép được';
      button.style.background = ok ? '#dcfce7' : '#fee2e2';
      button.style.borderColor = button.style.color = ok ? '#15803d' : '#b91c1c';
      clearTimeout(reset);
      reset = setTimeout(() => {
        button.textContent = '⧉ Chép';
        button.style.background = '#eff6ff'; button.style.borderColor = '#2563eb'; button.style.color = '#1d4ed8';
      }, 1500);
    });
    cell.append(button);
  }

  /** Tìm mọi bảng có ô tiêu đề «Trạng thái MST»; tô các ô cùng cột theo KINDS và dòng khớp điều kiện tra. */
  function paint() {
    const query = searched();
    for (const table of document.querySelectorAll('table')) {
      const rows = [...table.rows];
      const head = rows.findIndex(row => headerAt(row, 'trang thai mst') != null);
      if (head < 0) continue;
      const status = headerAt(rows[head], 'trang thai mst');
      const mst = headerAt(rows[head], 'mst');
      const name = headerAt(rows[head], 'ten nguoi nop thue');
      const address = columns(rows[head]).find(([, cell]) => normalize(cell.textContent).startsWith('dia chi'))?.[0];
      for (const row of rows.slice(head + 1)) {
        const cell = cellAt(row, status);
        if (cell && !cell.hasAttribute(MARK)) {
          const kind = KINDS.find(k => k.test.test(normalize(cell.textContent)));
          if (kind) badge(cell, kind);
        }
        const addressCell = cellAt(row, address);
        if (addressCell && !addressCell.hasAttribute(COPY)) copyButton(addressCell);
        if (row.hasAttribute(MATCH)) continue;
        const mstCell = cellAt(row, mst), nameCell = cellAt(row, name);
        if (query.mst && mstCell && mstCell.textContent.replace(/\s+/g, '') === query.mst) highlight(row, mstCell);
        else if (!query.mst && query.name && nameCell && normalize(nameCell.textContent) === query.name) highlight(row, nameCell);
      }
    }
  }

  let timer;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(paint, 200); };
  paint();
  // Kết quả thường có ngay khi trang tải (form POST); theo dõi thêm phòng trang vẽ lại bảng bằng script.
  new MutationObserver(schedule).observe(document.documentElement, {subtree: true, childList: true});
})();

// ---- content.js
/** Tự đọc ảnh đổi và điền đúng ô, tôn trọng sửa tay; không đọc mật khẩu, không tự bấm đăng nhập. */
(() => {
  if (globalThis.__bkfAssistStarted) return;
  globalThis.__bkfAssistStarted = true;
  // Phần ruột (chrome.userScripts, thế giới USER_SCRIPT) không có chrome.runtime.onMessage; bản đi kèm thì có.
  // Mỗi khung chỉ chạy một bản: bản nào khởi động trước giữ khung, bản còn lại dừng.
  // __ddcPayload do tools/build.mjs đặt ở đầu gói phần ruột.
  const userWorld = !!globalThis.__ddcPayload || !globalThis.chrome?.runtime?.onMessage;
  if (document.documentElement.hasAttribute('data-ddc-active')) return;
  document.documentElement.setAttribute('data-ddc-active', userWorld ? 'payload' : 'bundled');
  const api = globalThis.BkfAssist;
  let config = {enabled: false}, epoch = 0, running = false, timer, force = false, picking = false;
  let states = new WeakMap();
  let last = {state: 'idle', detail: 'Đang tìm ảnh mã xác nhận…'};
  let beforePick;
  const send = async message => {
    const response = await chrome.runtime.sendMessage({target: 'background', ...message});
    if (!response?.ok) throw new Error('Bộ đọc chưa sẵn sàng. Hãy thử lại hoặc nhập mã bằng tay.');
    return response.result;
  };
  const publish = (state, detail, text = '') => {
    last = {state, detail, text}; send({type: 'status', ...last}).catch(() => {});
  };

  /** Nạp cấu hình theo trang và vô hiệu hóa mọi kết quả OCR đang chờ từ cấu hình cũ. */
  async function refresh() {
    epoch++;
    api.resetEtaxRefresh();
    picking = false; api.cancelPicker();
    try {
      config = await send({type: 'config'});
      if (!config.enabled) { api.cancelPicker(); publish('disabled', 'Đã tắt đọc mã trên trang này.'); }
      else schedule();
    } catch { config.enabled = false; }
  }

  /** Nhận phần tử/giá trị; dùng setter gốc để tương thích React/Vue và chỉ phát input/change cho ô mã. */
  function fill(input, text) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
    input.dispatchEvent(new Event('input', {bubbles: true, composed: true}));
    input.dispatchEvent(new Event('change', {bubbles: true, composed: true}));
  }

  /** Nhận cặp ảnh/ô; so ảnh, phiên và giá trị trước/sau OCR để không điền ảnh cũ hay đè phần người dùng sửa. */
  async function readPair(pair, explicit) {
    const {image, input} = pair;
    const data = await api.capture(image);
    const fingerprint = api.fingerprint(data);
    const before = states.get(input);
    const configKey = [config.charset, config.letterCase, config.length].join(':');
    if (!explicit && before?.fingerprint === fingerprint && before?.edited) {
      publish('manual', 'Bạn đang sửa mã bằng tay. Kiểm tra mã rồi nhấn Enter trên trang.'); return;
    }
    if (!explicit && before?.done && before.fingerprint === fingerprint && before.configKey === configKey) return;
    if (!explicit && input.value && input.value !== before?.written) {
      publish('manual', 'Giữ mã bạn đã nhập. Bấm Đọc lại nếu muốn thay bằng kết quả mới.'); return;
    }
    const version = epoch, initial = input.value;
    const current = {fingerprint, configKey, written: before?.written || '', edited: false, done: false};
    states.set(input, current);
    publish('reading', 'Đang đọc tại máy… Lần đầu cần tải mô hình từ gói addon.');
    const result = await send({type: 'recognize', data, length: input.maxLength});
    // Gõ tay rồi xóa về giá trị cũ vẫn tính là sửa: listener trusted bên dưới đánh dấu riêng.
    if (version !== epoch || !config.enabled || !input.isConnected || !image.isConnected
      || current.edited || input.value !== initial || api.fingerprint(await api.capture(image)) !== fingerprint) return;
    if (result.disabled) return;
    current.done = true;
    if (!result.text || (input.maxLength > 0 && result.text.length > input.maxLength)) {
      if (initial && initial === before?.written) fill(input, '');
      current.written = '';
      const guard = () => version === epoch && config.enabled && !picking && !document.hidden && input.isConnected
        && !current.edited && input.value === '';
      const outcome = guard() && !result.text ? await api.tryEtaxRefresh(pair, config, {fingerprint, guard,
        status: detail => publish('reading', detail)}) : 'skipped';
      if (outcome === 'changed') { schedule(); return; }
      if (outcome === 'stopped') { current.done = false; return; }
      if (version !== epoch || current.edited) return;
      const detail = outcome === 'limited' ? 'Chưa đọc chắc sau tối đa 2 lần đổi ảnh. Bạn nhập mã bằng tay.'
        : outcome === 'unchanged' ? 'Website chưa đổi ảnh. Bạn có thể đổi mã bằng tay hoặc tự nhập mã.'
        : 'Chưa đọc chắc chắn. Bạn kiểm tra và nhập mã bằng tay.';
      publish('manual', detail); return;
    }
    fill(input, result.text); current.written = result.text;
    // Không chiếm focus lúc người dùng đang nhập tài khoản hoặc mật khẩu; Enter của trang vẫn hoạt động bình thường.
    publish('filled', `Đã điền · ${result.elapsed} ms. Kiểm tra mã rồi nhấn Enter trên trang.`, result.text);
  }

  /** Quét tối đa ba cặp mỗi lượt; không gửi trùng ảnh khi trang có nhiều mutation hay polling. */
  async function scan() {
    if (running || picking || !config.enabled || document.visibilityState === 'hidden') return;
    running = true;
    const explicit = force; force = false;
    try {
      const pairs = api.detect(config);
      if (!pairs.length) {
        if (!['idle', 'picking'].includes(last.state)) publish('idle', 'Chưa thấy ảnh/ô mã. Bấm Chọn ảnh và ô mã để hướng dẫn.');
        return;
      }
      for (const pair of pairs.slice(0, 3)) {
        if (!config.enabled) break;
        try { await readPair(pair, explicit); }
        catch (error) {
          const state = states.get(pair.input);
          if (state) {
            if (!state.edited && state.written && pair.input.value === state.written) fill(pair.input, '');
            state.written = ''; state.done = true;
          }
          publish('error', error.message || 'Không đọc được ảnh. Bạn nhập mã bằng tay.');
        }
      }
    } finally { running = false; }
  }

  /** Dồn thay đổi DOM trong 450 ms, giảm việc OCR lặp khi framework cập nhật giao diện. */
  function schedule() { clearTimeout(timer); timer = setTimeout(scan, 450); }

  document.addEventListener('input', event => {
    if (!event.isTrusted) return;
    const input = event.composedPath()[0];
    const state = states.get(input);
    if (state) {
      state.edited = true;
      publish('manual', 'Bạn đang sửa mã bằng tay. Kiểm tra mã rồi nhấn Enter trên trang.');
    }
  }, true);
  document.addEventListener('click', event => {
    // Chỉ cổng có nút đổi ảnh đã kiểm (etax-refresh.js) mới trả về ô; các trang khác luôn null.
    if (api.manualEtaxRefreshInput(event)) { epoch++; api.resetEtaxRefresh(); schedule(); }
  }, true);
  document.addEventListener('load', schedule, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, {subtree: true, childList: true, attributes: true,
    attributeFilter: ['src', 'srcset', 'style', 'class', 'width', 'height', 'hidden']});
  // Canvas và shadow root mở có thể đổi mà không phát mutation trong document.
  setInterval(scan, 1800);
  /** Nhận lệnh của thanh bên/background: bản đi kèm qua onMessage, phần ruột qua kênh sự kiện của shell-cs.js. */
  function listen(handler) {
    if (!userWorld) {
      chrome.runtime.onMessage.addListener((message, sender, respond) => {
        if (message?.target !== 'content') return false;
        handler(message); respond(true); return false;
      });
      return;
    }
    send({type: 'channel'}).then(name => {
      for (const type of ['config-changed', 'poll', 'cancel-pick', 'reread', 'pick']) {
        document.addEventListener(name + ':' + type, () => handler({target: 'content', type}));
      }
    }).catch(() => {});
  }
  listen(message => {
    if (message.type === 'config-changed') refresh();
    if (message.type === 'poll') send({type: 'status', ...last}).catch(() => {});
    if (message.type === 'cancel-pick') {
      picking = false;
      api.cancelPicker();
      if (last.state === 'picking') {
        const previous = beforePick || {state: 'idle', detail: 'Đã kết thúc chọn vùng.'};
        publish(previous.state, previous.detail, previous.text);
      }
    }
    if (message.type === 'reread' && config.enabled) { epoch++; api.resetEtaxRefresh(); force = true; schedule(); }
    if (message.type === 'pick' && config.enabled) {
      // Mỗi khung tự bắt chuột bên trong nó; chọn ở khung nào chỉ lưu cấu hình của origin khung đó.
      const previous = {...last};
      beforePick = previous;
      epoch++; picking = true;
      api.pick(async ({image, input}) => {
        picking = false;
        const selection = {image: api.selector(image), input: api.selector(input)};
        try {
          await send({type: 'remember', selection}); config.selection = selection;
          epoch++; force = true; schedule();
        } catch { publish('error', 'Chưa lưu được vùng chọn. Hãy thử lại.'); }
      }, () => {
        picking = false;
        publish(previous.state, previous.detail, previous.text);
        send({type: 'cancel-pick'}).catch(() => {});
      });
      publish('picking', 'Bấm ảnh mã rồi bấm ô nhập mã trên trang. Esc để hủy.');
    }
  });
  refresh();
})();

