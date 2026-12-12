/**
 * Phần vỏ chạy trên mọi khung (cố định, cài 1 lần): chuyển lệnh của thanh bên tới phần ruột tải từ GitHub.
 * Phần ruột chạy bằng chrome.userScripts nên không nhận được chrome.tabs.sendMessage; ở đây nhận thay rồi phát
 * một sự kiện DOM tên riêng cho khung này (background cấp, trang web không biết), không kèm dữ liệu.
 * Khi đang chạy bản đi kèm (content.js tự nghe onMessage) thì không làm gì.
 */
(() => {
  if (globalThis.__ddcShell) return;
  globalThis.__ddcShell = true;
  const TYPES = ['config-changed', 'poll', 'cancel-pick', 'reread', 'pick'];
  let channel = null;
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.target !== 'content' || !TYPES.includes(message.type)) return false;
    if (document.documentElement?.getAttribute('data-ddc-active') !== 'payload') return false;
    channel ||= chrome.runtime.sendMessage({target: 'background', type: 'channel'})
      .then(response => { if (!response?.ok) throw new Error('channel'); return response.result; });
    channel.then(name => document.dispatchEvent(new Event(name + ':' + message.type)))
      .catch(() => { channel = null; });
    respond(true);
    return false;
  });
})();
