// Phát hành Đại Dương CAPTCHA lên kho công khai github.com/trithucnguyen97/Daiduongcaptcha (chính thư mục này):
//   node tools/build.mjs && node tools/release.mjs "Mô tả thay đổi"      (--no-push: chỉ commit, chưa đẩy)
// Các máy đã cài đọc dist/version.json trên nhánh main (config.json) mỗi 15 phút hoặc khi mở thanh bên,
// kiểm chữ ký rồi tự dùng phần ruột mới. Đổi phần vỏ (background, thanh bên, OCR, manifest) thì các máy phải
// tải gói mới; nâng "minShell" trong tools/payload.json khi phần ruột mới cần phần vỏ mới.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const v = JSON.parse(readFileSync(join(root, 'dist', 'version.json'), 'utf8'));
const shellVer = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')).version;
const note = process.argv.slice(2).filter((a) => !a.startsWith('--')).join(' ');
const git = (...a) => execFileSync('git', a, { cwd: root, stdio: 'pipe' }).toString().trim();
git('add', '-A');
try {
  git('commit', '-q', '-m', `Phát hành phần ruột v${v.version} (phần vỏ v${shellVer})${note ? '\n\n' + note : ''}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`);
} catch { console.log('Không có thay đổi để commit.'); }
if (process.argv.includes('--no-push')) { console.log('Đã commit (chưa push).'); process.exit(0); }
execFileSync('git', ['push', 'origin', 'main'], { cwd: root, stdio: 'inherit' });
console.log('Đã phát hành v' + v.version + ' — các máy nhận trong vòng 15 phút hoặc khi mở thanh bên.');
