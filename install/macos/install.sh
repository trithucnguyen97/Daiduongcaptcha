#!/bin/bash
# Cài Đại Dương CAPTCHA trên macOS (chạy 1 lần, không cần quyền quản trị):
#   curl -fsSL https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main/install/macos/install.sh | bash
# - Tải extension về ~/DaiDuongCaptcha/extension (kiểm chữ ký + SHA-256 qua update.sh)
# - Đặt lịch launchd chạy update.sh mỗi 15 phút và khi đăng nhập: phần vỏ tự cập nhật, extension tự nạp lại
# Gỡ:  curl -fsSL .../install/macos/install.sh | bash -s -- --uninstall
set -euo pipefail
BASE="${DDC_BASE:-https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main}"
ROOT="${DDC_ROOT:-$HOME/DaiDuongCaptcha}"
EXT="$ROOT/extension"
LABEL="vn.daiduong.captcha.update"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DOMAIN="gui/$(id -u)"

if [ "${1:-}" = "--uninstall" ]; then
  launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"
  rm -rf "$ROOT"
  echo "Đã gỡ bộ cập nhật và xóa $ROOT."
  echo "Còn một bước: vào chrome://extensions và bấm Xóa trên thẻ Đại Dương CAPTCHA."
  exit 0
fi

for tool in /usr/bin/curl /usr/bin/openssl /usr/bin/shasum; do
  [ -x "$tool" ] || { echo "Máy thiếu $tool — không cài được."; exit 1; }
done

echo "Đang tải Đại Dương CAPTCHA (khoảng 80 MB) về $EXT …"
mkdir -p "$ROOT"
BOOT="$(mktemp)"
trap 'rm -f "$BOOT"' EXIT
/usr/bin/curl -fsSL "$BASE/install/macos/update.sh?t=$(date +%s)" -o "$BOOT"
DDC_ROOT="$ROOT" DDC_BASE="$BASE" /bin/bash "$BOOT"
[ -f "$EXT/manifest.json" ] || { echo "Tải chưa xong. Xem $ROOT/update.log rồi chạy lại lệnh cài."; exit 1; }

if [ "${DDC_NO_AGENT:-}" != "1" ]; then
  mkdir -p "$(dirname "$PLIST")"
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$EXT/install/macos/update.sh</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>DDC_ROOT</key><string>$ROOT</string><key>DDC_BASE</key><string>$BASE</string></dict>
  <key>StartInterval</key><integer>900</integer>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Background</string>
  <key>StandardErrorPath</key><string>$ROOT/launchd.log</string>
</dict>
</plist>
EOF
  launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
  launchctl bootstrap "$DOMAIN" "$PLIST"
  echo "Đã đặt lịch tự cập nhật mỗi 15 phút."
fi

if [ "${DDC_NO_OPEN:-}" != "1" ]; then
  printf '%s' "$EXT" | pbcopy 2>/dev/null || true
  open -a "Google Chrome" "chrome://extensions" 2>/dev/null || true
fi
cat <<EOF

✅ Đã tải xong. Làm tiếp trong Chrome (chỉ một lần):
  1. Ở trang chrome://extensions, bật «Chế độ dành cho nhà phát triển» (góc trên bên phải).
  2. Bấm «Tải tiện ích đã giải nén». Trong hộp chọn thư mục, nhấn Cmd+Shift+G, dán (Cmd+V) đường dẫn
     $EXT
     rồi Enter và bấm «Chọn».
  3. Bấm «Chi tiết» trên thẻ Đại Dương CAPTCHA, bật «Cho phép tập lệnh người dùng».
Đường dẫn đã được chép sẵn vào bộ nhớ tạm. Từ giờ extension tự cập nhật, không cần làm gì thêm.
EOF
