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
