// Tạo + ký danh sách file phần vỏ cho bộ cập nhật trên máy (install/macos/update.sh, install/windows/update.ps1):
//   install/shell.txt   dòng 1: "version <phiên bản manifest>", các dòng sau: "<sha256> <đường dẫn>"
//   install/shell.sig   chữ ký ECDSA P-256/SHA-256 dạng DER (openssl trên macOS kiểm)
//   install/shell.p1363 cùng chữ ký, dạng r||s base64 (.NET trên Windows kiểm)
// Chữ ký ký trên toàn bộ byte của shell.txt bằng khóa ~/.ddbg-signing/ddbg-private.pem (chung với phần ruột).
// Đổi file phần vỏ mà quên tăng "version" trong manifest.json thì báo lỗi: các máy sẽ không tự nạp lại.
// Chạy riêng: node tools/shell.mjs   (tools/release.mjs tự gọi trước khi commit)
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { homedir } from 'node:os';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Không thuộc phần vỏ: mã nguồn công cụ, tài liệu, phần ruột (dist/ tự cập nhật riêng), chính danh sách.
const SKIP = new Set(['.git', '.gitignore', '.gitattributes', '.pack', '.claude', '.DS_Store', 'README.md', 'dist', 'tools',
  'install/shell.txt', 'install/shell.sig', 'install/shell.p1363']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name), rel = relative(root, full).split(sep).join('/');
    if (SKIP.has(name) || SKIP.has(rel)) continue;
    if (statSync(full).isDirectory()) walk(full, out);
    else {
      if (!/^[A-Za-z0-9._\/-]+$/.test(rel)) throw new Error('Tên file phần vỏ chỉ được dùng chữ không dấu, số, . _ - /: ' + rel);
      out.push(rel);
    }
  }
  return out;
}

export function buildShell() {
  const version = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')).version;
  const lines = walk(root).map((rel) => createHash('sha256').update(readFileSync(join(root, rel))).digest('hex') + ' ' + rel);
  const text = 'version ' + version + '\n' + lines.join('\n') + '\n';
  const listPath = join(root, 'install', 'shell.txt');
  if (existsSync(listPath) && readFileSync(listPath, 'utf8') === text) return { version, changed: false };
  // So với bản đã phát hành (commit gần nhất), không so với bản thử trên máy.
  let released = null;
  try { released = execFileSync('git', ['show', 'HEAD:install/shell.txt'], { cwd: root, stdio: 'pipe' }).toString(); } catch {}
  if (released && released !== text && released.split('\n')[0] === 'version ' + version) {
    throw new Error(`File phần vỏ đã đổi nhưng manifest.json vẫn là v${version} như bản đã phát hành: tăng "version" rồi chạy lại.`);
  }
  const key = createPrivateKey(readFileSync(join(homedir(), '.ddbg-signing', 'ddbg-private.pem')));
  writeFileSync(listPath, text);
  writeFileSync(join(root, 'install', 'shell.sig'), sign('sha256', Buffer.from(text), { key, dsaEncoding: 'der' }));
  writeFileSync(join(root, 'install', 'shell.p1363'), sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64') + '\n');
  return { version, changed: true, files: lines.length };
}

if (process.argv[1] && process.argv[1].endsWith('shell.mjs')) {
  const r = buildShell();
  console.log(r.changed ? `Đã ký danh sách phần vỏ v${r.version} (${r.files} file) -> install/shell.txt` : `Phần vỏ v${r.version} không đổi.`);
}
