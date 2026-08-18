/* ---------------- Client-side display helpers ---------------- */
// Formatting and labels only. All data and every date/slot calculation lives on
// the server (lib/server/) and arrives through lib/api-client.js.
export const DAY_NAMES = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
export const MONTH_NAMES = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

export const STEPS = [
  { n: 1, label: 'บริการ' },
  { n: 2, label: 'วัน-เวลา' },
  { n: 3, label: 'ข้อมูล' },
  { n: 4, label: 'ยืนยัน' },
];

/* ---------------- Helpers ---------------- */
export function fmtDate(d) {
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear() + 543}`;
}
export function fmtDateShort(d) {
  return `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
}
// Parses a canonical ISO "YYYY-MM-DD" dateKey (as served by /api/dates and
// /api/availability) into a local Date object, for use with fmtDate/fmtDateShort.
export function dateFromKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function money(n) { return n.toLocaleString('th-TH'); }
