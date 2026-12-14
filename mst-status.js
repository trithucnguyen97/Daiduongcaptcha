/**
 * Tra cứu MST (tracuunnt.gdt.gov.vn): tô badge xanh lá cho ô «NNT đang hoạt động» ở cột «Trạng thái MST».
 * Chỉ đổi giao diện: giữ nguyên chữ trong ô (vẫn bôi đen/sao chép được), không gửi gì đi, không đụng ô mã xác nhận.
 * Bảng kết quả (14/12): hàng tiêu đề có ô «Trạng thái MST», mỗi hàng sau là một MST/chi nhánh.
 */
(() => {
  if (location.origin !== 'https://tracuunnt.gdt.gov.vn' || globalThis.__ddcMstStatus) return;
  globalThis.__ddcMstStatus = true;
  const MARK = 'data-ddc-mst-status';
  const normalize = text => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd').replace(/\s+/g, ' ').trim().toLowerCase();
  const ACTIVE = /^nnt dang hoat dong\b/;

  /** Nhận một hàng; trả vị trí cột thật của từng ô (tính colspan) để khớp ô dữ liệu với ô tiêu đề. */
  function columns(row) {
    const out = [];
    let at = 0;
    for (const cell of row.cells) { out.push([at, cell]); at += Math.max(1, cell.colSpan || 1); }
    return out;
  }

  /** Bọc nội dung ô vào badge xanh lá; chỉ làm một lần cho mỗi ô. */
  function badge(cell) {
    if (cell.hasAttribute(MARK)) return;
    cell.setAttribute(MARK, 'active');
    const span = document.createElement('span');
    span.style.cssText = 'display:inline-block;padding:3px 10px;border-radius:999px;background:#16a34a;color:#fff;'
      + 'font-weight:600;line-height:1.4;white-space:nowrap';
    span.append(...cell.childNodes);
    cell.append(span);
  }

  /** Tìm mọi bảng có ô tiêu đề «Trạng thái MST»; tô các ô cùng cột có chữ «NNT đang hoạt động». */
  function paint() {
    for (const table of document.querySelectorAll('table')) {
      const rows = [...table.rows];
      const head = rows.findIndex(row => [...row.cells].some(cell => normalize(cell.textContent) === 'trang thai mst'));
      if (head < 0) continue;
      const column = columns(rows[head]).find(([, cell]) => normalize(cell.textContent) === 'trang thai mst')[0];
      for (const row of rows.slice(head + 1)) {
        const cell = columns(row).find(([at]) => at === column)?.[1];
        if (cell && !cell.hasAttribute(MARK) && ACTIVE.test(normalize(cell.textContent))) badge(cell);
      }
    }
  }

  let timer;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(paint, 200); };
  paint();
  // Kết quả thường có ngay khi trang tải (form POST); theo dõi thêm phòng trang vẽ lại bảng bằng script.
  new MutationObserver(schedule).observe(document.documentElement, {subtree: true, childList: true});
})();
