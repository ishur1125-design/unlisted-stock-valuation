// 비상장주식 보충적 평가 계산 엔진 (순수 함수, DOM 의존 없음)
//
// 원본 엑셀 '비상장주식_가치평가_v3.xlsx'의 수식을 그대로 이식했다.
// 각 함수 주석의 셀 주소는 원본 엑셀의 대응 위치를 가리킨다.

import { ALL_ASSET_ITEMS, ALL_LIABILITY_ITEMS, NI_ADD_ITEMS, NI_SUB_ITEMS, RE_ITEMS } from './accounts.js';

const num = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const sum = (arr) => arr.reduce((a, b) => a + b, 0);

/** 평가기준일에 유효한 법령 규정을 고른다. 해당 규정이 없으면 null. */
export function selectRule(lawParams, baseDate) {
  const rules = lawParams?.rules ?? [];
  if (!baseDate) return rules[0] ?? null;
  const d = String(baseDate);
  return (
    rules.find((r) => d >= r.effectiveFrom && (r.effectiveTo == null || d <= r.effectiveTo)) ?? null
  );
}

/** 연금현가계수 = Σ 1/(1+r)^n, n = 1..years  (엑셀 영업권!H25) */
export function annuityFactor(rate, years) {
  let f = 0;
  for (let n = 1; n <= years; n++) f += 1 / Math.pow(1 + rate, n);
  return f;
}

/**
 * 순자산가액 계산 (엑셀 '순자산가치' 시트)
 *   자산 평가액 = 장부가액 + 유보액 + 가감액        (I8:I55)
 *   부채 평가액 = 장부가액 - 유보액 + 가감액        (I60:I75)
 *   자본총계    = 자산총계 - 부채총계               (I78)
 */
export function calcNetAsset(input) {
  const rows = input.navRows ?? {};
  const pick = (key) => {
    const r = rows[key] ?? {};
    return { book: num(r.book), reserve: num(r.reserve), adjust: num(r.adjust) };
  };

  const assets = ALL_ASSET_ITEMS.map((it) => {
    const v = pick(it.key);
    return { key: it.key, ...v, value: v.book + v.reserve + v.adjust };
  });
  const liabilities = ALL_LIABILITY_ITEMS.map((it) => {
    const v = pick(it.key);
    return { key: it.key, ...v, value: v.book - v.reserve + v.adjust };
  });

  const assetTotal = {
    book: sum(assets.map((a) => a.book)),
    reserve: sum(assets.map((a) => a.reserve)),
    adjust: sum(assets.map((a) => a.adjust)),
    value: sum(assets.map((a) => a.value)),
  };
  const liabilityTotal = {
    book: sum(liabilities.map((l) => l.book)),
    reserve: sum(liabilities.map((l) => l.reserve)),
    adjust: sum(liabilities.map((l) => l.adjust)),
    value: sum(liabilities.map((l) => l.value)),
  };

  // 영업권 가산 전 자본총계 (I78). 영업권 산식의 자기자본이 이 값을 쓴다.
  const equity = assetTotal.value - liabilityTotal.value;

  return { assets, liabilities, assetTotal, liabilityTotal, equity };
}

/**
 * 순손익액 계산 (엑셀 '순손익가치' 시트 8~35행)
 *   순손익액 = 각사업연도소득 + 가산소계 - 차감소계 + 유상증자조정 - 유상감자조정
 * years: [직전3기, 직전2기, 직전1기] 순서
 */
export function calcNetIncomePerYear(input) {
  const years = input.niYears ?? [];
  return years.map((y) => {
    const income = num(y.income);
    const addTotal = sum(NI_ADD_ITEMS.map((it) => num(y[it.key])));
    const subTotal = sum(NI_SUB_ITEMS.map((it) => num(y[it.key])));
    const capIncrease = num(y.capIncrease);
    const capDecrease = num(y.capDecrease);
    const netIncome = income + addTotal - subTotal + capIncrease - capDecrease;
    const shares = num(y.shares);
    return {
      fiscalYear: y.fiscalYear ?? '',
      income,
      addTotal,
      subTotal,
      capIncrease,
      capDecrease,
      netIncome,
      shares,
      perShare: shares === 0 ? 0 : netIncome / shares,
    };
  });
}

/**
 * 1주당 순손익가치 (엑셀 '순손익가치' 39~47행)
 *   가중평균 1주당 순손익액 = ROUND(Σ 1주당순손익액 × 가중치, 0)   (E43)
 *   1주당 순손익가치 = MAX(가중평균, 0) ÷ 환원율                    (F47)
 */
export function calcIncomeValue(perYear, rule) {
  const w = rule.가중치;
  const weights = [w.직전3기, w.직전2기, w.직전1기]; // perYear 배열 순서에 맞춤
  const weighted = Math.round(sum(perYear.map((y, i) => y.perShare * (weights[i] ?? 0))));
  const weightedFloored = Math.max(weighted, 0);
  const rate = rule.순손익가치환원율;
  const perShareValue = rate === 0 ? 0 : Math.max(weightedFloored / rate, 0);
  return { weighted, weightedFloored, capitalizationRate: rate, perShareValue };
}

/**
 * 영업권 평가 (엑셀 '영업권' 시트)
 *   초과이익 = MAX(가중평균순손익액 × 50% - 자기자본 × 10%, 0)   (F21)
 *   영업권   = 초과이익 × 연금현가계수(5년, 10%)                  (F25)
 *
 * 주의: 여기서의 가중평균순손익액은 '1주당'이 아니라 '총액' 기준이다(엑셀 C7:C9 = 순손익액).
 */
export function calcGoodwill(perYear, equity, rule) {
  const g = rule.영업권;
  const w = rule.가중치;
  const weights = [w.직전3기, w.직전2기, w.직전1기];
  const rows = perYear.map((y, i) => ({
    fiscalYear: y.fiscalYear,
    netIncome: y.netIncome,
    weight: weights[i] ?? 0,
    weighted: y.netIncome * (weights[i] ?? 0),
  }));
  const weightedAvg = sum(rows.map((r) => r.weighted));
  const excessBase = weightedAvg * g.초과이익률;
  const equityReturn = equity * g.자기자본이익률;
  const excessProfit = Math.max(excessBase - equityReturn, 0);
  const factor = annuityFactor(g.할인율, g.지속연수);
  const raw = excessProfit * factor;
  return {
    rows,
    weightedAvg,
    excessBase,
    equityReturn,
    excessProfit,
    annuityFactor: factor,
    value: raw > 0 ? raw : 0,
  };
}

/** 부동산비율 (엑셀 '부동산비율' 시트) */
export function calcRealEstateRatio(input, assetTotalValue, rule) {
  const src = input.reItems ?? {};
  const items = RE_ITEMS.map((it) => ({ key: it.key, name: it.name, value: num(src[it.key]) }));
  const reTotal = sum(items.map((i) => i.value));
  const ratio = assetTotalValue === 0 ? 0 : reTotal / assetTotalValue;
  return {
    items,
    reTotal,
    assetTotal: assetTotalValue,
    ratio,
    isRealEstateHeavy: ratio >= rule.부동산과다보유기준비율,
  };
}

/** 퇴직급여추계액 명세 합계 (엑셀 '퇴직급여추계액' 시트) */
export function calcSeverance(input) {
  const rows = input.severanceRows ?? [];
  const computed = rows.map((r) => {
    const recent3m = num(r.recent3m);
    const annualBonus = num(r.annualBonus);
    // 기준급여 = 최근 3개월 급여 + 연간상여 × 3/12
    const base = r.baseOverride != null && r.baseOverride !== '' ? num(r.baseOverride) : recent3m + annualBonus * 0.25;
    const days = serviceDays(r.joinDate, input.baseDate);
    // 법정 퇴직금 = 1일 평균임금 × 30일 × (근속일수 / 365)
    const auto = days > 0 ? (base / 90) * 30 * (days / 365) : 0;
    const amount = r.amountOverride != null && r.amountOverride !== '' ? num(r.amountOverride) : auto;
    return { ...r, recent3m, annualBonus, base, serviceDays: days, autoAmount: auto, amount };
  });
  return { rows: computed, total: sum(computed.map((r) => r.amount)) };
}

function serviceDays(joinDate, baseDate) {
  if (!joinDate || !baseDate) return 0;
  const a = new Date(joinDate);
  const b = new Date(baseDate);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(0, Math.round((b - a) / 86400000));
}

/**
 * 최종 1주당 평가액 (엑셀 '비상장주식가치평가' C16)
 *   순자산가치 단독평가 대상 → 순자산가치
 *   부동산비율 80% 이상      → 순자산가치
 *   부동산비율 50% 이상      → MAX(순손익×2/5 + 순자산×3/5, 순자산×80%)
 *   그 외                    → MAX(순손익×3/5 + 순자산×2/5, 순자산×80%)
 */
export function calcFinalValue({ incomeValue, netAssetValue, reRatio, navSoloOnly }, rule) {
  const floor = netAssetValue * rule.순자산가치하한율;
  let method, weightedValue;

  if (navSoloOnly) {
    method = 'navSolo';
    weightedValue = netAssetValue;
  } else if (reRatio >= rule.순자산단독평가_부동산비율기준) {
    method = 'realEstate80';
    weightedValue = netAssetValue;
  } else if (reRatio >= rule.부동산과다보유기준비율) {
    method = 'realEstateHeavy';
    const w = rule.부동산과다보유법인;
    weightedValue = incomeValue * w.순손익비중 + netAssetValue * w.순자산비중;
  } else {
    method = 'general';
    const w = rule.일반법인;
    weightedValue = incomeValue * w.순손익비중 + netAssetValue * w.순자산비중;
  }

  const floorApplied = method !== 'navSolo' && method !== 'realEstate80' && floor > weightedValue;
  const perShare = floorApplied ? floor : weightedValue;
  return { method, weightedValue, floor, floorApplied, perShare };
}

/** 최대주주 할증 (엑셀 C23, C25) */
export function calcPremium({ perShare, isLargestShareholder, isExcluded }, rule) {
  const applied = isLargestShareholder && !isExcluded;
  const rate = rule.최대주주할증률;
  return {
    applied,
    rate,
    perShareAfter: applied ? perShare * (1 + rate) : perShare,
  };
}

/**
 * 전체 평가 실행. input 하나를 받아 모든 중간·최종 결과를 담은 객체를 돌려준다.
 */
export function evaluate(input, lawParams) {
  const rule = selectRule(lawParams, input.baseDate);
  const warnings = [];
  if (!rule) {
    return {
      error: `평가기준일(${input.baseDate || '미입력'})에 적용할 법령 규정이 data/lawParams.json에 없습니다. 해당 시점의 규정을 추가하십시오.`,
      warnings,
    };
  }

  const shares = num(input.shares);
  const nav = calcNetAsset(input);
  const perYear = calcNetIncomePerYear(input);
  const income = calcIncomeValue(perYear, rule);
  const goodwill = calcGoodwill(perYear, nav.equity, rule);

  // 순자산가액 = MAX(자본총계 + 영업권, 0), 1주당 순자산가치 (I86, I88)
  const includeGoodwill = input.includeGoodwill !== false;
  const goodwillAdded = includeGoodwill ? goodwill.value : 0;
  const netAssetAmount = Math.max(nav.equity + goodwillAdded, 0);
  const netAssetPerShare = shares === 0 ? 0 : netAssetAmount / shares;

  const re = calcRealEstateRatio(input, nav.assetTotal.value, rule);
  const severance = calcSeverance(input);

  const final = calcFinalValue(
    {
      incomeValue: income.perShareValue,
      netAssetValue: netAssetPerShare,
      reRatio: re.ratio,
      navSoloOnly: !!input.navSoloOnly,
    },
    rule
  );

  const premium = calcPremium(
    {
      perShare: final.perShare,
      isLargestShareholder: !!input.isLargestShareholder,
      isExcluded: !!input.isPremiumExcluded,
    },
    rule
  );

  // ── 검증 ──────────────────────────────────────────────
  if (shares === 0) warnings.push('발행주식총수가 0입니다. 1주당 금액이 모두 0으로 계산됩니다.');
  const bsDiff = nav.assetTotal.book - (num(input.equityBook) + nav.liabilityTotal.book);
  if (Math.abs(bsDiff) > 0.5) {
    warnings.push(
      `재무상태표 검증 불일치: 자산총계(장부) − (자본총계 + 부채총계) = ${Math.round(bsDiff).toLocaleString('ko-KR')}원`
    );
  }
  perYear.forEach((y, i) => {
    if (y.netIncome !== 0 && y.shares === 0) {
      warnings.push(`${['직전3기', '직전2기', '직전1기'][i]}의 발행주식수가 0입니다.`);
    }
  });
  if (input.navSoloOnly && includeGoodwill && goodwill.value > 0) {
    warnings.push(
      '순자산가치 단독평가 대상입니다. 상증령 §54④ 제1호·제3호 사유라면 영업권을 가산하지 않아야 합니다(아래 영업권 가산 체크 해제).'
    );
  }
  if (severance.total > 0) {
    const sev = input.navRows?.l_severance ?? {};
    if (num(sev.adjust) !== severance.total) {
      warnings.push(
        '퇴직급여추계액 명세 합계가 순자산가치의 퇴직급여충당부채 가감액과 다릅니다. [추계액 반영] 버튼을 눌러 반영하십시오.'
      );
    }
  }

  return {
    rule,
    shares,
    nav,
    perYear,
    income,
    goodwill,
    goodwillAdded,
    netAssetAmount,
    netAssetPerShare,
    re,
    severance,
    final,
    premium,
    companyValue: final.perShare * shares,
    companyValueAfterPremium: premium.perShareAfter * shares,
    warnings,
  };
}

export const METHOD_LABEL = {
  navSolo: '순자산가치 단독평가 (상증령 §54④)',
  realEstate80: '순자산가치 단독평가 (부동산비율 80% 이상)',
  realEstateHeavy: '부동산과다보유법인 — 순손익 2 : 순자산 3',
  general: '일반법인 — 순손익 3 : 순자산 2',
};
