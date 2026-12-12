/** Tách nền vàng và nhiễu màu của ảnh eTax nhỏ; chỉ tạo bản OCR trong bộ nhớ, không thay ảnh trên trang. */

/** Nhận RGBA/cỡ ảnh; trả bốn biến thể hoặc [] nếu khác mẫu nền vàng nhỏ, lỗi khi pixel không khớp kích thước. */
export function etaxMasks(pixels, width, height) {
  if (pixels.length !== width * height * 4) throw new Error('pixels');
  if (width < 40 || width > 140 || height < 12 || height > 50) return [];
  const corners = [0, width - 1, (height - 1) * width, width * height - 1];
  const yellow = corners.filter(i => pixels[i * 4] > 150 && pixels[i * 4 + 1] > 100 && pixels[i * 4 + 2] < 160);
  if (yellow.length < 3) return [];
  // Giá trị lớn nhất trong RGB làm sáng nét nhiễu có màu, vẫn giữ lõi chữ đen; hai mức tránh lệ thuộc một ngưỡng.
  return [80, 170].flatMap(threshold => [3, 6].map(pad => {
    const w = width + pad * 2, h = height + pad * 2;
    const data = new Uint8ClampedArray(w * h * 4); data.fill(255);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const input = (y * width + x) * 4, output = ((y + pad) * w + x + pad) * 4;
      const maximum = Math.max(pixels[input], pixels[input + 1], pixels[input + 2]);
      const value = maximum < threshold ? 0 : 255;
      data[output] = value; data[output + 1] = value; data[output + 2] = value;
    }
    return {data, width: w, height: h};
  }));
}
