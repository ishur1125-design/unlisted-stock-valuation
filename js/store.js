// 평가 입력값 상태 관리 + 브라우저 로컬 저장 + JSON 내보내기/불러오기
//
// 고객 재무자료가 서버로 전송되지 않도록 모든 데이터는 이 브라우저 안(localStorage)에만 보관한다.

import { ALL_ASSET_ITEMS, ALL_LIABILITY_ITEMS } from './accounts.js';

const STORAGE_KEY = 'usv.draft.v1';
const YEAR_LABELS = ['직전3기', '직전2기', '직전1기'];

export function emptyState() {
  const navRows = {};
  for (const it of [...ALL_ASSET_ITEMS, ...ALL_LIABILITY_ITEMS]) {
    navRows[it.key] = { book: 0, reserve: 0, adjust: 0, note: '' };
  }
  return {
    schemaVersion: 1,
    company: '',
    baseDate: '',
    foundDate: '',
    fiscalMonth: 12,
    shares: 0,
    isSME: false,

    navRows,
    equityBook: 0,

    niYears: YEAR_LABELS.map(() => ({
      fiscalYear: '',
      income: 0,
      add_refundInterest: 0, add_holdingDiv: 0, add_generalDiv: 0, add_donationCarry: 0, add_etc: 0,
      sub_tax: 0, sub_penalty: 0, sub_nonBusiness: 0, sub_donation: 0, sub_entertain: 0,
      sub_interest: 0, sub_depreciation: 0, sub_unrecorded: 0, sub_etc: 0,
      capIncrease: 0, capDecrease: 0,
      shares: 0,
    })),

    reItems: {},
    severanceRows: [],

    navSoloOnly: false,
    includeGoodwill: true,
    isLargestShareholder: false,
    isPremiumExcluded: false,
  };
}

export const YEAR_TITLES = YEAR_LABELS;

let state = emptyState();
const listeners = new Set();

export const getState = () => state;
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function notify() {
  save();
  for (const fn of listeners) fn(state);
}

/** 'navRows.a_cash.book' 같은 경로에 값을 쓴다. */
export function setPath(path, value) {
  const keys = path.split('.');
  let node = state;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = /^\d+$/.test(keys[i]) ? Number(keys[i]) : keys[i];
    if (node[k] == null) node[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    node = node[k];
  }
  const last = keys[keys.length - 1];
  node[/^\d+$/.test(last) ? Number(last) : last] = value;
  notify();
}

export function getPath(path) {
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), state);
}

export function replaceState(next) {
  state = migrate(next);
  notify();
}

export function resetState() {
  state = emptyState();
  notify();
}

export function addSeveranceRow() {
  state.severanceRows.push({
    empNo: '', name: '', joinDate: '',
    recent3m: 0, annualBonus: 0, baseOverride: '', amountOverride: '',
  });
  notify();
}

export function removeSeveranceRow(i) {
  state.severanceRows.splice(i, 1);
  notify();
}

/** 퇴직급여추계액 명세 합계를 순자산가치 퇴직급여충당부채 행에 반영 (시행규칙 §17의2) */
export function applySeveranceToNav(total) {
  const row = state.severanceRows;
  void row;
  const nav = state.navRows.l_severance;
  nav.reserve = nav.book;      // 장부상 충당부채를 차감
  nav.adjust = total;          // 추계액을 가산 → 평가액 = 추계액
  nav.note = '퇴직급여추계액으로 대체 (시행규칙 §17의2)';
  notify();
}

function migrate(obj) {
  const base = emptyState();
  if (!obj || typeof obj !== 'object') return base;
  const merged = { ...base, ...obj };
  // 계정과목이 추가/변경되어도 저장 파일이 깨지지 않도록 병합한다.
  merged.navRows = { ...base.navRows };
  for (const [k, v] of Object.entries(obj.navRows ?? {})) {
    if (merged.navRows[k]) merged.navRows[k] = { ...merged.navRows[k], ...v };
  }
  merged.niYears = base.niYears.map((y, i) => ({ ...y, ...(obj.niYears?.[i] ?? {}) }));
  merged.reItems = { ...(obj.reItems ?? {}) };
  merged.severanceRows = Array.isArray(obj.severanceRows) ? obj.severanceRows : [];
  return merged;
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('로컬 저장 실패:', e);
  }
}

export function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) state = migrate(JSON.parse(raw));
  } catch (e) {
    console.warn('로컬 불러오기 실패:', e);
  }
  return state;
}

export function exportJson() {
  const name = (state.company || '비상장주식평가').replace(/[\\/:*?"<>|]/g, '_');
  const date = state.baseDate || new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}_${date}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function importJson(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        replaceState(JSON.parse(String(reader.result)));
        resolve();
      } catch (e) {
        reject(new Error('JSON 파일을 읽을 수 없습니다: ' + e.message));
      }
    };
    reader.onerror = () => reject(new Error('파일 읽기에 실패했습니다.'));
    reader.readAsText(file);
  });
}
