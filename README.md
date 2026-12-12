# Đại Dương CAPTCHA

Extension Chrome đọc ảnh mã xác nhận (chữ/số) ngay trên máy rồi điền vào ô mã. Người dùng tự kiểm tra mã và tự nhấn Enter để đăng nhập. Extension không gửi ảnh lên máy chủ và không đọc mật khẩu.

## Hướng dẫn cài đặt

Cần Google Chrome bản 120 trở lên. Mỗi máy chỉ cài **một lần**. Sau đó cả extension lẫn phần chính đều tự cập nhật từ kho này; không cần tải lại hay giải nén gì nữa. Không cần quyền quản trị máy.

### Bước 1 — Chạy lệnh cài

**Windows**

1. Bấm Start, gõ `PowerShell`, rồi mở **Windows PowerShell**. Không cần chạy với quyền quản trị.
2. Dán lệnh dưới đây rồi nhấn Enter:

   ```powershell
   irm https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main/install/windows/install.ps1 | iex
   ```

**macOS**

1. Nhấn Cmd+Space, gõ `Terminal`, rồi nhấn Enter.
2. Dán lệnh dưới đây rồi nhấn Enter:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main/install/macos/install.sh | bash
   ```

Lệnh cài làm các việc sau:
- tải extension (khoảng 80 MB) về `DaiDuongCaptcha\extension` trong thư mục người dùng;
- kiểm chữ ký số của từng file;
- đặt lịch tự cập nhật mỗi 15 phút;
- chép sẵn đường dẫn thư mục vào bộ nhớ tạm và mở trang `chrome://extensions`.

> Không xóa hay di chuyển thư mục `DaiDuongCaptcha`, vì Chrome chạy extension trực tiếp từ đó.

### Bước 2 — Nạp vào Chrome

1. Ở trang `chrome://extensions`, bật công tắc **Chế độ dành cho nhà phát triển** (Developer mode) ở góc trên bên phải.
2. Bấm **Tải tiện ích đã giải nén** (Load unpacked), rồi chọn thư mục `extension`:
   - **Windows:** dán (Ctrl+V) đường dẫn vào ô địa chỉ của hộp chọn thư mục, rồi bấm **Chọn thư mục**.
   - **macOS:** nhấn Cmd+Shift+G, dán (Cmd+V) đường dẫn, nhấn Enter, rồi bấm **Chọn**.
3. Bấm **Chi tiết** (Details) trên thẻ Đại Dương CAPTCHA, rồi bật **Cho phép tập lệnh người dùng** (Allow User Scripts).
   Trên Chrome cũ hơn bản 138 không có công tắc này; chỉ cần bật Chế độ dành cho nhà phát triển ở bước 1.

### Bước 3 — Ghim và kiểm tra

1. Bấm biểu tượng mảnh ghép 🧩 trên thanh công cụ Chrome, rồi bấm ghim 📌 cạnh **Đại Dương CAPTCHA**.
2. Bấm biểu tượng Đại Dương để mở thanh bên. Nếu thẻ **Cập nhật** hiện chữ xanh *«Đang dùng bản mới nhất»* là đã cài xong.
3. Tải lại (F5) các trang đăng nhập đang mở. Từ giờ extension tự đọc và điền mã; bạn kiểm tra mã rồi tự nhấn Enter để đăng nhập.

### Cập nhật

Bạn không cần làm gì. Mỗi 15 phút, bộ cập nhật trên máy kiểm tra GitHub, tải các file đã đổi (sau khi kiểm chữ ký số), và extension tự nạp lại. Sau khi có bản mới, trang web nào đang mở cần tải lại (F5) mới dùng được bản mới.

Muốn xem lịch sử cập nhật thì mở tệp `update.log` trong thư mục `DaiDuongCaptcha`.

**Máy đã cài bằng file ZIP trước đây:** chạy lệnh cài ở bước 1, rồi ở `chrome://extensions` xóa thẻ Đại Dương CAPTCHA cũ và nạp thư mục mới như bước 2.

### Gỡ cài đặt

**Windows (PowerShell):**

```powershell
$env:DDC_UNINSTALL=1; irm https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main/install/windows/install.ps1 | iex
```

**macOS (Terminal):**

```bash
curl -fsSL https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main/install/macos/install.sh | bash -s -- --uninstall
```

Sau đó vào `chrome://extensions` và bấm **Xóa** trên thẻ Đại Dương CAPTCHA.

### Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Thanh bên báo «Chưa tự cập nhật được» | Làm lại bước 3, rồi tải lại trang web. |
| Không thấy mã được điền | Tải lại trang web. Nếu vẫn không được, bấm **Chọn ảnh và ô mã trên trang**, rồi bấm vào ảnh mã và ô nhập mã. |
| Đọc sai mã thường xuyên trên một trang | Ở thanh bên, chọn đúng **Loại ký tự** và **Số ký tự** cho trang đó. |
| Chrome hỏi «Tắt tiện ích ở chế độ nhà phát triển?» | Bấm **Giữ** hoặc đóng hộp thoại. Không chọn Tắt. |
| Thanh bên báo lỗi GitHub (HTTP 403/404) | Kiểm tra mạng; extension vẫn dùng bản đang có và tự thử lại sau 15 phút. |
| Thanh bên báo «cần phần vỏ mới» lâu không hết | Xem `update.log` trong thư mục `DaiDuongCaptcha`; nếu thấy lỗi, chạy lại lệnh cài ở bước 1 (dữ liệu cũ được giữ). |

## Cách tự cập nhật hoạt động

Hệ thống có hai đường cập nhật. Cả hai dùng chung khóa ký ECDSA P-256, và bản nào sai chữ ký hay sai SHA-256 đều bị bỏ.

**Phần vỏ** gồm thanh bên, bộ đọc OCR cùng mô hình, `background.mjs`, `manifest.json`… Lịch chạy (launchd trên macOS, Task Scheduler trên Windows) gọi `install/macos/update.sh` hoặc `install/windows/update.ps1` mỗi 15 phút. Mỗi lượt chạy:
1. Đọc `install/shell.txt`, kiểm chữ ký `install/shell.sig` (macOS) hoặc `install/shell.p1363` (Windows).
2. Tải các file có SHA-256 khác bản trên máy, kiểm từng file.
3. Thay file trên đĩa, `manifest.json` sau cùng, rồi xóa file đã bỏ khỏi danh sách.

Extension kiểm `manifest.json` trên đĩa mỗi phút. Thấy phiên bản đổi thì tự nạp lại.

**Phần ruột** gồm logic chạy trên trang (dò ảnh và ô, chụp ảnh, chọn vùng, điền mã) và `sites.json` (cách đọc sẵn theo trang). Extension tự tải `dist/` mỗi 15 phút hoặc khi mở thanh bên, rồi chạy bằng `chrome.userScripts`. Nếu chưa bật «Cho phép tập lệnh người dùng» thì chạy bản đi kèm; riêng `sites.json` vẫn cập nhật được.

## Phát hành (máy có khóa ký `~/.ddbg-signing/ddbg-private.pem`)

Chỉ sửa logic trên trang hoặc `sites.json` (phần ruột):

```bash
node tools/build.mjs
```

```bash
node tools/release.mjs "Mô tả thay đổi"
```

Có sửa phần vỏ (background, thanh bên, OCR, manifest, script cài đặt): tăng `version` trong `manifest.json` trước, rồi chạy `node tools/release.mjs "Mô tả thay đổi"`. Lệnh này tự ký lại `install/shell.txt`, và sẽ báo lỗi nếu bạn sửa phần vỏ mà quên tăng phiên bản. Nếu phần ruột mới cần phần vỏ mới, nâng thêm `minShell` trong `tools/payload.json` rồi chạy `node tools/build.mjs`.

Muốn thử phần ruột trên máy trước khi đẩy lên: mở thanh bên rồi bấm **Kiểm tra bản mới**. Extension cài từ thư mục mã nguồn này sẽ đọc luôn `dist/`.
