# Đại Dương CAPTCHA

Extension Chrome đọc ảnh mã xác nhận (chữ/số) ngay trên máy rồi điền vào ô mã. Người dùng tự kiểm tra mã và tự nhấn Enter để đăng nhập. Extension không gửi ảnh lên máy chủ và không đọc mật khẩu.

## Hướng dẫn cài đặt

Cần Google Chrome bản 120 trở lên. Mỗi máy chỉ cài một lần; về sau phần chính tự cập nhật.

### Bước 1 — Tải gói cài

1. Mở trang <https://github.com/trithucnguyen97/Daiduongcaptcha>.
2. Bấm nút xanh **Code** rồi chọn **Download ZIP**. Gói nặng khoảng 70 MB.
3. Giải nén vào một chỗ **cố định**, ví dụ `Documents/DaiDuongCaptcha`. Bạn sẽ có thư mục `Daiduongcaptcha-main`; bên trong thư mục đó phải có tệp `manifest.json`.

> Không xóa hay di chuyển thư mục này sau khi cài: Chrome chạy extension trực tiếp từ đó.

### Bước 2 — Nạp vào Chrome

1. Gõ `chrome://extensions` vào thanh địa chỉ rồi nhấn Enter.
2. Bật công tắc **Chế độ dành cho nhà phát triển** (Developer mode) ở góc trên bên phải.
3. Bấm **Tải tiện ích đã giải nén** (Load unpacked) và chọn thư mục `Daiduongcaptcha-main` ở bước 1.
4. Thẻ **Đại Dương CAPTCHA — Đọc mã xác nhận** sẽ xuất hiện.

### Bước 3 — Bật tự cập nhật

1. Trên thẻ Đại Dương CAPTCHA, bấm **Chi tiết** (Details).
2. Bật công tắc **Cho phép tập lệnh người dùng** (Allow User Scripts).
   Trên Chrome cũ hơn bản 138 không có công tắc này: chỉ cần bật Chế độ dành cho nhà phát triển ở bước 2.

Bỏ qua bước này thì extension vẫn đọc mã được, nhưng chỉ dùng bản có trong gói cài và không nhận bản mới.

### Bước 4 — Ghim và kiểm tra

1. Bấm biểu tượng mảnh ghép 🧩 trên thanh công cụ Chrome, rồi bấm ghim 📌 cạnh **Đại Dương CAPTCHA**.
2. Bấm biểu tượng Đại Dương để mở thanh bên. Ở thẻ **Cập nhật**, dòng chữ xanh *«Đang dùng bản mới nhất (vX, từ GitHub)»* nghĩa là đã cài xong.
3. Tải lại (F5) các trang đăng nhập đang mở. Từ giờ extension tự đọc và điền mã; bạn kiểm tra mã rồi tự nhấn Enter để đăng nhập.

### Khi có bản phần vỏ mới

Thường không cần làm gì: phần chính tự cập nhật. Chỉ khi thanh bên báo *«cần cài lại gói mới»* thì làm như sau:

1. Tải ZIP mới như bước 1.
2. Giải nén **đè** vào đúng thư mục cũ.
3. Vào `chrome://extensions` và bấm nút tải lại (↻) trên thẻ Đại Dương CAPTCHA.

Cấu hình đã lưu cho từng trang vẫn được giữ nguyên.

### Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Thanh bên báo «Chưa tự cập nhật được» | Làm lại bước 3, rồi tải lại trang web. |
| Không thấy mã được điền | Tải lại trang web. Nếu vẫn không được, bấm **Chọn ảnh và ô mã trên trang**, rồi bấm vào ảnh mã và ô nhập mã. |
| Đọc sai mã thường xuyên trên một trang | Ở thanh bên, chọn đúng **Loại ký tự** và **Số ký tự** cho trang đó. |
| Chrome hỏi «Tắt tiện ích ở chế độ nhà phát triển?» | Bấm **Giữ** hoặc đóng hộp thoại. Không chọn Tắt. |
| Thanh bên báo lỗi GitHub (HTTP 403/404) | Kiểm tra mạng; extension vẫn dùng bản đang có và tự thử lại sau 15 phút. |

Gỡ cài đặt: vào `chrome://extensions` → **Xóa** trên thẻ Đại Dương CAPTCHA, rồi xóa thư mục đã giải nén.

## Tự cập nhật

Extension chia làm hai phần.

**Phần vỏ** chỉ cài một lần. Phần này gồm thanh bên, bộ đọc OCR cùng mô hình, và `background.mjs`.

**Phần ruột** gồm:
- logic chạy trên trang: dò ảnh và ô nhập, chụp ảnh, chọn vùng, điền mã;
- `sites.json`: cách đọc đặt sẵn cho từng trang.

Mỗi máy tải phần ruột từ `dist/` trên nhánh `main` mỗi 15 phút, hoặc ngay khi mở thanh bên. Trước khi dùng, extension kiểm mã SHA-256 và chữ ký ECDSA của từng tệp. Bản nào sai chữ ký thì bỏ qua.

Nếu chưa bật «Cho phép tập lệnh người dùng», extension vẫn chạy bằng bản đi kèm trong gói cài. Riêng `sites.json` vẫn cập nhật được.

## Phát hành (máy có khóa ký `~/.ddbg-signing/ddbg-private.pem`)

```bash
node tools/build.mjs
```

```bash
node tools/release.mjs "Mô tả thay đổi"
```

- `build.mjs` tăng số phiên bản trong `tools/payload.json`, gộp các tệp chạy trên trang, rồi ký vào `dist/`. Muốn thử trên máy trước khi đẩy lên: mở thanh bên rồi bấm **Kiểm tra bản mới**. Extension cài từ thư mục này sẽ đọc luôn `dist/`.
- Nếu sửa phần vỏ thì cần làm thêm hai việc:
  - tăng `version` trong `manifest.json` và `minShell` trong `tools/payload.json`;
  - báo các máy tải gói mới.
