/**
 * Tự cập nhật "phần ruột" của Đại Dương CAPTCHA, cùng cách với Push ghi chú:
 * - Phần vỏ (cài 1 lần): background, thanh bên, bộ đọc OCR + mô hình, shell-cs.js.
 * - Phần ruột (tải từ GitHub, đã ký): logic chạy trên trang (dò ảnh/ô, chụp ảnh, chọn vùng, điền mã)
 *   và sites.json (cách đọc sẵn theo trang). Kiểm SHA-256 + chữ ký ECDSA P-256 rồi mới dùng.
 * Logic trên trang chạy bằng chrome.userScripts (cần bật «Cho phép tập lệnh người dùng»); chưa bật thì chạy
 * bản đi kèm trong gói cài (đăng ký bằng chrome.scripting), riêng sites.json vẫn cập nhật được.
 *
 * config.json:  { remoteBase: "https://raw.githubusercontent.com/<owner>/<repo>/main/<thư mục>/" }
 * version.json: { version, minShell, files: [{ file, world, sha256 }], sig }
 *   world: USER_SCRIPT | MAIN (mã chạy trên trang) hoặc DATA (dữ liệu cho background)
 *   sig = ECDSA P-256/SHA-256 trên  version + "\n" + từng dòng "file:world:sha256"
 */
const MATCHES = ['http://*/*', 'https://*/*'];
const BUNDLED_ID = 'ddc-bundled';
const BUNDLED_JS = ['detect.js', 'capture.js', 'picker.js', 'etax-refresh.js', 'mst-status.js', 'content.js'];
export const SHELL_VERSION = chrome.runtime.getManifest().version;

let lastError = '', lastCheckAt = 0, checking = null, applying = null, presetsP = null, pubKeyP = null, channelKeyP = null;

export function cmpVer(a, b) {
  const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const b64ToBytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function getJSON(url) {
  const r = await fetch(url, {cache: 'no-store'});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const shellConfig = () => getJSON(chrome.runtime.getURL('config.json')).catch(() => ({}));
function pubKey() {
  pubKeyP ||= getJSON(chrome.runtime.getURL('pubkey.json')).then(j => crypto.subtle.importKey('jwk',
    {kty: j.kty, crv: j.crv, x: j.x, y: j.y, ext: true}, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']));
  pubKeyP.catch(() => { pubKeyP = null; });
  return pubKeyP;
}
function ghError(status) {
  if (status === 403) return 'GitHub từ chối hoặc vượt giới hạn (HTTP 403)';
  if (status === 404) return 'chưa có bản phát hành (HTTP 404)';
  return 'HTTP ' + status;
}

/** Nguồn tải: dist/ trong thư mục cài (máy phát triển vừa build) và GitHub. */
async function sources(localOnly) {
  const out = [];
  const local = f => fetch(chrome.runtime.getURL('dist/' + f), {cache: 'no-store'});
  try { const r = await local('version.json'); if (r.ok) out.push({v: await r.json(), get: local, kind: 'local'}); } catch {}
  if (localOnly) return out;
  const {remoteBase} = await shellConfig();
  if (remoteBase) {
    const gh = f => fetch(remoteBase + f + '?t=' + Date.now(), {cache: 'no-store'});
    try {
      const r = await gh('version.json');
      if (!r.ok) throw new Error(ghError(r.status));
      out.push({v: await r.json(), get: gh, kind: 'github'});
    } catch (e) { lastError = 'Không đọc được bản phát hành trên GitHub: ' + e.message; }
  }
  return out;
}

/** Tải từng file, so SHA-256 rồi kiểm chữ ký; sai bất kỳ chỗ nào thì bỏ cả bản. */
async function download(src) {
  const {v} = src, files = [];
  for (const f of v.files) {
    const r = await src.get(f.file);
    if (!r.ok) throw new Error('Không tải được ' + f.file + ' (' + ghError(r.status) + ')');
    const buf = await r.arrayBuffer();
    if (hex(await crypto.subtle.digest('SHA-256', buf)) !== f.sha256) throw new Error('SHA-256 của ' + f.file + ' không khớp');
    files.push({file: f.file, world: f.world, code: new TextDecoder().decode(buf)});
  }
  const msg = new TextEncoder().encode(v.version + '\n' + v.files.map(f => f.file + ':' + f.world + ':' + f.sha256).join('\n'));
  if (!await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, await pubKey(), b64ToBytes(v.sig), msg)) {
    throw new Error('Sai chữ ký — bỏ qua bản tải về');
  }
  return files;
}

/** Trả true khi trình duyệt cho dùng userScripts (Chrome 138+: công tắc «Cho phép tập lệnh người dùng»). */
export async function userScriptsOk() {
  try {
    if (!chrome.userScripts?.getScripts) return false;
    await chrome.userScripts.getScripts();
    return true;
  } catch { return false; }
}

async function registerBundled() {
  const found = await chrome.scripting.getRegisteredContentScripts({ids: [BUNDLED_ID]});
  // Bản vỏ mới có thể thêm file: đăng ký lại khi danh sách đã lưu khác BUNDLED_JS.
  if (found.length && found[0].js?.join() === BUNDLED_JS.join()) return;
  if (found.length) await chrome.scripting.unregisterContentScripts({ids: [BUNDLED_ID]});
  await chrome.scripting.registerContentScripts([{id: BUNDLED_ID, matches: MATCHES, js: BUNDLED_JS, allFrames: true,
    matchOriginAsFallback: true, runAt: 'document_idle', persistAcrossSessions: true}]);
}
async function unregisterBundled() {
  const found = await chrome.scripting.getRegisteredContentScripts({ids: [BUNDLED_ID]});
  if (found.length) await chrome.scripting.unregisterContentScripts({ids: [BUNDLED_ID]});
}
async function registerPayload(files) {
  await chrome.userScripts.configureWorld({messaging: true});
  const old = await chrome.userScripts.getScripts();
  if (old.length) await chrome.userScripts.unregister({ids: old.map(s => s.id)});
  await chrome.userScripts.register(files.map((f, i) => ({id: 'ddc-' + i + '-' + f.file.replace(/[^a-z0-9]/gi, '_'),
    matches: MATCHES, js: [{code: f.code}], allFrames: true, runAt: 'document_idle',
    world: f.world === 'MAIN' ? 'MAIN' : 'USER_SCRIPT'})));
}

/**
 * Chọn đúng một bản logic chạy trên trang: phần ruột (userScripts) nếu có và được phép, ngược lại bản đi kèm.
 * Trả 'payload' hoặc 'bundled'. Gọi nhiều lần không sao (dùng chung một lượt đang chạy).
 */
export function applyMode() {
  applying ||= (async () => {
    const {payload, payloadRegistered} = await chrome.storage.local.get(['payload', 'payloadRegistered']);
    const code = payload?.files.filter(f => f.world !== 'DATA') || [];
    if (code.length && await userScriptsOk()) {
      try {
        const existing = await chrome.userScripts.getScripts();
        if (payloadRegistered !== payload.version || existing.length !== code.length) {
          await registerPayload(code);
          await chrome.storage.local.set({payloadRegistered: payload.version});
        }
        await unregisterBundled();
        return 'payload';
      } catch (e) { lastError = 'Chưa bật được phần ruột: ' + (e?.message || e); }
    }
    await registerBundled();
    if (await userScriptsOk()) {
      const old = await chrome.userScripts.getScripts();
      if (old.length) await chrome.userScripts.unregister({ids: old.map(s => s.id)});
    }
    await chrome.storage.local.remove('payloadRegistered');
    return 'bundled';
  })().finally(() => { applying = null; });
  return applying;
}

/** Trạng thái cho thanh bên: phiên bản vỏ/ruột, nguồn, quyền userScripts, lỗi gần nhất. */
export async function status() {
  const mode = await applyMode().catch(e => { lastError = String(e?.message || e); return 'bundled'; });
  const {payload, latestRemote} = await chrome.storage.local.get(['payload', 'latestRemote']);
  return {shell: SHELL_VERSION, payload: payload?.version || null, source: payload?.source || null,
    updatedAt: payload?.at || 0, mode, userScripts: await userScriptsOk(), lastCheckAt, lastError,
    latest: latestRemote?.version || null, minShell: latestRemote?.minShell || null,
    shellOutdated: !!(latestRemote?.minShell && cmpVer(SHELL_VERSION, latestRemote.minShell) < 0)};
}

/** Kiểm bản mới (GitHub + dist/ trên máy); throttle: bỏ qua nếu vừa kiểm trong 3 phút. */
export function checkUpdate({throttle = false, localOnly = false} = {}) {
  if (checking) return checking;
  if (throttle && Date.now() - lastCheckAt < 3 * 60 * 1000) return status();
  checking = (async () => {
    lastCheckAt = Date.now(); lastError = '';
    const {payload: cur} = await chrome.storage.local.get('payload');
    let list = await sources(localOnly);
    const gh = list.find(s => s.kind === 'github');
    if (gh) await chrome.storage.local.set({latestRemote: {version: gh.v.version, minShell: gh.v.minShell || null}});
    list = list.filter(s => s.v?.version && s.v.sig && Array.isArray(s.v.files)
      && (!s.v.minShell || cmpVer(SHELL_VERSION, s.v.minShell) >= 0));
    list.sort((a, b) => cmpVer(b.v.version, a.v.version));
    const best = list[0];
    if (best && (!cur || cmpVer(best.v.version, cur.version) > 0)) {
      const files = await download(best);
      await chrome.storage.local.set({payload: {version: best.v.version, files, source: best.kind, at: Date.now()}});
      await chrome.storage.local.remove('payloadRegistered');
      presetsP = null;
    }
    return status();
  })().catch(async e => { lastError = String(e?.message || e); return status(); })
    .finally(() => { checking = null; });
  return checking;
}

/**
 * Cách đọc sẵn theo origin (sites.json): bản trong phần ruột nếu có, ngược lại bản đi kèm.
 * Mỗi mục: { origin: "<regex>", config: { charset, letterCase, length } }.
 */
export async function presetFor(origin) {
  presetsP ||= (async () => {
    const {payload} = await chrome.storage.local.get('payload');
    const data = payload?.files.find(f => f.world === 'DATA' && f.file === 'sites.json');
    const text = data ? data.code : await (await fetch(chrome.runtime.getURL('sites.json'))).text();
    return JSON.parse(text).flatMap(p => {
      try { return [{re: new RegExp(p.origin), config: p.config || {}}]; } catch { return []; }
    });
  })();
  presetsP.catch(() => { presetsP = null; });
  const list = await presetsP.catch(() => []);
  const hit = list.find(p => p.re.test(origin || ''));
  if (!hit) return {};
  const {charset, letterCase, length} = hit.config;
  return Object.fromEntries(Object.entries({charset, letterCase, length}).filter(([, v]) => v !== undefined));
}

/**
 * Tên kênh sự kiện riêng cho một khung: shell-cs.js (có chrome.runtime.onMessage) chuyển lệnh của thanh bên
 * tới phần ruột (thế giới USER_SCRIPT không nhận được tin từ extension). Trang web không biết tên này.
 */
export async function channelFor(sender) {
  channelKeyP ||= (async () => {
    let {channelKey} = await chrome.storage.session.get('channelKey');
    if (!channelKey) {
      channelKey = hex(crypto.getRandomValues(new Uint8Array(16)));
      await chrome.storage.session.set({channelKey});
    }
    return channelKey;
  })();
  const key = await channelKeyP;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key + ':' + sender.tab.id + ':' + sender.frameId));
  return 'ddc-' + hex(digest).slice(0, 24);
}

/**
 * Phần vỏ: bộ cập nhật trên máy (install/macos, install/windows) thay file trên đĩa, manifest.json sau cùng.
 * Thấy phiên bản trong manifest.json trên đĩa khác bản đang chạy thì nạp lại extension để dùng file mới.
 */
export async function watchShell() {
  try {
    const disk = await getJSON(chrome.runtime.getURL('manifest.json'));
    if (disk.version && disk.version !== SHELL_VERSION) chrome.runtime.reload();
  } catch {}
}

chrome.alarms.create('ddc-update', {periodInMinutes: 15});
chrome.alarms.create('ddc-shell', {periodInMinutes: 1});
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'ddc-update') checkUpdate().then(() => applyMode()).catch(() => {});
  if (a.name === 'ddc-shell') watchShell();
});
chrome.runtime.onStartup.addListener(() => { checkUpdate().then(() => applyMode()).catch(() => {}); });
chrome.runtime.onInstalled.addListener(() => {
  // Vỏ mới cài/nạp lại: Chrome đã xóa script đăng ký động -> đăng ký lại.
  chrome.storage.local.remove('payloadRegistered').then(() => checkUpdate()).then(() => applyMode()).catch(() => {});
});
applyMode().catch(() => {});
watchShell();
