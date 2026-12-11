/* ============================================================
   SPC / 통계 엔진 — 공정능력(Cp, Cpk, Pp, Ppk, Cpm), 관리도(X̄-R, X̄-S, I-MR, p),
   관리도 이상 규칙(Western Electric / Nelson), 정규성 지표
   ============================================================ */
(function () {
'use strict';
// 관리도 상수 (n = 2..10)
const C = {
  A2: [0, 0, 1.880, 1.023, 0.729, 0.577, 0.483, 0.419, 0.373, 0.337, 0.308],
  D3: [0, 0, 0, 0, 0, 0, 0, 0.076, 0.136, 0.184, 0.223],
  D4: [0, 0, 3.267, 2.574, 2.282, 2.114, 2.004, 1.924, 1.864, 1.816, 1.777],
  d2: [0, 0, 1.128, 1.693, 2.059, 2.326, 2.534, 2.704, 2.847, 2.970, 3.078],
  A3: [0, 0, 2.659, 1.954, 1.628, 1.427, 1.287, 1.182, 1.099, 1.032, 0.975],
  B3: [0, 0, 0, 0, 0, 0, 0.030, 0.118, 0.185, 0.239, 0.284],
  B4: [0, 0, 3.267, 2.568, 2.266, 2.089, 1.970, 1.882, 1.815, 1.761, 1.716],
  c4: [0, 0, 0.7979, 0.8862, 0.9213, 0.9400, 0.9515, 0.9594, 0.9650, 0.9693, 0.9727],
};
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
const sd = a => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const quant = (s, p) => { if (!s.length) return NaN; const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
// 표준정규 CDF / 역CDF
function erf(x) { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }
const Phi = z => 0.5 * (1 + erf(z / Math.SQRT2));
function invPhi(p) { // Acklam
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239],
    b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
    c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
    d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425; let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
function mode(arr) { const m = {}; arr.forEach(x => m[x] = (m[x] || 0) + 1); return +Object.entries(m).sort((a, b) => b[1] - a[1])[0][0]; }

/* subgroups: [[x,x,x], ...] (성적서 1건 = 부분군 1개) */
function analyze(subgroups, lsl, usl, target) {
  const sg = subgroups.map(g => g.filter(v => v != null && isFinite(v))).filter(g => g.length);
  const all = sg.flat();
  const r = { n: all.length, k: sg.length, lsl, usl, target };
  if (!all.length) return r;
  const s = [...all].sort((a, b) => a - b);
  r.mean = mean(all); r.sdOverall = sd(all); r.min = s[0]; r.max = s[s.length - 1];
  r.median = quant(s, .5); r.q1 = quant(s, .25); r.q3 = quant(s, .75);
  // 왜도 / 첨도
  if (all.length > 2 && r.sdOverall > 0) {
    const m = r.mean, sdv = r.sdOverall, n = all.length;
    r.skew = n / ((n - 1) * (n - 2)) * all.reduce((a, x) => a + ((x - m) / sdv) ** 3, 0);
    r.kurt = all.length > 3 ? (n * (n + 1) / ((n - 1) * (n - 2) * (n - 3))) * all.reduce((a, x) => a + ((x - m) / sdv) ** 4, 0) - 3 * (n - 1) ** 2 / ((n - 2) * (n - 3)) : null;
  }
  // 군내 σ: 부분군 크기 ≥2 이면 R̄/d2, 아니면 MR̄/1.128
  const multi = sg.filter(g => g.length >= 2);
  r.ranges = sg.map(g => g.length >= 2 ? Math.max(...g) - Math.min(...g) : null);
  r.means = sg.map(mean);
  r.nSub = multi.length ? Math.min(10, mode(multi.map(g => g.length))) : 1;
  if (multi.length >= 2) {
    r.rbar = mean(multi.map(g => Math.max(...g) - Math.min(...g)));
    r.sdWithin = r.rbar / mean(multi.map(g => C.d2[Math.min(10, g.length)]));
    r.withinMethod = 'R̄/d₂';
  } else if (all.length >= 2) {
    const mr = all.slice(1).map((x, i) => Math.abs(x - all[i]));
    r.sdWithin = mean(mr) / 1.128; r.withinMethod = 'MR̄/1.128';
  }
  const sw = r.sdWithin, so = r.sdOverall, m = r.mean;
  const has = v => v != null && isFinite(v);
  if (sw > 0) {
    if (has(usl)) r.cpu = (usl - m) / (3 * sw);
    if (has(lsl)) r.cpl = (m - lsl) / (3 * sw);
    if (has(usl) && has(lsl)) r.cp = (usl - lsl) / (6 * sw);
    r.cpk = [r.cpu, r.cpl].filter(has).reduce((a, b) => Math.min(a, b), Infinity); if (!isFinite(r.cpk)) r.cpk = null;
  }
  if (so > 0) {
    const ppu = has(usl) ? (usl - m) / (3 * so) : null, ppl = has(lsl) ? (m - lsl) / (3 * so) : null;
    if (has(usl) && has(lsl)) r.pp = (usl - lsl) / (6 * so);
    r.ppk = [ppu, ppl].filter(has).reduce((a, b) => Math.min(a, b), Infinity); if (!isFinite(r.ppk)) r.ppk = null;
    const T = has(target) ? target : (has(usl) && has(lsl) ? (usl + lsl) / 2 : null);
    if (has(T) && has(usl) && has(lsl)) r.cpm = (usl - lsl) / (6 * Math.sqrt(so * so + (m - T) ** 2));
    // 예상 불량 PPM (전체 σ)
    let p = 0; if (has(usl)) p += 1 - Phi((usl - m) / so); if (has(lsl)) p += Phi((lsl - m) / so);
    r.ppmExp = p * 1e6;
  }
  r.ppmObs = all.filter(x => (has(usl) && x > usl) || (has(lsl) && x < lsl)).length / all.length * 1e6;
  r.sigmaLevel = r.cpk != null ? r.cpk * 3 + 1.5 : null;
  return r;
}

/* X̄-R 관리도 */
function xbarR(subgroups) {
  const sg = subgroups.map(g => g.filter(v => v != null && isFinite(v))).filter(g => g.length >= 2);
  if (sg.length < 2) return null;
  const n = Math.min(10, mode(sg.map(g => g.length)));
  const xb = sg.map(mean), R = sg.map(g => Math.max(...g) - Math.min(...g));
  const xbb = mean(xb), rb = mean(R);
  return { n, xb, R, cl: xbb, ucl: xbb + C.A2[n] * rb, lcl: xbb - C.A2[n] * rb, rcl: rb, rucl: C.D4[n] * rb, rlcl: C.D3[n] * rb, sigma: rb / C.d2[n] / Math.sqrt(n) };
}
/* X̄-S 관리도 */
function xbarS(subgroups) {
  const sg = subgroups.map(g => g.filter(v => v != null && isFinite(v))).filter(g => g.length >= 2);
  if (sg.length < 2) return null;
  const n = Math.min(10, mode(sg.map(g => g.length)));
  const xb = sg.map(mean), S = sg.map(sd);
  const xbb = mean(xb), sb = mean(S);
  return { n, xb, S, cl: xbb, ucl: xbb + C.A3[n] * sb, lcl: xbb - C.A3[n] * sb, scl: sb, sucl: C.B4[n] * sb, slcl: C.B3[n] * sb, sigma: sb / C.c4[n] / Math.sqrt(n) };
}
/* I-MR 관리도 */
function imr(values) {
  const x = values.filter(v => v != null && isFinite(v)); if (x.length < 3) return null;
  const mr = x.slice(1).map((v, i) => Math.abs(v - x[i])); const mrb = mean(mr), xb = mean(x);
  return { x, mr: [null, ...mr], cl: xb, ucl: xb + 2.66 * mrb, lcl: xb - 2.66 * mrb, mrcl: mrb, mrucl: 3.267 * mrb, sigma: mrb / 1.128 };
}
/* p 관리도: [{label, d(불량수), n(검사수)}] */
function pchart(groups) {
  const D = groups.reduce((a, g) => a + g.d, 0), N = groups.reduce((a, g) => a + g.n, 0); if (!N) return null;
  const pb = D / N;
  return { pb, pts: groups.map(g => { const s = Math.sqrt(pb * (1 - pb) / g.n); return { ...g, p: g.d / g.n, ucl: Math.min(1, pb + 3 * s), lcl: Math.max(0, pb - 3 * s) }; }) };
}
/* 관리도 이상 판정 규칙 → 점 index 별 위반 규칙 번호 */
function rules(pts, cl, sigma) {
  const v = pts.map(() => []); if (!(sigma > 0)) return v;
  const z = pts.map(p => (p - cl) / sigma);
  z.forEach((zi, i) => {
    if (Math.abs(zi) > 3) v[i].push(1);                                                     // 1: 3σ 초과
    if (i >= 8 && z.slice(i - 8, i + 1).every(t => t > 0) || i >= 8 && z.slice(i - 8, i + 1).every(t => t < 0)) v[i].push(2); // 2: 9점 연속 한쪽
    if (i >= 5) { const s = pts.slice(i - 5, i + 1); let up = true, dn = true; for (let j = 1; j < 6; j++) { if (s[j] <= s[j - 1]) up = false; if (s[j] >= s[j - 1]) dn = false; } if (up || dn) v[i].push(3); } // 3: 6점 연속 증가/감소
    if (i >= 2) { const w = z.slice(i - 2, i + 1); if (w.filter(t => t > 2).length >= 2 || w.filter(t => t < -2).length >= 2) v[i].push(4); } // 4: 3점 중 2점 2σ 초과
    if (i >= 4) { const w = z.slice(i - 4, i + 1); if (w.filter(t => t > 1).length >= 4 || w.filter(t => t < -1).length >= 4) v[i].push(5); } // 5: 5점 중 4점 1σ 초과
  });
  return v;
}
const RULE_TXT = { 1: '관리한계(3σ) 이탈', 2: '9점 연속 중심선 한쪽', 3: '6점 연속 증가/감소', 4: '3점 중 2점이 2σ 밖', 5: '5점 중 4점이 1σ 밖' };
function grade(cpk) {
  if (cpk == null || !isFinite(cpk)) return { t: '—', c: 'gray' };
  if (cpk >= 1.67) return { t: '매우 우수', c: 'ok' };
  if (cpk >= 1.33) return { t: '우수', c: 'ok' };
  if (cpk >= 1.0) return { t: '보통·관리필요', c: 'warn' };
  if (cpk >= 0.67) return { t: '부족·개선필요', c: 'ng' };
  return { t: '매우 부족', c: 'ng' };
}
function pearson(xs, ys) {
  const n = xs.length; if (n < 3) return null; const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  const r = sxy / Math.sqrt(sxx * syy), b = sxy / sxx; return { r, r2: r * r, b, a: my - b * mx };
}
window.SPC = { C, mean, sd, quant, Phi, invPhi, analyze, xbarR, xbarS, imr, pchart, rules, RULE_TXT, grade, pearson };
})();
