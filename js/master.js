/* ============================================================
   마스터 샘플 관리 — 등록 · 유효기간(교체주기) · 출납 · 정기점검 · 사진 · 관리대장 출력
   ============================================================ */
(function () {
'use strict';
const { $, $$, esc, uid, today, nowStr, icon, addMonths } = App;
const st = () => App.data.settings;
function reviewDate(m) { return m.estDate ? addMonths(m.estDate, +(m.cycle || st().msCycle || 24)) : ''; }
function status(m) {
  if (m.disposed) return { t: '폐기', c: 'gray' };
  if ((m.lends || []).some(l => !l.back)) return { t: '출고중', c: 'violet' };
  const r = reviewDate(m); if (!r) return { t: '정상', c: 'ok' };
  const t = today(); if (t >= r) return { t: '교체검토 필요', c: 'ng' };
  if (t >= addMonths(r, -(+st().msWarn || 3))) return { t: '만료 임박', c: 'warn' };
  return { t: '정상', c: 'ok' };
}
App.MS = { status, reviewDate };
const F = { q: '', s: '' };

function renderList(view, params) {
  if (params[0]) return renderDetail(view, params[0]);
  App.setHeader('마스터 샘플 관리', '기준 견본 등록 · 교체주기 · 출납 · 정기점검',
    `<button class="btn" id="b-mprint">${icon('print')}<span class="lbl">관리대장 인쇄</span></button><button class="btn pri" id="b-madd">${icon('plus')}<span class="lbl">샘플 등록</span></button>`);
  const all = App.data.masters; const cnt = {}; all.forEach(m => { const s = status(m).t; cnt[s] = (cnt[s] || 0) + 1; });
  view.innerHTML = `
  <div class="grid g4" style="margin-bottom:18px">${[['전체', all.length, '#4865c0'], ['정상', cnt['정상'] || 0, '#4fb36b'], ['만료 임박', cnt['만료 임박'] || 0, '#e0a21b'], ['교체검토 필요', cnt['교체검토 필요'] || 0, '#e04f5f']]
    .map(([l, v, c]) => `<div class="kpi" style="--c:${c};cursor:pointer" data-s="${l === '전체' ? '' : l}"><div class="l">${l}</div><div class="v" style="color:${c}">${v}<small>개</small></div></div>`).join('')}</div>
  <div class="card"><div class="card-b" style="padding:12px 14px"><div class="filters">
    <input class="inp" id="m-q" placeholder="샘플코드·제품·PTN·거래처·색상·보관위치" style="flex:1;min-width:200px" value="${esc(F.q)}">
    <select class="inp" id="m-s"><option value="">전체 상태</option>${['정상', '만료 임박', '교체검토 필요', '출고중', '폐기'].map(s => `<option ${F.s === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
  </div></div></div>
  <div class="grid" id="m-grid" style="grid-template-columns:repeat(auto-fill,minmax(210px,1fr))"></div>`;
  const draw = async () => {
    const q = F.q.toLowerCase();
    const list = all.filter(m => (!F.s || status(m).t === F.s) && (!q || [m.code, m.product, m.ptn, m.client, m.color, m.location].join(' ').toLowerCase().includes(q))).sort((a, b) => (a.code || '').localeCompare(b.code || ''));
    const g = $('#m-grid');
    if (!list.length) { g.innerHTML = `<div class="card" style="grid-column:1/-1"><div class="empty">${icon('tag')}등록된 마스터 샘플이 없습니다<br><button class="btn pri" style="margin-top:12px" onclick="document.getElementById('b-madd').click()">첫 샘플 등록</button></div></div>`; return; }
    let h = ''; for (const m of list) { const s = status(m); const p = m.photos?.[0] ? await App.DB.getPhoto(m.photos[0].id) : null;
      h += `<div class="ms-card" data-id="${m.id}"><div class="img">${p ? `<img src="${p.thumb}">` : icon('tag', 1.2).replace('<svg', '<svg width="44" height="44"')}</div><div class="body">
        <div style="display:flex;justify-content:space-between;gap:6px;align-items:center;margin:0"><b>${esc(m.code)}</b><span class="pill ${s.c}">${s.t}</span></div>
        <div>${esc(m.product || '')} ${m.ptn ? '· ' + esc(m.ptn) : ''}</div><div>${esc(m.client || '')} ${m.color ? '· ' + esc(m.color) : ''}</div>
        <div class="muted">교체검토일 ${reviewDate(m) || '—'}</div></div></div>`; }
    g.innerHTML = h; g.onclick = e => { const c = e.target.closest('[data-id]'); if (c) App.go('#/masters/' + c.dataset.id); };
  };
  $('#m-q').oninput = e => { F.q = e.target.value; draw(); }; $('#m-s').onchange = e => { F.s = e.target.value; draw(); };
  $$('.kpi[data-s]', view).forEach(k => k.onclick = () => { F.s = k.dataset.s; $('#m-s').value = F.s; draw(); });
  $('#b-madd').onclick = () => edit(null);
  $('#b-mprint').onclick = () => printLedger();
  draw();
}

function edit(m) {
  const isNew = !m; m = m ? JSON.parse(JSON.stringify(m)) : { id: uid(), code: '', estDate: today(), cycle: st().msCycle || 24, photos: [], lends: [], checks: [] };
  const fld = (k, l, t = 'text', ex = '') => `<div class="field"><label>${l}</label><input data-k="${k}" type="${t}" value="${esc(m[k] ?? '')}" ${ex}></div>`;
  const md = App.modal({ title: isNew ? '마스터 샘플 등록' : '마스터 샘플 수정', wide: true, body: `<div class="fgrid">
    ${fld('code', '샘플 코드 *', 'text', 'placeholder="예) MS-2026-001"')}${fld('product', '제품명')}${fld('ptn', 'PTN No.')}${fld('client', '거래처')}
    ${fld('color', '색상 / 컬러명')}${fld('gloss', '광택 (GU)')}${fld('emboss', '엠보')}${fld('spec', '규격')}
    ${fld('estDate', '설정(제작)일 *', 'date')}${fld('cycle', '교체주기 (개월)', 'number')}${fld('location', '보관 위치', 'text', 'placeholder="예) 품질실 A-3"')}${fld('manager', '관리 담당자')}
    <div class="field" style="grid-column:1/-1"><label>비고</label><textarea data-k="note">${esc(m.note || '')}</textarea></div></div>
    <div style="margin-top:14px"><label class="field" style="display:block"><span style="font-size:11.5px;color:var(--t2);font-weight:650">샘플 사진</span></label><div class="photos" id="mph"></div><input type="file" id="mph-in" accept="image/*" multiple hidden></div>`,
    foot: `${!isNew ? `<button class="btn danger" data-del style="margin-right:auto">${m.disposed ? '폐기 취소' : '폐기 처리'}</button>` : ''}<button class="btn" data-close>취소</button><button class="btn pri" data-save>저장</button>` });
  const drawPh = async () => { let h = ''; for (const ph of m.photos) { const p = await App.DB.getPhoto(ph.id); h += `<div class="ph">${p ? `<img src="${p.thumb}" data-zoom="${ph.id}">` : ''}<button class="x" data-rm="${ph.id}">✕</button></div>`; }
    $('#mph').innerHTML = h + `<label class="ph add" for="mph-in">${icon('cam')}사진 추가</label>`; };
  $('#mph').onclick = e => { if (e.target.dataset.zoom) App.lightbox(e.target.dataset.zoom); if (e.target.dataset.rm) { m.photos = m.photos.filter(p => p.id !== e.target.dataset.rm); drawPh(); } };
  $('#mph-in').onchange = async e => { for (const f of e.target.files) { const p = await App.compressImage(f); await App.DB.putPhoto(p); m.photos.push({ id: p.id }); } e.target.value = ''; drawPh(); };
  drawPh();
  md.el.querySelector('[data-save]').onclick = async () => {
    $$('[data-k]', md.el).forEach(el => m[el.dataset.k] = el.value);
    if (!m.code.trim()) { App.toast('샘플 코드를 입력하세요', 'err'); return; }
    if (App.data.masters.some(x => x.code === m.code && x.id !== m.id)) { App.toast('이미 등록된 샘플 코드입니다', 'err'); return; }
    m.updatedAt = nowStr(); await App.DB.put('masters', m); md.close(); App.toast('저장했습니다', 'ok'); if (location.hash === '#/masters/' + m.id) App.route(); else App.go('#/masters/' + m.id);
  };
  const del = md.el.querySelector('[data-del]');
  if (del) del.onclick = async () => { m.disposed = !m.disposed; m.disposedAt = m.disposed ? today() : ''; await App.DB.put('masters', m); md.close(); App.route(); };
}

function renderDetail(view, id) {
  const m = App.data.masters.find(x => x.id === id); if (!m) { App.go('#/masters'); return; }
  const s = status(m);
  App.setHeader(m.code, `${m.product || ''} ${m.ptn || ''}`, `<a class="btn" href="#/masters">목록</a><button class="btn" id="b-lbl">${icon('print')}<span class="lbl">라벨·카드 인쇄</span></button><button class="btn pri" id="b-medit">${icon('edit')}<span class="lbl">수정</span></button>`);
  const linked = App.data.reports.filter(r => r.msId === m.id).sort((a, b) => b.date.localeCompare(a.date));
  const open = (m.lends || []).find(l => !l.back);
  view.innerHTML = `
  <div class="grid g3" style="margin-bottom:18px">
    <div class="card span2" style="margin:0"><div class="card-h"><h3>샘플 정보</h3><div class="sp"></div><span class="pill ${s.c}">${s.t}</span></div><div class="card-b"><div class="kv">
      ${[['샘플 코드', m.code], ['제품명', m.product], ['PTN', m.ptn], ['거래처', m.client], ['색상', m.color], ['광택', m.gloss], ['엠보', m.emboss], ['규격', m.spec], ['설정일', m.estDate], ['교체주기', (m.cycle || st().msCycle) + '개월'], ['교체검토일', reviewDate(m)], ['보관 위치', m.location], ['관리 담당', m.manager], ['폐기일', m.disposedAt]]
        .filter(([, v]) => v).map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>
      ${m.note ? `<div style="margin-top:12px;white-space:pre-wrap;color:var(--t2)">${esc(m.note)}</div>` : ''}</div></div>
    <div class="card" style="margin:0"><div class="card-h"><h3>사진</h3></div><div class="card-b"><div class="photos" id="md-ph" style="grid-template-columns:repeat(2,1fr)"></div></div></div>
  </div>
  <div class="grid g2" style="margin-bottom:18px">
    <div class="card" style="margin:0"><div class="card-h"><h3>출납 기록</h3><div class="sp"></div>${open ? `<button class="btn sm pri" id="b-back">반납 처리</button>` : `<button class="btn sm" id="b-out">출고 등록</button>`}</div>
      <div class="tw"><table class="t"><thead><tr><th>출고일</th><th>출고자</th><th>목적</th><th>반납일</th><th>반납자</th><th>상태</th></tr></thead><tbody>
      ${(m.lends || []).slice().reverse().map(l => `<tr><td>${esc(l.out)}</td><td>${esc(l.outBy)}</td><td>${esc(l.purpose)}</td><td>${esc(l.back || '')}</td><td>${esc(l.backBy || '')}</td><td>${l.back ? `<span class="pill ${l.state === '이상' ? 'ng' : 'ok'}">${esc(l.state || '양호')}</span>` : '<span class="pill violet">출고중</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">기록 없음</td></tr>'}
      </tbody></table></div></div>
    <div class="card" style="margin:0"><div class="card-h"><h3>정기 점검</h3><span class="hint">색차 ΔE · 외관 상태</span><div class="sp"></div><button class="btn sm" id="b-chk">점검 등록</button></div>
      <div class="card-b" style="padding-bottom:0"><div id="ch-de"></div></div>
      <div class="tw"><table class="t"><thead><tr><th>점검일</th><th>점검자</th><th class="num">ΔE</th><th>외관</th><th>판정</th><th>비고</th></tr></thead><tbody>
      ${(m.checks || []).slice().reverse().map(c => `<tr><td>${esc(c.date)}</td><td>${esc(c.by)}</td><td class="num">${esc(c.dE ?? '')}</td><td>${esc(c.look || '')}</td><td><span class="pill ${c.judge === '부적합' ? 'ng' : 'ok'}">${esc(c.judge)}</span></td><td>${esc(c.note || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">기록 없음</td></tr>'}
      </tbody></table></div></div>
  </div>
  <div class="card"><div class="card-h"><h3>이 샘플로 검사한 성적서</h3><span class="hint">${linked.length}건</span></div><div class="tw"><table class="t"><thead><tr><th>번호</th><th>검사일</th><th>거래처</th><th>LOT</th><th>판정</th><th>검사자</th></tr></thead><tbody>
    ${linked.map(r => `<tr class="click" onclick="location.hash='#/report/${r.id}'"><td><b>${esc(r.no)}</b></td><td>${r.date}</td><td>${esc(r.client)}</td><td>${esc(r.lot)}</td><td>${App.Insp.resultPill(r)}</td><td>${esc(r.inspector)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">연결된 성적서 없음 — 성적서 입력 시 마스터 샘플을 선택하세요</td></tr>'}
  </tbody></table></div></div>`;
  (async () => { let h = ''; for (const ph of m.photos || []) { const p = await App.DB.getPhoto(ph.id); if (p) h += `<div class="ph"><img src="${p.thumb}" data-zoom="${ph.id}"></div>`; } $('#md-ph').innerHTML = h || '<div class="muted" style="grid-column:1/-1">사진 없음</div>'; $('#md-ph').onclick = e => e.target.dataset.zoom && App.lightbox(e.target.dataset.zoom); })();
  const de = (m.checks || []).filter(c => c.dE !== '' && c.dE != null);
  if (de.length >= 2) Charts.mount($('#ch-de'), Charts.control, { pts: de.map(c => ({ y: +c.dE, short: c.date.slice(5), label: c.date })), extra: [{ y: +(st().msDE || 1.0), label: '한계', color: '#e04f5f' }], dec: 2, height: 160, color: '#7c5cd6' });
  $('#b-medit').onclick = () => edit(m);
  $('#b-lbl').onclick = () => printCard(m);
  const save = async () => { m.updatedAt = nowStr(); await App.DB.put('masters', m); App.route(); };
  if ($('#b-out')) $('#b-out').onclick = () => { const md = App.modal({ title: '출고 등록', body: `<div class="fgrid"><div class="field"><label>출고일</label><input id="l1" type="date" value="${today()}"></div><div class="field"><label>출고자 *</label><input id="l2"></div><div class="field fspan2"><label>목적</label><select id="l3">${['LOT 비교', '고객 확인', '생산 셋업', 'PSI 검수', '교육', '기타'].map(x => `<option>${x}</option>`).join('')}</select></div></div>`, foot: '<button class="btn" data-close>취소</button><button class="btn pri" data-ok>등록</button>' });
    md.el.querySelector('[data-ok]').onclick = () => { if (!$('#l2').value.trim()) { App.toast('출고자를 입력하세요', 'err'); return; } (m.lends = m.lends || []).push({ id: uid(), out: $('#l1').value, outBy: $('#l2').value, purpose: $('#l3').value }); md.close(); save(); }; };
  if ($('#b-back')) $('#b-back').onclick = () => { const md = App.modal({ title: '반납 처리', body: `<div class="fgrid"><div class="field"><label>반납일</label><input id="b1" type="date" value="${today()}"></div><div class="field"><label>반납자 *</label><input id="b2"></div><div class="field"><label>상태</label><select id="b3"><option>양호</option><option>이상</option></select></div></div>`, foot: '<button class="btn" data-close>취소</button><button class="btn pri" data-ok>반납</button>' });
    md.el.querySelector('[data-ok]').onclick = () => { if (!$('#b2').value.trim()) { App.toast('반납자를 입력하세요', 'err'); return; } Object.assign(open, { back: $('#b1').value, backBy: $('#b2').value, state: $('#b3').value }); md.close(); save(); }; };
  $('#b-chk').onclick = () => { const md = App.modal({ title: '정기 점검 등록', body: `<div class="fgrid"><div class="field"><label>점검일</label><input id="c1" type="date" value="${today()}"></div><div class="field"><label>점검자 *</label><input id="c2"></div><div class="field"><label>색차 ΔE</label><input id="c3" type="number" step="0.01" inputmode="decimal"></div><div class="field"><label>외관 상태</label><select id="c4"><option>양호</option><option>오염</option><option>변색</option><option>파손</option></select></div><div class="field"><label>판정</label><select id="c5"><option>적합</option><option>부적합</option></select></div><div class="field fspan2"><label>비고</label><input id="c6"></div></div>`, foot: '<button class="btn" data-close>취소</button><button class="btn pri" data-ok>등록</button>' });
    md.el.querySelector('[data-ok]').onclick = () => { if (!$('#c2').value.trim()) { App.toast('점검자를 입력하세요', 'err'); return; } (m.checks = m.checks || []).push({ id: uid(), date: $('#c1').value, by: $('#c2').value, dE: $('#c3').value, look: $('#c4').value, judge: $('#c5').value, note: $('#c6').value }); md.close(); save(); }; };
}

function printLedger() {
  const list = [...App.data.masters].sort((a, b) => (a.code || '').localeCompare(b.code || ''));
  const body = `<table><thead><tr><th>No</th><th>샘플 코드</th><th>제품명</th><th>PTN</th><th>거래처</th><th>색상</th><th>설정일</th><th>교체주기</th><th>교체검토일</th><th>보관위치</th><th>담당</th><th>상태</th></tr></thead><tbody>
    ${list.map((m, i) => `<tr><td>${i + 1}</td><td>${esc(m.code)}</td><td>${esc(m.product)}</td><td>${esc(m.ptn)}</td><td>${esc(m.client)}</td><td>${esc(m.color)}</td><td>${esc(m.estDate)}</td><td>${esc(m.cycle)}개월</td><td>${reviewDate(m)}</td><td>${esc(m.location)}</td><td>${esc(m.manager)}</td><td class="${status(m).c === 'ng' ? 'ng' : ''}">${status(m).t}</td></tr>`).join('')}</tbody></table>`;
  App.print(App.docHTML({ title: '마스터 샘플 관리대장', sub: 'MASTER SAMPLE LEDGER', no: `총 ${list.length}개<br>기준일 ${today()}`, body }));
}
async function printCard(m) {
  const p = m.photos?.[0] ? await App.DB.getPhoto(m.photos[0].id) : null;
  const body = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
    <table class="info">${[['샘플 코드', m.code], ['제품명', m.product], ['PTN', m.ptn], ['거래처', m.client], ['색상', m.color], ['광택', m.gloss], ['엠보', m.emboss], ['규격', m.spec], ['설정일', m.estDate], ['교체검토일', reviewDate(m)], ['보관 위치', m.location], ['관리 담당', m.manager]].map(([k, v]) => `<tr><th style="width:32%">${k}</th><td>${esc(v || '')}</td></tr>`).join('')}</table>
    <div style="border:1px solid #9aa4b2;display:flex;align-items:center;justify-content:center;min-height:260px">${p ? `<img src="${p.full}" style="max-width:100%;max-height:300px">` : '<span style="color:#999">사진 없음</span>'}</div></div>
    <div class="sec">점검 이력</div><table><tr><th>점검일</th><th>점검자</th><th>ΔE</th><th>외관</th><th>판정</th></tr>${(m.checks || []).slice(-10).map(c => `<tr><td>${esc(c.date)}</td><td>${esc(c.by)}</td><td>${esc(c.dE)}</td><td>${esc(c.look)}</td><td>${esc(c.judge)}</td></tr>`).join('') || '<tr><td colspan="5">-</td></tr>'}</table>`;
  App.print(App.docHTML({ title: '마스터 샘플 카드', sub: 'MASTER SAMPLE CARD', no: `<b>${esc(m.code)}</b><br>상태 ${status(m).t}`, body }));
}
App.routes.masters = { nav: 'masters', render: renderList };
})();
