/* ============================================================
   검사성적서 — 입력 · 저장 · 목록 · 상세 · 출력
   ============================================================ */
(function () {
'use strict';
const { $, $$, esc, uid, today, nowStr, num, fmt, icon } = App;
const items = () => App.data.settings.items;
const isNum = it => it.mode !== 'okng';
const P = it => (it && it.pts) || 1;
const ptLabel = (it, p) => (it.ptl && it.ptl[p]) || 'P' + (p + 1);
const itemById = id => items().find(i => i.id === id);
const cells = (r, it) => it.id === 'hc' ? heatCurl(r, it) : (r.vals?.[it.id] || []).slice(0, r.n * P(it));

/* ---------- 가열 전·후 ----------
   가열치수변화: r.raw[항목] = { b: [가열 전], a: [가열 후] } (시료 × 위치 3곳, mm). 변화율(%)은 r.vals 에 저장.
   가열 전 치수는 길이·폭 측정값과 같은 측정이므로 r.vals[to] 의 Point1~3에도 자동으로 넣는다.
   Curl: r.cu = { b: [가열 전], a: [가열 후] } (시료 × End·Side, mm). r.vals.cu1(상온 = 가열 전)·cu2(가열 후)에는 둘 중 절대값이 큰 값을 저장.
   Heat Curl: 저장하지 않고 End·Side 각각의 가열 후 − 가열 전 중 절대값이 큰 값으로 항상 계산.
   r.cu 가 없는 예전 성적서는 저장된 cu1·cu2 값의 차이로 계산 */
const HEAT = { dcl: { t: '길이 Length', nom: 'lenNom', to: 'len', pos: ['AB', 'EF', 'CD'] }, dcw: { t: '폭 Width', nom: 'widNom', to: 'wid', pos: ['AC', 'GH', 'BD'] } };
const HP = 3, CURL = ['cu1', 'cu2'], CPT = ['End', 'Side'], CP = CPT.length;
const AUTO = Object.fromEntries(Object.entries(HEAT).map(([k, h]) => [h.to, k]));   // 자동입력 항목 → 원본(가열 전)이 있는 항목
/* 절대값이 가장 큰 것 (같으면 앞의 것) */
const worst = (l, f = x => x) => l.reduce((m, x) => m == null || Math.abs(f(x)) > Math.abs(f(m)) + 1e-9 ? x : m, null);
/* 시료 1개의 End·Side 가열 전·후 값과 변화량 */
function curlPts(r, s) {
  const at = (k, p) => num(r.cu?.[k]?.[s * CP + p]);
  const ps = CPT.map((_, p) => { const b = at('b', p), a = at('a', p); return { b, a, d: a != null && b != null ? +(a - b).toFixed(6) : null }; });
  return { ps, any: ps.some(x => x.b != null || x.a != null), miss: ps.some(x => x.d == null) };
}
function heatCurl(r, it) {
  const b = r.vals?.cu1 || [], a = r.vals?.cu2 || [];
  return Array.from({ length: r.n }, (_, i) => { const x = num(b[i]), y = num(a[i]), c = curlPts(r, i), d = c.any ? worst(c.ps.map(p => p.d).filter(v => v != null)) : x == null || y == null ? null : y - x; return d == null ? '' : (+d.toFixed(6)).toFixed(it.dec ?? 2).replace(/^-(0\.?0*)$/, '$1'); });
}
/* 시료 1개의 가열 전·후 평균과 변화율. 전·후가 모두 있는 위치만 계산 */
function heatOf(r, id, s) {
  const w = r.raw?.[id], at = (k, p) => num(w?.[k]?.[s * HP + p]);
  const ps = Array.from({ length: HP }, (_, p) => ({ b: at('b', p), a: at('a', p) }));
  const pair = ps.filter(x => x.b > 0 && x.a > 0), nb = ps.filter(x => x.b != null).length, na = ps.filter(x => x.a != null).length;
  const o = { ps, nb, na, any: nb + na > 0, miss: nb + na > 0 && (pair.length < nb || pair.length < na || !pair.length), b: null, a: null, d: null, pct: null };
  if (pair.length) { o.b = SPC.mean(pair.map(x => x.b)); o.a = SPC.mean(pair.map(x => x.a)); o.d = o.a - o.b; o.pct = o.d / o.b * 100; }
  else if (nb) o.b = SPC.mean(ps.filter(x => x.b != null).map(x => x.b));
  return o;
}
const sgn = (v, d) => v == null ? '' : (+v.toFixed(d) > 0 ? '+' : '') + (+v.toFixed(d) || 0).toFixed(d).replace('-', '−');
/* 상세·출력용: 변화율 아래에 붙는 가열 전·후 평균 행 */
function heatRows(r, it) {
  if (RI[it.id]) return riRows(r, it);
  if (it.id === 'hc' || CURL.includes(it.id)) {
    const c = Array.from({ length: r.n }, (_, s) => curlPts(r, s)), k = { cu1: 'b', cu2: 'a', hc: 'd' }[it.id]; if (!c.some(x => x.ps.some(p => p[k] != null))) return [];
    return CPT.map((l, p) => [l, c.map(x => x.ps[p][k] == null ? '' : k === 'd' ? sgn(x.ps[p].d, it.dec ?? 2) : x.ps[p][k].toFixed(it.dec ?? 2).replace('-', '−'))]);
  }
  if (!HEAT[it.id]) return [];
  const h = Array.from({ length: r.n }, (_, s) => heatOf(r, it.id, s)); if (!h.some(x => x.any)) return [];
  return [['가열 전 (mm)', h.map(x => x.b == null ? '' : x.b.toFixed(2))], ['가열 후 (mm)', h.map(x => x.a == null ? '' : x.a.toFixed(2))], ['변화량 (mm)', h.map(x => sgn(x.d, 2))]];
}

/* ---------- 잔류압입률 ----------
   원본 두께(mm)는 r.ri = { t0: [초기], h1: [1시간 후], h24: [24시간 후] } 에 시료별로 저장, 압입률(%)은 r.vals 에 저장.
   압입률 = (초기 두께 − 잔류 두께) ÷ 초기 두께 × 100 */
const RI = { ri1: { k: 'h1', t: '1시간 후' }, ri24: { k: 'h24', t: '24시간 후' } }, RI_KEYS = ['t0', 'h1', 'h24'];
/* over = 잔류 두께가 초기 두께보다 큼 (입력 오류로 보고 계산하지 않음) */
function riOf(r, id, s) {
  const a = num(r.ri?.t0?.[s]), b = num(r.ri?.[RI[id].k]?.[s]), ok = a > 0 && b > 0, over = ok && b > a;
  return { a, b, over, pct: ok && !over ? (a - b) / a * 100 : null };
}
const thkText = x => x == null ? '' : x.toFixed(Math.max(2, (String(x).split('.')[1] || '').length));
function riRows(r, it) {
  const h = Array.from({ length: r.n }, (_, s) => riOf(r, it.id, s)); if (!h.some(x => x.b != null)) return [];
  return [['초기 두께 (mm)', h.map(x => thkText(x.a))], [RI[it.id].t + ' (mm)', h.map(x => thkText(x.b))]];
}
/* 측정 원본 행이 붙는 항목에서 결과값 행의 이름 */
const rateName = (it, u = '') => it.id === 'hc' || CURL.includes(it.id) ? '큰 값' : (RI[it.id] ? '압입률' : '변화율') + u;

/* ---------- 규격 / 판정 ---------- */
/* 마이너스 공차를 허용하지 않는 거래처인지 */
function noMinusFor(it, client) {
  const key = App.MS.clientKey(client); if (!it.noMinus || !key) return false;
  return String(it.noMinus).split(/[,，]/).some(c => c.trim() && App.MS.clientKey(c) === key);
}
/* 여러 성적서를 묶어 분석할 때 쓸 공차(기준값과의 편차): 가장 많이 쓰인 규격 */
function poolTol(sps) {
  const m = new Map(); sps.filter(sp => sp && sp.lsl != null && sp.target != null).forEach(sp => { const lsl = +(sp.lsl - sp.target).toFixed(4), usl = +(sp.usl - sp.target).toFixed(4), k = lsl + '|' + usl; const e = m.get(k) || { lsl, usl, n: 0 }; e.n++; m.set(k, e); });
  const l = [...m.values()].sort((a, b) => b.n - a.n); return l.length ? { ...l[0], mixed: l.length > 1 } : null;
}
function specOf(it, r) {
  if (it.mode === 'okng') return null;
  if (it.mode === 'nom') {
    const nom = num(r[it.nomKey]); if (nom == null) return { lsl: null, usl: null, target: null };
    if (!it.tolKey && it.tolP != null) { const tp = +it.tolP || 0, tm = noMinusFor(it, r.client) ? 0 : +it.tolM || 0; return { lsl: +(nom - tm).toFixed(6), usl: +(nom + tp).toFixed(6), target: nom, tolP: tp, tolM: tm }; }
    const tol = it.tolKey ? num(r[it.tolKey]) : num(it.tol);
    if (tol == null) return { lsl: null, usl: null, target: nom };
    return { lsl: +(nom - tol).toFixed(6), usl: +(nom + tol).toFixed(6), target: nom, tol };
  }
  return { lsl: num(it.lsl), usl: num(it.usl), target: num(it.target), warn: num(it.warn), avgUsl: num(it.avgUsl) };
}
function specText(it, sp) {
  if (it.mode === 'okng') return `${it.ok} 기준`;
  if (!sp) return '참고';
  const d = it.dec ?? 3, f = v => (+v).toFixed(d).replace(/\.?0+$/, m => m.includes('.') ? '' : m);
  if (sp.tolP != null) return `${(+sp.target).toFixed(d)} +${(+sp.tolP).toFixed(2)} / −${(+sp.tolM).toFixed(2)}`;
  if (sp.avgUsl != null) return `평균 ≤ ${f(sp.avgUsl)}${sp.usl != null ? ` · 개별 ≤ ${f(sp.usl)}` : ''}`;
  if (sp.lsl != null && sp.usl != null) {
    const mid = (sp.lsl + sp.usl) / 2, h = (sp.usl - sp.lsl) / 2;
    if (sp.target != null && Math.abs(sp.target - mid) < 1e-9) return `${f(mid)} ± ${f(h)}`;
    if (Math.abs(mid) < 1e-9) return `± ${f(h)}`;
    return `${f(sp.lsl)} ~ ${f(sp.usl)}`;
  }
  if (sp.usl != null) return it.abs ? `|x| ≤ ${f(sp.usl)}` : `≤ ${f(sp.usl)}`;
  if (sp.lsl != null) return `≥ ${f(sp.lsl)}`;
  return '참고값';
}
const warnText = (it, sp) => sp && sp.warn != null ? `내부 ${it.warnAbs ? '±' : ''}${sp.warn} 초과 주의` : '';
function judgeVal(it, v, sp) {
  if (v == null || v === '') return null;
  if (it.mode === 'okng') return v === it.ng ? false : (v === it.ok ? true : null);
  let x = num(v); if (x == null || !sp) return null; if (it.abs) x = Math.abs(x);
  if (sp.lsl != null && x < sp.lsl - 1e-12) return false;
  if (sp.usl != null && x > sp.usl + 1e-12) return false;
  return (sp.lsl == null && sp.usl == null) ? null : true;
}
/* 주의: 규격(USL)은 만족하지만 내부규격(warn)을 넘은 값. 판정은 합격 */
const isWarn = (it, v, sp) => { if (!sp || sp.warn == null || judgeVal(it, v, sp) === false) return false; let x = num(v); if (x == null) return false; if (it.abs || it.warnAbs) x = Math.abs(x); return x > sp.warn + 1e-12; };
const judgeText = (it, v, sp) => { const j = judgeVal(it, v, sp); return j === false ? 'NG' : isWarn(it, v, sp) ? '주의' : j === true ? 'OK' : ''; };
/* 시료 평균 기준(avgUsl)을 넘었는지. 화면에 보이는 자릿수로 반올림한 평균으로 판정 */
const avgNg = (r, it, sp) => { if (!sp || sp.avgUsl == null) return false; const v = numVals(r, it.id); return v.length > 0 && +SPC.mean(v).toFixed(it.dec ?? 3) > sp.avgUsl + 1e-12; };
/* 항목 전체의 불합격 여부: 개별값 또는 시료 평균 */
const itemNg = (r, it, sp = specOf(it, r)) => cells(r, it).some(v => judgeVal(it, v, sp) === false) || avgNg(r, it, sp);
const hasSpec = sp => !!sp && (sp.lsl != null || sp.usl != null || sp.avgUsl != null);
const JPILL = { NG: '<span class="pill ng">NG</span>', '주의': '<span class="pill warn">주의</span>', OK: '<span class="pill ok">OK</span>' };
const cautionIds = r => items().filter(it => { const sp = specOf(it, r); return cells(r, it).some(v => isWarn(it, v, sp)); }).map(it => it.id);
/* 내부자료 항목(internal)은 성적서마다 「성적서 공개」를 켜야 출력물과 종합 판정에 포함. 끄면 앱 안에서만 '내부 NG'로 표시 */
const isPrivate = (r, it) => !!it.internal && !r.pub?.[it.id];
const internalNg = r => items().filter(it => { return isPrivate(r, it) && itemNg(r, it); }).map(it => it.id);
const privTag = (r, it) => !it.internal ? '' : isPrivate(r, it) ? '<span class="pill gray">내부자료 · 성적서 미표기</span>' : '<span class="pill blue">성적서 공개</span>';
function judgeReport(r) {
  const ng = []; let any = false;
  items().filter(it => !isPrivate(r, it)).forEach(it => { const sp = specOf(it, r); cells(r, it).forEach(v => { const j = judgeVal(it, v, sp); if (j !== null) any = true; if (j === false && !ng.includes(it.id)) ng.push(it.id); }); if (sp?.avgUsl != null && numVals(r, it.id).length) any = true; if (avgNg(r, it, sp) && !ng.includes(it.id)) ng.push(it.id); });
  return { result: !any ? null : (ng.length ? 'fail' : 'pass'), ngItems: ng };
}
/* 저장된 종합 판정을 현재 규격으로 갱신. 바뀌었으면 true */
function applyJudge(r) { const j = judgeReport(r); if ((j.result || null) === (r.result || null) && String(j.ngItems) === String(r.ngItems || [])) return false; Object.assign(r, j); return true; }
const numVals = (r, id) => { const it = itemById(id); return it ? cells(r, it).map(num).filter(v => v != null).map(v => it.abs ? Math.abs(v) : v) : []; };
/* 시료별 평균 (다점 측정 항목) */
const sampleMeans = (r, it) => Array.from({ length: r.n }, (_, s) => { const v = cells(r, it).slice(s * P(it), s * P(it) + P(it)).map(num).filter(x => x != null); return v.length ? SPC.mean(v) : null; });
const specStr = r => { const p = []; if (r.thk) p.push(r.thk + 'T' + (r.topT ? '/' + r.topT : '')); if (r.widNom) p.push(r.widNom); if (r.lenNom) p.push(r.lenNom); return p.join(' × '); };
const resultPill = r => r.status !== 'done' ? '<span class="pill gray">작성중</span>' : donePill(r) + (internalNg(r).length ? ' <span class="pill warn">내부 NG</span>' : '');
const donePill = r => r.result === 'pass' ? '<span class="pill ok">● 합격</span>' + (cautionIds(r).length ? ' <span class="pill warn">주의</span>' : '') : r.result === 'fail' ? '<span class="pill ng">● 불합격</span>' : '<span class="pill gray">판정없음</span>';
function nextNo(date) {
  const d = (date || today()).replace(/-/g, '').slice(2);
  const same = App.data.reports.filter(r => r.no && r.no.startsWith('KDF-IR-' + d)).length;
  return `KDF-IR-${d}-${String(same + 1).padStart(2, '0')}`;
}
const autoTol = (nom, dim) => Math.round(Math.min(nom * (dim === 'l' ? 0.0015 : 0.001), dim === 'l' ? 0.5 : 0.4) * 100) / 100;   // KDF: 길이 ≤0.15%(최대 0.5mm), 폭 ≤0.10%(최대 0.4mm)
const reportsSorted = () => [...App.data.reports].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
App.Insp = { exportXlsx: (...a) => exportXlsx(...a), printReports: (...a) => printReports(...a), cells, P, ptLabel, sampleMeans, specOf, specText, judgeVal, judgeText, isWarn, cautionIds, internalNg, isPrivate, poolTol, judgeReport, applyJudge, numVals, specStr, resultPill, reportsSorted, items };

/* ============================================================
   입력 화면
   ============================================================ */
let R = null;          // 편집 중 성적서
function blank() {
  const last = JSON.parse(localStorage.getItem('kdf_last_insp') || '{}');
  return { id: uid(), no: '', status: 'draft', date: today(), shift: '주간', client: last.client || '', product: '', ptn: '', lot: '', machine: App.splitMachine(last.machine) ? last.machine : '', prodMgr: '', emboss: '', msId: '',
    thk: '', topT: '', widNom: '', widTol: '', lenNom: '', lenTol: '', n: 5, vals: {}, photos: [], inspector: last.inspector || '', reviewer: '', approver: '', remark: '', rev: 0 };
}
function datalist(id, key) { const set = [...new Set(App.data.reports.map(r => r[key]).filter(Boolean))].slice(0, 80); return `<datalist id="${id}">${set.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`; }

function renderForm(view, params) {
  const [mode, id] = params;
  if (mode === 'edit' && id) { const src = App.data.reports.find(r => r.id === id); if (!src) { App.go('#/reports'); return; } R = JSON.parse(JSON.stringify(src)); }
  else if (mode === 'copy' && id) { const src = App.data.reports.find(r => r.id === id); R = blank(); if (src) Object.assign(R, { client: src.client, product: src.product, ptn: src.ptn, machine: src.machine, prodMgr: src.prodMgr, emboss: src.emboss, msId: src.msId, thk: src.thk, topT: src.topT, widNom: src.widNom, widTol: src.widTol, lenNom: src.lenNom, lenTol: src.lenTol, n: src.n }); }
  else R = blank();
  const editing = mode === 'edit';
  App.setHeader(editing ? '검사성적서 수정' : '새 검사성적서', editing ? R.no : '측정값을 입력하면 자동 판정됩니다',
    `<button class="btn" id="b-prev">${icon('print')}<span class="lbl">미리보기·인쇄</span></button>`);
  const f = (k, label, extra = '', type = 'text') => `<div class="field ${extra.includes('must') ? 'must' : ''}"><label>${label}</label><input data-k="${k}" type="${type}" value="${esc(R[k])}" ${extra.replace('must', '')}></div>`;
  const msOpts = App.data.masters.filter(m => !m.disposed && !m.replDate || m.id === R.msId).sort((a, b) => (a.code || '').localeCompare(b.code || '')).map(m => `<option value="${m.id}" ${R.msId === m.id ? 'selected' : ''}>${esc(App.MS.label(m))}${m.client ? ' · ' + esc(m.client) : ''}</option>`).join('');
  view.innerHTML = `
  ${editing && R.status === 'done' ? `<div class="banner warn">${icon('info')}<div>완료된 성적서를 수정하고 있습니다. 저장하면 개정 번호(Rev.${(R.rev || 0) + 1})가 올라가고 수정 일시가 기록됩니다.</div></div>` : ''}
  <div class="card"><div class="card-h"><h3>기본 정보</h3><span class="hint">${R.no ? esc(R.no) : '성적서 번호는 저장 시 자동 부여'}</span></div><div class="card-b">
    <div class="fgrid">
      ${f('date', '검사일 <span class="req">*</span>', '', 'date')}
      <div class="field"><label>주간 / 야간</label><select data-k="shift"><option ${R.shift === '주간' ? 'selected' : ''}>주간</option><option ${R.shift === '야간' ? 'selected' : ''}>야간</option></select></div>
      ${f('client', '거래처', 'list="dl-client" placeholder="예) SHAW"')}
      ${f('product', '제품명', 'list="dl-product" placeholder="예) Bevel LVT"')}
      ${f('ptn', 'PTN No.', 'list="dl-ptn" placeholder="AW-"')}
      ${f('lot', 'PO / LOT No.', 'placeholder="PO-"')}
      <div class="field"><label>공장명</label><select id="m-plant"><option value="">선택</option>${Object.keys(App.PLANTS).map(p => `<option>${p}</option>`).join('')}</select></div>
      <div class="field"><label>호기</label><select id="m-no"></select><input type="hidden" data-k="machine" value="${esc(R.machine)}"><div class="help" id="m-old"></div></div>
      ${f('prodMgr', '생산담당자', 'list="dl-prod" placeholder="생산 담당 성명"')}
      ${f('emboss', '엠보', 'placeholder="예) 세미와일드"')}
      <div class="field fspan2"><label>마스터 샘플 연결</label><select data-k="msId"><option value="">선택 안 함</option>${msOpts}</select></div>
    </div>
    <div id="ms-sug"></div>
    ${datalist('dl-client', 'client')}${datalist('dl-product', 'product')}${datalist('dl-ptn', 'ptn')}${datalist('dl-prod', 'prodMgr')}
  </div></div>

  <div class="card"><div class="card-h"><h3>제품 규격</h3><span class="hint" id="spec-str"></span></div><div class="card-b">
    <div class="fgrid">
      ${f('thk', '두께 T (mm)', 'step="0.01" inputmode="decimal" placeholder="2.5"', 'number')}
      ${f('topT', '상지(투명) mm', 'step="0.01" inputmode="decimal" placeholder="0.50"', 'number')}
      ${f('widNom', '폭 기준 (mm)', 'step="0.01" inputmode="decimal" placeholder="177.8"', 'number')}
      ${f('widTol', '폭 공차 ± (자동)', 'step="0.01" inputmode="decimal"', 'number')}
      ${f('lenNom', '길이 기준 (mm)', 'step="0.01" inputmode="decimal" placeholder="1219.2"', 'number')}
      ${f('lenTol', '길이 공차 ± (자동)', 'step="0.01" inputmode="decimal"', 'number')}
    </div>
    <div class="help muted" style="font-size:11.5px;margin-top:8px">KDF 기준: 두께 +0.13/−0.10mm, 마모층(상지) ±0.02mm(HMTX·홈디포는 마이너스 불가, +0.02/−0.00). 길이 공차는 기준의 0.15%(최대 0.5mm), 폭은 0.10%(최대 0.4mm)로 자동 계산되며 직접 수정할 수 있습니다.</div>
  </div></div>

  <div class="card"><div class="card-h"><h3>측정값</h3><span class="hint">노란 칸에 입력 · Enter 아래 칸 · Tab 옆 칸 · <span class="auto-t">파란 칸</span>은 가열 전 값이 자동 입력되는 칸 · 가열치수변화, Curl, 잔류압입률은 칸을 누르면 측정값 입력창이 열립니다</span><div class="sp"></div>
      <span style="font-size:12px;color:var(--t2);font-weight:650">시료 수</span>
      <select class="inp" id="n-sel" style="width:auto;padding:6px 10px">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => `<option ${i === R.n ? 'selected' : ''}>${i}</option>`).join('')}</select></div>
    <div class="card-b" style="padding:12px"><div class="sheet-wrap"><table class="sheet" id="sheet"></table></div></div></div>

  <div class="card"><div class="card-h"><h3>제품 사진</h3><span class="hint">자동 압축 저장 (긴 변 1600px · 약 0.2~0.4MB)</span></div><div class="card-b">
    <div class="photos" id="photos"></div><input type="file" id="ph-in" accept="image/*" multiple hidden></div></div>

  <div class="card"><div class="card-h"><h3>결재 · 비고</h3></div><div class="card-b">
    <div class="fgrid">
      <div class="field must"><label>검사자(작성) <span class="req">*</span> — 필수</label><input data-k="inspector" value="${esc(R.inspector)}" placeholder="성명을 입력해야 완료할 수 있습니다"></div>
      ${f('reviewer', '검토자')}${f('approver', '승인자')}
      <div class="field" style="grid-column:1/-1"><label>특이사항 / 조치내용</label><textarea data-k="remark">${esc(R.remark)}</textarea></div>
    </div></div></div>

  <div class="card actbar" style="position:sticky;bottom:12px;z-index:20;border-color:#d5ddeb;box-shadow:0 12px 40px rgba(16,30,54,.15)"><div class="card-b" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px 16px">
    <span id="live-verdict"></span><span class="muted" id="live-ng" style="font-size:12px"></span><div style="flex:1"></div>
    ${editing ? `<button class="btn ghost" onclick="history.back()">취소</button>` : ''}
    <button class="btn" id="b-draft">${icon('save')} 임시저장</button>
    <button class="btn grad" id="b-done">✓ 검사 완료</button>
  </div></div>`;

  // 바인딩
  $$('[data-k]', view).forEach(el => el.addEventListener('input', () => {
    const k = el.dataset.k; R[k] = el.value;
    if ((k === 'widNom' || k === 'lenNom')) { const t = k === 'widNom' ? 'widTol' : 'lenTol'; const nom = num(el.value); const tEl = $(`[data-k="${t}"]`, view);
      if (nom && (!tEl.value || tEl.dataset.auto)) { tEl.value = autoTol(nom, k === 'lenNom' ? 'l' : 'w'); tEl.dataset.auto = 1; R[t] = tEl.value; } }
    if (k === 'widTol' || k === 'lenTol') delete el.dataset.auto;
    if (['client', 'thk', 'topT', 'widNom', 'widTol', 'lenNom', 'lenTol'].includes(k)) { buildSheet(); }
    updSpec();
    if (['client', 'product', 'ptn', 'lot', 'msId'].includes(k)) { clearTimeout(view._msT); view._msT = setTimeout(drawSug, 350); }
  }));
  bindMachine(view);
  /* 거래처·제품명·PTN을 입력하면 마스터 샘플 자동 추천 */
  function drawSug() {
    const box = $('#ms-sug', view); if (!box || !App.MS || !App.MS.match) return;
    const ms = App.data.masters.find(m => m.id === R.msId);
    if (ms) { const c = App.MS.check(R, ms); box.innerHTML = App.MS.cardHTML(ms, { badge: '<span class="pill ok">연결됨</span>', warn: c.warn }); App.MS.fillPhotos(box); return; }
    const x = (R.product || R.ptn) ? App.MS.match(R, 2) : [];
    box.innerHTML = x.length ? `<div class="ms-sug-h">💡 일치하는 마스터 샘플이 있습니다</div>` + x.map(c => App.MS.cardHTML(c.m, { sug: true, why: c.why, warn: c.warn, members: c.members, btns: `<button class="btn sm pri" data-sug="${c.m.id}">연결</button>` })).join('') : '';
    App.MS.fillPhotos(box);
  }
  $('#ms-sug', view).onclick = e => { const b = e.target.closest('[data-sug]'); if (!b) return; e.preventDefault(); R.msId = b.dataset.sug; const sel = $('[data-k="msId"]', view); if (![...sel.options].some(o => o.value === R.msId)) { const m = App.data.masters.find(x => x.id === R.msId); sel.insertAdjacentHTML('beforeend', `<option value="${m.id}">${esc(App.MS.label(m))}</option>`); } sel.value = R.msId; drawSug(); };
  $('[data-k="msId"]', view).addEventListener('change', () => { R.msId = $('[data-k="msId"]', view).value; drawSug(); });
  setTimeout(drawSug, 0);
  $('#n-sel').onchange = e => { R.n = +e.target.value; buildSheet(); };
  $('#b-draft').onclick = () => save(false);
  $('#b-done').onclick = () => save(true);
  $('#b-prev').onclick = () => { collect(); printReports([{ ...R, ...judgeReport(R), no: R.no || '(미저장)' }]); };
  App.printHook = () => { collect(); return reportDoc({ ...R, ...judgeReport(R), no: R.no || '(미저장)' }); };
  $('#ph-in').onchange = async e => { await addPhotos([...e.target.files]); e.target.value = ''; };
  buildSheet(); renderPhotos(); updSpec();
}
function updSpec() { const el = $('#spec-str'); if (el) el.textContent = specStr(R) ? 'SPEC  ' + specStr(R) : ''; }
/* 공장명을 고르면 그 공장의 호기만 나온다. 예전 이름으로 저장된 성적서는 새로 고르기 전까지 그 이름을 유지한다 */
function bindMachine(view) {
  const plant = $('#m-plant', view), no = $('#m-no', view), val = $('[data-k="machine"]', view), help = $('#m-old', view);
  const cur = App.splitMachine(val.value), old = cur ? '' : val.value;
  const fill = sel => {
    const list = App.PLANTS[plant.value] || [];
    no.disabled = !list.length;
    no.innerHTML = `<option value="">${list.length ? '선택' : '공장명 먼저 선택'}</option>` + list.map(m => `<option>${m}</option>`).join('');
    no.value = sel;
    help.textContent = old && !plant.value ? `기존 입력: ${old}` : '';
  };
  const set = () => { R.machine = val.value = plant.value ? App.joinMachine(plant.value, no.value) : old; };
  plant.value = cur ? cur.plant : '';
  fill(cur ? cur.no : '');
  plant.onchange = () => { const list = App.PLANTS[plant.value] || []; fill(list.length === 1 ? list[0] : ''); set(); };
  no.onchange = set;
}
function collect() { $$('#view [data-k]').forEach(el => { R[el.dataset.k] = el.value; }); }

function buildSheet() {
  const tbl = $('#sheet'); if (!tbl) return;
  const n = R.n; let grp = null;
  let h = `<thead><tr><th class="lab">항목 / 규격</th>${Array.from({ length: n }, (_, i) => `<th>Sample ${i + 1}</th>`).join('')}<th>X̄ · 판정</th></tr></thead><tbody>`;
  items().forEach(it => {
    if (it.id === 'cu2' && itemById('hc')) return;   // 가열 후 Curl은 Heat Curl 칸의 입력창에서 입력
    if (it.grp !== grp) { grp = it.grp; h += `<tr class="grp"><td class="lab" style="background:#eef2f9">${esc(grp)}</td><td colspan="${n + 1}"></td></tr>`; }
    const sp = specOf(it, R); const vals = R.vals[it.id] || []; const pp = P(it);
    for (let p = 0; p < pp; p++) {
      h += `<tr data-it="${it.id}" data-p="${p}"><td class="lab">${p === 0 ? `<b>${esc(it.name)}</b><small>${esc(specText(it, sp))} ${it.unit ? esc(it.unit) : ''}</small>${warnText(it, sp) ? `<small class="warn-t" style="display:block">${esc(warnText(it, sp))}</small>` : ''}${AUTO[it.id] || it.id === 'cu1' ? '<small class="auto-t">자동입력 (가열 전 값)</small>' : ''}${it.internal ? `<label class="pub"><input type="checkbox" data-pub="${it.id}" ${R.pub?.[it.id] ? 'checked' : ''}>성적서 공개</label><small class="pub-t"></small>` : ''}` : ''}${pp > 1 ? `<small style="display:block;color:var(--blue);font-weight:700">${esc(ptLabel(it, p))}</small>` : ''}</td>`;
      for (let i = 0; i < n; i++) {
        const idx = i * pp + p, v = vals[idx] ?? '';
        if (HEAT[it.id]) h += `<td class="in heat"><button type="button" data-heat="${i}" data-i="${idx}" value="${esc(v)}">${heatCell(it, i, v)}</button></td>`;
        else if (RI[it.id]) h += `<td class="in heat"><button type="button" data-heat="${i}" data-i="${idx}" value="${esc(v)}">${riCell(it, i, v)}</button></td>`;
        else if (it.id === 'hc' || it.id === 'cu1') h += `<td class="in heat"><button type="button" data-heat="${i}" data-i="${idx}"></button></td>`;
        else if (it.mode === 'okng') h += `<td class="in"><select data-i="${idx}"><option value=""></option><option ${v === it.ok ? 'selected' : ''}>${esc(it.ok)}</option><option ${v === it.ng ? 'selected' : ''}>${esc(it.ng)}</option></select></td>`;
        else h += `<td class="in"><input type="number" step="any" inputmode="decimal" data-i="${idx}" value="${esc(v)}"></td>`;
      }
      h += p === 0 ? `<td class="res" data-res rowspan="${pp}"></td></tr>` : '</tr>';
    }
  });
  tbl.innerHTML = h + '</tbody>';
  items().forEach(it => judgeRow(it.id)); drawHeatCurl(); Object.keys(HEAT).forEach(drawAuto);
  $$('[data-pub]', tbl).forEach(c => {
    const show = () => { c.closest('td').querySelector('.pub-t').textContent = c.checked ? '성적서에 표기됨' : '내부자료 · 표기 안 됨'; };
    c.onchange = () => { R.pub = { ...R.pub, [c.dataset.pub]: c.checked }; show(); live(); }; show(); });
  tbl.oninput = tbl.onchange = e => { const tr = e.target.closest('tr[data-it]'); if (!tr || e.target.dataset.i == null) return; const id = tr.dataset.it, i = +e.target.dataset.i;
    (R.vals[id] = R.vals[id] || [])[i] = e.target.value; judgeRow(id); if (AUTO[id]) drawAuto(AUTO[id]); live(); };
  tbl.onclick = e => { const b = e.target.closest('[data-heat]'); if (!b) return; const id = b.closest('tr').dataset.it; (RI[id] ? openRi : openHeat)(id, +b.dataset.heat, e.detail === 0); };
  live();
}
const heatCell = (it, s, v) => { const h = heatOf(R, it.id, s); return v !== '' && v != null ? `${esc(v)}<small>${h.d != null ? sgn(h.d, 2) + ' mm' : '결과값만 있음'}</small>` : h.any ? `<em>${h.nb ? '가열 후 대기' : '가열 전 없음'}</em>` : '<em>전·후 입력</em>'; };
const riCell = (it, s, v) => { const h = riOf(R, it.id, s); return v !== '' && v != null ? `${esc(v)}<small>${h.pct != null ? `${thkText(h.a)} → ${thkText(h.b)}` : '결과값만 있음'}</small>` : h.over ? '<em>두께 확인</em>' : h.b != null ? '<em>초기 두께 없음</em>' : h.a != null ? `<em>${RI[it.id].t} 대기</em>` : '<em>측정값 입력</em>'; };
/* 시료 1개의 Curl 상태: 전·후 값, 변화량, 규격을 벗어난 항목 이름 */
function curlOf(s) {
  const b = R.vals.cu1?.[s] ?? '', a = R.vals.cu2?.[s] ?? '', hc = itemById('hc'), d = cells(R, hc)[s];
  const ng = [['cu2', a], ['hc', d]].filter(([k, v]) => itemById(k) && judgeVal(itemById(k), v, specOf(itemById(k), R)) === false).map(([k]) => k);
  return { b, a, d, ng };
}
/* 가열 전 값 → 길이·폭 자동입력. 비어 있거나 직전 가열 전 값과 같던 칸만 바꾸고, 직접 입력한 다른 값은 그대로 둔다 */
const same = (x, y) => num(x) != null && num(x) === num(y);
const autoItem = id => { const it = itemById(HEAT[id].to); return it && P(it) === HP ? it : null; };
function putAuto(id, ix, v) {
  const it = autoItem(id); if (!it) return; const l = R.vals[it.id] = R.vals[it.id] || []; for (let i = 0; i < R.n * HP; i++) l[i] = l[i] ?? '';
  l[ix] = v; const el = $(`#sheet tr[data-it="${it.id}"] [data-i="${ix}"]`); if (el) el.value = v;
}
/* 시료 1개에서 가열 전 값과 길이·폭 칸의 값이 다른 위치 */
const autoDiff = (id, s) => !autoItem(id) ? [] : Array.from({ length: HP }, (_, p) => s * HP + p).filter(ix => num(R.raw?.[id]?.b?.[ix]) != null && !same(R.raw[id].b[ix], R.vals[HEAT[id].to]?.[ix]));
/* 자동입력 표시: 빈 칸은 파란 바탕, 가열 전 값이 들어간 칸은 「자동」 표시. 직접 입력한 칸은 일반 칸으로 보인다 */
function drawAuto(id) {
  const it = autoItem(id); if (!it) return;
  $$(`#sheet tr[data-it="${it.id}"] [data-i]`).forEach(el => { const on = same(el.value, R.raw?.[id]?.b?.[+el.dataset.i]); el.placeholder = '자동입력';
    el.parentElement.classList.toggle('auto', on || el.value === ''); el.parentElement.classList.toggle('auto-on', on); });
}
/* 상온 Curl 칸(가열 전 값)과 Heat Curl 칸을 함께 그림.
   Heat Curl 칸: 변화량을 크게, 전 → 후 값을 작게. 가열 후 값이 규격을 벗어나도 NG로 표시 */
function drawHeatCurl() {
  $$('#sheet tr[data-it="cu1"] [data-heat]').forEach(b => { const s = +b.dataset.heat, v = R.vals.cu1?.[s] ?? '', c = curlPts(R, s); b.value = v; b.parentElement.classList.toggle('auto', v === '' || c.any); b.parentElement.classList.toggle('auto-on', v !== '' && c.any);
    b.innerHTML = v === '' ? '<em>자동입력</em>' : `${esc(v)}${c.any ? `<small>${CPT.map((l, p) => `${l} ${c.ps[p].b ?? '—'}`).join(' · ')}</small>` : ''}`; });
  if (itemById('cu1')) judgeRow('cu1');
  const btns = $$('#sheet tr[data-it="hc"] [data-heat]'); if (!btns.length) return; const cs = btns.map(b => curlOf(+b.dataset.heat));
  btns.forEach((b, i) => { b.value = cs[i].d; });
  judgeRow('hc');
  btns.forEach((b, i) => { const c = cs[i], td = b.parentElement;
    b.innerHTML = c.d !== '' ? `${esc(c.d)}<small>${curlFrom(i) || `${esc(c.b)} → ${esc(c.a)}`}</small>` : c.b !== '' ? `<em>가열 후 대기</em><small>전 ${esc(c.b)}</small>` : c.a !== '' ? `<em>가열 전 없음</em><small>후 ${esc(c.a)}</small>` : '<em>전·후 입력</em>';
    if (c.ng.length) { td.classList.remove('ok'); td.classList.add('ng'); } });
  const res = $('#sheet tr[data-it="hc"] [data-res]'), v = numVals(R, 'hc');
  if (cs.some(c => c.ng.length)) res.innerHTML = `${v.length ? `<b class="mono">${fmt(SPC.mean(v), itemById('hc').dec ?? 2)}</b><br>` : ''}${JPILL.NG}`;
}
/* Heat Curl 결과가 나온 위치와 전 → 후 값 */
function curlFrom(s) { const c = curlPts(R, s), w = worst(c.ps.map((x, p) => ({ ...x, p })).filter(x => x.d != null), x => x.d); return w ? `${CPT[w.p]} ${w.b} → ${w.a}` : ''; }
/* 입력창 위쪽의 시료 평균과 판정. list = [{ id, label, ng }] */
const DONE_BTN = '<button class="btn pri" data-close data-enter>입력 완료 <kbd>Ctrl+Enter</kbd></button>';
function avgBox(box, list) {
  box.innerHTML = list.map(({ id, label, ng }) => { const it = itemById(id), sp = specOf(it, R), v = numVals(R, id), over = avgNg(R, it, sp), bad = ng || itemNg(R, it, sp);
    return `<div><span class="muted">${esc(label)} 평균${v.length ? ` (시료 ${v.length}개)` : ''}</span><b class="mono">${v.length ? `${fmt(SPC.mean(v), it.dec ?? 3)}${it.unit === '%' ? '%' : ' ' + esc(it.unit || '')}` : '—'}</b>${!v.length ? '' : !hasSpec(sp) ? '<span class="muted">참고값</span>' : JPILL[bad ? 'NG' : v.some(x => isWarn(it, x, sp)) ? '주의' : 'OK']}${over ? '<span class="ng-t">평균 초과</span>' : bad && sp.avgUsl != null ? '<span class="ng-t">개별값 초과</span>' : ''}</div>`; }).join('');
}
/* 잔류압입률 입력창: 시료마다 초기·1시간 후·24시간 후 두께를 넣으면 압입률과 평균을 계산해 입력표에 바로 반영 */
function openRi(id, s0, byKey) {
  const ids = Object.keys(RI).filter(itemById), last = ids[ids.length - 1], T = { t0: '초기 두께', h1: RI.ri1.t, h24: RI.ri24.t };
  const keys = RI_KEYS.filter(k => k === 't0' || ids.some(i => RI[i].k === k));
  const keep = {};   // 측정값 없이 결과값(%)만 있던 시료: 두께를 넣기 전까지 그대로 둠
  ids.forEach(k => { keep[k] = Array.from({ length: R.n }, (_, s) => riOf(R, k, s).b != null ? '' : R.vals[k]?.[s] ?? ''); });
  const m = App.modal({ title: '잔류압입률 입력', wide: true, body: `<div class="heat-help">압입률(%) = (초기 두께 − 잔류 두께) ÷ 초기 두께 × 100<br>${ids.map(k => { const it = itemById(k), sp = specOf(it, R); return `${esc(it.name)} <b style="white-space:nowrap">${esc(specText(it, sp))}${hasSpec(sp) ? ' ' + esc(it.unit || '') : ''}</b>`; }).join(' &nbsp;|&nbsp; ')}</div><div class="heat-avg"></div><div class="heat-list">${Array.from({ length: R.n }, (_, i) => `<div class="heat-s" data-s="${i}"><div class="heat-sh"><b>Sample ${i + 1}</b><div class="heat-res"></div><button type="button" class="btn sm ghost" data-clr="${i}">비우기</button></div>
      <div class="heat-c c${keys.length}">${keys.map(k => `<label>${T[k]} (mm)<input type="number" step="any" min="0" inputmode="decimal" data-k2="${k}" data-ix="${i}" aria-label="Sample ${i + 1} ${T[k]}" value="${esc(R.ri?.[k]?.[i] ?? '')}"></label>`).join('')}</div><div class="heat-warn"></div></div>`).join('')}</div>`,
    foot: `<span class="muted" style="flex:1;font-size:12px;min-width:180px">초기 두께만 먼저 넣고 임시저장한 뒤 이어서 입력할 수 있습니다. · Enter 아래 칸, Tab 옆 칸</span>${DONE_BTN}`,
    onClose: () => { const b = byKey && $(`#sheet tr[data-it="${last}"] [data-heat="${R.n - 1}"]`); if (b) App.keyNav.down(b); } });   // 한 창에서 전체 시료를 넣으므로 마지막 시료의 다음 칸으로
  const q = s => m.el.querySelector(s);
  const result = s => {
    const box = q(`[data-s="${s}"]`), hs = ids.map(k => ({ k, it: itemById(k), v: R.vals[k]?.[s] ?? '', h: riOf(R, k, s) }));
    box.querySelector('.heat-res').innerHTML = hs.map(({ k, it, v }) => `<span class="ri-r"><span class="muted">${k === 'ri1' ? '1hr' : '24hr'}</span> <b class="mono">${v === '' ? '—' : esc(v) + '%'}</b> ${JPILL[judgeText(it, v, specOf(it, R))] || ''}</span>`).join('');
    box.querySelector('.heat-warn').textContent = hs.some(x => x.h.over) ? '잔류 두께가 초기 두께보다 커서 계산하지 않았습니다. 입력한 숫자를 확인해 주세요.' : hs.some(x => x.h.pct > 30) ? '압입률이 30%를 넘습니다. 입력한 숫자를 확인해 주세요.' : hs.some(x => x.h.b != null && x.h.a == null) ? '초기 두께를 넣으면 계산됩니다.' : '';
    avgBox(q('.heat-avg'), ids.map(k => ({ id: k, label: k === 'ri1' ? '1hr' : '24hr' })));
  };
  const sync = s => {
    ids.forEach(k => { const it = itemById(k), h = riOf(R, k, s), vals = R.vals[k] = R.vals[k] || []; for (let i = 0; i < R.n; i++) vals[i] = vals[i] ?? '';
      vals[s] = h.pct != null ? h.pct.toFixed(it.dec ?? 2) : h.b != null ? '' : keep[k][s];
      const btn = $(`#sheet tr[data-it="${k}"] [data-heat="${s}"]`); if (btn) { btn.value = vals[s]; btn.innerHTML = riCell(it, s, vals[s]); }
      judgeRow(k); });
    result(s); live();
  };
  const set = (k, s, v) => { const w = R.ri = R.ri || {}; RI_KEYS.forEach(x => { w[x] = w[x] || []; for (let i = 0; i < R.n; i++) w[x][i] = w[x][i] ?? ''; }); w[k][s] = v; };
  m.el.addEventListener('input', e => { const k = e.target.dataset.k2; if (!k) return; const s = +e.target.dataset.ix; set(k, s, e.target.value); sync(s); });
  m.el.addEventListener('click', e => { const c = e.target.closest('[data-clr]'); if (!c) return; const s = +c.dataset.clr;
    RI_KEYS.forEach(k => set(k, s, '')); ids.forEach(k => { keep[k][s] = ''; }); m.el.querySelectorAll(`[data-s="${s}"] input`).forEach(x => { x.value = ''; }); sync(s); });
  m.el.addEventListener('keydown', e => { if (e.key === 'Escape') m.close(); });
  m.el.addEventListener('keydone', () => { byKey = true; });   // Ctrl+Enter로 닫으면 다음 칸에서 계속
  for (let i = 0; i < R.n; i++) result(i);
  const k0 = keys.find(k => (R.ri?.[k]?.[s0] ?? '') === '') || 't0', el = q(`[data-k2="${k0}"][data-ix="${s0}"]`);
  if (s0) el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true });
}
/* 가열 전·후 치수 입력창. 입력하는 즉시 성적서에 반영되어 창을 닫아도 값이 남는다 */
function openHeat(id, s0, byKey) {
  const amb = id === 'cu1'; if (amb) id = 'hc';   // 상온 Curl 칸에서 열면 Curl 탭의 가열 전 값부터
  const keep = {};   // 원본 없이 결과값만 있던 시료: 전·후를 다시 비우면 되돌림
  Object.keys(HEAT).forEach(k => { keep[k] = Array.from({ length: R.n }, (_, s) => heatOf(R, k, s).any ? '' : R.vals[k]?.[s] ?? ''); });
  const tabs = [...Object.keys(HEAT), 'hc'].filter(itemById);
  const m = App.modal({ title: '가열 전·후 입력', wide: true, body: `<div class="seg heat-tab">${tabs.map(k => `<button type="button" data-tab="${k}">${HEAT[k]?.t || 'Curl'}</button>`).join('')}</div><div class="heat-help"></div><div class="heat-avg"></div><div class="heat-list"></div>`,
    foot: '<span class="muted" style="flex:1;font-size:12px;min-width:180px">가열 전 값만 먼저 넣고 임시저장한 뒤, 가열 후 이어서 입력할 수 있습니다. · Enter 아래 칸, Tab 옆 칸</span>' + DONE_BTN,
    onClose: () => { const b = byKey && $(`#sheet tr[data-it="${amb && id === 'hc' ? 'cu1' : id}"] [data-heat="${s0}"]`); if (b) App.keyNav.down(b); } });   // 키보드로 열었으면 입력표의 아래 칸에서 계속
  const q = s => m.el.querySelector(s);
  const drawAvg = () => avgBox(q('.heat-avg'), id === 'hc' ? [{ id: 'cu1', label: '상온 Curl' }, { id, label: 'Heat Curl', ng: Array.from({ length: R.n }, (_, i) => curlOf(i)).some(c => c.ng.length) }].filter(x => itemById(x.id)) : [{ id, label: HEAT[id].t + ' 변화율' }]);
  const result = s => {
    const it = itemById(id), h = heatOf(R, id, s), v = R.vals[id]?.[s] ?? '', box = q(`[data-s="${s}"]`);
    box.querySelector('.heat-res').innerHTML = v === '' ? `<span class="muted">${h.any ? (h.nb ? '가열 후 값을 넣으면 계산됩니다' : '가열 전 값이 필요합니다') : '—'}</span>`
      : `${h.d != null ? `<span class="muted">${sgn(h.d, 2)} mm ${h.d < 0 ? '수축' : h.d > 0 ? '팽창' : ''}</span>` : '<span class="muted">결과값만 기록됨</span>'} <b class="mono">${esc(v)}%</b> ${JPILL[judgeText(it, v, specOf(it, R))] || ''}`;
    box.querySelector('.heat-warn').textContent = Math.abs(h.pct) > 2 ? '변화율이 2%를 넘습니다. 입력한 숫자를 확인해 주세요.' : h.pct != null && h.miss ? '전·후가 모두 있는 위치만 계산했습니다.' : '';
    h.ps.forEach((x, p) => { box.querySelector(`[data-d="${p}"]`).textContent = x.a != null && x.b != null ? sgn(x.a - x.b, 2) : '—'; });
    ['b', 'a'].forEach(k => { box.querySelector(`[data-avg="${k}"]`).textContent = h[k] != null ? h[k].toFixed(2) : '—'; }); box.querySelector('[data-avg="d"]').textContent = h.d != null ? sgn(h.d, 2) : '—';
    const df = autoDiff(id, s), to = autoItem(id);
    box.querySelector('.heat-auto').innerHTML = !df.length ? '' : `<span>측정값 표의 ${esc(to.name)}와 다릅니다: ${df.map(ix => `${esc(ptLabel(to, ix % HP))} ${esc(R.vals[to.id]?.[ix] || '빈칸')}`).join(', ')}</span><button type="button" class="btn sm" data-fill="${s}">가열 전 값으로 바꾸기</button>`;
    drawAvg();
  };
  const sync = s => {
    const it = itemById(id), h = heatOf(R, id, s); const vals = R.vals[id] = R.vals[id] || [];
    for (let i = 0; i < R.n; i++) vals[i] = vals[i] ?? '';
    vals[s] = h.pct != null ? Math.abs(h.pct).toFixed(it.dec ?? 3) : h.any ? '' : keep[id][s];
    const btn = $(`#sheet tr[data-it="${id}"] [data-heat="${s}"]`); if (btn) { btn.value = vals[s]; btn.innerHTML = heatCell(it, s, vals[s]); }
    result(s); judgeRow(id); if (autoItem(id)) { judgeRow(HEAT[id].to); drawAuto(id); } live();
  };
  /* Curl: 시료마다 End·Side의 가열 전·후 값. 구분 없이 저장된 예전 값은 End·Side를 넣기 전까지 그대로 둠 */
  const keepCu = Array.from({ length: R.n }, (_, s) => curlPts(R, s).any ? ['', ''] : CURL.map(k => R.vals[k]?.[s] ?? ''));
  const curlRes = s => {
    const c = curlOf(s), x = curlPts(R, s), box = q(`[data-s="${s}"]`), cu1 = itemById('cu1'), big = k => { const v = worst(x.ps.map(p => p[k]).filter(v => v != null)); return v == null ? '—' : k === 'd' ? sgn(v, 2) : v.toFixed(2).replace('-', '−'); };
    box.querySelector('.heat-res').innerHTML = [c.b !== '' && cu1 ? `<span class="ri-r"><span class="muted">상온</span> <b class="mono">${esc(c.b)}</b> ${JPILL[judgeText(cu1, c.b, specOf(cu1, R))] || ''}</span>` : '', c.d !== '' ? `<span class="ri-r"><span class="muted">Heat Curl</span> <b class="mono">${esc(c.d)}</b> ${c.ng.length ? JPILL.NG : JPILL.OK}</span>` : ''].join('') || '<span class="muted">—</span>';
    ['b', 'a', 'd'].forEach(k => { box.querySelector(`[data-big="${k}"]`).textContent = big(k); });
    x.ps.forEach((p, i) => { box.querySelector(`[data-d="${i}"]`).textContent = p.d == null ? '—' : sgn(p.d, 2); });
    const [kb, ka] = keepCu[s], old = kb !== '' || ka !== '', half = x.ps.filter(p => p.a != null && p.b == null).length;
    box.querySelector('.heat-warn').textContent = [old ? `End·Side 구분 없이 저장된 값: 가열 전 ${kb || '없음'}, 가열 후 ${ka || '없음'}. ${x.any ? '새로 입력한 End·Side 값으로 바뀝니다.' : 'End·Side를 입력하기 전까지 그대로 유지됩니다.'}` : '',
      c.ng.length ? `규격 초과: ${c.ng.map(k => itemById(k).name).join(', ')}` : '', half ? '가열 전 값이 필요합니다.' : c.d !== '' && x.any && x.miss ? '전·후가 모두 있는 위치만 계산했습니다.' : ''].filter(Boolean).join(' ');
    drawAvg();
  };
  const drawCurl = s => {
    const sp = k => { const it = itemById(k); return it ? `${esc(specText(it, specOf(it, R)))} ${esc(it.unit || '')}` : ''; }, cu1 = itemById('cu1');
    q('.heat-help').innerHTML = `Heat Curl = 가열 후 − 가열 전 · End와 Side 중 변화가 큰 쪽(부호 무관)이 결과 · 규격 <b>${sp('hc')}</b><br><span class="muted">가열 후 ${sp('cu2')} 규격도 함께 판정합니다.</span><br><span class="auto-t">가열 전 값은 상온 Curl에 자동으로 입력됩니다.</span> 규격 <b>${sp('cu1')}</b> <span class="warn-t">${cu1 ? esc(warnText(cu1, specOf(cu1, R))) : ''}</span>`;
    const inp = (k, i, p) => `<input type="number" step="any" data-k2="${k}" data-ix="${i * CP + p}" aria-label="Sample ${i + 1} ${k === 'b' ? '가열 전' : '가열 후'} ${CPT[p]} Curl" value="${esc(R.cu?.[k]?.[i * CP + p] ?? '')}">`;   // inputmode 없음: 아이폰 숫자판에 마이너스가 없어서
    q('.heat-list').innerHTML = Array.from({ length: R.n }, (_, i) => `<div class="heat-s" data-s="${i}"><div class="heat-sh"><b>Sample ${i + 1}</b><div class="heat-res cu"></div><button type="button" class="btn sm ghost" data-clr="${i}">비우기</button></div>
      <div class="heat-g c2"><span></span>${CPT.map(p => `<i>${p}</i>`).join('')}<i>큰 값</i>
      <span>가열 전</span>${CPT.map((_, p) => inp('b', i, p)).join('')}<output data-big="b"></output>
      <span>가열 후</span>${CPT.map((_, p) => inp('a', i, p)).join('')}<output data-big="a"></output>
      <span>변화 mm</span>${CPT.map((_, p) => `<output data-d="${p}"></output>`).join('')}<output data-big="d"></output></div><div class="heat-warn"></div></div>`).join('');
    for (let i = 0; i < R.n; i++) curlRes(i);
    const x = curlPts(R, s).ps, e = k => x.findIndex(p => p[k] == null), k = e('b') >= 0 || (amb && e('a') < 0) ? 'b' : 'a'; focus(k, s * CP + Math.max(0, e(k)), s);
  };
  const setCurl = (k, ix, v) => { const w = R.cu = R.cu || { b: [], a: [] }; for (let i = 0; i < R.n * CP; i++) { w.b[i] = w.b[i] ?? ''; w.a[i] = w.a[i] ?? ''; } w[k][ix] = v; };
  const syncCurl = s => {
    const any = curlPts(R, s).any;
    CURL.forEach((c, j) => { const l = R.vals[c] = R.vals[c] || [], w = R.cu['ba'[j]]; for (let i = 0; i < R.n; i++) l[i] = l[i] ?? '';
      l[s] = any ? worst(w.slice(s * CP, s * CP + CP).filter(v => num(v) != null), num) ?? '' : keepCu[s][j]; });
    curlRes(s); drawHeatCurl(); live();
  };
  const focus = (k, ix, s) => { const el = q(`[data-k2="${k}"][data-ix="${ix}"]`); if (!el) return; if (s) el.scrollIntoView({ block: 'center' }); else q('.modal-b').scrollTop = 0; el.focus({ preventScroll: true }); };
  const draw = s => {
    if (id === 'hc') { m.el.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === id)); drawCurl(s); return; }
    const H = HEAT[id], it = itemById(id), nom = num(R[H.nom]), w = R.raw?.[id] || {};
    m.el.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === id));
    q('.heat-help').innerHTML = `변화율(%) = |가열 후 − 가열 전| ÷ 가열 전 × 100 · 규격 <b>${esc(specText(it, specOf(it, R)))} ${esc(it.unit || '')}</b> <span class="warn-t">${esc(warnText(it, specOf(it, R)))}</span><br><span class="muted">위치 3곳(${H.pos.join(' · ')})의 평균으로 계산하며, 한 곳만 재도 됩니다.</span>${autoItem(id) ? `<br><span class="auto-t">가열 전 값은 측정값 표의 ${esc(autoItem(id).name)} Point1~3에 자동으로 입력됩니다.</span>` : ''}`;
    const inp = (k, i, p) => `<input type="number" step="any" inputmode="decimal" data-k2="${k}" data-ix="${i * HP + p}" aria-label="Sample ${i + 1} ${k === 'b' ? '가열 전' : '가열 후'} ${H.pos[p]}" value="${esc(w[k]?.[i * HP + p] ?? '')}" placeholder="${k === 'b' && nom ? nom : ''}">`;
    q('.heat-list').innerHTML = Array.from({ length: R.n }, (_, i) => `<div class="heat-s" data-s="${i}"><div class="heat-sh"><b>Sample ${i + 1}</b><div class="heat-res"></div><button type="button" class="btn sm ghost" data-clr="${i}">비우기</button></div>
      <div class="heat-g"><span></span>${H.pos.map(p => `<i>${p}</i>`).join('')}<i>평균</i>
      <span>가열 전</span>${H.pos.map((_, p) => inp('b', i, p)).join('')}<output data-avg="b"></output>
      <span>가열 후</span>${H.pos.map((_, p) => inp('a', i, p)).join('')}<output data-avg="a"></output>
      <span>변화 mm</span>${H.pos.map((_, p) => `<output data-d="${p}"></output>`).join('')}<output data-avg="d"></output></div><div class="heat-warn"></div><div class="heat-auto"></div></div>`).join('');
    for (let i = 0; i < R.n; i++) result(i);
    const h = heatOf(R, id, s); focus(h.nb && !h.na ? 'a' : 'b', s * HP, s);
  };
  m.el.addEventListener('input', e => { const k = e.target.dataset.k2; if (!k) return; const ix = +e.target.dataset.ix;
    if (id === 'hc') { setCurl(k, ix, e.target.value); syncCurl(Math.floor(ix / CP)); return; }
    const w = (R.raw = R.raw || {})[id] = R.raw[id] || { b: [], a: [] }; for (let i = 0; i < R.n * HP; i++) { w.b[i] = w.b[i] ?? ''; w.a[i] = w.a[i] ?? ''; }
    if (k === 'b' && autoItem(id)) { const cur = R.vals[HEAT[id].to]?.[ix] ?? ''; if (cur === '' || same(cur, w.b[ix])) putAuto(id, ix, e.target.value); }
    w[k][ix] = e.target.value; sync(Math.floor(ix / HP)); });
  m.el.addEventListener('click', e => { const t = e.target.closest('[data-tab]'), c = e.target.closest('[data-clr]');
    if (t) { id = t.dataset.tab; draw(0); }
    const fl = e.target.closest('[data-fill]'); if (fl) { const s = +fl.dataset.fill; autoDiff(id, s).forEach(ix => putAuto(id, ix, R.raw[id].b[ix])); sync(s); }
    if (c && id === 'hc') { const s = +c.dataset.clr; for (let p = 0; p < CP; p++) ['b', 'a'].forEach(k => setCurl(k, s * CP + p, '')); keepCu[s] = ['', '']; m.el.querySelectorAll(`[data-s="${s}"] input`).forEach(x => { x.value = ''; }); syncCurl(s); return; }
    if (c) { const s = +c.dataset.clr, w = R.raw?.[id]; keep[id][s] = ''; if (w) for (let p = 0; p < HP; p++) { const ix = s * HP + p; if (autoItem(id) && same(w.b[ix], R.vals[HEAT[id].to]?.[ix])) putAuto(id, ix, ''); w.b[s * HP + p] = ''; w.a[s * HP + p] = ''; } m.el.querySelectorAll(`[data-s="${s}"] input`).forEach(x => { x.value = ''; }); sync(s); } });
  m.el.addEventListener('keydown', e => { if (e.key === 'Escape') m.close(); });
  m.el.addEventListener('keydone', () => { byKey = true; });
  draw(s0);
}
function judgeRow(id) {
  const it = itemById(id); const sp = specOf(it, R); const trs = $$(`#sheet tr[data-it="${id}"]`); if (!trs.length) return;
  trs.forEach(tr => $$('td.in', tr).forEach(td => { const el = td.firstElementChild; const j = judgeVal(it, el.value, sp); td.classList.toggle('ok', j === true); td.classList.toggle('ng', j === false); td.classList.toggle('warn', isWarn(it, el.value, sp)); }));
  const res = $('[data-res]', trs[0]);
  if (it.mode === 'okng') { const v = cells(R, it); const ng = v.filter(x => x === it.ng).length, fill = v.filter(Boolean).length;
    res.innerHTML = !fill ? '<span class="muted">—</span>' : ng ? `<span class="pill ng">NG ${ng}</span>` : '<span class="pill ok">OK</span>'; return; }
  const v = numVals(R, it.id); if (!v.length) { res.innerHTML = '<span class="muted">—</span>'; return; }
  const m = SPC.mean(v); const over = avgNg(R, it, sp), bad = itemNg(R, it, sp);
  res.innerHTML = `<b class="mono">${fmt(m, it.dec ?? 3)}</b><br>${!hasSpec(sp) ? '<span class="muted" style="font-size:11px">참고</span>' : JPILL[bad ? 'NG' : v.some(x => isWarn(it, x, sp)) ? '주의' : 'OK']}${over ? '<small class="ng-t" style="display:block">평균 초과</small>' : ''}`;
}
function live() {
  const j = judgeReport(R); const el = $('#live-verdict'); if (!el) return;
  el.innerHTML = j.result === 'pass' ? '<span class="verdict ok">● 종합 합격</span>' : j.result === 'fail' ? '<span class="verdict ng">● 종합 불합격</span>' : '<span class="verdict na">판정 대기</span>';
  const nm = ids => ids.map(id => items().find(i => i.id === id)?.name).join(', '), wn = cautionIds(R), ig = internalNg(R);
  $('#live-ng').innerHTML = [j.ngItems.length ? esc('NG: ' + nm(j.ngItems)) : '', wn.length ? `<span class="warn-t">⚠ 주의(내부규격 초과): ${esc(nm(wn))}</span>` : '', ig.length ? `<span class="warn-t">⚠ 내부 NG(성적서 미표기): ${esc(nm(ig))}</span>` : ''].filter(Boolean).join('<br>');
}

/* 사진 */
async function addPhotos(files) {
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue;
    try { const p = await App.compressImage(f); await App.DB.putPhoto(p); R.photos.push({ id: p.id, cap: '' });
      App.toast(`사진 추가 (${(f.size / 1048576).toFixed(1)}MB → ${(p.bytes / 1048576).toFixed(2)}MB)`, 'ok'); }
    catch (e) { App.toast(e.message, 'err'); }
  }
  renderPhotos();
}
async function renderPhotos() {
  const box = $('#photos'); if (!box) return;
  let h = '';
  for (const ph of R.photos) { const p = await App.DB.getPhoto(ph.id);
    h += `<div class="ph" data-id="${ph.id}">${p ? `<img src="${p.thumb}" data-zoom="${ph.id}">` : ''}<button class="x" data-del="${ph.id}" title="삭제">✕</button><div class="cap" contenteditable="true" data-cap="${ph.id}" style="outline:none">${esc(ph.cap || '설명 입력')}</div></div>`; }
  h += `<label class="ph add" for="ph-in">${icon('cam')}사진 추가<br><span style="font-weight:500;font-size:11px">촬영 또는 앨범</span></label>`;
  box.innerHTML = h;
  box.onclick = e => { const z = e.target.dataset.zoom, d = e.target.dataset.del; if (z) App.lightbox(z); if (d) { R.photos = R.photos.filter(p => p.id !== d); R._removed = (R._removed || []).concat(d); renderPhotos(); } };
  $$('[data-cap]', box).forEach(c => { c.onfocus = () => { if (c.textContent === '설명 입력') c.textContent = ''; }; c.onblur = () => { const ph = R.photos.find(p => p.id === c.dataset.cap); ph.cap = c.textContent.trim(); if (!ph.cap) c.textContent = '설명 입력'; }; });
}

async function save(done) {
  collect();
  if (!R.date) { App.toast('검사일을 입력하세요', 'err'); return; }
  if (done && !String(R.inspector || '').trim()) {
    App.toast('검사자(작성자) 성명을 입력해야 완료할 수 있습니다', 'err');
    const el = $('[data-k="inspector"]'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus(); el.parentElement.classList.add('shake'); setTimeout(() => el.parentElement.classList.remove('shake'), 400); return;
  }
  const j = judgeReport(R);
  if (done && j.result === null && !items().some(it => isPrivate(R, it) && numVals(R, it.id).length) && !(await App.confirm('입력된 측정값이 없습니다. 그래도 완료 처리할까요?'))) return;
  const wait = Object.keys(HEAT).filter(k => itemById(k) && Array.from({ length: R.n }, (_, s) => heatOf(R, k, s)).some(h => h.any && h.pct == null));
  if (itemById('hc') && Array.from({ length: R.n }, (_, s) => curlOf(s)).some(c => c.d === '' && (c.b !== '' || c.a !== ''))) wait.push('hc');
  const riWait = Object.keys(RI).filter(k => itemById(k) && Array.from({ length: R.n }, (_, s) => s).some(s => { const h = riOf(R, k, s); return h.pct == null && (h.b != null || (h.a != null && !(R.vals[k]?.[s]))); }));
  if (done && riWait.length && !(await App.confirm(`${riWait.map(k => esc(itemById(k).name)).join(', ')}: 두께가 일부만 입력되었거나 맞지 않아 압입률이 계산되지 않은 시료가 있습니다. 그래도 완료 처리할까요?`))) return;
  if (done && wait.length && !(await App.confirm(`${wait.map(k => esc(itemById(k).name)).join(', ')}: 가열 전·후 중 한쪽만 입력된 시료가 있어 변화가 계산되지 않았습니다. 그래도 완료 처리할까요?`))) return;
  const wasDone = App.data.reports.find(x => x.id === R.id)?.status === 'done';
  const removed = R._removed || []; delete R._removed;
  Object.assign(R, j, { updatedAt: nowStr() });
  R.vals = Object.fromEntries(Object.entries(R.vals).map(([k, v]) => { const it = itemById(k); let a = v.slice(0, R.n * P(it)); if (it && it.abs) a = a.map(x => x === '' || x == null || isNaN(+x) ? x : String(Math.abs(+x))); return [k, a]; }));
  if (R.raw) R.raw = Object.fromEntries(Object.entries(R.raw).map(([k, w]) => [k, { b: w.b.slice(0, R.n * HP), a: w.a.slice(0, R.n * HP) }]).filter(([, w]) => [...w.b, ...w.a].some(x => x !== '' && x != null)));
  if (R.cu) { R.cu = { b: (R.cu.b || []).slice(0, R.n * CP), a: (R.cu.a || []).slice(0, R.n * CP) }; if (![...R.cu.b, ...R.cu.a].some(x => x !== '' && x != null)) delete R.cu; }
  if (R.ri) { R.ri = Object.fromEntries(RI_KEYS.map(k => [k, (R.ri[k] || []).slice(0, R.n)])); if (!RI_KEYS.some(k => R.ri[k].some(x => x !== '' && x != null))) delete R.ri; }
  if (!R.no) R.no = nextNo(R.date);
  if (!R.createdAt) R.createdAt = nowStr();
  if (done) { if (wasDone) R.rev = (R.rev || 0) + 1; R.status = 'done'; R.completedAt = R.completedAt || nowStr(); }
  await App.DB.put('reports', R);
  for (const id of removed) await App.DB.delPhoto(id);
  localStorage.setItem('kdf_last_insp', JSON.stringify({ inspector: R.inspector, client: R.client, machine: R.machine }));
  App.toast(done ? `검사 완료 · ${R.no}` : `임시저장 · ${R.no}`, 'ok');
  if (done && j.result === 'pass' && cautionIds(R).length) App.toast('주의: 합격이지만 내부규격을 넘은 항목이 있습니다');
  if (done && internalNg(R).length) App.toast('내부 NG: 성적서에 표기하지 않는 내부자료 항목이 규격을 벗어났습니다');
  App.go('#/report/' + R.id);
}

/* ============================================================
   목록
   ============================================================ */
const LF = { q: '', from: '', to: '', res: '', st: '', view: 'sum' };
function renderList(view) {
  App.setHeader('검사성적서 목록', '저장된 성적서 데이터 관리',
    `<button class="btn" id="b-xlsx">${icon('down')}<span class="lbl">엑셀 다운로드</span></button><button class="btn" id="b-plist">${icon('print')}<span class="lbl">관리대장 PDF</span></button><button class="btn" id="b-pall">${icon('print')}<span class="lbl">성적서 일괄 PDF</span></button><a class="btn pri" href="#/inspect/new">${icon('plus')}<span class="lbl">새 성적서</span></a>`);
  view.innerHTML = `
  <div class="card"><div class="card-b" style="padding:12px 14px"><div class="filters">
    <input class="inp" id="f-q" placeholder="번호·거래처·제품·PTN·LOT·검사자" style="min-width:220px;flex:1" value="${esc(LF.q)}">
    <input class="inp" type="date" id="f-from" value="${LF.from}"><span class="muted">~</span><input class="inp" type="date" id="f-to" value="${LF.to}">
    <select class="inp" id="f-res"><option value="">전체 판정</option><option value="pass">합격</option><option value="warn">합격 (주의·내부 NG)</option><option value="fail">불합격</option></select>
    <select class="inp" id="f-st"><option value="">전체 상태</option><option value="done">완료</option><option value="draft">작성중</option></select>
    <div class="seg" id="f-view"><button data-v="sum">요약</button><button data-v="items">항목별 평균</button><button data-v="raw">측정값 전체</button></div>
  </div></div></div>
  <div class="card"><div class="card-h"><h3 id="l-cnt"></h3><span class="hint" id="l-sub"></span></div><div class="tw" style="max-height:calc(100vh - 290px)"><table class="t" id="l-tbl"></table></div></div>`;
  $('#f-res').value = LF.res; $('#f-st').value = LF.st;
  const upd = () => { LF.q = $('#f-q').value; LF.from = $('#f-from').value; LF.to = $('#f-to').value; LF.res = $('#f-res').value; LF.st = $('#f-st').value; drawList(); };
  ['f-q', 'f-from', 'f-to', 'f-res', 'f-st'].forEach(id => $('#' + id).addEventListener('input', upd));
  $('#f-view').onclick = e => { const v = e.target.dataset.v; if (v) { LF.view = v; drawList(); } };
  $('#b-xlsx').onclick = () => exportXlsx(filtered());
  $('#b-pall').onclick = async () => { const l = filtered().filter(r => r.status === 'done'); if (!l.length) { App.toast('완료된 성적서가 없습니다', 'err'); return; } if (l.length > 60 && !await App.confirm(`${l.length}건을 한 번에 출력합니다. 기간을 나눠서 출력하면 더 빠릅니다. 계속할까요?`)) return; printReports(l); };
  $('#b-plist').onclick = () => printList(filtered());
  drawList();
}
function filtered() {
  const q = LF.q.trim().toLowerCase();
  return reportsSorted().filter(r => (!LF.from || r.date >= LF.from) && (!LF.to || r.date <= LF.to) && (!LF.res || (LF.res === 'warn' ? r.result === 'pass' && (cautionIds(r).length || internalNg(r).length) : r.result === LF.res)) && (!LF.st || r.status === LF.st)
    && (!q || [r.no, r.client, r.product, r.ptn, r.lot, r.inspector, r.machine, r.prodMgr].join(' ').toLowerCase().includes(q)));
}
function drawList() {
  $$('#f-view button').forEach(b => b.classList.toggle('on', b.dataset.v === LF.view));
  const list = filtered(); const tbl = $('#l-tbl');
  const pass = list.filter(r => r.result === 'pass').length, fail = list.filter(r => r.result === 'fail').length;
  $('#l-cnt').textContent = `총 ${list.length}건`; $('#l-sub').textContent = `합격 ${pass} · 불합격 ${fail}` + (pass + fail ? ` · 합격률 ${(pass / (pass + fail) * 100).toFixed(1)}%` : '');
  if (!list.length) { tbl.innerHTML = `<tr><td><div class="empty">${icon('list')}조건에 맞는 성적서가 없습니다</div></td></tr>`; return; }
  const its = items();
  if (LF.view === 'sum') {
    tbl.innerHTML = `<thead><tr><th>성적서 번호</th><th>검사일</th><th>주야</th><th>거래처</th><th>제품 / PTN</th><th>LOT</th><th>규격</th><th>호기</th><th class="num">n</th><th>판정</th><th>NG 항목</th><th>생산담당</th><th>검사자</th><th>📷</th></tr></thead><tbody>` +
      list.map(r => `<tr class="click" data-id="${r.id}"><td><b>${esc(r.no)}</b>${r.rev ? ` <span class="pill blue">Rev.${r.rev}</span>` : ''}</td><td>${r.date}</td><td>${esc(r.shift)}</td><td>${esc(r.client)}</td><td>${esc(r.product)}${r.ptn ? ' <span class="muted">' + esc(r.ptn) + '</span>' : ''}</td><td>${esc(r.lot)}</td><td class="mono">${esc(specStr(r))}</td><td>${esc(r.machine)}</td><td class="num">${r.n}</td><td>${resultPill(r)}</td><td style="color:var(--ng);font-size:12px">${(r.ngItems || []).map(id => esc(its.find(i => i.id === id)?.name || id)).join(', ')}${cautionIds(r).length ? `<div class="warn-t">주의: ${cautionIds(r).map(id => esc(its.find(i => i.id === id)?.name || id)).join(', ')}</div>` : ''}${internalNg(r).length ? `<div class="warn-t">내부 NG: ${internalNg(r).map(id => esc(its.find(i => i.id === id)?.name || id)).join(', ')}</div>` : ''}</td><td>${esc(r.prodMgr || '')}</td><td>${esc(r.inspector)}</td><td class="muted">${r.photos?.length || ''}</td></tr>`).join('') + '</tbody>';
  } else if (LF.view === 'items') {
    const nums = its.filter(isNum);
    tbl.innerHTML = `<thead><tr><th>번호</th><th>검사일</th><th>거래처</th><th>PTN</th><th>판정</th>${nums.map(i => `<th class="num">${esc(i.name)}<br><span style="font-weight:500">X̄ ${esc(i.unit || '')}</span></th>`).join('')}</tr></thead><tbody>` +
      list.map(r => `<tr class="click" data-id="${r.id}"><td><b>${esc(r.no)}</b></td><td>${r.date}</td><td>${esc(r.client)}</td><td>${esc(r.ptn)}</td><td>${resultPill(r)}</td>${nums.map(i => { const v = numVals(r, i.id); const sp = specOf(i, r), ng = itemNg(r, i, sp), wn = v.some(x => isWarn(i, x, sp)); return `<td class="num mono" style="${ng ? 'color:var(--ng);font-weight:800' : wn ? 'color:var(--warn-t);font-weight:800' : ''}">${v.length ? fmt(SPC.mean(v), i.dec ?? 3) : '<span class="muted">—</span>'}</td>`; }).join('')}</tr>`).join('') + '</tbody>';
  } else {
    const rows = []; list.forEach(r => its.forEach(i => { cells(r, i).forEach((v, k) => { if (v === '' || v == null) return; rows.push({ r, i, k, v }); }); }));
    tbl.innerHTML = `<thead><tr><th>번호</th><th>검사일</th><th>거래처</th><th>PTN</th><th>호기</th><th>항목</th><th class="num">시료</th><th class="num">측정값</th><th>규격</th><th>판정</th></tr></thead><tbody>` +
      rows.slice(0, 3000).map(({ r, i, k, v }) => { const sp = specOf(i, r); return `<tr class="click" data-id="${r.id}"><td>${esc(r.no)}</td><td>${r.date}</td><td>${esc(r.client)}</td><td>${esc(r.ptn)}</td><td>${esc(r.machine)}</td><td>${esc(i.name)}${P(i) > 1 ? ' <span class="muted">' + esc(ptLabel(i, k % P(i))) + '</span>' : ''}</td><td class="num">${Math.floor(k / P(i)) + 1}</td><td class="num mono"><b>${esc(v)}</b></td><td class="mono muted">${esc(specText(i, sp))}</td><td>${JPILL[judgeText(i, v, sp)] || ''}</td></tr>`; }).join('') + '</tbody>' +
      (rows.length > 3000 ? `<tr><td colspan="10" class="muted">화면에는 3,000행까지 표시 · 전체는 엑셀(CSV)로 내보내세요</td></tr>` : '');
  }
  tbl.onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) App.go('#/report/' + tr.dataset.id); };
}
function exportCSV(list) {
  const its = items();
  const rows = [['성적서번호', '상태', '검사일', '주야', '거래처', '제품', 'PTN', 'LOT', '호기', '엠보', '두께T', '상지', '폭기준', '폭공차', '길이기준', '길이공차', '항목', '그룹', '단위', '시료', '측정점', '측정값', 'LSL', 'USL', '판정', '종합판정', '생산담당자', '검사자', '검토', '승인', 'Rev']];
  list.forEach(r => its.forEach(i => { const sp = specOf(i, r); cells(r, i).forEach((v, k) => { if (v === '' || v == null) return;
    rows.push([r.no, r.status === 'done' ? '완료' : '작성중', r.date, r.shift, r.client, r.product, r.ptn, r.lot, r.machine, r.emboss, r.thk, r.topT, r.widNom, r.widTol, r.lenNom, r.lenTol, i.name, i.grp, i.unit || '', Math.floor(k / P(i)) + 1, P(i) > 1 ? ptLabel(i, k % P(i)) : '', v, sp?.lsl ?? '', sp?.usl ?? '', judgeText(i, v, sp), r.result === 'pass' ? '합격' : r.result === 'fail' ? '불합격' : '', r.prodMgr || '', r.inspector, r.reviewer, r.approver, r.rev || 0]); }); }));
  App.csv(`KDF_검사데이터_${today()}.csv`, rows); App.toast(`${rows.length - 1}행 내보내기 완료`, 'ok');
}
/* 엑셀 다운로드: ① 성적서 관리대장(요약) ② 항목별 평균 ③ 측정 데이터(시료·측정점별 전체) */
async function exportXlsx(list, fname, quiet) {
  if (!list.length) { App.toast('내보낼 성적서가 없습니다', 'err'); return false; }
  if (!quiet) App.toast('엑셀 만드는 중…');
  let wb; try { wb = await App.xlNew(); } catch (e) { App.toast(e.message, 'err'); return false; }
  const its = items(), nums = its.filter(isNum);
  const range = (() => { const d = list.map(r => r.date).filter(Boolean).sort(); return d.length ? `검사일 ${d[0]} ~ ${d[d.length - 1]}` : ''; })();
  const sub = `총 ${list.length}건 · ${range}`;
  const res = r => r.status !== 'done' ? '작성중' : r.result === 'pass' ? '합격' : r.result === 'fail' ? '불합격' : '';
  App.xlTable(wb, '성적서 관리대장', '검사성적서 관리대장', sub,
    ['No', '성적서 번호', '상태', '검사일', '주야', '거래처', '제품', 'PTN', 'PO / LOT', '호기', '엠보', '규격', '시료 수', '종합 판정', 'NG 항목', '주의 항목 (내부규격 초과)', '내부 NG (성적서 미표기)', '생산담당자', '검사자', '검토', '승인', 'Rev', '비고', '사진(장)', '작성일시', '완료일시'],
    list.map((r, k) => [k + 1, r.no, r.status === 'done' ? '완료' : '작성중', r.date, r.shift, r.client, r.product, r.ptn, r.lot, r.machine, r.emboss, specStr(r), r.n, res(r), (r.ngItems || []).map(id => its.find(i => i.id === id)?.name || id).join(', '), cautionIds(r).map(id => its.find(i => i.id === id)?.name || id).join(', '), internalNg(r).map(id => its.find(i => i.id === id)?.name || id).join(', '), r.prodMgr || '', r.inspector, r.reviewer, r.approver, r.rev || 0, r.remark || '', (r.photos || []).length || '', r.createdAt || '', r.completedAt || '']), { freezeCols: 2 });
  App.xlTable(wb, '항목별 평균', '항목별 평균 (X̄)', sub,
    ['성적서 번호', '검사일', '거래처', 'PTN', '호기', '판정', ...nums.map(i => `${i.name}${i.unit ? ' (' + i.unit + ')' : ''}`)],
    list.map(r => [r.no, r.date, r.client, r.ptn, r.machine, res(r), ...nums.map(i => { const v = numVals(r, i.id); return v.length ? +SPC.mean(v).toFixed((i.dec ?? 3) + 1) : ''; })]), { freezeCols: 1 });
  const raw = []; list.forEach(r => its.forEach(i => { const sp = specOf(i, r); cells(r, i).forEach((v, k) => { if (v === '' || v == null) return;
    raw.push([r.no, r.date, r.shift, r.client, r.product, r.ptn, r.lot, r.machine, i.grp || '', i.name, i.unit || '', Math.floor(k / P(i)) + 1, P(i) > 1 ? ptLabel(i, k % P(i)) : '', v, sp?.target ?? '', sp?.lsl ?? '', sp?.usl ?? '', judgeText(i, v, sp), !i.internal ? '' : isPrivate(r, i) ? '내부자료 (미표기)' : '공개', res(r), r.inspector]); }); }));
  App.xlTable(wb, '측정 데이터', '측정 데이터 (전체)', sub + ` · ${raw.length}행`,
    ['성적서 번호', '검사일', '주야', '거래처', '제품', 'PTN', 'LOT', '호기', '그룹', '항목', '단위', '시료', '측정점', '측정값', '기준값', 'LSL', 'USL', '판정', '성적서 공개', '종합 판정', '검사자'], raw, { freezeCols: 1 });
  /* ④ 가열 전·후 원본 */
  const heat = [], pf = (x, d) => x == null ? '' : +x.toFixed(d);
  list.forEach(r => { const hd = [r.no, r.date, r.client, r.product, r.ptn, r.lot];
    Object.keys(HEAT).forEach(id => { const it = itemById(id); if (!it) return; for (let s = 0; s < r.n; s++) { const h = heatOf(r, id, s);
      h.ps.forEach((x, p) => { if (x.b == null && x.a == null) return; const ok = x.b > 0 && x.a > 0; heat.push([...hd, it.name, s + 1, HEAT[id].pos[p], pf(x.b, 3), pf(x.a, 3), ok ? pf(x.a - x.b, 3) : '', ok ? pf((x.a - x.b) / x.b * 100, 4) : '', r.vals?.[id]?.[s] ?? '']); }); } });
    for (let s = 0; s < r.n; s++) { const c = curlPts(r, s); if (c.any) { c.ps.forEach((x, p) => { if (x.b != null || x.a != null) heat.push([...hd, 'Heat Curl', s + 1, CPT[p], pf(x.b, 3), pf(x.a, 3), x.d ?? '', '', '']); }); continue; }
      const b = num(r.vals?.cu1?.[s]), a = num(r.vals?.cu2?.[s]); if (b != null || a != null) heat.push([...hd, 'Heat Curl', s + 1, '', pf(b, 3), pf(a, 3), b != null && a != null ? pf(a - b, 3) : '', '', '']); } });
  if (heat.length) App.xlTable(wb, '가열 전후', '가열 전·후 원본 데이터', sub + ' · 변화량 = 가열 후 − 가열 전 (−는 수축)',
    ['성적서 번호', '검사일', '거래처', '제품', 'PTN', 'LOT', '항목', '시료', '위치', '가열 전 (mm)', '가열 후 (mm)', '변화량 (mm)', '위치별 변화율 (%)', '시료 변화율 |%|'], heat, { freezeCols: 1 });
  /* ⑤ 잔류압입 두께 원본 */
  const ri = [];
  list.forEach(r => Object.keys(RI).forEach(id => { const it = itemById(id); if (!it) return; for (let s = 0; s < r.n; s++) { const h = riOf(r, id, s); if (h.b == null) continue;
    ri.push([r.no, r.date, r.client, r.product, r.ptn, r.lot, it.name, s + 1, h.a ?? '', h.b, h.pct != null ? pf(h.a - h.b, 3) : '', r.vals?.[id]?.[s] ?? '']); } }));
  if (ri.length) App.xlTable(wb, '잔류압입', '잔류압입 두께 원본 데이터', sub + ' · 압입률 = (초기 두께 − 잔류 두께) ÷ 초기 두께',
    ['성적서 번호', '검사일', '거래처', '제품', 'PTN', 'LOT', '항목', '시료', '초기 두께 (mm)', '잔류 두께 (mm)', '압입 깊이 (mm)', '압입률 (%)'], ri, { freezeCols: 1 });
  await App.xlSave(wb, fname || `KDF_검사데이터_${today()}.xlsx`);
  if (!quiet) App.toast(`엑셀 저장 완료 — 성적서 ${list.length}건 · 측정값 ${raw.length}개`, 'ok');
  return true;
}
function printList(list) {
  const its = items();
  const body = `<table><thead><tr><th>No</th><th>성적서 번호</th><th>검사일</th><th>거래처</th><th>제품/PTN</th><th>LOT</th><th>규격</th><th>호기</th><th>판정</th><th>NG 항목</th><th>검사자</th></tr></thead><tbody>${list.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.no)}</td><td>${r.date}</td><td>${esc(r.client)}</td><td>${esc(r.product)} ${esc(r.ptn)}</td><td>${esc(r.lot)}</td><td>${esc(specStr(r))}</td><td>${esc(r.machine)}</td><td class="${r.result === 'fail' ? 'ng' : ''}">${r.status !== 'done' ? '작성중' : r.result === 'pass' ? '합격' : r.result === 'fail' ? '불합격' : '-'}</td><td>${(r.ngItems || []).map(id => esc(its.find(x => x.id === id)?.name || id)).join(', ')}</td><td>${esc(r.inspector)}</td></tr>`).join('')}</tbody></table>`;
  App.print(App.docHTML({ title: '검사성적서 관리대장', sub: 'INSPECTION REPORT LEDGER', no: `총 ${list.length}건<br>${LF.from || ''}${LF.from || LF.to ? ' ~ ' : ''}${LF.to || ''}`, body }));
}

/* ============================================================
   상세
   ============================================================ */
/* 성적서 상세: 연결된 마스터 샘플(사진·정보) 또는 자동으로 찾은 후보 */
function drawMsLink(r) {
  const box = $('#d-ms'); if (!box || !App.MS || !App.MS.match) return;
  const ms = App.data.masters.find(m => m.id === r.msId);
  const save = async id => { r.msId = id; await App.DB.put('reports', r); App.toast(id ? '마스터 샘플을 연결했습니다' : '연결을 해제했습니다', 'ok'); drawMsLink(r); App.route(); };
  let body;
  if (ms) { const c = App.MS.check(r, ms);
    body = App.MS.cardHTML(ms, { badge: '<span class="pill ok">연결됨</span>', why: c.why, warn: c.warn, btns: '<button class="btn sm" data-ms-unlink>연결 해제</button>' }); }
  else { const cands = App.MS.match(r);
    body = cands.length ? `<div class="muted" style="font-size:12.5px;margin-bottom:10px">거래처·제품명·PTN으로 찾은 후보입니다. 맞으면 「이 샘플로 연결」을 누르세요.</div>` + cands.map((x, i) => App.MS.cardHTML(x.m, { sug: true, badge: i === 0 ? '<span class="pill warn">가장 유력</span>' : '', why: x.why, warn: x.warn, members: x.members, btns: `<button class="btn sm pri" data-ms-link="${x.m.id}">이 샘플로 연결</button>` })).join('')
      : `<div class="muted">일치하는 마스터 샘플을 찾지 못했습니다. 제품명(칼라코드명)이나 PTN에 인쇄지 코드(KWxxxx)를 넣으면 자동으로 찾습니다.</div>`; }
  box.innerHTML = `<div class="card-h"><h3>마스터 샘플</h3><span class="hint">${ms ? '이 성적서의 기준 샘플' : '자동 매칭'}</span></div><div class="card-b">${body}</div>`;
  box.onclick = e => { const l = e.target.closest('[data-ms-link]'); if (l) save(l.dataset.msLink); if (e.target.closest('[data-ms-unlink]')) save(''); };
  App.MS.fillPhotos(box);
}
async function renderDetail(view, [id]) {
  const r = App.data.reports.find(x => x.id === id); if (!r) { App.go('#/reports'); return; }
  App.setHeader(r.no, `${r.date} · ${r.client || ''} ${r.product || ''}`,
    `<button class="btn" id="b-copy">${icon('copy')}<span class="lbl">복제</span></button><a class="btn" href="#/inspect/edit/${r.id}">${icon('edit')}<span class="lbl">수정</span></a><button class="btn pri" id="b-print">${icon('print')}<span class="lbl">성적서 출력</span></button>`);
  const its = items(); const ms = App.data.masters.find(m => m.id === r.msId);
  const v = r.status !== 'done' ? ['na', '작성중 (미완료)'] : r.result === 'pass' ? ['ok', '● 종합 합격'] : r.result === 'fail' ? ['ng', '● 종합 불합격'] : ['na', '판정 없음'];
  let rows = '', grp = null;
  its.forEach(it => { const vals = cells(r, it); if (!vals.some(x => x !== '' && x != null)) return; const sp = specOf(it, r); const pp = P(it);
    if (it.grp !== grp) { grp = it.grp; rows += `<tr><td colspan="${r.n + 5}" style="background:#eef2f9;font-weight:800;font-size:11.5px;color:var(--navy3)">${esc(grp)}</td></tr>`; }
    const nv = numVals(r, it.id); const m = nv.length ? SPC.mean(nv) : null; const bad = itemNg(r, it, sp);
    const hr = heatRows(r, it), span = pp > 1 ? pp + 1 : 1 + hr.length; const dec = it.dec ?? 3;
    const cell = x => { const j = judgeVal(it, x, sp); return `<td class="num mono" style="${j === false ? 'color:var(--ng);font-weight:800;background:#fdf1f2' : isWarn(it, x, sp) ? 'color:var(--warn-t);font-weight:800;background:#fff6e5' : ''}">${x === '' || x == null ? '<span class="muted">—</span>' : esc(x)}</td>`; };
    for (let p = 0; p < pp; p++) {
      rows += `<tr>${p === 0 ? `<td rowspan="${span}"><b>${esc(it.name)}</b><br>${privTag(r, it) || `<span class="muted" style="font-size:11px">${esc(it.method || '')}</span>`}</td><td rowspan="${span}" class="mono" style="font-size:12px">${esc(specText(it, sp))} ${esc(it.unit || '')}${warnText(it, sp) ? `<br><span class="warn-t">${esc(warnText(it, sp))}</span>` : ''}</td>` : ''}
        <td class="muted" style="font-size:11.5px">${pp > 1 ? esc(ptLabel(it, p)) : hr.length ? rateName(it, ' (%)') : ''}</td>${Array.from({ length: r.n }, (_, s) => cell(vals[s * pp + p])).join('')}
        ${p === 0 ? `<td rowspan="${span}" class="num mono"><b>${m != null ? fmt(m, dec) : ''}</b>${nv.length > 1 ? `<br><span class="muted" style="font-size:11px">R ${fmt(Math.max(...nv) - Math.min(...nv), dec)}</span>` : ''}</td>
        <td rowspan="${span}">${bad ? JPILL.NG + (avgNg(r, it, sp) ? '<small class="ng-t" style="display:block">평균 초과</small>' : '') : nv.some(x => isWarn(it, x, sp)) ? JPILL['주의'] : hasSpec(sp) || it.mode === 'okng' ? '<span class="pill ok">OK</span>' : '<span class="muted">참고</span>'}</td>` : ''}</tr>`;
    }
    hr.forEach(([l, v]) => { rows += `<tr style="background:#fafbfd"><td class="muted" style="font-size:11.5px">${l}</td>${v.map(x => `<td class="num mono muted">${x}</td>`).join('')}</tr>`; });
    if (pp > 1) rows += `<tr style="background:#f6f8ff"><td style="font-size:11.5px;font-weight:800;color:var(--blue2)">Average</td>${sampleMeans(r, it).map(x => `<td class="num mono" style="font-weight:800;color:var(--blue2)">${x != null ? fmt(x, dec) : ''}</td>`).join('')}</tr>`; });
  view.innerHTML = `
  <div class="card"><div class="card-b" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
    <span class="verdict ${v[0]}">${v[1]}</span>
    <div style="flex:1;min-width:200px"><div style="font-weight:800;font-size:16px">${esc(r.product || '제품명 미입력')} ${r.ptn ? `<span class="muted">${esc(r.ptn)}</span>` : ''}</div>
      <div class="muted" style="font-size:12.5px;margin-top:2px">${(r.ngItems || []).length ? 'NG 항목: <b style="color:var(--ng)">' + r.ngItems.map(id => esc(its.find(i => i.id === id)?.name || id)).join(', ') + '</b>' : (internalNg(r).length ? '성적서에 표기되는 항목은 모두 규격 이내입니다' : '모든 판정 항목이 규격 이내입니다')}</div>${cautionIds(r).length ? `<div class="warn-t" style="font-size:12.5px;margin-top:2px">⚠ 주의 (내부규격 초과): <b>${cautionIds(r).map(id => esc(its.find(i => i.id === id)?.name || id)).join(', ')}</b></div>` : ''}${internalNg(r).length ? `<div class="warn-t" style="font-size:12.5px;margin-top:2px">⚠ 내부 NG (성적서 미표기): <b>${internalNg(r).map(id => esc(its.find(i => i.id === id)?.name || id)).join(', ')}</b></div>` : ''}</div>
    <div class="muted" style="font-size:12px;text-align:right">작성 ${esc(r.createdAt || '')}<br>수정 ${esc(r.updatedAt || '')}${r.rev ? ` · Rev.${r.rev}` : ''}</div>
  </div></div>
  <div class="card"><div class="card-h"><h3>기본 정보</h3></div><div class="card-b"><div class="kv">
    ${[['검사일', r.date + ' · ' + r.shift], ['거래처', r.client], ['제품명', r.product], ['PTN', r.ptn], ['PO / LOT', r.lot], ['호기', r.machine], ['생산담당자', r.prodMgr], ['엠보', r.emboss], ['규격', specStr(r)], ['시료 수', r.n], ['마스터 샘플', ms ? `<a href="#/masters/${ms.id}">${esc(ms.code)}</a>` : '—'], ['검사자', `<b>${esc(r.inspector) || '<span style="color:var(--ng)">미입력</span>'}</b>`], ['검토 / 승인', `${esc(r.reviewer) || '—'} / ${esc(r.approver) || '—'}`]]
      .map(([k, val]) => `<div><small>${k}</small><b>${typeof val === 'string' && val.startsWith('<') ? val : esc(val ?? '') || '—'}</b></div>`).join('')}
  </div></div></div>
  <div class="card" id="d-ms"></div>
  <div class="card"><div class="card-h"><h3>측정 결과</h3></div><div class="tw"><table class="t"><thead><tr><th>항목</th><th>규격</th><th>측정점</th>${Array.from({ length: r.n }, (_, i) => `<th class="num">Sample ${i + 1}</th>`).join('')}<th class="num">X̄ / R</th><th>판정</th></tr></thead><tbody>${rows || `<tr><td colspan="9"><div class="empty">측정값이 없습니다</div></td></tr>`}</tbody></table></div></div>
  ${r.photos?.length ? `<div class="card"><div class="card-h"><h3>제품 사진</h3><span class="hint">${r.photos.length}장 · 누르면 확대</span></div><div class="card-b"><div class="photos" id="d-photos"></div></div></div>` : ''}
  ${r.remark ? `<div class="card"><div class="card-h"><h3>특이사항 / 조치내용</h3></div><div class="card-b" style="white-space:pre-wrap;line-height:1.6">${esc(r.remark)}</div></div>` : ''}
  <div class="btns" style="justify-content:space-between"><button class="btn danger" id="b-del">${icon('trash')} 삭제</button><a class="btn" href="#/analysis">${icon('chart')} 이 데이터로 분석하기</a></div>`;
  if (r.photos?.length) { let h = ''; for (const ph of r.photos) { const p = await App.DB.getPhoto(ph.id); if (p) h += `<div class="ph"><img src="${p.thumb}" data-zoom="${ph.id}">${ph.cap ? `<div class="cap">${esc(ph.cap)}</div>` : ''}</div>`; } $('#d-photos').innerHTML = h; $('#d-photos').onclick = e => e.target.dataset.zoom && App.lightbox(e.target.dataset.zoom); }
  drawMsLink(r);
  $('#b-print').onclick = () => printReports([r]);
  App.printHook = () => reportDoc(r);
  $('#b-copy').onclick = () => App.go('#/inspect/copy/' + r.id);
  $('#b-del').onclick = async () => { if (!(await App.confirm(`<b>${esc(r.no)}</b> 성적서를 삭제할까요?<br>사진도 함께 삭제되며 되돌릴 수 없습니다.`, '삭제', true))) return;
    for (const ph of r.photos || []) await App.DB.delPhoto(ph.id); await App.DB.del('reports', r.id); App.toast('삭제했습니다'); App.go('#/reports'); };
}

/* ============================================================
   성적서 출력 (KDF BI + KDF 지적자산 표기)
   ============================================================ */
/* 성적서 1장 출력용 문서 (A4 한 장에 맞춤, 사진 제외) */
function reportDoc(r) {
  const its = items(); const ms = App.data.masters.find(m => m.id === r.msId); const N = r.n;
  const info = `<table class="info"><tr><th>성적서 번호</th><td>${esc(r.no)}</td><th>검사일</th><td>${esc(r.date)} (${esc(r.shift)})</td><th>거래처</th><td>${esc(r.client)}</td></tr>
    <tr><th>제품명</th><td>${esc(r.product)}</td><th>PTN No.</th><td>${esc(r.ptn)}</td><th>PO/LOT</th><td>${esc(r.lot)}</td></tr>
    <tr><th>규격</th><td>${esc(specStr(r))}</td><th>호기</th><td>${esc(r.machine)}</td><th>생산담당자</th><td>${esc(r.prodMgr || '')}</td></tr>
    <tr><th>엠보</th><td>${esc(r.emboss || '-')}</td><th>마스터샘플</th><td>${ms ? esc(ms.code) : '-'}</td><th>검사자</th><td>${esc(r.inspector || '')}</td></tr></table>`;
  let rows = '', grp = null;
  its.filter(it => !isPrivate(r, it)).forEach(it => { const vals = cells(r, it); if (!vals.some(x => x !== '' && x != null)) return; const sp = specOf(it, r); const bad = itemNg(r, it, sp); const pp = P(it);
    if (it.grp !== grp) { grp = it.grp; rows += `<tr class="g"><td colspan="${N + 6}">${esc(grp)}</td></tr>`; }
    if (it.mode === 'okng') { rows += `<tr><td class="l"><b>${esc(it.name)}</b></td><td>${esc(it.method || '')}</td><td>${esc(it.ok)}</td><td></td>${Array.from({ length: N }, (_, i) => `<td class="${vals[i] === it.ng ? 'ng' : ''}">${esc(vals[i] || '')}</td>`).join('')}<td></td><td class="${bad ? 'ng' : ''}">${bad ? 'NG' : 'OK'}</td></tr>`; return; }
    const nv = numVals(r, it.id); const hr = heatRows(r, it), span = pp > 1 ? pp + 1 : 1 + hr.length; const dec = it.dec ?? 3;
    for (let p = 0; p < pp; p++) rows += `<tr>${p === 0 ? `<td rowspan="${span}" class="l"><b>${esc(it.name)}</b></td><td rowspan="${span}">${esc(it.method || '')}</td><td rowspan="${span}">${esc(specText(it, sp))}${it.unit ? ' ' + esc(it.unit) : ''}</td>` : ''}<td class="pt">${pp > 1 ? esc(ptLabel(it, p)) : hr.length ? rateName(it) : ''}</td>${Array.from({ length: N }, (_, s) => { const x = vals[s * pp + p]; return `<td class="${judgeVal(it, x, sp) === false ? 'ng' : ''}">${esc(x ?? '')}</td>`; }).join('')}${p === 0 ? `<td rowspan="${span}"><b>${nv.length ? fmt(SPC.mean(nv), dec) : ''}</b></td><td rowspan="${span}" class="${bad ? 'ng' : ''}">${!hasSpec(sp) ? '참고' : bad ? 'NG' : 'OK'}</td>` : ''}</tr>`;
    hr.forEach(([l, v]) => { rows += `<tr><td class="pt">${l}</td>${v.map(x => `<td>${x}</td>`).join('')}</tr>`; });
    if (pp > 1) rows += `<tr class="avg"><td class="pt">Average</td>${sampleMeans(r, it).map(x => `<td>${x != null ? fmt(x, dec) : ''}</td>`).join('')}</tr>`; });
  const verdict = r.status !== 'done' ? '작성중 (미완료 문서)' : r.result === 'pass' ? '합 격 (PASS)' : r.result === 'fail' ? '불 합 격 (FAIL)' : '-';
  const body = `${info}
    <table class="meas"><thead><tr><th style="width:17%">검사 항목</th><th style="width:13%">시험방법</th><th style="width:13%">규격</th><th style="width:8%">측정점</th>${Array.from({ length: N }, (_, i) => `<th>Sample ${i + 1}</th>`).join('')}<th>X̄</th><th style="width:6%">판정</th></tr></thead><tbody>${rows || `<tr><td colspan="${N + 6}">-</td></tr>`}</tbody></table>
    <div class="doc-bottom"><table class="verd"><tr><th style="width:18%">종합 판정</th><td class="verdict-big ${r.result === 'fail' ? 'ng' : ''}">${verdict}</td></tr>
      <tr><th>NG 항목</th><td style="text-align:left">${(r.ngItems || []).map(id => esc(its.find(i => i.id === id)?.name || id)).join(', ') || '없음'}</td></tr>
      <tr><th>특이사항</th><td style="text-align:left;white-space:pre-wrap">${esc(r.remark || '')}</td></tr></table>
      <table class="sign"><tr><th rowspan="2" style="width:20px">결<br>재</th><th>작성(검사자)</th><th>검토</th><th>승인</th></tr><tr><td><b>${esc(r.inspector)}</b></td><td>${esc(r.reviewer)}</td><td>${esc(r.approver)}</td></tr></table></div>`;
  return App.docHTML({ title: '검 사 성 적 서', sub: 'PRODUCT INSPECTION REPORT (KDF)', cls: 'compact', qr: r.no ? App.siteURL() + '#/rpt/' + encodeURIComponent(r.no) : '', no: `No. <b>${esc(r.no)}</b>${r.rev ? ' · Rev.' + r.rev : ''}<br>검사일 ${esc(r.date)} · 검사자 ${esc(r.inspector || '-')}<br><span style="color:#888">양식 KDF-F-301-F01 (Rev.1)</span>`, body });
}
function printReports(list) { App.print(list.map(reportDoc).join('')); }
/* QR로 들어온 주소: #/rpt/성적서번호 */
App.routes.rpt = { nav: 'reports', render: (view, [no]) => { no = decodeURIComponent(no || ''); const r = App.data.reports.find(x => x.no === no);
  if (r) { location.replace('#/report/' + r.id); return; }
  App.setHeader('성적서 ' + no, 'QR 조회'); view.innerHTML = `<div class="card"><div class="empty">${icon('list')}<b>${esc(no)}</b> 성적서가 이 기기에 없습니다.<br><span class="muted">성적서를 작성한 기기에서 열거나, 백업 파일을 복원하세요.</span></div></div>`; } };
App.Insp.printReports = printReports;

App.routes.inspect = { nav: 'inspect', render: renderForm };
App.routes.reports = { nav: 'reports', render: renderList };
App.routes.report = { nav: 'reports', render: renderDetail };
})();
