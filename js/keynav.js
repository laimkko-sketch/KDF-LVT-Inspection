/* KDF LVT Inspection — 엑셀식 칸 이동
   Enter = 아래 칸(세로·열), Tab = 옆 칸(가로·행), Shift를 함께 누르면 반대 방향.
   입력창에서는 Ctrl+Enter(맥은 ⌘+Enter) = 「입력 완료」 버튼 (data-enter)
   화면에 보이는 위치로 다음 칸을 찾으므로 행·시료가 늘어나도 따로 등록할 필요가 없다 */
(function () {
'use strict';
const App = window.App;
const GRID = 'table, .heat-list, .fgrid';
const CELL = 'input:not([type=file]):not([type=hidden]):not([data-pub]), select, textarea, button[data-heat]';
const cellsOf = g => [...g.querySelectorAll(CELL)].filter(e => !e.disabled && !e.readOnly && e.getClientRects().length);
const rootOf = e => e.closest('.modal, #view');
let last = null;   // 넓은 칸을 지나도 처음 열을 유지하기 위한 기준 { el, x }

function go(el, x) {
  last = x == null ? null : { el, x };
  el.focus();
  if (el.matches('input')) el.select();   // 엑셀처럼 바로 덮어쓰기
  const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (top !== el && !el.contains(top)) el.scrollIntoView({ block: 'center', inline: 'center' });   // 고정 머리글·하단 바에 가린 경우
}
/* 세로 이동: 같은 열의 다음 칸 → 열 끝이면 다음 열 맨 위 → 표 끝이면 다음 입력 묶음 → 창의 기본 버튼 */
function vertical(cur, dir) {
  const g = cur.closest(GRID), root = rootOf(cur); if (!g || !root) return;
  const box = e => { const r = e.getBoundingClientRect(); return { e, l: r.left, r: r.right, t: r.top, b: r.bottom, x: r.left + r.width / 2 }; };
  const c = box(cur), all = cellsOf(g).filter(e => e !== cur).map(box);
  const x = last && last.el === cur && last.x >= c.l && last.x <= c.r ? last.x : c.x;
  const col = px => all.filter(o => o.l <= px && o.r >= px).sort((a, b) => dir * (a.t - b.t));
  const next = col(x).find(o => dir > 0 ? o.t >= c.b - 4 : o.b <= c.t + 4);
  if (next) { go(next.e, x); return; }
  const side = all.filter(o => dir > 0 ? o.l > x : o.r < x).sort((a, b) => dir > 0 ? a.l - b.l : b.r - a.r)[0];
  if (side) { go(col(side.x)[0].e, side.x); return; }
  const grids = [...root.querySelectorAll(GRID)].filter(o => o === g || cellsOf(o).length), to = grids[grids.indexOf(g) + dir];
  if (to) { const l = cellsOf(to), e = dir > 0 ? l[0] : l[l.length - 1]; go(e, box(e).x); return; }
  const ok = dir > 0 && root.querySelector('.modal-f .btn.pri'); if (ok) go(ok);
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  if (e.repeat) { e.preventDefault(); return; }   // 길게 누를 때 창이 다시 열리지 않도록
  const w = [...document.querySelectorAll('.modal-bk')].pop(), ok = w && w.querySelector('[data-enter]');
  if (ok) { e.preventDefault(); w.dispatchEvent(new CustomEvent('keydone')); ok.click(); }
});
document.addEventListener('keydown', e => {
  const el = e.target;
  if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.altKey || e.metaKey) return;   // 한글 조합 중 Enter는 글자 확정용
  if ((e.key !== 'Enter' && e.key !== 'Tab') || !el.matches || !el.matches(CELL)) return;
  const g = el.closest(GRID); if (!g || !rootOf(el)) return;
  if (e.key === 'Enter') {
    if (el.tagName === 'TEXTAREA' || (el.tagName === 'BUTTON' && !e.shiftKey)) return;   // 줄바꿈 / 전·후 입력창 열기
    e.preventDefault(); vertical(el, e.shiftKey ? -1 : 1);
  } else if (!g.matches('.fgrid')) {   // 표 안에서는 비우기·삭제 버튼을 건너뛰고 옆 칸으로
    const l = cellsOf(g), n = l[l.indexOf(el) + (e.shiftKey ? -1 : 1)]; if (n) { e.preventDefault(); go(n); }
  }
});
App.keyNav = { down: el => vertical(el, 1) };
})();
