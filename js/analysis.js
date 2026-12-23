/* ============================================================
   품질 분석 (SPC) — 공정능력 · 관리도 · 분포 · 그룹 비교 · 상관 · 추이 · 파레토
   ============================================================ */
(function () {
'use strict';
const { $, $$, esc, fmt, fmtN, icon } = App;
const S = { from: '', to: '', client: '', ptn: '', machine: '', shift: '', item: 'thk', cc: 'xr', grp: 'machine', sx: 'thk', sy: 'wl', last: 0 };

function baseList() {
  return App.data.reports.filter(r => r.status === 'done' && (!S.from || r.date >= S.from) && (!S.to || r.date <= S.to)
    && (!S.client || r.client === S.client) && (!S.ptn || r.ptn === S.ptn) && (!S.machine || r.machine === S.machine) && (!S.shift || r.shift === S.shift))
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || '').localeCompare(b.createdAt || ''));
}
/* 항목 데이터 추출 → { subgroups, reports, lsl, usl, target, dev, note } */
function itemData(it, list) {
  const { specOf, numVals, poolTol } = App.Insp;
  const rows = list.map(r => ({ r, v: numVals(r, it.id), sp: specOf(it, r) })).filter(x => x.v.length);
  if (S.last) rows.splice(0, Math.max(0, rows.length - S.last));
  let lsl = null, usl = null, target = null, dev = false, note = '';
  if (it.mode === 'nom') {
    const noms = [...new Set(rows.map(x => x.sp?.target).filter(v => v != null))];
    const pt = poolTol(rows.map(x => x.sp)), tol = pt ? `${pt.usl >= 0 ? '+' : ''}${pt.usl} / ${pt.lsl}` : '';
    if (noms.length <= 1) { if (pt) { target = noms[0]; lsl = +(target + pt.lsl).toFixed(6); usl = +(target + pt.usl).toFixed(6);
      if (pt.mixed) note = `거래처나 성적서에 따라 공차가 다른 데이터가 섞여 있어, 가장 많이 쓰인 공차 ${tol} 로 분석합니다. 거래처 필터로 좁히면 해당 거래처 규격으로 분석됩니다.`; } }
    else {
      dev = true; if (pt) ({ lsl, usl } = pt); target = 0;
      rows.forEach(x => { x.v = x.v.map(v => +(v - (x.sp?.target ?? 0)).toFixed(6)); });
      note = `기준치수가 다른 제품(${noms.length}종)이 섞여 있어 편차(측정값 − 기준값)로 분석합니다. 공차는 최빈값 ${tol} 적용 · 제품/PTN 필터로 좁히면 실측값으로 분석됩니다.`;
    }
  } else { lsl = App.num(it.lsl); usl = App.num(it.usl); target = App.num(it.target); if (App.num(it.avgUsl) != null) note = `측정값 하나하나를 개별 기준(${usl != null ? '≤ ' + usl : '없음'})으로 분석합니다. 성적서 판정에는 시료 평균 ≤ ${it.avgUsl} 기준도 함께 적용됩니다.`; }
  return { rows, subgroups: rows.map(x => x.v), lsl, usl, target, warn: it.mode === 'fixed' ? App.num(it.warn) : null, warnLo: it.mode === 'fixed' && it.warnAbs && App.num(it.warn) != null ? -it.warn : null, dev, note };
}
const cpkColor = v => v == null ? '#cbd3df' : v >= 1.33 ? '#2f9d5a' : v >= 1 ? '#e0a21b' : '#e04f5f';

function render(view) {
  App.setHeader('품질 분석 · SPC', '공정능력지수 · 관리도 · 분포 · 추이 분석',
    `<button class="btn" id="b-axlsx">${icon('down')}<span class="lbl">분석 엑셀</span></button><button class="btn pri" id="b-aprint">${icon('print')}<span class="lbl">분석 보고서 PDF</span></button>`);
  const done = App.data.reports.filter(r => r.status === 'done');
  /* 호기는 아직 데이터가 없어도 공장별 목록을 항상 먼저 보여 준다 */
  const uniq = k => [...new Set([...(k === 'machine' ? App.INLINE_MACHINES : []), ...done.map(r => r[k]).filter(Boolean).sort()])];
  const sel = (id, label, k) => `<select class="inp" id="${id}"><option value="">${label}</option>${uniq(k).map(v => `<option ${S[id.slice(2)] === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
  const nums = App.Insp.items().filter(i => i.mode !== 'okng');
  if (!nums.find(i => i.id === S.item)) S.item = nums[0]?.id;
  if (!nums.find(i => i.id === S.sx)) S.sx = nums[0]?.id;
  if (!nums.find(i => i.id === S.sy)) S.sy = (nums[1] || nums[0])?.id;
  view.innerHTML = `
  <div class="card"><div class="card-b" style="padding:12px 14px"><div class="filters">
    <input class="inp" type="date" id="a-from" value="${S.from}"><span class="muted">~</span><input class="inp" type="date" id="a-to" value="${S.to}">
    ${sel('a-client', '전체 거래처', 'client')}${sel('a-ptn', '전체 PTN', 'ptn')}${sel('a-machine', '전체 호기', 'machine')}
    <select class="inp" id="a-shift"><option value="">주·야 전체</option><option ${S.shift === '주간' ? 'selected' : ''}>주간</option><option ${S.shift === '야간' ? 'selected' : ''}>야간</option></select>
    <select class="inp" id="a-last"><option value="0">전체 기간 부분군</option>${[25, 50, 100].map(n => `<option value="${n}" ${S.last === n ? 'selected' : ''}>최근 ${n}개 부분군</option>`).join('')}</select>
    <button class="btn sm ghost" id="a-reset">초기화</button>
  </div></div></div>
  <div class="grid g4" id="a-kpi" style="margin-bottom:18px"></div>
  <div class="card"><div class="card-h"><h3>분석 항목</h3><div class="sp"></div><div class="seg" id="a-items" style="flex-wrap:wrap">${nums.map(i => `<button data-id="${i.id}">${esc(i.name)}</button>`).join('')}</div></div>
    <div class="card-b"><div id="a-note"></div><div class="cap-grid" id="a-cap"></div></div></div>
  <div class="card"><div class="card-h"><h3>관리도</h3><span class="hint" id="cc-hint"></span><div class="sp"></div>
      <div class="seg" id="a-cc"><button data-v="xr">X̄-R</button><button data-v="xs">X̄-S</button><button data-v="imr">I-MR</button></div></div>
    <div class="card-b"><div id="cc1"></div><div id="cc2" style="margin-top:6px"></div>
      ${Charts.legend([['#4865c0', '측정 데이터'], ['#e04f5f', 'UCL / LCL', 1], ['#2f9d5a', '중심선(CL)'], ['#fdecee', '2σ~3σ 영역'], ['#fff7e6', '1σ~2σ 영역']])}
      <div id="cc-rules" style="margin-top:12px"></div></div></div>
  <div class="grid g2" style="margin-bottom:18px">
    <div class="card"><div class="card-h"><h3>공정능력 히스토그램</h3></div><div class="card-b"><div id="ch-hist"></div>${Charts.legend([['#4865c0', '빈도'], ['#f08a4b', '정규분포 (전체 σ)'], ['#7c5cd6', '정규분포 (군내 σ)', 1], ['#e04f5f', '규격한계']])}</div></div>
    <div class="card"><div class="card-h"><h3>정규확률도 (Q-Q)</h3><span class="hint" id="qq-hint"></span></div><div class="card-b"><div id="ch-qq"></div></div></div>
  </div>
  <div class="grid g2" style="margin-bottom:18px">
    <div class="card"><div class="card-h"><h3>그룹별 분포 비교</h3><div class="sp"></div><div class="seg" id="a-grp"><button data-v="machine">호기</button><button data-v="shift">주야</button><button data-v="client">거래처</button><button data-v="month">월</button><button data-v="inspector">검사자</button><button data-v="prodMgr">생산담당</button></div></div><div class="card-b"><div id="ch-box"></div></div></div>
    <div class="card"><div class="card-h"><h3>상관 분석</h3><div class="sp"></div>
      <select class="inp" id="a-sx" style="width:auto;padding:5px 8px">${nums.map(i => `<option value="${i.id}" ${S.sx === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select><span class="muted">vs</span>
      <select class="inp" id="a-sy" style="width:auto;padding:5px 8px">${nums.map(i => `<option value="${i.id}" ${S.sy === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></div>
      <div class="card-b"><div id="ch-sc"></div><div id="sc-stat" class="muted" style="font-size:12.5px;margin-top:6px"></div></div></div>
  </div>
  <div class="grid g2" style="margin-bottom:18px">
    <div class="card"><div class="card-h"><h3>항목별 공정능력 (Cpk)</h3><span class="hint">1.33 이상 우수 · 1.00 미만 개선 필요</span></div><div class="card-b"><div id="ch-cpk"></div></div></div>
    <div class="card"><div class="card-h"><h3>월별 · 항목별 합격률</h3><span class="hint">측정값 기준 OK 비율</span></div><div class="card-b"><div id="ch-heat"></div></div></div>
  </div>
  <div class="grid g3">
    <div class="card"><div class="card-h"><h3>월별 검사 건수 · 합격률</h3></div><div class="card-b"><div id="ch-trend"></div>${Charts.legend([['#4865c0', '검사 건수'], ['#f08a4b', '합격률(%)']])}</div></div>
    <div class="card"><div class="card-h"><h3>불량 항목 파레토</h3></div><div class="card-b"><div id="ch-par"></div></div></div>
    <div class="card"><div class="card-h"><h3>불합격률 p 관리도</h3><span class="hint">월별</span></div><div class="card-b"><div id="ch-p"></div></div></div>
  </div>`;
  const re = () => draw();
  [['a-from', 'from'], ['a-to', 'to'], ['a-client', 'client'], ['a-ptn', 'ptn'], ['a-machine', 'machine'], ['a-shift', 'shift']].forEach(([id, k]) => $('#' + id).onchange = e => { S[k] = e.target.value; re(); });
  $('#a-last').onchange = e => { S.last = +e.target.value; re(); };
  $('#a-reset').onclick = () => { Object.assign(S, { from: '', to: '', client: '', ptn: '', machine: '', shift: '', last: 0 }); render(view); };
  $('#a-items').onclick = e => { if (e.target.dataset.id) { S.item = e.target.dataset.id; re(); } };
  $('#a-cc').onclick = e => { if (e.target.dataset.v) { S.cc = e.target.dataset.v; re(); } };
  $('#a-grp').onclick = e => { if (e.target.dataset.v) { S.grp = e.target.dataset.v; re(); } };
  $('#a-sx').onchange = e => { S.sx = e.target.value; re(); }; $('#a-sy').onchange = e => { S.sy = e.target.value; re(); };
  $('#b-aprint').onclick = printAnalysis;
  $('#b-axlsx').onclick = exportAnalysis;
  draw();
}

function capCells(a, it, d) {
  const g = SPC.grade(a.cpk); const dec = it.dec ?? 3;
  const c = (l, v, col) => `<div class="cap-cell"><div class="l">${l}</div><div class="v" ${col ? `style="color:${col}"` : ''}>${v}</div></div>`;
  return c('Cpk', a.cpk != null ? a.cpk.toFixed(2) : '—', cpkColor(a.cpk)) + c('Cp', a.cp != null ? a.cp.toFixed(2) : '—') + c('Ppk', a.ppk != null ? a.ppk.toFixed(2) : '—') + c('Pp', a.pp != null ? a.pp.toFixed(2) : '—') + c('Cpm', a.cpm != null ? a.cpm.toFixed(2) : '—')
    + c('판정', `<span class="pill ${g.c}" style="font-size:12.5px">${g.t}</span>`)
    + c('평균 X̄', fmt(a.mean, dec + 1)) + c('σ 군내 (' + (a.withinMethod || '-') + ')', fmt(a.sdWithin, dec + 1)) + c('σ 전체', fmt(a.sdOverall, dec + 1))
    + c('LSL / USL', `<span style="font-size:14px">${a.lsl ?? '—'} / ${a.usl ?? '—'}</span>`) + c('Min / Max', `<span style="font-size:14px">${fmt(a.min, dec)} / ${fmt(a.max, dec)}</span>`)
    + c('데이터 (n / 부분군)', `${a.n} <small class="muted">/ ${a.k}</small>`) + c('예상 불량 PPM', a.ppmExp != null ? fmtN(a.ppmExp, 0) : '—', a.ppmExp > 2700 ? '#e04f5f' : null) + c('실측 불량 PPM', fmtN(a.ppmObs, 0), a.ppmObs > 0 ? '#e04f5f' : null)
    + c('시그마 수준', a.sigmaLevel != null ? a.sigmaLevel.toFixed(2) + 'σ' : '—') + c('왜도 / 첨도', `<span style="font-size:14px">${a.skew != null ? a.skew.toFixed(2) : '—'} / ${a.kurt != null ? a.kurt.toFixed(2) : '—'}</span>`);
}

/* 관리도 데이터 */
function ccData(d, it) {
  const labels = d.rows.map(x => x.r.date.slice(5) + (x.r.ptn ? ' ' + x.r.ptn : ''));
  const tips = d.rows.map(x => `${x.r.no} · ${x.r.client || ''} · ${x.r.machine || ''}`);
  const dec = (it.dec ?? 3) + 1;
  if (S.cc === 'imr' || !d.subgroups.some(g => g.length >= 2)) {
    const flat = []; d.rows.forEach((x, k) => x.v.forEach((v, j) => flat.push({ y: v, label: labels[k] + ' #' + (j + 1), short: x.r.date.slice(5), tip: tips[k] })));
    const c = SPC.imr(flat.map(p => p.y)); if (!c) return null;
    const fl = SPC.rules(c.x, c.cl, c.sigma);
    return { kind: 'I-MR', top: { pts: flat.map((p, i) => ({ ...p, flags: fl[i] })), cl: c.cl, ucl: c.ucl, lcl: c.lcl, sigma: c.sigma, dec, extra: spec(d) },
      bot: { pts: c.mr.map((v, i) => ({ y: v, short: flat[i].short, label: 'MR ' + flat[i].label })), cl: c.mrcl, ucl: c.mrucl, lcl: 0, dec, color: '#7c5cd6' }, flags: fl, labels: flat.map(p => p.label), n: 1 };
  }
  const c = S.cc === 'xs' ? SPC.xbarS(d.subgroups) : SPC.xbarR(d.subgroups); if (!c) return null;
  const keep = d.rows.filter(x => x.v.length >= 2);
  const fl = SPC.rules(c.xb, c.cl, c.sigma);
  const lab = keep.map(x => x.r.date.slice(5) + (x.r.ptn ? ' ' + x.r.ptn : '')), tp = keep.map(x => `${x.r.no} · ${x.r.client || ''} · ${x.r.machine || ''} · n=${x.v.length}`);
  const sec = S.cc === 'xs' ? c.S : c.R;
  return { kind: S.cc === 'xs' ? 'X̄-S' : 'X̄-R', n: c.n,
    top: { pts: c.xb.map((y, i) => ({ y, label: lab[i], short: keep[i].r.date.slice(5), tip: tp[i], flags: fl[i] })), cl: c.cl, ucl: c.ucl, lcl: c.lcl, sigma: c.sigma, dec, extra: spec(d) },
    bot: { pts: sec.map((y, i) => ({ y, label: (S.cc === 'xs' ? 'S ' : 'R ') + lab[i], short: keep[i].r.date.slice(5) })), cl: S.cc === 'xs' ? c.scl : c.rcl, ucl: S.cc === 'xs' ? c.sucl : c.rucl, lcl: S.cc === 'xs' ? c.slcl : c.rlcl, dec, color: '#7c5cd6' },
    flags: fl, labels: lab };
}
const spec = d => [d.warn != null ? { y: d.warn, label: '주의', color: '#e0a21b' } : null, d.warnLo != null ? { y: d.warnLo, label: '주의', color: '#e0a21b' } : null, d.usl != null ? { y: d.usl, label: 'USL', color: '#c2185b' } : null, d.lsl != null ? { y: d.lsl, label: 'LSL', color: '#c2185b' } : null].filter(Boolean);

function draw() {
  Charts.disconnectAll();
  $$('#a-items button').forEach(b => b.classList.toggle('on', b.dataset.id === S.item));
  $$('#a-cc button').forEach(b => b.classList.toggle('on', b.dataset.v === S.cc));
  $$('#a-grp button').forEach(b => b.classList.toggle('on', b.dataset.v === S.grp));
  const list = baseList(); const its = App.Insp.items(); const it = its.find(i => i.id === S.item);
  const d = itemData(it, list); const a = SPC.analyze(d.subgroups, d.lsl, d.usl, d.target);
  // KPI
  const pass = list.filter(r => r.result === 'pass').length, fail = list.filter(r => r.result === 'fail').length;
  const meas = list.reduce((s, r) => s + its.reduce((t, i) => t + App.Insp.cells(r, i).filter(v => v !== '' && v != null).length, 0), 0);
  $('#a-kpi').innerHTML = [['분석 대상 성적서', list.length, '건', '#4865c0'], ['누적 측정 데이터', fmtN(meas, 0), '개', '#7c5cd6'], ['합격률', pass + fail ? (pass / (pass + fail) * 100).toFixed(1) : '—', '%', '#4fb36b'], [`${it.name} Cpk`, a.cpk != null ? a.cpk.toFixed(2) : '—', '', cpkColor(a.cpk)]]
    .map(([l, v, u, c]) => `<div class="kpi" style="--c:${c}"><div class="l">${esc(l)}</div><div class="v" style="color:${c}">${v}<small>${u}</small></div></div>`).join('');
  $('#a-note').innerHTML = d.note ? `<div class="banner">${icon('info')}<div>${esc(d.note)}</div></div>` : (!d.subgroups.length ? `<div class="banner warn">${icon('info')}<div>선택한 조건에 <b>${esc(it.name)}</b> 측정 데이터가 없습니다. 완료된 성적서만 분석에 사용됩니다.</div></div>` : '');
  $('#a-cap').innerHTML = capCells(a, it, d);
  // 관리도
  const cc = ccData(d, it);
  if (cc) {
    Charts.mount($('#cc1'), Charts.control, { ...cc.top, height: 250 }); Charts.mount($('#cc2'), Charts.control, { ...cc.bot, height: 170 });
    $('#cc-hint').textContent = `${cc.kind} 관리도 · 부분군 크기 n=${cc.n}${d.dev ? ' · 편차 기준' : ''}`;
    const viol = []; cc.flags.forEach((f, i) => { if (f.length) viol.push(`<li><b>${esc(cc.labels[i])}</b> — ${f.map(x => SPC.RULE_TXT[x]).join(', ')}</li>`); });
    $('#cc-rules').innerHTML = viol.length ? `<div class="banner warn" style="margin:0">${icon('info')}<div><b>관리 이상 신호 ${viol.length}건</b> (Western Electric 규칙)<ul class="rule-list">${viol.slice(-12).join('')}</ul>${viol.length > 12 ? '<div class="muted">최근 12건만 표시</div>' : ''}</div></div>`
      : `<div class="banner" style="margin:0;background:#e9f7ef;color:#16613a">${icon('info')}<div>관리 이상 신호가 없습니다. 공정이 통계적 관리 상태입니다.</div></div>`;
  } else { $('#cc1').innerHTML = Charts.control({ pts: [] }, 600); $('#cc2').innerHTML = ''; $('#cc-rules').innerHTML = ''; $('#cc-hint').textContent = ''; }
  // 히스토그램 / QQ
  const all = d.subgroups.flat();
  Charts.mount($('#ch-hist'), Charts.histogram, { values: all, lsl: d.lsl, usl: d.usl, target: d.target, warn: d.warn, warnLo: d.warnLo, mean: a.mean, sd: a.sdOverall, sdWithin: a.sdWithin });
  Charts.mount($('#ch-qq'), Charts.qq, { values: all });
  const qfit = all.length >= 5 ? SPC.pearson(all.slice().sort((x, y) => x - y).map((_, i) => SPC.invPhi((i + 1 - .375) / (all.length + .25))), all.slice().sort((x, y) => x - y)) : null;
  $('#qq-hint').textContent = qfit ? `상관계수 r = ${qfit.r.toFixed(3)} ${qfit.r > .98 ? '· 정규성 양호' : qfit.r > .95 ? '· 정규성 보통' : '· 비정규 의심'}` : '';
  // 그룹 상자그림
  const gk = r => S.grp === 'month' ? r.date.slice(0, 7) : (r[S.grp] || '미지정');
  const gm = {}; d.rows.forEach(x => { (gm[gk(x.r)] = gm[gk(x.r)] || []).push(...x.v); });
  Charts.mount($('#ch-box'), Charts.box, { groups: Object.keys(gm).sort().slice(-12).map(k => ({ label: k, values: gm[k] })), lsl: d.lsl, usl: d.usl, warn: d.warn, warnLo: d.warnLo });
  // 상관 (부분군 평균끼리)
  const ix = its.find(i => i.id === S.sx), iy = its.find(i => i.id === S.sy);
  const pts = list.map(r => { const vx = App.Insp.numVals(r, ix.id), vy = App.Insp.numVals(r, iy.id); return vx.length && vy.length ? { x: +SPC.mean(vx).toFixed(5), y: +SPC.mean(vy).toFixed(5), tip: r.no } : null; }).filter(Boolean);
  const fit = SPC.pearson(pts.map(p => p.x), pts.map(p => p.y));
  Charts.mount($('#ch-sc'), Charts.scatter, { pts, fit, xLabel: ix.name + ' (X̄)', yLabel: iy.name + ' (X̄)' });
  $('#sc-stat').innerHTML = fit ? `n=${pts.length} · 상관계수 r = <b>${fit.r.toFixed(3)}</b> · R² = ${fit.r2.toFixed(3)} · 회귀식 Y = ${fit.a.toFixed(4)} ${fit.b >= 0 ? '+' : '−'} ${Math.abs(fit.b).toFixed(4)}X · ${Math.abs(fit.r) >= .7 ? '강한' : Math.abs(fit.r) >= .4 ? '중간' : '약한'} ${fit.r >= 0 ? '양' : '음'}의 상관` : '';
  // 항목별 Cpk
  const nums = its.filter(i => i.mode !== 'okng');
  const cpks = nums.map(i => { const dd = itemData(i, list); const aa = SPC.analyze(dd.subgroups, dd.lsl, dd.usl, dd.target); return { i, a: aa }; });
  Charts.mount($('#ch-cpk'), Charts.hbars, { labels: cpks.map(x => x.i.name), values: cpks.map(x => x.a.cpk), colors: v => cpkColor(v), fmt: v => v.toFixed(2), tips: cpks.map(x => `n=${x.a.n} · Ppk ${x.a.ppk != null ? x.a.ppk.toFixed(2) : '—'}`), refs: [{ x: 1, label: '1.00', color: '#e0a21b' }, { x: 1.33, label: '1.33', color: '#2f9d5a' }] });
  // 히트맵 (월 × 항목 합격률)
  const months = [...new Set(list.map(r => r.date.slice(0, 7)))].sort().slice(-12);
  const judgeItems = its.filter(i => i.mode === 'okng' || (i.mode === 'nom') || i.lsl != null || i.usl != null);
  const cells = judgeItems.map(i => months.map(mo => { let ok = 0, tot = 0; list.filter(r => r.date.startsWith(mo)).forEach(r => { const sp = App.Insp.specOf(i, r); App.Insp.cells(r, i).forEach(v => { const j = App.Insp.judgeVal(i, v, sp); if (j !== null) { tot++; if (j) ok++; } }); });
    return tot ? { v: ok / tot, s: (ok / tot * 100).toFixed(0), t: `합격 ${ok}/${tot} (${(ok / tot * 100).toFixed(1)}%)` } : null; }));
  Charts.mount($('#ch-heat'), Charts.heatmap, { rows: judgeItems.map(i => i.name), cols: months.map(m => m.slice(2).replace('-', '.')), cells, color: v => v >= .999 ? '#2f9d5a' : v >= .97 ? '#7cc48f' : v >= .9 ? '#f6c945' : v >= .8 ? '#f08a4b' : '#e04f5f', textColor: v => v >= .9 && v < .97 ? '#5a4300' : '#fff' });
  // 월별 추이
  const allMonths = [...new Set(list.map(r => r.date.slice(0, 7)))].sort().slice(-12);
  const cnt = allMonths.map(m => list.filter(r => r.date.startsWith(m)).length);
  const pr = allMonths.map(m => { const l = list.filter(r => r.date.startsWith(m) && r.result); return l.length ? l.filter(r => r.result === 'pass').length / l.length * 100 : null; });
  Charts.mount($('#ch-trend'), Charts.combo, { labels: allMonths.map(m => m.slice(2).replace('-', '.')), bars: cnt, line: pr, barLabel: '건수', lineLabel: '합격률', lfmt: v => Math.round(v) + '%' });
  // 파레토
  const ngc = its.map(i => list.filter(r => [...(r.ngItems || []), ...App.Insp.internalNg(r)].includes(i.id)).length);
  Charts.mount($('#ch-par'), Charts.pareto, { labels: its.map(i => i.name), values: ngc });
  // p 관리도
  const pc = SPC.pchart(allMonths.map(m => { const l = list.filter(r => r.date.startsWith(m) && r.result); return { label: m.slice(2).replace('-', '.'), d: l.filter(r => r.result === 'fail').length, n: l.length }; }).filter(g => g.n));
  if (pc) Charts.mount($('#ch-p'), Charts.control, { pts: pc.pts.map(p => ({ y: p.p * 100, short: p.label, label: `${p.label}  불합격 ${p.d}/${p.n}`, flags: p.p > p.ucl ? [1] : [] })), cl: pc.pb * 100, ucl: SPC.mean(pc.pts.map(p => p.ucl)) * 100, lcl: SPC.mean(pc.pts.map(p => p.lcl)) * 100, dec: 1, height: 230, color: '#e04f5f' });
  else $('#ch-p').innerHTML = Charts.control({ pts: [] }, 400);
  S._cache = { list, it, d, a, cc, cpks };
}

/* 분석 결과 엑셀: 공정능력 요약(전 항목) · 선택 항목 부분군 데이터 · 관리도 값 · 그룹별 비교 */
async function exportAnalysis() {
  const { list, it, d, a, cc, cpks } = S._cache || {}; if (!list || !list.length) { App.toast('분석할 데이터가 없습니다', 'err'); return; }
  App.toast('엑셀 만드는 중…');
  let wb; try { wb = await App.xlNew(); } catch (e) { App.toast(e.message, 'err'); return; }
  const cond = [S.from || S.to ? `기간 ${S.from || '처음'} ~ ${S.to || '현재'}` : '전체 기간', S.client && '거래처 ' + S.client, S.ptn && 'PTN ' + S.ptn, S.machine && '호기 ' + S.machine, S.shift, S.last && `최근 ${S.last}개 부분군`].filter(Boolean).join(' · ') + ` · 성적서 ${list.length}건`;
  const r4 = (v, n = 4) => v == null || isNaN(v) ? '' : +(+v).toFixed(n);
  App.xlTable(wb, '공정능력 요약', '공정능력 분석 요약', cond,
    ['항목', '단위', 'n', '부분군', '평균', 'σ 군내', 'σ 전체', 'Min', 'Max', 'LSL', 'USL', 'Cp', 'Cpk', 'Pp', 'Ppk', 'Cpm', '예상 불량 PPM', '실측 불량 PPM', '시그마 수준', '왜도', '첨도', '판정'],
    cpks.map(({ i, a: x }) => [i.name, i.unit || '', x.n, x.k, r4(x.mean, 5), r4(x.sdWithin, 5), r4(x.sdOverall, 5), r4(x.min, 4), r4(x.max, 4), x.lsl ?? '', x.usl ?? '', r4(x.cp, 3), r4(x.cpk, 3), r4(x.pp, 3), r4(x.ppk, 3), r4(x.cpm, 3), x.ppmExp != null ? Math.round(x.ppmExp) : '', x.ppmObs != null ? Math.round(x.ppmObs) : '', r4(x.sigmaLevel, 2), r4(x.skew, 3), r4(x.kurt, 3), SPC.grade(x.cpk).t]));
  const maxN = Math.max(1, ...d.rows.map(x => x.v.length));
  App.xlTable(wb, `${it.name} 데이터`, `${it.name} 측정 데이터 (부분군)`, cond + (d.note ? ' · ' + d.note : ''),
    ['No', '성적서 번호', '검사일', '주야', '거래처', '제품', 'PTN', '호기', ...Array.from({ length: maxN }, (_, k) => 'x' + (k + 1)), '평균', '범위 R', '표준편차 S', 'LSL', 'USL'],
    d.rows.map((x, k) => [k + 1, x.r.no, x.r.date, x.r.shift, x.r.client, x.r.product, x.r.ptn, x.r.machine, ...Array.from({ length: maxN }, (_, j) => x.v[j] ?? ''), r4(SPC.mean(x.v), 5), x.v.length > 1 ? r4(Math.max(...x.v) - Math.min(...x.v), 5) : '', x.v.length > 1 ? r4(SPC.sd(x.v), 5) : '', d.lsl ?? '', d.usl ?? '']), { freezeCols: 2 });
  if (cc) {
    const RN = ['', '규칙1: 3σ 밖', '규칙2: 9점 연속 한쪽', '규칙3: 6점 연속 증가/감소', '규칙4: 14점 교대', '규칙5: 3점 중 2점 2σ 밖'];
    App.xlTable(wb, `${it.name} 관리도`, `${it.name} ${cc.kind} 관리도 값`, cond + ` · 중심선 ${r4(cc.top.cl, 5)} · UCL ${r4(cc.top.ucl, 5)} · LCL ${r4(cc.top.lcl, 5)}`,
      ['No', '구분', cc.kind.startsWith('I') ? '개별값 X' : '평균 X̄', 'CL', 'UCL', 'LCL', cc.kind.includes('S') ? 'S' : cc.kind.startsWith('I') ? 'MR' : 'R', 'CL(2)', 'UCL(2)', '이상 판정'],
      cc.top.pts.map((p, k) => [k + 1, p.label || '', r4(p.y, 5), r4(cc.top.cl, 5), r4(cc.top.ucl, 5), r4(cc.top.lcl, 5), cc.bot.pts[k] ? r4(cc.bot.pts[k].y, 5) : '', r4(cc.bot.cl, 5), r4(cc.bot.ucl, 5), (p.flags || []).map(f => RN[f] || '규칙' + f).join(', ') || '정상']));
  }
  const keys = [['client', '거래처'], ['machine', '호기'], ['ptn', 'PTN'], ['shift', '주야'], ['prodMgr', '생산담당자'], ['inspector', '검사자']];
  const grp = [];
  keys.forEach(([k, l]) => { const m = {}; d.rows.forEach(x => { const g = x.r[k] || '(미입력)'; (m[g] = m[g] || []).push(x.v); });
    Object.entries(m).forEach(([g, subs]) => { const x = SPC.analyze(subs, d.lsl, d.usl, d.target); grp.push([l, g, subs.length, x.n, r4(x.mean, 5), r4(x.sdOverall, 5), r4(x.min, 4), r4(x.max, 4), r4(x.cpk, 3), r4(x.ppk, 3), SPC.grade(x.cpk).t]); }); });
  App.xlTable(wb, `${it.name} 그룹비교`, `${it.name} 그룹별 비교`, cond, ['기준', '그룹', '성적서', 'n', '평균', 'σ 전체', 'Min', 'Max', 'Cpk', 'Ppk', '판정'], grp);
  await App.xlSave(wb, `KDF_품질분석_${it.name}_${App.today()}.xlsx`);
  App.toast('분석 엑셀을 저장했습니다', 'ok');
}
/* 분석 보고서 출력 */
function printAnalysis() {
  const { list, it, d, a, cc, cpks } = S._cache || {}; if (!list) return;
  const W = 720; const dec = it.dec ?? 3;
  const cond = [S.from || S.to ? `기간 ${S.from || '처음'} ~ ${S.to || '현재'}` : '전체 기간', S.client && '거래처 ' + S.client, S.ptn && 'PTN ' + S.ptn, S.machine && '호기 ' + S.machine, S.shift].filter(Boolean).join(' · ');
  const capT = `<table><tr><th>항목</th><th>n</th><th>평균</th><th>σ군내</th><th>σ전체</th><th>LSL</th><th>USL</th><th>Cp</th><th>Cpk</th><th>Pp</th><th>Ppk</th><th>예상PPM</th><th>판정</th></tr>
    ${cpks.map(({ i, a: x }) => `<tr><td style="text-align:left">${esc(i.name)}</td><td>${x.n}</td><td>${fmt(x.mean, (i.dec ?? 3) + 1)}</td><td>${fmt(x.sdWithin, (i.dec ?? 3) + 1)}</td><td>${fmt(x.sdOverall, (i.dec ?? 3) + 1)}</td><td>${x.lsl ?? '-'}</td><td>${x.usl ?? '-'}</td><td>${x.cp != null ? x.cp.toFixed(2) : '-'}</td><td class="${x.cpk != null && x.cpk < 1 ? 'ng' : ''}"><b>${x.cpk != null ? x.cpk.toFixed(2) : '-'}</b></td><td>${x.pp != null ? x.pp.toFixed(2) : '-'}</td><td>${x.ppk != null ? x.ppk.toFixed(2) : '-'}</td><td>${x.ppmExp != null ? fmtN(x.ppmExp, 0) : '-'}</td><td>${SPC.grade(x.cpk).t}</td></tr>`).join('')}</table>`;
  const page1 = App.docHTML({ title: '공정능력 분석 보고서', sub: 'PROCESS CAPABILITY REPORT', no: `분석 대상 ${list.length}건<br>${esc(cond)}`, body:
    `<div class="sec">항목별 공정능력 요약</div>${capT}
     <div class="sec">항목별 Cpk</div>${Charts.render(Charts.hbars, { labels: cpks.map(x => x.i.name), values: cpks.map(x => x.a.cpk), colors: v => cpkColor(v), fmt: v => v.toFixed(2), refs: [{ x: 1, label: '1.00', color: '#e0a21b' }, { x: 1.33, label: '1.33', color: '#2f9d5a' }] }, W)}` });
  const page2 = App.docHTML({ title: `${it.name} 상세 분석`, sub: 'SPC DETAIL · ' + (cc ? cc.kind : ''), no: `${esc(cond)}<br>n=${a.n} · 부분군 ${a.k}`, body:
    `${d.note ? `<div style="font-size:10px;color:#555;margin-bottom:6px">※ ${esc(d.note)}</div>` : ''}
     <table><tr><th>Cp</th><th>Cpk</th><th>Pp</th><th>Ppk</th><th>Cpm</th><th>평균</th><th>σ군내</th><th>σ전체</th><th>LSL</th><th>USL</th><th>예상PPM</th><th>판정</th></tr>
     <tr><td>${a.cp != null ? a.cp.toFixed(2) : '-'}</td><td><b>${a.cpk != null ? a.cpk.toFixed(2) : '-'}</b></td><td>${a.pp != null ? a.pp.toFixed(2) : '-'}</td><td>${a.ppk != null ? a.ppk.toFixed(2) : '-'}</td><td>${a.cpm != null ? a.cpm.toFixed(2) : '-'}</td><td>${fmt(a.mean, dec + 1)}</td><td>${fmt(a.sdWithin, dec + 1)}</td><td>${fmt(a.sdOverall, dec + 1)}</td><td>${a.lsl ?? '-'}</td><td>${a.usl ?? '-'}</td><td>${a.ppmExp != null ? fmtN(a.ppmExp, 0) : '-'}</td><td>${SPC.grade(a.cpk).t}</td></tr></table>
     ${cc ? `<div class="sec">${cc.kind} 관리도</div>${Charts.render(Charts.control, { ...cc.top, height: 230 }, W)}${Charts.render(Charts.control, { ...cc.bot, height: 150 }, W)}` : ''}
     <div class="sec">공정능력 히스토그램</div>${Charts.render(Charts.histogram, { values: d.subgroups.flat(), lsl: d.lsl, usl: d.usl, target: d.target, warn: d.warn, warnLo: d.warnLo, mean: a.mean, sd: a.sdOverall, sdWithin: a.sdWithin, height: 230 }, W)}` });
  App.print(page1 + page2);
}

App.routes.analysis = { nav: 'analysis', render };
})();
