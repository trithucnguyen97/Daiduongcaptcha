/** Thanh bên thật của addon: cấu hình theo trang và điều khiển đọc. */
import {AUTO_REFRESH_ORIGINS} from './core.mjs';
const $ =id => document.getElementById(id);
let tabId, origin, initialized = false;
let saving = false;
const send = async message => {
  const response = await chrome.runtime.sendMessage({target: 'background', tabId, ...message});
  if (!response?.ok) throw new Error('Chưa kết nối được tiện ích. Hãy tải lại trang web.');
  return response.result;
};
const titles = {idle: 'Chờ ảnh mã', reading: 'Đang đọc tại máy', filled: 'Đã điền mã', manual: 'Cần kiểm tra bằng tay',
  error: 'Chưa đọc được ảnh', disabled: 'Đã tắt', picking: 'Đang chọn vùng trên trang'};

/** Nạp trạng thái tab hiện tại; không đọc nội dung form hay thông tin đăng nhập. */
async function update() {
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    if (!tab) return;
    if (tab.id !== tabId) { tabId = tab.id; initialized = false; }
    await chrome.tabs.sendMessage(tabId, {target: 'content', type: 'poll'}).catch(() => {});
    const {config, states, supported} = await send({type: 'panel-state'});
    origin = config.origin;
    $('origin').textContent = origin || 'Trang này không cho phép tiện ích hoạt động';
    if (!initialized && !saving) {
      $('site-enabled').checked = config.enabled; $('charset').value = config.charset;
      $('letter-case').value = config.letterCase; $('length').value = String(config.length);
      $('auto-refresh').checked = config.autoRefresh;
      const {global = {}} = await chrome.storage.local.get('global');
      $('global-enabled').checked = global.enabled !== false;
      initialized = true;
    }
    $('auto-refresh-setting').hidden = !AUTO_REFRESH_ORIGINS.includes(origin);
    $('reread-hint').textContent = config.autoRefresh
      ? 'Đọc ảnh hiện tại; nếu chưa rõ, tự đổi ảnh tối đa 2 lần. Bạn vẫn tự nhấn Enter đăng nhập.'
      : 'Đọc lại không đổi ảnh. Muốn mã mới, bấm nút đổi ảnh của website.';
    for (const id of ['site-enabled', 'charset', 'letter-case', 'length', 'reset', 'pick', 'reread']) {
      $(id).disabled = !supported || (['pick', 'reread'].includes(id) && !config.enabled);
    }
    // Khung có CAPTCHA được ưu tiên hơn thông báo chờ của khung chứa trang chính.
    const active = states.find(state => !['idle', 'disabled'].includes(state.state)) || states[0];
    const state = !config.enabled ? {state: 'disabled', detail: 'Bật tiện ích để tiếp tục.'} : active
      || {state: 'idle', detail: 'Mở trang đăng nhập. Nếu vừa cài addon, hãy tải lại trang đó.'};
    document.querySelector('.status-card').dataset.state = state.state;
    $('status').textContent = titles[state.state] || titles.idle;
    $('code').textContent = state.text || '—'; $('detail').textContent = state.detail;
  } catch (error) { $('detail').textContent = error.message; }
}

/** Lưu cấu hình trang hiện tại; thay đổi làm hủy kết quả OCR cũ, không thay dữ liệu form. */
async function saveSite(reset = false) {
  saving = true;
  try {
    await send({type: 'save', reset, config: {enabled: $('site-enabled').checked, charset: $('charset').value,
      letterCase: $('letter-case').value, length: Number($('length').value), autoRefresh: $('auto-refresh').checked}});
    $('saved').textContent = reset ? 'Đã quên vùng chọn. Tiện ích sẽ tự tìm lại.' : 'Đã lưu cho trang này.';
  } catch (error) { $('saved').textContent = error.message; }
  finally { saving = false; }
}

for (const id of ['site-enabled', 'charset', 'letter-case', 'length', 'auto-refresh']) $(id).addEventListener('change', () => saveSite());
$('reset').addEventListener('click', () => saveSite(true));
for (const [id, type] of [['reread', 'reread'], ['pick', 'pick']]) $(id).addEventListener('click', async () => {
  try { await chrome.tabs.sendMessage(tabId, {target: 'content', type}); }
  catch { $('detail').textContent = 'Hãy tải lại trang web rồi thử lại.'; }
});
$('global-enabled').addEventListener('change', async () => {
  try {
    await send({type: 'save-global', config: {enabled: $('global-enabled').checked}});
    initialized = false; update();
  } catch (error) { $('detail').textContent = error.message; }
});
/** Hiện phiên bản vỏ/ruột và việc người dùng cần làm để tự cập nhật; force: kiểm GitHub ngay. */
let openedWith;   // phiên bản lõi lúc mở thanh bên: khác đi nghĩa là vừa cập nhật
async function updateInfo(force = false) {
  const detail = $('update-detail');
  try {
    if (force) { detail.dataset.tone = ''; detail.textContent = 'Đang kiểm tra bản mới…'; }
    const st = await send({type: force ? 'check-update' : 'update-status'});
    if (openedWith === undefined) openedWith = st.payload;
    $('update-version').textContent = 'Vỏ v' + st.shell + ' · Lõi ' + (st.mode === 'payload' ? 'v' + st.payload : 'đi kèm');
    $('open-settings').hidden = st.userScripts;
    let text, tone = '';
    if (!st.userScripts) {
      tone = 'warn';
      text = 'Chưa tự cập nhật được: đang chạy bản đi kèm. Mở cài đặt tiện ích, bật «Cho phép tập lệnh người dùng» '
        + '(Allow User Scripts; Chrome cũ hơn 138: bật Chế độ dành cho nhà phát triển), rồi tải lại trang web.';
    } else if (st.shellOutdated) {
      tone = 'warn';
      text = 'Có bản v' + st.latest + ' cần phần vỏ mới (≥ v' + st.minShell + '). Máy đã chạy lệnh cài sẽ tự nhận '
        + 'trong vòng 15 phút; chưa cài thì xem hướng dẫn tại github.com/trithucnguyen97/Daiduongcaptcha.';
    } else if (st.lastError) {
      tone = 'warn';
      text = st.lastError + (st.mode === 'payload' ? ' Vẫn dùng lõi v' + st.payload + '.' : '');
    } else if (st.mode === 'payload') {
      tone = 'ok';
      text = st.payload !== openedWith ? 'Đã cập nhật lên v' + st.payload + '. Tải lại trang web để dùng bản mới.'
        : 'Đang dùng bản mới nhất (v' + st.payload + ', từ ' + (st.source === 'local' ? 'dist/ trên máy' : 'GitHub') + ').';
    } else text = 'Đang chạy bản đi kèm.';
    detail.dataset.tone = tone; detail.textContent = text;
  } catch (error) { detail.dataset.tone = 'warn'; detail.textContent = error.message; }
}
$('check-update').addEventListener('click', () => updateInfo(true));
$('open-settings').addEventListener('click', () => chrome.tabs.create({url: 'chrome://extensions/?id=' + chrome.runtime.id}));

chrome.tabs.onActivated.addListener(() => { initialized = false; update(); });
chrome.storage.onChanged.addListener(changes => {
  initialized = false; update();
  if (changes.payload) updateInfo();
});
update(); setInterval(update, 1300);
updateInfo();
