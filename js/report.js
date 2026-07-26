// 평가 결과를 원본 엑셀과 같은 시트 구성으로 내보낸다 (조서 첨부용).

import { ASSET_GROUPS, LIABILITY_GROUPS, NI_ADD_ITEMS, NI_SUB_ITEMS, RE_ITEMS, LAW_REFERENCES } from './accounts.js';
import { METHOD_LABEL } from './engine.js';

const B = (v) => ({ v, bold: true });

export function buildWorkbook(s, r) {
  const yearTitles = ['직전3기', '직전2기', '직전1기'];
  const fy = r.perYear.map((y, i) => y.fiscalYear || yearTitles[i]);

  // ── 1. 평가결과 ──
  const result = [
    [B('상증세법에 따른 비상장주식의 가치평가')],
    [],
    ['법인명', s.company, '', '평가기준일', s.baseDate],
    ['설립일', s.foundDate, '', '결산월', Number(s.fiscalMonth) || ''],
    ['발행주식총수(자기주식 제외)', r.shares, '주'],
    ['적용 법령 규정', r.rule.label],
    [],
    [B('▣ 평가결과')],
    ['1. 1주당 순손익가치', r.income.perShareValue, '', '상증령 §54①, §56'],
    ['2. 1주당 순자산가치', r.netAssetPerShare, '', '상증령 §54②, §55'],
    ['3. 부동산비율', r.re.ratio, '', '소득세법 §94①4호다목'],
    ['4. 부동산과다보유법인 여부', r.re.isRealEstateHeavy ? '해당' : '비해당'],
    ['5. 순자산가치 단독평가 대상', s.navSoloOnly ? '예' : '아니오', '', '상증령 §54④'],
    ['6. 적용 평가방법', METHOD_LABEL[r.final.method]],
    ['7. 가중평균 평가액', r.final.weightedValue],
    ['8. 순자산가치 80% 하한', r.final.floor, '', r.final.floorApplied ? '하한 적용됨' : '하한 미적용'],
    [B('9. 1주당 평가액'), r.final.perShare, '원/주'],
    ['10. 발행주식총수', r.shares, '주'],
    [B('11. 상증세법상 회사가치'), r.companyValue, '원'],
    [],
    [B('▣ 최대주주 할증평가 (상증법 §63③)')],
    ['최대주주등 해당 여부', s.isLargestShareholder ? '예' : '아니오'],
    ['할증 제외 대상 해당 여부', s.isPremiumExcluded ? '예' : '아니오'],
    ['할증평가 적용 여부', r.premium.applied ? '적용' : '미적용'],
    ['할증률', r.premium.rate],
    [B('★ 할증 후 1주당 평가액'), r.premium.perShareAfter, '원/주'],
    [B('★ 할증 후 회사가치'), r.companyValueAfterPremium, '원'],
  ];
  if (r.warnings.length) {
    result.push([], [B('▣ 확인 필요 사항')]);
    for (const w of r.warnings) result.push(['', w]);
  }

  // ── 2. 순자산가치 ──
  const nav = [
    [B('순자산가치 계산서')],
    ['평가기준일 현재 / 단위: 원 / 상증령 §54②, §55'],
    [],
    [B('No'), B('계정과목'), B('장부가액(B/S)'), B('유보액(세무조정)'), B('가감액(평가차액)'), B('평가액'), B('비고')],
  ];
  const byKey = Object.fromEntries([...r.nav.assets, ...r.nav.liabilities].map((x) => [x.key, x]));
  const pushGroups = (groups) => {
    for (const g of groups) {
      nav.push(['', B(g.group)]);
      for (const it of g.items) {
        const c = byKey[it.key];
        const src = s.navRows[it.key] ?? {};
        nav.push([it.no ?? '', it.name, c.book, c.reserve, c.adjust, c.value, src.note ?? '']);
      }
    }
  };
  nav.push(['', B('자 산')]);
  pushGroups(ASSET_GROUPS);
  nav.push(['', B('자산총계'), r.nav.assetTotal.book, r.nav.assetTotal.reserve, r.nav.assetTotal.adjust, r.nav.assetTotal.value]);
  nav.push(['', B('부 채')]);
  pushGroups(LIABILITY_GROUPS);
  nav.push(['', B('부채총계'), r.nav.liabilityTotal.book, r.nav.liabilityTotal.reserve, r.nav.liabilityTotal.adjust, r.nav.liabilityTotal.value]);
  nav.push(
    [],
    ['', '자본총계 (평가 후 순자산)', '', '', '', r.nav.equity],
    ['', '영업권 가산', '', '', '', r.goodwillAdded],
    ['', '순자산가액 = MAX(자본총계 + 영업권, 0)', '', '', '', r.netAssetAmount],
    ['', '발행주식총수', '', '', '', r.shares],
    ['', B('★ 1주당 순자산가치'), '', '', '', r.netAssetPerShare],
    [],
    ['(*1) 시행규칙 §17의2: 선급비용(비용확정분) 및 개발비는 순자산가액 계산 시 자산에서 차감'],
    ['(*2) 시행규칙 §17의2: 평가기준일까지 발생된 소득에 대한 법인세·지방소득세 납부세액을 부채 가산'],
    ['(*3) 시행규칙 §17의2: 퇴직급여충당부채는 장부금액 대신 퇴직급여추계액으로 대체']
  );

  // ── 3. 순손익가치 ──
  const niRow = (label, get) => [label, get(0), get(1), get(2)];
  const ni = [
    [B('순손익가치 계산서')],
    ['상증령 §54①, §56 / 단위: 원'],
    [],
    [B('구분'), B(fy[0]), B(fy[1]), B(fy[2])],
    niRow('① 법인세법상 각사업연도 소득금액', (i) => r.perYear[i].income),
    [B('② 가산할 금액 (시행령 §56④ 제1호)')],
    ...NI_ADD_ITEMS.map((it) => niRow('　' + it.name, (i) => Number(s.niYears[i][it.key]) || 0)),
    niRow('　가산 소계', (i) => r.perYear[i].addTotal),
    [B('③ 차감할 금액 (시행령 §56④ 제2호)')],
    ...NI_SUB_ITEMS.map((it) => niRow('　' + it.name, (i) => Number(s.niYears[i][it.key]) || 0)),
    niRow('　차감 소계', (i) => r.perYear[i].subTotal),
    [B('④ 유상증자·감자 조정 (시행령 §56⑤)')],
    niRow('　유상증자 조정액', (i) => r.perYear[i].capIncrease),
    niRow('　유상감자 조정액', (i) => r.perYear[i].capDecrease),
    niRow('⑤ 각사업연도 순손익액', (i) => r.perYear[i].netIncome),
    niRow('⑥ 발행주식수', (i) => r.perYear[i].shares),
    niRow('⑦ 1주당 순손익액', (i) => r.perYear[i].perShare),
    ['⑧ 가중치', 1 / 6, 2 / 6, 3 / 6],
    [],
    ['⑨ 1주당 평가순손익액 (가중평균)', r.income.weighted],
    ['　 음수 조정 후 MAX(⑨, 0)', r.income.weightedFloored],
    ['⑩ 순손익가치 환원율', r.income.capitalizationRate],
    [B('★ 1주당 순손익가치 = ⑨ ÷ ⑩'), r.income.perShareValue],
    [],
    ['(*1) 결산 미계상 비용: 퇴직급여추계액 차이, 감가상각비 과소계상 등 (대법원 2008두4275)'],
    ['(*2) 평가기준일 전 3년 내 증자·감자시 환산주식수 적용 (시행규칙 §17의3)'],
  ];

  // ── 4. 영업권 ──
  const gw = [
    [B('영업권 평가 계산서')],
    ['상증령 §55③, §59② / 단위: 원'],
    [],
    [B('사업연도'), B('순손익액'), B('가중치'), B('가중금액')],
    ...r.goodwill.rows.map((row, i) => [fy[i], row.netIncome, row.weight, row.weighted]),
    [B('가중평균 순손익액'), '', '', r.goodwill.weightedAvg],
    [],
    ['1) 가중평균 순손익액의 50%', r.goodwill.excessBase],
    ['2) 자기자본(순자산가액) × 10%', r.goodwill.equityReturn],
    ['3) 초과이익금액 = MAX(1)−2), 0)', r.goodwill.excessProfit],
    [`4) 영업권 지속연수 / 할인율`, r.rule.영업권.지속연수, r.rule.영업권.할인율],
    ['5) 연금현가계수', r.goodwill.annuityFactor],
    [B('★ 영업권 평가금액'), r.goodwill.value],
    [],
    ['※ 집행기준 64-59-1: 초과이익이 지속연수 동안 계속된다는 가정하의 현재가치'],
    ['※ 순자산가치 단독평가 대상법인(§54④ 1호·3호)은 영업권 미가산'],
  ];

  // ── 5. 부동산비율 ──
  const re = [
    [B('부동산과다보유법인 판정')],
    ['소득세법 §94①제4호다목 / 부동산비율 50% 이상 여부'],
    [],
    [B('항목'), B('상증법 평가액')],
    ...RE_ITEMS.map((it) => [it.name, Number(s.reItems?.[it.key]) || 0]),
    [B('부동산등 합계 (A)'), r.re.reTotal],
    [],
    ['자산총액 (상증법 평가 기준) (B)', r.re.assetTotal],
    ['부동산비율 = (A) ÷ (B)', r.re.ratio],
    [B('▶ 부동산과다보유법인 해당 여부'), r.re.isRealEstateHeavy ? '해당 (순손익 2 : 순자산 3)' : '비해당 (순손익 3 : 순자산 2)'],
  ];

  // ── 6. 퇴직급여추계액 ──
  const sev = [
    [B('퇴직금 추계액 명세서')],
    ['(평가기준일 현재 전 직원이 일시에 퇴직한다고 가정한 퇴직금 추계액)'],
    ['회사명:', s.company, '', '기준일:', s.baseDate],
    [],
    [B('NO'), B('사번'), B('사원명'), B('입사년월일'), B('근속일수'), B('최근3개월급여'), B('연간상여총액'), B('기준급여'), B('추계액')],
    ...r.severance.rows.map((row, i) => [
      i + 1, row.empNo ?? '', row.name ?? '', row.joinDate ?? '',
      row.serviceDays, row.recent3m, row.annualBonus, row.base, row.amount,
    ]),
    [B('합계'), '', '', '', '', '', '', '', r.severance.total],
    [],
    ['※ 추계액 합계를 순자산가치의 퇴직급여충당부채에 반영 (시행규칙 §17의2)'],
  ];

  // ── 7. 참조법령 ──
  const law = [
    [B('비상장주식 평가 관련 주요 법령')],
    [],
    [B('법령구분'), B('조문'), B('주요 내용')],
    ...LAW_REFERENCES.map((row) => [...row]),
  ];

  return [
    { name: '평가결과', rows: result },
    { name: '순자산가치', rows: nav },
    { name: '순손익가치', rows: ni },
    { name: '영업권', rows: gw },
    { name: '부동산비율', rows: re },
    { name: '퇴직급여추계액', rows: sev },
    { name: '참조법령', rows: law },
  ];
}
