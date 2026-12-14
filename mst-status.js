/**
 * Tra cứu MST (tracuunnt.gdt.gov.vn): tô badge cho ô ở cột «Trạng thái MST».
 *   xanh lá: «NNT đang hoạt động…»;  cam: «tạm ngừng hoạt động»;  đỏ: các trạng thái «ngừng hoạt động» còn lại.
 * Dòng ngừng hoạt động tô nền đỏ nhạt (tạm ngừng: cam nhạt) cho cả dòng. Trạng thái khác giữ nguyên. Cột địa chỉ có nút «Chép». Dòng có MST (hoặc tên) trùng 100% với điều kiện vừa tra được làm nổi bật.
 * Chỉ đổi giao diện: giữ nguyên chữ trong ô (vẫn bôi đen/sao chép được), không gửi gì đi, không đụng ô mã xác nhận.
 * Bảng kết quả (14/12): hàng tiêu đề «STT | MST | Tên người nộp thuế | Địa chỉ… | Cơ quan thuế quản lý | Trạng thái MST»;
 * sau khi tra, trang trả lại ô MST/tên với value= điều kiện đã gửi (defaultValue, không đổi khi người dùng gõ tiếp).
 */
(() => {
  if (location.origin !== 'https://tracuunnt.gdt.gov.vn' || globalThis.__ddcMstStatus) return;
  globalThis.__ddcMstStatus = true;
  const MARK = 'data-ddc-mst-status', MATCH = 'data-ddc-mst-match', COPY = 'data-ddc-mst-copy', TINT = 'data-ddc-mst-row';
  const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0111\u0110]/g, 'd').replace(/\s+/g, ' ').trim().toLowerCase();
  // Thứ tự quan trọng: «tạm ngừng» phải kiểm trước «ngừng hoạt động».
  const KINDS = [
    {name: 'active', test: /^nnt dang hoat dong\b/, background: '#16a34a'},
    {name: 'paused', test: /\btam ngung hoat dong\b/, background: '#ea580c', row: {background: '#ffedd5', color: '#9a3412'}},
    {name: 'stopped', test: /\bngung hoat dong\b/, background: '#dc2626', row: {background: '#fee2e2', color: '#991b1b'}},
  ];

  /** Nhận một hàng; trả vị trí cột thật của từng ô (tính colspan) để khớp ô dữ liệu với ô tiêu đề. */
  function columns(row) {
    const out = [];
    let at = 0;
    for (const cell of row.cells) { out.push([at, cell]); at += Math.max(1, cell.colSpan || 1); }
    return out;
  }
  const cellAt = (row, at) => at == null ? null : columns(row).find(([index]) => index === at)?.[1] || null;
  const headerAt = (row, label) => columns(row).find(([, cell]) => normalize(cell.textContent) === label)?.[0];

  /** Bọc nội dung ô vào badge theo loại; chỉ làm một lần cho mỗi ô. Câu dài được xuống dòng trong badge. */
  function badge(cell, kind) {
    cell.setAttribute(MARK, kind.name);
    const span = document.createElement('span');
    span.style.cssText = `display:inline-block;padding:3px 10px;border-radius:12px;background:${kind.background};`
      + 'color:#fff;font-weight:600;line-height:1.4';
    span.append(...cell.childNodes);
    cell.append(span);
    // Tô cả dòng (nền nhạt + chữ đậm màu) để nhìn lướt cũng thấy chi nhánh đã ngừng.
    const row = kind.row && cell.parentElement;
    if (!row) return;
    row.setAttribute(TINT, kind.name);
    for (const td of row.cells) { td.style.background = kind.row.background; td.style.color = kind.row.color; }
  }

  /** Điều kiện đã tra (giá trị trang trả về trong ô form, không phải chữ người dùng đang gõ dở). */
  function searched() {
    const value = name => document.querySelector(`form[name="myform"] input[name="${name}"]`)?.defaultValue || '';
    return {mst: value('mst').replace(/\s+/g, ''), name: normalize(value('fullname'))};
  }

  /** Làm nổi bật dòng trùng 100%: nền vàng, viền cam, kèm nhãn nhỏ không bị chọn khi sao chép. */
  function highlight(row, cell) {
    row.setAttribute(MATCH, '');
    for (const td of row.cells) {
      if (!row.hasAttribute(TINT)) td.style.background = '#fef3c7';
      td.style.borderTop = td.style.borderBottom = '3px solid #f59e0b';
    }
    row.cells[0].style.borderLeft = '3px solid #f59e0b';
    row.cells[row.cells.length - 1].style.borderRight = '3px solid #f59e0b';
    const tag = document.createElement('span');
    tag.textContent = '★ Đúng điều kiện tra';
    tag.style.cssText = 'display:inline-block;margin-top:4px;padding:1px 8px;border-radius:999px;background:#f59e0b;'
      + 'color:#fff;font-size:11px;font-weight:700;white-space:nowrap;user-select:none';
    cell.append(document.createElement('br'), tag);
  }

  /** Chép chữ vào bộ nhớ tạm; trang cũ không có navigator.clipboard thì dùng ô ẩn + execCommand. */
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    area.remove();
    return ok;
  }

  /** Thêm nút «Chép» sau địa chỉ; chép đúng chữ địa chỉ trang hiển thị (gộp khoảng trắng), không kèm chữ của nút. */
  function copyButton(cell) {
    const text = cell.textContent.replace(/\s+/g, ' ').trim();
    cell.setAttribute(COPY, '');
    if (!text) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '⧉ Chép';
    button.title = 'Chép địa chỉ';
    button.style.cssText = 'margin-left:6px;padding:1px 8px;border:1px solid #2563eb;border-radius:999px;background:#eff6ff;'
      + 'color:#1d4ed8;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;user-select:none;vertical-align:middle';
    let reset;
    button.addEventListener('click', async event => {
      event.preventDefault(); event.stopPropagation();
      const ok = await copyText(text);
      button.textContent = ok ? '✓ Đã chép' : 'Chưa chép được';
      button.style.background = ok ? '#dcfce7' : '#fee2e2';
      button.style.borderColor = button.style.color = ok ? '#15803d' : '#b91c1c';
      clearTimeout(reset);
      reset = setTimeout(() => {
        button.textContent = '⧉ Chép';
        button.style.background = '#eff6ff'; button.style.borderColor = '#2563eb'; button.style.color = '#1d4ed8';
      }, 1500);
    });
    cell.append(button);
  }

  /** Tìm mọi bảng có ô tiêu đề «Trạng thái MST»; tô các ô cùng cột theo KINDS và dòng khớp điều kiện tra. */
  function paint() {
    const query = searched();
    for (const table of document.querySelectorAll('table')) {
      const rows = [...table.rows];
      const head = rows.findIndex(row => headerAt(row, 'trang thai mst') != null);
      if (head < 0) continue;
      const status = headerAt(rows[head], 'trang thai mst');
      const mst = headerAt(rows[head], 'mst');
      const name = headerAt(rows[head], 'ten nguoi nop thue');
      const address = columns(rows[head]).find(([, cell]) => normalize(cell.textContent).startsWith('dia chi'))?.[0];
      for (const row of rows.slice(head + 1)) {
        const cell = cellAt(row, status);
        if (cell && !cell.hasAttribute(MARK)) {
          const kind = KINDS.find(k => k.test.test(normalize(cell.textContent)));
          if (kind) badge(cell, kind);
        }
        const addressCell = cellAt(row, address);
        if (addressCell && !addressCell.hasAttribute(COPY)) copyButton(addressCell);
        if (row.hasAttribute(MATCH)) continue;
        const mstCell = cellAt(row, mst), nameCell = cellAt(row, name);
        if (query.mst && mstCell && mstCell.textContent.replace(/\s+/g, '') === query.mst) highlight(row, mstCell);
        else if (!query.mst && query.name && nameCell && normalize(nameCell.textContent) === query.name) highlight(row, nameCell);
      }
    }
  }

  let timer;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(paint, 200); };
  paint();
  // Kết quả thường có ngay khi trang tải (form POST); theo dõi thêm phòng trang vẽ lại bảng bằng script.
  new MutationObserver(schedule).observe(document.documentElement, {subtree: true, childList: true});
})();
