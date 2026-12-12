#!/bin/bash
# Bộ cập nhật phần vỏ Đại Dương CAPTCHA cho macOS — launchd chạy mỗi 15 phút (cài bằng install.sh).
# 1. Tải install/shell.txt + shell.sig từ GitHub, kiểm chữ ký ECDSA bằng khóa công khai gắn sẵn dưới đây.
# 2. Danh sách không đổi -> thoát. Đổi -> tải các file khác SHA-256, kiểm từng file, đặt vào thư mục extension
#    (manifest.json sau cùng), xóa file không còn trong danh sách.
# 3. Extension thấy manifest.json đổi phiên bản thì tự nạp lại (updater.mjs) — không cần thao tác gì.
# Biến môi trường để thử: DDC_ROOT (mặc định ~/DaiDuongCaptcha), DDC_BASE (mặc định GitHub nhánh main).
set -euo pipefail
BASE="${DDC_BASE:-https://raw.githubusercontent.com/trithucnguyen97/Daiduongcaptcha/main}"
ROOT="${DDC_ROOT:-$HOME/DaiDuongCaptcha}"
EXT="$ROOT/extension"
LOG="$ROOT/update.log"
PUB='-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE5UUgv+x1U2bmlV1nRdB1LgfAlK0+
ioYqyxyvMRJTYTuqYv2s4EYpBR+2ctFWIqZ6gdyTk0biI0WBvs47bO6LCA==
-----END PUBLIC KEY-----'

mkdir -p "$EXT"
log() {
  echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"
  tail -n 300 "$LOG" > "$LOG.tmp" 2>/dev/null && mv -f "$LOG.tmp" "$LOG"
  [ -t 1 ] && echo "$*" || true
}
# Một lượt mỗi lúc; khóa bỏ dở quá 30 phút thì coi như hỏng.
LOCK="$ROOT/.update.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then rm -rf "$LOCK"; mkdir "$LOCK"; else exit 0; fi
fi
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP" "$LOCK"' EXIT

fetch() { /usr/bin/curl -fsSL --retry 2 --connect-timeout 20 --max-time 600 "$BASE/$1?t=$(date +%s)" -o "$2"; }
sha() { /usr/bin/shasum -a 256 "$1" | cut -d' ' -f1; }

if ! fetch install/shell.txt "$TMP/shell.txt" || ! fetch install/shell.sig "$TMP/shell.sig"; then
  log "Không tải được danh sách phần vỏ (mạng hoặc GitHub). Thử lại lượt sau."; exit 1
fi
printf '%s\n' "$PUB" > "$TMP/pub.pem"
if ! /usr/bin/openssl dgst -sha256 -verify "$TMP/pub.pem" -signature "$TMP/shell.sig" "$TMP/shell.txt" >/dev/null 2>&1; then
  log "Sai chữ ký danh sách phần vỏ — bỏ qua."; exit 1
fi
OLD="$EXT/install/shell.txt"
if [ -f "$OLD" ] && cmp -s "$TMP/shell.txt" "$OLD"; then exit 0; fi
VERSION="$(head -n 1 "$TMP/shell.txt" | sed 's/^version //')"

# Tải file khác SHA-256 vào thư mục tạm, kiểm từng file trước khi đụng tới thư mục extension.
mkdir -p "$TMP/new"
count=0
while read -r hash path; do
  [ "$hash" = "version" ] && continue
  case "$path" in ''|/*|*..*|*[!A-Za-z0-9._/-]*) log "Đường dẫn không hợp lệ trong danh sách: $path"; exit 1;; esac
  if [ -f "$EXT/$path" ] && [ "$(sha "$EXT/$path")" = "$hash" ]; then continue; fi
  mkdir -p "$TMP/new/$(dirname "$path")"
  if ! fetch "$path" "$TMP/new/$path"; then log "Không tải được $path. Thử lại lượt sau."; exit 1; fi
  if [ "$(sha "$TMP/new/$path")" != "$hash" ]; then log "SHA-256 của $path không khớp — bỏ qua bản này."; exit 1; fi
  count=$((count + 1))
done < "$TMP/shell.txt"

# Đặt file mới vào chỗ (đổi tên nguyên khối), manifest.json cuối cùng để extension chỉ nạp lại khi đã đủ file.
( cd "$TMP/new" && find . -type f ! -path ./manifest.json ) | while read -r f; do
  f="${f#./}"; mkdir -p "$EXT/$(dirname "$f")"; mv -f "$TMP/new/$f" "$EXT/$f"
done
chmod +x "$EXT/install/macos/"*.sh 2>/dev/null || true
# Xóa file thuộc danh sách cũ mà danh sách mới không còn (không đụng file khác trong thư mục).
if [ -f "$OLD" ]; then
  tail -n +2 "$OLD" | cut -d' ' -f2 | sort > "$TMP/old.lst"
  tail -n +2 "$TMP/shell.txt" | cut -d' ' -f2 | sort > "$TMP/new.lst"
  comm -23 "$TMP/old.lst" "$TMP/new.lst" | while read -r p; do
    case "$p" in ''|/*|*..*) continue;; esac
    rm -f "$EXT/$p"
  done
fi
if [ -f "$TMP/new/manifest.json" ]; then mv -f "$TMP/new/manifest.json" "$EXT/manifest.json"; fi
mkdir -p "$EXT/install"
cp -f "$TMP/shell.txt" "$OLD"
log "Đã cập nhật phần vỏ lên v$VERSION ($count file thay đổi)."
