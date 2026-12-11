/* ============================================================
   배합표 작성 · 인쇄 / 배합표 관리대장 / 원자재 기준정보
   계산식은 기존 시스템(투입량 → 성분 안분 → PVC=100 PHR 정규화, 성분 밀도 기반 비중)과 동일
   ============================================================ */
(function () {
'use strict';
const { $, $$, esc, uid, today, nowStr, icon, fmtN } = App;
const CATS = [
  { key: 'pvc', label: 'PVC', dens: 1.4, c: '#4865c0' }, { key: 'dop', label: '가소제', dens: 1.0, c: '#f08a4b' },
  { key: 'filler', label: '충전제(경탄)', dens: 2.5, c: '#8a96a8' }, { key: 'znb', label: '붕산아연', dens: 2.67, c: '#c25ba5' },
  { key: 'mgoh', label: '수산화마그네슘', dens: 2.36, c: '#2bb3c0' }, { key: 'stab', label: '안정제', dens: 1.05, c: '#4fb36b' }, { key: 'pig', label: '안료', dens: 1.2, c: '#f6c945' },
];
const emptyR = () => ({ pvc: 0, dop: 0, filler: 0, znb: 0, mgoh: 0, stab: 0, pig: 0 });
function seed() {
  const m = (name, r, price, note = '') => ({ id: uid(), name, ...emptyR(), ...r, price, note });
  return [m('재벌 2T', { pvc: 100, dop: 28, filler: 122 }, 100), m('재벌 3T', { pvc: 100, dop: 31, filler: 209 }, 100), m('마명 1.65', { pvc: 100, dop: 42, filler: 120 }, 320), m('마명 1.80', { pvc: 100, dop: 35, filler: 180 }, 250),
    m('샤시', { pvc: 100, dop: 3 }, 950), m('하지', { pvc: 100, dop: 27, filler: 130 }, 100), m('0.7 PE폼', { pvc: 100, dop: 45, filler: 256 }, 100), m('(PE) 0.5 / 5.0T', { pvc: 100, dop: 41, filler: 273 }, 830),
    m('테코', { pvc: 100, dop: 8 }, 500), m('컴파운드', { pvc: 100, dop: 45, filler: 70 }, 900), m('투명', { pvc: 100, dop: 20 }, 460), m('PVC(원료)', { pvc: 100 }, 1000), m('DOTP(가소제)', { dop: 100 }, 1370),
    m('경탄(CaCO3)', { filler: 100 }, 40), m('안정제(분말)', { stab: 100 }, 1500, 'DS352 등'), m('액상안정제', { stab: 100 }, 3000), m('안료', { pig: 100 }, 1700, 'Black 901 등'), m('난연가소제(DPO)', { dop: 100 }, 4500),
    m('붕산아연(원료)', { znb: 100 }, 2000), m('수산화마그네슘(ATH)', { mgoh: 100 }, 1500)];
}
async function ensureMaterials() { if (!App.data.materials.length) for (const m of seed()) await App.DB.put('materials', m); }
function calc(items) {
  const tot = {}; CATS.forEach(c => tot[c.key] = 0); let price = 0;
  (items || []).forEach(it => { const r = it.recipe || emptyR(); const sum = CATS.reduce((a, c) => a + (+r[c.key] || 0), 0); const inp = +it.input || 0;
    if (sum > 0 && inp) CATS.forEach(c => { tot[c.key] += (+r[c.key] || 0) * inp / sum; }); price += inp * (+it.price || 0); });
  const mass = CATS.reduce((a, c) => a + tot[c.key], 0), vol = CATS.reduce((a, c) => a + tot[c.key] / c.dens, 0);
  const phr = {}; CATS.forEach(c => phr[c.key] = c.key === 'pvc' ? 100 : (tot.pvc > 0 ? tot[c.key] / (tot.pvc / 100) : 0));
  return { tot, mass, density: vol > 0 ? mass / vol : 0, phr, price, unit: mass > 0 ? price / mass : 0 };
}
const recipeOf = m => ({ pvc: m.pvc, dop: m.dop, filler: m.filler, znb: m.znb, mgoh: m.mgoh, stab: m.stab, pig: m.pig });
function nextReg() { const y = new Date().getFullYear(); const n = App.data.formulas.filter(f => f.regNo && f.regNo.startsWith(y + '-')).length + 1; return `${y}-${String(n).padStart(3, '0')}`; }
const ST = { active: ['정상', 'ok'], draft: ['작성중', 'gray'], '변경': ['변경', 'warn'], '삭제': ['삭제', 'ng'], '회수': ['회수', 'violet'] };

/* ---------- 작성 ---------- */
let S = null;
async function renderEditor(view, [id]) {
  await ensureMaterials();
  const src = id && App.data.formulas.find(f => f.id === id);
  if (src) S = JSON.parse(JSON.stringify(src));
  else { const fixed = ['PVC(원료)', 'DOTP(가소제)', '경탄(CaCO3)', '안정제(분말)'].map(n => App.data.materials.find(m => m.name === n)).filter(Boolean);
    S = { id: uid(), status: 'draft', machine: '', phrLabel: '', gubun: '', writeDate: today(), manager: '', distributor: '', note: '', items: fixed.map(m => ({ materialId: m.id, name: m.name, recipe: recipeOf(m), price: m.price, input: '' })) }; }
  const locked = S.status !== 'draft';
  App.setHeader(locked ? `배합표 ${S.regNo}` : '배합표 작성', locked ? `${ST[S.status][0]} · 배포 ${S.distributedAt || ''}` : '투입량 입력 → PHR · 비중 · 단가 자동 계산',
    `<a class="btn" href="#/ledger">${icon('book')}<span class="lbl">관리대장</span></a><button class="btn" id="f-print">${icon('print')}<span class="lbl">인쇄</span></button>`);
  const f = (k, l, ex = '') => `<div class="field"><label>${l}</label><input data-k="${k}" value="${esc(S[k] || '')}" ${ex} ${locked ? 'disabled' : ''}></div>`;
  const machines = [...new Set(['IN-LINE 1호기', 'IN-LINE 2호기', '중하지 1호기', '중하지 2호기', ...App.data.formulas.map(x => x.machine).filter(Boolean)])];
  view.innerHTML = `
  ${locked ? `<div class="banner ${S.status === 'active' ? '' : 'warn'}">${icon('info')}<div>배포 완료된 배합표는 수정할 수 없습니다. 내용을 바꾸려면 <b>변경 배포</b>를 누르세요 — 새 관리번호로 재배포되고 기존 배합표는 관리대장에 '변경'(두줄 취소선)으로 보존됩니다.${S.voidInfo ? `<br>처리: ${esc(S.voidInfo.type)} · ${esc(S.voidInfo.date)} · ${esc(S.voidInfo.by || '')} · ${esc(S.voidInfo.reason || '')}` : ''}</div></div>` : ''}
  <div class="card"><div class="card-h"><h3>기본 정보</h3>${S.regNo ? `<span class="pill blue">${esc(S.regNo)}</span>` : ''}</div><div class="card-b"><div class="fgrid">
    ${f('machine', '설비명 *', 'list="dl-mach"')}${f('phrLabel', '규격 / PHR 표기 *', 'placeholder="예: 35/380"')}<div class="field"><label>작성일자</label><input data-k="writeDate" type="date" value="${S.writeDate}" ${locked ? 'disabled' : ''}></div>
    ${f('manager', '담당자 *')}${f('distributor', '배포자')}${f('gubun', '구분(용도) *', 'placeholder="예: VIRGIN, 난연배합"')}<div class="field fspan2"><label>비고</label><input data-k="note" value="${esc(S.note || '')}" ${locked ? 'disabled' : ''}></div>
  </div><datalist id="dl-mach">${machines.map(m => `<option value="${esc(m)}">`).join('')}</datalist></div></div>
  <div class="grid g3" style="margin-bottom:18px">
    <div class="card span2" style="margin:0"><div class="card-h"><h3>투입 원자재</h3><div class="sp"></div>${locked ? '' : `<button class="btn sm" id="f-add">${icon('plus')} 원자재 추가</button>`}</div>
      <div class="tw"><table class="t" id="f-items"></table></div></div>
    <div class="card" style="margin:0"><div class="card-h"><h3>성분 구성</h3></div><div class="card-b"><div id="f-donut"></div></div></div>
  </div>
  <div class="card"><div class="card-h"><h3>계산 결과</h3><span class="hint">PVC = 100 기준 PHR 정규화</span></div><div class="card-b" id="f-res"></div></div>
  <div class="btns" style="justify-content:flex-end">
    ${!locked ? `${App.data.formulas.find(x => x.id === S.id) ? `<button class="btn danger" id="f-del" style="margin-right:auto">${icon('trash')} 삭제</button>` : ''}<button class="btn" id="f-save">${icon('save')} 임시저장</button><button class="btn grad" id="f-dist">배포 완료 → 관리대장 등록</button>`
      : S.status === 'active' ? `<button class="btn danger" id="f-void">삭제 / 회수 처리</button><button class="btn pri" id="f-change">변경 배포</button>` : ''}
  </div>`;
  $$('[data-k]', view).forEach(el => el.oninput = () => { S[el.dataset.k] = el.value; });
  drawItems(locked);
  if (!locked) { $('#f-add').onclick = () => { S.items.push({ materialId: '', name: '', recipe: emptyR(), price: 0, input: '' }); drawItems(false); };
    $('#f-save').onclick = () => save('draft'); $('#f-dist').onclick = () => save('active');
    if ($('#f-del')) $('#f-del').onclick = async () => { if (await App.confirm('작성중인 배합표를 삭제할까요?', '삭제', true)) { await App.DB.del('formulas', S.id); App.go('#/ledger'); } }; }
  if ($('#f-change')) $('#f-change').onclick = async () => { if (!(await App.confirm('새 관리번호로 변경 배포할 배합표를 작성합니다. 배포 완료 시 기존 배합표는 \'변경\' 처리됩니다.'))) return;
    const n = JSON.parse(JSON.stringify(S)); Object.assign(n, { id: uid(), regNo: null, status: 'draft', distributedAt: null, voidInfo: null, replaces: S.id, writeDate: today() }); await App.DB.put('formulas', n); App.go('#/formula/' + n.id); };
  if ($('#f-void')) $('#f-void').onclick = () => voidDlg(S);
  $('#f-print').onclick = () => printSheet(S);
}
function drawItems(locked) {
  const mats = App.data.materials; const r = calc(S.items); const tbl = $('#f-items');
  tbl.innerHTML = `<thead><tr><th>원자재</th><th class="num">투입량 (kg)</th><th class="num">비율</th><th class="num">단가 (원/kg)</th><th class="num">금액 (원)</th>${locked ? '' : '<th></th>'}</tr></thead><tbody>${S.items.map((it, i) => `<tr data-i="${i}">
    <td>${locked ? `<b>${esc(it.name)}</b>` : `<select class="inp" data-f="mat" style="min-width:160px">${!it.materialId ? '<option value="">선택</option>' : ''}${mats.map(m => `<option value="${m.id}" ${m.id === it.materialId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>`}</td>
    <td class="num">${locked ? fmtN(it.input, 3) : `<input class="inp" data-f="input" type="number" step="any" inputmode="decimal" value="${esc(it.input)}" style="width:110px;text-align:right">`}</td>
    <td class="num mono muted">${r.mass ? ((+it.input || 0) / r.mass * 100).toFixed(1) + '%' : '—'}</td><td class="num mono">${fmtN(it.price, 0)}</td><td class="num mono">${fmtN((+it.input || 0) * (+it.price || 0), 0)}</td>
    ${locked ? '' : `<td><button class="btn sm ghost" data-f="rm">✕</button></td>`}</tr>`).join('')}</tbody>
    <tfoot><tr><td><b>합계</b></td><td class="num"><b>${fmtN(r.mass, 3)}</b></td><td></td><td class="num muted">${fmtN(r.unit, 1)}</td><td class="num"><b>${fmtN(r.price, 0)}</b></td>${locked ? '' : '<td></td>'}</tr></tfoot>`;
  tbl.onchange = tbl.oninput = e => { const tr = e.target.closest('tr[data-i]'); if (!tr) return; const it = S.items[+tr.dataset.i];
    if (e.target.dataset.f === 'mat' && e.type === 'change') { const m = mats.find(x => x.id === e.target.value); if (m) Object.assign(it, { materialId: m.id, name: m.name, recipe: recipeOf(m), price: m.price }); drawItems(false); }
    if (e.target.dataset.f === 'input') { it.input = e.target.value; result(); const rr = calc(S.items); $$('tr[data-i]', tbl).forEach(t => { const x = S.items[+t.dataset.i]; t.children[2].textContent = rr.mass ? ((+x.input || 0) / rr.mass * 100).toFixed(1) + '%' : '—'; t.children[4].textContent = fmtN((+x.input || 0) * (+x.price || 0), 0); });
      const tf = tbl.tFoot.rows[0].children; tf[1].innerHTML = `<b>${fmtN(rr.mass, 3)}</b>`; tf[3].textContent = fmtN(rr.unit, 1); tf[4].innerHTML = `<b>${fmtN(rr.price, 0)}</b>`; } };
  tbl.onclick = e => { if (e.target.dataset.f === 'rm') { S.items.splice(+e.target.closest('tr').dataset.i, 1); drawItems(false); } };
  result();
}
function result() {
  const r = calc(S.items);
  $('#f-res').innerHTML = `<div class="grid g4" style="margin-bottom:14px">${[['총 투입량', fmtN(r.mass, 2), 'kg'], ['비중 (계산)', r.density ? r.density.toFixed(4) : '—', ''], ['kg당 단가', fmtN(r.unit, 1), '원'], ['총 금액', fmtN(r.price, 0), '원']].map(([l, v, u]) => `<div class="kpi"><div class="l">${l}</div><div class="v" style="font-size:22px">${v}<small>${u}</small></div></div>`).join('')}</div>
    <div class="tw"><table class="t"><thead><tr><th>성분</th><th class="num">질량 (kg)</th><th class="num">PHR</th><th class="num">구성비</th><th class="num">밀도</th></tr></thead><tbody>${CATS.map(c => `<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${c.c};margin-right:6px"></i>${c.label}</td><td class="num mono">${fmtN(r.tot[c.key], 3)}</td><td class="num mono"><b>${r.tot.pvc ? r.phr[c.key].toFixed(2) : '—'}</b></td><td class="num mono">${r.mass ? (r.tot[c.key] / r.mass * 100).toFixed(2) + '%' : '—'}</td><td class="num muted">${c.dens}</td></tr>`).join('')}</tbody></table></div>`;
  const el = $('#f-donut'); el._w = 0; Charts.mount(el, Charts.donut, { parts: CATS.map(c => ({ label: c.label, value: +r.tot[c.key].toFixed(2), color: c.c })).filter(p => p.value > 0), center: r.density ? r.density.toFixed(3) : '—', centerLabel: '비중', height: 230 });
}
async function save(status) {
  if (status === 'active') {
    if (!S.machine || !S.phrLabel || !S.gubun || !S.manager) { App.toast('설비명 · 규격/PHR · 구분 · 담당자는 필수입니다', 'err'); return; }
    if (!S.items.some(i => +i.input > 0)) { App.toast('투입량을 입력하세요', 'err'); return; }
    if (!(await App.confirm('배포 완료 처리하면 관리대장에 등록되고 더 이상 수정할 수 없습니다. 계속할까요?'))) return;
    S.regNo = nextReg(); S.status = 'active'; S.distributedAt = nowStr();
    if (S.replaces) { const old = App.data.formulas.find(x => x.id === S.replaces); if (old && old.status === 'active') { old.status = '변경'; old.voidInfo = { type: '변경', date: today(), by: S.manager, reason: `→ ${S.regNo} 로 변경`, replacedBy: S.id }; await App.DB.put('formulas', old); } }
  }
  S.calc = calc(S.items); S.updatedAt = nowStr(); if (!S.createdAt) S.createdAt = nowStr();
  await App.DB.put('formulas', S);
  App.toast(status === 'active' ? `배포 완료 · 관리번호 ${S.regNo}` : '임시저장 했습니다', 'ok');
  if (location.hash === '#/formula/' + S.id) App.route(); else App.go('#/formula/' + S.id);
}
function voidDlg(s) {
  const md = App.modal({ title: '삭제 / 회수 처리', body: `<div class="fgrid"><div class="field"><label>처리 구분</label><select id="v1"><option>회수</option><option>삭제</option></select></div><div class="field"><label>처리일</label><input id="v2" type="date" value="${today()}"></div><div class="field"><label>처리자 *</label><input id="v3"></div><div class="field" style="grid-column:1/-1"><label>사유</label><input id="v4"></div></div><div class="help muted" style="margin-top:8px;font-size:12px">원본은 보존되며 관리대장에 두줄 취소선으로 표시됩니다.</div>`, foot: '<button class="btn" data-close>취소</button><button class="btn danger" data-ok>처리</button>' });
  md.el.querySelector('[data-ok]').onclick = async () => { if (!$('#v3').value.trim()) { App.toast('처리자를 입력하세요', 'err'); return; }
    s.status = $('#v1').value; s.voidInfo = { type: s.status, date: $('#v2').value, by: $('#v3').value, reason: $('#v4').value }; await App.DB.put('formulas', s); md.close(); App.route(); };
}
function printSheet(s) {
  const r = calc(s.items);
  const body = `<table class="info"><tr><th>관리번호</th><td>${esc(s.regNo || '(미배포)')}</td><th>설비명</th><td>${esc(s.machine)}</td><th>규격/PHR</th><td>${esc(s.phrLabel)}</td></tr><tr><th>작성일자</th><td>${esc(s.writeDate)}</td><th>구분</th><td>${esc(s.gubun)}</td><th>비고</th><td>${esc(s.note)}</td></tr></table>
    <div class="sec">투입 원자재</div><table><tr><th>No</th><th>원자재</th><th>투입량 (kg)</th><th>비율</th><th>단가 (원/kg)</th><th>금액 (원)</th></tr>${s.items.filter(i => i.name).map((i, k) => `<tr><td>${k + 1}</td><td style="text-align:left">${esc(i.name)}</td><td>${fmtN(i.input, 3)}</td><td>${r.mass ? ((+i.input || 0) / r.mass * 100).toFixed(1) + '%' : ''}</td><td>${fmtN(i.price, 0)}</td><td>${fmtN((+i.input || 0) * (+i.price || 0), 0)}</td></tr>`).join('')}
      <tr><th colspan="2">합계</th><th>${fmtN(r.mass, 3)}</th><th>100%</th><th>${fmtN(r.unit, 1)}</th><th>${fmtN(r.price, 0)}</th></tr></table>
    <div class="sec">성분별 PHR (PVC = 100)</div><table><tr>${CATS.map(c => `<th>${c.label}</th>`).join('')}<th>비중</th></tr><tr>${CATS.map(c => `<td>${r.tot.pvc ? r.phr[c.key].toFixed(2) : '-'}</td>`).join('')}<td><b>${r.density.toFixed(4)}</b></td></tr></table>
    <div class="doc-sign"><table><tr><th rowspan="2" style="width:28px">결<br>재</th><th>담당</th><th>배포</th><th>확인</th></tr><tr><td><b>${esc(s.manager)}</b></td><td>${esc(s.distributor)}</td><td></td></tr></table></div>`;
  App.print(App.docHTML({ title: '배 합 표', sub: 'FORMULATION SHEET', no: `관리번호 <b>${esc(s.regNo || '-')}</b><br>상태 ${ST[s.status][0]}<br>배포 ${esc(s.distributedAt || '-')}`, body }));
}

/* ---------- 관리대장 ---------- */
const LF = { q: '', s: '' };
function renderLedger(view) {
  App.setHeader('배합표 관리대장', '배포 이력 · 변경 · 삭제 · 회수 (원본 보존)', `<button class="btn" id="lg-csv">${icon('down')}<span class="lbl">엑셀(CSV)</span></button><button class="btn" id="lg-print">${icon('print')}<span class="lbl">대장 인쇄</span></button><a class="btn pri" href="#/formula">${icon('plus')}<span class="lbl">새 배합표</span></a>`);
  view.innerHTML = `<div class="card"><div class="card-b" style="padding:12px 14px"><div class="filters"><input class="inp" id="lg-q" placeholder="관리번호 · 설비명 · 구분 · 담당자" style="flex:1;min-width:200px" value="${esc(LF.q)}">
    <select class="inp" id="lg-s"><option value="">전체 상태</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${LF.s === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div></div></div>
    <div class="card"><div class="tw"><table class="t" id="lg-t"></table></div></div>`;
  const list = () => { const q = LF.q.toLowerCase(); return [...App.data.formulas].filter(f => (!LF.s || f.status === LF.s) && (!q || [f.regNo, f.machine, f.gubun, f.manager, f.phrLabel].join(' ').toLowerCase().includes(q))).sort((a, b) => (b.regNo || 'zzzz').localeCompare(a.regNo || 'zzzz')); };
  const draw = () => { const l = list(); $('#lg-t').innerHTML = `<thead><tr><th>관리번호</th><th>작성일</th><th>설비명</th><th>규격/PHR</th><th>구분</th><th class="num">비중</th><th class="num">kg당 단가</th><th>담당자</th><th>배포자</th><th>비고</th><th>상태</th></tr></thead><tbody>${l.map(f => { const c = f.calc || calc(f.items); const v = ['변경', '삭제', '회수'].includes(f.status);
      return `<tr class="click ${v ? 'void' : ''}" data-id="${f.id}"><td><b>${esc(f.regNo || '—')}</b></td><td>${esc(f.writeDate)}</td><td>${esc(f.machine)}</td><td>${esc(f.phrLabel)}</td><td>${esc(f.gubun)}</td><td class="num mono">${c.density ? c.density.toFixed(4) : '—'}</td><td class="num mono">${fmtN(c.unit, 1)}</td><td>${esc(f.manager)}</td><td>${esc(f.distributor)}</td><td>${esc(f.note)}${f.voidInfo ? ` <span class="muted">(${esc(f.voidInfo.reason || f.voidInfo.type)})</span>` : ''}</td><td style="text-decoration:none"><span class="pill ${ST[f.status][1]}">${ST[f.status][0]}</span></td></tr>`; }).join('') || `<tr><td colspan="11"><div class="empty">${icon('book')}등록된 배합표가 없습니다</div></td></tr>`}</tbody>`; };
  $('#lg-t').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) App.go('#/formula/' + tr.dataset.id); };
  $('#lg-q').oninput = e => { LF.q = e.target.value; draw(); }; $('#lg-s').onchange = e => { LF.s = e.target.value; draw(); };
  $('#lg-csv').onclick = () => App.csv(`KDF_배합표관리대장_${today()}.csv`, [['관리번호', '작성일', '설비명', '규격/PHR', '구분', '비중', 'kg당단가', '담당자', '배포자', '비고', '상태', '처리사유', ...CATS.map(c => c.label + ' PHR')], ...list().map(f => { const c = f.calc || calc(f.items); return [f.regNo, f.writeDate, f.machine, f.phrLabel, f.gubun, c.density?.toFixed(4), c.unit?.toFixed(1), f.manager, f.distributor, f.note, ST[f.status][0], f.voidInfo?.reason || '', ...CATS.map(k => c.tot?.pvc ? c.phr[k.key].toFixed(2) : '')]; })]);
  $('#lg-print').onclick = () => { const l = list().filter(f => f.status !== 'draft');
    App.print(App.docHTML({ title: '배합표 관리대장', sub: 'FORMULATION LEDGER', no: `총 ${l.length}건<br>기준일 ${today()}`, body: `<table><tr><th>No</th><th>관리번호</th><th>일자</th><th>설비명</th><th>PHR</th><th>구분</th><th>담당자</th><th>배포자</th><th>비고</th><th>상태</th></tr>${l.map((f, i) => `<tr style="${['변경', '삭제', '회수'].includes(f.status) ? 'text-decoration:line-through double;color:#888' : ''}"><td>${i + 1}</td><td>${esc(f.regNo)}</td><td>${esc(f.writeDate)}</td><td>${esc(f.machine)}</td><td>${esc(f.phrLabel)}</td><td>${esc(f.gubun)}</td><td>${esc(f.manager)}</td><td>${esc(f.distributor)}</td><td>${esc(f.note)}</td><td>${ST[f.status][0]}</td></tr>`).join('')}</table>` })); };
  draw();
}

/* ---------- 원자재 기준정보 ---------- */
async function renderMaterials(view) {
  await ensureMaterials();
  App.setHeader('원자재 기준정보', '원자재별 성분비(PVC=100 기준) · 단가', `<button class="btn pri" id="mt-add">${icon('plus')}<span class="lbl">원자재 추가</span></button>`);
  view.innerHTML = `<div class="card"><div class="tw"><table class="t" id="mt-t"></table></div></div>`;
  const draw = () => { $('#mt-t').innerHTML = `<thead><tr><th>원자재명</th>${CATS.map(c => `<th class="num">${c.label}</th>`).join('')}<th class="num">단가 (원/kg)</th><th>비고</th></tr></thead><tbody>${[...App.data.materials].sort((a, b) => a.name.localeCompare(b.name)).map(m => `<tr class="click" data-id="${m.id}"><td><b>${esc(m.name)}</b></td>${CATS.map(c => `<td class="num mono">${m[c.key] || ''}</td>`).join('')}<td class="num mono">${fmtN(m.price, 0)}</td><td class="muted">${esc(m.note || '')}</td></tr>`).join('')}</tbody>`; };
  const edit = m => { const isNew = !m; m = m ? { ...m } : { id: uid(), name: '', ...emptyR(), price: 0, note: '' };
    const md = App.modal({ title: isNew ? '원자재 추가' : '원자재 수정', body: `<div class="fgrid"><div class="field fspan2"><label>원자재명 *</label><input data-k="name" value="${esc(m.name)}"></div>${CATS.map(c => `<div class="field"><label>${c.label}</label><input data-k="${c.key}" type="number" step="any" value="${m[c.key] || 0}"></div>`).join('')}<div class="field"><label>단가 (원/kg)</label><input data-k="price" type="number" value="${m.price || 0}"></div><div class="field fspan2"><label>비고</label><input data-k="note" value="${esc(m.note || '')}"></div></div>`,
      foot: `${isNew ? '' : '<button class="btn danger" data-del style="margin-right:auto">삭제</button>'}<button class="btn" data-close>취소</button><button class="btn pri" data-ok>저장</button>` });
    md.el.querySelector('[data-ok]').onclick = async () => { $$('[data-k]', md.el).forEach(el => m[el.dataset.k] = el.type === 'number' ? +el.value || 0 : el.value); if (!m.name.trim()) { App.toast('원자재명을 입력하세요', 'err'); return; } await App.DB.put('materials', m); md.close(); draw(); };
    const d = md.el.querySelector('[data-del]'); if (d) d.onclick = async () => { await App.DB.del('materials', m.id); md.close(); draw(); }; };
  $('#mt-t').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) edit(App.data.materials.find(m => m.id === tr.dataset.id)); };
  $('#mt-add').onclick = () => edit(null);
  draw();
}
App.routes.formula = { nav: 'formula', render: renderEditor };
App.routes.ledger = { nav: 'ledger', render: renderLedger };
App.routes.materials = { nav: 'materials', render: renderMaterials };
})();
