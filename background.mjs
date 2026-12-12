/** Điều phối Chrome: chỉ chuyển ảnh mã sang bộ đọc tại máy, không nhận hay lưu tài khoản/mật khẩu. */
import {settings, AUTO_REFRESH_ORIGINS} from './core.mjs';
import {presetFor, channelFor, checkUpdate} from './updater.mjs';
let creating;
let pending = 0;
let queue = Promise.resolve();
const statuses = new Map();
const webOrigin = value => { try { const u = new URL(value); return /^https?:$/.test(u.protocol) ? u.origin : null; } catch { return null; } };

chrome.sidePanel.setPanelBehavior({openPanelOnActionClick: true}).catch(() => {});
chrome.storage.local.setAccessLevel({accessLevel: 'TRUSTED_CONTEXTS'}).catch(() => {});
chrome.tabs.onRemoved.addListener(tabId => statuses.delete(tabId));
chrome.tabs.onUpdated.addListener((id, info) => { if (info.status === 'loading') statuses.delete(id); });

/** Nhận URL khung; trả cấu hình theo origin, không đưa cấu hình các trang khác về content script. */
async function configFor(url, topUrl = url) {
  const {global = {}, sites = {}} = await chrome.storage.local.get(['global', 'sites']);
  const origin = webOrigin(url);
  const site = sites[origin] || {};
  const top = sites[webOrigin(topUrl)] || {};
  // Cách đọc sẵn theo cổng (sites.json, tự cập nhật cùng phần ruột); người dùng lưu cấu hình trang thì ghi đè.
  return {...settings({...await presetFor(origin), ...global, ...top, ...site}), enabled: global.enabled !== false && top.enabled !== false && site.enabled !== false,
    autoRefresh: AUTO_REFRESH_ORIGINS.includes(origin) && top.autoRefresh !== false && site.autoRefresh !== false,
    selection: site.selection || null, origin};
}

/** Tạo đúng một tài liệu OCR; có DOM để giải ảnh SVG/Blob, lỗi được chuyển về thông báo gõ tay. */
async function ensureEngine() {
  const documentUrl = chrome.runtime.getURL('offscreen.html');
  const found = await chrome.runtime.getContexts({contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [documentUrl]});
  if (found.length) return;
  if (!creating) creating = chrome.offscreen.createDocument({url: 'offscreen.html', reasons: ['BLOBS'],
    justification: 'Giải mã ảnh CAPTCHA bằng Blob và canvas, nhận dạng ONNX hoàn toàn trên thiết bị.'}).finally(() => { creating = null; });
  await creating;
}

/** Nhận ảnh và cấu hình đã kiểm; xếp hàng tối đa bốn ảnh để giới hạn bộ nhớ, không gọi máy chủ. */
async function recognize(data, config) {
  if (typeof data !== 'string' || data.length > 1500000 || !/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(data)) {
    throw new Error('Ảnh không hợp lệ hoặc quá lớn.');
  }
  if (pending >= 4) throw new Error('Bộ đọc đang bận. Hãy bấm Đọc lại sau vài giây.');
  pending++;
  const task = queue.then(async () => {
    await ensureEngine();
    let timeout;
    const response = await Promise.race([
      chrome.runtime.sendMessage({target: 'engine', type: 'recognize', data, config}),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('timeout')), 25000); }),
    ]).catch(async error => {
      await chrome.offscreen.closeDocument().catch(() => {});
      throw error;
    }).finally(() => clearTimeout(timeout));
    if (!response?.ok) throw new Error('Bộ đọc chưa sẵn sàng. Bạn có thể nhập mã bằng tay.');
    return response.result;
  });
  queue = task.catch(() => {});
  try { return await task; } finally { pending--; }
}

/** Nhận thông điệp nội bộ; phân biệt trang với thanh bên và không nhận yêu cầu từ website qua postMessage. */
async function handle(message, sender) {
  const {type} = message;
  const panel = sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('panel.html');
  const frameUrl = sender.url?.startsWith('about:') ? sender.origin : sender.url;
  const origin = sender.tab && webOrigin(frameUrl);
  if (origin) {
    const config = await configFor(frameUrl, sender.tab.url);
    if (type === 'config') return config;
    if (type === 'channel') return channelFor(sender);
    if (type === 'cancel-pick') {
      await chrome.tabs.sendMessage(sender.tab.id, {target: 'content', type: 'cancel-pick'}).catch(() => {});
      return true;
    }
    if (type === 'recognize') {
      if (!config.enabled) return {text: null, disabled: true};
      const length = Number.isInteger(message.length) && message.length >= 3 && message.length <= 10 ? message.length : 0;
      return recognize(message.data, {...config, length: config.length || length});
    }
    if (type === 'status') {
      const states = statuses.get(sender.tab.id) || new Map();
      const allowed = ['idle', 'reading', 'filled', 'manual', 'error', 'disabled', 'picking'];
      const state = allowed.includes(message.state) ? message.state : 'idle';
      states.set(sender.frameId, {frameId: sender.frameId, origin, state, text: String(message.text || '').slice(0, 10),
        detail: String(message.detail || '').slice(0, 180), at: Date.now()});
      statuses.set(sender.tab.id, states);
      return true;
    }
    if (type === 'remember') {
      const {image, input} = message.selection || {};
      if (![image, input].every(v => typeof v === 'string' && v.length > 0 && v.length < 1500)) throw new Error('Vùng chọn không hợp lệ.');
      const {sites = {}} = await chrome.storage.local.get('sites');
      sites[origin] = {...sites[origin], selection: {image, input}};
      await chrome.storage.local.set({sites});
      await chrome.tabs.sendMessage(sender.tab.id, {target: 'content', type: 'cancel-pick'}).catch(() => {});
      return true;
    }
  }
  if (!panel) throw new Error('Yêu cầu không hợp lệ.');
  // Mở thanh bên: kiểm bản mới (tối đa 3 phút/lần); nút «Kiểm tra bản mới»: kiểm ngay. Kết quả kèm trạng thái để hiện.
  if (type === 'update-status') return checkUpdate({throttle: true});
  if (type === 'check-update') return checkUpdate();
  if (type === 'panel-state') {
    const tab = await chrome.tabs.get(message.tabId);
    const config = await configFor(tab.url);
    const states = [...(statuses.get(tab.id)?.values() || [])].filter(s => Date.now() - s.at < 180000);
    states.sort((a, b) => b.at - a.at);
    return {config, states, supported: !!webOrigin(tab.url)};
  }
  if (type === 'save') {
    const tab = await chrome.tabs.get(message.tabId);
    const origin = webOrigin(tab.url);
    if (!origin) throw new Error('Trang này không cho phép tiện ích chạy.');
    const {sites = {}} = await chrome.storage.local.get('sites');
    const before = sites[origin] || {};
    const {enabled, charset, letterCase, length} = settings(message.config);
    const autoRefresh = typeof message.config?.autoRefresh === 'boolean' ? message.config.autoRefresh : before.autoRefresh !== false;
    sites[origin] = {...before, enabled, charset, letterCase, length, autoRefresh, selection: message.reset ? null : before.selection};
    await chrome.storage.local.set({sites});
    await chrome.tabs.sendMessage(tab.id, {target: 'content', type: 'config-changed'}).catch(() => {});
    return true;
  }
  if (type === 'save-global') {
    // Bỏ trường «referrals» của bản cũ (đã gỡ phần giới thiệu BKF) khi lưu lại cấu hình chung.
    const {global: {referrals, ...global} = {}} = await chrome.storage.local.get('global');
    await chrome.storage.local.set({global: {...global, enabled: message.config?.enabled !== false}});
    const tabs = await chrome.tabs.query({});
    await Promise.allSettled(tabs.map(tab => chrome.tabs.sendMessage(tab.id, {target: 'content', type: 'config-changed'})));
    return true;
  }
  throw new Error('Chức năng không hợp lệ.');
}

/** Cùng một cổng cho content script đi kèm (onMessage) và phần ruột chạy bằng userScripts (onUserScriptMessage). */
function route(message, sender, respond) {
  if (message?.target !== 'background') return false;
  handle(message, sender).then(result => respond({ok: true, result}), () => respond({ok: false}));
  return true;
}
chrome.runtime.onMessage.addListener(route);
chrome.runtime.onUserScriptMessage?.addListener(route);
