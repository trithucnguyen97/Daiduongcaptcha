// Đóng gói + ký "phần ruột" của Đại Dương CAPTCHA theo tools/payload.json (cùng định dạng với Push ghi chú):
//   files: [{ src: "a.js" | ["a.js", "b.js"], out, world: USER_SCRIPT | MAIN | DATA }]
//   - Mã (USER_SCRIPT/MAIN): node --check từng file, nối lại theo thứ tự (giống thứ tự content_scripts cũ).
//   - Dữ liệu (DATA): phải là JSON hợp lệ, giữ nguyên nội dung.
// Mặc định tăng số bản vá; --no-bump giữ nguyên. Kết quả: dist/<out>..., dist/version.json
// version.json = { version, minShell, files: [{ file, world, sha256 }], sig, shell, builtAt }
// sig = ECDSA P-256/SHA-256 (khóa riêng ~/.ddbg-signing/ddbg-private.pem, chung với các extension khác)
//       trên  version + "\n" + các dòng "file:world:sha256"
// Cách dùng:  node tools/build.mjs   rồi mở thanh bên → «Kiểm tra bản mới» để thử bản trong dist/ trên máy này.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const metaPath = join(root, 'tools', 'payload.json');
const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
if (!process.argv.includes('--no-bump')) {
  const v = meta.version.split('.').map(Number); v[2] = (v[2] || 0) + 1; meta.version = v.join('.');
  writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
}
const { version } = meta;
const shell = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')).version;
const cmp = (a, b) => { a = a.split('.').map(Number); b = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); return 0; };
if (cmp(shell, meta.minShell) < 0) throw new Error(`manifest.json v${shell} thấp hơn minShell v${meta.minShell}`);

const dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
const files = [];
for (const f of meta.files) {
  const srcs = [].concat(f.src);
  const world = f.world || 'USER_SCRIPT';
  let code;
  if (world === 'DATA') {
    code = readFileSync(join(root, srcs[0]), 'utf8');
    JSON.parse(code);
  } else {
    const parts = srcs.map((s) => {
      execFileSync(process.execPath, ['--check', join(root, s)]);
      return `// ---- ${s}\n${readFileSync(join(root, s), 'utf8')}`;
    });
    // __ddcPayload: content.js dựa vào đây để biết đang chạy bằng userScripts (nhận lệnh qua shell-cs.js).
    code = `/* ${meta.name} — ${f.out} v${version} (đã ký; build ${new Date().toISOString()}) */
globalThis.__ddcPayload = ${JSON.stringify(version)};
try { document.documentElement.setAttribute(${JSON.stringify(meta.marker)}, ${JSON.stringify(version)}); } catch (e) {}
${parts.join('\n')}
`;
  }
  const buf = Buffer.from(code, 'utf8');
  writeFileSync(join(dist, f.out), buf);
  if (world !== 'DATA') execFileSync(process.execPath, ['--check', join(dist, f.out)]);
  files.push({ file: f.out, world, sha256: createHash('sha256').update(buf).digest('hex') });
}
const key = createPrivateKey(readFileSync(join(homedir(), '.ddbg-signing', 'ddbg-private.pem')));
const msg = version + '\n' + files.map((f) => f.file + ':' + f.world + ':' + f.sha256).join('\n');
const sig = sign('sha256', Buffer.from(msg, 'utf8'), { key, dsaEncoding: 'ieee-p1363' }).toString('base64');
writeFileSync(join(dist, 'version.json'), JSON.stringify({ version, minShell: meta.minShell, files, sig, shell, builtAt: new Date().toISOString() }, null, 2) + '\n');
console.log('Đã build phần ruột v' + version + ' (' + files.map((f) => f.file).join(', ') + ') -> dist/');
