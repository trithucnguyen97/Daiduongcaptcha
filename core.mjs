/** Quy tắc giải mã OCR thuần: nhận tensor/cấu hình; trả kết quả có hỗ trợ hoặc null, không gọi mạng. */
/** Trang có nút đổi ảnh mã đã kiểm (etax-refresh.js): cho phép tự đổi ảnh khi chưa đọc chắc. */
export const AUTO_REFRESH_ORIGINS = Object.freeze(['https://thuedientu.gdt.gov.vn', 'https://dichvucong.gdt.gov.vn',
  'https://www.cgv.vn']);

export const DEFAULTS = Object.freeze({enabled: true, charset: 'alnum', letterCase: 'upper', length: 0});

/** Nhận dữ liệu cài đặt không tin cậy; trả cấu hình đã giới hạn, bỏ trường ngoài phạm vi. */
export function settings(raw = {}) {
  return {
    enabled: raw.enabled !== false,
    charset: ['alnum', 'digits', 'letters'].includes(raw.charset) ? raw.charset : 'alnum',
    letterCase: ['upper', 'lower', 'exact'].includes(raw.letterCase) ? raw.letterCase : 'upper',
    length: Number.isInteger(raw.length) && raw.length >= 3 && raw.length <= 10 ? raw.length : 0,
  };
}

/** Nhận logits [thời gian,1,số ký tự], bảng chữ và cấu hình; trả chữ cùng hỗ trợ, lỗi nếu tensor sai. */
export function decode(data, chars, config) {
  const count = chars.length;
  if (!count || data.length % count) throw new Error('tensor');
  const valid = config.charset === 'digits' ? /^[0-9]$/ : config.charset === 'letters' ? /^[a-zA-Z]$/ : /^[a-zA-Z0-9]$/;
  const indices = chars.flatMap((char, index) => {
    if (index === 0) return [{index, char: ''}];
    if (!valid.test(char)) return [];
    return [{index, char: config.letterCase === 'upper' ? char.toUpperCase()
      : config.letterCase === 'lower' ? char.toLowerCase() : char}];
  });
  let text = '', previous = '', scores = [];
  for (let step = 0; step < data.length / count; step++) {
    const offset = step * count;
    const max = Math.max(...indices.map(item => data[offset + item.index]));
    const folded = new Map();
    for (const item of indices) {
      folded.set(item.char, (folded.get(item.char) || 0) + Math.exp(data[offset + item.index] - max));
    }
    const total = [...folded.values()].reduce((a, b) => a + b, 0);
    const [char, value] = [...folded].sort((a, b) => b[1] - a[1])[0];
    const score = value / total;
    if (char && char !== previous) { text += char; scores.push(score); }
    else if (char && scores.length) scores[scores.length - 1] = Math.max(scores.at(-1), score);
    previous = char;
  }
  return {text, scores};
}

/** Nhận các biến thể của một mô hình; chỉ trả ứng viên đủ dài, ổn định và không sát ứng viên khác. */
export function supported(readings, config) {
  const groups = new Map();
  for (const {text, scores} of readings) {
    const length = config.length ? text.length === config.length : text.length >= 3 && text.length <= 10;
    if (!length || text.length !== scores.length || !/^[a-zA-Z0-9]+$/.test(text)) continue;
    if (!groups.has(text)) groups.set(text, []);
    groups.get(text).push(scores);
  }
  const choices = [];
  for (const [text, rows] of groups) {
    const strength = Math.min(...Array.from(text, (_, i) => rows.reduce((n, row) => n + row[i], 0) / rows.length));
    if (strength >= (rows.length >= 2 ? 0.70 : 0.90)) choices.push({text, strength});
  }
  choices.sort((a, b) => b.strength - a.strength);
  if (!choices.length || (choices.length > 1 && choices[0].strength - choices[1].strength < 0.15)) return null;
  return choices[0];
}

/** Nhận hai kết quả; chỉ tự điền khi cả hai bộ đọc cùng chốt, điểm nội bộ không phải tỷ lệ chính xác. */
export function agree(first, second) {
  return first && second && first.text === second.text ? first.text : null;
}
