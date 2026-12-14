/**
 * Tra cứu MST (tracuunnt.gdt.gov.vn): tô badge cho ô ở cột «Trạng thái MST».
 *   xanh lá: «NNT đang hoạt động…»;  đỏ: mọi trạng thái có «ngừng hoạt động» (kể cả «tạm ngừng hoạt động»).
 * Trạng thái khác giữ nguyên. Chỉ đổi giao diện: giữ nguyên chữ trong ô (vẫn bôi đen/sao chép được),
 * không gửi gì đi, không đụng ô mã xác nhận.
 * Bảng kết quả (14/12): hàng tiêu đề có ô «Trạng thái MST», mỗi hàng sau là một MST/chi nhánh.
 */
(() => {
  if (location.origin !== 'https://tracuunnt.gdt.gov.vn' || globalThis.__ddcMstStatus) return;
  globalThis.__ddcMstStatus = true;
  const MARK = 'data-ddc-mst-status';
  const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0111\u0110]/g, 'd').replace(/\s+/g, ' ').trim().toLowerCase();
  // Thứ tự quan trọng: «đang hoạt động» kiểm trước; «ngừng hoạt động» khớp ở bất kỳ vị trí nào trong câu.
  const KINDS = [
    {name: 'active', test: /^nnt dang hoat dong\b/, background: '#16a34a'},
    {name: 'stopped', test: /\bngung hoat dong\b/, background: '#dc2626'},
  ];

  /** Nhận một hàng; trả vị trí cột thật của từng ô (tính colspan) để khớp ô dữ liệu với ô tiêu đề. */
  function columns(row) {
    const out = [];
    let at = 0;
    for (const cell of row.cells) { out.push([at, cell]); at += Math.max(1, cell.colSpan || 1); }
    return out;
  }

  /** Bọc nội dung ô vào badge theo loại; chỉ làm một lần cho mỗi ô. Câu dài được xuống dòng trong badge. */
  function badge(cell, kind) {
    cell.setAttribute(MARK, kind.name);
    const span = document.createElement('span');
    span.style.cssText = `display:inline-block;padding:3px 10px;border-radius:12px;background:${kind.background};`
      + 'color:#fff;font-weight:600;line-height:1.4';
    span.append(...cell.childNodes);
    cell.append(span);
  }

  /** Tìm mọi bảng có ô tiêu đề «Trạng thái MST»; tô các ô cùng cột theo KINDS. */
  function paint() {
    for (const table of document.querySelectorAll('table')) {
      const rows = [...table.rows];
      const head = rows.findIndex(row => [...row.cells].some(cell => normalize(cell.textContent) === 'trang thai mst'));
      if (head < 0) continue;
      const column = columns(rows[head]).find(([, cell]) => normalize(cell.textContent) === 'trang thai mst')[0];
      for (const row of rows.slice(head + 1)) {
        const cell = columns(row).find(([at]) => at === column)?.[1];
        if (!cell || cell.hasAttribute(MARK)) continue;
        const text = normalize(cell.textContent);
        const kind = KINDS.find(k => k.test.test(text));
        if (kind) badge(cell, kind);
      }
    }
  }

  let timer;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(paint, 200); };
  paint();
  // Kết quả thường có ngay khi trang tải (form POST); theo dõi thêm phòng trang vẽ lại bảng bằng script.
  new MutationObserver(schedule).observe(document.documentElement, {subtree: true, childList: true});
})();
