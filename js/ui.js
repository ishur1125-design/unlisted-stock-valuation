import {
  ASSET_GROUPS, LIABILITY_GROUPS, NAV_FOOTNOTES, NI_ADD_ITEMS, NI_SUB_ITEMS, NI_FOOTNOTES,
  RE_ITEMS, NAV_SOLO_REASONS, PREMIUM_EXCLUSIONS, LAW_REFERENCES,
} from './accounts.js';
import { evaluate, METHOD_LABEL } from './engine.js';
import { won, perShare, pct, toInput, parseNum, todayISO } from './format.js';
import * as store from './store.js';
import { downloadXlsx } from './xlsx.js';
import { buildWorkbook } from './report.js';

let lawParams = null;
let activeTab = 'result';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (id) => document.getElementById(id);

const TABS = [
  ['result', '평가결과'],
  ['nav', '순자산가치'],
  ['ni', '순손익가치'],
  ['goodwill', '영업권'],
  ['re', '부동산비율'],
  ['severance', '퇴직급여추계액'],
  ['law', '참조법령'],
];

// ── 입력 위젯 ─────────────────────────────────────────────
const numInput = (path, value, extra = '') =>
  `<input type="text" inputmode="numeric" class="num" data-path="${path}" value="${toInput(value)}" ${extra}>`;

const textInput = (path, value, placeholder = '') =>
  `<input type="text" data-path="${path}" value="${value ?? ''}" placeholder="${placeholder}">`;

const dateInput = (path, value) => `<input type="date" data-path="${path}" value="${value ?? ''}">`;

const yesNo = (path, value, label) => `
  <label class="yn">
    <input type="checkbox" data-path="${path}" data-type="bool" ${value ? 'checked' : ''}>
    <span>${label}</span>
  </label>`;

const out = (key) => `<span data-out="${key}">0</span>`;

// ── 계산 결과 → 화면 출력 맵 ───────────────────────────────
function buildOutputs(r) {
  const o = {};
  if (r.error) return o;

  for (const a of r.nav.assets) o[`nav.${a.key}`] = won(a.value);
  for (const l of r.nav.liabilities) o[`nav.${l.key}`] = won(l.value);
  o['nav.assetTotal.book'] = won(r.nav.assetTotal.book);
  o['nav.assetTotal.reserve'] = won(r.nav.assetTotal.reserve);
  o['nav.assetTotal.adjust'] = won(r.nav.assetTotal.adjust);
  o['nav.assetTotal.value'] = won(r.nav.assetTotal.value);
  o['nav.liabilityTotal.book'] = won(r.nav.liabilityTotal.book);
  o['nav.liabilityTotal.reserve'] = won(r.nav.liabilityTotal.reserve);
  o['nav.liabilityTotal.adjust'] = won(r.nav.liabilityTotal.adjust);
  o['nav.liabilityTotal.value'] = won(r.nav.liabilityTotal.value);
  o['nav.equity'] = won(r.nav.equity);
  o['nav.goodwill'] = won(r.goodwillAdded);
  o['nav.netAssetAmount'] = won(r.netAssetAmount);
  o['nav.shares'] = won(r.shares);
  o['nav.perShare'] = perShare(r.netAssetPerShare);

  r.perYear.forEach((y, i) => {
    o[`ni.${i}.addTotal`] = won(y.addTotal);
    o[`ni.${i}.subTotal`] = won(y.subTotal);
    o[`ni.${i}.netIncome`] = won(y.netIncome);
    o[`ni.${i}.perShare`] = perShare(y.perShare);
    o[`gw.${i}.netIncome`] = won(y.netIncome);
    o[`gw.${i}.weighted`] = won(r.goodwill.rows[i].weighted);
  });
  o['ni.weighted'] = won(r.income.weighted);
  o['ni.weightedFloored'] = won(r.income.weightedFloored);
  o['ni.rate'] = pct(r.income.capitalizationRate, 0);
  o['ni.perShareValue'] = perShare(r.income.perShareValue);

  o['gw.weightedAvg'] = won(r.goodwill.weightedAvg);
  o['gw.excessBase'] = won(r.goodwill.excessBase);
  o['gw.equityReturn'] = won(r.goodwill.equityReturn);
  o['gw.excessProfit'] = won(r.goodwill.excessProfit);
  o['gw.factor'] = r.goodwill.annuityFactor.toFixed(6);
  o['gw.value'] = won(r.goodwill.value);
  o['gw.years'] = String(r.rule.영업권.지속연수);
  o['gw.rate'] = pct(r.rule.영업권.할인율, 0);

  o['re.total'] = won(r.re.reTotal);
  o['re.assetTotal'] = won(r.re.assetTotal);
  o['re.ratio'] = pct(r.re.ratio);
  o['re.verdict'] = r.re.isRealEstateHeavy ? '해당 (순손익 2 : 순자산 3)' : '비해당 (순손익 3 : 순자산 2)';

  o['sev.total'] = won(r.severance.total);

  o['res.incomeValue'] = perShare(r.income.perShareValue);
  o['res.navValue'] = perShare(r.netAssetPerShare);
  o['res.reRatio'] = pct(r.re.ratio);
  o['res.reVerdict'] = r.re.isRealEstateHeavy ? '해당' : '비해당';
  o['res.method'] = METHOD_LABEL[r.final.method];
  o['res.weightedValue'] = perShare(r.final.weightedValue);
  o['res.floor'] = perShare(r.final.floor);
  o['res.floorApplied'] = r.final.floorApplied ? '적용 (가중평균액이 하한 미만)' : '미적용';
  o['res.perShare'] = perShare(r.final.perShare);
  o['res.shares'] = won(r.shares);
  o['res.companyValue'] = won(r.companyValue);
  o['res.premiumApplied'] = r.premium.applied ? '적용' : '미적용';
  o['res.premiumRate'] = pct(r.premium.rate, 0);
  o['res.perShareAfter'] = perShare(r.premium.perShareAfter);
  o['res.companyValueAfter'] = won(r.companyValueAfterPremium);
  o['res.ruleLabel'] = r.rule.label;

  o['top.perShare'] = perShare(r.premium.perShareAfter);
  o['top.company'] = won(r.companyValueAfterPremium);
  return o;
}

// ── 각 탭 렌더 ────────────────────────────────────────────
function renderResult(s) {
  return `
  <section class="card">
    <h2>평가 결과</h2>
    <table class="kv">
      <tr><th>1. 1주당 순손익가치</th><td class="n">${out('res.incomeValue')}</td><td class="ref">상증령 §54①, §56</td></tr>
      <tr><th>2. 1주당 순자산가치</th><td class="n">${out('res.navValue')}</td><td class="ref">상증령 §54②, §55</td></tr>
      <tr><th>3. 부동산비율</th><td class="n">${out('res.reRatio')}</td><td class="ref">소득세법 §94①4호다목</td></tr>
      <tr><th>4. 부동산과다보유법인</th><td class="n">${out('res.reVerdict')}</td><td class="ref">50% 이상시 해당</td></tr>
      <tr><th>5. 적용 평가방법</th><td class="n wide">${out('res.method')}</td><td class="ref"></td></tr>
      <tr><th>6. 가중평균 평가액</th><td class="n">${out('res.weightedValue')}</td><td class="ref"></td></tr>
      <tr><th>7. 순자산가치 80% 하한</th><td class="n">${out('res.floor')}</td><td class="ref">${out('res.floorApplied')}</td></tr>
      <tr class="hl"><th>8. 1주당 평가액</th><td class="n">${out('res.perShare')}</td><td class="ref">원/주</td></tr>
      <tr><th>9. 발행주식총수</th><td class="n">${out('res.shares')}</td><td class="ref">주</td></tr>
      <tr class="hl"><th>10. 상증세법상 회사가치</th><td class="n">${out('res.companyValue')}</td><td class="ref">원</td></tr>
    </table>
  </section>

  <section class="card">
    <h2>최대주주 할증평가 <span class="sub">상증법 §63③</span></h2>
    <div class="checks">
      ${yesNo('isLargestShareholder', s.isLargestShareholder, '최대주주등에 해당 (시행령 §53④)')}
      ${yesNo('isPremiumExcluded', s.isPremiumExcluded, '할증 제외 대상에 해당 (중소·중견기업, 3년 결손 등)')}
    </div>
    <table class="kv">
      <tr><th>할증평가 적용 여부</th><td class="n">${out('res.premiumApplied')}</td><td class="ref">최대주주 ○ & 제외 ✕ → 적용</td></tr>
      <tr><th>할증률</th><td class="n">${out('res.premiumRate')}</td><td class="ref">현행 20%</td></tr>
      <tr class="hl gold"><th>★ 할증 후 1주당 평가액</th><td class="n">${out('res.perShareAfter')}</td><td class="ref">원/주</td></tr>
      <tr class="hl gold"><th>★ 할증 후 회사가치</th><td class="n">${out('res.companyValueAfter')}</td><td class="ref">원</td></tr>
    </table>
    <details>
      <summary>할증평가 제외 대상 (시행령 §53⑧)</summary>
      <ul class="plain">${PREMIUM_EXCLUSIONS.map((t) => `<li>${t}</li>`).join('')}</ul>
    </details>
  </section>

  <section class="card">
    <h2>평가방법 선택</h2>
    <div class="checks">
      ${yesNo('navSoloOnly', s.navSoloOnly, '순자산가치 단독평가 대상 (상증령 §54④)')}
      ${yesNo('includeGoodwill', s.includeGoodwill, '영업권을 순자산가액에 가산 (상증령 §55③)')}
    </div>
    <details>
      <summary>순자산가치 단독평가 사유 (상증령 §54④)</summary>
      <ol class="plain">${NAV_SOLO_REASONS.map((t) => `<li>${t}</li>`).join('')}</ol>
      <p class="note">단독평가 사유 중 제1호·제3호에 해당하면 영업권을 가산하지 않습니다(집행기준 참조).</p>
    </details>
  </section>

  <p class="note">적용 법령 규정: <strong>${out('res.ruleLabel')}</strong> · 값은 <code>data/lawParams.json</code>에서 관리합니다.</p>`;
}

function navRow(it, prefix) {
  const s = store.getState();
  const r = s.navRows[it.key] ?? {};
  const fn = it.footnote ? `<sup>*${it.footnote}</sup>` : '';
  return `
  <tr class="${it.contra ? 'contra' : ''}">
    <td class="no">${it.no ?? ''}</td>
    <td class="name">${it.name}${fn}</td>
    <td>${numInput(`navRows.${it.key}.book`, r.book)}</td>
    <td>${numInput(`navRows.${it.key}.reserve`, r.reserve)}</td>
    <td>${numInput(`navRows.${it.key}.adjust`, r.adjust)}</td>
    <td class="n calc">${out(`nav.${it.key}`)}</td>
    <td>${textInput(`navRows.${it.key}.note`, r.note)}</td>
  </tr>`;
}

function renderNav() {
  const head = `
    <tr><th class="no">No</th><th class="name">계정과목</th>
    <th>장부가액(B/S)</th><th>유보액(세무조정)</th><th>가감액(평가차액)</th>
    <th>평가액</th><th>비고</th></tr>`;

  const groupRows = (groups, prefix) =>
    groups.map((g) => `
      <tr class="group"><td colspan="7">${g.group}</td></tr>
      ${g.items.map((it) => navRow(it, prefix)).join('')}`).join('');

  return `
  <section class="card">
    <h2>순자산가치 계산서 <span class="sub">상증령 §54②, §55 · 단위: 원</span></h2>
    <p class="note">자산 평가액 = 장부가액 + 유보액 + 가감액 &nbsp;/&nbsp; 부채 평가액 = 장부가액 <strong>−</strong> 유보액 + 가감액</p>

    <div class="scroll">
    <table class="grid">
      <thead>${head}</thead>
      <tbody>
        <tr class="section"><td colspan="7">자 산</td></tr>
        ${groupRows(ASSET_GROUPS, 'a')}
        <tr class="total"><td></td><td class="name">자산총계</td>
          <td class="n">${out('nav.assetTotal.book')}</td>
          <td class="n">${out('nav.assetTotal.reserve')}</td>
          <td class="n">${out('nav.assetTotal.adjust')}</td>
          <td class="n">${out('nav.assetTotal.value')}</td><td></td></tr>

        <tr class="section"><td colspan="7">부 채</td></tr>
        ${groupRows(LIABILITY_GROUPS, 'l')}
        <tr class="total"><td></td><td class="name">부채총계</td>
          <td class="n">${out('nav.liabilityTotal.book')}</td>
          <td class="n">${out('nav.liabilityTotal.reserve')}</td>
          <td class="n">${out('nav.liabilityTotal.adjust')}</td>
          <td class="n">${out('nav.liabilityTotal.value')}</td><td></td></tr>
      </tbody>
    </table>
    </div>

    <table class="kv mt">
      <tr><th>자본총계 (평가 후 순자산)</th><td class="n">${out('nav.equity')}</td><td class="ref">자산총계 − 부채총계</td></tr>
      <tr><th>영업권 가산액</th><td class="n">${out('nav.goodwill')}</td><td class="ref">상증령 §55③, §59②</td></tr>
      <tr><th>순자산가액</th><td class="n">${out('nav.netAssetAmount')}</td><td class="ref">MAX(자본총계 + 영업권, 0)</td></tr>
      <tr><th>발행주식총수</th><td class="n">${out('nav.shares')}</td><td class="ref">주</td></tr>
      <tr class="hl"><th>★ 1주당 순자산가치</th><td class="n">${out('nav.perShare')}</td><td class="ref">원/주</td></tr>
    </table>

    <div class="footnotes">${NAV_FOOTNOTES.map((t) => `<div>${t}</div>`).join('')}</div>
  </section>`;
}

function renderNi(s) {
  const cols = store.YEAR_TITLES;
  const row = (label, key, cls = '') => `
    <tr class="${cls}">
      <td class="name">${label}</td>
      ${cols.map((_, i) => `<td>${numInput(`niYears.${i}.${key}`, s.niYears[i][key])}</td>`).join('')}
    </tr>`;
  const calcRow = (label, outKey, cls = '') => `
    <tr class="${cls}">
      <td class="name">${label}</td>
      ${cols.map((_, i) => `<td class="n calc">${out(`ni.${i}.${outKey}`)}</td>`).join('')}
    </tr>`;

  return `
  <section class="card">
    <h2>순손익가치 계산서 <span class="sub">상증령 §54①, §56 · 단위: 원</span></h2>
    <div class="scroll">
    <table class="grid ni">
      <thead><tr><th class="name">구분</th>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead>
      <tbody>
        <tr><td class="name">사업연도</td>
          ${cols.map((_, i) => `<td>${textInput(`niYears.${i}.fiscalYear`, s.niYears[i].fiscalYear, '예: 2025')}</td>`).join('')}</tr>

        ${row('① 법인세법상 각사업연도 소득금액', 'income', 'em')}

        <tr class="section"><td colspan="4">② 가산할 금액 (시행령 §56④ 제1호)</td></tr>
        ${NI_ADD_ITEMS.map((it) => row(it.name, it.key)).join('')}
        ${calcRow('가산 소계', 'addTotal', 'subtotal')}

        <tr class="section"><td colspan="4">③ 차감할 금액 (시행령 §56④ 제2호)</td></tr>
        ${NI_SUB_ITEMS.map((it) => row(it.name + (it.footnote ? `<sup>*${it.footnote}</sup>` : ''), it.key)).join('')}
        ${calcRow('차감 소계', 'subTotal', 'subtotal')}

        <tr class="section"><td colspan="4">④ 유상증자·감자 조정 (시행령 §56⑤)</td></tr>
        ${row('유상증자 조정액 (주당납입액 × 증가주식수 × 환원율)', 'capIncrease')}
        ${row('유상감자 조정액 (주당지급액 × 감소주식수 × 환원율)', 'capDecrease')}

        ${calcRow('⑤ 각사업연도 순손익액 = ①+②−③+증자−감자', 'netIncome', 'total')}
        ${row('⑥ 발행주식수 (증자·감자시 환산주식수)', 'shares')}
        ${calcRow('⑦ 1주당 순손익액', 'perShare', 'total')}
      </tbody>
    </table>
    </div>

    <table class="kv mt">
      <tr><th>⑧ 가중치</th><td class="n wide">직전1기 3 : 직전2기 2 : 직전3기 1</td><td class="ref">시행령 §56①</td></tr>
      <tr><th>⑨ 1주당 평가순손익액 (가중평균)</th><td class="n">${out('ni.weighted')}</td><td class="ref">원 단위 반올림</td></tr>
      <tr><th>　 음수 조정 후</th><td class="n">${out('ni.weightedFloored')}</td><td class="ref">MAX(⑨, 0)</td></tr>
      <tr><th>⑩ 순손익가치 환원율</th><td class="n">${out('ni.rate')}</td><td class="ref">시행규칙 §17</td></tr>
      <tr class="hl"><th>★ 1주당 순손익가치 = ⑨ ÷ ⑩</th><td class="n">${out('ni.perShareValue')}</td><td class="ref">원/주</td></tr>
    </table>

    <div class="footnotes">${NI_FOOTNOTES.map((t) => `<div>${t}</div>`).join('')}</div>
  </section>`;
}

function renderGoodwill() {
  const cols = store.YEAR_TITLES;
  return `
  <section class="card">
    <h2>영업권 평가 계산서 <span class="sub">상증령 §55③, §59② · 단위: 원</span></h2>
    <p class="note">순손익가치 시트의 순손익액을 그대로 가져옵니다. 별도 입력은 없습니다.</p>

    <table class="grid">
      <thead><tr><th class="name">구분</th><th>순손익액</th><th>가중치</th><th>가중금액</th></tr></thead>
      <tbody>
        ${cols.map((c, i) => `
          <tr><td class="name">${c}</td>
            <td class="n calc">${out(`gw.${i}.netIncome`)}</td>
            <td class="n">${['1/6', '2/6', '3/6'][i]}</td>
            <td class="n calc">${out(`gw.${i}.weighted`)}</td></tr>`).join('')}
        <tr class="total"><td class="name">가중평균 순손익액</td><td></td><td></td>
          <td class="n">${out('gw.weightedAvg')}</td></tr>
      </tbody>
    </table>

    <table class="kv mt">
      <tr><th>1) 가중평균 순손익액의 50%</th><td class="n">${out('gw.excessBase')}</td><td class="ref"></td></tr>
      <tr><th>2) 자기자본(순자산가액) × 10%</th><td class="n">${out('gw.equityReturn')}</td><td class="ref">영업권 가산 전 자본총계 기준</td></tr>
      <tr><th>3) 초과이익금액</th><td class="n">${out('gw.excessProfit')}</td><td class="ref">MAX(1) − 2), 0)</td></tr>
      <tr><th>4) 영업권 지속연수 / 할인율</th><td class="n">${out('gw.years')}년 / ${out('gw.rate')}</td><td class="ref">집행기준 64-59-1</td></tr>
      <tr><th>5) 연금현가계수</th><td class="n">${out('gw.factor')}</td><td class="ref">Σ 1/(1+r)ⁿ</td></tr>
      <tr class="hl"><th>★ 영업권 평가금액</th><td class="n">${out('gw.value')}</td><td class="ref">초과이익 × 연금현가계수</td></tr>
    </table>

    <div class="footnotes">
      <div>※ 집행기준 64-59-1: 초과이익이 영업권 지속연수(5년) 동안 계속된다는 가정하의 현재가치</div>
      <div>※ 순자산가치 단독평가 대상법인(§54④ 제1호·제3호)은 영업권을 가산하지 않습니다.</div>
    </div>
  </section>`;
}

function renderRe(s) {
  return `
  <section class="card">
    <h2>부동산과다보유법인 판정 <span class="sub">소득세법 §94①제4호다목 · 단위: 원</span></h2>
    <p class="note">토지·건물 등은 <strong>상증세법 평가액</strong> 기준으로 입력하십시오(장부가액이 아님).</p>

    <table class="grid">
      <thead><tr><th class="name">항목</th><th>상증법 평가액</th></tr></thead>
      <tbody>
        ${RE_ITEMS.map((it) => `
          <tr><td class="name">${it.name}</td>
              <td>${numInput(`reItems.${it.key}`, s.reItems[it.key])}</td></tr>`).join('')}
        <tr class="total"><td class="name">부동산등 합계 (A)</td><td class="n">${out('re.total')}</td></tr>
      </tbody>
    </table>

    <table class="kv mt">
      <tr><th>자산총액 (B)</th><td class="n">${out('re.assetTotal')}</td><td class="ref">순자산가치 시트의 자산총계(평가액)</td></tr>
      <tr class="hl"><th>부동산비율 = (A) ÷ (B)</th><td class="n">${out('re.ratio')}</td><td class="ref"></td></tr>
      <tr class="hl"><th>▶ 부동산과다보유법인 해당 여부</th><td class="n wide">${out('re.verdict')}</td><td class="ref">50% 이상시 해당</td></tr>
    </table>
  </section>`;
}

function renderSeverance(s) {
  const rows = s.severanceRows;
  return `
  <section class="card">
    <h2>퇴직급여추계액 명세서 <span class="sub">평가기준일 현재 전 직원 일시 퇴직 가정 · 단위: 원</span></h2>
    <p class="note">
      추계액은 <strong>기준급여 ÷ 90 × 30 × (근속일수 ÷ 365)</strong>로 자동 계산됩니다.
      기준급여 = 최근 3개월 급여 + 연간상여 × 3/12. 직접 입력하면 자동계산 대신 입력값을 씁니다.
    </p>

    <div class="scroll">
    <table class="grid sev">
      <thead><tr>
        <th class="no">No</th><th>사번</th><th>사원명</th><th>입사년월일</th>
        <th>최근3개월급여</th><th>연간상여총액</th><th>기준급여(직접입력)</th><th>추계액(직접입력)</th><th></th>
      </tr></thead>
      <tbody>
        ${rows.length === 0
          ? `<tr><td colspan="9" class="empty">행을 추가하여 직원 명세를 입력하십시오.</td></tr>`
          : rows.map((r, i) => `
            <tr>
              <td class="no">${i + 1}</td>
              <td>${textInput(`severanceRows.${i}.empNo`, r.empNo)}</td>
              <td>${textInput(`severanceRows.${i}.name`, r.name)}</td>
              <td>${dateInput(`severanceRows.${i}.joinDate`, r.joinDate)}</td>
              <td>${numInput(`severanceRows.${i}.recent3m`, r.recent3m)}</td>
              <td>${numInput(`severanceRows.${i}.annualBonus`, r.annualBonus)}</td>
              <td>${numInput(`severanceRows.${i}.baseOverride`, r.baseOverride)}</td>
              <td>${numInput(`severanceRows.${i}.amountOverride`, r.amountOverride)}</td>
              <td><button class="mini danger" data-act="sev-del" data-i="${i}">삭제</button></td>
            </tr>`).join('')}
        <tr class="total"><td colspan="7" class="name">추계액 합계</td>
          <td class="n">${out('sev.total')}</td><td></td></tr>
      </tbody>
    </table>
    </div>

    <div class="row-actions">
      <button data-act="sev-add">+ 행 추가</button>
      <button class="primary" data-act="sev-apply">추계액을 순자산가치에 반영</button>
    </div>
    <p class="note">
      반영을 누르면 순자산가치의 <strong>퇴직급여충당부채</strong> 행에
      유보액 = 장부상 충당부채(차감), 가감액 = 추계액이 입력되어 평가액이 추계액으로 대체됩니다 (시행규칙 §17의2).
    </p>
  </section>`;
}

function renderLaw() {
  return `
  <section class="card">
    <h2>비상장주식 평가 관련 주요 법령</h2>
    <table class="grid">
      <thead><tr><th>법령구분</th><th>조문</th><th class="name">주요 내용</th></tr></thead>
      <tbody>${LAW_REFERENCES.map(([a, b, c]) =>
        `<tr><td>${a}</td><td>${b}</td><td class="name">${c}</td></tr>`).join('')}</tbody>
    </table>
    <p class="note">
      법령이 개정되면 <code>data/lawParams.json</code>의 수치를, 조문 목록은 <code>js/accounts.js</code>의
      <code>LAW_REFERENCES</code>를 수정한 뒤 커밋하면 즉시 반영됩니다.
    </p>
  </section>`;
}

// ── 전체 렌더 ─────────────────────────────────────────────
function renderTab() {
  const s = store.getState();
  const map = {
    result: () => renderResult(s),
    nav: () => renderNav(),
    ni: () => renderNi(s),
    goodwill: () => renderGoodwill(),
    re: () => renderRe(s),
    severance: () => renderSeverance(s),
    law: () => renderLaw(),
  };
  el('content').innerHTML = map[activeTab]();
  refresh();
}

function renderHeader() {
  const s = store.getState();
  el('meta').innerHTML = `
    <div class="field"><label>법인명</label>${textInput('company', s.company, '(주)○○')}</div>
    <div class="field"><label>평가기준일</label>${dateInput('baseDate', s.baseDate)}</div>
    <div class="field"><label>설립일</label>${dateInput('foundDate', s.foundDate)}</div>
    <div class="field"><label>결산월</label>${numInput('fiscalMonth', s.fiscalMonth)}</div>
    <div class="field"><label>발행주식총수 (자기주식 제외)</label>${numInput('shares', s.shares)}</div>
    <div class="field check">${yesNo('isSME', s.isSME, '중소기업 해당')}</div>`;
}

/** 입력값은 그대로 두고 계산 결과만 갱신한다. */
function refresh() {
  const s = store.getState();
  const r = evaluate(s, lawParams);

  const banner = el('warnings');
  if (r.error) {
    banner.className = 'banner error';
    banner.innerHTML = `<strong>계산 불가</strong> ${r.error}`;
    banner.hidden = false;
    el('topPerShare').textContent = '—';
    el('topCompany').textContent = '—';
    return;
  }

  const o = buildOutputs(r);
  for (const node of document.querySelectorAll('[data-out]')) {
    const v = o[node.dataset.out];
    if (v !== undefined) node.textContent = v;
  }

  el('topPerShare').textContent = o['top.perShare'];
  el('topCompany').textContent = o['top.company'];
  el('topRule').textContent = r.rule.label;

  if (r.warnings.length) {
    banner.className = 'banner warn';
    banner.innerHTML = `<strong>확인 필요 ${r.warnings.length}건</strong><ul>${
      r.warnings.map((w) => `<li>${w}</li>`).join('')}</ul>`;
    banner.hidden = false;
  } else {
    banner.hidden = true;
  }
}

// ── 이벤트 ────────────────────────────────────────────────
function onInput(e) {
  const t = e.target;
  const path = t.dataset.path;
  if (!path) return;
  if (t.dataset.type === 'bool') {
    store.setPath(path, t.checked);
    if (path === 'includeGoodwill' || path === 'navSoloOnly') renderTab();
    return;
  }
  const value = t.classList.contains('num')
    ? (t.value.trim() === '' ? (path.includes('Override') ? '' : 0) : parseNum(t.value))
    : t.value;
  store.setPath(path, value);
  refresh();
}

function onBlur(e) {
  const t = e.target;
  if (!t.dataset?.path || !t.classList?.contains('num')) return;
  t.value = toInput(store.getPath(t.dataset.path));
}

function onFocus(e) {
  const t = e.target;
  if (!t.dataset?.path || !t.classList?.contains('num')) return;
  const raw = store.getPath(t.dataset.path);
  t.value = parseNum(raw) === 0 ? '' : String(parseNum(raw));
  t.select();
}

function onClick(e) {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;

  if (act === 'sev-add') { store.addSeveranceRow(); renderTab(); }
  else if (act === 'sev-del') { store.removeSeveranceRow(Number(btn.dataset.i)); renderTab(); }
  else if (act === 'sev-apply') {
    const r = evaluate(store.getState(), lawParams);
    if (r.error) return;
    store.applySeveranceToNav(r.severance.total);
    alert(`퇴직급여추계액 ${won(r.severance.total)}원을 순자산가치에 반영했습니다.`);
    renderTab();
  }
  else if (act === 'save') store.exportJson();
  else if (act === 'open') el('fileInput').click();
  else if (act === 'xlsx') {
    const r = evaluate(store.getState(), lawParams);
    if (r.error) { alert(r.error); return; }
    const s = store.getState();
    const name = (s.company || '비상장주식평가').replace(/[\\/:*?"<>|]/g, '_');
    downloadXlsx(buildWorkbook(s, r), `${name}_${s.baseDate || todayISO()}.xlsx`);
  }
  else if (act === 'print') window.print();
  else if (act === 'reset') {
    if (confirm('입력한 내용을 모두 지우고 새로 시작합니다. 계속하시겠습니까?')) {
      store.resetState(); renderHeader(); renderTab();
    }
  }
}

function onTabClick(e) {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  activeTab = b.dataset.tab;
  for (const t of document.querySelectorAll('[data-tab]')) t.classList.toggle('on', t.dataset.tab === activeTab);
  renderTab();
}

// ── 초기화 ────────────────────────────────────────────────
export async function init() {
  try {
    const res = await fetch('./data/lawParams.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    lawParams = await res.json();
  } catch (e) {
    el('warnings').hidden = false;
    el('warnings').className = 'banner error';
    el('warnings').innerHTML =
      `<strong>법령 파일을 불러오지 못했습니다.</strong> data/lawParams.json 확인 필요 (${e.message}). ` +
      `로컬에서 파일을 직접 열면 브라우저 보안정책으로 차단됩니다 — 웹 서버나 GitHub Pages 주소로 접속하십시오.`;
    return;
  }

  el('tabs').innerHTML = TABS.map(([id, label]) =>
    `<button data-tab="${id}" class="${id === activeTab ? 'on' : ''}">${label}</button>`).join('');
  el('lawVersion').textContent = lawParams.lastUpdated ?? '';

  store.load();
  if (!store.getState().baseDate) store.setPath('baseDate', todayISO());

  renderHeader();
  renderTab();

  document.addEventListener('input', onInput);
  document.addEventListener('focusin', onFocus);
  document.addEventListener('focusout', onBlur);
  document.addEventListener('click', onClick);
  el('tabs').addEventListener('click', onTabClick);
  el('fileInput').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      await store.importJson(f);
      renderHeader();
      renderTab();
    } catch (err) {
      alert(err.message);
    }
    e.target.value = '';
  });
}
