/* ============================================================
   KDF LVT Inspection — core
   유틸 · 로고 · 저장소(IndexedDB) · 비밀번호 · 라우터 · 공통 UI · 인쇄
   ============================================================ */
(function () {
'use strict';
const App = window.App = { routes: {}, data: {} };

/* ---------- 유틸 ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const nowStr = () => { const d = new Date(); return `${ymd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
const fmt = (v, d = 3) => (v == null || !isFinite(v)) ? '—' : (+v).toFixed(d);
const fmtN = (v, d = 2) => (v == null || !isFinite(v)) ? '—' : (+v).toLocaleString('ko-KR', { maximumFractionDigits: d });
const addMonths = (s, n) => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); const t = new Date(y, m - 1 + n, 1); t.setDate(Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())); return ymd(t); };
Object.assign(App, { $, $$, esc, uid, pad, ymd, today, nowStr, num, fmt, fmtN, addMonths });

/* ---------- 아이콘 ---------- */
const I = {
  dash: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 14 4-4 4 4 5-6"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21.5h11.6a2 2 0 0 0 1.7-3L14 9V3"/><path d="M7 15h10"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M8 7h8M8 11h6"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  up: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  cam: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
};
const icon = (k, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${I[k] || ''}</svg>`;
App.icon = icon;
/* 설비 이름은 모든 화면과 출력물에서 '(보령)인라인2호기' 형식 하나로 쓴다.
   성적서는 공장명과 호기를 따로 고르고(App.PLANTS), 배합표는 전체 설비(App.MACHINES)에서 고른다 */
App.PLANTS = { '아산': ['인라인1호기'], '보령': ['인라인2호기', '인라인3호기', '인라인4호기'] };
App.joinMachine = (plant, no) => plant ? `(${plant})${no || ''}` : '';
App.INLINE_MACHINES = Object.entries(App.PLANTS).flatMap(([p, l]) => l.map(m => App.joinMachine(p, m)));
App.MACHINES = [...App.INLINE_MACHINES, '(아산)중하지1호기', '(보령)중하지2호기', '(보령)중하지3호기', '(아산)투명1호기', '(보령)투명2호기'];
App.splitMachine = v => {
  const [, plant, no] = /^\((.+?)\)(.*)$/.exec(String(v || '')) || [];
  return App.PLANTS[plant] && (!no || App.PLANTS[plant].includes(no)) ? { plant, no } : null;
};
/* 예전 이름 → 지금 이름 (2026-12-23 사용자 확인). 모든 기기가 읽을 때 같은 규칙으로 각자 바꾸고,
   원래 이름은 machineOld에 남긴다. '인라인2호기(보령)'처럼 공장명이 뒤에 붙은 이름은 순서만 바꾼다 */
App.OLD_MACHINES = { '1라인 (보령공장)': '(보령)인라인2호기', '1호기': '(보령)인라인2호기', '2호기': '(보령)인라인3호기', '아산공장': '(아산)인라인1호기' };
App.fixMachine = x => {
  const old = String(x.machine || '').trim();
  const name = Object.hasOwn(App.OLD_MACHINES, old) ? App.OLD_MACHINES[old] : old.replace(/^((?:인라인|중하지|투명)\d호기)\((아산|보령)\)$/, '($2)$1');
  if (name === old) return false;
  x.machineOld = old; x.machine = name;
  return true;
};

/* ---------- KDF BI (원본 로고를 벡터로 재구성) ---------- */
let gid = 0;
function markSVG(cls = 'mark') {
  const g = 'kg' + (++gid);
  const q = (id, c, x, y, rx) => `<radialGradient id="${g}${id}" cx="${x < 50 ? 1 : 0}" cy="${y < 50 ? 1 : 0}" r="1.15"><stop offset="0" stop-color="#fff"/><stop offset=".42" stop-color="${c}" stop-opacity=".55"/><stop offset="1" stop-color="${c}"/></radialGradient>
    <path fill="url(#${g}${id})" d="${rx}"/>`;
  return `<svg class="${cls}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs></defs>
    ${q('a', '#3f5fb8', 0, 0, 'M4 18Q4 4 18 4H47V47H4Z')}
    ${q('b', '#f07f3c', 100, 0, 'M53 4H82Q96 4 96 18V47H53Z')}
    ${q('c', '#f7cf3a', 0, 100, 'M4 53H47V96H18Q4 96 4 82Z')}
    ${q('d', '#4fb36b', 100, 100, 'M53 53H96V82Q96 96 82 96H53Z')}
  </svg>`;
}
/* 가로형 로고: 마크 + KDF + UNIDECO. dark=true 이면 흰 글자 (어두운 배경용) */
function logoSVG(dark = false, h = 46) {
  const c = dark ? '#ffffff' : '#0b0b0b';
  const m = markSVG('').replace('<svg class=""', '<svg x="0" y="2" width="56" height="56"');
  return `<svg class="logo" height="${h}" viewBox="0 0 200 64" xmlns="http://www.w3.org/2000/svg">
    ${m}
    <text x="66" y="38" font-family="Arial Black,Arial,Helvetica,sans-serif" font-weight="900" font-size="38" fill="${c}" letter-spacing="1">KDF</text>
    <text x="67" y="59" font-family="Arial Black,Arial,Helvetica,sans-serif" font-weight="900" font-size="15.5" fill="${c}" letter-spacing="3.2">UNIDECO</text>
  </svg>`;
}
App.markSVG = markSVG; App.logoSVG = logoSVG;

/* ---------- 검사 항목 기본값 (설정에서 변경 가능) ----------
   mode: fixed = LSL/USL 고정, nom = 성적서의 기준치수(nomKey) ± tol, okng = 외관 판정
   warn = 내부규격(주의 기준): 넘으면 '주의' 표시만 하고 합격 처리, USL을 넘어야 불합격 (fixed 항목)
   warnAbs = 주의 기준을 부호와 상관없이(±) 적용
   avgUsl = 시료 평균의 상한: 개별값(USL)과 따로 판정하고 하나라도 넘으면 불합격 (fixed 항목)
   noMinus = 마이너스 공차를 허용하지 않는 거래처 (쉼표 구분, 별칭 포함: Metro = Metroflor = HMTX = THD·홈디포)
   nom 모드 항목은 분석 시 (측정값 − 기준값) 편차로 SPC 계산 (규격이 다른 제품끼리 비교 가능) */
const HEAT_CURL = { id: 'hc', grp: '치수안정성', name: 'Heat Curl (변화량)', method: '가열 후 − 가열 전', unit: 'mm', mode: 'fixed', lsl: -2.0, usl: 2.0, dec: 2 };   // 자동 계산 항목 (Insp.cells)
/* internal = 내부자료 항목: 성적서마다 「성적서 공개」(r.pub[항목])를 켜야 출력 성적서와 종합 판정에 들어간다 */
const COLD_CURL = { id: 'ccu', grp: '저온 Curl', name: '저온 Curl', method: '-', unit: 'mm', mode: 'fixed', lsl: -0.5, usl: 0.5, dec: 2, internal: true };
const DEFAULT_ITEMS = [   // KDF Product Inspection Report 양식(KDF-F-301-F01 Rev.1) 기준
  { id: 'vis', grp: '외관', name: '외관 (Visual Check)', method: 'Visual', mode: 'okng', ok: 'Accepted', ng: 'Rejected' },
  { id: 'thk', grp: '치수 Size', name: '두께 Thickness', method: '+0.13 / −0.10 mm', unit: 'mm', mode: 'nom', nomKey: 'thk', tolP: 0.13, tolM: 0.10, dec: 2, pts: 3, ptl: ['Point1', 'Point2', 'Point3'] },
  { id: 'len', grp: '치수 Size', name: '길이 Length', method: '≤0.15% (max 0.5mm)', unit: 'mm', mode: 'nom', nomKey: 'lenNom', tolKey: 'lenTol', dec: 2, pts: 3, ptl: ['Point1', 'Point2', 'Point3'] },
  { id: 'wid', grp: '치수 Size', name: '폭 Width', method: '≤0.10% (max 0.4mm)', unit: 'mm', mode: 'nom', nomKey: 'widNom', tolKey: 'widTol', dec: 2, pts: 3, ptl: ['Point1', 'Point2', 'Point3'] },
  { id: 'sq', grp: '치수 Size', name: '직각도 Squareness', method: 'any point ≤0.25mm', unit: 'mm', mode: 'fixed', lsl: null, usl: 0.25, dec: 2, pts: 4, ptl: ['Length Up', 'Length Down', 'Width Left', 'Width Right'] },
  { id: 'wl', grp: '치수 Size', name: '마모층 Wear Layer', method: '-', unit: 'mm', mode: 'nom', nomKey: 'topT', tolP: 0.02, tolM: 0.02, noMinus: 'HMTX, 홈디포', dec: 3 },
  { id: 'sg', grp: '물성', name: '비중 Specific Gravity', method: '-', unit: 'g/cm³', mode: 'fixed', lsl: null, usl: null, dec: 3 },
  { id: 'gl', grp: '물성', name: '광택도 Surface Gloss', method: 'Gloss meter', unit: 'GU', mode: 'fixed', lsl: null, usl: null, dec: 1 },
  COLD_CURL,
  { id: 'dcl', grp: '치수안정성', name: '가열치수변화 Length', method: '82±2℃ × 6±0.25hr', unit: '%', mode: 'fixed', abs: true, lsl: null, usl: 0.167, warn: 0.15, dec: 3 },
  { id: 'dcw', grp: '치수안정성', name: '가열치수변화 Width', method: '82±2℃ × 6±0.25hr', unit: '%', mode: 'fixed', abs: true, lsl: null, usl: 0.167, warn: 0.15, dec: 3 },
  { id: 'cu1', grp: '치수안정성', name: '상온 Curl (가열 전)', method: 'Before heat', unit: 'mm', mode: 'fixed', lsl: -0.5, usl: 0.5, warn: 0.2, warnAbs: true, dec: 2 },
  { id: 'cu2', grp: '치수안정성', name: '가열 후 Curl', method: 'After heat 24hr', unit: 'mm', mode: 'fixed', lsl: -2.0, usl: 2.0, dec: 2 },
  HEAT_CURL,
  { id: 'ri1', grp: '잔류압입', name: '잔류압입률 1hr', method: 'ASTM F1914', unit: '%', mode: 'fixed', lsl: null, usl: null, dec: 2 },
  { id: 'ri24', grp: '잔류압입', name: '잔류압입률 24hr', method: 'ASTM F1914', unit: '%', mode: 'fixed', lsl: null, usl: 10, avgUsl: 8, dec: 2 },
];
App.ITEMS_VER = 5;
App.DEFAULT_ITEMS = DEFAULT_ITEMS;
/* 예전 항목 설정을 최신 기준으로 올림. 기기에 저장된 설정과 클라우드에서 받은 설정 모두에 적용한다.
   (클라우드로 다시 올리지는 않음: 오래 안 쓴 기기의 옛 설정이 최신 설정을 덮어쓰지 않도록) */
App.upgradeItems = S => {
  const ver = S.itemsVer || 1; if (ver >= App.ITEMS_VER) return false;
  const dc = it => ['dcl', 'dcw'].includes(it.id);
  if (ver < 2) S.items = JSON.parse(JSON.stringify(DEFAULT_ITEMS));
  if (ver < 3) S.items = S.items.map(it => dc(it) ? { ...it, abs: true, lsl: null } : it);   // 가열치수변화는 절대값(|%|)으로 판정·분석
  if (ver < 4) S.items = S.items.map(it => dc(it) ? { ...it, usl: 0.167, warn: 0.15 } : it);   // 규격 0.167% 초과 불합격, 내부규격 0.15% 초과 주의
  if (ver < 4) S.items = S.items.map(it => it.id === 'wl' ? { ...it, method: '-', tolP: 0.02, tolM: 0.02, noMinus: 'HMTX, 홈디포' } : it);   // 마모층 ±0.02mm, 지정 거래처는 마이너스 불가
  if (ver < 5) S.items = S.items.map(it => it.id === 'ri24' ? { ...it, method: it.method === 'ASTM F1914 (≤8.0)' ? 'ASTM F1914' : it.method, usl: 10, avgUsl: 8 } : it);   // 잔류압입률 24hr: 평균 8% 이하, 개별 10% 이하
  S.itemsVer = App.ITEMS_VER; return true;
};
/* 저장된 항목 설정에 Heat Curl(가열 전·후 차이)이 없으면 추가하고 Curl 이름을 정리.
   예전 버전 앱이 올린 설정을 클라우드에서 받을 때도 적용하므로 버전 번호 대신 항목 유무로 판단한다. */
App.ensureHeatCurl = S => {
  if (!Array.isArray(S.items) || S.items.some(it => it.id === 'hc')) return false;
  const old = { cu1: ['Curl (가열 전 재조정 후)', '가열 전 Curl'], cu2: ['Curl (가열 후 24hr 재조정)', '가열 후 Curl'] };
  S.items = S.items.map(it => old[it.id] && it.name === old[it.id][0] ? { ...it, name: old[it.id][1] } : it);
  const at = S.items.findIndex(it => it.id === 'cu2'); if (at < 0) return false;
  S.items.splice(at + 1, 0, { ...HEAT_CURL }); return true;
};

/* 가열 전 Curl = 상온 Curl. 같은 측정값이므로 항목을 따로 만들지 않고 이름을 바꾸고 주의 기준(±0.2mm)을 넣는다 */
App.ensureAmbientCurl = S => {
  const it = Array.isArray(S.items) && S.items.find(x => x.id === 'cu1'); if (!it || it.warnAbs) return false;
  const old = ['Curl (가열 전 재조정 후)', '가열 전 Curl'];
  S.items = S.items.map(x => x === it ? { ...x, name: old.includes(x.name) ? '상온 Curl (가열 전)' : x.name, warn: x.warn ?? 0.2, warnAbs: true } : x); return true;
};

/* 저장된 항목 설정에 저온 Curl이 없으면 치수안정성 바로 앞(물성 다음)에 추가 */
App.ensureColdCurl = S => {
  if (!Array.isArray(S.items) || S.items.some(it => it.id === 'ccu')) return false;
  const i = S.items.findIndex(it => it.grp === '치수안정성'), at = i < 0 ? S.items.length : i;
  S.items = [...S.items.slice(0, at), { ...COLD_CURL }, ...S.items.slice(at)]; return true;
};

/* ---------- 저장소: IndexedDB (사진 포함, 브라우저 저장) ---------- */
const DBNAME = 'kdf_lvt_v1';
const STORES = ['reports', 'photos', 'masters', 'materials', 'formulas', 'kv'];
let idb;
function idbOpen() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DBNAME, 1);
    r.onupgradeneeded = () => STORES.forEach(s => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = (store, mode, fn) => new Promise((res, rej) => {
  const t = idb.transaction(store, mode); const st = t.objectStore(store); const out = fn(st);
  t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out);   // 없는 항목은 undefined
  t.onerror = () => rej(t.error);
});
const DB = App.DB = {
  async init() {
    idb = await idbOpen();
    for (const s of ['reports', 'masters', 'materials', 'formulas']) App.data[s] = await tx(s, 'readonly', st => st.getAll());
    const kv = await tx('kv', 'readonly', st => st.get('settings'));
    App.data.settings = Object.assign({ items: DEFAULT_ITEMS, itemsVer: App.ITEMS_VER, pwHash: null, lockMin: 30, msCycle: 24, msCycleByClient: { HMTX: 12, '홈디포': 12 }, msWarn: 3, company: 'KDF' }, kv ? kv.value : {});
    if (!App.data.settings.msCyc2) { const S = App.data.settings; S.msCycle = 24; S.msCycleByClient = Object.assign({ HMTX: 12, '홈디포': 12 }, S.msCycleByClient || {}); S.msCyc2 = true; } /* 교체 검토 주기: HMTX·홈디포 12개월, 그 외 거래처 24개월 */
    const ver = App.data.settings.itemsVer || 1;
    if (ver < 3) {   // 가열치수변화 저장값을 절대값으로 변환
      for (const r of App.data.reports) { let ch = false; ['dcl', 'dcw'].forEach(id => { if (r.vals && Array.isArray(r.vals[id])) r.vals[id] = r.vals[id].map(v => { if (v === '' || v == null || isNaN(+v) || +v >= 0) return v; ch = true; return String(Math.abs(+v)); }); }); if (ch) await tx('reports', 'readwrite', st => st.put(r)); }
    }
    const upgraded = App.upgradeItems(App.data.settings), heat = App.ensureHeatCurl(App.data.settings), cold = App.ensureColdCurl(App.data.settings), amb = App.ensureAmbientCurl(App.data.settings);
    if (upgraded || heat || cold || amb) await tx('kv', 'readwrite', st => st.put({ id: 'settings', value: App.data.settings }));
    for (const f of App.data.formulas) if (App.fixMachine(f)) await tx('formulas', 'readwrite', st => st.put(f));
    await this.rejudge();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  },
  /* 저장된 성적서의 종합 판정과 호기 이름을 현재 기준으로 맞춤 (기기 안에만 저장, 모든 기기가 같은 규격으로 각자 계산) */
  async rejudge() {
    for (const r of App.data.reports) { const renamed = App.fixMachine(r); if (App.Insp.applyJudge(r) || renamed) await tx('reports', 'readwrite', st => st.put(r)); }
  },
  async put(store, obj) {
    const list = App.data[store];
    const i = list.findIndex(x => x.id === obj.id);
    if (i >= 0) list[i] = obj; else list.push(obj);
    await tx(store, 'readwrite', st => st.put(obj)); DB.changed(store, obj.id);
  },
  async del(store, id) {
    App.data[store] = App.data[store].filter(x => x.id !== id);
    await tx(store, 'readwrite', st => st.delete(id)); DB.changed(store, id);
  },
  /* 클라우드 동기화용: 변경 알림 + 알림 없이 기기 안에만 쓰기 */
  changed(store, id) { if (App.DB.onChange) try { App.DB.onChange(store, id); } catch (e) { console.warn(e); } },
  local: {
    get: (store, id) => tx(store, 'readonly', st => st.get(id)),
    all: store => tx(store, 'readonly', st => st.getAll()),
    keys: store => tx(store, 'readonly', st => st.getAllKeys()),
    put: (store, obj) => tx(store, 'readwrite', st => st.put(obj)),
    del: (store, id) => tx(store, 'readwrite', st => st.delete(id)),
  },
  async getKV(id) { const x = await tx('kv', 'readonly', st => st.get(id)); return x ? x.value : null; },
  async setKV(id, value) { await tx('kv', 'readwrite', st => st.put({ id, value })); DB.changed('kv', id); },
  async saveSettings() { await tx('kv', 'readwrite', st => st.put({ id: 'settings', value: App.data.settings })); DB.changed('kv', 'settings'); },
  /* 사진: {id, full(dataURL), thumb(dataURL), name, w, h, bytes, at} */
  photoCache: new Map(),
  async putPhoto(p) { this.photoCache.set(p.id, p); await tx('photos', 'readwrite', st => st.put(p)); DB.changed('photos', p.id); },
  async getPhoto(id) {
    if (this.photoCache.has(id)) return this.photoCache.get(id);
    let p = await tx('photos', 'readonly', st => st.get(id));
    if (!p && App.Cloud && App.Cloud.fetchPhoto) p = await App.Cloud.fetchPhoto(id);   // 다른 기기에서 올린 사진은 필요할 때 내려받음
    if (p) this.photoCache.set(id, p); return p;
  },
  async delPhoto(id) { this.photoCache.delete(id); await tx('photos', 'readwrite', st => st.delete(id)); DB.changed('photos', id); },
  async exportAll() {
    const out = { app: 'KDF-LVT-Inspection', ver: 1, exportedAt: new Date().toISOString() };
    for (const s of STORES) out[s] = await tx(s, 'readonly', st => st.getAll());
    return out;
  },
  async importAll(obj, merge) {
    if (!obj || obj.app !== 'KDF-LVT-Inspection') throw new Error('KDF 백업 파일이 아닙니다.');
    for (const s of STORES) {
      if (!Array.isArray(obj[s])) continue;
      await tx(s, 'readwrite', st => { if (!merge) st.clear(); obj[s].forEach(x => st.put(x)); });
      obj[s].forEach(x => DB.changed(s, x.id));
    }
    this.photoCache.clear();
    await this.init();
  },
  async usage() {
    const photos = await tx('photos', 'readonly', st => st.getAll());
    const bytes = photos.reduce((a, p) => a + (p.full ? p.full.length * .75 : 0) + (p.thumb ? p.thumb.length * .75 : 0), 0);
    let est = null; try { est = navigator.storage && await navigator.storage.estimate(); } catch (e) {}
    return { photoCount: photos.length, photoBytes: bytes, est };
  },
};

/* ---------- 사진 압축 (긴 변 1600px, JPEG 0.78 → 보통 200~400KB) ---------- */
App.compressImage = function (file, max = 1600, q = 0.78) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const draw = (m, qq) => {
        const s = Math.min(1, m / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        return { data: c.toDataURL('image/jpeg', qq), w: c.width, h: c.height };
      };
      const full = draw(max, q), thumb = draw(360, 0.7);
      URL.revokeObjectURL(url);
      res({ id: uid(), full: full.data, thumb: thumb.data, w: full.w, h: full.h, name: file.name, bytes: Math.round(full.data.length * .75), origBytes: file.size, at: nowStr() });
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('이미지를 읽을 수 없습니다')); };
    img.src = url;
  });
};

/* ---------- 비밀번호 잠금 ----------
   정적 사이트(GitHub Pages)의 클라이언트 비밀번호는 '가벼운 보호'입니다. 비밀번호는 해시로만 비교/보관. */
async function sha256(s) {
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381; for (const ch of s) h = ((h << 5) + h + ch.charCodeAt(0)) | 0; return 'x' + (h >>> 0).toString(16);
}
App.sha256 = sha256;
/* 같은 내용이면 어느 기기에서 만들어도 같은 id (클라우드에서 중복 방지) */
App.hid = (prefix, s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return prefix + (h >>> 0).toString(36) + String(s).length.toString(36); };
const SALT = 'KDF-LVT::';
App.auth = {
  async check(pw) {
    const st = App.data.settings;
    /* 휴대폰 키보드의 자동 대문자·앞뒤 공백 때문에 틀리지 않도록: 공백 제거, 초기 비밀번호는 대소문자 구분 없음 */
    const p0 = String(pw || '').trim(), cands = [...new Set([p0, p0.toUpperCase(), p0.toLowerCase()])];
    for (const c of cands) { const h = await sha256(SALT + c);
      if (st.pwHash ? h === st.pwHash : h === '7aa8af26f12840b0fe17e777bda9f7d6a032a539842195c1042e392f154e88c5') return c; }   // 초기 비밀번호 (해시로만 보관)
    return false;
  },
  async setPassword(pw) { App.data.settings.pwHash = await sha256(SALT + pw); await DB.saveSettings(); },
  unlock() { sessionStorage.setItem('kdf_unlock', String(Date.now())); },
  isUnlocked() {
    const t = +sessionStorage.getItem('kdf_unlock'); if (!t) return false;
    const lim = (App.data.settings.lockMin || 30) * 60000;
    return Date.now() - t < lim;
  },
  touch() { if (sessionStorage.getItem('kdf_unlock')) sessionStorage.setItem('kdf_unlock', String(Date.now())); },
  lock() { sessionStorage.removeItem('kdf_unlock'); location.hash = ''; location.reload(); },
};

/* ---------- 공통 UI ---------- */
App.toast = (msg, kind) => {
  const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = msg;
  $('#toasts').appendChild(el); setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = 0; setTimeout(() => el.remove(), 320); }, 2600);
};
App.modal = function ({ title, body, foot, wide, onMount, onClose }) {
  const bk = document.createElement('div'); bk.className = 'modal-bk';
  bk.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><div class="modal-h"><h3>${title}</h3><button class="btn icon ghost" data-close>✕</button></div>
    <div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
  document.body.appendChild(bk);
  const close = () => { if (!bk.isConnected) return; bk.remove(); if (onClose) onClose(); };
  bk.addEventListener('click', e => { if (e.target === bk || e.target.closest('[data-close]')) close(); });
  if (onMount) onMount(bk, close);
  return { el: bk, close };
};
App.confirm = (msg, okLabel = '확인', danger) => new Promise(res => {
  const m = App.modal({ title: '확인', body: `<div style="line-height:1.6">${msg}</div>`, foot: `<button class="btn" data-close>취소</button><button class="btn ${danger ? 'danger' : 'pri'}" data-ok>${okLabel}</button>` });
  m.el.querySelector('[data-ok]').onclick = () => { m.close(); res(true); };
  m.el.addEventListener('click', e => { if (e.target.closest('[data-close]')) res(false); });
});
App.prompt = (title, label, def = '', type = 'text') => new Promise(res => {
  const m = App.modal({ title, body: `<div class="field"><label>${label}</label><input id="pp-in" type="${type}" value="${esc(def)}"></div>`, foot: `<button class="btn" data-close>취소</button><button class="btn pri" data-ok>확인</button>` });
  const inp = m.el.querySelector('#pp-in'); setTimeout(() => inp.focus(), 50);
  const ok = () => { m.close(); res(inp.value); };
  m.el.querySelector('[data-ok]').onclick = ok; inp.onkeydown = e => { if (e.key === 'Enter') ok(); };
  m.el.addEventListener('click', e => { if (e.target.closest('[data-close]')) res(null); });
});
App.lightbox = async id => {
  const p = await DB.getPhoto(id); if (!p) return;
  const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="${p.full}">`;
  lb.onclick = () => lb.remove(); document.body.appendChild(lb);
};
/* 차트 툴팁: data-tip 속성을 가진 요소 */
(function () {
  const tip = () => $('#tip');
  const show = (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); const el = tip(); if (!el) return; if (!t) { el.style.display = 'none'; return; }
    el.textContent = t.getAttribute('data-tip'); el.style.display = 'block';
    const x = (e.touches ? e.touches[0].clientX : e.clientX), y = (e.touches ? e.touches[0].clientY : e.clientY);
    const w = el.offsetWidth; el.style.left = Math.min(window.innerWidth - w - 8, x + 12) + 'px'; el.style.top = (y - el.offsetHeight - 10) + 'px'; };
  document.addEventListener('mousemove', show); document.addEventListener('touchstart', show, { passive: true });
  document.addEventListener('scroll', () => { const el = tip(); if (el) el.style.display = 'none'; }, true);
})();

/* 파일 다운로드 */
App.download = (name, content, type = 'application/octet-stream') => {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
};
/* CSV (엑셀에서 한글 깨지지 않게 BOM 포함) */
/* ---------- 엑셀(xlsx) 표 시트 공통: 제목 · 조건 · 머리글 · 테두리 · 필터 · NG 강조 ---------- */
App.xlTable = function (wb, name, title, sub, headers, rows, opt = {}) {
  const ws = wb.addWorksheet(String(name).replace(/[\\/*?:[\]]/g, '').slice(0, 31), { views: [{ state: 'frozen', ySplit: 4, xSplit: opt.freezeCols || 0 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const NAVY = 'FF1F2F57', thin = { style: 'thin', color: { argb: 'FFC5CDDA' } }, box = { top: thin, left: thin, bottom: thin, right: thin };
  ws.getCell('A1').value = 'KDF | ' + title; ws.getCell('A1').font = { bold: true, size: 14, color: { argb: NAVY } };
  ws.getCell('A2').value = [sub, '출력 ' + nowStr(), 'KDF 지적자산 · 무단 반출 금지'].filter(Boolean).join('   ·   '); ws.getCell('A2').font = { size: 9, color: { argb: 'FF6B7890' } };
  const hr = ws.getRow(4); headers.forEach((h, i) => { const c = hr.getCell(i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9.5 }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = box; });
  hr.height = 30;
  const numRe = /^-?\d+(\.\d+)?$/;
  rows.forEach((row, ri) => { const r = ws.getRow(5 + ri); row.forEach((v, i) => { const c = r.getCell(i + 1);
    c.value = v == null || v === '' ? null : (typeof v === 'string' && numRe.test(v) && v.length < 15 && !/^0\d/.test(v)) ? +v : v;
    c.border = box; c.font = { size: 9.5 }; c.alignment = { vertical: 'middle', horizontal: typeof c.value === 'number' ? 'right' : 'left' };
    if (v === 'NG' || v === '불합격' || v === '부적합') c.font = { size: 9.5, bold: true, color: { argb: 'FFC4162A' } };
    else if (v === '주의') c.font = { size: 9.5, bold: true, color: { argb: 'FFB06F00' } };
    else if (v === 'OK' || v === '합격') c.font = { size: 9.5, color: { argb: 'FF2F7D4A' } }; }); });
  headers.forEach((h, i) => { let w = String(h).split('\n').reduce((a, s) => Math.max(a, s.length * 1.6), 6); rows.slice(0, 400).forEach(r => { const s = r[i] == null ? '' : String(r[i]); w = Math.max(w, Math.min(42, [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 1.8 : 1.05), 0))); }); ws.getColumn(i + 1).width = Math.min(44, w + 2); });
  if (rows.length) ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: headers.length } };
  return ws;
};
App.xlSave = async function (wb, fname) {
  const buf = await wb.xlsx.writeBuffer();
  App.download(fname, new Blob([buf]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
};
App.xlNew = async function () { const X = await App.loadExcel(); const wb = new X.Workbook(); wb.creator = 'KDF LVT Inspection'; wb.created = new Date(); return wb; };
App.csv = (name, rows) => {
  const q = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  App.download(name, '﻿' + rows.map(r => r.map(q).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
};

/* ---------- 인쇄 (모든 출력물: KDF 로고 + 'KDF 지적자산' 표기) ---------- */
/* ---------- QR 코드 (qrcode-generator, MIT · 오프라인 생성) ---------- */
App.siteURL = () => location.origin + location.pathname;
App.qrSVG = function (text, opt = {}) {
  if (typeof qrcode !== 'function') return '';
  try { const q = qrcode(0, opt.ec || 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), m = opt.margin ?? 2, S = n + m * 2; let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return `<svg class="qr" viewBox="0 0 ${S} ${S}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"${opt.size ? ` width="${opt.size}" height="${opt.size}"` : ''}><rect width="${S}" height="${S}" fill="#fff"/><path d="${d}" fill="#0e1a2b"/></svg>`; }
  catch (e) { console.warn('qr', e); return ''; }
};
App.docHTML = function ({ title, sub = '', no = '', body, wm = true, cls = '', qr = '' }) {
  return `<div class="doc ${cls}">
    ${wm ? '<div class="doc-wm"><span>KDF 지적자산 · CONFIDENTIAL</span></div>' : ''}
    <div class="doc-h">${logoSVG(false, 46)}
      <div class="ttl"><h1>${esc(title)}</h1><div>${esc(sub)}</div></div>
      <div class="no">${no}</div>${qr ? `<div class="doc-qr">${App.qrSVG(qr)}</div>` : ''}</div>
    ${body}
    <div class="doc-foot">
      <div><b>본 문서는 KDF 지적자산입니다.</b> 무단 복제·배포·외부 반출을 금지하며, 위반 시 법적 책임이 따릅니다.<br>KDF Intellectual Property — Confidential. Unauthorized copying or distribution is prohibited.</div>
      <div style="text-align:right;white-space:nowrap">출력일시 ${nowStr()}<br>KDF LVT Inspection System · Designed by Donghyun Kim</div>
    </div></div>`;
};
/* A4 한 장에 맞도록 문서마다 축소 비율 계산 (가로 190mm × 세로 275mm 기준) */
function fitDocs(root) {
  const prev = root.style.cssText; root.style.cssText = 'display:block;position:absolute;left:-9999px;top:0;width:190mm';
  const pageH = (275 / 190) * root.offsetWidth;
  root.querySelectorAll('.doc').forEach(d => { d.style.zoom = ''; if (d.classList.contains('flow')) return; const h = d.scrollHeight; if (h > pageH) d.style.zoom = Math.max(0.55, (pageH - 4) / h).toFixed(3); });
  root.style.cssText = prev;
}
App.print = function (docsHTML) {
  const root = $('#print-root'); root.innerHTML = docsHTML;
  document.body.classList.add('printing'); App._ownPrint = true;
  const imgs = $$('img', root);
  Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))).then(() => {
    fitDocs(root); setTimeout(() => { window.print(); App._ownPrint = false; }, 120);
  });
};
/* 브라우저 인쇄(Ctrl+P)를 눌러도 앱 화면이 아니라 해당 문서가 인쇄되도록 */
window.addEventListener('beforeprint', () => {
  if (App._ownPrint || document.body.classList.contains('printing')) return;
  const root = $('#print-root');
  if (App.printHook) { try { root.innerHTML = App.printHook(); fitDocs(root); document.body.classList.add('printing'); } catch (e) { console.warn(e); } }
});
window.addEventListener('afterprint', () => { document.body.classList.remove('printing'); $('#print-root').innerHTML = ''; });

/* ---------- 라우터 ---------- */
App.go = h => { location.hash = h; };
App.setHeader = (title, crumb = '', actions = '') => {
  $('#page-title').textContent = title; $('#page-crumb').textContent = crumb; $('#page-actions').innerHTML = actions;
  document.title = title + ' · KDF LVT Inspection';
};
App.route = function () {
  if (!App.auth.isUnlocked()) { App.showLock(); return; }
  App.auth.touch();
  const h = location.hash.replace(/^#\/?/, '') || 'dashboard';
  const [name, ...params] = h.split('/');
  const r = App.routes[name] || App.routes.dashboard;
  document.body.classList.remove('nav-open');
  $$('#nav a, #bottomnav a').forEach(a => a.classList.toggle('on', a.dataset.r === (r.nav || name)));
  const view = $('#view'); view.innerHTML = ''; window.scrollTo(0, 0); App.printHook = null;
  App.cleanup && App.cleanup(); App.cleanup = null;
  view.classList.remove('enter');
  Promise.resolve(r.render(view, params)).then(() => App.animateIn(view));
};
/* 화면 등장 애니메이션: 카드 순차 등장 + 표 행 페이드 + KPI 숫자 카운트업 */
App.animateIn = function (view) {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let i = 0; [...view.children].forEach(c => { if (c.classList.contains('grid')) [...c.children].forEach(g => g.style.setProperty('--i', Math.min(i++, 14))); else c.style.setProperty('--i', Math.min(i++, 14)); });
  view.querySelectorAll('table.t tbody').forEach(tb => [...tb.rows].slice(0, 30).forEach((tr, k) => tr.style.setProperty('--r', k)));
  void view.offsetWidth; view.classList.add('enter');
  clearTimeout(view._et); view._et = setTimeout(() => view.classList.remove('enter'), 2200);
  App.countUp(view);
};
App.countUp = function (root) {
  root.querySelectorAll('.kpi .v').forEach(v => {
    const tn = [...v.childNodes].find(n => n.nodeType === 3 && /[\d]/.test(n.textContent)); if (!tn) return;
    const raw = tn.textContent.trim(); const target = parseFloat(raw.replace(/,/g, '')); if (!isFinite(target)) return;
    const dec = (raw.split('.')[1] || '').length, comma = raw.includes(','); const t0 = performance.now(), dur = 1100;
    const fmtv = x => comma ? x.toLocaleString('ko-KR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : x.toFixed(dec);
    const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4); tn.textContent = fmtv(target * e); if (k < 1) requestAnimationFrame(step); else tn.textContent = raw; };
    requestAnimationFrame(step);
  });
};
/* 로그인 직후 인트로 — 파티클이 모여 로고가 되고, 빛이 터지며 KDF가 등장, 서명이 써진다 */
App.playIntro = function () {
  return new Promise(res => {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return res();
    const d = document.createElement('div'); d.id = 'intro';
    d.innerHTML = `<canvas></canvas><div class="rays"></div>
      <div class="stage"><div class="im">${App.markSVG('')}<span class="flash"></span><span class="wave"></span><span class="wave w2"></span></div>
      <div class="iw">${'KDF'.split('').map((c, i) => `<span style="animation-delay:${2.0 + i * .13}s">${c}</span>`).join('')}</div>
      <div class="iu">UNIDECO</div><div class="it">LVT INSPECTION SYSTEM</div>
      <svg class="sig" viewBox="0 0 420 70"><defs><linearGradient id="sigg" x1="0" x2="1"><stop offset="0" stop-color="#9fb4f0"/><stop offset=".5" stop-color="#f7cf3a"/><stop offset="1" stop-color="#f08a4b"/></linearGradient></defs>
        <text x="210" y="50" text-anchor="middle" class="sig-t">Donghyun Kim</text></svg>
      <div class="sig-l">DESIGNED &amp; DIRECTED</div></div><div class="skip">화면을 누르면 건너뜁니다</div>`;
    document.body.appendChild(d);
    const cv = d.querySelector('canvas'), g = cv.getContext('2d'); const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; g.scale(dpr, dpr);
    const im = d.querySelector('.im'); const box = im.getBoundingClientRect();
    let parts = [], stars = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 + .2, p: Math.random() * 6 }));
    // 로고를 오프스크린에 그려 점 샘플링
    const img = new Image();
    img.onload = () => {
      const S = 120, oc = document.createElement('canvas'); oc.width = oc.height = S; const og = oc.getContext('2d'); og.drawImage(img, 0, 0, S, S);
      const px = og.getImageData(0, 0, S, S).data;
      for (let y = 0; y < S; y += 3) for (let x = 0; x < S; x += 3) { const k = (y * S + x) * 4; if (px[k + 3] > 120) {
        const ang = Math.random() * Math.PI * 2, rad = Math.max(W, H) * (.45 + Math.random() * .5);
        parts.push({ tx: box.left + x / S * box.width, ty: box.top + y / S * box.height, sx: W / 2 + Math.cos(ang) * rad, sy: H / 2 + Math.sin(ang) * rad,
          c: `rgb(${px[k]},${px[k + 1]},${px[k + 2]})`, dl: Math.random() * .45, sp: (Math.random() - .5) * 2.2, r: Math.random() * 1.6 + 1 }); } }
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(App.markSVG('').replace('<svg class=""', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"'));
    const t0 = performance.now(); let raf;
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const frame = now => {
      const t = (now - t0) / 1000; g.clearRect(0, 0, W, H);
      stars.forEach(s => { g.globalAlpha = .25 + .35 * Math.sin(t * 2 + s.p); g.fillStyle = '#cfe0ff'; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill(); });
      g.globalCompositeOperation = 'lighter';
      const fade = t < 1.75 ? 1 : Math.max(0, 1 - (t - 1.75) / .45);
      if (fade > 0) parts.forEach(p => {
        const k = Math.min(1, Math.max(0, (t - .1 - p.dl) / 1.25)), e = ease(k);
        const sw = (1 - e) * p.sp * 2.4; const cx = W / 2, cy = H / 2;
        let x = p.sx + (p.tx - p.sx) * e, y = p.sy + (p.ty - p.sy) * e;
        const dx = x - cx, dy = y - cy; x = cx + dx * Math.cos(sw) - dy * Math.sin(sw); y = cy + dx * Math.sin(sw) + dy * Math.cos(sw);
        g.globalAlpha = fade * (.25 + .75 * Math.min(1, k * 3)); g.fillStyle = p.c;
        g.beginPath(); g.arc(x, y, p.r * (1 + (1 - e) * 1.5), 0, 7); g.fill();
        if (k < 1) { g.globalAlpha = fade * .18; g.beginPath(); g.arc(x, y, p.r * 4, 0, 7); g.fill(); }
      });
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      if (t < 6) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    let done = false; const end = () => { if (done) return; done = true; d.classList.add('out'); setTimeout(() => { cancelAnimationFrame(raf); d.remove(); }, 800); res(); };
    d.onclick = end; setTimeout(end, 4700);
  });
};
})();
