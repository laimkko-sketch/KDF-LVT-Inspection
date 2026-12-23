/* ============================================================
   경량 SVG 차트 라이브러리 (외부 의존성 없음, 인쇄 품질 유지)
   각 함수는 (opts, width) → SVG 문자열. Charts.mount 로 반응형 렌더링.
   ============================================================ */
(function () {
'use strict';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PAL = ['#4865c0', '#f08a4b', '#4fb36b', '#7c5cd6', '#f6c945', '#2bb3c0', '#e04f5f', '#8a96a8', '#c25ba5', '#5a8f29'];
const AX = '#9aa6b8', GRID = '#edf0f5', TXT = '#55637a';
function nice(min, max, count = 5) {
  if (!isFinite(min) || !isFinite(max)) { min = 0; max = 1; }
  if (min === max) { const d = Math.abs(min) * 0.1 || 1; min -= d; max += d; }
  const span = max - min, step0 = span / count, mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= count) || mag * 10;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = []; for (let v = lo; v <= hi + step * 1e-9; v += step) ticks.push(+v.toFixed(10));
  return { lo, hi, ticks, step };
}
const dfmt = (v, step) => { const d = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step)) + (String(step).includes('25') ? 1 : 0)); return (+v).toFixed(d); };
const lin = (d0, d1, r0, r1) => v => r0 + (v - d0) / (d1 - d0 || 1) * (r1 - r0);
const fs = w => w < 480 ? 10.5 : 11.5;

function frame(W, H, m, y, yTicks, opt = {}) {
  let s = '';
  yTicks.forEach(t => { const yy = y(t); s += `<line x1="${m.l}" x2="${W - m.r}" y1="${yy}" y2="${yy}" stroke="${GRID}"/>
    <text x="${m.l - 6}" y="${yy + 3.5}" text-anchor="end" font-size="${fs(W)}" fill="${TXT}">${opt.yfmt ? opt.yfmt(t) : t}</text>`; });
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="${AX}"/>`;
  return s;
}
function xLabels(W, H, m, labels, x, every) {
  const n = labels.length; const max = Math.max(2, Math.floor((W - m.l - m.r) / (W < 480 ? 46 : 62)));
  const step = every || Math.max(1, Math.ceil(n / max));
  return labels.map((l, i) => (i % step === 0 || i === n - 1 && n < 30) ? `<text x="${x(i)}" y="${H - m.b + 15}" text-anchor="middle" font-size="${fs(W) - .5}" fill="${TXT}">${esc(l)}</text>` : '').join('');
}
const wrap = (W, H, inner) => `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
const noData = (W, H, msg = '데이터가 부족합니다') => wrap(W, H, `<rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#f7f9fc"/><text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="13" fill="#8a96a8">${msg}</text>`);

/* ── 관리도 ── */
function control(o, W) {
  const H = o.height || 260; const m = { l: 52, r: 64, t: 14, b: 26 };
  const ys = o.pts.map(p => p.y).filter(v => v != null && isFinite(v));
  if (ys.length < 2) return noData(W, H);
  const lines = [o.ucl, o.lcl, o.cl, ...(o.extra || []).map(e => e.y)].filter(v => v != null && isFinite(v));
  const sc = nice(Math.min(...ys, ...lines), Math.max(...ys, ...lines), 5);
  const y = lin(sc.lo, sc.hi, H - m.b, m.t), n = o.pts.length;
  const x = i => m.l + (n === 1 ? (W - m.l - m.r) / 2 : i * (W - m.l - m.r) / (n - 1));
  let s = frame(W, H, m, y, sc.ticks, { yfmt: t => dfmt(t, sc.step) });
  // σ 영역
  if (o.sigma > 0 && o.cl != null) {
    [[2, 3, '#fdecee'], [1, 2, '#fff7e6']].forEach(([a, b, c]) => {
      [1, -1].forEach(sg => { const y1 = y(o.cl + sg * a * o.sigma), y2 = y(o.cl + sg * b * o.sigma); const top = Math.max(m.t, Math.min(y1, y2)), bot = Math.min(H - m.b, Math.max(y1, y2)); if (bot > top) s += `<rect x="${m.l}" y="${top}" width="${W - m.l - m.r}" height="${bot - top}" fill="${c}" opacity=".7"/>`; });
    });
  }
  const hl = (v, label, col, dash) => v == null || !isFinite(v) ? '' : `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${col}" stroke-width="1.4" ${dash ? `stroke-dasharray="${dash}"` : ''}/>
    <text x="${W - m.r + 5}" y="${y(v) + 3.5}" font-size="${fs(W) - .5}" font-weight="700" fill="${col}">${label}</text><text x="${W - m.r + 5}" y="${y(v) + 15}" font-size="${fs(W) - 1.5}" fill="${col}">${(+v).toFixed(o.dec ?? 3)}</text>`;
  s += hl(o.ucl, 'UCL', '#e04f5f', '6 4') + hl(o.lcl, 'LCL', '#e04f5f', '6 4') + hl(o.cl, 'CL', '#2f9d5a');
  (o.extra || []).forEach(e => { s += hl(e.y, e.label, e.color || '#7c5cd6', '2 3'); });
  // 선 + 점
  let path = ''; o.pts.forEach((p, i) => { if (p.y == null) return; path += (path ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(p.y).toFixed(1); });
  s += `<path class="ln" pathLength="1" d="${path}" fill="none" stroke="${o.color || '#4865c0'}" stroke-width="1.8" stroke-linejoin="round"/>`;
  o.pts.forEach((p, i) => {
    if (p.y == null) return; const bad = p.flags && p.flags.length;
    s += `<circle style="--k:${i}" cx="${x(i)}" cy="${y(p.y)}" r="${bad ? 4.6 : 3.2}" fill="${bad ? '#e04f5f' : '#fff'}" stroke="${bad ? '#e04f5f' : (o.color || '#4865c0')}" stroke-width="1.8" data-tip="${esc((p.label || '#' + (i + 1)) + '\n값: ' + (+p.y).toFixed(o.dec ?? 3) + (bad ? '\n⚠ ' + p.flags.map(f => window.SPC.RULE_TXT[f]).join(', ') : '') + (p.tip ? '\n' + p.tip : ''))}"/>`;
  });
  s += xLabels(W, H, m, o.pts.map(p => p.short || ''), x);
  return wrap(W, H, s);
}

/* ── 히스토그램 + 정규분포 곡선 + 규격선 ── */
function histogram(o, W) {
  const H = o.height || 270; const m = { l: 40, r: 16, t: 26, b: 28 };
  const v = o.values.filter(x => x != null && isFinite(x));
  if (v.length < 3) return noData(W, H);
  const mn = Math.min(...v), mx = Math.max(...v);
  const specs = [o.lsl, o.usl, o.target, o.warn, o.warnLo].filter(x => x != null && isFinite(x));
  const lo0 = Math.min(mn, ...specs), hi0 = Math.max(mx, ...specs), pad = (hi0 - lo0) * 0.08 || Math.abs(hi0) * .05 || 1;
  const lo = lo0 - pad, hi = hi0 + pad;
  const k = o.bins || Math.max(5, Math.min(24, Math.round(Math.sqrt(v.length) * 1.3)));
  const bw = (mx - mn) / k || pad / 2, b0 = mn;
  const counts = new Array(k).fill(0); v.forEach(x => { counts[Math.min(k - 1, Math.floor((x - b0) / bw))]++; });
  const x = lin(lo, hi, m.l, W - m.r);
  const maxC = Math.max(...counts);
  const pdf = (z, sd) => Math.exp(-0.5 * z * z) / (sd * Math.sqrt(2 * Math.PI));
  const sd = o.sd, mean = o.mean;
  const curveMax = sd > 0 ? v.length * bw * pdf(0, sd) : 0;
  const yMax = Math.max(maxC, curveMax) * 1.12;
  const sc = nice(0, yMax, 4); const y = lin(0, sc.hi, H - m.b, m.t);
  let s = frame(W, H, m, y, sc.ticks);
  counts.forEach((c, i) => { const x0 = x(b0 + i * bw), x1 = x(b0 + (i + 1) * bw);
    s += `<rect class="bv" style="--k:${i}" x="${x0 + .8}" y="${y(c)}" width="${Math.max(1, x1 - x0 - 1.6)}" height="${H - m.b - y(c)}" rx="2" fill="${o.color || '#4865c0'}" opacity=".78" data-tip="${(b0 + i * bw).toFixed(4)} ~ ${(b0 + (i + 1) * bw).toFixed(4)}\n빈도: ${c}"/>`; });
  const curve = (sdv, col, dash) => { if (!(sdv > 0)) return ''; let p = ''; for (let i = 0; i <= 80; i++) { const xv = lo + (hi - lo) * i / 80; const yy = v.length * bw * pdf((xv - mean) / sdv, sdv); p += (i ? 'L' : 'M') + x(xv).toFixed(1) + ',' + y(yy).toFixed(1); } return `<path ${dash ? 'class="fade"' : 'class="ln" pathLength="1"'} d="${p}" fill="none" stroke="${col}" stroke-width="2" ${dash ? 'stroke-dasharray="5 4"' : ''}/>`; };
  s += curve(o.sd, '#f08a4b') + (o.sdWithin ? curve(o.sdWithin, '#7c5cd6', true) : '');
  const vl = (val, lab, col) => val == null || !isFinite(val) ? '' : `<line x1="${x(val)}" x2="${x(val)}" y1="${m.t - 4}" y2="${H - m.b}" stroke="${col}" stroke-width="2" ${lab === 'Target' ? 'stroke-dasharray="4 3"' : ''}/><text x="${x(val)}" y="${m.t - 8}" text-anchor="middle" font-size="${fs(W)}" font-weight="800" fill="${col}">${lab}</text>`;
  s += vl(o.warn, '주의', '#e0a21b') + vl(o.warnLo, '주의', '#e0a21b') + vl(o.lsl, 'LSL', '#e04f5f') + vl(o.usl, 'USL', '#e04f5f') + vl(o.target, 'Target', '#2f9d5a');
  const sx = nice(lo, hi, W < 480 ? 4 : 7); sx.ticks.filter(t => t >= lo && t <= hi).forEach(t => { s += `<text x="${x(t)}" y="${H - m.b + 15}" text-anchor="middle" font-size="${fs(W) - .5}" fill="${TXT}">${dfmt(t, sx.step)}</text>`; });
  return wrap(W, H, s);
}

/* ── 세로 막대 ── */
function bars(o, W) {
  const H = o.height || 240; const m = { l: 44, r: 14, t: 18, b: o.rot ? 54 : 28 };
  if (!o.values.length) return noData(W, H);
  const mx = Math.max(...o.values, ...(o.refs || []).map(r => r.y), 0), mn = Math.min(0, ...o.values);
  const sc = nice(mn, mx * 1.08, 4); const y = lin(sc.lo, sc.hi, H - m.b, m.t);
  const n = o.values.length, bwid = (W - m.l - m.r) / n; const x = i => m.l + bwid * (i + .5);
  let s = frame(W, H, m, y, sc.ticks, { yfmt: o.yfmt });
  o.values.forEach((v, i) => { const c = o.colors ? (typeof o.colors === 'function' ? o.colors(v, i) : o.colors[i]) : (o.color || PAL[0]);
    const bw = Math.min(46, bwid * .64); s += `<rect class="bv" style="--k:${i}" x="${x(i) - bw / 2}" y="${Math.min(y(v), y(0))}" width="${bw}" height="${Math.abs(y(0) - y(v))}" rx="4" fill="${c}" data-tip="${esc(o.labels[i] + '\n' + (o.fmt ? o.fmt(v) : v))}"/>`;
    if (o.showVal !== false && n <= 16) s += `<text x="${x(i)}" y="${Math.min(y(v), y(0)) - 4}" text-anchor="middle" font-size="${fs(W) - 1}" font-weight="700" fill="${TXT}">${o.fmt ? o.fmt(v) : v}</text>`; });
  (o.refs || []).forEach(r => { s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(r.y)}" y2="${y(r.y)}" stroke="${r.color}" stroke-dasharray="5 4" stroke-width="1.4"/><text x="${W - m.r}" y="${y(r.y) - 4}" text-anchor="end" font-size="${fs(W) - 1}" font-weight="700" fill="${r.color}">${r.label}</text>`; });
  if (o.rot) o.labels.forEach((l, i) => { s += `<text transform="translate(${x(i)},${H - m.b + 10}) rotate(-35)" text-anchor="end" font-size="${fs(W) - 1}" fill="${TXT}">${esc(l)}</text>`; });
  else s += xLabels(W, H, m, o.labels, x);
  return wrap(W, H, s);
}

/* ── 가로 막대 (항목별 Cpk 등) ── */
function hbars(o, W) {
  const rowH = 26, m = { l: Math.min(150, W * .34), r: 46, t: 22, b: 10 }; const H = m.t + m.b + rowH * Math.max(1, o.values.length);
  if (!o.values.length) return noData(W, 160);
  const vals = o.values.map(v => v == null || !isFinite(v) ? 0 : v);
  const mx = Math.max(...vals, ...(o.refs || []).map(r => r.x)) * 1.1 || 1;
  const x = lin(0, mx, m.l, W - m.r);
  let s = '';
  (o.refs || []).forEach(r => { s += `<line x1="${x(r.x)}" x2="${x(r.x)}" y1="${m.t - 6}" y2="${H - m.b}" stroke="${r.color}" stroke-dasharray="4 4" stroke-width="1.3"/><text x="${x(r.x)}" y="${m.t - 9}" text-anchor="middle" font-size="${fs(W) - 1.5}" font-weight="700" fill="${r.color}">${r.label}</text>`; });
  o.values.forEach((v, i) => { const yy = m.t + i * rowH; const c = typeof o.colors === 'function' ? o.colors(v, i) : PAL[0];
    s += `<text x="${m.l - 8}" y="${yy + rowH / 2 + 4}" text-anchor="end" font-size="${fs(W)}" fill="#1d2a3d" font-weight="600">${esc(o.labels[i])}</text>
      <rect x="${m.l}" y="${yy + 5}" width="${W - m.l - m.r}" height="${rowH - 10}" rx="5" fill="#f2f4f8"/>
      ${v == null || !isFinite(v) ? `<text x="${m.l + 6}" y="${yy + rowH / 2 + 4}" font-size="${fs(W) - 1}" fill="#a0abbb">데이터 없음</text>` :
      `<rect class="bh" style="--k:${i}" x="${m.l}" y="${yy + 5}" width="${Math.max(2, x(Math.max(0, v)) - m.l)}" height="${rowH - 10}" rx="5" fill="${c}" data-tip="${esc(o.labels[i] + '\n' + (o.fmt ? o.fmt(v) : v) + (o.tips ? '\n' + o.tips[i] : ''))}"/>
       <text x="${x(Math.max(0, v)) + 5}" y="${yy + rowH / 2 + 4}" font-size="${fs(W) - .5}" font-weight="800" fill="#1d2a3d">${o.fmt ? o.fmt(v) : v}</text>`}`; });
  return wrap(W, H, s);
}

/* ── 막대 + 선 (이중축) ── */
function combo(o, W) {
  const H = o.height || 250; const m = { l: 40, r: 44, t: 18, b: 28 };
  const n = o.labels.length; if (!n) return noData(W, H);
  const sb = nice(0, Math.max(1, ...o.bars) * 1.1, 4); const yb = lin(0, sb.hi, H - m.b, m.t);
  const yl = lin(o.lineMin ?? 0, o.lineMax ?? 100, H - m.b, m.t);
  const bwid = (W - m.l - m.r) / n, x = i => m.l + bwid * (i + .5);
  let s = frame(W, H, m, yb, sb.ticks);
  [0, 25, 50, 75, 100].map(p => (o.lineMin ?? 0) + ((o.lineMax ?? 100) - (o.lineMin ?? 0)) * p / 100).forEach(t => { s += `<text x="${W - m.r + 6}" y="${yl(t) + 3.5}" font-size="${fs(W) - 1}" fill="#f08a4b">${o.lfmt ? o.lfmt(t) : t}</text>`; });
  o.bars.forEach((v, i) => { const bw = Math.min(40, bwid * .58); s += `<rect class="bv" style="--k:${i}" x="${x(i) - bw / 2}" y="${yb(v)}" width="${bw}" height="${H - m.b - yb(v)}" rx="4" fill="${o.barColor || '#4865c0'}" opacity=".85" data-tip="${esc(o.labels[i] + '\n' + o.barLabel + ': ' + v)}"/>`; });
  let p = ''; o.line.forEach((v, i) => { if (v == null) return; p += (p ? 'L' : 'M') + x(i) + ',' + yl(v); });
  s += `<path class="ln" pathLength="1" d="${p}" fill="none" stroke="#f08a4b" stroke-width="2.4"/>`;
  o.line.forEach((v, i) => { if (v == null) return; s += `<circle style="--k:${i}" cx="${x(i)}" cy="${yl(v)}" r="4" fill="#fff" stroke="#f08a4b" stroke-width="2.2" data-tip="${esc(o.labels[i] + '\n' + o.lineLabel + ': ' + (o.lfmt ? o.lfmt(v) : v))}"/>`; });
  s += xLabels(W, H, m, o.labels, x);
  return wrap(W, H, s);
}

/* ── 도넛 ── */
function donut(o, W) {
  const H = o.height || 220; const tot = o.parts.reduce((a, p) => a + p.value, 0);
  if (!tot) return noData(W, H);
  const cx = Math.min(W / 2, H / 2 + 10), cy = H / 2, R = H / 2 - 12, r = R * .62; let a0 = -Math.PI / 2, s = '<g class="dn">';
  o.parts.forEach((p, i) => { if (!p.value) return; const a1 = a0 + p.value / tot * Math.PI * 2; const big = a1 - a0 > Math.PI ? 1 : 0;
    const P = (a, rr) => `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
    const d = p.value === tot ? `M${cx - R},${cy}A${R},${R} 0 1 1 ${cx + R},${cy}A${R},${R} 0 1 1 ${cx - R},${cy}M${cx - r},${cy}A${r},${r} 0 1 0 ${cx + r},${cy}A${r},${r} 0 1 0 ${cx - r},${cy}Z`
      : `M${P(a0, R)}A${R},${R} 0 ${big} 1 ${P(a1, R)}L${P(a1, r)}A${r},${r} 0 ${big} 0 ${P(a0, r)}Z`;
    s += `<path d="${d}" fill="${p.color || PAL[i % PAL.length]}" fill-rule="evenodd" data-tip="${esc(p.label + '\n' + p.value + ' (' + (p.value / tot * 100).toFixed(1) + '%)')}"/>`; a0 = a1; });
  s += '</g>'; s += `<text class="fade" x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="22" font-weight="850" fill="#0f1c2e">${o.center ?? tot}</text><text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11" fill="${TXT}">${o.centerLabel || '합계'}</text>`;
  const lx = cx + R + 22; if (lx < W - 60) o.parts.forEach((p, i) => { const yy = cy - o.parts.length * 11 + i * 22 + 8;
    s += `<rect x="${lx}" y="${yy - 9}" width="11" height="11" rx="3" fill="${p.color || PAL[i % PAL.length]}"/><text x="${lx + 17}" y="${yy}" font-size="12" fill="#1d2a3d">${esc(p.label)} <tspan font-weight="800">${p.value}</tspan> <tspan fill="${TXT}">(${(p.value / tot * 100).toFixed(0)}%)</tspan></text>`; });
  return wrap(W, H, s);
}

/* ── 상자그림 (그룹별 분포) ── */
function box(o, W) {
  const H = o.height || 260; const m = { l: 50, r: 14, t: 16, b: 30 };
  const gs = o.groups.filter(g => g.values.length);
  if (!gs.length) return noData(W, H);
  const all = gs.flatMap(g => g.values).concat([o.lsl, o.usl, o.warn, o.warnLo].filter(v => v != null && isFinite(v)));
  const sc = nice(Math.min(...all), Math.max(...all), 5); const y = lin(sc.lo, sc.hi, H - m.b, m.t);
  const bwid = (W - m.l - m.r) / gs.length, x = i => m.l + bwid * (i + .5);
  let s = frame(W, H, m, y, sc.ticks, { yfmt: t => dfmt(t, sc.step) });
  [['LSL', o.lsl], ['USL', o.usl], ['주의', o.warn, '#e0a21b'], ['주의', o.warnLo, '#e0a21b']].forEach(([l, v, col = '#e04f5f']) => { if (v != null && isFinite(v)) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${col}" stroke-dasharray="5 4"/><text x="${W - m.r}" y="${y(v) - 4}" text-anchor="end" font-size="${fs(W) - 1}" font-weight="700" fill="${col}">${l}</text>`; });
  gs.forEach((g, i) => { const v = [...g.values].sort((a, b) => a - b); const q = p => window.SPC.quant(v, p);
    const q1 = q(.25), q2 = q(.5), q3 = q(.75), iqr = q3 - q1, lo = v.find(t => t >= q1 - 1.5 * iqr), hi = [...v].reverse().find(t => t <= q3 + 1.5 * iqr);
    const bw = Math.min(54, bwid * .5), c = PAL[i % PAL.length], cx = x(i), mean = window.SPC.mean(v);
    s += `<line x1="${cx}" x2="${cx}" y1="${y(hi)}" y2="${y(q3)}" stroke="${c}" stroke-width="1.5"/><line x1="${cx}" x2="${cx}" y1="${y(q1)}" y2="${y(lo)}" stroke="${c}" stroke-width="1.5"/>
      <line x1="${cx - bw / 4}" x2="${cx + bw / 4}" y1="${y(hi)}" y2="${y(hi)}" stroke="${c}" stroke-width="1.5"/><line x1="${cx - bw / 4}" x2="${cx + bw / 4}" y1="${y(lo)}" y2="${y(lo)}" stroke="${c}" stroke-width="1.5"/>
      <rect x="${cx - bw / 2}" y="${y(q3)}" width="${bw}" height="${Math.max(1, y(q1) - y(q3))}" rx="4" fill="${c}" fill-opacity=".18" stroke="${c}" stroke-width="1.6" data-tip="${esc(g.label + `\nn=${v.length}\n평균 ${mean.toFixed(4)}\nQ1 ${q1.toFixed(4)} · 중앙 ${q2.toFixed(4)} · Q3 ${q3.toFixed(4)}\nmin ${v[0]} · max ${v[v.length - 1]}`)}"/>
      <line x1="${cx - bw / 2}" x2="${cx + bw / 2}" y1="${y(q2)}" y2="${y(q2)}" stroke="${c}" stroke-width="2.4"/>
      <path d="M${cx - 4},${y(mean)}l4,-4l4,4l-4,4z" fill="${c}"/>`;
    v.filter(t => t < lo || t > hi).forEach(t => { s += `<circle cx="${cx}" cy="${y(t)}" r="3" fill="none" stroke="#e04f5f" stroke-width="1.4" data-tip="이상치 ${t}"/>`; });
  });
  s += xLabels(W, H, m, gs.map(g => g.label), x, 1);
  return wrap(W, H, s);
}

/* ── 산점도 + 회귀선 ── */
function scatter(o, W) {
  const H = o.height || 280; const m = { l: 52, r: 16, t: 16, b: 38 };
  if (o.pts.length < 3) return noData(W, H, '두 항목이 함께 측정된 데이터가 3개 이상 필요합니다');
  const xs = o.pts.map(p => p.x), ys = o.pts.map(p => p.y);
  const sx = nice(Math.min(...xs), Math.max(...xs), W < 480 ? 4 : 6), sy = nice(Math.min(...ys), Math.max(...ys), 5);
  const x = lin(sx.lo, sx.hi, m.l, W - m.r), y = lin(sy.lo, sy.hi, H - m.b, m.t);
  let s = frame(W, H, m, y, sy.ticks, { yfmt: t => dfmt(t, sy.step) });
  sx.ticks.forEach(t => { s += `<line x1="${x(t)}" x2="${x(t)}" y1="${m.t}" y2="${H - m.b}" stroke="${GRID}"/><text x="${x(t)}" y="${H - m.b + 15}" text-anchor="middle" font-size="${fs(W) - .5}" fill="${TXT}">${dfmt(t, sx.step)}</text>`; });
  o.pts.forEach(p => { s += `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="4" fill="#4865c0" fill-opacity=".55" stroke="#4865c0" data-tip="${esc((p.tip || '') + `\nX ${p.x} · Y ${p.y}`)}"/>`; });
  if (o.fit) { const a = sx.lo, b = sx.hi; s += `<line x1="${x(a)}" y1="${y(o.fit.a + o.fit.b * a)}" x2="${x(b)}" y2="${y(o.fit.a + o.fit.b * b)}" stroke="#f08a4b" stroke-width="2.2" clip-path="inset(0)"/>`; }
  s += `<text x="${(m.l + W - m.r) / 2}" y="${H - 4}" text-anchor="middle" font-size="${fs(W)}" font-weight="700" fill="${TXT}">${esc(o.xLabel || 'X')}</text>
    <text transform="translate(12,${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle" font-size="${fs(W)}" font-weight="700" fill="${TXT}">${esc(o.yLabel || 'Y')}</text>`;
  return wrap(W, H, `<defs><clipPath id="scc"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs>` + s.replace('clip-path="inset(0)"', 'clip-path="url(#scc)"'));
}

/* ── 정규확률도 (Q-Q) ── */
function qq(o, W) {
  const v = o.values.filter(x => x != null && isFinite(x)).sort((a, b) => a - b); const n = v.length;
  if (n < 5) return noData(W, o.height || 260);
  const pts = v.map((val, i) => ({ x: window.SPC.invPhi((i + 1 - .375) / (n + .25)), y: val, tip: `${i + 1}번째` }));
  const fit = window.SPC.pearson(pts.map(p => p.x), pts.map(p => p.y));
  return scatter({ pts, fit, xLabel: '이론 정규 분위수 (z)', yLabel: '측정값', height: o.height || 260 }, W);
}

/* ── 파레토 ── */
function pareto(o, W) {
  const H = o.height || 250; const m = { l: 40, r: 44, t: 18, b: 50 };
  const idx = o.values.map((v, i) => i).filter(i => o.values[i] > 0).sort((a, b) => o.values[b] - o.values[a]);
  if (!idx.length) return noData(W, H, '불량 데이터가 없습니다 👍');
  const vals = idx.map(i => o.values[i]), labs = idx.map(i => o.labels[i]); const tot = vals.reduce((a, b) => a + b, 0);
  const sb = nice(0, Math.max(...vals) * 1.1, 4), yb = lin(0, sb.hi, H - m.b, m.t), yl = lin(0, 100, H - m.b, m.t);
  const bwid = (W - m.l - m.r) / vals.length, x = i => m.l + bwid * (i + .5);
  let s = frame(W, H, m, yb, sb.ticks);
  [0, 50, 80, 100].forEach(t => { s += `<text x="${W - m.r + 6}" y="${yl(t) + 3.5}" font-size="${fs(W) - 1}" fill="#f08a4b">${t}%</text>`; });
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${yl(80)}" y2="${yl(80)}" stroke="#f08a4b" stroke-dasharray="3 4" opacity=".7"/>`;
  let cum = 0, p = '';
  vals.forEach((v, i) => { cum += v; const bw = Math.min(46, bwid * .62);
    s += `<rect class="bv" style="--k:${i}" x="${x(i) - bw / 2}" y="${yb(v)}" width="${bw}" height="${H - m.b - yb(v)}" rx="4" fill="${PAL[6]}" opacity="${1 - i * .06}" data-tip="${esc(labs[i] + '\n' + v + '건 · 누적 ' + (cum / tot * 100).toFixed(1) + '%')}"/>
      <text transform="translate(${x(i)},${H - m.b + 10}) rotate(-30)" text-anchor="end" font-size="${fs(W) - 1.5}" fill="${TXT}">${esc(labs[i])}</text>`;
    p += (i ? 'L' : 'M') + x(i) + ',' + yl(cum / tot * 100); });
  s += `<path class="ln" pathLength="1" d="${p}" fill="none" stroke="#f08a4b" stroke-width="2.2"/>`;
  cum = 0; vals.forEach((v, i) => { cum += v; s += `<circle cx="${x(i)}" cy="${yl(cum / tot * 100)}" r="3.5" fill="#fff" stroke="#f08a4b" stroke-width="2"/>`; });
  return wrap(W, H, s);
}

/* ── 히트맵 ── */
function heatmap(o, W) {
  const m = { l: Math.min(150, W * .3), r: 8, t: 26, b: 8 }; const rh = 26; const H = m.t + m.b + rh * o.rows.length;
  if (!o.rows.length || !o.cols.length) return noData(W, 160);
  const cw = (W - m.l - m.r) / o.cols.length; let s = '';
  o.cols.forEach((c, j) => { if (o.cols.length < 14 || j % 2 === 0) s += `<text x="${m.l + cw * (j + .5)}" y="${m.t - 9}" text-anchor="middle" font-size="${fs(W) - 1.5}" fill="${TXT}">${esc(c)}</text>`; });
  o.rows.forEach((r, i) => { const yy = m.t + i * rh; s += `<text x="${m.l - 8}" y="${yy + rh / 2 + 4}" text-anchor="end" font-size="${fs(W) - .5}" fill="#1d2a3d" font-weight="600">${esc(r)}</text>`;
    o.cols.forEach((c, j) => { const cell = o.cells[i][j]; const col = cell && cell.v != null ? o.color(cell.v) : '#f3f5f8';
      s += `<rect class="fade" x="${m.l + cw * j + 1.5}" y="${yy + 1.5}" width="${cw - 3}" height="${rh - 3}" rx="4" fill="${col}" ${cell ? `data-tip="${esc(r + ' · ' + c + '\n' + cell.t)}"` : ''}/>`;
      if (cell && cell.v != null && cw > 38) s += `<text x="${m.l + cw * (j + .5)}" y="${yy + rh / 2 + 4}" text-anchor="middle" font-size="${fs(W) - 2}" font-weight="700" fill="${o.textColor ? o.textColor(cell.v) : '#fff'}" pointer-events="none">${cell.s ?? ''}</text>`; }); });
  return wrap(W, H, s);
}

/* ── 스파크라인 ── */
function spark(o, W) {
  const H = 30, v = o.values; if (v.length < 2) return wrap(W, H, '');
  const mn = Math.min(...v), mx = Math.max(...v), x = i => i * (W - 4) / (v.length - 1) + 2, y = lin(mn, mx === mn ? mn + 1 : mx, H - 3, 3);
  const p = v.map((t, i) => (i ? 'L' : 'M') + x(i) + ',' + y(t)).join('');
  return wrap(W, H, `<path d="${p}L${x(v.length - 1)},${H}L2,${H}Z" fill="${o.color || '#4865c0'}" opacity=".12"/><path d="${p}" fill="none" stroke="${o.color || '#4865c0'}" stroke-width="2"/>`);
}

/* 반응형 마운트 — 컨테이너 폭에 맞춰 다시 그림 */
const observers = new Set();
function mount(el, fn, opts, anim = true) {
  if (!el) return; el._w = 0;   // 같은 칸에 다른 항목을 그릴 때도 반드시 새로 그림
  const draw = () => { const w = Math.max(260, Math.round(el.clientWidth || 600)); if (el._w === w) return; el._w = w; el.innerHTML = fn(opts, w); };
  el.classList.add('chart'); if (anim) el.classList.add('anim'); draw();
  clearTimeout(el._at); el._at = setTimeout(() => el.classList.remove('anim'), 2600);
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => draw()); ro.observe(el); observers.add(ro); }
}
function legend(items) { return `<div class="legend">${items.map(([c, l, dash]) => `<span><i style="background:${dash ? 'transparent;border-top:2px dashed ' + c + ';height:0;border-radius:0;vertical-align:3px' : c}"></i>${l}</span>`).join('')}</div>`; }
/* 인쇄용: 고정 폭 SVG 문자열 */
const render = (fn, opts, w = 700) => `<div class="chart">${fn(opts, w)}</div>`;
window.Charts = { PAL, control, histogram, bars, hbars, combo, donut, box, scatter, qq, pareto, heatmap, spark, mount, legend, render, disconnectAll() { observers.forEach(o => o.disconnect()); observers.clear(); } };
})();
