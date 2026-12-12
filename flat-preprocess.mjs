/** Làm phẳng nền xám chuyển màu ngang (dichvucong.gdt.gov.vn); chỉ tạo bản OCR trong bộ nhớ, không thay ảnh trên trang. */

/**
 * Nhận RGBA/cỡ ảnh; trả bốn biến thể RGBA xám hoặc [] nếu cỡ ảnh khác mẫu, lỗi khi pixel không khớp kích thước.
 * Lý do: ảnh 150×38 có nền xám đậm dần sang trái và chữ lốm đốm; hai mô hình không cùng chốt ở ~1/3 số ảnh.
 * Chia mỗi điểm cho điểm sáng nhất của cột (bỏ viền 2 px) để nền thành trắng đều, rồi làm mịn/tăng tương phản
 * cho kín nét chữ. Đo trên 60 ảnh thật (13/12): tự điền từ 41/60 lên 46/60, 5 mã cứu thêm đều đúng;
 * ảnh còn lại để etax-refresh.js tự bấm nút đổi ảnh (tối đa 2 lần).
 */
export function flatVariants(pixels, width, height) {
  if (pixels.length !== width * height * 4) throw new Error('pixels');
  if (width < 60 || width > 400 || height < 20 || height > 100) return [];
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = pixels[i * 4] * 0.299 + pixels[i * 4 + 1] * 0.587 + pixels[i * 4 + 2] * 0.114;
  const edge = (x, y) => x < 2 || y < 2 || x >= width - 2 || y >= height - 2;
  const flat = new Float32Array(width * height);
  for (let x = 0; x < width; x++) {
    let light = 1;
    for (let y = 2; y < height - 2; y++) light = Math.max(light, gray[y * width + x]);
    for (let y = 0; y < height; y++) flat[y * width + x] = edge(x, y) ? 1 : Math.min(1, gray[y * width + x] / light);
  }
  const blur = source => {
    const out = new Float32Array(source.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let sum = 0, count = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < height && xx >= 0 && xx < width) { sum += source[yy * width + xx]; count++; }
      }
      out[y * width + x] = sum / count;
    }
    return out;
  };
  const soft = blur(flat);
  const rgba = (source, low = 0, gamma = 1) => {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < source.length; i++) {
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.round(255 * Math.max(0, (source[i] - low) / (1 - low)) ** gamma);
      data[i * 4 + 3] = 255;
    }
    return {data, width, height};
  };
  return [rgba(flat), rgba(soft), rgba(soft, 0, 2), rgba(flat, 0.3, 1.5)];
}
