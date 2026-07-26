// 골든 테스트 — 계산 엔진이 원본 엑셀 수식과 동일하게 동작하는지 검증한다.
// 기대값은 엑셀 수식을 그대로 옮긴 독립 구현(Python)으로 교차 확인했다.
// 법령 파라미터를 수정한 뒤에는 반드시 tests/index.html 을 열어 전부 PASS 인지 확인할 것.

import { evaluate, annuityFactor } from '../js/engine.js';

const RULE = {
  rules: [
    {
      id: 'test',
      label: '테스트 규정',
      effectiveFrom: '2020-01-01',
      effectiveTo: null,
      순손익가치환원율: 0.1,
      가중치: { 직전1기: 0.5, 직전2기: 0.3333333333333333, 직전3기: 0.16666666666666666 },
      일반법인: { 순손익비중: 0.6, 순자산비중: 0.4 },
      부동산과다보유법인: { 순손익비중: 0.4, 순자산비중: 0.6 },
      순자산가치하한율: 0.8,
      부동산과다보유기준비율: 0.5,
      순자산단독평가_부동산비율기준: 0.8,
      최대주주할증률: 0.2,
      영업권: { 지속연수: 5, 할인율: 0.1, 초과이익률: 0.5, 자기자본이익률: 0.1 },
    },
  ],
};

const years = (incomes, shares) =>
  incomes.map((inc, i) => ({ fiscalYear: `Y${i}`, income: inc, shares: shares[i] }));

const CASES = [
  {
    name: 'C1 · 부동산과다보유법인 (2:3 적용, 영업권 0)',
    input: {
      baseDate: '2026-06-30',
      shares: 100000,
      navRows: {
        a_cash: { book: 1000000000 },
        a_land: { book: 2000000000, adjust: 500000000 },
        l_stDebt: { book: 500000000 },
      },
      equityBook: 2500000000,
      niYears: years([300000000, 400000000, 500000000], [100000, 100000, 100000]),
      reItems: { re_land: 2500000000 },
    },
    expect: {
      'nav.assetTotal.value': 3500000000,
      'nav.liabilityTotal.value': 500000000,
      'nav.equity': 3000000000,
      'income.weighted': 4333,
      'income.perShareValue': 43330,
      'goodwill.weightedAvg': 433333333.3333333,
      'goodwill.value': 0,
      netAssetAmount: 3000000000,
      netAssetPerShare: 30000,
      're.ratio': 0.7142857142857143,
      'final.method': 'realEstateHeavy',
      'final.weightedValue': 35332,
      'final.floor': 24000,
      'final.floorApplied': false,
      'final.perShare': 35332,
      'premium.applied': false,
      'premium.perShareAfter': 35332,
      companyValue: 3533200000,
    },
  },
  {
    name: 'C2 · 일반법인 + 영업권 가산 + 최대주주 할증 20%',
    input: {
      baseDate: '2026-06-30',
      shares: 10000,
      navRows: { a_cash: { book: 500000000 } },
      equityBook: 500000000,
      niYears: years([300000000, 300000000, 300000000], [10000, 10000, 10000]),
      reItems: {},
      isLargestShareholder: true,
      isPremiumExcluded: false,
    },
    expect: {
      'nav.equity': 500000000,
      'income.weighted': 30000,
      'income.perShareValue': 300000,
      'goodwill.weightedAvg': 300000000,
      'goodwill.excessProfit': 100000000,
      'goodwill.value': 379078676.9408448,
      netAssetAmount: 879078676.9408448,
      netAssetPerShare: 87907.86769408447,
      'final.method': 'general',
      'final.weightedValue': 215163.1470776338,
      'final.floorApplied': false,
      'final.perShare': 215163.1470776338,
      'premium.applied': true,
      'premium.perShareAfter': 258195.77649316055,
    },
  },
  {
    name: 'C3 · 순자산가치 80% 하한 적용',
    input: {
      baseDate: '2026-06-30',
      shares: 1000,
      navRows: { a_cash: { book: 1000000000 } },
      equityBook: 1000000000,
      niYears: years([0, 0, 0], [1000, 1000, 1000]),
      reItems: {},
    },
    expect: {
      'income.perShareValue': 0,
      'goodwill.value': 0,
      netAssetPerShare: 1000000,
      'final.method': 'general',
      'final.weightedValue': 400000,
      'final.floor': 800000,
      'final.floorApplied': true,
      'final.perShare': 800000,
      companyValue: 800000000,
    },
  },
  {
    name: 'C4 · 순자산가치 단독평가 (영업권 미가산)',
    input: {
      baseDate: '2026-06-30',
      shares: 1000,
      navRows: { a_cash: { book: 1000000000 } },
      equityBook: 1000000000,
      niYears: years([0, 0, 0], [1000, 1000, 1000]),
      reItems: {},
      navSoloOnly: true,
      includeGoodwill: false,
    },
    expect: {
      netAssetPerShare: 1000000,
      'final.method': 'navSolo',
      'final.floorApplied': false,
      'final.perShare': 1000000,
      companyValue: 1000000000,
    },
  },
  {
    name: 'C5 · 부채의 유보액은 차감 (자산은 가산)',
    input: {
      baseDate: '2026-06-30',
      shares: 1000,
      navRows: {
        a_cash: { book: 1000000000, reserve: 100000000, adjust: 50000000 },
        l_stDebt: { book: 300000000, reserve: 100000000, adjust: 50000000 },
      },
      equityBook: 700000000,
      niYears: years([0, 0, 0], [1000, 1000, 1000]),
      reItems: {},
    },
    expect: {
      // 자산 1,000,000,000 + 100,000,000 + 50,000,000 = 1,150,000,000
      'nav.assetTotal.value': 1150000000,
      // 부채 300,000,000 - 100,000,000 + 50,000,000 = 250,000,000
      'nav.liabilityTotal.value': 250000000,
      'nav.equity': 900000000,
    },
  },
  {
    name: 'C6 · 부동산비율 80% 이상 → 순자산가치 단독',
    input: {
      baseDate: '2026-06-30',
      shares: 1000,
      navRows: { a_land: { book: 900000000 }, a_cash: { book: 100000000 } },
      equityBook: 1000000000,
      niYears: years([500000000, 500000000, 500000000], [1000, 1000, 1000]),
      reItems: { re_land: 900000000 },
    },
    expect: {
      're.ratio': 0.9,
      'final.method': 'realEstate80',
    },
  },
  {
    name: 'C7 · 평가기준일에 해당하는 법령 규정이 없으면 오류',
    input: {
      baseDate: '2015-01-01',
      shares: 1000,
      navRows: {},
      niYears: years([0, 0, 0], [1000, 1000, 1000]),
      reItems: {},
    },
    expectError: true,
  },
];

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

function nearlyEqual(a, b) {
  if (typeof a === 'number' && typeof b === 'number') {
    if (a === b) return true;
    const scale = Math.max(Math.abs(a), Math.abs(b), 1);
    return Math.abs(a - b) / scale < 1e-9;
  }
  return a === b;
}

export function runTests() {
  const results = [];

  // 연금현가계수 단위 테스트
  results.push({
    name: '연금현가계수 (10%, 5년) = 3.790786769408448',
    pass: nearlyEqual(annuityFactor(0.1, 5), 3.790786769408448),
    detail: String(annuityFactor(0.1, 5)),
  });

  for (const c of CASES) {
    const out = evaluate(c.input, RULE);
    if (c.expectError) {
      results.push({ name: c.name, pass: !!out.error, detail: out.error ?? '오류가 발생하지 않음' });
      continue;
    }
    if (out.error) {
      results.push({ name: c.name, pass: false, detail: `예상치 못한 오류: ${out.error}` });
      continue;
    }
    const fails = [];
    for (const [path, want] of Object.entries(c.expect)) {
      const got = get(out, path);
      if (!nearlyEqual(got, want)) fails.push(`${path}: 기대 ${want} / 실제 ${got}`);
    }
    results.push({
      name: c.name,
      pass: fails.length === 0,
      detail: fails.length ? fails.join(' | ') : `검증 항목 ${Object.keys(c.expect).length}건 일치`,
    });
  }

  return results;
}
