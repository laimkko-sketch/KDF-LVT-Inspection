/* KDF LVT Inspection — 클라우드 실시간 공유 (Supabase)
   · 모든 데이터(성적서·사진·마스터샘플·원자재·배합표·설정·단가표)를 클라우드 표 kdf_data 한 곳에 저장
   · 기기 안(IndexedDB)에도 그대로 두어 인터넷이 끊겨도 작업 가능 → 연결되면 자동으로 올림
   · 다른 기기에서 바뀐 내용은 실시간(수 초 이내)으로 화면에 반영
   · 공개 키만으로는 아무것도 볼 수 없음: KDF 팀 계정으로 로그인해야 읽기/쓰기(RLS) */
(function () {
'use strict';
const $ = s => document.querySelector(s);
const LS_Q = 'kdf_sync_q', LS_LAST = 'kdf_sync_last', LS_CFG = 'kdf_cloud', LS_DEV = 'kdf_dev';
const SYNC = ['reports', 'masters', 'materials', 'formulas', 'photos', 'kv'];
const KV_SYNC = ['settings', 'priceBook', 'priceBookPrev'];
const LOCAL_ONLY = ['procKey'];            // 설정 중 기기마다 따로 두는 값
const DATA = ['reports', 'masters', 'materials', 'formulas'];

const devId = localStorage.getItem(LS_DEV) || (() => { const d = 'dev-' + Math.random().toString(36).slice(2, 10); localStorage.setItem(LS_DEV, d); return d; })();
function config() {
  let c = Object.assign({}, window.KDF_CLOUD || {});
  try { const o = JSON.parse(localStorage.getItem(LS_CFG) || 'null'); if (o && o.url && o.key) c = Object.assign(c, o); } catch (e) {}
  c.email = c.email || 'team@kdf-lvt.com';
  return c.url && c.key ? c : null;
}

/* ---------- 백엔드: Supabase (테스트에서는 window.KDF_CLOUD_BACKEND 로 바꿔 끼움) ---------- */
function supabaseBackend(cfg) {
  if (!window.supabase || !window.supabase.createClient) throw new Error('supabase 라이브러리를 불러오지 못했습니다');
  const sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kdf-cloud-auth' } });
  const T = () => sb.from('kdf_data');
  const chk = r => { if (r.error) throw new Error(r.error.message); return r.data; };
  return {
    async session() { const r = await sb.auth.getSession(); return !!(r.data && r.data.session); },
    async signIn(pw) { const r = await sb.auth.signInWithPassword({ email: cfg.email, password: pw }); if (r.error) throw new Error(r.error.message); return true; },
    async signOut() { await sb.auth.signOut(); },
    async setPassword(pw) { const r = await sb.auth.updateUser({ password: pw }); if (r.error) throw new Error(r.error.message); },
    /* since 이후 바뀐 행 (사진은 내용 없이 id·삭제 여부만) */
    async pull(since, from, to) {
      let q = T().select('store,id,data,deleted,updated_at,updated_by').neq('store', 'photos').order('updated_at').range(from, to);
      if (since) q = q.gte('updated_at', since); return chk(await q);
    },
    async pullPhotoIds(since, from, to) {
      let q = T().select('id,deleted,updated_at').eq('store', 'photos').order('updated_at').range(from, to);
      if (since) q = q.gte('updated_at', since); return chk(await q);
    },
    async photo(id) { const d = chk(await T().select('data').eq('store', 'photos').eq('id', id).eq('deleted', false).maybeSingle()); return d ? d.data : null; },
    async upsert(rows) { chk(await T().upsert(rows, { onConflict: 'store,id' })); },
    async now() { return new Date().toISOString(); },
    subscribe(onRow, onStatus) {
      const ch = sb.channel('kdf-data').on('postgres_changes', { event: '*', schema: 'public', table: 'kdf_data' }, p => onRow(p.new && p.new.store ? p.new : null))
        .subscribe(s => onStatus && onStatus(s));
      return () => sb.removeChannel(ch);
    },
  };
}

/* ---------- 상태 ---------- */
const C = App.Cloud = { on: false, ready: false, state: 'off', msg: '', pending: 0, lastAt: '', devId };
let be = null, unsub = null, flushT = null, flushing = false, applying = false, rerenderT = null;
const getQ = () => { try { return JSON.parse(localStorage.getItem(LS_Q) || '[]'); } catch (e) { return []; } };
const setQ = q => { localStorage.setItem(LS_Q, JSON.stringify(q)); C.pending = q.length; paint(); };
function setState(s, msg) { C.state = s; C.msg = msg || ''; paint(); }

/* 사이드바·상단 상태 표시 */
function paint() {
  const L = { off: ['로컬 전용', '#8a94a6'], connecting: ['연결 중…', '#e0a21b'], syncing: ['동기화 중…', '#4865c0'], live: ['실시간 공유 중', '#3faa63'], offline: ['오프라인 · 연결되면 자동 전송', '#e0a21b'], error: ['연결 오류', '#e04f5f'], login: ['클라우드 로그인 필요', '#e04f5f'] };
  const [t, c] = L[C.state] || L.off; const extra = C.pending ? ` · 보낼 변경 ${C.pending}건` : '';
  document.querySelectorAll('[data-cloud-pill]').forEach(el => { el.innerHTML = `<i style="background:${c}"></i>☁ ${t}${extra}`; el.title = C.msg || (C.lastAt ? '마지막 동기화 ' + C.lastAt : ''); el.classList.toggle('live', C.state === 'live'); });
  const box = document.getElementById('cloud-status'); if (box) box.innerHTML = statusHTML();
}
function statusHTML() {
  const cfg = config();
  return `<div class="kv"><div><small>상태</small><b>${App.esc(({ off: '로컬 전용 (클라우드 미연결)', connecting: '연결 중', syncing: '동기화 중', live: '실시간 공유 중 ✅', offline: '오프라인 (연결되면 자동 전송)', error: '연결 오류', login: '클라우드 로그인 필요' })[C.state] || C.state)}</b></div>
    <div><small>보낼 변경</small><b>${C.pending}건</b></div><div><small>마지막 동기화</small><b>${App.esc(C.lastAt || '—')}</b></div><div><small>클라우드 주소</small><b style="font-size:12px;word-break:break-all">${cfg ? App.esc(cfg.url.replace(/^https?:\/\//, '')) : '미설정'}</b></div></div>
    ${C.msg ? `<div class="muted" style="font-size:12px;margin-top:8px;color:#e04f5f">${App.esc(C.msg)}</div>` : ''}`;
}

/* ---------- 내 기기 변경 → 대기열 → 클라우드 ---------- */
App.DB.onChange = (store, id) => {
  if (applying || !SYNC.includes(store) || (store === 'kv' && !KV_SYNC.includes(id))) return;
  const k = store + '|' + id; const q = getQ(); if (!q.includes(k)) { q.push(k); setQ(q); }
  if (C.on) schedule();
};
const schedule = (ms = 600) => { clearTimeout(flushT); flushT = setTimeout(flush, ms); };
async function rowFor(k) {
  const i = k.indexOf('|'); const store = k.slice(0, i), id = k.slice(i + 1);
  const x = await App.DB.local.get(store, id);
  let data = x || null;
  if (x && store === 'kv') { data = x.value; if (id === 'settings') { data = Object.assign({}, data); LOCAL_ONLY.forEach(f => delete data[f]); } }
  return { store, id, data, deleted: !x, updated_by: devId };
}
async function flush() {
  if (!C.on || flushing || !navigator.onLine) { if (!navigator.onLine && C.on) setState('offline'); return; }
  flushing = true;
  try {
    let q = getQ(); if (!q.length) return;
    const prev = C.state; if (q.length > 3) setState('syncing', '');
    while (q.length) {
      /* 사진은 크기가 커서 1건씩, 나머지는 50건씩 묶어서 */
      const batch = q[0].startsWith('photos|') ? [q[0]] : q.filter(k => !k.startsWith('photos|')).slice(0, 50);
      const rows = []; for (const k of batch) rows.push(await rowFor(k));
      await be.upsert(rows);
      q = getQ().filter(k => !batch.includes(k)); setQ(q);
    }
    C.lastAt = App.nowStr ? App.nowStr() : new Date().toLocaleString();
    setState(prev === 'syncing' || prev === 'error' || prev === 'offline' ? 'live' : prev, '');
  } catch (e) {
    console.warn('cloud flush', e); setState(navigator.onLine ? 'error' : 'offline', '전송 실패: ' + e.message + ' (자동 재시도)'); schedule(15000);
  } finally { flushing = false; }
}

/* ---------- 클라우드 변경 → 내 기기 ---------- */
async function applyRow(r) {
  if (!r || !SYNC.includes(r.store)) return false;
  if (getQ().includes(r.store + '|' + r.id)) return false;           // 아직 안 보낸 내 변경이 우선
  applying = true;
  try {
    if (r.store === 'photos') {
      if (r.deleted) { App.DB.photoCache.delete(r.id); await App.DB.local.del('photos', r.id); return true; }
      if (r.data) { await App.DB.local.put('photos', r.data); App.DB.photoCache.set(r.id, r.data); }
      return false;
    }
    if (r.store === 'kv') {
      if (!KV_SYNC.includes(r.id)) return false;
      if (r.id === 'settings') {
        if (r.deleted || !r.data) return false;
        const keep = {}; LOCAL_ONLY.forEach(f => { if (App.data.settings[f] !== undefined) keep[f] = App.data.settings[f]; });
        App.data.settings = Object.assign({}, App.data.settings, r.data, keep);
        App.upgradeItems(App.data.settings);   // 예전 버전 앱이 올린 설정이면 최신 기준으로
        App.ensureHeatCurl(App.data.settings); App.ensureColdCurl(App.data.settings); App.ensureAmbientCurl(App.data.settings);
        await App.DB.local.put('kv', { id: 'settings', value: App.data.settings });
        await App.DB.rejudge();
      } else if (r.deleted) await App.DB.local.del('kv', r.id);
      else await App.DB.local.put('kv', { id: r.id, value: r.data });
    } else {
      const list = App.data[r.store];
      if (r.deleted || !r.data) { App.data[r.store] = list.filter(x => x.id !== r.id); await App.DB.local.del(r.store, r.id); }
      else { if (r.store === 'reports' || r.store === 'formulas') App.fixMachine(r.data); if (r.store === 'reports') App.Insp.applyJudge(r.data); const i = list.findIndex(x => x.id === r.id); if (i >= 0) list[i] = r.data; else list.push(r.data); await App.DB.local.put(r.store, r.data); }
    }
    window.dispatchEvent(new CustomEvent('kdf-remote', { detail: { store: r.store, id: r.id } }));
    return true;
  } finally { applying = false; }
}
/* 다른 기기에서 바뀌면 화면 새로 그림 (입력 중·창이 열려 있으면 기다렸다가) */
function rerender() {
  clearTimeout(rerenderT);
  rerenderT = setTimeout(() => {
    const a = document.activeElement; const typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    const name = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/')[0];
    if (typing || document.querySelector('.modal-bk') || ['inspect', 'formula'].includes(name) || $('#app').classList.contains('hidden')) { C.dirtyView = true; rerender(); return; }
    C.dirtyView = false; App.route();
  }, 800);
}
async function pullAll(first) {
  const since = first ? null : localStorage.getItem(LS_LAST);
  const sinceQ = since ? new Date(new Date(since).getTime() - 10000).toISOString() : null;
  const stamp = await be.now(); let changed = 0; const remote = new Set(); const P = 500;
  for (let from = 0; ; from += P) {
    const rows = await be.pull(sinceQ, from, from + P - 1);
    for (const r of rows) { remote.add(r.store + '|' + r.id); if (await applyRow(r)) changed++; }
    if (rows.length < P) break;
  }
  for (let from = 0; ; from += P) {
    const rows = await be.pullPhotoIds(sinceQ, from, from + P - 1);
    for (const r of rows) { remote.add('photos|' + r.id); if (r.deleted && await applyRow({ store: 'photos', id: r.id, deleted: true })) changed++; }
    if (rows.length < P) break;
  }
  if (first) {   // 처음 연결한 기기: 클라우드에 없는 내 기기 자료는 올림
    const q = getQ(); const add = k => { if (!remote.has(k) && !q.includes(k)) q.push(k); };
    for (const s of DATA) App.data[s].forEach(x => add(s + '|' + x.id));
    (await App.DB.local.keys('photos')).forEach(id => add('photos|' + id));
    for (const id of KV_SYNC) if (await App.DB.local.get('kv', id)) add('kv|' + id);
    setQ(q);
  }
  localStorage.setItem(LS_LAST, stamp);
  return changed;
}
async function connect() {
  setState('syncing', '');
  const first = !localStorage.getItem(LS_LAST) || localStorage.getItem(LS_LAST + '_url') !== config().url;
  const n = await pullAll(first); localStorage.setItem(LS_LAST + '_url', config().url);
  C.on = true; C.lastAt = App.nowStr ? App.nowStr() : new Date().toLocaleString();
  if (unsub) unsub();
  unsub = be.subscribe(async r => { if (!r || r.updated_by === devId) return; if (await applyRow(r)) rerender(); else if (r.store === 'photos' && !r.data) { /* 사진 내용은 필요할 때 받음 */ } },
    s => { if (s === 'SUBSCRIBED') { setState(getQ().length ? 'syncing' : 'live', ''); if (getQ().length) schedule(50); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') setState(navigator.onLine ? 'error' : 'offline', '실시간 연결이 끊겼습니다. 자동으로 다시 연결합니다'); });
  setState('live', ''); if (n) rerender();
  await flush();
}

/* ---------- 공개 함수 ---------- */
/* 앱 시작 시: 이미 로그인된 세션이 있으면 바로 연결 */
C.start = async () => {
  const cfg = config(); paint();
  if (!cfg) { setState('off'); return; }
  try { be = window.KDF_CLOUD_BACKEND ? window.KDF_CLOUD_BACKEND(cfg) : supabaseBackend(cfg); }
  catch (e) { setState('error', e.message); return; }
  C.ready = true;
  try { if (await be.session()) await connect(); else setState('login', '잠금 화면에서 비밀번호를 입력하면 클라우드에 연결됩니다'); }
  catch (e) { console.warn(e); setState(navigator.onLine ? 'error' : 'offline', e.message); }
};
/* 잠금 해제 시: 같은 비밀번호로 클라우드 팀 계정 로그인 (대소문자 변형도 시도) */
C.signIn = async pw => {
  if (!C.ready) return false; if (C.on) return true;
  const t = String(pw || '').trim(); const tries = [...new Set([String(pw || ''), t, t.toUpperCase(), t.toLowerCase()])].filter(Boolean);
  let err = null;
  for (const p of tries) { try { await be.signIn(p); C.pw = p; await connect(); return true; } catch (e) { err = e; if (!/invalid|credential/i.test(e.message)) break; } }
  setState(navigator.onLine ? 'login' : 'offline', '클라우드 로그인 실패: ' + (err ? err.message : ''));
  if (err && !/invalid|credential/i.test(err.message)) { clearTimeout(C.retryT); C.retryT = setTimeout(() => C.signIn(pw), 30000); }   // 네트워크 문제면 30초마다 다시 시도
  return false;
};
C.setPassword = async pw => { if (!C.on) return; await be.setPassword(pw); };
C.syncNow = async () => { if (!C.ready) throw new Error('클라우드가 설정되지 않았습니다'); if (!C.on) { if (await be.session()) return connect(); throw new Error('먼저 잠금 화면에서 로그인하세요'); } await pullAll(false); rerender(); await flush(); };
C.fetchPhoto = async id => {
  if (!C.on || !navigator.onLine) return null;
  try { const p = await be.photo(id); if (p) { applying = true; try { await App.DB.local.put('photos', p); } finally { applying = false; } } return p; } catch (e) { console.warn('photo', e); return null; }
};
C.saveConfig = async (url, key) => {
  if (url && key) localStorage.setItem(LS_CFG, JSON.stringify({ url: url.trim().replace(/\/+$/, ''), key: key.trim() })); else localStorage.removeItem(LS_CFG);
  location.reload();
};
C.config = config;
C.statusHTML = statusHTML;
C.paint = paint;
window.addEventListener('online', () => { if (C.ready) { if (C.on) { setState('live'); schedule(100); C.syncNow().catch(() => {}); } else C.start(); } });
window.addEventListener('offline', () => { if (C.on) setState('offline'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && C.on) C.syncNow().catch(() => {}); });
})();
