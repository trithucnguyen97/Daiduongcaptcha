/** Bộ đọc hai mô hình ONNX tại máy; ảnh chỉ tồn tại trong bộ nhớ, không tải lên máy chủ. */
import {decode, supported, agree, settings} from './core.mjs';
import {preprocess} from './preprocess.mjs';
import {etaxMasks} from './etax-preprocess.mjs';
import {flatVariants} from './flat-preprocess.mjs';
ort.env.wasm.wasmPaths = chrome.runtime.getURL('vendor/');
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.logLevel = 'error';
let models;

/** Không nhận tham số; tải hai mô hình/bảng chữ đi kèm addon, lỗi khởi tạo được cho phép thử lại. */
async function loadModels() {
  if (!models) models = Promise.all(['old', 'beta'].map(async name => {
    const chars = await (await fetch(chrome.runtime.getURL(`models/${name}.json`))).json();
    const session = await ort.InferenceSession.create(chrome.runtime.getURL(`models/${name}.onnx`),
      {executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3});
    return {session, chars};
  })).catch(error => { models = null; throw error; });
  return models;
}

/**
 * Nhận data URI; kiểm SVG trước giải ảnh, chỉ bỏ nhiễu tách rời ở mẫu sáu path chữ của cổng hóa đơn.
 * Trả {data, length}: length = 6 khi khớp mẫu cổng hóa đơn (mỗi path tô là một ký tự), ngược lại 0.
 */
function cleanSvg(data) {
  if (!data.startsWith('data:image/svg+xml;base64,')) return {data, length: 0};
  const raw = new TextDecoder().decode(Uint8Array.from(atob(data.split(',')[1]), c => c.charCodeAt(0)));
  if (/<!|<script|foreignObject|\bon\w+\s*=|href\s*=|url\s*\(/i.test(raw)) throw new Error('svg');
  const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
  const allowed = new Set(['svg', 'g', 'path', 'text', 'rect', 'line', 'polyline', 'polygon', 'circle', 'ellipse']);
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg'
    || [...doc.querySelectorAll('*')].some(node => !allowed.has(node.localName))) throw new Error('svg');
  const paths = [...doc.documentElement.children].filter(n => n.localName === 'path');
  const filled = paths.filter(p => p.hasAttribute('fill') && p.getAttribute('fill') !== 'none');
  const portal = filled.length === 6;
  if (portal) {
    paths.filter(p => p.getAttribute('fill') === 'none' && p.hasAttribute('stroke')).forEach(p => p.remove());
    // Chữ cổng hóa đơn tô xám #111–#333: tô đen cho mô hình đọc chắc hơn (đo trên 7 ảnh mẫu: «Tự nhận» từ 4/7 lên 7/7).
    filled.forEach(p => p.setAttribute('fill', '#000'));
  }
  const clean = new XMLSerializer().serializeToString(doc);
  const out = 'data:image/svg+xml;base64,' + btoa(Array.from(new TextEncoder().encode(clean), b => String.fromCharCode(b)).join(''));
  return {data: out, length: portal ? 6 : 0};
}

/** Nhận data URI đã làm sạch; trả canvas nền trắng, lỗi khi ảnh quá lớn/hỏng, luôn thu hồi Blob URL. */
async function imageCanvas(safe) {
  const match = /^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/.exec(safe);
  if (!match || safe.length > 1500000) throw new Error('image');
  const blob = new Blob([Uint8Array.from(atob(match[2]), c => c.charCodeAt(0))], {type: match[1]});
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    // Tài liệu nền không được vẽ: chờ onload để tránh decode() bị chờ lượt hiển thị trong Chrome offscreen.
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('decode-timeout')), 5000);
      image.onload = () => { clearTimeout(timeout); resolve(); };
      image.onerror = () => { clearTimeout(timeout); reject(new Error('decode')); };
      image.src = url;
    });
    const w = image.naturalWidth, h = image.naturalHeight;
    if (w < 8 || h < 8 || w > 2048 || h > 512 || w * h > 1000000) throw new Error('size');
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(image, 0, 0);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}

/** Nhận canvas và chỉ số biến thể; trả tensor xám chuẩn hóa [-1,1], giữ đúng tỷ lệ khung ảnh. */
function tensorFor(source, variant) {
  const ctx = source.getContext('2d', {willReadFrequently: true});
  const pixels = ctx.getImageData(0, 0, source.width, source.height).data;
  const {data, width} = preprocess(pixels, source.width, source.height, variant);
  return new ort.Tensor('float32', data, [1, 1, 64, width]);
}

/** Nhận mô hình, canvas/biến thể và cấu hình; trả một lần giải CTC, luôn giải phóng tensor cả khi lỗi nhận dạng. */
async function readModel(reader, source, variant, config) {
  const {session, chars} = reader;
  const input = tensorFor(source, variant);
  let outputs;
  try {
    outputs = await session.run({[session.inputNames[0]]: input});
    const output = outputs[session.outputNames[0]];
    if (output.dims.length !== 3 || output.dims[1] !== 1 || output.dims[2] !== chars.length) throw new Error('tensor-shape');
    return decode(output.data, chars, config);
  } finally {
    input.dispose();
    if (outputs) Object.values(outputs).forEach(value => value.dispose());
  }
}

/**
 * Cách tạo bản đọc bổ sung theo cổng: chỉ chạy khi hai mô hình chưa cùng chốt trên ảnh gốc.
 * pooled: gom mọi bản phụ vào một lần lọc (eTax, bản phụ là các mặt nạ màu của cùng một ảnh nhỏ).
 * each: mỗi bản phụ phải qua đủ bộ lọc như ảnh gốc (bốn biến thể, hai mô hình cùng chốt), ít nhất hai bản
 * chốt cùng một mã và không bản nào chốt mã khác. Gom chung cho dichvucong làm lỏng bộ lọc, sinh mã sai (13/12).
 */
const RESCUES = {
  'https://thuedientu.gdt.gov.vn': {masks: etaxMasks, mode: 'pooled'},
  'https://dichvucong.gdt.gov.vn': {masks: flatVariants, mode: 'each'},
};

/** Nhận ảnh, mô hình/kết quả cũ/cấu hình và cách tạo bản phụ; đọc bổ sung, không phủ quyết ứng viên cũ đủ mạnh. */
async function rescue(source, readers, choices, config, {masks: makeMasks, mode}) {
  const ctx = source.getContext('2d', {willReadFrequently: true});
  const pixels = ctx.getImageData(0, 0, source.width, source.height).data;
  const masks = makeMasks(pixels, source.width, source.height);
  if (!masks.length) return null;
  const canvases = masks.map(mask => {
    const canvas = document.createElement('canvas'); canvas.width = mask.width; canvas.height = mask.height;
    canvas.getContext('2d').putImageData(new ImageData(mask.data, mask.width, mask.height), 0, 0);
    return canvas;
  });
  const consistent = text => text && choices.every(choice => !choice || choice.text === text) ? text : null;
  try {
    if (mode === 'each') {
      const found = new Map();
      for (const canvas of canvases) {
        const extra = [];
        for (const reader of readers) {
          const readings = [];
          for (let i = 0; i < 4; i++) readings.push(await readModel(reader, canvas, i, config));
          extra.push(supported(readings, config));
        }
        const text = agree(...extra);
        if (text) found.set(text, (found.get(text) || 0) + 1);
      }
      // Một bản phụ đơn lẻ từng đọc nhầm 0 gạch chéo thành o/e; cần ít nhất hai bản cùng chốt.
      const [[text, count] = []] = found;
      return found.size === 1 && count >= 2 ? consistent(text) : null;
    }
    const extra = [];
    for (const reader of readers) {
      const readings = [];
      for (const canvas of canvases) readings.push(await readModel(reader, canvas, 0, config));
      extra.push(supported(readings, config));
    }
    return consistent(agree(...extra));
  } finally { canvases.forEach(canvas => { canvas.width = 0; canvas.height = 0; }); }
}

/** Nhận ảnh/cấu hình; trả text hoặc null và thời gian, không coi điểm mô hình là xác suất đúng. */
export async function recognize(data, rawConfig) {
  const start = performance.now();
  const config = settings(rawConfig);
  const svg = cleanSvg(data);
  // Người dùng để «Tự nhận» độ dài: mẫu cổng hóa đơn biết chắc 6 ký tự (đếm path chữ), dùng số đó để lọc kết quả.
  if (!config.length && svg.length) config.length = svg.length;
  const canvas = await imageCanvas(svg.data);
  const readers = await loadModels();
  try {
    const choices = [];
    for (const reader of readers) {
      const readings = [];
      for (let i = 0; i < 4; i++) readings.push(await readModel(reader, canvas, i, config));
      choices.push(supported(readings, config));
    }
    let text = agree(...choices);
    // Chỉ cổng có mẫu ảnh đã đo (RESCUES) mới đọc bổ sung; các cổng khác và bộ lọc chắc chắn giữ nguyên.
    const extra = Object.hasOwn(RESCUES, rawConfig?.origin) && RESCUES[rawConfig.origin];
    if (!text && extra) text = await rescue(canvas, readers, choices, config, extra);
    return {text, elapsed: Math.round(performance.now() - start)};
  } finally { canvas.width = 0; canvas.height = 0; }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.target !== 'engine' || sender.id !== chrome.runtime.id || sender.tab) return false;
  recognize(message.data, message.config).then(result => respond({ok: true, result}), () => respond({ok: false}));
  return true;
});
