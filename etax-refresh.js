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
