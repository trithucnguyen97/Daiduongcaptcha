/**
 * Tra cứu MST (tracuunnt.gdt.gov.vn): tô badge cho ô ở cột «Trạng thái MST».
 *   xanh lá: «NNT đang hoạt động…»;  cam: «tạm ngừng hoạt động»;  đỏ: các trạng thái «ngừng hoạt động» còn lại.
 * Trạng thái khác giữ nguyên. Dòng có MST (hoặc tên) trùng 100% với điều kiện vừa tra được làm nổi bật.
 * Chỉ đổi giao diện: giữ nguyên chữ trong ô (vẫn bôi đen/sao chép được), không gửi gì đi, không đụng ô mã xác nhận.
 * Bảng kết quả (14/12): hàng tiêu đề «STT | MST | Tên người nộp thuế | Địa chỉ… | Cơ quan thuế quản lý | Trạng thái MST»;
 * sau khi tra, trang trả lại ô MST/tên với value= điều kiện đã gửi (defaultValue, không đổi khi người dùng gõ tiếp).
 */
(() => {
  if (location.origin !== 'https://tracuunnt.gdt.gov.vn' || globalThis.__ddcMstStatus) return;
  globalThis.__ddcMstStatus = true;
  const MARK = 'data-ddc-mst-status', MATCH = 'data-ddc-mst-match';
  const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0111\u0110]/g, 'd').replace(/\s+/g, ' ').trim().toLowerCase();
  // Thứ tự quan trọng: «tạm ngừng» phải kiểm trước «ngừng hoạt động».
  const KINDS = [
    {name: 'active', test: /^nnt dang hoat dong\b/, background: '#16a34a'},
    {name: 'paused', test: /\btam ngung hoat dong\b/, background: '#ea580c'},
    {name: 'stopped', test: /\bngung hoat dong\b/, background: '#dc2626'},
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
      td.style.background = '#fef3c7';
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
      for (const row of rows.slice(head + 1)) {
        const cell = cellAt(row, status);
        if (cell && !cell.hasAttribute(MARK)) {
          const kind = KINDS.find(k => k.test.test(normalize(cell.textContent)));
          if (kind) badge(cell, kind);
        }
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
