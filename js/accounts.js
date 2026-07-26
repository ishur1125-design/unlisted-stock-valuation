// 순자산가치 계산서의 계정과목 정의.
// 원본 엑셀(비상장주식_가치평가_v3.xlsx) '순자산가치' 시트 8~55행(자산), 60~75행(부채)과 1:1 대응한다.
// key 값은 저장 파일의 식별자이므로 한 번 배포한 뒤에는 바꾸지 말 것.

export const ASSET_GROUPS = [
  {
    group: '당좌자산',
    items: [
      { key: 'a_cash',           no: 1,  name: '현금및현금성자산' },
      { key: 'a_stFin',          no: 2,  name: '단기금융상품' },
      { key: 'a_ar',             no: 3,  name: '매출채권' },
      { key: 'a_arAllow',        no: '', name: '대손충당금(△)', contra: true },
      { key: 'a_other_rec',      no: 4,  name: '미수금' },
      { key: 'a_other_recAllow', no: '', name: '대손충당금(△)', contra: true },
      { key: 'a_accrued',        no: 5,  name: '미수수익' },
      { key: 'a_prepaidExp',     no: 6,  name: '선급비용', footnote: 1 },
      { key: 'a_prepaid',        no: 7,  name: '선급금' },
      { key: 'a_empLoan',        no: 8,  name: '주임종단기채권' },
      { key: 'a_curTaxAsset',    no: 9,  name: '당기법인세자산' },
      { key: 'a_otherCurrent',   no: 10, name: '기타 유동자산' },
    ],
  },
  {
    group: '재고자산',
    items: [
      { key: 'a_merch',    no: 1, name: '상품' },
      { key: 'a_finished', no: 2, name: '제품' },
      { key: 'a_wip',      no: 3, name: '재공품' },
      { key: 'a_rawMat',   no: 4, name: '원재료' },
      { key: 'a_supplies', no: 5, name: '저장품' },
    ],
  },
  {
    group: '투자자산',
    items: [
      { key: 'a_ltFin',      no: 1, name: '장기금융상품' },
      { key: 'a_penAsset',   no: 2, name: '퇴직연금운용자산' },
      { key: 'a_htmSec',     no: 3, name: '만기보유증권' },
      { key: 'a_afsSec',     no: 4, name: '매도가능증권(출자금 등)' },
    ],
  },
  {
    group: '유형자산',
    items: [
      { key: 'a_land',        no: 1,  name: '토지' },
      { key: 'a_bldg',        no: 2,  name: '건물' },
      { key: 'a_bldgDep',     no: '', name: '감가상각누계액(△)', contra: true },
      { key: 'a_bldgGrant',   no: '', name: '국고보조금(△)', contra: true },
      { key: 'a_struct',      no: 3,  name: '구축물' },
      { key: 'a_structDep',   no: '', name: '감가상각누계액(△)', contra: true },
      { key: 'a_machine',     no: 4,  name: '기계장치' },
      { key: 'a_machineDep',  no: '', name: '감가상각누계액(△)', contra: true },
      { key: 'a_vehicle',     no: 5,  name: '차량운반구' },
      { key: 'a_vehicleDep',  no: '', name: '감가상각누계액(△)', contra: true },
      { key: 'a_fixture',     no: 6,  name: '비품' },
      { key: 'a_fixtureDep',  no: '', name: '감가상각누계액(△)', contra: true },
      { key: 'a_fixtureGrant',no: '', name: '국고보조금(△)', contra: true },
      { key: 'a_cip',         no: 7,  name: '건설중인자산' },
      { key: 'a_otherPPE',    no: 8,  name: '기타 유형자산' },
    ],
  },
  {
    group: '무형자산',
    items: [
      { key: 'a_ip',            no: 1, name: '산업재산권' },
      { key: 'a_software',      no: 2, name: '소프트웨어' },
      { key: 'a_devCost',       no: 3, name: '개발비', footnote: 1 },
      { key: 'a_otherIntang',   no: 4, name: '기타 무형자산' },
    ],
  },
  {
    group: '기타비유동자산',
    items: [
      { key: 'a_leaseDep',   no: 1, name: '임차보증금' },
      { key: 'a_otherDep',   no: 2, name: '기타보증금' },
      { key: 'a_etcNonCur',  no: 3, name: '기타' },
    ],
  },
];

export const LIABILITY_GROUPS = [
  {
    group: '유동부채',
    items: [
      { key: 'l_ap',          no: 1, name: '매입채무' },
      { key: 'l_payable',     no: 2, name: '미지급금' },
      { key: 'l_stDebt',      no: 3, name: '단기차입금' },
      { key: 'l_withhold',    no: 4, name: '예수금' },
      { key: 'l_vatPayable',  no: 5, name: '부가세예수금' },
      { key: 'l_accruedExp',  no: 6, name: '미지급비용' },
      { key: 'l_taxPayable',  no: 7, name: '미지급법인세', footnote: 2 },
      { key: 'l_curLtDebt',   no: 8, name: '유동성장기부채' },
      { key: 'l_otherCur',    no: 9, name: '기타 유동부채' },
    ],
  },
  {
    group: '비유동부채',
    items: [
      { key: 'l_ltDebt',      no: 1, name: '장기차입금' },
      { key: 'l_leaseRcv',    no: 2, name: '임대보증금' },
      { key: 'l_ltPayable',   no: 3, name: '장기미지급금' },
      { key: 'l_severance',   no: 4, name: '퇴직급여충당부채', footnote: 3, severance: true },
      { key: 'l_penAssetOff', no: '', name: '퇴직연금운용자산(△)', contra: true },
      { key: 'l_otherNonCur', no: 5, name: '기타 비유동부채' },
    ],
  },
];

export const NAV_FOOTNOTES = [
  '(*1) 시행규칙 §17의2: 선급비용(비용확정분) 및 개발비는 순자산가액 계산 시 자산에서 차감',
  '(*2) 시행규칙 §17의2: 평가기준일까지 발생된 소득에 대한 법인세·지방소득세 납부세액을 부채 가산',
  '(*3) 시행규칙 §17의2: 퇴직급여충당부채는 장부금액 대신 퇴직급여추계액으로 대체',
  '　　　(가감액 열에 퇴직급여추계액 입력, 유보액 열에 장부상 퇴직급여충당부채를 차감 입력)',
];

// 순손익가치 가산항목 — 상증세법 시행령 §56④ 제1호
export const NI_ADD_ITEMS = [
  { key: 'add_refundInterest', name: '국세·지방세 과오납금 환급금이자' },
  { key: 'add_holdingDiv',     name: '지주회사 수입배당금 익금불산입액' },
  { key: 'add_generalDiv',     name: '일반회사 수입배당금 익금불산입액' },
  { key: 'add_donationCarry',  name: '기부금 한도초과 이월액의 손금산입액' },
  { key: 'add_etc',            name: '기타 가산항목' },
];

// 순손익가치 차감항목 — 상증세법 시행령 §56④ 제2호
export const NI_SUB_ITEMS = [
  { key: 'sub_tax',           name: '법인세+지방소득세+농특세 총결정세액' },
  { key: 'sub_penalty',       name: '손금불산입 가산세·공과금·벌금·과료 등' },
  { key: 'sub_nonBusiness',   name: '업무무관비용 손금불산입' },
  { key: 'sub_donation',      name: '기부금 손금불산입액' },
  { key: 'sub_entertain',     name: '기업업무추진비 손금불산입액' },
  { key: 'sub_interest',      name: '지급이자 손금불산입액' },
  { key: 'sub_depreciation',  name: '감가상각 시인부족액(상각부인액 추인 차감)' },
  { key: 'sub_unrecorded',    name: '결산 미계상 비용 차감', footnote: 1 },
  { key: 'sub_etc',           name: '기타 차감항목' },
];

export const NI_FOOTNOTES = [
  '(*1) 결산 미계상 비용: 퇴직급여추계액 차이, 감가상각비 과소계상 등',
  '　　　(대법원 2008두4275: 주식가치의 정확한 평가를 위해 차감 정당)',
  '(*2) 평가기준일 전 3년 내 증자·감자시 환산주식수 적용 (시행규칙 §17의3)',
  '　　　환산주식수 = 증자전 주식수 × (증자직전기말주식수 + 증자주식수) ÷ 증자직전기말주식수',
];

// 부동산비율 판정 항목 — 소득세법 §94①제4호다목
export const RE_ITEMS = [
  { key: 're_land',      name: '토지' },
  { key: 're_bldg',      name: '건물(감가상각 후)' },
  { key: 're_struct',    name: '구축물(감가상각 후)' },
  { key: 're_invest',    name: '투자부동산' },
  { key: 're_rights',    name: '부동산에 관한 권리(전세권·임차권 등)' },
  { key: 're_stock',     name: '부동산 취득 목적 법인의 주식' },
  { key: 're_etc',       name: '기타 부동산 관련' },
];

export const NAV_SOLO_REASONS = [
  '청산절차 진행 중이거나 사업자 사망 등으로 계속사업이 곤란한 법인',
  '사업개시 전 법인, 사업개시 후 3년 미만 법인, 휴·폐업 중인 법인',
  '직전 3년간 계속 결손인 법인 (각사업연도 손금 > 익금)',
  '부동산 등 비율 80% 이상 법인',
  '주식 등 보유비율 80% 이상 법인(지주회사 등)',
  '존속기한이 3년 이내인 법인',
];

export const PREMIUM_EXCLUSIONS = [
  '① 중소기업 (중소기업기본법 §2)',
  '② 중견기업 (직전 3년 평균매출 5천억 미만)',
  '③ 3년 계속 결손법인 (법인세법 §14② 결손금)',
  '④ 평가기준일 전후 6월 내 최대주주등 주식 전부 매각',
  '⑤ 사업개시 3년 미만 + 영업이익 모두 0 이하',
  '⑥ 과세표준 신고기한 내 청산이 확정된 법인',
  '⑦ 최대주주등 외의 자가 상속·증여받아 최대주주등에 해당하지 않는 경우',
];

export const LAW_REFERENCES = [
  ['상증법',   '§60',            '평가의 원칙 (시가, 보충적 평가방법)'],
  ['상증법',   '§63①1호나목',   '비상장주식의 보충적 평가'],
  ['상증법',   '§63③',          '최대주주등 할증평가 20% (중소·중견기업 등 제외)'],
  ['상증령',   '§49',            '시가 인정 범위 (6개월 전후)'],
  ['상증령',   '§53④~⑧',       '최대주주 범위, 할증 제외사유'],
  ['상증령',   '§54①',          '가중평균: 순손익 3 + 순자산 2 ÷ 5'],
  ['상증령',   '§54① 단서',     '부동산과다보유: 순손익 2 + 순자산 3 ÷ 5'],
  ['상증령',   '§54① 단서',     '80% 하한: 순자산가치 × 80%'],
  ['상증령',   '§54④',          '순자산가치 단독평가 사유 (6가지)'],
  ['상증령',   '§54⑥',          '평가심의위원회 (DCF법 등 대안)'],
  ['상증령',   '§55',            '순자산가액 계산방법'],
  ['상증령',   '§56',            '순손익액 계산 (3년 가중평균 3:2:1)'],
  ['상증령',   '§56⑤',          '유상증자·감자시 순손익액 조정'],
  ['상증령',   '§59②',          '영업권 = 초과이익 × 연금현가계수'],
  ['시행규칙', '§17',            '순손익가치환원율: 10%'],
  ['시행규칙', '§17의2',         '순자산가액 조정항목 (선급비용·개발비·퇴직추계액 등)'],
  ['시행규칙', '§17의3',         '가중평균 불합리시 6가지 추정이익 사유'],
  ['시행규칙', '§17의4',         '증자·감자시 환산주식수 계산'],
  ['법인세법', '§14, §52',       '각사업연도소득, 부당행위계산부인'],
  ['소득세법', '§94①4호다목',   '부동산과다보유법인 (부동산비율 ≥ 50%)'],
  ['대법원',   '2008두4275',     '결산 미계상 비용 차감 정당'],
  ['대법원',   '2023두32839',    '시행규칙 §17의3 사유시 가중평균 불가'],
  ['대법원',   '2021두53320',    '대규모 처분손익시 추정이익 적용'],
  ['헌법재판소','2006헌바85',    '최대주주 할증평가 합헌'],
];

export const ALL_ASSET_ITEMS = ASSET_GROUPS.flatMap((g) => g.items);
export const ALL_LIABILITY_ITEMS = LIABILITY_GROUPS.flatMap((g) => g.items);
