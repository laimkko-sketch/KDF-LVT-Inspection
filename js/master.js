/* ============================================================
   마스터 샘플 관리대장 (QF-01 양식 기준)
   등록 · 교체주기/상태 · 출납 · 정기점검 · 사진 · 엑셀 가져오기/내보내기 · 대장 출력
   ============================================================ */
(function () {
'use strict';
const { $, $$, esc, uid, today, nowStr, icon, addMonths } = App;
const st = () => App.data.settings;

/* ---------- QF-01 필드 정의 (엑셀 열 순서와 동일) ----------
   k: 저장 키, l: 화면 라벨, h: 엑셀 머리글, col: 엑셀 열, a: 머리글 인식용 접두어(공백·줄바꿈 제거 후) */
const FIELDS = [
  { k: 'code', l: '관리번호', h: '관리번호', col: 'B', a: ['관리번호'], req: 1, ph: 'MS-H001-02' },
  { k: 'group', l: '마스터 그룹', h: '마스터\n그룹', col: 'D', a: ['마스터그룹'], ph: 'H-001 (0차)' },
  { k: 'sampleNo', l: '샘플 번호', h: '샘플\n번호', col: 'E', a: ['샘플번호'], ph: '①' },
  { k: 'client', l: '거래처', h: '거래처', col: 'G', a: ['거래처'], ph: 'HMTX' },
  { k: 'spec', l: '규격(mm)', h: '규격(mm)', col: 'H', a: ['규격(mm)'], ph: '0.15/2.0*177.8*1219.2' },
  { k: 'specMark', l: '규격(샘플 표기)', h: '규격\n(샘플 표기)', col: 'I', a: ['규격(샘플'], ph: '0.15/2T 7"x48"' },
  { k: 'paper', l: '인쇄지 코드', h: '인쇄지 코드', col: 'J', a: ['인쇄지코드'], ph: 'KW110' },
  { k: 'patName', l: '인쇄지 패턴명', h: '인쇄지\n패턴명', col: 'K', a: ['인쇄지패턴명'] },
  { k: 'uvA', l: '구분 A (UV 도료)', h: '구분 A\n166BR·G15·CK', col: 'L', a: ['구분A', 'UV도료'], ph: '166BR · G15 · CK' },
  { k: 'uvB', l: '구분 B (엠보)', h: '구분 B\n세미W·우드2·모공', col: 'M', a: ['구분B'], ph: '세미W · 우드2 · 모공' },
  { k: 'emboss', l: '엠보 / UV (샘플 원문)', h: '엠보 / UV\n(샘플 원문)', col: 'N', a: ['엠보/UV'] },
  { k: 'color', l: '칼라코드명', h: '칼라코드명', col: 'O', a: ['칼라코드명', '칼라'], ph: 'Pristine' },
  { k: 'extra', l: '추가 표기', h: '추가 표기\n(초도·MB·챔피온)', col: 'P', a: ['추가표기'], ph: '초도 · MB · 챔피온' },
  { k: 'custNo', l: '고객 품번', h: '고객 품번\n(샘플 표기)', col: 'Q', a: ['고객품번'] },
  { k: 'sku', l: 'SKU', h: 'SKU', col: 'R', a: ['SKU'] },
  { k: 'po', l: 'PO 번호', h: 'PO 번호', col: 'S', a: ['PO번호', 'PO'] },
  { k: 'estDate', l: '제정일 (협의일)', h: '제정일\n(협의일)', col: 'T', a: ['제정일', '제조일', '협의일'], req: 1, date: 1 },
  { k: 'sign', l: '고객 승인 서명', h: '고객 승인\n서명', col: 'U', a: ['고객승인서명', '고객승인'], ph: '서명 있음' },
  { k: 'signDate', l: '서명일', h: '서명일', col: 'V', a: ['서명일'], date: 2, ph: 'YYYY-MM-DD' },
  { k: 'location', l: '보관위치', h: '보관위치', col: 'Z', a: ['보관위치'], ph: '품질실 A-3' },
  { k: 'manager', l: '등록자', h: '등록자', col: 'AA', a: ['등록자'] },
  { k: 'replDate', l: '교체일', h: '교체일', col: 'AB', a: ['교체일'], date: 1 },
  { k: 'replReason', l: '교체 사유', h: '교체 사유', col: 'AC', a: ['교체사유'] },
  { k: 'replDetail', l: '교체 상세내용', h: '교체 상세내용', col: 'AD', a: ['교체상세'] },
  { k: 'note', l: '비고', h: '비고', col: 'AE', a: ['비고'] },
  { k: 'srcPhoto', l: '원본 사진 (장-위치)', h: '원본 사진\n(장-위치)', col: 'AF', a: ['원본사진'] },
];
const FK = Object.fromEntries(FIELDS.map(f => [f.k, f]));
const REASONS = ['기간만료', '파손', '분실', '변색', '오염', '기타'];
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
/* 교체 검토 주기: 샘플별 지정값 → 거래처별 주기(설정) → 기본 주기(그 외 거래처) */
const ckey = s => String(s || '').toLowerCase().replace(/\s+/g, '');
function clientCycle(client) {
  const map = st().msCycleByClient || {}; const k = ckey(client);
  for (const [c, v] of Object.entries(map)) if (ckey(c) === k && +v > 0) return +v;
  return +(st().msCycle || 24);
}
const cycleOf = m => +(m.cycle) > 0 ? +m.cycle : clientCycle(m.client);
const warnOf = () => +(st().msWarn || 3);

function reviewDate(m) { return isDate(m.estDate) ? addMonths(m.estDate, cycleOf(m)) : ''; }
/* 엑셀 DATEDIF(시작, 끝, "m") 과 같은 경과 개월 */
function elapsed(m) {
  if (!isDate(m.estDate)) return '';
  const end = isDate(m.replDate) ? m.replDate : today();
  const [y1, m1, d1] = m.estDate.split('-').map(Number), [y2, m2, d2] = end.split('-').map(Number);
  let n = (y2 - y1) * 12 + (m2 - m1); if (d2 < d1) n--; return Math.max(0, n);
}
/* 상태 — 엑셀 QF-01 수식과 같은 순서: 교체완료 → 교체 진행중 → 교체검토 필요 → 만료 임박 → 정상 */
function status(m) {
  if (m.disposed) return { t: '폐기', c: 'gray' };
  if (m.replDate) return { t: '교체완료', c: 'blue' };
  if (m.replReason) return { t: '교체 진행중', c: 'violet' };
  if ((m.lends || []).some(l => !l.back)) return { t: '출고중', c: 'violet' };
  const r = reviewDate(m); if (!r) return { t: '정상', c: 'ok' };
  const t = today(); if (t >= r) return { t: '교체검토 필요', c: 'ng' };
  if (t >= addMonths(r, -warnOf())) return { t: '만료 임박', c: 'warn' };
  return { t: '정상', c: 'ok' };
}
const needCheck = m => !!((m.unsure && Object.keys(m.unsure).length) || m.noteAlert);
const label = m => [m.code, m.color, m.paper].filter(Boolean).join(' · ');
const STATES = ['정상', '만료 임박', '교체검토 필요', '교체 진행중', '교체완료', '출고중', '폐기'];
App.MS = { status, reviewDate, label, FIELDS, clientCycle };

const F = { q: '', s: '', c: '', view: 'card' };
const clients = () => [...new Set(App.data.masters.map(m => m.client).filter(Boolean))].sort();
const sortKey = m => [m.client || '', m.group || '', m.code || ''].join('|');

/* ============================ 목록 ============================ */
function renderList(view, params) {
  if (params[0]) return renderDetail(view, params[0]);
  App.setHeader('마스터 샘플 관리대장', 'QF-01 · 등록 · 교체주기 · 출납 · 정기점검 · 엑셀 연동',
    `<button class="btn" id="b-mimp">${icon('up')}<span class="lbl">엑셀 가져오기</span></button><button class="btn" id="b-mexp">${icon('down')}<span class="lbl">엑셀 내보내기</span></button><button class="btn" id="b-mprint">${icon('print')}<span class="lbl">대장 인쇄</span></button><button class="btn" id="b-mqr">${icon('tag')}<span class="lbl">QR 라벨</span></button><button class="btn pri" id="b-madd">${icon('plus')}<span class="lbl">샘플 등록</span></button>`);
  const all = App.data.masters; const cnt = {}; all.forEach(m => { const s = status(m).t; cnt[s] = (cnt[s] || 0) + 1; });
  const chk = all.filter(needCheck).length;
  view.innerHTML = `${App.Proc ? App.Proc.card() : ''}
  <div class="grid g5 ms-kpis" style="margin-bottom:18px">${[['전체', all.length, '#4865c0', ''], ['정상', cnt['정상'] || 0, '#4fb36b', '정상'], ['만료 임박', cnt['만료 임박'] || 0, '#e0a21b', '만료 임박'], ['교체검토 필요', cnt['교체검토 필요'] || 0, '#e04f5f', '교체검토 필요'], ['확인 필요', chk, '#c08a00', '확인 필요']]
    .map(([l, v, c, s]) => `<div class="kpi" style="--c:${c};cursor:pointer" data-s="${s}"><div class="l">${l}</div><div class="v" style="color:${c}">${v}<small>매</small></div></div>`).join('')}</div>
  ${all.length ? '' : `<div class="card ms-hero"><div class="card-b"><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
    <div style="flex:1;min-width:240px"><h3 style="margin:0 0 6px">엑셀 관리대장(QF-01)을 그대로 불러올 수 있어요</h3><div class="muted" style="line-height:1.6">기존 <b>마스터샘플_관리대장_QF-01.xlsx</b> 파일을 선택하면 거래처별 대장 시트의 모든 행, 샘플 사진, 노란 칸(판독 불확실) 메모까지 한 번에 등록됩니다.</div></div>
    <button class="btn pri" onclick="document.getElementById('b-mimp').click()">${icon('up')} 엑셀 파일 선택</button></div></div></div>`}
  <div class="card"><div class="card-b" style="padding:12px 14px"><div class="filters">
    <input class="inp" id="m-q" placeholder="관리번호·그룹·칼라·인쇄지코드·규격·품번·PO·보관위치" style="flex:1;min-width:200px" value="${esc(F.q)}">
    <select class="inp" id="m-c"><option value="">전체 거래처</option>${clients().map(c => `<option ${F.c === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <select class="inp" id="m-s"><option value="">전체 상태</option>${[...STATES, '확인 필요'].map(s => `<option ${F.s === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <div class="seg" id="m-v"><button data-v="card" class="${F.view === 'card' ? 'on' : ''}">카드</button><button data-v="table" class="${F.view === 'table' ? 'on' : ''}">대장표</button></div>
  </div></div></div>
  <div id="m-out"></div>`;
  let seq = 0;
  const draw = async () => {
    const my = ++seq; const q = F.q.toLowerCase();
    const list = all.filter(m => (!F.c || m.client === F.c) && (!F.s || (F.s === '확인 필요' ? needCheck(m) : status(m).t === F.s)) &&
      (!q || [m.code, m.group, m.color, m.paper, m.patName, m.spec, m.specMark, m.custNo, m.sku, m.po, m.location, m.emboss, m.client, m.note].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const out = $('#m-out'); if (!out) return;
    if (!list.length) { out.innerHTML = `<div class="card"><div class="empty">${icon('tag')}${all.length ? '조건에 맞는 샘플이 없습니다' : '등록된 마스터 샘플이 없습니다'}<br>${all.length ? '' : `<button class="btn" style="margin-top:12px" onclick="document.getElementById('b-madd').click()">직접 등록</button>`}</div></div>`; return; }
    const thumbs = await Promise.all(list.map(m => m.photos?.[0] ? App.DB.getPhoto(m.photos[0].id) : null));
    if (my !== seq) return;
    if (F.view === 'table') {
      out.innerHTML = `<div class="card"><div class="card-h"><h3>관리대장</h3><span class="hint">${list.length}매 · 노란 칸 = 판독 불확실(마우스를 올리면 메모)</span></div><div class="tw" style="max-height:72vh"><table class="t ms-t"><thead><tr>
        <th>No</th><th>관리번호</th><th>사진</th><th>그룹</th><th>번호</th><th>거래처</th><th>규격(샘플 표기)</th><th>인쇄지</th><th>구분 A</th><th>구분 B</th><th>칼라코드명</th><th>추가</th><th>제정일</th><th>서명</th><th>서명일</th><th class="num">경과</th><th>교체 검토일</th><th>상태</th><th>보관위치</th><th>비고</th></tr></thead><tbody>
        ${list.map((m, i) => { const s = status(m); const u = m.unsure || {}; const c = k => u[k] ? ` class="unsure" title="${esc(u[k])}"` : '';
          return `<tr class="click" data-id="${m.id}"><td class="muted">${i + 1}</td><td${c('code')}><b>${esc(m.code)}</b></td><td>${thumbs[i] ? `<img class="ms-th" src="${thumbs[i].thumb}" loading="lazy">` : ''}</td><td${c('group')}>${esc(m.group || '')}</td><td${c('sampleNo')}>${esc(m.sampleNo || '')}</td><td>${esc(m.client || '')}</td><td${c('specMark')}>${esc(m.specMark || m.spec || '')}</td><td${c('paper')}>${esc(m.paper || '')}</td><td${c('uvA')}>${esc(m.uvA || '')}</td><td${c('uvB')}>${esc(m.uvB || '')}</td><td${c('color')}>${esc(m.color || '')}</td><td${c('extra')}>${esc(m.extra || '')}</td><td${c('estDate')}>${esc(m.estDate || '')}</td><td${c('sign')}>${esc(m.sign || '')}</td><td${c('signDate')}>${esc(m.signDate || '')}</td><td class="num">${elapsed(m)}</td><td>${reviewDate(m)}</td><td><span class="pill ${s.c}">${s.t}</span></td><td>${esc(m.location || '')}</td><td${m.noteAlert ? ' class="alert"' : c('note')} style="max-width:260px;overflow:hidden;text-overflow:ellipsis">${esc(m.note || '')}</td></tr>`; }).join('')}
        </tbody></table></div></div>`;
    } else {
      out.innerHTML = `<div class="grid" id="m-grid" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">${list.map((m, i) => { const s = status(m); const p = thumbs[i];
        return `<div class="ms-card" data-id="${m.id}"><div class="img">${p ? `<img src="${p.thumb}" loading="lazy">` : icon('tag', 1.2).replace('<svg', '<svg width="44" height="44"')}${needCheck(m) ? '<span class="ms-flag" title="판독 불확실·확인 필요">확인 필요</span>' : ''}${m.sampleNo ? `<span class="ms-no">${esc(m.sampleNo)}</span>` : ''}</div><div class="body">
        <div style="display:flex;justify-content:space-between;gap:6px;align-items:center;margin:0"><b>${esc(m.code)}</b><span class="pill ${s.c}">${s.t}</span></div>
        <div><b style="font-weight:650">${esc(m.color || m.product || '')}</b> ${m.paper ? '· ' + esc(m.paper) : ''}</div><div>${esc(m.client || '')} ${m.group ? '· ' + esc(m.group) : ''}</div>
        <div class="muted">${esc(m.specMark || m.spec || '')}</div><div class="muted">제정 ${m.estDate || '—'} → 검토 ${reviewDate(m) || '—'}</div></div></div>`; }).join('')}</div>`;
    }
    out.onclick = e => { const c = e.target.closest('[data-id]'); if (c) App.go('#/masters/' + c.dataset.id); };
  };
  $('#m-q').oninput = e => { F.q = e.target.value; draw(); };
  $('#m-s').onchange = e => { F.s = e.target.value; draw(); };
  $('#m-c').onchange = e => { F.c = e.target.value; draw(); };
  $('#m-v').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; F.view = b.dataset.v; $$('#m-v button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $$('.kpi[data-s]', view).forEach(k => k.onclick = () => { F.s = k.dataset.s; $('#m-s').value = F.s; draw(); });
  if (App.Proc) App.Proc.bind(view);
  $('#b-madd').onclick = () => edit(null);
  $('#b-mprint').onclick = () => printLedger(F.c);
  $('#b-mqr').onclick = () => qrDialog(App.data.masters.filter(m => (!F.c || m.client === F.c) && (!F.s || (F.s === '확인 필요' ? needCheck(m) : status(m).t === F.s))).sort((a, b) => sortKey(a).localeCompare(sortKey(b))));
  $('#b-mimp').onclick = () => importDialog();
  $('#b-mexp').onclick = () => exportXlsx();
  draw();
}

/* ============================ 등록 / 수정 ============================ */
function nextCode(client) {
  const pre = /홈디포|home ?depot/i.test(client || '') ? 'D' : ((client || 'H').trim().charAt(0).toUpperCase().replace(/[^A-Z]/, 'H'));
  const nums = App.data.masters.map(m => (m.code || '').match(new RegExp('^MS-' + pre + '(\\d{3})-'))).filter(Boolean).map(x => +x[1]);
  return `MS-${pre}${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}-01`;
}
function edit(m) {
  const isNew = !m;
  m = m ? JSON.parse(JSON.stringify(m)) : { id: uid(), code: '', client: F.c || '', estDate: today(), cycle: '', photos: [], lends: [], checks: [] };
  if (isNew) m.code = nextCode(m.client);
  const u = m.unsure || {};
  const fld = (k, ex = '') => { const f = FK[k]; const t = f.date === 1 ? 'date' : 'text';
    return `<div class="field ${u[k] ? 'unsure' : ''}"><label>${f.l}${f.req ? ' *' : ''}${u[k] ? ' <span class="uns-tag">판독 불확실</span>' : ''}</label><input data-k="${k}" type="${t}" value="${esc(m[k] ?? '')}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} ${ex}>${u[k] ? `<small class="uns-memo">${esc(u[k])}</small>` : ''}</div>`; };
  const sec = (t, inner) => `<div class="msec"><div class="msec-h">${t}</div><div class="fgrid">${inner}</div></div>`;
  const md = App.modal({ title: isNew ? '마스터 샘플 등록' : '마스터 샘플 수정 · ' + esc(m.code), wide: true, body: `
    ${sec('식별', fld('code') + fld('group') + fld('sampleNo') + fld('client', 'list="dl-client"'))}
    ${sec('규격 · 인쇄지 · 엠보', fld('spec') + fld('specMark') + fld('paper') + fld('patName') + fld('uvA') + fld('uvB') + fld('emboss') + fld('color') + fld('extra'))}
    ${sec('고객 협의 · 승인', fld('custNo') + fld('sku') + fld('po') + fld('estDate') + fld('sign') + fld('signDate'))}
    ${sec('보관 · 교체주기', `${fld('location')}${fld('manager')}<div class="field"><label>교체 검토 주기 (개월)</label><input data-k="cycle" type="number" value="${esc(m.cycle ?? '')}" placeholder="거래처 기준 ${clientCycle(m.client)}개월"><small class="muted" style="font-size:11px">비우면 거래처 기준 주기 적용</small></div>${fld('srcPhoto')}`)}
    ${sec('교체 이력 <span class="muted" style="font-weight:500">— 교체 사유만 입력하면 「교체 진행중」, 교체일까지 입력하면 「교체완료」</span>', `${fld('replDate')}<div class="field"><label>교체 사유</label><select data-k="replReason"><option value=""></option>${REASONS.map(r => `<option ${m.replReason === r ? 'selected' : ''}>${r}</option>`).join('')}${m.replReason && !REASONS.includes(m.replReason) ? `<option selected>${esc(m.replReason)}</option>` : ''}</select></div><div class="field fspan2"><label>교체 상세내용</label><input data-k="replDetail" value="${esc(m.replDetail || '')}"></div>`)}
    <div class="field ${u.note ? 'unsure' : ''}" style="margin-top:10px"><label>비고 ${m.noteAlert ? '<span class="pill ng" style="margin-left:4px">교체 여부 확인</span>' : ''}</label><textarea data-k="note">${esc(m.note || '')}</textarea></div>
    ${m.noteAlert ? `<label class="chk" style="margin-top:6px"><input type="checkbox" id="na-clear"> 교체 여부 확인 완료 (빨간 비고 해제)</label>` : ''}
    <div style="margin-top:14px"><label class="field" style="display:block"><span style="font-size:11.5px;color:var(--t2);font-weight:650">샘플 사진</span></label><div class="photos" id="mph"></div><input type="file" id="mph-in" accept="image/*" multiple hidden></div>
    <datalist id="dl-client">${clients().map(c => `<option value="${esc(c)}">`).join('')}</datalist>`,
    foot: `${!isNew ? `<button class="btn danger" data-del style="margin-right:auto">${m.disposed ? '폐기 취소' : '폐기 처리'}</button><button class="btn" data-rm>삭제</button>` : ''}<button class="btn" data-close>취소</button><button class="btn pri" data-save>저장</button>` });
  const drawPh = async () => { let h = ''; for (const ph of m.photos) { const p = await App.DB.getPhoto(ph.id); h += `<div class="ph">${p ? `<img src="${p.thumb}" data-zoom="${ph.id}">` : ''}<button class="x" data-rmp="${ph.id}">✕</button></div>`; }
    $('#mph').innerHTML = h + `<label class="ph add" for="mph-in">${icon('cam')}사진 추가</label>`; };
  $('#mph').onclick = e => { if (e.target.dataset.zoom) App.lightbox(e.target.dataset.zoom); if (e.target.dataset.rmp) { m.photos = m.photos.filter(p => p.id !== e.target.dataset.rmp); drawPh(); } };
  $('#mph-in').onchange = async e => { for (const f of e.target.files) { const p = await App.compressImage(f); await App.DB.putPhoto(p); m.photos.push({ id: p.id }); } e.target.value = ''; drawPh(); };
  const clIn = md.el.querySelector('[data-k="client"]'), cdIn = md.el.querySelector('[data-k="code"]');
  cdIn.oninput = () => { cdIn.dataset.touched = 1; };
  if (isNew) clIn.onchange = () => { if (!cdIn.dataset.touched) cdIn.value = nextCode(clIn.value); };
  drawPh();
  md.el.querySelector('[data-save]').onclick = async () => {
    const before = { ...m };
    $$('[data-k]', md.el).forEach(el => m[el.dataset.k] = typeof el.value === 'string' ? el.value.trim() : el.value);
    if (!m.code) { App.toast('관리번호를 입력하세요', 'err'); return; }
    if (App.data.masters.some(x => x.code === m.code && x.id !== m.id)) { App.toast('이미 등록된 관리번호입니다', 'err'); return; }
    if (m.unsure) { for (const k of Object.keys(m.unsure)) if (String(before[k] ?? '') !== String(m[k] ?? '')) delete m.unsure[k]; }
    if ($('#na-clear')?.checked) m.noteAlert = false;
    m.updatedAt = nowStr(); await App.DB.put('masters', m); md.close(); App.toast('저장했습니다', 'ok'); if (location.hash === '#/masters/' + m.id) App.route(); else App.go('#/masters/' + m.id);
  };
  const del = md.el.querySelector('[data-del]');
  if (del) del.onclick = async () => { m.disposed = !m.disposed; m.disposedAt = m.disposed ? today() : ''; await App.DB.put('masters', m); md.close(); App.route(); };
  const rm = md.el.querySelector('[data-rm]');
  if (rm) rm.onclick = async () => { if (!await App.confirm(`<b>${esc(m.code)}</b> 을(를) 대장에서 완전히 삭제할까요?<br><span class="muted">교체·폐기 이력을 남기려면 삭제 대신 교체일 입력이나 폐기 처리를 사용하세요.</span>`, '삭제', true)) return;
    for (const p of m.photos || []) await App.DB.delPhoto(p.id); await App.DB.del('masters', m.id); md.close(); App.go('#/masters'); };
}

/* ============================ 상세 ============================ */
function renderDetail(view, id) {
  const m = App.data.masters.find(x => x.id === id); if (!m) { App.go('#/masters'); return; }
  const s = status(m); const u = m.unsure || {};
  App.setHeader(m.code, [m.client, m.color, m.paper].filter(Boolean).join(' · '), `<a class="btn" href="#/masters">목록</a><button class="btn" id="b-qr1">${icon('tag')}<span class="lbl">QR 라벨</span></button><button class="btn" id="b-lbl">${icon('print')}<span class="lbl">샘플 카드 인쇄</span></button><button class="btn pri" id="b-medit">${icon('edit')}<span class="lbl">수정</span></button>`);
  const linked = App.data.reports.filter(r => r.msId === m.id).sort((a, b) => b.date.localeCompare(a.date));
  const sibs = m.group ? App.data.masters.filter(x => x.group === m.group && x.client === m.client && x.id !== m.id).sort((a, b) => (a.code || '').localeCompare(b.code || '')) : [];
  const open = (m.lends || []).find(l => !l.back);
  const kv = keys => keys.map(k => { const f = FK[k] || { l: k }; const v = m[k]; if (!v && !u[k]) return ''; return `<div class="${u[k] ? 'unsure' : ''}"><small>${f.l}${u[k] ? ' · 판독 불확실' : ''}</small><b>${esc(v || '—')}</b>${u[k] ? `<span class="uns-memo">${esc(u[k])}</span>` : ''}</div>`; }).join('');
  const uk = Object.keys(u);
  view.innerHTML = `
  ${needCheck(m) ? `<div class="ms-warn">${icon('info')}<div style="flex:1"><b>확인 필요</b> — ${uk.length ? `손글씨 판독이 불확실한 칸이 ${uk.length}곳 있습니다 (${uk.map(k => (FK[k] || { l: k }).l).join(', ')}). 실물과 대조해 수정하면 해당 표시는 자동으로 해제됩니다.` : ''}${m.noteAlert ? ` <span style="color:#c4162a;font-weight:700">비고: ${esc(m.note || '')}</span>` : ''}</div>${uk.length ? '<button class="btn sm" id="b-unsure">모두 확인 완료</button>' : ''}</div>` : ''}
  <div class="grid g3" style="margin-bottom:18px">
    <div class="card span2" style="margin:0"><div class="card-h"><h3>샘플 정보</h3><span class="hint">QF-01</span><div class="sp"></div><span class="pill ${s.c}">${s.t}</span></div><div class="card-b">
      <div class="kv">${kv(['code', 'group', 'sampleNo', 'client'])}${m.group ? `<div><small>그룹 보유수</small><b>${sibs.length + 1}매</b></div>` : ''}</div>
      <div class="msec-h" style="margin-top:14px">규격 · 인쇄지 · 엠보</div><div class="kv">${kv(['spec', 'specMark', 'paper', 'patName', 'uvA', 'uvB', 'emboss', 'color', 'extra'])}</div>
      <div class="msec-h" style="margin-top:14px">고객 협의 · 승인 · 교체주기</div><div class="kv">${kv(['custNo', 'sku', 'po', 'estDate', 'sign', 'signDate'])}
        <div><small>경과기간</small><b>${elapsed(m) === '' ? '—' : elapsed(m) + '개월'}</b></div><div><small>교체 검토일 (${cycleOf(m)}개월)</small><b>${reviewDate(m) || '—'}</b></div>${kv(['location', 'manager', 'srcPhoto'])}${m.disposedAt ? `<div><small>폐기일</small><b>${esc(m.disposedAt)}</b></div>` : ''}</div>
      ${m.replReason || m.replDate ? `<div class="msec-h" style="margin-top:14px">교체 이력</div><div class="kv">${kv(['replDate', 'replReason', 'replDetail'])}</div>` : ''}
      ${m.note ? `<div style="margin-top:12px;white-space:pre-wrap;${m.noteAlert ? 'color:#c4162a;font-weight:650' : 'color:var(--t2)'}">${esc(m.note)}</div>` : ''}</div></div>
    <div class="card" style="margin:0"><div class="card-h"><h3>사진</h3></div><div class="card-b"><div class="photos" id="md-ph" style="grid-template-columns:repeat(2,1fr)"></div>
      ${sibs.length ? `<div class="msec-h" style="margin-top:14px">같은 마스터 그룹 · ${esc(m.group)}</div>${sibs.map(x => `<a href="#/masters/${x.id}" class="ms-sib"><span><b>${esc(x.code)}</b> ${esc(x.sampleNo || '')}</span><span class="pill ${status(x).c}">${status(x).t}</span></a>`).join('')}` : ''}</div></div>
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
  $('#b-qr1').onclick = () => qrDialog([m]);
  const save = async () => { m.updatedAt = nowStr(); await App.DB.put('masters', m); App.route(); };
  if ($('#b-unsure')) $('#b-unsure').onclick = async () => { if (!await App.confirm('판독 불확실 표시를 모두 해제할까요?<br><span class="muted">실물과 대조해 값이 맞는 것을 확인한 경우에만 해제하세요.</span>', '해제')) return; m.unsure = {}; save(); };
  if ($('#b-out')) $('#b-out').onclick = () => { const md = App.modal({ title: '출고 등록', body: `<div class="fgrid"><div class="field"><label>출고일</label><input id="l1" type="date" value="${today()}"></div><div class="field"><label>출고자 *</label><input id="l2"></div><div class="field fspan2"><label>목적</label><select id="l3">${['LOT 비교', '고객 확인', '생산 셋업', 'PSI 검수', '현장 배포', '교육', '기타'].map(x => `<option>${x}</option>`).join('')}</select></div></div>`, foot: '<button class="btn" data-close>취소</button><button class="btn pri" data-ok>등록</button>' });
    md.el.querySelector('[data-ok]').onclick = () => { if (!$('#l2').value.trim()) { App.toast('출고자를 입력하세요', 'err'); return; } (m.lends = m.lends || []).push({ id: uid(), out: $('#l1').value, outBy: $('#l2').value, purpose: $('#l3').value }); md.close(); save(); }; };
  if ($('#b-back')) $('#b-back').onclick = () => { const md = App.modal({ title: '반납 처리', body: `<div class="fgrid"><div class="field"><label>반납일</label><input id="b1" type="date" value="${today()}"></div><div class="field"><label>반납자 *</label><input id="b2"></div><div class="field"><label>상태</label><select id="b3"><option>양호</option><option>이상</option></select></div></div>`, foot: '<button class="btn" data-close>취소</button><button class="btn pri" data-ok>반납</button>' });
    md.el.querySelector('[data-ok]').onclick = () => { if (!$('#b2').value.trim()) { App.toast('반납자를 입력하세요', 'err'); return; } Object.assign(open, { back: $('#b1').value, backBy: $('#b2').value, state: $('#b3').value }); md.close(); save(); }; };
  $('#b-chk').onclick = () => { const md = App.modal({ title: '정기 점검 등록', body: `<div class="fgrid"><div class="field"><label>점검일</label><input id="c1" type="date" value="${today()}"></div><div class="field"><label>점검자 *</label><input id="c2"></div><div class="field"><label>색차 ΔE</label><input id="c3" type="number" step="0.01" inputmode="decimal"></div><div class="field"><label>외관 상태</label><select id="c4"><option>양호</option><option>오염</option><option>변색</option><option>파손</option></select></div><div class="field"><label>판정</label><select id="c5"><option>적합</option><option>부적합</option></select></div><div class="field fspan2"><label>비고</label><input id="c6"></div></div>`, foot: '<button class="btn" data-close>취소</button><button class="btn pri" data-ok>등록</button>' });
    md.el.querySelector('[data-ok]').onclick = () => { if (!$('#c2').value.trim()) { App.toast('점검자를 입력하세요', 'err'); return; } (m.checks = m.checks || []).push({ id: uid(), date: $('#c1').value, by: $('#c2').value, dE: $('#c3').value, look: $('#c4').value, judge: $('#c5').value, note: $('#c6').value }); md.close(); save(); }; };
}

/* ============================ 엑셀 (ExcelJS — 필요할 때만 로드) ============================ */
function loadExcel() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js'; s.onload = () => res(window.ExcelJS); s.onerror = () => rej(new Error('엑셀 모듈을 불러오지 못했습니다 (네트워크 확인)')); document.head.appendChild(s); });
}
App.loadExcel = loadExcel;
App.xlCellVal = v => cellVal(v);
const norm = s => String(s ?? '').replace(/\s+/g, '');
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
function cellVal(v) {
  if (v == null) return '';
  if (v instanceof Date) return isNaN(v) ? '' : dstr(v);
  if (typeof v === 'object') {
    if ('result' in v) return cellVal(v.result);
    if (v.richText) return v.richText.map(t => t.text).join('').trim();
    if ('text' in v) return String(v.text).trim();
    return '';
  }
  return String(v).trim();
}
const noteText = n => !n ? '' : typeof n === 'string' ? n : (n.texts || []).map(t => t.text).join('');
const YELLOW = new Set(['FFFFF2CC', 'FFFFFF00', 'FFFFEB9C', 'FFFFE699', 'FFFFF200']);
const isYellow = c => { const a = c.fill && c.fill.fgColor && c.fill.fgColor.argb; return !!a && YELLOW.has(a.toUpperCase()); };
const isRed = c => { const a = c.font && c.font.color && c.font.color.argb; if (!a) return false; const h = a.slice(-6); const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4), 16); return r > 150 && g < 80 && b < 80; };
const tlRC = im => { const tl = im.range.tl; return { r: Math.round(tl.nativeRow ?? tl.row), c: Math.round(tl.nativeCol ?? tl.col) }; };
function numNear(ws, rowMax, labelTxt) {
  for (let r = 1; r <= rowMax; r++) { const row = ws.getRow(r); let found = 0;
    for (let c = 1; c <= 40; c++) { const t = norm(cellVal(row.getCell(c).value)); if (!found && t.includes(labelTxt)) { found = c; continue; }
      if (found && c <= found + 4) { const v = +t; if (t && v > 0) return v; } } }
  return 0;
}
function parseWorkbook(wb) {
  const sheets = []; const big = new Map();
  /* 사진 시트: 'MS-H001-02  칼라' 캡션 아래 같은 열의 큰 사진 → 관리번호에 연결 */
  wb.eachSheet(ws => {
    const caps = []; ws.eachRow((row, r) => row.eachCell((c, ci) => { const mm = cellVal(c.value).match(/^(MS-[A-Z]+\d{3}-\d{2})\b/); if (mm) caps.push({ r: r - 1, c: ci - 1, code: mm[1] }); }));
    if (caps.length < 2) return;
    for (const im of ws.getImages()) { const p = tlRC(im); const cand = caps.filter(x => x.c === p.c && x.r < p.r).sort((a, b) => b.r - a.r)[0];
      if (cand && !big.has(cand.code)) big.set(cand.code, im.imageId); }
  });
  wb.eachSheet(ws => {
    let hr = 0; const map = {}; let photoCol = 0;
    for (let r = 1; r <= 12 && !hr; r++) { const row = ws.getRow(r); const hs = {}; row.eachCell((c, ci) => { hs[ci] = norm(cellVal(c.value)); });
      if (!Object.values(hs).includes('관리번호')) continue;
      hr = r; const used = new Set();
      for (const [ci, h] of Object.entries(hs)) { if (h.startsWith('샘플사진')) { photoCol = +ci; continue; }
        const f = FIELDS.find(f => !used.has(f.k) && f.a.some(a => h.startsWith(a))); if (f) { map[ci] = f.k; used.add(f.k); } } }
    if (!hr) return;
    const cycle = numNear(ws, hr - 1, '교체검토주기'), warn = numNear(ws, hr - 1, '사전알림');
    const small = new Map(); if (photoCol) for (const im of ws.getImages()) { const p = tlRC(im); if (p.c === photoCol - 1) small.set(p.r + 1, im.imageId); }
    const rows = [];
    for (let r = hr + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r); const rec = {}; const unsure = {}; let alert = false;
      for (const [ci, k] of Object.entries(map)) { const c = row.getCell(+ci); let v = cellVal(c.value);
        if (FK[k].date && /^\d{5}(\.\d+)?$/.test(v)) v = dstr(new Date(Math.round((+v - 25569) * 864e5)));
        rec[k] = v; const nt = noteText(c.note).trim(); if (isYellow(c)) unsure[k] = nt || '손글씨 판독 불확실'; else if (nt) unsure[k] = nt;
        if (k === 'note' && v && isRed(c)) alert = true; }
      if (!rec.code) continue;
      rec.unsure = unsure; rec.noteAlert = alert;
      rec.__img = big.has(rec.code) ? big.get(rec.code) : (small.has(r) ? small.get(r) : null);
      rows.push(rec);
    }
    if (rows.length) { const cnt = {}; rows.forEach(x => { if (x.client) cnt[x.client] = (cnt[x.client] || 0) + 1; }); const client = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; sheets.push({ name: ws.name, rows, cycle, warn, client }); }
  });
  return sheets;
}
function importDialog() {
  const md = App.modal({ title: '엑셀 관리대장 가져오기', wide: true, body: `
    <div class="imp-drop" id="imp-drop">${icon('up')}<b>QF-01 관리대장 엑셀 파일(.xlsx)을 선택하거나 여기로 끌어다 놓으세요</b><span class="muted">「관리번호」 머리글이 있는 모든 대장 시트를 읽습니다 · 사진 시트의 원본 사진은 관리번호로 자동 연결됩니다</span><input type="file" id="imp-f" accept=".xlsx" hidden></div>
    <div id="imp-prev"></div>`, foot: '<button class="btn" data-close>닫기</button><button class="btn pri" data-go disabled>가져오기</button>' });
  const drop = $('#imp-drop', md.el), fin = $('#imp-f', md.el), go = md.el.querySelector('[data-go]'), prev = $('#imp-prev', md.el);
  drop.onclick = e => { if (e.target !== fin) fin.click(); };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('on'); }; drop.ondragleave = () => drop.classList.remove('on');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('on'); if (e.dataTransfer.files[0]) read(e.dataTransfer.files[0]); };
  fin.onchange = () => fin.files[0] && read(fin.files[0]);
  let parsed = null, wb = null;
  async function read(file) {
    go.disabled = true; parsed = null;
    prev.innerHTML = `<div class="imp-busy"><span class="spin"></span> 엑셀 읽는 중… (${(file.size / 1048576).toFixed(1)}MB)</div>`;
    try { const X = await loadExcel(); wb = new X.Workbook(); await wb.xlsx.load(await file.arrayBuffer()); parsed = parseWorkbook(wb); }
    catch (e) { console.error(e); prev.innerHTML = `<div class="ms-warn">${esc(e.message || '엑셀 파일을 읽을 수 없습니다')}</div>`; return; }
    if (!parsed.length) { prev.innerHTML = `<div class="ms-warn">「관리번호」 머리글이 있는 시트를 찾지 못했습니다. QF-01 양식인지 확인하세요.</div>`; return; }
    const byCode = new Map(App.data.masters.map(m => [m.code, m]));
    const tot = { n: 0, add: 0, img: 0, uns: 0 };
    const rowsH = parsed.map(s => { const add = s.rows.filter(r => !byCode.has(r.code)).length, img = s.rows.filter(r => r.__img != null).length, uns = s.rows.filter(r => Object.keys(r.unsure).length || r.noteAlert).length;
      tot.n += s.rows.length; tot.add += add; tot.img += img; tot.uns += uns;
      return `<tr><td><b>${esc(s.name)}</b></td><td class="num">${s.rows.length}</td><td class="num">${add}</td><td class="num">${s.rows.length - add}</td><td class="num">${img}</td><td class="num">${uns}</td><td class="num">${s.cycle ? s.cycle + '개월' : '—'}</td></tr>`; }).join('');
    const cycTxt = parsed.filter(s => s.cycle && s.client).map(s => `${esc(s.client)} <b>${s.cycle}개월</b>`).join(', '), warn = parsed.find(s => s.warn)?.warn;
    prev.innerHTML = `<div class="msec-h" style="margin-top:14px">${esc(file.name)}</div>
      <div class="tw"><table class="t"><thead><tr><th>시트</th><th class="num">샘플</th><th class="num">신규</th><th class="num">갱신</th><th class="num">사진</th><th class="num">확인 필요</th><th class="num">교체주기</th></tr></thead><tbody>${rowsH}
      <tr style="font-weight:800"><td>합계</td><td class="num">${tot.n}</td><td class="num">${tot.add}</td><td class="num">${tot.n - tot.add}</td><td class="num">${tot.img}</td><td class="num">${tot.uns}</td><td></td></tr></tbody></table></div>
      <div style="display:grid;gap:8px;margin-top:12px">
        <label class="chk"><input type="checkbox" id="o-ph" checked> 샘플 사진 함께 가져오기 <span class="muted">(사진이 없는 샘플에만 추가)</span></label>
        <label class="chk"><input type="checkbox" id="o-upd" checked> 이미 있는 관리번호는 엑셀 내용으로 갱신 <span class="muted">(출납·점검 기록과 사진은 유지)</span></label>
        ${cycTxt ? `<label class="chk"><input type="checkbox" id="o-set" checked> 대장 설정값을 거래처별 교체 주기로 적용: ${cycTxt}${warn ? ` · 사전 알림 <b>${warn}개월</b>` : ''}</label>` : ''}
      </div><div id="imp-pg" style="margin-top:12px"></div>`;
    go.disabled = false;
  }
  go.onclick = async () => {
    if (!parsed) return; go.disabled = true; md.el.querySelectorAll('[data-close]').forEach(b => b.disabled = true);
    const withPh = $('#o-ph', md.el)?.checked, upd = $('#o-upd', md.el)?.checked, setC = $('#o-set', md.el)?.checked;
    const all = parsed.flatMap(s => s.rows); const byCode = new Map(App.data.masters.map(m => [m.code, m]));
    const pg = $('#imp-pg', md.el); let done = 0, add = 0, up = 0, ph = 0, skip = 0;
    const bar = () => { pg.innerHTML = `<div class="imp-bar"><i style="width:${(done / all.length * 100).toFixed(1)}%"></i></div><div class="muted" style="font-size:12px;margin-top:4px">${done} / ${all.length} 처리 중… 사진 ${ph}장</div>`; };
    bar();
    try {
      if (setC) { const map = st().msCycleByClient = st().msCycleByClient || {}; parsed.forEach(s => { if (s.cycle && s.client) { const k = Object.keys(map).find(c => ckey(c) === ckey(s.client)) || s.client; map[k] = s.cycle; } }); const w = parsed.find(s => s.warn)?.warn; if (w) st().msWarn = w; await App.DB.saveSettings(); }
      for (const r of all) {
        const ex = byCode.get(r.code); const img = r.__img; delete r.__img;
        let m;
        if (ex) { if (!upd) { skip++; done++; continue; } m = Object.assign({}, ex); FIELDS.forEach(f => { m[f.k] = r[f.k] ?? ''; }); m.unsure = r.unsure; m.noteAlert = r.noteAlert; up++; }
        else { m = Object.assign({ id: uid(), photos: [], lends: [], checks: [], createdAt: nowStr() }, r); add++; }
        m.source = 'xlsx'; m.updatedAt = nowStr();
        if (withPh && img != null && !(m.photos || []).length) {
          try { const media = wb.getImage(img); const ext = media.extension === 'jpg' ? 'jpeg' : media.extension;
            const p = await App.compressImage(new Blob([media.buffer], { type: 'image/' + ext }), 1400, 0.8); p.name = m.code + '.jpg'; await App.DB.putPhoto(p); m.photos = [{ id: p.id }]; ph++; } catch (e) { console.warn('photo', m.code, e); }
        }
        await App.DB.put('masters', m); byCode.set(m.code, m); done++; if (done % 5 === 0 || done === all.length) bar();
      }
    } catch (e) { console.error(e); App.toast('가져오기 중 오류: ' + e.message, 'err'); }
    md.close(); App.toast(`가져오기 완료 — 신규 ${add} · 갱신 ${up}${skip ? ' · 건너뜀 ' + skip : ''} · 사진 ${ph}장`, 'ok');
    F.s = ''; F.c = ''; if (location.hash === '#/masters') App.route(); else App.go('#/masters');
  };
}

/* QF-01 양식 그대로 내보내기: 거래처별 대장 시트 + 목록 시트, 자동 계산 수식(No·보유수·경과·검토일·상태) 유지, 사진 썸네일 포함
   → 엑셀에서 수정한 뒤 다시 「엑셀 가져오기」로 되돌릴 수 있음 */
async function exportXlsx() {
  if (!App.data.masters.length) { App.toast('내보낼 샘플이 없습니다', 'err'); return; }
  App.toast('엑셀 만드는 중…');
  let X; try { X = await loadExcel(); } catch (e) { App.toast(e.message, 'err'); return; }
  const wb = new X.Workbook(); wb.creator = 'KDF LVT Inspection'; wb.created = new Date();
  const warn = warnOf();
  const NAVY = 'FF1F2F57', GRAY = 'FFF2F2F2', BAND = 'FFEEF3FA', YEL = 'FFFFF2CC';
  const thin = { style: 'thin', color: { argb: 'FFB8C2D3' } }; const box = { top: thin, left: thin, bottom: thin, right: thin };
  const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const W = { D: 11, E: 5, G: 8, H: 21, I: 15, J: 9, K: 11, L: 9, M: 9, N: 15, O: 16, P: 9, Q: 12, R: 10, S: 10, T: 11, U: 9, V: 11, Z: 11, AA: 9, AB: 11, AC: 10, AD: 18, AE: 32, AF: 9 };
  const COLS = [['A', 'No', 5], ['B', '관리번호', 13], ['C', '샘플 사진', 9], ['F', '그룹\n보유수', 6], ['W', '경과기간\n(개월)', 8], ['X', '교체 검토일', 11], ['Y', '상태', 12], ...FIELDS.filter(f => f.k !== 'code').map(f => [f.col, f.h, W[f.col] || 10])];
  const groups = {}; App.data.masters.forEach(m => (groups[m.client || '미지정'] = groups[m.client || '미지정'] || []).push(m));
  for (const [client, arr] of Object.entries(groups).sort((a, b) => b[1].length - a[1].length)) {
    const ws = wb.addWorksheet(`${client} 대장`.replace(/[\\/*?:[\]]/g, '').slice(0, 31), { views: [{ state: 'frozen', xSplit: 2, ySplit: 5 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    COLS.forEach(([c, , w]) => ws.getColumn(c).width = w);
    ws.getCell('A1').value = 'KDF | UNIDECO'; ws.getCell('A1').font = { bold: true, size: 14, color: { argb: NAVY } };
    ws.getCell('D1').value = `마스터 샘플 관리대장 — ${client}`; ws.getCell('D1').font = { bold: true, size: 16, color: { argb: NAVY } };
    ws.getCell('AE1').value = 'QF-01 · KDF 지적자산 (무단 반출 금지)'; ws.getCell('AE1').font = { size: 9, color: { argb: 'FF8090A8' } };
    const lab = (a, v) => { ws.getCell(a).value = v; ws.getCell(a).font = { bold: true, size: 9, color: { argb: 'FF5A6782' } }; };
    lab('B2', '작성자'); ws.getCell('C2').value = st().msAuthor || '김동현 부장';
    lab('D2', '기준일(오늘)'); ws.getCell('F2').value = { formula: 'TODAY()', result: new Date(today() + 'T00:00:00Z') }; ws.getCell('F2').numFmt = 'yyyy-mm-dd';
    lab('H2', '교체 검토 주기(개월)'); const cyc = clientCycle(client); ws.getCell('J2').value = cyc; lab('K2', '사전 알림(개월)'); ws.getCell('M2').value = warn; lab('N2', '거래처'); ws.getCell('O2').value = client;
    ['J2', 'M2'].forEach(a => { ws.getCell(a).fill = fill(YEL); ws.getCell(a).font = { bold: true }; ws.getCell(a).alignment = { horizontal: 'center' }; });
    lab('B3', '상태 범례'); [['C3', '정상', 'FFE3F4E8'], ['D3', '만료 임박', 'FFFFF3DC'], ['E3', '교체검토 필요', 'FFFDE4E7'], ['F3', '교체 진행중', 'FFEFE9FC'], ['G3', '교체완료', 'FFE8EDFB']].forEach(([a, t, c]) => { const x = ws.getCell(a); x.value = t; x.fill = fill(c); x.font = { size: 9, bold: true }; x.alignment = { horizontal: 'center' }; });
    ws.getCell('H3').value = '노란 칸 = 손글씨 판독 불확실(메모 확인) · 빨간 비고 = 교체 여부 확인 · 회색 칸 = 자동 계산(수식, 수정 금지)'; ws.getCell('H3').font = { size: 9, color: { argb: 'FF5A6782' } };
    ws.getRow(5).height = 34;
    COLS.forEach(([c, h]) => { const x = ws.getCell(c + '5'); x.value = h; x.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9.5 }; x.fill = fill(NAVY); x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; x.border = box; });
    ws.autoFilter = { from: 'A5', to: 'AF5' };
    const list = arr.slice().sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const gcount = {}; list.forEach(m => { if (m.group) gcount[m.group] = (gcount[m.group] || 0) + 1; });
    let r = 6, band = false, lastG = null;
    for (const m of list) {
      ws.getRow(r).height = 60; if (m.group !== lastG) { band = !band; lastG = m.group; }
      const set = (c, v) => { const x = ws.getCell(c + r); x.value = v; return x; };
      FIELDS.forEach(f => { let v = m[f.k] ?? ''; if (f.date && isDate(v)) v = new Date(v + 'T00:00:00Z');
        if (f.k === 'note' && m.disposed) v = [m.note, `폐기 ${m.disposedAt || ''}`].filter(Boolean).join(' / ');
        const x = set(f.col, v === '' ? null : v); if (v instanceof Date) x.numFmt = 'yyyy-mm-dd'; });
      const s = status(m), rv = reviewDate(m), el = elapsed(m);
      set('A', { formula: `IF(AND(G${r}="",T${r}=""),"",ROW()-5)`, result: r - 5 });
      set('F', { formula: `IF(D${r}="","",COUNTIF($D$6:$D$505,D${r})&"매")`, result: m.group ? gcount[m.group] + '매' : '' });
      set('W', { formula: `IF(T${r}="","",DATEDIF(T${r},IF(AB${r}<>"",AB${r},$F$2),"m"))`, result: el === '' ? '' : el });
      set('X', { formula: `IF(T${r}="","",EDATE(T${r},${cycleOf(m) !== cyc ? cycleOf(m) : '$J$2'}))`, result: rv ? new Date(rv + 'T00:00:00Z') : '' }).numFmt = 'yyyy-mm-dd';
      set('Y', { formula: `IF(T${r}="","",IF(AB${r}<>"","교체완료",IF(AC${r}<>"","교체 진행중",IF($F$2>=X${r},"교체검토 필요",IF($F$2>=EDATE(X${r},-$M$2),"만료 임박","정상")))))`, result: ['폐기', '출고중'].includes(s.t) ? '정상' : s.t });
      COLS.forEach(([c]) => { const x = ws.getCell(c + r); x.border = box; x.alignment = { vertical: 'middle', horizontal: ['AD', 'AE', 'N'].includes(c) ? 'left' : 'center', wrapText: true }; x.font = { size: 9.5, bold: c === 'B' };
        if (['A', 'F', 'W', 'X', 'Y'].includes(c)) x.fill = fill(GRAY); else if (band && ['D', 'E', 'J', 'O'].includes(c)) x.fill = fill(BAND); });
      for (const [k, memo] of Object.entries(m.unsure || {})) { const f = FK[k]; if (!f) continue; const x = ws.getCell(f.col + r); x.fill = fill(YEL); if (memo && memo !== '손글씨 판독 불확실') x.note = memo; }
      if (m.noteAlert) ws.getCell('AE' + r).font = { size: 9.5, color: { argb: 'FFC00000' }, bold: true };
      ws.getCell('AC' + r).dataValidation = { type: 'list', allowBlank: true, formulae: ['목록!$A$2:$A$7'] };
      if (m.photos?.[0]) { const p = await App.DB.getPhoto(m.photos[0].id);
        if (p && p.thumb) { const id = wb.addImage({ base64: p.thumb, extension: 'jpeg' }); const ar = (p.w && p.h) ? p.w / p.h : 0.8; const h = 74; ws.addImage(id, { tl: { col: 2.06, row: r - 1 + 0.05 }, ext: { width: Math.min(62, h * ar), height: Math.min(h, 62 / ar) }, editAs: 'oneCell' }); } }
      r++;
    }
  }
  const l2 = wb.addWorksheet('목록'); l2.getCell('A1').value = '교체 사유'; l2.getCell('A1').font = { bold: true }; REASONS.forEach((x, i) => l2.getCell('A' + (i + 2)).value = x);
  const buf = await wb.xlsx.writeBuffer();
  App.download(`마스터샘플_관리대장_QF-01_${today().replace(/-/g, '').slice(2)}.xlsx`, new Blob([buf]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  App.toast('QF-01 양식 엑셀로 내보냈습니다', 'ok');
}

/* ============================ 인쇄 ============================ */
function printLedger(client) {
  const list = App.data.masters.filter(m => !client || m.client === client).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  if (!list.length) { App.toast('인쇄할 샘플이 없습니다', 'err'); return; }
  const by = {}; list.forEach(m => (by[m.client || '미지정'] = by[m.client || '미지정'] || []).push(m));
  const PER = 34; let docs = '';
  for (const [c, arr] of Object.entries(by)) {
    const pages = Math.ceil(arr.length / PER);
    for (let p = 0; p < pages; p++) {
      const part = arr.slice(p * PER, (p + 1) * PER);
      const body = `<table class="ledger"><thead><tr><th>No</th><th>관리번호</th><th>그룹</th><th>번호</th><th>규격(샘플 표기)</th><th>인쇄지</th><th>구분 A</th><th>구분 B</th><th>칼라코드명</th><th>추가</th><th>제정일</th><th>서명일</th><th>교체 검토일</th><th>상태</th><th>보관위치</th></tr></thead><tbody>
        ${part.map((m, i) => { const u = m.unsure || {}; const y = k => u[k] ? ' class="uns"' : ''; const s = status(m);
          return `<tr><td>${p * PER + i + 1}</td><td${y('code')}><b>${esc(m.code)}</b></td><td${y('group')}>${esc(m.group || '')}</td><td${y('sampleNo')}>${esc(m.sampleNo || '')}</td><td${y('specMark')}>${esc(m.specMark || m.spec || '')}</td><td${y('paper')}>${esc(m.paper || '')}</td><td${y('uvA')}>${esc(m.uvA || '')}</td><td${y('uvB')}>${esc(m.uvB || '')}</td><td${y('color')} style="text-align:left">${esc(m.color || '')}</td><td>${esc(m.extra || '')}</td><td${y('estDate')}>${esc(m.estDate || '')}</td><td${y('signDate')}>${esc(m.signDate || '')}</td><td>${reviewDate(m)}</td><td class="${s.c === 'ng' ? 'ng' : ''}">${s.t}</td><td>${esc(m.location || '')}</td></tr>`; }).join('')}</tbody></table>
        <div style="font-size:9px;color:#666;margin-top:5px">교체 검토 주기 ${clientCycle(c)}개월 · 사전 알림 ${warnOf()}개월 · 음영 칸 = 손글씨 판독 불확실(실물 대조 필요)</div>`;
      docs += App.docHTML({ title: `마스터 샘플 관리대장 — ${c}`, sub: 'MASTER SAMPLE LEDGER · QF-01', no: `${arr.length}매 · ${p + 1}/${pages}쪽<br>기준일 ${today()}`, body, cls: 'compact' });
    }
  }
  App.print(docs);
}
/* ---------- QR 라벨 ----------
   QR = 사이트 주소 + #/ms/관리번호 → 폰 카메라로 찍으면 (로그인 후) 해당 샘플 화면이 열림.
   데이터는 기기별 저장이므로, 대장을 가져온 기기에서 열립니다. */
const msURL = m => App.siteURL() + '#/ms/' + encodeURIComponent(m.code);
function qrDialog(list) {
  if (!list.length) { App.toast('라벨을 만들 샘플이 없습니다', 'err'); return; }
  const md = App.modal({ title: `QR 라벨 인쇄 · ${list.length}매`, body: `
    <div class="fgrid"><div class="field"><label>라벨 크기</label><select id="q-sz"><option value="m">중 (A4 한 장 3×7 = 21개)</option><option value="s">소 (A4 한 장 4×10 = 40개)</option><option value="l">대 (A4 한 장 2×4 = 8개)</option></select></div>
    <div class="field"><label>시작 위치 (이미 쓴 라벨 건너뛰기)</label><input id="q-skip" type="number" min="0" value="0"></div></div>
    <div class="qr-prev" id="q-prev"></div>
    <div class="muted" style="font-size:11.5px;line-height:1.6;margin-top:8px">휴대폰 카메라로 QR을 찍으면 이 사이트의 해당 샘플 화면이 열립니다(비밀번호 입력 후). 샘플 데이터가 들어 있는 기기에서 열리고, 데이터가 없는 기기에서는 라벨에 적힌 정보가 표시됩니다.</div>`,
    foot: '<button class="btn" data-close>취소</button><button class="btn pri" data-ok>인쇄</button>' });
  const prev = () => { $('#q-prev', md.el).innerHTML = labelHTML(list[0], $('#q-sz', md.el).value); };
  $('#q-sz', md.el).onchange = prev; prev();
  md.el.querySelector('[data-ok]').onclick = () => { const sz = $('#q-sz', md.el).value, skip = Math.max(0, +$('#q-skip', md.el).value || 0); md.close(); printLabels(list, sz, skip); };
}
function labelHTML(m, sz) {
  const rows = sz === 's' ? [m.code, [m.color, m.paper].filter(Boolean).join(' · ')] : [m.code, [m.color, m.paper].filter(Boolean).join(' · '), [m.client, m.group, m.sampleNo].filter(Boolean).join(' · '), m.specMark || m.spec || '', m.estDate ? `제정 ${m.estDate} → 검토 ${reviewDate(m)}` : ''];
  return `<div class="qlab ${sz}">${App.qrSVG(msURL(m), { margin: 1 })}<div class="qt"><b>${esc(rows[0])}</b>${rows.slice(1).filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}${sz !== 's' ? '<i>KDF 마스터 샘플 · 지적자산</i>' : ''}</div></div>`;
}
function printLabels(list, sz, skip) {
  const per = { s: 40, m: 21, l: 8 }[sz]; const cells = [...Array(skip).fill(null), ...list];
  let docs = '';
  for (let i = 0; i < cells.length; i += per) docs += `<div class="lsheet ${sz}">${cells.slice(i, i + per).map(m => m ? labelHTML(m, sz) : '<div class="qlab empty"></div>').join('')}</div>`;
  App.print(docs);
}
/* QR로 들어온 주소: #/ms/관리번호 */
function renderByCode(view, [code]) {
  code = decodeURIComponent(code || ''); const m = App.data.masters.find(x => x.code === code);
  if (m) { location.replace('#/masters/' + m.id); return; }
  App.setHeader('마스터 샘플 ' + code, 'QR 조회');
  view.innerHTML = `<div class="card"><div class="empty">${icon('tag')}<b>${esc(code)}</b> 샘플이 이 기기에 없습니다.<br><span class="muted">마스터 샘플 관리 → 엑셀 가져오기로 관리대장을 불러오면 QR로 바로 열립니다.</span><br><a class="btn pri" style="margin-top:12px" href="#/masters">마스터 샘플 관리로</a></div></div>`;
}
App.routes.ms = { nav: 'masters', render: renderByCode };
async function printCard(m) {
  const p = m.photos?.[0] ? await App.DB.getPhoto(m.photos[0].id) : null;
  const rows = [...FIELDS.filter(f => !['replDetail', 'srcPhoto', 'note'].includes(f.k)).map(f => [f.l, m[f.k], (m.unsure || {})[f.k]]), ['교체 검토일', reviewDate(m)], ['상태', status(m).t]].filter(([, v]) => v);
  const body = `<div style="display:grid;grid-template-columns:1.15fr 1fr;gap:14px">
    <table class="info">${rows.map(([k, v, u]) => `<tr><th style="width:34%">${k}</th><td${u ? ' class="uns"' : ''}>${esc(v || '')}${u ? ` <small style="color:#9a6b00">(${esc(u)})</small>` : ''}</td></tr>`).join('')}</table>
    <div style="border:1px solid #9aa4b2;display:flex;align-items:center;justify-content:center;min-height:300px">${p ? `<img src="${p.full}" style="max-width:100%;max-height:520px">` : '<span style="color:#999">사진 없음</span>'}</div></div>
    ${m.note ? `<div class="sec">비고</div><div style="font-size:11px;${m.noteAlert ? 'color:#c4162a;font-weight:700' : ''}">${esc(m.note)}</div>` : ''}
    <div class="sec">점검 이력</div><table><tr><th>점검일</th><th>점검자</th><th>ΔE</th><th>외관</th><th>판정</th></tr>${(m.checks || []).slice(-10).map(c => `<tr><td>${esc(c.date)}</td><td>${esc(c.by)}</td><td>${esc(c.dE)}</td><td>${esc(c.look)}</td><td>${esc(c.judge)}</td></tr>`).join('') || '<tr><td colspan="5">-</td></tr>'}</table>`;
  App.print(App.docHTML({ title: '마스터 샘플 카드', sub: 'MASTER SAMPLE CARD · QF-01', qr: msURL(m), no: `<b>${esc(m.code)}</b><br>상태 ${status(m).t}`, body }));
}
App.routes.masters = { nav: 'masters', render: renderList };
})();

/* ============================================================
   성적서 ↔ 마스터 샘플 자동 매칭
   제품명 ≈ 칼라코드명, 인쇄지 코드(KWxxxx), PTN ≈ SKU/고객 품번, 거래처(브랜드 별칭 포함), 규격 표기로 점수 계산
   ============================================================ */
(function () {
const { esc, $$ } = App;
const nz = s => String(s ?? '').toLowerCase().replace(/[\s\-_.,·/()'"]+/g, '');
/* 같은 거래처의 여러 이름: Metro = Metroflor = HMTX = THD(홈디포). 짧은 이름은 단어가 정확히 같을 때만 (예: Metropolitan 은 다른 거래처) */
const CLIENT_ALIAS = [['hmtx', 'metro', 'metroflor', 'metrofloor', '메트로', '메트로플로', 'aspecta', 'teknoflor', 'thd', '홈디포', '홈데포', 'homedepot']];
const clientKey = c => { const n = nz(c); if (!n) return ''; const words = String(c).toLowerCase().split(/[\s\-_.,·/()'"]+/);
  const g = CLIENT_ALIAS.find(a => a.some(x => n === x || words.includes(x) || (!['metro', '메트로', 'thd'].includes(x) && n.includes(x)))); return g ? g[0] : n; };
function lev(a, b) { const m = a.length, n = b.length; if (!m || !n) return Math.max(m, n); let p = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
const sim = (a, b) => { a = nz(a); b = nz(b); if (!a || !b) return 0; return 1 - lev(a, b) / Math.max(a.length, b.length); };
const kwOf = s => (String(s ?? '').match(/kw\s*-?\s*\d{3,5}/ig) || []).map(x => x.replace(/[\s-]/g, '').toUpperCase());
const specKey = s => { const t = String(s ?? '').toLowerCase().replace(/\s+/g, ''); const a = t.match(/0?(\.\d+)\/(\d(?:\.\d)?)t/); const b = t.match(/(\d+)"?x(\d+)"?/); return [a ? a[1] + '/' + a[2] : '', b ? b[1] + 'x' + b[2] : '']; };
const RETIRED = ['교체완료', '폐기'];

function score(r, m) {
  let s = 0; const why = [], warn = [];
  const prod = r.product || '', kws = kwOf([r.ptn, r.product, r.lot, r.remark].join(' '));
  if (m.paper && kws.includes(String(m.paper).replace(/[\s-]/g, '').toUpperCase())) { s += 60; why.push('인쇄지 코드 일치'); }
  const cs = [m.color, m.patName].filter(Boolean).map(c => ({ c, v: nz(c) === nz(prod) ? 1 : sim(c, prod) }));
  const best = cs.sort((a, b) => b.v - a.v)[0];
  if (best && prod) {
    if (best.v === 1) { s += 50; why.push('제품명 = 칼라코드명'); }
    else if (nz(best.c).length >= 4 && (nz(prod).includes(nz(best.c)) || nz(best.c).includes(nz(prod)))) { s += 35; why.push('제품명 포함'); if (Math.abs(nz(best.c).length - nz(prod).length) <= 2) warn.push(`제품명 철자 확인: 성적서 「${prod}」 / 마스터 「${best.c}」`); }
    else if (best.v >= 0.75) { s += 25; why.push('제품명 비슷함'); warn.push(`제품명 철자 확인: 성적서 「${prod}」 / 마스터 「${best.c}」`); }
  }
  if (r.ptn && [m.sku, m.custNo].some(x => x && nz(x) === nz(r.ptn))) { s += 40; why.push('PTN = SKU/고객 품번'); }
  if (!s) return null;
  const rc = clientKey(r.client), mc = clientKey(m.client);
  if (rc && mc && rc === mc) { s += 15; why.push(nz(r.client) === nz(m.client) ? '거래처 일치' : `거래처 일치(${m.client} 계열)`); }
  else if (rc && mc) warn.push(`거래처가 다릅니다: 성적서 「${r.client}」 / 마스터 「${m.client}」`);
  const rs = specKey(`${r.lot || ''} ${r.topT || ''}/${r.thk || ''}T`), ms = specKey(m.specMark || m.spec);
  if (rs.some((x, i) => x && x === ms[i])) { s += 5; why.push('규격 일치'); }
  if (m.paper && !kws.length) warn.push(`성적서에 인쇄지 코드가 없습니다 (마스터: ${m.paper}). PTN 칸에 함께 적어 두면 다음부터 바로 찾습니다`);
  return { m, s, why, warn };
}
/* 후보: 같은 마스터 그룹(①②③)은 하나로 묶고, 사용 중인 샘플 우선 */
function match(r, limit = 3) {
  const all = App.data.masters.map(m => score(r, m)).filter(x => x && x.s >= 35);
  const rank = y => y.s * 10 - (RETIRED.includes(App.MS.status(y.m).t) ? 5 : 0) - (parseInt(String(y.m.code).slice(-2)) || 0) * 0.01;
  const byG = new Map();
  all.forEach(x => { const g = x.m.group || x.m.id; const cur = byG.get(g);
    if (!cur) byG.set(g, { ...x, members: [x.m] }); else { const mem = [...cur.members, x.m]; if (rank(x) > rank(cur)) Object.assign(cur, x); cur.members = mem; } });
  return [...byG.values()].sort((a, b) => b.s - a.s).slice(0, limit);
}
/* 연결된 마스터와 성적서 비교 */
function check(r, m) { const x = score(r, m); return x ? x : { m, s: 0, why: [], warn: ['성적서의 제품명·PTN이 이 마스터 샘플과 맞지 않습니다. 연결이 맞는지 확인하세요'] }; }

function cardHTML(m, opts = {}) {
  const st = App.MS.status(m); const rv = App.MS.reviewDate(m);
  const kv = [['관리번호', `<b>${esc(m.code)}</b>`], ['거래처', esc(m.client)], ['칼라코드명', `<b>${esc(m.color || '')}</b>`], ['인쇄지 코드', esc(m.paper || '—')], ['규격', esc(m.specMark || m.spec || '—')], ['엠보 / UV', esc(m.emboss || [m.uvA, m.uvB].filter(Boolean).join('/') || '—')], ['교체 검토일', esc(rv || '—')], ['보관위치', esc(m.location || '—')]];
  return `<div class="msl ${opts.sug ? 'sug' : ''}"><div class="msl-img" data-msph="${m.photos?.[0]?.id || ''}">${App.icon('tag')}</div>
    <div class="msl-b"><div class="msl-h"><span class="pill ${st.c}">${st.t}</span>${opts.badge || ''}</div>
      <div class="msl-kv">${kv.map(([k, v]) => `<div><small>${k}</small><span>${v}</span></div>`).join('')}</div>
      ${opts.members && opts.members.length > 1 ? `<div class="muted" style="font-size:11.5px;margin-top:6px">같은 마스터 ${opts.members.length}매: ${opts.members.map(x => esc(x.code)).join(', ')}</div>` : ''}
      ${opts.why && opts.why.length ? `<div style="font-size:11.5px;margin-top:6px;color:var(--blue2)">✔ ${opts.why.map(esc).join(' · ')}</div>` : ''}
      ${(opts.warn || []).map(w => `<div class="msl-warn">⚠ ${esc(w)}</div>`).join('')}
      <div class="btns" style="margin-top:10px">${opts.btns || ''}<a class="btn sm" href="#/masters/${m.id}">마스터 샘플 열기 →</a></div></div></div>`;
}
async function fillPhotos(root) {
  for (const el of $$('[data-msph]', root)) { const id = el.dataset.msph; if (!id) continue; const p = await App.DB.getPhoto(id); if (p) { el.innerHTML = `<img src="${p.thumb}" alt="">`; el.style.cursor = 'zoom-in'; el.onclick = () => App.lightbox(id); } }
}
Object.assign(App.MS, { clientKey, match, check, cardHTML, fillPhotos });
})();
