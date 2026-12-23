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
const MACHINES = ['인라인1호기(아산)', '인라인2호기(보령)', '인라인3호기(보령)', '인라인4호기(보령)', '중하지1호기(아산)', '중하지2호기(보령)', '중하지3호기(보령)', '투명1호기(아산)', '투명2호기(보령)'];
const emptyR = () => ({ pvc: 0, dop: 0, filler: 0, znb: 0, mgoh: 0, stab: 0, pig: 0 });
/* 원자재 기준정보는 KDF 기준으로 직접 등록 (기존 사이트의 시드 데이터는 KDF 기준과 달라 제거)
   예전 버전에서 자동으로 들어간 시드 원자재는 한 번만 정리한다 */
const OLD_SEED = ['재벌 2T','재벌 3T','마명 1.65','마명 1.80','샤시','하지','0.7 PE폼','(PE) 0.5 / 5.0T','테코','컴파운드','투명','PVC(원료)','DOTP(가소제)','경탄(CaCO3)','안정제(분말)','액상안정제','안료','난연가소제(DPO)','붕산아연(원료)','수산화마그네슘(ATH)'];
async function ensureMaterials() {
  const st = App.data.settings;
  /* KDF 기본 원자재: 재벌(보령 KDF / 아산 KDF) — 성분비는 PVC=100 기준 */
  /* 단가표(원부자재)에 없는 KDF 자체 원자재라 항상 있어야 함 — 없으면 다시 만들고, 기기마다 따로 생긴 중복은 하나로 정리 */
  for (const [name, filler] of [['보령 KDF', 224], ['아산 KDF', 175]]) {
    const fid = name.startsWith('보령') ? 'mat-jaebul-boryeong' : 'mat-jaebul-asan';
    const same = App.data.materials.filter(m => m.cat === '재벌' && m.name === name);
    if (!same.length) { await App.DB.put('materials', { id: fid, cat: '재벌', name, ...emptyR(), pvc: 100, dop: 35.51, filler, price: 0, note: `PVC 100 · 가소제 35.51 · FILLER ${filler} (합 ${(135.51 + filler).toFixed(2)})`, kdf: true, builtin: true }); continue; }
    const keep = same.find(m => m.id === fid) || same[0];
    for (const d of same.filter(m => m !== keep && m.builtin)) {
      if (Array.isArray(st.formulaDefaults)) st.formulaDefaults = st.formulaDefaults.map(v => v === 'm:' + d.id ? 'm:' + keep.id : v);
      await App.DB.del('materials', d.id);
    }
  }
  if (!st.jaebulSeeded) { st.jaebulSeeded = true; await App.DB.saveSettings(); }
  if (st.seedCleared) return;
  for (const m of App.data.materials.filter(x => OLD_SEED.includes(x.name) && !x.kdf)) await App.DB.del('materials', m.id);
  st.seedCleared = true; await App.DB.saveSettings();
}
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
  else S = { id: uid(), status: 'draft', machine: '', phrLabel: '', gubun: '', writeDate: today(), manager: '', distributor: '', note: '', items: [{ materialId: '', name: '', recipe: emptyR(), price: 0, input: '' }] };
  const locked = S.status !== 'draft';
  await loadPB();
  if (!src && !S._def) { S._def = 1; const rows = await buildDefaultRows(); if (rows.length) S.items = [...rows, { materialId: '', name: '', recipe: emptyR(), price: 0, input: '' }]; }
  if (!locked) S.items.forEach(i => { const m = App.data.materials.find(x => x.id === i.materialId); if (m) i.price = m.price; });
  App.setHeader(locked ? `배합표 ${S.regNo}` : '배합표 작성', locked ? `${ST[S.status][0]} · 배포 ${S.distributedAt || ''}` : '투입량 입력 → PHR · 비중 · 단가 자동 계산',
    `<a class="btn" href="#/ledger">${icon('book')}<span class="lbl">관리대장</span></a><button class="btn" id="f-print">${icon('print')}<span class="lbl">인쇄</span></button>`);
  const f = (k, l, ex = '') => `<div class="field"><label>${l}</label><input data-k="${k}" value="${esc(S[k] || '')}" ${ex} ${locked ? 'disabled' : ''}></div>`;
  const machines = MACHINES.includes(S.machine) || !S.machine ? MACHINES : [S.machine, ...MACHINES];
  view.innerHTML = `
  ${!locked && !App.data.materials.length && !PB.book ? `<div class="banner warn">${icon('info')}<div>등록된 원자재가 없습니다. 먼저 <a href="#/materials"><b>원자재 기준정보</b></a>에 KDF 기준 원자재(성분비 · 단가)를 등록해 주세요.</div></div>` : ''}
  ${locked ? `<div class="banner ${S.status === 'active' ? '' : 'warn'}">${icon('info')}<div>배포 완료된 배합표는 수정할 수 없습니다. 내용을 바꾸려면 <b>변경 배포</b>를 누르세요 — 새 관리번호로 재배포되고 기존 배합표는 관리대장에 '변경'(두줄 취소선)으로 보존됩니다.${S.voidInfo ? `<br>처리: ${esc(S.voidInfo.type)} · ${esc(S.voidInfo.date)} · ${esc(S.voidInfo.by || '')} · ${esc(S.voidInfo.reason || '')}` : ''}</div></div>` : ''}
  <div class="card"><div class="card-h"><h3>기본 정보</h3>${S.regNo ? `<span class="pill blue">${esc(S.regNo)}</span>` : ''}</div><div class="card-b"><div class="fgrid">
    <div class="field"><label>설비명 *</label><select data-k="machine" ${locked ? 'disabled' : ''}><option value="">선택</option>${machines.map(m => `<option ${S.machine === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div>${f('phrLabel', '규격 / PHR 표기 *', 'placeholder="예: 35/380"')}<div class="field"><label>작성일자</label><input data-k="writeDate" type="date" value="${S.writeDate}" ${locked ? 'disabled' : ''}></div>
    ${f('manager', '담당자 *')}${f('distributor', '배포자')}${f('gubun', '구분(용도) *', 'placeholder="예: VIRGIN, 난연배합"')}<div class="field fspan2"><label>비고</label><input data-k="note" value="${esc(S.note || '')}" ${locked ? 'disabled' : ''}></div>
  </div><datalist id="dl-mach">${machines.map(m => `<option value="${esc(m)}">`).join('')}</datalist></div></div>
  <div class="grid g3" style="margin-bottom:18px">
    <div class="card span2" style="margin:0"><div class="card-h"><h3>투입 원자재</h3>${!locked && PB.book ? `<span class="hint">단가: ${esc(PB.book.month)} 단가표 기준 (<a href="#/materials">원자재 기준정보</a>)</span>` : ''}<div class="sp"></div>${locked ? '' : `<button class="btn sm ghost" id="f-def" title="지금 구성을 새 배합표 기본값으로">기본값으로 저장</button><button class="btn sm" id="f-add">${icon('plus')} 원자재 추가</button>`}</div>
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
  if (!locked && $('#f-def')) $('#f-def').onclick = async () => { const vals = S.items.filter(i => i.materialId).map(i => { const m = App.data.materials.find(x => x.id === i.materialId); return m?.priceKey ? 'p:' + m.priceKey : 'm:' + i.materialId; });
    if (!vals.length) { App.toast('원자재를 먼저 고르세요', 'err'); return; } if (!await App.confirm(`지금 고른 원자재 ${vals.length}개를 새 배합표의 기본 구성으로 저장할까요?`)) return; App.data.settings.formulaDefaults = vals; await App.DB.saveSettings(); App.toast('기본 구성을 저장했습니다', 'ok'); };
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
  const a = document.activeElement, at = tbl.contains(a) && ['cat', 'sub', 'input'].includes(a.dataset.f) && [a.closest('tr').dataset.i, a.dataset.f];   // 다시 그려도 커서 유지
  tbl.innerHTML = `<thead><tr><th>원자재</th><th class="num">투입량 (kg)</th><th class="num">비율</th><th class="num">단가 (원/kg)</th><th class="num">금액 (원)</th>${locked ? '' : '<th></th>'}</tr></thead><tbody>${S.items.map((it, i) => `<tr data-i="${i}">
    <td>${locked ? `<b>${esc(it.name)}</b>` : (() => { const m = mats.find(x => x.id === it.materialId); const cat = it.cat || (m ? matCat(m) : ''); const cats = catList();
      return `<div class="mat2"><select class="inp" data-f="cat"><option value="">대분류</option>${cats.map(c => `<option value="${esc(c)}" ${catLabel(c) === catLabel(cat) ? 'selected' : ''}>${esc(catLabel(c))}</option>`).join('')}</select><select class="inp" data-f="sub" ${cat ? '' : 'disabled'}><option value="">${cat ? '중분류 선택' : '← 대분류 먼저'}</option>${cat ? subOptions(cat, it.materialId) : ''}</select></div>`; })()}</td>
    <td class="num">${locked ? fmtN(it.input, 3) : `<input class="inp" data-f="input" type="number" step="any" inputmode="decimal" value="${esc(it.input)}" style="width:110px;text-align:right">`}</td>
    <td class="num mono muted">${r.mass ? ((+it.input || 0) / r.mass * 100).toFixed(1) + '%' : '—'}</td><td class="num mono">${fmtN(it.price, 0)}</td><td class="num mono">${fmtN((+it.input || 0) * (+it.price || 0), 0)}</td>
    ${locked ? '' : `<td><button class="btn sm ghost" data-f="rm">✕</button></td>`}</tr>`).join('')}</tbody>
    <tfoot><tr><td><b>합계</b></td><td class="num"><b>${fmtN(r.mass, 3)}</b></td><td></td><td class="num muted">${fmtN(r.unit, 1)}</td><td class="num"><b>${fmtN(r.price, 0)}</b></td>${locked ? '' : '<td></td>'}</tr></tfoot>`;
  if (at) $(`tr[data-i="${at[0]}"] [data-f="${at[1]}"]`, tbl)?.focus();
  tbl.onchange = tbl.oninput = e => { const tr = e.target.closest('tr[data-i]'); if (!tr) return; const it = S.items[+tr.dataset.i];
    if (e.target.dataset.f === 'cat' && e.type === 'change') { it.cat = e.target.value; Object.assign(it, { materialId: '', name: '', recipe: emptyR(), price: 0 }); drawItems(false); return; }
    if (e.target.dataset.f === 'sub' && e.type === 'change') { const v = e.target.value; if (!v) return; ensureMaterialFor(v).then(m => { if (m) { Object.assign(it, { materialId: m.id, name: m.name, cat: matCat(m), recipe: recipeOf(m), price: m.price }); App.toast(`${m.name} · ${fmtN(m.price, 0)}원/kg 적용`, 'ok'); } drawItems(false); }); return; }
    if (e.target.dataset.f === 'input') { it.input = e.target.value; result(); const rr = calc(S.items); $$('tr[data-i]', tbl).forEach(t => { const x = S.items[+t.dataset.i]; t.children[2].textContent = rr.mass ? ((+x.input || 0) / rr.mass * 100).toFixed(1) + '%' : '—'; t.children[4].textContent = fmtN((+x.input || 0) * (+x.price || 0), 0); });
      const tf = tbl.tFoot.rows[0].children; tf[1].innerHTML = `<b>${fmtN(rr.mass, 3)}</b>`; tf[3].textContent = fmtN(rr.unit, 1); tf[4].innerHTML = `<b>${fmtN(rr.price, 0)}</b>`; } };
  tbl.onclick = e => { if (e.target.dataset.f === 'rm') { S.items.splice(+e.target.closest('tr').dataset.i, 1); drawItems(false); } };
  result();
}
function result() {
  const r = calc(S.items);
  $('#f-res').innerHTML = `<div class="grid g4" style="margin-bottom:14px">${[['총 투입량', fmtN(r.mass, 2), 'kg'], ['비중 (계산)', r.density ? r.density.toFixed(4) : '—', ''], ['kg당 단가', fmtN(r.unit, 1), '원'], ['총 금액', fmtN(r.price, 0), '원']].map(([l, v, u]) => `<div class="kpi"><div class="l">${l}</div><div class="v" style="font-size:22px">${v}<small>${u}</small></div></div>`).join('')}</div>
    <div class="tw"><table class="t"><thead><tr><th>성분</th><th class="num">질량 (kg)</th><th class="num">PHR</th><th class="num">구성비</th><th class="num">밀도</th></tr></thead><tbody>${CATS.map(c => `<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${c.c};margin-right:6px"></i>${c.label}</td><td class="num mono">${fmtN(r.tot[c.key], 3)}</td><td class="num mono"><b>${r.tot.pvc ? r.phr[c.key].toFixed(2) : '—'}</b></td><td class="num mono">${r.mass ? (r.tot[c.key] / r.mass * 100).toFixed(2) + '%' : '—'}</td><td class="num muted">${c.dens}</td></tr>`).join('')}</tbody></table></div>`;
  const el = $('#f-donut'); el._w = 0; const first = !el._once; el._once = 1; Charts.mount(el, Charts.donut, { parts: CATS.map(c => ({ label: c.label, value: +r.tot[c.key].toFixed(2), color: c.c })).filter(p => p.value > 0), center: r.density ? r.density.toFixed(3) : '—', centerLabel: '비중', height: 230 }, first);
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
/* ---------- 원자재 단가표 (구매팀 월별 엑셀 → 가져오기 → 연결된 원자재 단가 자동 갱신) ----------
   저장: kv 'priceBook' = { month, file, importedAt, items:[{key, sheet, cat, vendor, name, spec, price, unit, note, since}] }, kv 'priceBookPrev' = 직전 단가표 */
const PB = { book: null, prev: null, loaded: false, q: '', sheet: '' };
window.addEventListener('kdf-remote', e => { if (e.detail && e.detail.store === 'kv' && /^priceBook/.test(e.detail.id)) PB.loaded = false; });
async function loadPB() {
  if (PB.loaded) return; PB.book = await App.DB.getKV('priceBook'); PB.prev = await App.DB.getKV('priceBookPrev'); PB.loaded = true;
  /* 예전에 가져온 인쇄지·박스 등 원부자재가 아닌 단가 정리 (원부자재만 유지) */
  for (const [k, b] of [['priceBook', PB.book], ['priceBookPrev', PB.prev]]) {
    /* 원부자재 = 목록형(list) 항목 또는 시트 이름에 원부자재/원자재 (예전 버전으로 가져온 단가표는 list 표시가 없음) */
    const keep = i => i.list || /원부자재|원자재/.test(i.sheet || '');
    if (!b || !b.items || b.items.every(keep) || !b.items.some(keep)) continue;
    const drop = new Set(b.items.filter(i => !keep(i)).map(i => i.key)); b.items = b.items.filter(keep); await App.DB.setKV(k, b);
    if (k !== 'priceBook') continue;
    for (const m of App.data.materials.filter(x => x.priceKey && drop.has(x.priceKey))) {
      if (m.auto) { await App.DB.del('materials', m.id); App.data.materials = App.data.materials.filter(x => x !== m); }
      else { delete m.priceKey; await App.DB.put('materials', m); }
    }
  }
}
const pnorm = s => String(s ?? '').toLowerCase().replace(/\s+/g, '');
const pkey = it => [it.cat, it.vendor, it.name, it.spec].map(pnorm).join('|');
const plabel = it => [it.cat, it.vendor, it.name, it.spec].filter(Boolean).join(' · ');
const priceNum = v => { if (typeof v === 'number') return v > 0 ? { p: v } : null; const s = String(v ?? '').trim(); const m = s.match(/^([\d,]+(?:\.\d+)?)\s*(?:원)?\s*(?:\/\s*([a-zA-Z가-힣]+))?$/); if (!m) return null; const p = +m[1].replace(/,/g, ''); return p > 0 ? { p, unit: m[2] || '' } : null; };
const isTier = s => /~|이상|이하|미만|초과/.test(s) && /\d/.test(s);
const baseName = n => String(n).replace(/\s*\(.*?\)\s*/g, '').trim();
function parsePriceBook(wb) {
  const V = App.xlCellVal; const out = [];
  wb.eachSheet(ws => {
    const sheet = ws.name.trim(); const rows = ws.rowCount, cols = Math.min(ws.columnCount || 30, 60);
    const g = (r, c) => r >= 1 && c >= 1 ? V(ws.getRow(r).getCell(c).value) : '';
    const items = [];
    /* ① 목록형: 머리글에 '단가' 가 있는 표 (원부자재) */
    let hr = 0, hc = {};
    for (let r = 1; r <= Math.min(12, rows) && !hr; r++) { const hs = Array.from({ length: cols }, (_, i) => pnorm(g(r, i + 1))); if (hs.includes('단가') && hs.some(h => h === '구분' || h === '업체' || h === '업체명' || h === '품명' || h === '품목')) hr = r; }
    if (hr) {
      for (let c = 1; c <= cols; c++) { const h = pnorm(g(hr, c)); if (!h) continue; if (h === '구분') hc.cat = c; else if (h.startsWith('업체')) hc.vendor = c; else if (h.startsWith('규격')) hc.spec = c; else if (h === '단가') hc.price = c; else if (h.startsWith('비고')) hc.note = c; else if (h.startsWith('품명') || h.startsWith('품목')) hc.name = c; else if (h.startsWith('단위')) hc.unit = c; }
      if (!hc.name) { const lo = hc.vendor || hc.cat || 0, hi = hc.spec || hc.price; for (let c = lo + 1; c < hi; c++) { hc.name = c; break; } }
      let cat = '', vendor = '';
      for (let r = hr + 1; r <= rows; r++) {
        const c0 = hc.cat ? g(r, hc.cat) : '', v0 = hc.vendor ? g(r, hc.vendor) : '';
        if (c0) { cat = c0; if (!v0) vendor = ''; } if (v0) vendor = v0;
        const pr = priceNum(ws.getRow(r).getCell(hc.price).value); if (!pr) continue;
        let name = hc.name ? g(r, hc.name) : ''; if (!name || name === '`') { for (let k = r - 1; k > hr; k--) { const x = g(k, hc.name); if (x && x !== '`') { name = x; break; } } }
        items.push({ list: true, sheet, cat, vendor, name, spec: hc.spec ? g(r, hc.spec) : '', price: pr.p, unit: (hc.unit ? g(r, hc.unit) : '') || pr.unit || '', note: hc.note ? g(r, hc.note) : '' });
      }
    } else {
      /* ② 표(매트릭스)형: 행 = 규격/모델, 열 = 업체 (인쇄지 · 박스 · 파렛트 등) */
      const isNumCell = (r, c) => typeof ws.getRow(r).getCell(c).value === 'number' || (ws.getRow(r).getCell(c).value && typeof ws.getRow(r).getCell(c).value === 'object' && typeof ws.getRow(r).getCell(c).value.result === 'number');
      let d = 0; for (let r = 1; r <= Math.min(rows, 15) && !d; r++) { let n = 0; for (let c = 2; c <= cols; c++) if (isNumCell(r, c)) n++; if (n >= 2 && r > 1) d = r; }
      if (!d) return;
      const cnt = r => { let n = 0; for (let c = 1; c <= cols; c++) if (g(r, c)) n++; return n; };
      let vr = d - 1, sr = 0; if (d - 2 >= 1 && cnt(d - 2) >= Math.max(3, cnt(d - 1) * 0.5) && !/인상|적용/.test(g(d - 2, 1))) { vr = d - 2; sr = d - 1; }
      const titleRow = vr - 1 >= 1 ? vr - 1 : 0;
      const since = {}; for (let r = 1; r < vr; r++) if (/인상|적용일|기준일/.test(g(r, 1))) for (let c = 2; c <= cols; c++) { const t = g(r, c); if (t) since[c] = t; }
      /* 블록: 머리글이 비어 있는 열로 구분 */
      const blocks = []; let cur = null;
      for (let c = 1; c <= cols + 1; c++) { const t = c <= cols ? g(vr, c) : ''; if (t) { if (!cur) { cur = { a: c, b: c }; blocks.push(cur); } else cur.b = c; } else cur = null; }
      for (const B of blocks) {
        const lc = B.a; let cat = baseName(sheet);
        if (titleRow) for (let c = B.a; c >= 1; c--) { const t = g(titleRow, c); if (t && !/인상|적용/.test(g(titleRow, 1))) { cat = t.replace(/\s*단가표\s*/, '').trim() || cat; break; } }
        let label = '';
        for (let r = vr + (sr ? 2 : 1); r <= rows; r++) {
          const L = g(r, lc); if (L) label = L;
          const tier = {}, ovr = {};
          for (let c = lc + 1; c <= B.b; c++) { const t = g(r, c); if (!t || priceNum(ws.getRow(r).getCell(c).value)) continue; const vh = g(vr, c); if (isTier(t)) tier[vh] = t; else ovr[vh] = t; }
          for (let c = lc + 1; c <= B.b; c++) {
            const raw = ws.getRow(r).getCell(c).value; const t = V(raw); if (!t) continue;
            const pr = priceNum(raw); if (!pr) continue;
            if (!label) continue;
            const vendor = g(vr, c); const sub = sr ? g(sr, c) : '';
            if (/^(no|번호)$/i.test(vendor)) continue;
            const spec = [ovr[vendor] || '', sub && sub !== vendor && !/단가/.test(sub) ? sub : '', tier[vendor] || ''].filter(Boolean).join(' · ');
            items.push({ sheet, cat, vendor, name: L || label, spec, price: pr.p, unit: pr.unit || '', note: '', since: since[c] || (sr ? '' : '') });
          }
        }
      }
    }
    items.forEach(it => { it.key = pkey(it); });
    /* 원자재 기준정보에는 원부자재(목록형 시트)만 — 인쇄지·박스·파렛트 등 표형 시트는 가져오지 않음 */
    const raw = items.filter(i => i.list);
    if (raw.length && !/\(x\)/i.test(sheet)) out.push({ sheet, items: raw, excluded: false });
  });
  /* 같은 이름의 시트가 여러 개면(예: 인쇄지 / 인쇄지(10.19)) 날짜 표기가 있는 최신 시트만 기본 선택 */
  const byBase = {}; out.forEach(s => (byBase[baseName(s.sheet)] = byBase[baseName(s.sheet)] || []).push(s));
  Object.values(byBase).forEach(arr => { if (arr.length > 1) arr.forEach(s => { if (!/\(.*\d.*\)/.test(s.sheet)) s.excluded = true; }); });
  return out;
}
const monthFromName = n => { const m = String(n).match(/(\d{2,4})\s*년\s*(\d{1,2})\s*월/); if (!m) return ''; const y = m[1].length === 2 ? '20' + m[1] : m[1]; return `${y}-${String(m[2]).padStart(2, '0')}`; };
function priceImportDialog(after) {
  const md = App.modal({ title: '원자재 단가표 엑셀 가져오기', wide: true, body: `
    <div class="imp-drop" id="pi-drop">${icon('up')}<b>구매팀 단가표 엑셀(.xlsx)을 선택하거나 여기로 끌어다 놓으세요</b><span class="muted">원부자재 시트의 단가만 읽고(인쇄지·박스 등은 제외), 연결된 원자재 단가를 자동으로 바꿉니다</span><input type="file" id="pi-f" accept=".xlsx" hidden></div>
    <div id="pi-prev"></div>`, foot: '<button class="btn" data-close>닫기</button><button class="btn pri" data-go disabled>가져오기 · 단가 갱신</button>' });
  const drop = $('#pi-drop', md.el), fin = $('#pi-f', md.el), go = md.el.querySelector('[data-go]'), prev = $('#pi-prev', md.el);
  drop.onclick = e => { if (e.target !== fin) fin.click(); };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('on'); }; drop.ondragleave = () => drop.classList.remove('on');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('on'); if (e.dataTransfer.files[0]) read(e.dataTransfer.files[0]); };
  fin.onchange = () => fin.files[0] && read(fin.files[0]);
  let sheets = null, fname = '';
  async function read(file) {
    go.disabled = true; fname = file.name; prev.innerHTML = `<div class="imp-busy"><span class="spin"></span> 엑셀 읽는 중…</div>`;
    try { const X = await App.loadExcel(); const wb = new X.Workbook(); await wb.xlsx.load(await file.arrayBuffer()); sheets = parsePriceBook(wb); }
    catch (e) { console.error(e); prev.innerHTML = `<div class="ms-warn">${esc(e.message || '엑셀 파일을 읽을 수 없습니다')}</div>`; return; }
    if (!sheets.length) { prev.innerHTML = '<div class="ms-warn">단가를 찾지 못했습니다. 「단가」 머리글이나 업체별 단가 표가 있는지 확인하세요.</div>'; return; }
    await loadPB();
    const old = new Map((PB.book?.items || []).map(i => [i.key, i]));
    prev.innerHTML = `<div class="fgrid" style="margin-top:14px"><div class="field"><label>적용 월</label><input type="month" id="pi-m" value="${monthFromName(file.name) || today().slice(0, 7)}"></div><div class="field fspan2"><label>파일</label><input value="${esc(file.name)}" disabled></div></div>
      <div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th>가져오기</th><th>시트</th><th class="num">단가 항목</th><th class="num">변경</th><th>예시</th></tr></thead><tbody>
      ${sheets.map((s, i) => { const ch = s.items.filter(it => old.has(it.key) && old.get(it.key).price !== it.price).length; const ex = s.items.slice(0, 2).map(it => `${esc(it.name)} ${App.fmtN(it.price, 0)}`).join(', ');
        return `<tr><td><input type="checkbox" data-s="${i}" ${s.excluded ? '' : 'checked'}></td><td><b>${esc(s.sheet)}</b>${s.excluded ? ' <span class="muted" style="font-size:11px">(이전 버전/제외 표시 시트)</span>' : ''}</td><td class="num">${s.items.length}</td><td class="num">${old.size ? ch : '—'}</td><td class="muted" style="font-size:12px;max-width:340px;overflow:hidden;text-overflow:ellipsis">${ex}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="muted" style="font-size:11.5px;margin-top:8px;line-height:1.6">이전 단가표는 「직전 단가」로 보관되어 인상·인하 폭이 표시됩니다. 원자재 기준정보에서 단가표 항목과 연결된 원자재는 단가가 자동으로 바뀌고, 작성 중인 배합표에도 반영됩니다(배포 완료된 배합표는 당시 단가 유지).</div>`;
    go.disabled = false;
  }
  go.onclick = async () => {
    const use = $$('[data-s]', md.el).filter(x => x.checked).map(x => sheets[+x.dataset.s]); if (!use.length) { App.toast('가져올 시트를 선택하세요', 'err'); return; }
    const month = $('#pi-m', md.el).value || today().slice(0, 7);
    const seen = new Set(); const items = [];
    const sp = new Map(); use.forEach(s => s.items.forEach(it => { if (sp.has(it.key) && sp.get(it.key).includes(it.price)) return; sp.set(it.key, [...(sp.get(it.key) || []), it.price]); let k = it.key, n = 2; while (seen.has(k)) k = it.key + '#' + n++; seen.add(k); items.push({ ...it, key: k }); }));
    if (PB.book && PB.book.month !== month) { PB.prev = PB.book; await App.DB.setKV('priceBookPrev', PB.prev); }
    PB.book = { month, file: fname, importedAt: nowStr(), items }; await App.DB.setKV('priceBook', PB.book);
    const n = await applyPrices(); md.close();
    App.toast(`${month} 단가표 ${items.length}개 항목 가져옴 · 원자재 단가 ${n}건 갱신`, 'ok'); if (after) after();
  };
}
/* 연결된 원자재 단가 갱신 (연결 없으면 원자재명 = 단가표 품명이 하나뿐일 때 자동 연결) */
async function applyPrices() {
  await loadPB(); if (!PB.book) return 0; const map = new Map(PB.book.items.map(i => [i.key, i])); let n = 0;
  for (const m of App.data.materials) {
    let it = m.priceKey ? map.get(m.priceKey) : null;
    if (!m.priceKey && m.want) { const w = findPB(m.want); if (w) { it = w; m.priceKey = w.key; delete m.want; } }
    if (!m.priceKey) { const c = PB.book.items.filter(i => pnorm(i.name) === pnorm(m.name) || pnorm(i.vendor + ' ' + i.name) === pnorm(m.name)); if (c.length === 1) { it = c[0]; m.priceKey = it.key; } }
    if (it && +m.price !== +it.price) { (m.priceHist = m.priceHist || []).push({ month: PB.book.month, from: +m.price || 0, to: it.price, at: nowStr() }); m.price = it.price; m.priceMonth = PB.book.month; await App.DB.put('materials', m); n++; }
    else if (it && m.priceMonth !== PB.book.month) { m.priceMonth = PB.book.month; await App.DB.put('materials', m); }
  }
  for (const f of App.data.formulas.filter(x => x.status === 'draft')) { let ch = false; f.items.forEach(i => { const m = App.data.materials.find(x => x.id === i.materialId); if (m && +i.price !== +m.price) { i.price = m.price; ch = true; } }); if (ch) await App.DB.put('formulas', f); }
  return n;
}
/* ---------- 대분류 → 중분류 원자재 선택 ----------
   대분류 = 단가표(원부자재)의 구분 + 직접 등록한 원자재의 분류, 중분류 = 그 안의 품목.
   중분류를 고르면 원자재 기준정보에 자동 등록(단가표 연결 · 기본 성분비)되고 단가·성분이 바로 채워진다. */
const CAT_RULES = [[/pvc|pr-?l|페이스트/i, 'pvc'], [/dotp|dop|가소제/i, 'dop'], [/경탄|탄산칼슘|caco3|충전/i, 'filler'], [/붕산아연/, 'znb'], [/수산화마그네슘|mg\(oh\)/i, 'mgoh'], [/안정제/, 'stab'], [/안료/, 'pig']];
function defaultRecipe(cat, name) { const r = emptyR(); const hit = CAT_RULES.find(([re]) => re.test(cat || '')) || CAT_RULES.find(([re]) => re.test(name || '')); if (hit) r[hit[1]] = 100; return r; }
const pbFormulaItems = () => { const it = PB.book?.items || []; const l = it.filter(i => i.list); return l.length ? l : it.filter(i => /원부자재|원자재/.test(i.sheet)); };
const matCat = m => { if (m.cat) return m.cat; const it = m.priceKey && PB.book ? PB.book.items.find(i => i.key === m.priceKey) : null; return it?.cat || '직접 등록'; };
const catLabel = c => /^[a-z]+$/.test(c || '') ? c.toUpperCase() : c;
function catList() { const out = []; const add = c => { if (c && !out.some(o => catLabel(o) === catLabel(c))) out.push(c); }; pbFormulaItems().forEach(i => add(i.cat)); App.data.materials.forEach(m => add(matCat(m))); return out; }
function subOptions(cat, sel) {
  const linked = new Map(App.data.materials.filter(m => m.priceKey).map(m => [m.priceKey, m]));
  const fromPB = pbFormulaItems().filter(i => catLabel(i.cat) === catLabel(cat)).map(i => ({ v: 'p:' + i.key, t: `${i.name}${i.vendor ? ' · ' + i.vendor : ''}${i.spec ? ' · ' + i.spec : ''} — ${fmtN(i.price, 0)}원`, mid: linked.get(i.key)?.id }));
  const pbKeys = new Set(fromPB.map(o => o.v.slice(2)));
  const manual = App.data.materials.filter(m => catLabel(matCat(m)) === catLabel(cat) && !(m.priceKey && pbKeys.has(m.priceKey))).map(m => ({ v: 'm:' + m.id, t: `${m.name} — ${fmtN(m.price, 0)}원`, mid: m.id }));
  return [...fromPB, ...manual].map(o => `<option value="${esc(o.v)}" ${sel && o.mid === sel ? 'selected' : ''}>${esc(o.t)}</option>`).join('');
}
async function ensureMaterialFor(val) {
  if (val.startsWith('m:')) return App.data.materials.find(m => m.id === val.slice(2));
  const key = val.slice(2); let m = App.data.materials.find(x => x.priceKey === key); if (m) return m;
  const it = PB.book.items.find(i => i.key === key); if (!it) return null;
  m = { id: App.hid('mat-', it.key), name: [it.name, it.vendor ? `(${it.vendor})` : ''].filter(Boolean).join(' '), cat: it.cat, ...defaultRecipe(it.cat, it.name), price: it.price, priceKey: it.key, priceMonth: PB.book.month, note: it.spec || '', kdf: true, auto: true };
  await App.DB.put('materials', m); return m;
}
/* 새 배합표 기본 원자재 구성 — 설정(formulaDefaults)에 저장, 처음에는 KDF 표준 구성 */
const STD_DEFAULTS = [['pvc', 'LS100H', '엘지화학'], ['dotp', 'OC-100', 'OCI'], ['경탄', 'K-40', '충무화학', '벌크'], ['분말안정제', 'N060P', '엔에이치씨'], ['안료', '블랙안료', '대원색소'], ['재벌', '아산 KDF']];
const keyParts = k => { const [cat, vendor, name, spec] = String(k).replace(/#\d+$/, '').split('|'); return { cat, vendor, name, spec }; };
const stdKey = ([cat, name, vendor, spec]) => [cat, vendor || '', name, spec || ''].map(pnorm).join('|');
/* 단가표 항목 찾기: 정확한 key → 같은 구분·업체·품명(규격) */
function findPB(key) {
  const pi = PB.book?.items || []; let it = pi.find(i => i.key === key); if (it) return it;
  const k = keyParts(key); return pi.find(i => pnorm(i.cat) === k.cat && pnorm(i.name) === k.name && pnorm(i.vendor) === k.vendor && (!k.spec || pnorm(i.spec) === k.spec))
    || pi.find(i => pnorm(i.cat) === k.cat && pnorm(i.name) === k.name && pnorm(i.vendor) === k.vendor) || null;
}
/* 기본값 1줄을 원자재로: 단가표에 있으면 연결, 없으면(단가표 미등록 기기 등) 이름만으로 원자재를 만들어 두고 단가표가 들어오면 자동 연결 */
async function resolveDefault(v) {
  if (v.startsWith('m:')) return App.data.materials.find(m => m.id === v.slice(2)) || null;
  const key = v.slice(2); const k = keyParts(key);
  let m = App.data.materials.find(x => x.priceKey && (x.priceKey === key || pkey(keyParts(x.priceKey)) === pkey(k))); if (m) return m;
  const it = findPB(key); if (it) return ensureMaterialFor('p:' + it.key);
  m = App.data.materials.find(x => x.want === key.replace(/#\d+$/, '')); if (m) return m;
  const std = STD_DEFAULTS.find(d => stdKey(d) === key.replace(/#\d+$/, ''));
  const name = std ? std[1] : k.name, vendor = std ? std[2] : k.vendor, cat = std ? std[0] : k.cat;
  m = { id: App.hid('mat-', key), name: [name, vendor ? `(${vendor})` : ''].filter(Boolean).join(' '), cat: catLabel(cat), ...defaultRecipe(cat, name), price: 0, want: key.replace(/#\d+$/, ''), note: std && std[3] ? std[3] : '', kdf: true, auto: true };
  await App.DB.put('materials', m); return m;
}
async function defaultItems() {
  const st = App.data.settings; let vals = Array.isArray(st.formulaDefaults) ? st.formulaDefaults.slice() : null;
  /* defVer 3: 기본 구성을 KDF 표준 6종으로 다시 맞춤 (예전 단가표 정리 때 빠진 항목 복구) */
  if (!vals || !vals.length || st.defVer !== 3) {
    vals = STD_DEFAULTS.map(d => { if (d[0] === '재벌') { const j = App.data.materials.find(x => x.cat === '재벌' && x.name === d[1]); return j ? 'm:' + j.id : null; }
      const it = findPB(stdKey(d)); return 'p:' + (it ? it.key : stdKey(d)); }).filter(Boolean);
    st.formulaDefaults = vals; st.defVer = 3; st.defJaebul = true; await App.DB.saveSettings();
  }
  return vals.map(v => ({ v }));
}
async function buildDefaultRows() {
  const rows = [];
  for (const { v } of await defaultItems()) { const m = await resolveDefault(v); if (m && !rows.some(r => r.materialId === m.id)) rows.push({ materialId: m.id, name: m.name, cat: matCat(m), recipe: recipeOf(m), price: m.price, input: '' }); }
  return rows;
}
async function exportPriceBook() {
  await loadPB(); if (!PB.book) return; const wb = await App.xlNew(); const prev = new Map((PB.prev?.items || []).map(i => [i.key, i]));
  App.xlTable(wb, '단가표', `원자재 단가표 ${PB.book.month}`, `원본 ${PB.book.file} · 가져온 시각 ${PB.book.importedAt}`, ['시트', '구분', '업체', '품명 / 규격', '세부 규격 · 수량', '단가', '단위', `직전(${PB.prev?.month || '-'})`, '증감', '적용 시점', '비고'],
    PB.book.items.map(i => { const p = prev.get(i.key); return [i.sheet, i.cat, i.vendor, i.name, i.spec, i.price, i.unit, p ? p.price : '', p ? i.price - p.price : '', i.since || '', i.note]; }));
  await App.xlSave(wb, `KDF_원자재단가표_${PB.book.month}.xlsx`);
}

async function renderMaterials(view) {
  await ensureMaterials(); await loadPB();
  App.setHeader('원자재 기준정보 · 단가표', '원자재별 성분비(PVC=100 기준) · 구매팀 월별 단가표 연동',
    `<button class="btn" id="pb-imp">${icon('up')}<span class="lbl">단가표 엑셀 가져오기</span></button>${PB.book ? `<button class="btn" id="pb-exp">${icon('down')}<span class="lbl">단가표 엑셀</span></button>` : ''}<button class="btn pri" id="mt-add">${icon('plus')}<span class="lbl">원자재 추가</span></button>`);
  const B = PB.book, prev = new Map((PB.prev?.items || []).map(i => [i.key, i]));
  const sheets = B ? [...new Set(B.items.map(i => i.sheet))] : [];
  if (PB.sheet && !sheets.includes(PB.sheet)) PB.sheet = '';
  const up = B ? B.items.filter(i => prev.has(i.key) && prev.get(i.key).price < i.price).length : 0, down = B ? B.items.filter(i => prev.has(i.key) && prev.get(i.key).price > i.price).length : 0;
  view.innerHTML = `
  ${B ? `<div class="grid g4" style="margin-bottom:18px">${[['적용 단가표', B.month, '#4865c0', B.file], ['단가 항목', B.items.length + '개', '#7c5cd6', sheets.length + '개 시트'], ['인상 / 인하', `<span style="color:#e04f5f">▲${up}</span> <span style="color:#3f7fd8">▼${down}</span>`, '#e0a21b', PB.prev ? '직전 ' + PB.prev.month + ' 대비' : '직전 단가표 없음'], ['연결된 원자재', App.data.materials.filter(m => m.priceKey).length + ' / ' + App.data.materials.length, '#4fb36b', '단가 자동 갱신']].map(([l, v, c, s]) => `<div class="kpi" style="--c:${c}"><div class="l">${l}</div><div class="v" style="font-size:22px">${v}</div><div class="s">${esc(s)}</div></div>`).join('')}</div>`
    : `<div class="card ms-hero"><div class="card-b"><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:240px"><h3 style="margin:0 0 6px">구매팀 단가표 엑셀을 넣으면 단가가 자동으로 바뀝니다</h3><div class="muted" style="line-height:1.6">매월 받는 <b>단가표 ○○년○○월.xlsx</b> 를 그대로 선택하세요. 원부자재 단가만 읽어 두고(인쇄지·박스 등은 제외), 원자재 기준정보와 연결된 항목은 단가가 자동 갱신되어 배합표 원가에 반영됩니다.</div></div><button class="btn pri" onclick="document.getElementById('pb-imp').click()">${icon('up')} 단가표 엑셀 선택</button></div></div></div>`}
  <div class="card"><div class="card-h"><h3>원자재 기준정보</h3><span class="hint">배합표 계산에 쓰는 원자재 · 행을 누르면 성분비와 단가표 연결을 수정</span></div><div class="tw"><table class="t" id="mt-t"></table></div></div>
  ${B ? `<div class="card"><div class="card-h"><h3>단가표 ${esc(B.month)}</h3><span class="hint">${esc(B.file)} · ${esc(B.importedAt)}</span><div class="sp"></div>
      <input class="inp" id="pb-q" placeholder="구분·업체·품명·규격" value="${esc(PB.q)}" style="max-width:220px"></div>
    <div class="card-b" style="padding:10px 14px 0"><div class="seg" id="pb-s" style="flex-wrap:wrap"><button data-s="" class="${PB.sheet ? '' : 'on'}">전체</button>${sheets.map(s => `<button data-s="${esc(s)}" class="${PB.sheet === s ? 'on' : ''}">${esc(s)}</button>`).join('')}</div></div>
    <div class="tw" style="max-height:60vh"><table class="t" id="pb-t"></table></div></div>` : ''}`;
  const pbOf = m => m.priceKey && B ? B.items.find(i => i.key === m.priceKey) : null;
  const draw = () => { $('#mt-t').innerHTML = `<thead><tr><th>대분류</th><th>원자재명 (중분류)</th>${CATS.map(c => `<th class="num">${c.label}</th>`).join('')}<th class="num">단가 (원/kg)</th><th>단가표 연결</th><th>비고</th></tr></thead><tbody>${[...App.data.materials].sort((a, b) => (matCat(a) + a.name).localeCompare(matCat(b) + b.name)).map(m => { const it = pbOf(m); const h = (m.priceHist || []).slice(-1)[0];
      return `<tr class="click" data-id="${m.id}"><td><span class="pill blue">${esc(catLabel(matCat(m)))}</span></td><td><b>${esc(m.name)}</b>${m.auto ? ' <span class="muted" style="font-size:11px">자동 등록</span>' : ''}</td>${CATS.map(c => `<td class="num mono">${m[c.key] || ''}</td>`).join('')}<td class="num mono"><b>${fmtN(m.price, 0)}</b>${h && h.month === m.priceMonth && h.from ? ` <small style="color:${h.to > h.from ? '#e04f5f' : '#3f7fd8'}">${h.to > h.from ? '▲' : '▼'}${fmtN(Math.abs(h.to - h.from), 0)}</small>` : ''}</td><td style="font-size:12px">${it ? `<span class="pill ok">${esc(B.month)}</span> ${esc(plabel(it))}` : m.priceKey ? '<span class="pill warn">단가표에 없음</span>' : '<span class="muted">직접 입력</span>'}</td><td class="muted">${esc(m.note || '')}</td></tr>`; }).join('') || `<tr><td colspan="${CATS.length + 5}"><div class="empty">${icon('box')}등록된 원자재가 없습니다 — 아래 단가표에서 「원자재 등록」을 누르거나 직접 추가하세요</div></td></tr>`}</tbody>`; };
  const drawPB = () => { if (!B) return; const q = pnorm(PB.q);
    const l = B.items.filter(i => (!PB.sheet || i.sheet === PB.sheet) && (!q || pnorm(plabel(i) + i.note).includes(q)));
    const linked = new Set(App.data.materials.map(m => m.priceKey).filter(Boolean));
    $('#pb-t').innerHTML = `<thead><tr><th>시트</th><th>구분</th><th>업체</th><th>품명 / 규격</th><th>세부 규격 · 수량</th><th class="num">단가</th><th>단위</th><th class="num">직전</th><th class="num">증감</th><th>비고</th><th></th></tr></thead><tbody>${l.slice(0, 1500).map(i => { const p = prev.get(i.key); const d = p ? i.price - p.price : 0;
      return `<tr><td class="muted" style="font-size:12px">${esc(i.sheet)}</td><td>${esc(i.cat)}</td><td>${esc(i.vendor)}</td><td><b>${esc(i.name)}</b></td><td style="font-size:12px">${esc(i.spec)}${i.since ? ` <span class="muted">(${esc(i.since)})</span>` : ''}</td><td class="num mono"><b>${fmtN(i.price, i.price % 1 ? 1 : 0)}</b></td><td>${esc(i.unit)}</td><td class="num mono muted">${p ? fmtN(p.price, 0) : ''}</td><td class="num mono" style="color:${d > 0 ? '#e04f5f' : d < 0 ? '#3f7fd8' : 'inherit'}">${d ? (d > 0 ? '▲' : '▼') + fmtN(Math.abs(d), 0) : ''}</td><td class="muted" style="font-size:12px">${esc(i.note || '')}</td><td>${linked.has(i.key) ? '<span class="pill ok">연결됨</span>' : `<button class="btn sm" data-mk="${esc(i.key)}">원자재 등록</button>`}</td></tr>`; }).join('') || '<tr><td colspan="11" class="muted">검색 결과 없음</td></tr>'}</tbody>`; };
  const edit = m => { const isNew = !m || !App.data.materials.some(x => x.id === m.id); m = m ? { ...m } : { id: uid(), name: '', ...emptyR(), price: 0, note: '' };
    const opts = B ? B.items.map(i => `<option value="${esc(i.key)}" ${m.priceKey === i.key ? 'selected' : ''}>${esc(plabel(i))} — ${fmtN(i.price, 0)}</option>`).join('') : '';
    const md = App.modal({ title: isNew ? '원자재 추가' : '원자재 수정', wide: true, body: `<div class="fgrid"><div class="field"><label>대분류</label><input data-k="cat" list="dl-cat" value="${esc(m.cat || (m.priceKey ? matCat(m) : ''))}" placeholder="예: PVC"><datalist id="dl-cat">${catList().map(c => `<option value="${esc(c)}">`).join('')}</datalist></div><div class="field fspan2"><label>원자재명 (중분류) *</label><input data-k="name" value="${esc(m.name)}"></div>${CATS.map(c => `<div class="field"><label>${c.label}</label><input data-k="${c.key}" type="number" step="any" value="${m[c.key] || 0}"></div>`).join('')}
      <div class="field fspan2"><label>단가표 연결 ${B ? `<span class="muted">(${esc(B.month)})</span>` : ''}</label>${B ? `<input class="inp" id="mt-pq" placeholder="검색: 업체·품명" style="margin-bottom:6px"><select id="mt-pk"><option value="">연결 안 함 (단가 직접 입력)</option>${opts}</select>` : '<input disabled value="단가표를 먼저 가져오세요">'}</div>
      <div class="field"><label>단가 (원/kg)</label><input data-k="price" type="number" step="any" value="${m.price || 0}"></div><div class="field fspan2"><label>비고</label><input data-k="note" value="${esc(m.note || '')}"></div></div>
      ${(m.priceHist || []).length ? `<div class="msec-h" style="margin-top:12px">단가 변경 이력</div><div style="font-size:12px;line-height:1.7">${m.priceHist.slice(-8).reverse().map(h => `${esc(h.month)} · ${fmtN(h.from, 0)} → <b>${fmtN(h.to, 0)}</b>`).join('<br>')}</div>` : ''}`,
      foot: `${isNew ? '' : '<button class="btn danger" data-del style="margin-right:auto">삭제</button>'}<button class="btn" data-close>취소</button><button class="btn pri" data-ok>저장</button>` });
    const pk = $('#mt-pk', md.el), pq = $('#mt-pq', md.el);
    if (pk) { pk.onchange = () => { const it = B.items.find(i => i.key === pk.value); if (it) { md.el.querySelector('[data-k="price"]').value = it.price; const nm = md.el.querySelector('[data-k="name"]'); if (!nm.value.trim()) nm.value = [it.vendor, it.name].filter(Boolean).join(' '); } };
      pq.oninput = () => { const q = pnorm(pq.value); [...pk.options].forEach((o, i) => { if (i) o.hidden = q && !pnorm(o.textContent).includes(q); }); }; }
    md.el.querySelector('[data-ok]').onclick = async () => { $$('[data-k]', md.el).forEach(el => m[el.dataset.k] = el.type === 'number' ? +el.value || 0 : el.value); if (!m.name.trim()) { App.toast('원자재명을 입력하세요', 'err'); return; }
      if (pk) { m.priceKey = pk.value || ''; const it = B.items.find(i => i.key === m.priceKey); if (it) { m.price = it.price; m.priceMonth = B.month; } }
      m.kdf = true; await App.DB.put('materials', m); await applyPrices(); md.close(); draw(); drawPB(); };
    const d = md.el.querySelector('[data-del]'); if (d) d.onclick = async () => { if (!await App.confirm(`${esc(m.name)} 원자재를 삭제할까요?`, '삭제', true)) return; await App.DB.del('materials', m.id); md.close(); draw(); drawPB(); }; };
  $('#mt-t').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) edit(App.data.materials.find(m => m.id === tr.dataset.id)); };
  $('#mt-add').onclick = () => edit(null);
  $('#pb-imp').onclick = () => priceImportDialog(() => App.route());
  if ($('#pb-exp')) $('#pb-exp').onclick = () => exportPriceBook();
  if (B) {
    $('#pb-q').oninput = e => { PB.q = e.target.value; drawPB(); };
    $('#pb-s').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; PB.sheet = b.dataset.s; $$('#pb-s button').forEach(x => x.classList.toggle('on', x === b)); drawPB(); };
    $('#pb-t').onclick = e => { const k = e.target.dataset.mk; if (!k) return; const it = B.items.find(i => i.key === k); edit({ id: uid(), name: [it.name, it.vendor ? `(${it.vendor})` : ''].filter(Boolean).join(' '), cat: it.cat, ...defaultRecipe(it.cat, it.name), price: it.price, priceKey: it.key, priceMonth: B.month, note: [it.cat, it.spec].filter(Boolean).join(' · ') }); };
  }
  draw(); drawPB();
}
App.routes.formula = { nav: 'formula', render: renderEditor };
App.routes.ledger = { nav: 'ledger', render: renderLedger };
App.routes.materials = { nav: 'materials', render: renderMaterials };
})();
