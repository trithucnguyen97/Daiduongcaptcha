/** Tiền xử lý ảnh thuần tại máy, Lanczos giữ nét chữ nhỏ thay vì phụ thuộc phép co ảnh của từng trình duyệt. */
const clamp = value => Math.max(0, Math.min(255, Math.round(value)));
const lanczos = value => {
  if (Math.abs(value) < 1e-8) return 1;
  if (Math.abs(value) >= 3) return 0;
  const x = Math.PI * value;
  return Math.sin(x) / x * Math.sin(x / 3) / (x / 3);
};

/** Nhận hai kích thước trục; trả các trọng số chuẩn hóa có biên giới hạn trong ảnh gốc. */
function coefficients(input, output) {
  const ratio = input / output, scale = Math.max(1, ratio), support = scale * 3;
  return Array.from({length: output}, (_, i) => {
    const center = (i + 0.5) * ratio;
    const left = Math.max(0, Math.floor(center - support + 0.5));
    const right = Math.min(input, Math.floor(center + support + 0.5));
    const weights = Array.from({length: right - left}, (_, j) => lanczos((j + left - center + 0.5) / scale));
    const sum = weights.reduce((a, b) => a + b, 0);
    return {left, weights: weights.map(w => w / sum)};
  });
}

/** Nhận mảng RGB và khổ gốc/đích; trả RGB đã co Lanczos hai trục, lỗi nếu kích thước không khớp. */
function resize(rgb, w, h, tw, th) {
  const xs = coefficients(w, tw), ys = coefficients(h, th);
  const temp = new Uint8Array(tw * h * 3), result = new Uint8Array(tw * th * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < tw; x++) {
    const {left, weights} = xs[x];
    for (let c = 0; c < 3; c++) {
      let value = 0;
      for (let k = 0; k < weights.length; k++) value += rgb[(y * w + left + k) * 3 + c] * weights[k];
      temp[(y * tw + x) * 3 + c] = clamp(value);
    }
  }
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const {left, weights} = ys[y];
    for (let c = 0; c < 3; c++) {
      let value = 0;
      for (let k = 0; k < weights.length; k++) value += temp[((left + k) * tw + x) * 3 + c] * weights[k];
      result[(y * tw + x) * 3 + c] = clamp(value);
    }
  }
  return result;
}
const luminance = (r, g, b) => (19595 * r + 38470 * g + 7471 * b + 32768) >> 16;

/** Nhận pixel RGBA/cỡ ảnh/biến thể; trả tensor số thực 64px cao, không làm mất nét nhiễu trên ảnh người dùng xem. */
export function preprocess(pixels, width, height, variant) {
  if (pixels.length !== width * height * 4) throw new Error('pixels');
  const px = variant === 1 ? 10 : 0, py = variant === 1 ? 5 : 0;
  const w = width + px * 2, h = height + py * 2;
  const rgb = new Uint8Array(w * h * 3); rgb.fill(255);
  let min = 255, max = 0;
  const gray = new Uint8Array(width * height);
  if (variant >= 2) for (let i = 0; i < gray.length; i++) {
    gray[i] = luminance(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]);
    min = Math.min(min, gray[i]); max = Math.max(max, gray[i]);
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, out = ((y + py) * w + x + px) * 3;
    if (variant >= 2) {
      let value = gray[i];
      if (variant === 2 && max > min) value = Math.floor((value - min) * 255 / (max - min));
      if (variant === 3) value = value < 150 ? 0 : 255;
      rgb[out] = value; rgb[out + 1] = value; rgb[out + 2] = value;
    } else for (let c = 0; c < 3; c++) rgb[out + c] = pixels[i * 4 + c];
  }
  const targetWidth = Math.max(8, Math.min(1024, Math.floor(w * 64 / h)));
  const resized = resize(rgb, w, h, targetWidth, 64);
  const data = new Float32Array(targetWidth * 64);
  for (let i = 0; i < data.length; i++) data[i] = luminance(resized[i * 3], resized[i * 3 + 1], resized[i * 3 + 2]) / 127.5 - 1;
  return {data, width: targetWidth};
}
