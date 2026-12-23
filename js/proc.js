/* ============================================================
   마스터 샘플 보관·관리 절차서 (KDF-QP-QC-01)
   공개 저장소이므로 문서는 사이트 비밀번호로 암호화(AES-256-GCM, PBKDF2)해 두고,
   로그인한 기기에서만 풀어서 보여 주고 원본(.docx)을 그대로 내려받게 한다.
   ============================================================ */
(function () {
'use strict';
const { $, esc, icon } = App;
const URL_ = 'assets/doc/qp-qc-01.enc.json';
const DOC = { no: 'KDF-QP-QC-01', rev: 'Rev.2', est: '2026-11-17', revised: '2026-12-22' };   // 개정 시 암호화 파일과 함께 갱신
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let pack = null, html = null;
async function getPack() { if (!pack) { const r = await fetch(URL_, { cache: 'no-cache' }); if (!r.ok) throw new Error('절차서 파일을 불러오지 못했습니다'); pack = await r.json(); } return pack; }
async function deriveRaw(pw, p) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(p.salt), iterations: p.iter }, base, 256);
  return new Uint8Array(bits);
}
async function dec(raw, part) { const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(part.iv) }, k, b64(part.ct))); }
const keyB64 = () => App.data.settings.procKey;
async function rawKey() { const k = keyB64(); return k ? b64(k) : null; }
/* 로그인 직후 호출: 입력한 비밀번호로 문서 열쇠를 만들어 확인되면 이 기기에 보관 */
async function tryPassword(pw) {
  const p0 = String(pw || '').trim();
  for (const c of [...new Set([p0, p0.toUpperCase()])]) {
    try { const p = await getPack(); const raw = await deriveRaw(c, p); if (new TextDecoder().decode(await dec(raw, p.chk)) === 'KDF-OK') { App.data.settings.procKey = btoa(String.fromCharCode(...raw)); await App.DB.saveSettings(); return true; } } catch (e) { /* 다음 후보 */ }
  }
  return false;
}
async function unlockUI() {
  const pw = await App.prompt('절차서 열기', '이 기기에서 처음 여는 문서입니다. <b>초기 사이트 비밀번호</b>를 한 번 입력하세요', '', 'password');
  if (pw == null) return false; const ok = await tryPassword(pw); if (!ok) App.toast('비밀번호가 맞지 않습니다', 'err'); return ok;
}
async function getHTML() {
  if (html) return html; const p = await getPack(); let raw = await rawKey();
  if (!raw) { if (!await unlockUI()) return null; raw = await rawKey(); }
  try { html = new TextDecoder().decode(await dec(raw, p.html)); return html; } catch (e) { App.data.settings.procKey = ''; await App.DB.saveSettings(); App.toast('문서를 열 수 없습니다. 다시 시도하세요', 'err'); return null; }
}
async function download() {
  try { const p = await getPack(); let raw = await rawKey(); if (!raw) { if (!await unlockUI()) return; raw = await rawKey(); }
    const bytes = await dec(raw, p.docx); App.download(p.file, new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })); App.toast('원본 파일을 내려받았습니다', 'ok'); }
  catch (e) { console.error(e); App.toast('내려받기 실패: ' + e.message, 'err'); }
}
/* 마스터 샘플 관리대장 위에 붙는 카드 */
function card() {
  return `<div class="card proc-card"><div class="card-b"><div class="proc-row">
    <div class="proc-ic">${icon('book')}</div>
    <div style="flex:1;min-width:220px"><div class="proc-no">${DOC.no} · ${DOC.rev} · 제정 ${DOC.est} · 개정 ${DOC.revised} · 품질관리부</div><h3 style="margin:2px 0 4px">마스터 샘플 보관·관리 절차서</h3>
      <div class="muted" style="font-size:12.5px;line-height:1.55">등록 · 라벨링 · 보관 · 출납 · 점검 · 교체 기준 — 이 관리대장(QF-01)은 본 절차서에 따라 운영합니다.</div></div>
    <div class="btns"><a class="btn pri" href="#/procedure">${icon('book')} 절차서 보기</a><button class="btn" data-proc-dl>${icon('down')} 원본 다운로드 (.docx)</button></div>
  </div></div></div>`;
}
function bind(root) { const b = root.querySelector('[data-proc-dl]'); if (b) b.onclick = download; }
async function render(view) {
  App.setHeader('마스터 샘플 보관·관리 절차서', `${DOC.no} · ${DOC.rev}`, `<a class="btn" href="#/masters">${icon('tag')}<span class="lbl">관리대장</span></a><button class="btn" id="pr-dl">${icon('down')}<span class="lbl">원본 다운로드</span></button><button class="btn pri" id="pr-print">${icon('print')}<span class="lbl">인쇄 · PDF</span></button>`);
  view.innerHTML = `<div class="card"><div class="card-b"><div class="imp-busy"><span class="spin"></span> 문서 여는 중…</div></div></div>`;
  $('#pr-dl').onclick = download;
  const h = await getHTML();
  if (!h) { view.innerHTML = `<div class="card"><div class="empty">${icon('book')}문서를 열려면 초기 사이트 비밀번호가 필요합니다<br><button class="btn pri" style="margin-top:12px" id="pr-retry">다시 시도</button></div></div>`; $('#pr-retry').onclick = () => App.route(); return; }
  view.innerHTML = `<div class="card"><div class="card-b"><article class="proc-doc">${h}</article></div></div>`;
  $('#pr-print').onclick = () => App.print(App.docHTML({ title: '마스터 샘플 보관·관리 절차서', sub: `${DOC.no} · ${DOC.rev}`, no: `제정 ${DOC.est} · 개정 ${DOC.revised}<br>품질관리부`, cls: 'flow', body: `<article class="proc-doc print">${h}</article>` }));
}
App.Proc = { card, bind, tryPassword, download };
App.routes.procedure = { nav: 'masters', render };
})();
