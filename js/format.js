// 숫자 표시·파싱 유틸

export const parseNum = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = parseFloat(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
};

/** 원 단위 정수 표기 (음수는 △로 표시하지 않고 - 유지) */
export const won = (v) => {
  const n = typeof v === 'number' ? v : parseNum(v);
  if (!Number.isFinite(n)) return '0';
  return Math.round(n).toLocaleString('ko-KR');
};

/** 1주당 금액 — 소수점 이하가 있으면 2자리까지 보여준다 */
export const perShare = (v) => {
  const n = typeof v === 'number' ? v : parseNum(v);
  if (!Number.isFinite(n)) return '0';
  return Math.abs(n - Math.round(n)) < 0.005
    ? Math.round(n).toLocaleString('ko-KR')
    : n.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const pct = (v, digits = 2) => `${(parseNum(v) * 100).toFixed(digits)}%`;

/** 입력창에 표시할 값 — 0은 빈칸으로 두어 입력 부담을 줄인다 */
export const toInput = (v) => {
  const n = parseNum(v);
  return n === 0 ? '' : n.toLocaleString('ko-KR');
};

export const todayISO = () => new Date().toISOString().slice(0, 10);
