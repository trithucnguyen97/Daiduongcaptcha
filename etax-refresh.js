/** Đổi ảnh eTax chưa đọc chắc: đúng nút làm mới, tối đa hai lần cho mỗi lượt người dùng, không gửi form. */
(() => {
  const api = globalThis.BkfAssist;
  let attempts = 0, halted = false;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

  /** Khởi tạo lượt mới chỉ khi người dùng đọc lại, tự đổi ảnh hoặc thay cấu hình. */
  api.resetEtaxRefresh = () => { attempts = 0; halted = false; };

  /** Nhận phần tử; kiểm đúng biểu tượng làm mới đã quan sát trên eTax, không suy đoán nút Đăng nhập. */
  function isRefreshIcon(element) {
    if (!(element instanceof HTMLImageElement)) return false;
    try { return new URL(element.currentSrc || element.src, location.href).pathname.endsWith('/bab/lam_moi.png'); }
    catch { return false; }
  }

  /** Nhận click thật; trả ô mã thuộc cùng cụm làm mới để hủy lượt tự động cũ khi người dùng tự đổi ảnh. */
  api.manualEtaxRefreshInput = event => {
    if (!event.isTrusted || !isRefreshIcon(event.target)) return null;
    return event.target.closest('.khung_nhap_mxn')?.querySelector('input#vcode') || null;
  };

  /** Nhận cặp ảnh/ô; tìm biểu tượng có onclick trong đúng cụm và đang thấy, không bấm nút gửi hoặc liên kết khác. */
  function refreshIcon({image, input}) {
    if (image.id !== 'safecode' || input.id !== 'vcode') return null;
    const container = input.closest('.khung_nhap_mxn');
    if (!container?.contains(image)) return null;
    const icon = [...container.querySelectorAll('img[onclick]')].find(isRefreshIcon);
    if (!icon) return null;
    const rect = icon.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.x < 0 || rect.y < 0 || rect.right > innerWidth || rect.bottom > innerHeight) return null;
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return hit === icon ? icon : null;
  }

  /**
   * Nhận cặp, cấu hình và guard kiểm trạng thái hiện tại; trả changed/limited/stopped/skipped/unchanged.
   * Chỉ click ảnh làm mới eTax sau OCR null; chờ ảnh thực sự đổi, dừng nếu người dùng gõ hoặc website không phản hồi.
   */
  api.tryEtaxRefresh = async (pair, config, {fingerprint, guard, status}) => {
    if (config.origin !== 'https://thuedientu.gdt.gov.vn' || !config.autoRefresh) return 'skipped';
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
      const image = pair.input.closest('.khung_nhap_mxn')?.querySelector('img#safecode');
      if (!image?.complete || !image.naturalWidth) continue;
      try {
        if (api.fingerprint(await api.capture(image)) !== fingerprint) return 'changed';
      } catch { /* Ảnh có thể đang đổi nguồn; chỉ chờ trong hạn, không phát sinh thêm request. */ }
    }
    halted = true;
    return 'unchanged';
  };
})();
