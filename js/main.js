/* ============================================================
   메뉴 · 대시보드 · 설정 · 시작
   ============================================================ */
(function () {
'use strict';
const { $, $$, esc, uid, today, nowStr, icon, fmtN, ymd } = App;

const NAV = [
  ['검사', [['dashboard', '대시보드', 'dash'], ['inspect', '검사성적서 입력', 'plus', '#/inspect/new'], ['reports', '성적서 목록 · 데이터', 'list'], ['analysis', '품질 분석 · SPC', 'chart']]],
  ['기준 관리', [['masters', '마스터 샘플 관리', 'tag']]],
  ['배합', [['formula', '배합표 작성 · 인쇄', 'flask'], ['ledger', '배합표 관리대장', 'book'], ['materials', '원자재 기준정보', 'box']]],
  ['시스템', [['settings', '설정 · 백업', 'gear'], ['history', '수정 이력', 'clock']]],
];
function buildNav() {
  $('#side-brand').innerHTML = `${App.markSVG('mark')}<div class="wm"><b>KDF</b><span>UNIDECO</span><div style="font-size:10.5px;color:#7f93b0;margin-top:6px;letter-spacing:.06em;font-weight:600">LVT Inspection</div></div>`;
  $('#nav').innerHTML = NAV.map(([sec, list]) => `<div class="nav-label">${sec}</div>` + list.map(([r, l, ic, href]) => `<a href="${href || '#/' + r}" data-r="${r}">${icon(ic)}${l}</a>`).join('')).join('');
  $('#bottomnav').innerHTML = [['dashboard', '홈', 'dash'], ['reports', '성적서', 'list'], ['inspect', '입력', 'plus', '#/inspect/new', 1], ['analysis', '분석', 'chart'], ['more', '메뉴', 'more']]
    .map(([r, l, ic, href, fab]) => fab ? `<a href="${href}" data-r="${r}" class="fab"><span class="c">${icon(ic, 2.6)}</span></a>` : `<a href="${r === 'more' ? 'javascript:void 0' : href || '#/' + r}" data-r="${r}">${icon(ic)}${l}</a>`).join('');
  $('#bottomnav [data-r="more"]').onclick = () => document.body.classList.add('nav-open');
  $('#m-logo').innerHTML = App.markSVG(''); $('#m-logo').onclick = () => App.go('#/dashboard');
  $('#side-brand').addEventListener('click', () => { if (location.hash === '#/dashboard' || location.hash === '') App.route(); });
  $('#lock-mark').innerHTML = App.markSVG('');
  document.addEventListener('click', e => { if (document.body.classList.contains('nav-open') && !e.target.closest('.side') && !e.target.closest('[data-r="more"]')) document.body.classList.remove('nav-open'); });
  $('#btn-lock').onclick = () => App.auth.lock();
}

/* ---------- 대시보드 ---------- */
App.routes.dashboard = { nav: 'dashboard', render(view) {
  App.setHeader('대시보드', `${today()} · KDF LVT 품질 현황`, `<a class="btn grad" href="#/inspect/new">${icon('plus')}<span class="lbl">새 검사성적서</span></a>`);
  const all = App.data.reports, done = all.filter(r => r.status === 'done');
  const mo = today().slice(0, 7), thisM = done.filter(r => r.date.startsWith(mo));
  const pass = done.filter(r => r.result === 'pass').length, fail = done.filter(r => r.result === 'fail').length;
  const drafts = all.filter(r => r.status !== 'done');
  const msAlert = App.data.masters.filter(m => ['만료 임박', '교체검토 필요'].includes(App.MS.status(m).t));
  // 최근 14일 건수
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return ymd(d); });
  const dayCnt = days.map(d => done.filter(r => r.date === d).length);
  if (!all.length) {
    view.innerHTML = `<div class="card"><div class="card-b" style="text-align:center;padding:50px 20px">
      <div style="width:80px;margin:0 auto 14px">${App.markSVG('')}</div><h2 style="margin:0 0 6px">KDF LVT Inspection 에 오신 것을 환영합니다</h2>
      <div class="muted" style="margin-bottom:22px;line-height:1.6">검사성적서를 입력·저장하면 목록으로 누적되고, 품질 분석(Cpk · 관리도 등)에 자동 반영됩니다.<br>데이터는 이 기기의 브라우저에 저장됩니다 — 설정에서 백업 파일로 내보낼 수 있습니다.</div>
      <div class="btns" style="justify-content:center"><a class="btn grad" href="#/inspect/new">${icon('plus')} 첫 검사성적서 입력</a><button class="btn" id="b-demo">예시 데이터로 둘러보기</button></div></div></div>`;
    $('#b-demo').onclick = async () => { await makeDemo(); App.route(); };
    return;
  }
  view.innerHTML = `
  <div class="grid g4" style="margin-bottom:18px">
    <div class="kpi" style="--c:#4865c0"><div class="l">누적 검사성적서</div><div class="v">${done.length}<small>건</small></div><div class="spark" id="sp1"></div></div>
    <div class="kpi" style="--c:#7c5cd6"><div class="l">이번 달 검사</div><div class="v">${thisM.length}<small>건</small></div><div class="s">${drafts.length ? `작성중 ${drafts.length}건` : '작성중 문서 없음'}</div></div>
    <div class="kpi" style="--c:#4fb36b"><div class="l">누적 합격률</div><div class="v" style="color:#2f9d5a">${pass + fail ? (pass / (pass + fail) * 100).toFixed(1) : '—'}<small>%</small></div><div class="s">합격 ${pass} · 불합격 ${fail}</div></div>
    <div class="kpi" style="--c:#e04f5f"><div class="l">마스터 샘플 알림</div><div class="v" style="color:${msAlert.length ? '#e04f5f' : 'inherit'}">${msAlert.length}<small>개</small></div><div class="s">만료 임박 · 교체검토</div></div>
  </div>
  <div class="grid g3" style="margin-bottom:18px">
    <div class="card span2" style="margin:0"><div class="card-h"><h3>월별 검사 건수 · 합격률</h3><div class="sp"></div><a class="btn sm" href="#/analysis">상세 분석 →</a></div><div class="card-b"><div id="d-trend"></div>${Charts.legend([['#4865c0', '검사 건수'], ['#f08a4b', '합격률(%)']])}</div></div>
    <div class="card" style="margin:0"><div class="card-h"><h3>판정 비율</h3></div><div class="card-b"><div id="d-donut"></div></div></div>
  </div>
  <div class="grid g3" style="margin-bottom:18px">
    <div class="card span2" style="margin:0"><div class="card-h"><h3>항목별 공정능력 (Cpk)</h3><span class="hint">전체 완료 데이터</span></div><div class="card-b"><div id="d-cpk"></div></div></div>
    <div class="card" style="margin:0"><div class="card-h"><h3>불량 항목 TOP</h3></div><div class="card-b"><div id="d-par"></div></div></div>
  </div>
  <div class="grid g3">
    <div class="card span2" style="margin:0"><div class="card-h"><h3>최근 검사성적서</h3><div class="sp"></div><a class="btn sm" href="#/reports">전체 보기 →</a></div><div class="tw"><table class="t"><thead><tr><th>번호</th><th>검사일</th><th>거래처</th><th>제품 / PTN</th><th>판정</th><th>검사자</th></tr></thead><tbody>
      ${App.Insp.reportsSorted().slice(0, 8).map(r => `<tr class="click" onclick="location.hash='#/report/${r.id}'"><td><b>${esc(r.no)}</b></td><td>${r.date}</td><td>${esc(r.client)}</td><td>${esc(r.product)} <span class="muted">${esc(r.ptn)}</span></td><td>${App.Insp.resultPill(r)}</td><td>${esc(r.inspector)}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card" style="margin:0"><div class="card-h"><h3>마스터 샘플 알림</h3></div><div class="card-b" style="padding:8px 14px">
      ${msAlert.length ? msAlert.sort((a, b) => App.MS.reviewDate(a).localeCompare(App.MS.reviewDate(b))).slice(0, 8).map(m => { const s = App.MS.status(m); return `<a href="#/masters/${m.id}" style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--line2);text-decoration:none;color:inherit"><span><b>${esc(m.code)}</b><br><span class="muted" style="font-size:12px">${esc([m.client, m.color || m.product].filter(Boolean).join(' · '))} · 검토일 ${App.MS.reviewDate(m)}</span></span><span class="pill ${s.c}">${s.t}</span></a>`; }).join('') + (msAlert.length > 8 ? `<a href="#/masters" class="muted" style="display:block;padding:9px 0;font-size:12.5px">외 ${msAlert.length - 8}개 더 보기 →</a>` : '') : '<div class="empty" style="padding:24px">알림 없음 👍</div>'}
    </div></div>
  </div>
  <div class="credit-foot"><span class="cf-mark">${App.markSVG('')}</span><div><b>KDF LVT Inspection System</b><br>설계 · 개발 총괄 <b class="cf-name">Donghyun Kim</b> — 현장의 데이터를 품질의 언어로 바꾼 사람</div></div>`;
  Charts.disconnectAll();
  Charts.mount($('#sp1'), Charts.spark, { values: dayCnt });
  const months = [...new Set(done.map(r => r.date.slice(0, 7)))].sort().slice(-12);
  Charts.mount($('#d-trend'), Charts.combo, { labels: months.map(m => m.slice(2).replace('-', '.')), bars: months.map(m => done.filter(r => r.date.startsWith(m)).length), line: months.map(m => { const l = done.filter(r => r.date.startsWith(m) && r.result); return l.length ? l.filter(r => r.result === 'pass').length / l.length * 100 : null; }), barLabel: '건수', lineLabel: '합격률', lfmt: v => Math.round(v) + '%' });
  Charts.mount($('#d-donut'), Charts.donut, { parts: [{ label: '합격', value: pass, color: '#4fb36b' }, { label: '불합격', value: fail, color: '#e04f5f' }], center: pass + fail ? Math.round(pass / (pass + fail) * 100) + '%' : '—', centerLabel: '합격률' });
  const its = App.Insp.items(); const nums = its.filter(i => i.mode !== 'okng' && (i.mode === 'nom' || i.lsl != null || i.usl != null));
  const cp = nums.map(i => { const sub = [], sps = []; let lsl = App.num(i.lsl), usl = App.num(i.usl);
    done.forEach(r => { const v = App.Insp.numVals(r, i.id); if (!v.length) return; if (i.mode === 'nom') { const sp = App.Insp.specOf(i, r); if (sp.target == null || sp.lsl == null) return; sub.push(v.map(x => x - sp.target)); sps.push(sp); } else sub.push(v); });
    const pt = App.Insp.poolTol(sps); if (pt) ({ lsl, usl } = pt);
    return SPC.analyze(sub, lsl, usl).cpk; });
  Charts.mount($('#d-cpk'), Charts.hbars, { labels: nums.map(i => i.name), values: cp, fmt: v => v.toFixed(2), colors: v => v >= 1.33 ? '#2f9d5a' : v >= 1 ? '#e0a21b' : '#e04f5f', refs: [{ x: 1, label: '1.00', color: '#e0a21b' }, { x: 1.33, label: '1.33', color: '#2f9d5a' }] });
  Charts.mount($('#d-par'), Charts.pareto, { labels: its.map(i => i.name), values: its.map(i => done.filter(r => [...(r.ngItems || []), ...App.Insp.internalNg(r)].includes(i.id)).length), height: 230 });
} };

/* ---------- 설정 ---------- */
App.routes.settings = { nav: 'settings', async render(view) {
  App.setHeader('설정 · 백업', '비밀번호 · 검사 규격 · 데이터 백업/복원');
  const st = App.data.settings; const u = await App.DB.usage();
  const its = st.items;
  view.innerHTML = `
  <div class="card cloud-card" style="margin-bottom:18px"><div class="card-h"><h3>☁ 클라우드 실시간 공유 (PC · 휴대폰)</h3><span data-cloud-pill class="cloud-pill"></span></div><div class="card-b">
    <div id="cloud-status">${App.Cloud ? App.Cloud.statusHTML() : ''}</div>
    <div class="btns" style="margin-top:12px"><button class="btn pri" id="cl-sync">🔄 지금 동기화</button></div>
    <details style="margin-top:12px"><summary class="muted" style="cursor:pointer;font-size:12.5px">클라우드 연결 정보 (관리자용)</summary>
      <div class="fgrid" style="grid-template-columns:1fr;margin-top:10px"><div class="field"><label>Project URL</label><input id="cl-url" placeholder="https://xxxx.supabase.co" value="${esc((App.Cloud && App.Cloud.config() || {}).url || '')}"></div><div class="field"><label>Publishable(anon) key</label><input id="cl-key" placeholder="sb_publishable_… 또는 eyJ…" value="${esc((App.Cloud && App.Cloud.config() || {}).key || '')}"></div></div>
      <div class="btns" style="margin-top:10px"><button class="btn" id="cl-save">이 기기에 저장 후 다시 연결</button></div>
      <div class="help muted" style="font-size:11.5px;margin-top:8px;line-height:1.6">보통은 비워 두세요. 앱에 기본 연결 정보가 들어 있습니다. 다른 클라우드로 옮길 때만 사용합니다.</div></details>
    <div class="help muted" style="font-size:11.5px;margin-top:10px;line-height:1.6">한 기기에서 저장하면 다른 PC·휴대폰 화면에 몇 초 안에 반영됩니다. 인터넷이 끊겨도 이 기기에 저장해 두었다가 연결되면 자동으로 올립니다. 사진은 다른 기기에서 처음 볼 때 내려받습니다.</div>
  </div></div>
  <div class="grid g2" style="margin-bottom:18px">
    <div class="card" style="margin:0"><div class="card-h"><h3>🔒 접속 비밀번호</h3></div><div class="card-b">
      <div class="fgrid" style="grid-template-columns:1fr"><div class="field"><label>현재 비밀번호</label><input type="password" id="pw0"></div><div class="field"><label>새 비밀번호 (6자 이상)</label><input type="password" id="pw1"></div><div class="field"><label>새 비밀번호 확인</label><input type="password" id="pw2"></div>
      <div class="field"><label>자동 잠금 (분, 미사용 시)</label><input type="number" id="lockmin" value="${st.lockMin || 30}"></div></div>
      <div class="btns" style="margin-top:12px"><button class="btn pri" id="pw-save">비밀번호 변경</button><button class="btn" id="lk-save">자동잠금 저장</button></div>
      <div class="help muted" style="font-size:11.5px;margin-top:10px;line-height:1.6">${st.pwHash ? '변경된 비밀번호 사용 중' : '초기 비밀번호 사용 중 — 변경을 권장합니다'}. 클라우드에 연결되어 있으면 바꾼 비밀번호가 모든 PC·휴대폰에 함께 적용됩니다. 클라우드 데이터는 이 비밀번호로 로그인한 KDF 팀 계정만 읽고 쓸 수 있습니다.</div>
    </div></div>
    <div class="card" style="margin:0"><div class="card-h"><h3>💾 데이터 백업 · 복원</h3></div><div class="card-b">
      <div class="kv" style="margin-bottom:14px"><div><small>검사성적서</small><b>${App.data.reports.length}건</b></div><div><small>사진</small><b>${u.photoCount}장 · ${(u.photoBytes / 1048576).toFixed(1)}MB</b></div><div><small>마스터 샘플</small><b>${App.data.masters.length}개</b></div><div><small>배합표</small><b>${App.data.formulas.length}건</b></div>
        ${u.est ? `<div style="grid-column:1/-1"><small>브라우저 저장공간 사용</small><b>${(u.est.usage / 1048576).toFixed(1)}MB / 약 ${(u.est.quota / 1073741824).toFixed(1)}GB</b></div>` : ''}</div>
      <div class="btns"><button class="btn pri" id="bk-exp">${icon('down')} 전체 백업 (사진 포함)</button><button class="btn" id="bk-imp">${icon('up')} 백업 파일 복원</button><input type="file" id="bk-file" accept=".json,application/json" hidden></div>
      <div class="help muted" style="font-size:11.5px;margin-top:10px;line-height:1.6">데이터는 클라우드와 이 기기에 함께 저장되어 PC·휴대폰이 실시간으로 공유합니다(아래 「클라우드 실시간 공유」). 정기 백업을 권장합니다.</div>
      <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line2)">
        <div style="font-weight:800;margin-bottom:4px">🗂 기간별 정리 (백업 후 삭제)</div>
        <div class="muted" style="font-size:11.5px;line-height:1.6;margin-bottom:10px">오래된 검사성적서를 엑셀·PDF·백업파일로 받아둔 뒤 지울 수 있습니다(클라우드 연결 시 모든 기기에서 함께 삭제되어 용량이 확보됩니다). 마스터 샘플과 배합표는 지워지지 않습니다.</div>
        <div class="filters" style="gap:8px"><input class="inp" type="date" id="cl-from"><span class="muted">~</span><input class="inp" type="date" id="cl-to"></div>
        <div id="cl-info" class="muted" style="font-size:12.5px;margin:8px 0"></div>
        <div class="btns"><button class="btn sm" id="cl-xlsx">${icon('down')} ① 엑셀</button><button class="btn sm" id="cl-pdf">${icon('print')} ② 성적서 PDF</button><button class="btn sm" id="cl-json">${icon('down')} ③ 백업파일(사진 포함)</button><button class="btn sm danger" id="cl-del">${icon('trash')} 삭제</button></div>
      </div>
      <div class="btns" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line2)"><button class="btn sm" id="demo-add">예시 데이터 추가</button><button class="btn sm" id="demo-del">예시 데이터 삭제</button></div>
    </div></div>
  </div>
  <div class="card"><div class="card-h"><h3>📐 검사 항목 · 규격 기준</h3><span class="hint">LSL/USL을 비우면 해당 방향은 판정하지 않습니다 · 주의(내부규격)를 넘고 USL 이내이면 합격이지만 '주의'로 표시 · 기준치수형(두께·길이·폭)은 성적서의 규격값을 사용</span><div class="sp"></div><button class="btn sm" id="it-add">${icon('plus')} 항목 추가</button><button class="btn sm ghost" id="it-reset">기본값 복원</button></div>
    <div class="tw"><table class="t" id="it-t"></table></div>
    <div class="card-b" style="display:flex;justify-content:flex-end"><button class="btn pri" id="it-save">규격 저장</button></div></div>
  <div class="card"><div class="card-h"><h3>🏷️ 마스터 샘플 기준</h3></div><div class="card-b"><div class="fgrid">
    <div class="field"><label>기본 교체 검토 주기 (그 외 거래처, 개월)</label><input type="number" id="ms-c" value="${st.msCycle || 24}"></div><div class="field fspan2"><label>거래처별 교체 검토 주기 (개월)</label><input id="ms-cc" value="${esc(Object.entries(st.msCycleByClient || {}).map(([c, v]) => c + '=' + v).join(', '))}" placeholder="HMTX=12, 홈디포=12"><small class="muted" style="font-size:11px">거래처=개월 형식, 쉼표로 구분 · 목록에 없는 거래처는 기본 주기 적용</small></div><div class="field"><label>관리대장 작성자</label><input id="ms-au" value="${esc(st.msAuthor || '김동현 부장')}"></div><div class="field"><label>만료 임박 알림 (개월 전)</label><input type="number" id="ms-w" value="${st.msWarn || 3}"></div><div class="field"><label>색차 ΔE 한계</label><input type="number" step="0.1" id="ms-de" value="${st.msDE || 1.0}"></div>
  </div><div class="btns" style="margin-top:12px"><button class="btn pri" id="ms-save">저장</button></div></div></div>`;
  // 항목 표
  let W = JSON.parse(JSON.stringify(its));
  const drawIt = () => { $('#it-t').innerHTML = `<thead><tr><th>그룹</th><th>항목명</th><th>시험방법</th><th>유형</th><th>단위</th><th class="num">LSL</th><th class="num">USL</th><th class="num">주의 (내부규격)</th><th class="num">공차 (+/−)</th><th class="num">소수점</th><th>OK / NG 값</th><th></th></tr></thead><tbody>${W.map((it, i) => `<tr data-i="${i}">
    <td><input class="inp" data-f="grp" value="${esc(it.grp)}" style="width:90px"></td><td><input class="inp" data-f="name" value="${esc(it.name)}" style="width:150px"></td><td><input class="inp" data-f="method" value="${esc(it.method || '')}" style="width:120px"></td>
    <td>${it.mode === 'nom' ? '<span class="pill blue">기준치수</span>' : it.mode === 'okng' ? '<span class="pill violet">외관 OK/NG</span>' : '<span class="pill gray">고정 규격</span>'}</td>
    <td>${it.mode === 'okng' ? '' : `<input class="inp" data-f="unit" value="${esc(it.unit || '')}" style="width:60px">`}</td>
    <td>${it.mode === 'fixed' ? `<input class="inp" data-f="lsl" type="number" step="any" value="${it.lsl ?? ''}" style="width:80px">` : ''}</td><td>${it.mode === 'fixed' ? `<input class="inp" data-f="usl" type="number" step="any" value="${it.usl ?? ''}" style="width:80px">${it.avgUsl !== undefined ? `<br><small class="muted">시료 평균 USL</small><br><input class="inp" data-f="avgUsl" type="number" step="any" value="${it.avgUsl ?? ''}" style="width:80px">` : ''}` : ''}</td><td>${it.mode === 'fixed' ? `<input class="inp" data-f="warn" type="number" step="any" value="${it.warn ?? ''}" style="width:80px">` : ''}</td>
    <td>${it.mode === 'nom' && !it.tolKey ? `+<input class="inp" data-f="tolP" type="number" step="any" value="${it.tolP ?? it.tol ?? ''}" style="width:64px"> −<input class="inp" data-f="tolM" type="number" step="any" value="${it.tolM ?? it.tol ?? ''}" style="width:64px">${it.id === 'wl' ? `<br><small class="muted">마이너스 불가 거래처</small><br><input class="inp" data-f="noMinus" value="${esc(it.noMinus || '')}" placeholder="HMTX, 홈디포" style="width:160px">` : ''}` : it.tolKey ? '<span class="muted" style="font-size:11px">성적서 입력값</span>' : ''}</td>
    <td>${it.mode === 'okng' ? '' : `<input class="inp" data-f="dec" type="number" value="${it.dec ?? 3}" style="width:56px">`}</td>
    <td>${it.mode === 'okng' ? `<input class="inp" data-f="ok" value="${esc(it.ok)}" style="width:64px"> / <input class="inp" data-f="ng" value="${esc(it.ng)}" style="width:64px">` : ''}</td>
    <td><button class="btn sm ghost" data-up>↑</button>${it.custom ? '<button class="btn sm ghost" data-rm>✕</button>' : ''}</td></tr>`).join('')}</tbody>`; };
  drawIt();
  $('#it-t').oninput = e => { const tr = e.target.closest('tr[data-i]'); const f = e.target.dataset.f; if (!tr || !f) return; const it = W[+tr.dataset.i]; it[f] = ['lsl', 'usl', 'avgUsl', 'warn', 'tol', 'tolP', 'tolM', 'dec'].includes(f) ? (e.target.value === '' ? null : +e.target.value) : e.target.value; };
  $('#it-t').onclick = e => { const tr = e.target.closest('tr[data-i]'); if (!tr) return; const i = +tr.dataset.i; if (e.target.hasAttribute('data-up') && i > 0) { [W[i - 1], W[i]] = [W[i], W[i - 1]]; drawIt(); } if (e.target.hasAttribute('data-rm')) { W.splice(i, 1); drawIt(); } };
  $('#it-add').onclick = () => { const m = App.modal({ title: '검사 항목 추가', body: `<div class="fgrid"><div class="field"><label>항목명</label><input id="na"></div><div class="field"><label>그룹</label><input id="ng" value="기타"></div><div class="field"><label>유형</label><select id="nt"><option value="fixed">수치 (고정 규격)</option><option value="okng">외관 OK/NG</option></select></div></div>`, foot: '<button class="btn" data-close>취소</button><button class="btn pri" data-ok>추가</button>' });
    m.el.querySelector('[data-ok]').onclick = () => { const name = $('#na').value.trim(); if (!name) return; const t = $('#nt').value; W.push(t === 'okng' ? { id: 'c' + uid(), grp: $('#ng').value, name, mode: 'okng', ok: '양호', ng: '불량', custom: true } : { id: 'c' + uid(), grp: $('#ng').value, name, mode: 'fixed', unit: '', lsl: null, usl: null, dec: 2, custom: true }); m.close(); drawIt(); }; };
  $('#it-reset').onclick = async () => { if (await App.confirm('검사 항목 규격을 기본값으로 되돌릴까요? (추가한 항목은 삭제됩니다)')) { W = JSON.parse(JSON.stringify(App.DEFAULT_ITEMS)); drawIt(); } };
  $('#it-save').onclick = async () => { st.items = W; await App.DB.saveSettings(); App.toast('규격을 저장했습니다. 저장된 성적서의 판정도 새 규격으로 다시 계산합니다', 'ok');
    for (const r of App.data.reports) { const j = App.Insp.judgeReport(r); if (j.result !== r.result || String(j.ngItems) !== String(r.ngItems)) { Object.assign(r, j); await App.DB.put('reports', r); } } };
  $('#pw-save').onclick = async () => { const [a, b, c] = ['#pw0', '#pw1', '#pw2'].map(s => $(s).value);
    if (!(await App.auth.check(a))) { App.toast('현재 비밀번호가 맞지 않습니다', 'err'); return; } if (b.trim().length < 6) { App.toast('새 비밀번호는 6자 이상', 'err'); return; } if (b !== c) { App.toast('새 비밀번호 확인이 일치하지 않습니다', 'err'); return; }
    if (App.Cloud && App.Cloud.on) { try { await App.Cloud.setPassword(b.trim()); } catch (e) { App.toast('클라우드 비밀번호 변경 실패: ' + e.message, 'err'); return; } }
    await App.auth.setPassword(b.trim()); App.toast(App.Cloud && App.Cloud.on ? '비밀번호를 변경했습니다 (모든 기기 공통)' : '비밀번호를 변경했습니다', 'ok'); App.route(); };
  $('#cl-sync').onclick = async () => { try { await App.Cloud.syncNow(); App.toast('동기화했습니다', 'ok'); } catch (e) { App.toast(e.message, 'err'); } };
  $('#cl-save').onclick = () => App.Cloud.saveConfig($('#cl-url').value, $('#cl-key').value);
  if (App.Cloud) App.Cloud.paint();
  $('#lk-save').onclick = async () => { st.lockMin = Math.max(1, +$('#lockmin').value || 30); await App.DB.saveSettings(); App.toast('저장했습니다', 'ok'); };
  $('#ms-save').onclick = async () => { st.msCycle = +$('#ms-c').value || 24; st.msCycleByClient = Object.fromEntries($('#ms-cc').value.split(/[,，\n]/).map(x => x.split(/[=:]/).map(y => y.trim())).filter(([c, v]) => c && +v > 0).map(([c, v]) => [c, +v])); st.msAuthor = $('#ms-au').value.trim(); st.msWarn = +$('#ms-w').value || 3; st.msDE = +$('#ms-de').value || 1; await App.DB.saveSettings(); App.toast('저장했습니다', 'ok'); };
  $('#bk-exp').onclick = async () => { const d = await App.DB.exportAll(); App.download(`KDF_LVT_백업_${today()}.json`, JSON.stringify(d), 'application/json'); App.toast('백업 파일을 저장했습니다', 'ok'); };
  $('#bk-imp').onclick = () => $('#bk-file').click();
  $('#bk-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const obj = JSON.parse(await f.text());
      const merge = obj.partial ? true : !(await App.confirm(`백업(${esc(obj.exportedAt || '')}) 복원 방식을 선택하세요.<br><br><b>확인</b> = 현재 데이터를 지우고 백업으로 교체<br><b>취소</b> = 현재 데이터에 합치기`, '교체'));
      await App.DB.importAll(obj, merge); App.toast('복원했습니다', 'ok'); App.route(); } catch (err) { App.toast('복원 실패: ' + err.message, 'err'); } e.target.value = ''; };
  const clList = () => { const f = $('#cl-from').value, t = $('#cl-to').value; if (!f && !t) return []; return App.data.reports.filter(r => (!f || r.date >= f) && (!t || r.date <= t)).sort((a, b) => (a.date || '').localeCompare(b.date || '')); };
  const clTag = () => `${$('#cl-from').value || '처음'}~${$('#cl-to').value || today()}`.replace(/-/g, '');
  let clBacked = '';
  const clInfo = () => { const l = clList(); const ph = l.reduce((a, r) => a + (r.photos || []).length, 0);
    $('#cl-info').innerHTML = !$('#cl-from').value && !$('#cl-to').value ? '기간을 선택하세요' : `대상 성적서 <b>${l.length}건</b> · 사진 ${ph}장${clBacked === clTag() ? ' · <span style="color:var(--ok)">백업 완료</span>' : ''}`; };
  ['cl-from', 'cl-to'].forEach(id => $('#' + id).addEventListener('input', clInfo)); clInfo();
  const need = () => { const l = clList(); if (!l.length) { App.toast('선택한 기간에 성적서가 없습니다', 'err'); return null; } return l; };
  $('#cl-xlsx').onclick = async () => { const l = need(); if (l && await App.Insp.exportXlsx(l, `KDF_검사데이터_${clTag()}.xlsx`)) { clBacked = clTag(); clInfo(); } };
  $('#cl-pdf').onclick = () => { const l = need(); if (l) App.Insp.printReports(l.filter(r => r.status === 'done')); };
  $('#cl-json').onclick = async () => { const l = need(); if (!l) return; const photos = []; for (const r of l) for (const p of r.photos || []) { const x = await App.DB.getPhoto(p.id); if (x) photos.push(x); }
    App.download(`KDF_LVT_성적서백업_${clTag()}.json`, JSON.stringify({ app: 'KDF-LVT-Inspection', ver: 1, partial: true, range: clTag(), exportedAt: new Date().toISOString(), reports: l, photos }), 'application/json');
    clBacked = clTag(); clInfo(); App.toast(`백업파일 저장 — 성적서 ${l.length}건 · 사진 ${photos.length}장`, 'ok'); };
  $('#cl-del').onclick = async () => { const l = need(); if (!l) return;
    const warn = clBacked === clTag() ? '' : '<br><br><b style="color:var(--ng)">이 기간은 아직 백업(엑셀 또는 백업파일)을 받지 않았습니다.</b>';
    if (!await App.confirm(`<b>${$('#cl-from').value || '처음'} ~ ${$('#cl-to').value || '현재'}</b> 검사성적서 <b>${l.length}건</b>과 첨부 사진을 이 기기에서 삭제합니다. 되돌릴 수 없습니다.${warn}`, `${l.length}건 삭제`, true)) return;
    const typed = await App.prompt('삭제 확인', `확인을 위해 <b>삭제</b> 라고 입력하세요`); if ((typed || '').trim() !== '삭제') { App.toast('취소했습니다'); return; }
    let n = 0; for (const r of l) { for (const p of r.photos || []) await App.DB.delPhoto(p.id); await App.DB.del('reports', r.id); n++; }
    App.toast(`성적서 ${n}건을 삭제했습니다`, 'ok'); App.route(); };
  $('#demo-add').onclick = async () => { await makeDemo(); App.toast('예시 데이터를 추가했습니다', 'ok'); App.route(); };
  $('#demo-del').onclick = async () => { for (const s of ['reports', 'masters', 'formulas']) for (const x of App.data[s].filter(x => x.demo)) await App.DB.del(s, x.id); App.toast('예시 데이터를 삭제했습니다', 'ok'); App.route(); };
} };

/* ---------- 예시 데이터 (demo:true 로 표시, 설정에서 일괄 삭제) ---------- */
async function makeDemo() {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const nrm = (m, s) => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return m + s * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const specs = [{ thk: 2.0, topT: 0.15, widNom: 177.8, lenNom: 1219.2, product: 'Mocha Ember', ptn: 'C2358112D' }, { thk: 2.5, topT: 0.3, widNom: 177.8, lenNom: 1219.2, product: 'Natural Oak', ptn: 'C2402215A' }, { thk: 3.0, topT: 0.5, widNom: 228.6, lenNom: 1524, product: 'Grey Ash', ptn: 'C2511307B' }];
  const clients = ['SHAW', 'NFD', 'MOHAWK'], machines = ['IN-LINE 1호기', 'IN-LINE 2호기'], names = ['김검사', '이품질', '박현장'];
  const ms = { id: uid(), demo: true, code: 'MS-DEMO-001', product: 'Mocha Ember', ptn: 'C2358112D', client: 'Metroflor', color: 'Mocha Ember', estDate: App.addMonths(today(), -22), location: '품질실 A-1', manager: '김검사', photos: [], lends: [], checks: [0, 1, 2, 3, 4, 5].map(i => ({ id: uid(), date: App.addMonths(today(), -6 + i), by: '김검사', dE: (0.3 + rnd() * 0.5).toFixed(2), look: '양호', judge: '적합' })) };
  await App.DB.put('masters', ms);
  await App.DB.put('masters', { id: uid(), demo: true, code: 'MS-DEMO-002', product: 'Bevel LVT 3.0T', ptn: 'AW-3105', client: 'NFD', color: 'Grey Ash', estDate: App.addMonths(today(), -5), location: '품질실 A-2', manager: '이품질', photos: [], lends: [], checks: [] });
  const start = new Date(); start.setMonth(start.getMonth() - 7);
  for (let k = 0; k < 64; k++) {
    const d = new Date(start); d.setDate(d.getDate() + Math.floor(k * 3.4)); if (d > new Date()) break;
    const sp = specs[k % 3], drift = k > 40 ? 0.03 : 0;
    const r = { id: uid(), demo: true, status: 'done', date: ymd(d), shift: k % 2 ? '야간' : '주간', client: clients[k % 3], machine: machines[k % 2], emboss: '세미와일드', lot: 'PO-' + (24100 + k), ...sp, widTol: Math.round(Math.min(sp.widNom * 0.001, 0.4) * 100) / 100, lenTol: Math.round(Math.min(sp.lenNom * 0.0015, 0.5) * 100) / 100,
      msId: sp.ptn === 'C2358112D' ? ms.id : '', n: 5, vals: {}, photos: [], inspector: names[k % 3], reviewer: '이품질', approver: '박팀장', remark: '', rev: 0, createdAt: ymd(d) + ' 10:00', updatedAt: ymd(d) + ' 10:00', completedAt: ymd(d) + ' 10:00' };
    const mk = (m, s, dec, k = 1) => Array.from({ length: 3 * k }, () => nrm(m, s).toFixed(dec)); r.n = 3;
    r.vals.vis = ['Accepted', 'Accepted', rnd() < 0.03 ? 'Rejected' : 'Accepted'];
    r.vals.thk = mk(sp.thk + 0.05 + drift + (k % 2 ? 0.01 : 0), 0.025, 2, 3); r.vals.len = mk(sp.lenNom + 0.3, 0.09, 2, 3); r.vals.wid = mk(sp.widNom - 0.08, 0.04, 2, 3);
    r.vals.sq = mk(0.05, 0.025, 2, 4).map(v => Math.abs(v).toFixed(2)); r.vals.wl = mk(sp.topT + 0.006, 0.0025, 3);
    r.vals.sg = [(1.66 + rnd() * 0.03).toFixed(3), '', '']; r.vals.gl = mk(3.2, 0.15, 1);
    r.vals.dcl = mk(0.12, 0.012, 3).map(v => String(Math.abs(v))); r.vals.dcw = mk(0.066, 0.01, 3).map(v => String(Math.abs(v))); r.vals.cu1 = mk(0.12, 0.05, 2); r.vals.cu2 = mk(0.26, 0.12, 2);
    r.vals.ri1 = [(11.5 + rnd() * 1.5).toFixed(2), '', '']; r.vals.ri24 = [(6.6 + rnd() * 1.1).toFixed(2), '', ''];
    const yy = r.date.replace(/-/g, '').slice(2); r.no = `KDF-IR-${yy}-D${String(k).padStart(2, '0')}`;
    Object.assign(r, App.Insp.judgeReport(r)); await App.DB.put('reports', r);
  }
}

/* ---------- KDF 실제 성적서 예시 (KDF-F-301-F01, Mocha Ember C2358112D) — 기기마다 한 번 자동 등록 ---------- */
async function addKdfSample(force) {
  const st = App.data.settings; if (st.kdfSampleAdded && !force) return;
  const id = 'kdf-sample-c2358112d'; if (App.data.reports.find(r => r.id === id)) { st.kdfSampleAdded = true; await App.DB.saveSettings(); return; }
  const photos = [];
  for (const [file, cap] of [['assets/sample/wear-layer.jpg', 'Wear Layer 단면 (0.152 / 0.152 / 0.155 mm)'], ['assets/sample/report-scan.jpg', '원본 성적서 (KDF-F-301-F01)']]) {
    try { const blob = await (await fetch(file)).blob(); const p = await App.compressImage(blob); p.name = file.split('/').pop(); await App.DB.putPhoto(p); photos.push({ id: p.id, cap }); } catch (e) { console.warn('sample photo', e); }
  }
  const r = { id, sample: true, no: 'KDF-IR-261203-01', status: 'done', date: '2026-12-03', shift: '주간', client: 'Metroflor', product: 'Mocha Ember', ptn: 'C2358112D', lot: '0.15/2T 7"x48" Roll Type',
    machine: '1라인 (보령공장)', emboss: 'Semi wild2', msId: '', thk: '2.0', topT: '0.15', widNom: '177.8', widTol: '0.5', lenNom: '1219.2', lenTol: '0.5', n: 3,
    vals: { vis: ['Accepted', 'Accepted', 'Accepted'],
      thk: ['2.05', '2.03', '2.00', '2.08', '2.10', '2.08', '2.08', '2.10', '2.07'],
      len: ['1219.59', '1219.55', '1219.58', '1219.53', '1219.53', '1219.55', '1219.58', '1219.54', '1219.46'],
      wid: ['177.79', '177.77', '177.76', '177.71', '177.67', '177.69', '177.70', '177.75', '177.71'],
      sq: Array(12).fill('0.04'), wl: ['0.152', '0.152', '0.155'], sg: ['1.672', '', ''], gl: ['3.1', '3.3', '3.2'],
      dcl: ['0.125', '0.123', '0.120'], dcw: ['0.071', '0.064', '0.066'], cu1: ['0.12', '0.09', '0.15'], cu2: ['0.23', '0.28', '0.25'], ri1: ['12.15', '', ''], ri24: ['7.01', '', ''] },
    photos, inspector: 'D Y. Chae', reviewer: '', approver: '', rev: 0,
    remark: 'Metroflor 0.15/2T 7" x 48" (Roll Type) Mocha Ember C2358112D\n1st line at Boryeong factory\n※ 원본 양식 KDF-F-301-F01 / 2015 (Rev.1) 을 옮겨 입력한 예시 성적서입니다. 원본상 폭 규격은 177.30~178.30mm(±0.5)로 기재되어 그대로 적용했습니다.',
    createdAt: '2026-12-03 09:00', updatedAt: nowStr(), completedAt: '2026-12-03 09:00' };
  Object.assign(r, App.Insp.judgeReport(r)); await App.DB.put('reports', r);
  st.kdfSampleAdded = true; await App.DB.saveSettings();
}
App.addKdfSample = addKdfSample;

/* ---------- 잠금 화면 & 시작 ---------- */
App.showLock = () => { $('#lock').classList.remove('hidden'); $('#app').classList.add('hidden'); setTimeout(() => $('#lock-pw').focus(), 50); };
async function start() {
  await App.DB.init(); buildNav(); await addKdfSample().catch(e => console.warn(e));
  if (App.Cloud) App.Cloud.start().catch(e => console.warn('cloud', e));
  $('#lock-form').onsubmit = async e => { e.preventDefault(); const pw = $('#lock-pw').value;
    let okPw = await App.auth.check(pw);
    /* 다른 기기에서 비밀번호를 바꾼 경우: 클라우드 로그인이 되면 통과 (설정이 내려와 비밀번호도 맞춰짐) */
    if (!okPw && App.Cloud && App.Cloud.ready && await App.Cloud.signIn(pw)) okPw = App.Cloud.pw;
    else if (okPw && App.Cloud && App.Cloud.ready) App.Cloud.signIn(pw).then(ok => { if (!ok) App.toast('클라우드 연결 실패 — 이 기기에만 저장되고, 연결되면 자동으로 공유됩니다', 'err'); });
    if (okPw) { App.auth.unlock(); if (App.Proc && !App.data.settings.procKey) App.Proc.tryPassword(okPw); $('#lock-pw').value = ''; const intro = App.playIntro(); setTimeout(() => { $('#lock').classList.add('hidden'); $('#app').classList.remove('hidden'); App.route(); }, 250); await intro; }
    else { $('#lock-err').textContent = '비밀번호가 올바르지 않습니다'; const f = $('#lock-field'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); } };
  window.addEventListener('hashchange', App.route);
  ['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => App.auth.touch(), { passive: true }));
  setInterval(() => { if (!$('#app').classList.contains('hidden') && !App.auth.isUnlocked()) App.auth.lock(); }, 30000);
  if (App.auth.isUnlocked()) { $('#lock').classList.add('hidden'); $('#app').classList.remove('hidden'); App.route(); } else App.showLock();
}
start().catch(e => { document.body.innerHTML = `<div style="padding:40px;font-family:sans-serif">시작 오류: ${esc(e.message)}<br>브라우저의 저장소(IndexedDB) 사용이 차단되어 있는지 확인하세요.</div>`; });
})();

/* ---------- 앱 설치 (PWA): 안드로이드·PC = 설치 버튼 / 아이폰 = 공유 → 홈 화면에 추가 안내 ---------- */
if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e)));
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; showInstallBtn(); });
window.addEventListener('appinstalled', () => { deferredInstall = null; App.toast('앱으로 설치했습니다', 'ok'); showInstallBtn(); });
function showInstallBtn() { const b = document.getElementById('btn-install'); if (b) b.style.display = isStandalone() ? 'none' : ''; }
App.installApp = async () => {
  if (deferredInstall) { deferredInstall.prompt(); const r = await deferredInstall.userChoice; if (r.outcome === 'accepted') deferredInstall = null; return; }
  const ios = isIOS();
  App.modal({ title: '📲 앱으로 설치하기', body: `<div class="inst">
    ${ios ? `<div class="inst-step"><b>1</b><div><b>Safari</b>로 이 주소를 엽니다</div></div><div class="inst-step"><b>2</b><div>아래쪽의 <b>공유 버튼</b> <span class="inst-ic">⬆︎</span> 을 누릅니다</div></div><div class="inst-step"><b>3</b><div><b>홈 화면에 추가</b> → <b>추가</b>를 누르면 홈 화면에 KDF 앱 아이콘이 생깁니다</div></div>`
      : `<div class="inst-step"><b>1</b><div><b>크롬(Chrome)</b> 또는 <b>삼성 인터넷</b>으로 이 주소를 엽니다</div></div><div class="inst-step"><b>2</b><div>주소창 오른쪽 <b>⋮ 메뉴</b> → <b>앱 설치</b> (또는 <b>홈 화면에 추가</b>)를 누릅니다</div></div><div class="inst-step"><b>3</b><div>홈 화면(PC는 바탕화면·시작 메뉴)에 KDF 앱 아이콘이 생깁니다</div></div>`}
    <div class="inst-url">${App.esc(App.siteURL())}</div>${App.qrSVG ? `<div style="text-align:center;margin-top:10px"><div style="width:150px;margin:0 auto">${App.qrSVG(App.siteURL())}</div><div class="muted" style="font-size:12px;margin-top:4px">휴대폰 카메라로 찍으면 바로 열립니다</div></div>` : ''}</div>`, foot: '<button class="btn pri" data-close>확인</button>' });
};
document.addEventListener('click', e => { if (e.target.closest('#btn-install')) App.installApp(); });
window.addEventListener('load', showInstallBtn);
