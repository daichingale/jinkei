// 会場の2D描画（プレビューとエディタで共用）
// 座標: フィールド単位。SVG の y は下向きなので Y(y) で反転する
function jkField(svg, F) {
if (svg.__jkFieldOff) svg.__jkFieldOff();
const FB = F.type === 'football';
let X0, X1, Y0, Y1;
if (FB) { X0 = -100; X1 = 100; Y0 = -7; Y1 = F.bsl + 5; }
else if (F.type === 'gym') { const hw = F.w/2 + F.margin, hd = F.d/2 + F.margin; X0 = -hw - 1; X1 = hw + 1; Y0 = -hd - 2.2; Y1 = hd + 2; }
else if (F.type === 'stage') { X0 = -F.w/2 - F.wing - 0.8; X1 = F.w/2 + F.wing + 0.8; Y0 = -3; Y1 = F.d + 1.8; }
else { X0 = -F.w/2 - 1.5; X1 = F.w/2 + 1.5; Y0 = -2; Y1 = F.d + 1.2; }
svg.setAttribute('viewBox', `${X0} 0 ${X1 - X0} ${Y1 - Y0}`);
const Y = y => Y1 - y;
function el(tag, attrs, parent) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); (parent || svg).appendChild(e); return e; }
function text(x, y, s, size, attrs, parent) { const t = el('text', Object.assign({x, y: Y(y), 'font-size': size, 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: '#fff'}, attrs || {}), parent); t.textContent = s; return t; }

// ---- フィールド ----
const bg = el('g', {});
if (FB) {
  el('rect', {x: -96, y: Y(F.bsl), width: 192, height: F.bsl, fill: '#2e7d32'}, bg);
  el('rect', {x: -96, y: Y(F.bsl), width: 16, height: F.bsl, fill: '#256628'}, bg);
  el('rect', {x: 80, y: Y(F.bsl), width: 16, height: F.bsl, fill: '#256628'}, bg);
  for (let k = -10; k <= 10; k++) {
    const x = k * 8, yl = 50 - Math.abs(k) * 5;
    if (yl % 10 === 0 && yl > 0) {
      text(x, 9, String(yl), 3.4, {opacity: 0.85, 'font-weight': 700}, bg);
      text(x, F.bsl - 9, String(yl), 3.4, {opacity: 0.85, 'font-weight': 700, transform: `rotate(180 ${x} ${Y(F.bsl - 9)})`}, bg);
    }
  }
  text(0, -3.6, '▼ 客席（フロントサイドライン側）', 2.4, {fill: '#9aa0aa'}, bg);
  text(-88, -3.6, 'サイド1', 2.2, {fill: '#9aa0aa'}, bg); text(88, -3.6, 'サイド2', 2.2, {fill: '#9aa0aa'}, bg);
} else if (F.type === 'gym') {
  const hw = F.w/2 + F.margin, hd = F.d/2 + F.margin;
  el('rect', {x: -hw, y: Y(hd), width: hw*2, height: hd*2, fill: '#6f5336'}, bg);
  el('rect', {x: -F.w/2, y: Y(F.d/2), width: F.w, height: F.d, fill: '#94714a'}, bg);
  el('rect', {x: -hw, y: Y(hd), width: hw*2, height: hd*2, fill: 'none', stroke: '#444', 'stroke-width': 0.5}, bg);
  text(0, -hd - 1.1, '▼ 客席', 0.9, {fill: '#9aa0aa'}, bg);
} else if (F.type === 'stage') {
  const ww = F.w/2 + F.wing;
  el('rect', {x: -ww, y: Y(F.d), width: ww*2, height: F.d, fill: '#2a2420'}, bg);
  el('rect', {x: -F.w/2, y: Y(F.d), width: F.w, height: F.d, fill: '#4a3b30'}, bg);
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
    const x = sx * (F.w/2 + 0.2 + k * F.wing / 3);
    el('rect', {x: x - 0.15, y: Y(F.d * (0.25 + 0.25 * k)), width: 0.3, height: F.d * 0.22, fill: '#111', opacity: 0.9}, bg);
  }
  el('path', {d: `M -0.3 ${Y(0)} L 0.3 ${Y(0)} L 0 ${Y(0.45)} Z`, fill: '#ffd23f'}, bg);
  text(-F.w/2 - F.wing/2, F.d + 0.9, '下手袖', 0.6, {fill: '#9aa0aa'}, bg); text(F.w/2 + F.wing/2, F.d + 0.9, '上手袖', 0.6, {fill: '#9aa0aa'}, bg);
  text(0, -1.4, '▼ 客席（舞台前端）', 0.6, {fill: '#9aa0aa'}, bg);
} else {
  el('rect', {x: -F.w/2, y: Y(F.d), width: F.w, height: F.d, fill: '#5b4a3a'}, bg);
  text(0, -1, '▼ 客席', 0.6, {fill: '#9aa0aa'}, bg);
}

// ---- グリッドと白線（ズームのたびに、画面の画素にそろえて描き直す）----
// すべて「会場の中心（または舞台前端の中央）」を原点にした等間隔の格子。1本ずつ画素の位置に丸めるので、どの倍率でも間隔が±1px以内でそろう。
// 細かい 1m(football は 1歩) → 2.5m(4歩) → 5m(8歩) の順に、拡大するほど細かい線が薄く現れる。
const dyn = el('g', {'pointer-events': 'none'}, bg);
const mg = el('g', {}, dyn);
const lab = el('g', {}, dyn);
let G;
if (FB) G = {x0: -96, x1: 96, y0: 0, y1: F.bsl, minor: 1, half: 4, major: 8, eps: 1, mr: {fine: [5, 9], normal: [13, 20]}, hr: [1.5, 3.5], u: '歩', step: 1, n: 8};
else if (F.type === 'gym') G = {x0: -F.w/2, x1: F.w/2, y0: -F.d/2, y1: F.d/2, minor: 1, half: 0, major: 5, eps: 1, mr: {fine: [7, 12], normal: [20, 32]}, hr: [4, 8], u: 'm', step: F.stride_m || 0.625, n: 5 / (F.stride_m || 0.625)};
else if (F.type === 'stage') G = {x0: -F.w/2, x1: F.w/2, y0: 0, y1: F.d, minor: 1, half: 0, major: 5, eps: 1, mr: {fine: [7, 12], normal: [20, 32]}, hr: [4, 8], u: 'm', step: F.stride_m || 0.625, n: 5 / (F.stride_m || 0.625)};
else G = {x0: -F.w/2, x1: F.w/2, y0: 0, y1: F.d, minor: 1, half: 0, major: 5, eps: 1, mr: {fine: [7, 12], normal: [20, 32]}, hr: [4, 8], u: 'm', step: F.stride_m || 0.625, n: 5 / (F.stride_m || 0.625)};
// 線の濃さ（地の色ごとに、弱い順: 細かい < 2.5m < 5m）
const GA = FB ? {minor: 0.07, half: 0.11, major: 0.2} : F.type === 'gym' ? {minor: 0.1, half: 0.15, major: 0.26} : {minor: 0.08, half: 0.12, major: 0.22};
// 歩の格子: 8歩/5m なら 4歩ごと、6歩/5m なら 3歩ごとに、少し強い線
const nInt = Math.abs(G.n - Math.round(G.n)) < 0.01, nR = Math.round(G.n);
G.grp = nInt && nR % 4 === 0 ? 4 : nInt && nR % 3 === 0 ? 3 : 4;
G.thin = G.grp === 3 ? [1, 3, 6, 12, 24] : [1, 2, 4, 8, 16];
const SA = FB ? {step: 0.16, grp: 0.26, major: 0.42} : F.type === 'gym' ? {step: 0.28, grp: 0.42, major: 0.62} : {step: 0.2, grp: 0.32, major: 0.5};
const isMul = (v, s) => Math.abs(v / s - Math.round(v / s)) < 1e-9;
const ramp = (p, lo, hi) => { const t = Math.max(0, Math.min(1, (p - lo) / (hi - lo))); return t * t * (3 - 2 * t); };
const OVL = ['#sides span', '#tools', '#zoomctl', '#zpct', '#mblasso', '#selbar:not(.none)', '#errbanner'];
// 画面の大きさ・位置は毎回測らず、拡大・移動（viewBox の変化だけ）のときは、直前に測った矩形から行列を計算する（ピンチ中のレイアウト強制を避ける）
let rc = null;
function redraw(fast) {
  if (!svg.isConnected) return;
  let m, r;
  const vb = fast === true && rc && performance.now() - rc.t < 300 ? (svg.getAttribute('viewBox') || '').trim().split(/\s+/).map(Number) : null;
  if (vb && vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
    r = rc.r; const sc = Math.min(r.width / vb[2], r.height / vb[3]);
    m = {a: sc, e: r.left + (r.width - vb[2] * sc) / 2 - vb[0] * sc, f: r.top + (r.height - vb[3] * sc) / 2 - vb[1] * sc};
  } else {
    m = svg.getScreenCTM(); r = svg.getBoundingClientRect(); rc = null;
    if (m && r.width && r.height && m.a) rc = {r, t: performance.now(), ov: null};
  }
  if (!m || !r.width || !r.height || !m.a) return;
  const cfg = jkField.cfg, dpr = window.devicePixelRatio || 1, a = m.a, e = m.e, f = m.f;
  dyn.setAttribute('transform', `matrix(${1 / a} 0 0 ${1 / a} ${-e / a} ${-f / a})`);   // 以降は画面の px 座標で描く
  const toX = x => a * x + e, toY = y => a * (Y1 - y) + f;
  const snap = (c, w) => { const D = c * dpr; return (w % 2 ? Math.floor(D) + 0.5 : Math.round(D)) / dpr; };
  const endp = c => Math.round(c * dpr) / dpr;
  const L = r.left - 2, Rr = r.right + 2, T = r.top - 2, B = r.bottom + 2;
  const tw = Math.max(2, Math.round(1.5 * dpr));    // 白線（テープ）の太さ（画素）
  // 1 本の縦線 / 横線の d 文字列（領域 [x0,x1]×[y0,y1] の中を、画面の外は切って描く）
  const vline = (x, w) => { const X = snap(toX(x), w), y0 = Math.max(endp(toY(G.y1)), T), y1 = Math.min(endp(toY(G.y0)), B); return X < L || X > Rr ? '' : `M${X} ${y0}V${y1}`; };
  const hline = (y, w) => { const Yp = snap(toY(y), w), x0 = Math.max(endp(toX(G.x0)), L), x1 = Math.min(endp(toX(G.x1)), Rr); return Yp < T || Yp > B ? '' : `M${x0} ${Yp}H${x1}`; };
  const set = (p, d, color, op, w) => { p.setAttribute('d', d); p.setAttribute('stroke', color); p.setAttribute('stroke-opacity', op); p.setAttribute('stroke-width', w / dpr); };
  // -- 床の印（floor ブロック or 会場の標準）: 並び順 = 重なり順。会場の外にも格子・ポイントが続く（外側は薄く）--
  const FL = jkField.floor, MK = F.marks || [], um = FL.um(F);
  const AR = F.area || {x0: G.x0, x1: G.x1, y0: G.y0, y1: G.y1}, RM = F.room || AR;
  mg.replaceChildren();
  const addP = (d, color, op, w, style, extra) => {
    if (!d) return null;
    const p = el('path', Object.assign({d, fill: 'none', stroke: color, 'stroke-opacity': op, 'stroke-width': w / dpr, 'vector-effect': 'non-scaling-stroke', 'shape-rendering': style === 'solid' || !style ? 'crispEdges' : 'auto'}, extra || {}), mg);
    if (style === 'dash') p.setAttribute('stroke-dasharray', `${(w / dpr) * 3 + 5} ${(w / dpr) * 2 + 4}`);
    else if (style === 'dot') p.setAttribute('stroke-dasharray', `${Math.max(1, w / dpr)} ${(w / dpr) * 2 + 3}`);
    return p;
  };
  const tpx = m => Math.max(1, Math.round((m.width < 0.05 ? 1 : Math.max(Math.max(2, 1.5 * dpr), Math.min(9, m.width / 0.09 * 2.2 * Math.max(1, dpr * 0.7)))) * (m.width < 0.05 ? dpr : 1)));   // テープの太さ（画素）: 標準の 0.09m は、これまでの白線と同じ 2px 以上
  const gridOn = cfg.mode !== 'off';
  const shown = m => m.visible || (m.kind === 'grid' && !m.stride && Math.abs(m.step - 1) < 1e-9 && (cfg.mode === 'fine' || cfg.mode === 'normal'));
  const lineD = (x0, y0, x1, y1, w) => {   // 画面に合わせた 1 本の線（縦横は画素にそろえる）
    const ax = toX(x0), bx = toX(x1), ay = toY(y0), by = toY(y1);
    if (Math.abs(ax - bx) < 1e-6) { const X = snap(ax, w); return `M${X} ${endp(ay)}V${endp(by)}`; }
    if (Math.abs(ay - by) < 1e-6) { const Yp = snap(ay, w); return `M${endp(ax)} ${Yp}H${endp(bx)}`; }
    return `M${endp(ax)} ${endp(ay)}L${endp(bx)} ${endp(by)}`;
  };
  const rectD = (x0, y0, x1, y1, w) => { const X0_ = snap(toX(x0), w), X1_ = snap(toX(x1), w), Ya = snap(toY(y1), w), Yb = snap(toY(y0), w); return `M${X0_} ${Ya}H${X1_}V${Yb}H${X0_}Z`; };
  const inView = (x0, y0, x1, y1) => { const px0 = toX(Math.min(x0, x1)), px1 = toX(Math.max(x0, x1)), py0 = toY(Math.max(y0, y1)), py1 = toY(Math.min(y0, y1)); return !(px1 < L || px0 > Rr || py1 < T || py0 > B); };
  // 自分の格子（ショーごと。grid 設定）: 間隔・原点・色を自由に決めた線（印の下に敷く）
  {
    let cd = '', cc = '#ffd23f';
    const cu = cfg.custom;
    if (cu && cu.sp > 0) {
      cc = cu.color || cc;
      const lines = (lo, hi, o, line) => { const k0 = Math.ceil((lo - o) / cu.sp - 1e-9), k1 = Math.floor((hi - o) / cu.sp + 1e-9); if (k1 - k0 > 400) return ''; let d = ''; for (let k = k0; k <= k1; k++) d += line(o + k * cu.sp, 1); return d; };
      const vl = (x, w) => { const X = snap(toX(x), w), y0 = Math.max(endp(toY(AR.y1)), T), y1 = Math.min(endp(toY(AR.y0)), B); return X < L || X > Rr ? '' : `M${X} ${y0}V${y1}`; };
      const hl = (y, w) => { const Yp = snap(toY(y), w), x0 = Math.max(endp(toX(AR.x0)), L), x1 = Math.min(endp(toX(AR.x1)), Rr); return Yp < T || Yp > B ? '' : `M${x0} ${Yp}H${x1}`; };
      if (a * cu.sp >= 4) cd = lines(AR.x0, AR.x1, cu.ox || 0, vl) + lines(AR.y0, AR.y1, cu.oy || 0, hl);
    }
    addP(cd, cc, 0.5, 1, 'solid');
  }
  for (let mi = 0; mi < MK.length; mi++) {
    const m = MK[mi];
    if (!shown(m)) continue;
    const w = tpx(m), col = m.color, st = m.style;
    switch (m.kind) {
      case 'frame': addP(rectD(AR.x0, AR.y0, AR.x1, AR.y1, w), col, 0.95, w, st); break;
      case 'rect': { const [x0, y0, x1, y1] = FL.rectOf(m, F); addP(rectD(x0, y0, x1, y1, w), col, 0.95, w, st); break; }
      case 'cross': addP(lineD(m.at[0], AR.y0, m.at[0], AR.y1, w) + lineD(AR.x0, m.at[1], AR.x1, m.at[1], w), col, 0.95, w, st); break;
      case 'line': addP(lineD(m.a[0], m.a[1], m.b[0], m.b[1], w), col, 0.95, w, st); break;
      case 'circle': { const p = el('circle', {cx: toX(m.at[0]), cy: toY(m.at[1]), r: Math.max(0.5, a * m.r), fill: 'none', stroke: col, 'stroke-opacity': 0.95, 'stroke-width': w / dpr, 'vector-effect': 'non-scaling-stroke'}, mg); if (st === 'dash') p.setAttribute('stroke-dasharray', `${w / dpr * 3 + 5} ${w / dpr * 2 + 4}`); else if (st === 'dot') p.setAttribute('stroke-dasharray', `${Math.max(1, w / dpr)} ${w / dpr * 2 + 3}`); break; }
      case 'point': { const arm = Math.max(3, Math.min(12, 0.3 / um * a)), cx = snap(toX(m.at[0]), 1), cy = snap(toY(m.at[1]), 1); addP(`M${cx - arm} ${cy}H${cx + arm}M${cx} ${cy - arm}V${cy + arm}`, col, 0.95, Math.max(1, Math.round(1.4 * dpr)), 'solid'); break; }
      case 'text': { const px = Math.max(9, Math.min(60, m.size / um * a)), t = el('text', {x: toX(m.at[0]), y: toY(m.at[1]), 'font-size': px, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: col, stroke: '#000', 'stroke-opacity': 0.5, 'stroke-width': 2.5, 'paint-order': 'stroke', 'font-family': 'system-ui,sans-serif', 'font-weight': 700}, mg); t.textContent = m.text; break; }
      case 'hatch': {
        const [x0, y0, x1, y1] = FL.rectOf({kind: 'hatch', a: m.a, b: m.b}, F);
        const gp = Math.max(m.gap, 5 / a);                                  // 画面で 5px より詰まらない
        let d = '';
        for (const s of FL.hatchSegs(x0, y0, x1, y1, gp)) d += `M${endp(toX(s[0]))} ${endp(toY(s[1]))}L${endp(toX(s[2]))} ${endp(toY(s[3]))}`;
        const hw = Math.max(1, Math.round(Math.min(3, m.width / um * a) * dpr));
        addP(d, col, 0.8, hw, st === 'solid' ? 'x' : st);
        addP(rectD(x0, y0, x1, y1, hw), col, 0.95, hw, st);
        break;
      }
      case 'points': {
        if (!cfg.pts) break;
        const arm = Math.max(3, Math.round(3 * dpr)) / dpr, S = m.step, ext = m.outside ? RM : AR;
        const pa = FB ? 0.75 : F.type === 'gym' ? 0.9 : 0.7;
        let din = '', dout = '';
        for (let i = Math.ceil(ext.x0 / S - 1e-9); i <= Math.floor(ext.x1 / S + 1e-9); i++) for (let j = Math.ceil(ext.y0 / S - 1e-9); j <= Math.floor(ext.y1 / S + 1e-9); j++) {
          const px = i * S, py = j * S, cx = snap(toX(px), 1), cy = snap(toY(py), 1);
          if (cx < L - 6 || cx > Rr + 6 || cy < T - 6 || cy > B + 6) continue;
          const inside = px >= AR.x0 - 1e-9 && px <= AR.x1 + 1e-9 && py >= AR.y0 - 1e-9 && py <= AR.y1 + 1e-9;
          const dd = `M${cx - arm} ${cy}H${cx + arm}M${cx} ${cy - arm}V${cy + arm}`;
          if (inside) din += dd; else dout += dd;
        }
        addP(din, col, pa, 1, 'solid'); addP(dout, col, pa * FL.OUT, 1, 'solid');
        break;
      }
      case 'grid': {
        if (!gridOn) break;
        const ext = m.outside ? RM : AR, major = G.major, stride = m.stride;
        const al = {minor: 0, group: 0, major: 0};
        let thin = 1, grp = 4;
        if (stride) {
          al.minor = SA.step; al.group = SA.grp; al.major = SA.major;
          const ps = a * m.step, nn = major / m.step, nI = Math.abs(nn - Math.round(nn)) < 0.01, nR = Math.round(nn);
          grp = nI && nR % 4 === 0 ? 4 : nI && nR % 3 === 0 ? 3 : 4;
          thin = (grp === 3 ? [1, 3, 6, 12, 24] : [1, 2, 4, 8, 16]).find(t => ps * t >= 6.5) || 24;
        } else {
          const rg = G.mr[cfg.mode === 'normal' ? 'normal' : 'fine'], tm = ramp(a * m.step, rg[0], rg[1]);
          al.minor = GA.minor * tm; al.group = al.minor; al.major = GA.major * ramp(a * major, 10, 22);
        }
        const D = {minor: ['', ''], group: ['', ''], major: ['', '']};
        const axis = (vert) => {
          const lo = vert ? ext.x0 : ext.y0, hi = vert ? ext.x1 : ext.y1, alo = vert ? AR.x0 : AR.y0, ahi = vert ? AR.x1 : AR.y1, olo = vert ? ext.y0 : ext.x0, ohi = vert ? ext.y1 : ext.x1, ilo = vert ? AR.y0 : AR.x0, ihi = vert ? AR.y1 : AR.x1;
          const put = (v, tier) => {
            if (al[tier] < 0.004) return;
            const inAr = v >= alo - 1e-9 && v <= ahi + 1e-9;
            const seg = (u0, u1, o) => { if (u1 <= u0 + 1e-9) return; D[tier][o] += vert ? vline2(v, u0, u1) : hline2(v, u0, u1); };
            if (inAr) { seg(ilo, ihi, 0); seg(olo, ilo, 1); seg(ihi, ohi, 1); } else seg(olo, ohi, 1);
          };
          const eps = 1e-9, K0 = Math.ceil(lo / m.step - eps), K1 = Math.floor(hi / m.step + eps);
          if (K1 - K0 > 3000) return;
          for (let k = K0; k <= K1; k++) {
            const v = k * m.step, isMaj = Math.abs(v / major - Math.round(v / major)) < 2e-3;
            if (stride) { if (isMaj) continue; if (k % thin === 0) put(v, k % grp === 0 ? 'group' : 'minor'); }
            else put(v, isMaj ? 'major' : 'minor');
          }
          if (stride) for (let i = Math.ceil(lo / major - eps); i <= Math.floor(hi / major + eps); i++) put(i * major, 'major');
        };
        const vline2 = (x, y0, y1) => { const X = snap(toX(x), 1); if (X < L || X > Rr) return ''; return `M${X} ${Math.max(endp(toY(y1)), T)}V${Math.min(endp(toY(y0)), B)}`; };
        const hline2 = (y, x0, x1) => { const Yp = snap(toY(y), 1); if (Yp < T || Yp > B) return ''; return `M${Math.max(endp(toX(x0)), L)} ${Yp}H${Math.min(endp(toX(x1)), Rr)}`; };
        axis(true); axis(false);
        for (const t of ['minor', 'group', 'major']) { addP(D[t][0], col, al[t], 1, st === 'solid' ? 'solid' : st); addP(D[t][1], col, al[t] * FL.OUT, 1, st === 'solid' ? 'solid' : st); }
        break;
      }
      case 'venue': {
        let td = '', ts = '', tb = '';
        if (FB) {
          td += rectD(-96, 0, 96, F.bsl, tw);
          for (let k = -9; k <= 9; k++) { const x = k * 8, s = snap(toX(x), tw); td += `M${s} ${endp(toY(F.bsl))}V${endp(toY(0))}`; }
          const len = Math.max(4, a * 0.5);
          for (let k = -50; k <= 50; k++) {
            const x = k * 1.6; if (k % 5 === 0) continue;
            const s = snap(toX(x), 1); if (s < L || s > Rr) continue;
            for (const y of [F.hash, F.bsl - F.hash]) { const c = endp(toY(y)); ts += `M${s} ${c - len}V${c + len}`; }
            for (const y of [0.6, F.bsl - 0.6]) { const c = endp(toY(y)); ts += `M${s} ${c - len}V${c + len}`; }
          }
        } else if (F.type === 'stage') {
          const ww = F.w / 2 + F.wing;
          td += `M${endp(toX(-ww))} ${snap(toY(0), tw)}H${endp(toX(ww))}`;
          ts += `M${endp(toX(-ww))} ${snap(toY(F.d), 1)}H${endp(toX(ww))}`;
          tb += `M${snap(toX(0), 1)} ${endp(toY(F.d))}V${endp(toY(0))}`;
          for (const sx of [-1, 1]) tb += `M${snap(toX(sx * F.w / 2), 1)} ${endp(toY(F.d))}V${endp(toY(0))}`;
        }
        addP(td, col, FB ? 0.88 : 0.95, tw, st); addP(ts, col, FB ? 0.7 : 0.5, 1, 'solid'); addP(tb, col, 0.55, 1, 'solid');
        break;
      }
      default: break;
    }
  }
  // -- ラベル: 印ごとの寸法（label on）と、距離の数字（中心からの m）。画面の端に張り付いて、ズームしても読める --
  lab.replaceChildren();
  const ov = rc && rc.ov ? rc.ov : OVL.flatMap(q => [...document.querySelectorAll(q)]).map(n => n.getBoundingClientRect()).filter(q => q.width > 0);
  if (rc) rc.ov = ov;
  const lbl = (cx, cy, s, free) => {
    const w = s.length * 6.6 + 6, h = 14;
    if (!free && (cx - w / 2 < r.left + 2 || cx + w / 2 > r.right - 2)) return;
    if (ov.some(q => cx + w / 2 > q.left - 2 && cx - w / 2 < q.right + 2 && cy + h / 2 > q.top - 2 && cy - h / 2 < q.bottom + 2)) return;
    const t = el('text', {x: cx, y: cy, 'font-size': 11, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#eef1f6', 'fill-opacity': 0.92, stroke: '#000', 'stroke-opacity': 0.55, 'stroke-width': 3, 'paint-order': 'stroke', 'font-family': 'system-ui,sans-serif', 'font-weight': 600}, lab);
    t.textContent = s;
  };
  for (const m of MK) { if (!m.visible || !m.label || m.kind === 'points') continue; const q = FL.dimLabel(m, F); if (q) lbl(toX(q.x), toY(q.y) + q.dy, q.text, true); }
  if (!cfg.labels) return;
  const pmk = MK.find(m => m.kind === 'points' && m.visible && m.label);
  if (!pmk) return;
  const PS = pmk.step;
  const step = a * PS >= 30 ? 1 : 2;
  const rowY = Math.min(toY(G.y0) + 15, r.bottom - 11), colX = Math.min(toX(F.type === 'stage' ? F.w / 2 + F.wing : G.x1) + 18, r.right - 14);
  if (!FB) {
    const xs = [], ys = [];
    for (let i = Math.ceil(G.x0 / PS - 1e-9); i <= Math.floor(G.x1 / PS + 1e-9); i++) xs.push(i * PS);
    for (let j = Math.ceil(G.y0 / PS - 1e-9); j <= Math.floor(G.y1 / PS + 1e-9); j++) ys.push(j * PS);
    const gym = F.type === 'gym';
    xs.forEach(x => { if (Math.round(x / PS) % step) return; lbl(toX(x), rowY, String(Math.abs(x)) + (x === 0 ? 'm' : '')); });
    ys.forEach(y => { if (Math.round(y / PS) % step) return; lbl(colX, toY(y), String(gym ? Math.abs(y) : y) + (y === 0 && gym ? 'm' : '')); });
    if (gym) { lbl(toX(G.x0) - 30, rowY, '下手'); lbl(toX(G.x1) + 32, rowY, '上手'); lbl(colX, toY(G.y1) - 16, '奥'); }
    else lbl(colX, toY(G.y1) - 16, '奥');
  } else {
    for (let j = 0; j * PS <= F.bsl; j++) { if (j % step) continue; lbl(colX, toY(j * PS), (j * PS) + (j * PS + PS * step > F.bsl ? '歩' : '')); }
  }
}
// 画面の大きさ・拡大・移動が変わったら描き直す（描画前に同期で）
let off = [];
if (typeof MutationObserver !== 'undefined') { const mo = new MutationObserver(() => redraw(true)); mo.observe(svg, {attributes: true, attributeFilter: ['viewBox']}); off.push(() => mo.disconnect()); }
if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => redraw()); ro.observe(svg); off.push(() => ro.disconnect()); }
const rdFresh = () => redraw();
window.addEventListener('resize', rdFresh); off.push(() => window.removeEventListener('resize', rdFresh));
jkField.live.add(rdFresh); off.push(() => jkField.live.delete(rdFresh));
svg.__jkFieldOff = () => { off.forEach(f => f()); svg.__jkFieldOff = null; };
redraw();

// いちばん近い 5m ポイント（football は 8歩ごとの交点）。会場の外には出ない
const nearestPoint = (x, y) => {
  const M = G.major, cl = (v, lo, hi) => Math.max(Math.ceil(lo / M - 1e-9) * M, Math.min(Math.floor(hi / M + 1e-9) * M, Math.round(v / M) * M));
  return [cl(x, G.x0, G.x1), cl(y, G.y0, G.y1)];
};
const setField = f2 => { F = f2; redraw(); };     // 床の印だけが変わったとき（拡大・位置はそのまま）
return {Y, el, text, X0, X1, Y0, Y1, bg, redraw, setField, grid: G, nearestPoint, step: G.step, get F() { return F; }};
}


// ================= 床の印の共通計算（画面・印刷・3D・テストで共用）=================
jkField.floor = {
  OUT: 0.5,                                                   // 演技エリアの外側の線の濃さ（内側に対する比）
  um: F => (F.type === 'football' ? 0.5715 : 1),              // 1 単位 = 何 m
  major: F => (F.type === 'football' ? 8 : 5),
  KINDS: ['frame', 'rect', 'cross', 'points', 'grid', 'line', 'circle', 'point', 'text', 'hatch', 'venue'],
  // [x0, y0, x1, y1]（小さい順）
  rectOf(m, F) {
    if (m.kind === 'frame') { const A = F.area; return [A.x0, A.y0, A.x1, A.y1]; }
    if (m.kind === 'hatch') return [Math.min(m.a[0], m.b[0]), Math.min(m.a[1], m.b[1]), Math.max(m.a[0], m.b[0]), Math.max(m.a[1], m.b[1])];
    return [m.at[0] - m.w / 2, m.at[1] - m.d / 2, m.at[0] + m.w / 2, m.at[1] + m.d / 2];
  },
  // 斜線（45°）。間隔 gap は線どうしの垂直な距離
  hatchSegs(x0, y0, x1, y1, gap) {
    const out = [], g = Math.max(gap, 1e-3) * Math.SQRT2;
    if (x1 - x0 < 1e-9 || y1 - y0 < 1e-9) return out;
    const c0 = x0 + y0, c1 = x1 + y1;
    if ((c1 - c0) / g > 500) return out;
    for (let c = c0 + g; c < c1 - 1e-9; c += g) {
      const xa = Math.max(x0, c - y1), xb = Math.min(x1, c - y0);
      if (xb - xa > 1e-9) out.push([xa, c - xa, xb, c - xb]);
    }
    return out;
  },
  circlePts(cx, cy, r, n) { const o = []; for (let i = 0; i <= (n || 64); i++) { const t = i / (n || 64) * Math.PI * 2; o.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return o; },
  // 格子の線の値（lo〜hi）と段階。stride: 歩ごと（5m は major、数歩ごとは group）
  gridValues(m, F, lo, hi) {
    const major = this.major(F), out = [], S = m.step;
    if (!(S > 0) || (hi - lo) / S > 3000) return out;
    const n = major / S, nI = Math.abs(n - Math.round(n)) < 0.01, nR = Math.round(n), grp = nI && nR % 4 === 0 ? 4 : nI && nR % 3 === 0 ? 3 : 4;
    const seen = new Set();
    for (let k = Math.ceil(lo / S - 1e-9); k <= Math.floor(hi / S + 1e-9); k++) {
      const v = Math.round(k * S * 1e6) / 1e6, isMaj = Math.abs(v / major - Math.round(v / major)) < 2e-3;
      out.push({v, tier: isMaj ? 'major' : (m.stride && k % grp === 0 ? 'group' : 'minor')}); seen.add(v);
    }
    if (m.stride) for (let i = Math.ceil(lo / major - 1e-9); i <= Math.floor(hi / major + 1e-9); i++) { const v = i * major; if (!out.some(o => Math.abs(o.v - v) < 1e-6)) out.push({v, tier: 'major'}); }
    return out;
  },
  // 床の印の名前（レイヤーの一覧・寸法に使う）
  fmt: v => String(Math.round(v * 100) / 100),
  nameOf(m, F) {
    if (m.name) return m.name;
    const u = F.type === 'football' ? '歩' : 'm', f = this.fmt;
    switch (m.kind) {
      case 'frame': { const A = F.area, w = A.x1 - A.x0, d = A.y1 - A.y0; return Math.abs(w - d) < 1e-9 ? `${f(w)}${u} 正方形（フロア枠）` : `フロア枠 ${f(w)}×${f(d)}${u}`; }
      case 'rect': return Math.abs(m.w - m.d) < 1e-9 ? `${f(m.w)}${u} 正方形` : `四角 ${f(m.w)}×${f(m.d)}${u}`;
      case 'cross': return 'センター十字';
      case 'points': return `${f(m.step)}${u}ポイント`;
      case 'grid': return m.stride ? 'ステップ格子' : `${f(m.step)}${u}格子`;
      case 'line': return `線 ${f(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]))}${u}`;
      case 'circle': return `円 半径${f(m.r)}${u}`;
      case 'point': return `点 (${f(m.at[0])}, ${f(m.at[1])})`;
      case 'text': return `文字「${m.text}」`;
      case 'hatch': return m.name || '斜線エリア';
      default: return F.type === 'football' ? '会場のライン（ヤード・ハッシュ）' : '会場のライン';
    }
  },
  // 寸法ラベル（label on のとき）: {x, y, text, dy(画面px)}
  dimLabel(m, F) {
    const u = F.type === 'football' ? '歩' : 'm', f = this.fmt;
    if (m.kind === 'frame' || m.kind === 'rect') { const r = this.rectOf(m, F), w = r[2] - r[0], d = r[3] - r[1]; return {x: (r[0] + r[2]) / 2, y: r[3], text: `${f(w)}${u} × ${f(d)}${u}`, dy: -11}; }
    if (m.kind === 'line') return {x: (m.a[0] + m.b[0]) / 2, y: (m.a[1] + m.b[1]) / 2, text: `${f(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]))}${u}`, dy: -11};
    if (m.kind === 'circle') return {x: m.at[0], y: m.at[1] + m.r, text: `半径 ${f(m.r)}${u}`, dy: -11};
    if (m.kind === 'hatch') { const r = this.rectOf(m, F); return {x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2, text: m.name || `${f(r[2] - r[0])}${u} × ${f(r[3] - r[1])}${u}`, dy: 0}; }
    if (m.kind === 'point' || m.kind === 'cross') return {x: m.at[0], y: m.at[1], text: `(${f(m.at[0])}, ${f(m.at[1])})`, dy: -11};
    return null;
  },
  // 太さのプリセット（m）
  THICK: [['細', 0.04], ['中', 0.07], ['太', 0.1]],
  STYLES: [['solid', '実線'], ['dash', '破線'], ['dot', '点線']],
};

// ---- 編集用の計算（floor_ed.js と tests/floor_editor.js が使う。画面に触れない）----
Object.assign(jkField.floor, {
  // モデル（書かれたとおり）の印を作る
  blank(kind, o) { return Object.assign({kind, name: null, color: null, width: null, style: null, label: null, hidden: false, locked: false, outside: null, at: null, a: null, b: null, w: null, d: null, r: null, step: null, size: null, gap: null, text: null, note: [], tail: null}, o || {}); },
  // 会場ごとの標準の印（Rust floor::default_marks / engine.js defaultMarks と同じ。tests/floor_editor.js が一致を確かめる）
  defaults(F) {
    const mk = (k, o) => this.blank(k, o), g1 = () => mk('grid', {hidden: true, step: 1});
    if (F.type === 'gym') { const v = [mk('frame')]; if (F.w >= 22 && F.d >= 22) v.push(mk('rect', {w: 20, d: 20})); v.push(mk('cross'), mk('points'), mk('grid'), g1()); return v; }
    if (F.type === 'floor') return [mk('frame'), mk('line', {a: [0, 0], b: [0, F.d], width: 0.05}), mk('points'), mk('grid'), g1()];
    if (F.type === 'stage') return [mk('venue'), mk('points'), mk('grid'), g1()];
    return [mk('venue'), mk('points'), mk('grid')];
  },
  // 書かれた印 → 既定値を埋めた印（Rust floor::resolve と同じ）
  resolve(m, F) {
    const A = F.area, c = [(A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2], fb = F.type === 'football', k = m.kind;
    const stride = k === 'grid' && m.step === null, sm = F.stride_m || 0.625;
    const step = k === 'grid' ? (m.step === null ? (fb ? 1 : sm) : m.step) : k === 'points' ? (m.step === null ? (fb ? 8 : 5) : m.step) : (m.step === null ? 0 : m.step);
    const dw = k === 'points' || k === 'point' ? 0.075 : k === 'grid' ? 0.02 : k === 'hatch' ? 0.04 : 0.09;
    return {kind: k, name: m.name, color: m.color !== null ? m.color : k === 'hatch' ? '#ffd23f' : '#ffffff', width: m.width !== null ? m.width : dw, style: m.style || 'solid',
      label: m.label !== null ? m.label : k === 'points', visible: !m.hidden, locked: !!m.locked, outside: m.outside !== null ? m.outside : (k === 'grid' || k === 'points'),
      at: m.at || c, a: m.a || [0, 0], b: m.b || [0, 0], w: m.w || 0, d: m.d || 0, r: m.r || 0, step, stride, size: m.size !== null ? m.size : fb ? 1.8 : 1, gap: m.gap !== null ? m.gap : fb ? 1 : 0.6, text: m.text || ''};
  },
  // 計算済みの印 → モデルの印（編集の出発点。標準のままの値は null に戻して、書き出しを短く保つ）
  toModel(r, F) {
    const k = r.kind, m = this.blank(k), base = this.resolve(this.blank(k), F), A = F.area, c = [(A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2];
    const diff = (key, val) => (JSON.stringify(val) === JSON.stringify(base[key]) ? null : val);
    m.name = r.name || null; m.hidden = !r.visible; m.locked = !!r.locked;
    m.color = diff('color', r.color); m.width = diff('width', r.width); m.style = r.style === 'solid' ? null : r.style; m.label = diff('label', r.label); m.outside = diff('outside', r.outside);
    if (['rect', 'cross', 'circle'].includes(k)) m.at = Math.abs(r.at[0] - c[0]) < 1e-9 && Math.abs(r.at[1] - c[1]) < 1e-9 ? null : r.at.slice();
    if (k === 'point' || k === 'text') m.at = r.at.slice();
    if (k === 'line' || k === 'hatch') { m.a = r.a.slice(); m.b = r.b.slice(); }
    if (k === 'rect') { m.w = r.w; m.d = r.d; }
    if (k === 'circle') m.r = r.r;
    if (k === 'points') m.step = diff('step', r.step);
    if (k === 'grid') m.step = r.stride ? null : r.step;
    if (k === 'text') { m.text = r.text; m.size = diff('size', r.size); }
    if (k === 'hatch') m.gap = diff('gap', r.gap);
    return m;
  },
  // ---- 吸着 ----
  // v を、モード（auto=0.5m + 5m の磁石 / step=歩 / 1 / 5 / off）で丸める。cands は吸い付く候補（中心・枠・ほかの印の端）、tol はその距離
  snap1(v, o) {
    o = o || {};
    const mode = o.mode || 'auto', sm = o.stride || 0.625;
    let best = null;
    for (const c of o.cands || []) { const d = Math.abs(c - v); if (d <= (o.tol == null ? 0.3 : o.tol) && (best === null || d < best.d)) best = {v: c, d}; }
    if (best && mode !== 'off') return {v: best.v, hit: true};
    const g = mode === 'off' ? 0 : mode === 'step' ? sm : mode === '1' ? 1 : mode === '5' ? 5 : 0.5;
    let q = g ? Math.round(v / g) * g : v;
    if (mode === 'auto') { const m5 = Math.round(v / 5) * 5; if (Math.abs(m5 - v) <= 0.2) q = m5; }
    return {v: Math.round(q * 1000) / 1000, hit: false};
  },
  // 四角のリサイズ。r = {cx, cy, w, d}、handle = 'e' 'w' 'n' 's' 'ne' 'nw' 'se' 'sw'、p = ポインタの位置、o = {sym: 中心を固定, square: 正方形を保つ, snap: (長さ, 'w'|'d'|'x'|'y') => 値, min}
  resizeRect(r, handle, p, o) {
    o = o || {}; const sn = o.snap || ((v) => v), min = o.min == null ? 0.5 : o.min;
    let {cx, cy, w, d} = r;
    const hx = /e/.test(handle) ? 1 : /w/.test(handle) ? -1 : 0, hy = /n/.test(handle) ? 1 : /s/.test(handle) ? -1 : 0;
    if (o.sym) {
      if (hx) w = Math.max(min, sn(2 * Math.abs(p[0] - cx), 'w'));
      if (hy) d = Math.max(min, sn(2 * Math.abs(p[1] - cy), 'd'));
    } else {
      let x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - d / 2, y1 = cy + d / 2;
      if (hx > 0) x1 = Math.max(x0 + min, sn(p[0], 'x')); else if (hx < 0) x0 = Math.min(x1 - min, sn(p[0], 'x'));
      if (hy > 0) y1 = Math.max(y0 + min, sn(p[1], 'y')); else if (hy < 0) y0 = Math.min(y1 - min, sn(p[1], 'y'));
      cx = (x0 + x1) / 2; cy = (y0 + y1) / 2; w = x1 - x0; d = y1 - y0;
    }
    if (o.square && hx && hy) { const k = Math.max(w, d); if (o.sym) { w = d = k; } else { const sx = hx > 0 ? 1 : -1, sy = hy > 0 ? 1 : -1, x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - d / 2, y1 = cy + d / 2; const ax = sx > 0 ? x0 : x1, ay = sy > 0 ? y0 : y1; w = d = k; cx = ax + sx * k / 2; cy = ay + sy * k / 2; } }
    const rd = v => Math.round(v * 1000) / 1000;
    return {cx: rd(cx), cy: rd(cy), w: rd(w), d: rd(d)};
  },
  // 長さの表示（m または 歩）
  disp: {step: 0},
  len(v, F) { const u = F.type === 'football' ? '歩' : this.disp.step > 0 ? '歩' : 'm', k = F.type === 'football' ? 1 : this.disp.step > 0 ? this.disp.step : 1; return (Math.round(v / k * 10) / 10).toFixed(1) + u; },
  // 寸法の文字（「30.0m × 30.0m」）
  dimText(w, d, F) { return `${this.len(w, F)} × ${this.len(d, F)}`; },
  // ---- テンプレート（ギャラリー）----
  PRESETS: [
    {id: 'contest', name: 'マーチングコンテスト', desc: '30m枠＋20m枠・センター十字・5mポイント', field: {type: 'gym', w: 30, d: 30}},
    {id: 'basket', name: '体育館バスケコート', desc: '28m × 15m のコートの白線（センターサークル・ペイントエリア）', field: {type: 'gym', w: 28, d: 15}},
    {id: 'stage', name: 'ステージ（間口×奥行）', desc: '間口16m × 奥行10m・袖つき・センターの印', field: {type: 'stage', w: 16, d: 10, wing: 4}},
    {id: 'football', name: 'フットボール', desc: 'ヤードライン・ハッシュ・8歩ポイント', field: {type: 'football', level: 'hs'}},
    {id: 'parade', name: 'パレード道路', desc: '幅8m × 長さ60mの道路・センターの破線・両端の線', field: {type: 'floor', w: 8, d: 60}},
    {id: 'blank', name: '白紙', desc: '線のないまっさらな床（自分で引く）', field: {type: 'gym', w: 30, d: 30}},
  ],
  // テンプレートの印（モデルの形）。f = そのテンプレートの会場（{type, w, d, ...}）
  presetMarks(id, f) {
    const B = (k, o) => this.blank(k, o);
    const g1 = () => B('grid', {hidden: true, step: 1});
    switch (id) {
      case 'contest': return this.defaults({type: 'gym', w: 30, d: 30});
      case 'basket': {
        const w = f.w, d = f.d, hx = w / 2, hy = d / 2, keyW = 5.8, keyD = 4.9, m = [B('frame', {width: 0.1}), B('line', {a: [0, -hy], b: [0, hy], width: 0.07}), B('circle', {r: 1.8, at: [0, 0], width: 0.07})];
        for (const s of [-1, 1]) {
          m.push(B('rect', {w: keyD, d: keyW, at: [s * (hx - keyD / 2), 0], width: 0.07, name: s < 0 ? 'ペイントエリア（左）' : 'ペイントエリア（右）'}));
          m.push(B('circle', {r: 1.8, at: [s * (hx - keyD), 0], width: 0.05, style: 'dash'}));
        }
        m.push(B('grid'), g1());
        return m;
      }
      case 'stage': return this.defaults({type: 'stage', w: f.w, d: f.d, wing: f.wing});
      case 'football': return this.defaults({type: 'football'});
      case 'parade': {
        const w = f.w, d = f.d;
        return [B('frame', {width: 0.12, name: '道路の縁'}), B('line', {a: [0, 0], b: [0, d], style: 'dash', color: '#ffd23f', width: 0.1, name: 'センターライン'}), B('points', {step: 10}), B('grid'), g1()];
      }
      default: return [];
    }
  },
});

// ---- グリッドの表示設定（全画面で共通・保存される）----
//   mode: 'step'=1歩ごと（既定） / 'fine'=細かい / 'normal'=普通 / 'off'=オフ   pts: 5m ポイント   labels: 距離の数字
jkField.live = new Set();
jkField.cfg = {mode: 'step', pts: true, labels: true};
try { Object.assign(jkField.cfg, JSON.parse(localStorage.getItem('jk.grid') || '{}')); } catch (e) { /* 無視 */ }
jkField.setGrid = function (o) {
  Object.assign(jkField.cfg, o);
  try { localStorage.setItem('jk.grid', JSON.stringify(jkField.cfg)); } catch (e) { /* 無視 */ }
  for (const f of [...jkField.live]) f();
  try { window.dispatchEvent(new Event('jk-grid')); } catch (e) { /* 無視 */ }
};

// ================= 印刷（A4 縦・横 / 白地・モノクロでも読める） =================
// jkField.print(D, 'sets' | 'members' | 'member', who)  … #print に印刷用のページを作って window.print()
// jkField.printHtml(D, kind, who)                       … ページの HTML だけを返す
// ・白い紙に、1歩の線=薄い灰色(#d0d0d0)・4歩ごと=中間の灰色・5mの線=濃い灰色・20m/30mの枠と中央線=黒の太線
// ・人は「黒ふちの記号（セクションごとに形が違う）＋セクション色＋名前」。色が出ない印刷でも形と名前で区別できる
jkField.PRINT_SHAPES = ['circle', 'square', 'triangle', 'diamond', 'cross', 'pentagon', 'hexagon'];
jkField.symbol = function (kind, cx, cy, r, attrs) {      // 記号 1 つの SVG（cx,cy は画面座標。y 下向き）
  const a = Object.entries(attrs || {}).map(([k, v]) => `${k}="${v}"`).join(' ');
  const poly = n => { let d = ''; for (let i = 0; i < n; i++) { const t = -Math.PI / 2 + i * 2 * Math.PI / n; d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(t)).toFixed(3)} ${(cy + r * Math.sin(t)).toFixed(3)}`; } return d + 'Z'; };
  switch (kind) {
    case 'square': return `<rect x="${cx - r * 0.88}" y="${cy - r * 0.88}" width="${r * 1.76}" height="${r * 1.76}" ${a}/>`;
    case 'triangle': return `<path d="M${cx} ${cy - r * 1.1}L${cx + r * 1.0} ${cy + r * 0.8}L${cx - r * 1.0} ${cy + r * 0.8}Z" ${a}/>`;
    case 'diamond': return `<path d="M${cx} ${cy - r * 1.15}L${cx + r * 1.15} ${cy}L${cx} ${cy + r * 1.15}L${cx - r * 1.15} ${cy}Z" ${a}/>`;
    case 'cross': { const w = r * 0.42, q = r * 1.05; return `<path d="M${cx - w} ${cy - q}H${cx + w}V${cy - w}H${cx + q}V${cy + w}H${cx + w}V${cy + q}H${cx - w}V${cy + w}H${cx - q}V${cy - w}H${cx - w}Z" ${a}/>`; }
    case 'pentagon': return `<path d="${poly(5)}" ${a}/>`;
    case 'hexagon': return `<path d="${poly(6)}" ${a}/>`;
    default: return `<circle cx="${cx}" cy="${cy}" r="${r}" ${a}/>`;
  }
};
jkField.printSvg = function (D, o) {
  o = o || {};
  const F = D.field, FB = F.type === 'football', esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let ax0, ax1, ay0, ay1, x0, x1, y0, y1;                  // ax*: 描く範囲 / x*: フロア（線の範囲）
  if (FB) { x0 = -96; x1 = 96; y0 = 0; y1 = F.bsl; ax0 = -99; ax1 = 99; ay0 = -5; ay1 = F.bsl + 3; }
  else if (F.type === 'gym') { x0 = -F.w / 2; x1 = F.w / 2; y0 = -F.d / 2; y1 = F.d / 2; ax0 = x0 - 3.6; ax1 = x1 + 3.6; ay0 = y0 - 3; ay1 = y1 + 2.4; }
  else { x0 = -F.w / 2; x1 = F.w / 2; y0 = 0; y1 = F.d; const wg = F.type === 'stage' ? F.wing : 0; ax0 = x0 - wg - 3.6; ax1 = x1 + wg + 3.6; ay0 = -3; ay1 = F.d + 2; }
  const W = ax1 - ax0, H = ay1 - ay0, cssW = o.cssW || Math.min(1000, 640 * W / H), kpx = cssW / W, u = 1 / kpx;   // u = 1 css px（フィールド単位）
  const Yf = y => ay1 - y;
  const FLm = jkField.floor, MK = F.marks || [], um = FLm.um(F), major = FLm.major(F);
  const AR = F.area || {x0, x1, y0, y1}, RM = F.room || AR;
  const PX0 = Math.max(RM.x0, ax0), PX1 = Math.min(RM.x1, ax1), PY0 = Math.max(RM.y0, ay0), PY1 = Math.min(RM.y1, ay1);   // 紙に載る範囲（格子はここまで続く）
  const P = {c: ''};
  const ln = (c, xa, ya, xb, yb) => { P[c] += `M${+xa.toFixed(3)} ${+Yf(ya).toFixed(3)}L${+xb.toFixed(3)} ${+Yf(yb).toFixed(3)}`; };
  const light = c => { const h = String(c).replace('#', ''), v = h.length === 3 ? h.split('').map(z => z + z).join('') : h; const r = parseInt(v.slice(0, 2), 16), gg = parseInt(v.slice(2, 4), 16), bb = parseInt(v.slice(4, 6), 16); return !(r >= 0) || (r * 0.299 + gg * 0.587 + bb * 0.114) / 255 > 0.8; };
  const inkOf = c => (light(c) ? '#000' : c);                    // 白いテープは、紙では黒で描く
  const dashOf = st => (st === 'dash' ? 'stroke-dasharray="7 4"' : st === 'dot' ? 'stroke-dasharray="1.6 3.6"' : '');
  const twOf = m => Math.max(1, Math.min(4.5, m.width / um * kpx * 1.6));
  const stroke = (d, c, w, extra) => d ? `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" vector-effect="non-scaling-stroke" ${extra || ''}/>` : '';
  let g = `<rect x="${ax0}" y="0" width="${W}" height="${H}" fill="#fff"/>`;
  if (F.type === 'stage') {      // 袖（舞台の左右）はうすい灰色
    g += `<rect x="${x0 - F.wing}" y="${Yf(y1)}" width="${F.w + F.wing * 2}" height="${y1 - y0}" fill="#efefef"/><rect x="${x0}" y="${Yf(y1)}" width="${F.w}" height="${y1 - y0}" fill="#fff"/>`;
    g += `<text x="${x0 - F.wing / 2}" y="${Yf(y1 - 0.9)}" font-size="${10 * u}" font-family="sans-serif" fill="#555" text-anchor="middle">下手袖</text><text x="${x1 + F.wing / 2}" y="${Yf(y1 - 0.9)}" font-size="${10 * u}" font-family="sans-serif" fill="#555" text-anchor="middle">上手袖</text>`;
    g += stroke(`M${x0 - F.wing} ${Yf(y0)}H${x1 + F.wing}M${x0 - F.wing} ${Yf(y1)}H${x1 + F.wing}`, '#555', 1.2);
  }
  const fsM = 10.5 * u;
  const lineP = (xa, ya, xb, yb) => `M${+xa.toFixed(3)} ${+Yf(ya).toFixed(3)}L${+xb.toFixed(3)} ${+Yf(yb).toFixed(3)}`;
  const rectP = (a, b, c, d) => lineP(a, b, c, b) + lineP(c, b, c, d).slice(0) + lineP(c, d, a, d) + lineP(a, d, a, b);
  const strokeTape = (d, m, extra) => stroke(d, inkOf(m.color), twOf(m), `stroke-linejoin="miter" stroke-linecap="square" ${dashOf(m.style)} ${extra || ''}`);
  for (const m of MK) {
    if (!m.visible) continue;
    const ink = inkOf(m.color);
    switch (m.kind) {
      case 'frame': g += strokeTape(rectP(AR.x0, AR.y0, AR.x1, AR.y1), m); break;
      case 'rect': { const r = FLm.rectOf(m, F); g += strokeTape(rectP(r[0], r[1], r[2], r[3]), m); break; }
      case 'cross': g += strokeTape(lineP(m.at[0], AR.y0, m.at[0], AR.y1) + lineP(AR.x0, m.at[1], AR.x1, m.at[1]), m); break;
      case 'line': g += strokeTape(lineP(m.a[0], m.a[1], m.b[0], m.b[1]), m); break;
      case 'circle': g += `<circle cx="${m.at[0]}" cy="${Yf(m.at[1])}" r="${m.r}" fill="none" stroke="${ink}" stroke-width="${twOf(m)}" vector-effect="non-scaling-stroke" ${dashOf(m.style)}/>`; break;
      case 'point': { const ar = 0.3 / um; g += stroke(`M${m.at[0] - ar} ${Yf(m.at[1])}H${m.at[0] + ar}M${m.at[0]} ${Yf(m.at[1]) - ar}V${Yf(m.at[1]) + ar}`, ink, 1.6); break; }
      case 'text': g += `<text x="${m.at[0]}" y="${Yf(m.at[1])}" font-size="${m.size}" font-family="sans-serif" font-weight="700" fill="${ink}" stroke="#fff" stroke-width="${2.4}" paint-order="stroke" vector-effect="non-scaling-stroke" text-anchor="middle" dominant-baseline="central">${esc(m.text)}</text>`; break;
      case 'hatch': {
        const r = FLm.rectOf(m, F), gp = Math.max(m.gap, 4 * u); let d = '';
        for (const q of FLm.hatchSegs(r[0], r[1], r[2], r[3], gp)) d += lineP(q[0], q[1], q[2], q[3]);
        g += stroke(d, light(m.color) ? '#555' : m.color, 0.9, dashOf(m.style === 'solid' ? 'solid' : m.style)) + strokeTape(rectP(r[0], r[1], r[2], r[3]), Object.assign({}, m, {width: 0.05, color: light(m.color) ? '#555' : m.color}));
        break;
      }
      case 'points': {
        const S = m.step, ext = m.outside ? {x0: PX0, x1: PX1, y0: PY0, y1: PY1} : AR, ar = 3.2 * u;
        let din = '', dout = '';
        for (let i = Math.ceil(ext.x0 / S - 1e-9); i <= Math.floor(ext.x1 / S + 1e-9); i++) for (let j = Math.ceil(ext.y0 / S - 1e-9); j <= Math.floor(ext.y1 / S + 1e-9); j++) {
          const cx = i * S, cy = Yf(j * S), inside = cx >= AR.x0 - 1e-9 && cx <= AR.x1 + 1e-9 && j * S >= AR.y0 - 1e-9 && j * S <= AR.y1 + 1e-9, dd = `M${cx - ar} ${cy}H${cx + ar}M${cx} ${cy - ar}V${cy + ar}`;
          if (inside) din += dd; else dout += dd;
        }
        g += stroke(din, ink, 1.1) + stroke(dout, ink, 1.1, `stroke-opacity="${FLm.OUT}"`);
        break;
      }
      case 'grid': {
        const ext = m.outside ? {x0: PX0, x1: PX1, y0: PY0, y1: PY1} : AR, A = {minor: 0.17, group: 0.33, major: 0.55};
        const kpS = m.step * kpx, thin = m.stride ? ((major / m.step) % 3 < 1e-9 && (major / m.step) % 4 > 1e-9 ? [1, 3, 6, 12, 24] : [1, 2, 4, 8, 16]).find(t => kpS * t >= 7) || 24 : (kpS >= 7 ? 1 : 0);
        const D = {minor: ['', ''], group: ['', ''], major: ['', '']};
        for (const vert of [true, false]) {
          const lo = vert ? ext.x0 : ext.y0, hi = vert ? ext.x1 : ext.y1, alo = vert ? AR.x0 : AR.y0, ahi = vert ? AR.x1 : AR.y1, olo = vert ? ext.y0 : ext.x0, ohi = vert ? ext.y1 : ext.x1, ilo = vert ? AR.y0 : AR.x0, ihi = vert ? AR.y1 : AR.x1;
          for (const q of FLm.gridValues(m, F, lo, hi)) {
            if (q.tier !== 'major' && (!thin || Math.round(q.v / m.step) % thin)) continue;
            const seg = (u0, u1, o) => { if (u1 > u0 + 1e-9) D[q.tier][o] += vert ? lineP(q.v, u0, q.v, u1) : lineP(u0, q.v, u1, q.v); };
            if (q.v >= alo - 1e-9 && q.v <= ahi + 1e-9) { seg(ilo, ihi, 0); seg(olo, ilo, 1); seg(ihi, ohi, 1); } else seg(olo, ohi, 1);
          }
        }
        const gk = light(m.color) ? '#000' : m.color;
        for (const t of ['minor', 'group', 'major']) g += stroke(D[t][0], gk, t === 'major' ? 0.9 : 0.6, `stroke-opacity="${A[t]}" ${dashOf(m.style)}`) + stroke(D[t][1], gk, t === 'major' ? 0.9 : 0.6, `stroke-opacity="${A[t] * FLm.OUT}" ${dashOf(m.style)}`);
        break;
      }
      case 'venue':
        if (FB) { P.c = ''; ln('c', x0, y0, x1, y0); ln('c', x1, y0, x1, y1); ln('c', x1, y1, x0, y1); ln('c', x0, y1, x0, y0); for (let k = -9; k <= 9; k++) ln('c', k * 8, y0, k * 8, y1); g += stroke(P.c, ink, 1.6, 'stroke-linejoin="miter"'); }
        else if (F.type === 'stage') g += stroke(`M${x0} ${Yf(y0)}V${Yf(y1)}M${x1} ${Yf(y0)}V${Yf(y1)}M0 ${Yf(y0)}V${Yf(y1)}`, '#000', 1.1) + stroke(`M${x0 - F.wing} ${Yf(y0)}H${x1 + F.wing}`, '#000', 2.6);
        break;
      default: break;
    }
    if (m.label && m.kind !== 'points') { const q = FLm.dimLabel(m, F); if (q) g += `<text x="${q.x}" y="${Yf(q.y) + q.dy * u}" font-size="${fsM}" font-family="sans-serif" font-weight="700" fill="#000" stroke="#fff" stroke-width="2.4" paint-order="stroke" vector-effect="non-scaling-stroke" text-anchor="middle" dominant-baseline="central">${esc(q.text)}</text>`; }
  }
  // 距離の数字（中心からの m / football は前のラインからの歩数）
  const fs = 10.5 * u, tx = (x, y, s, extra) => `<text x="${x}" y="${y}" ${/font-size/.test(extra || '') ? '' : `font-size="${fs}"`} font-family="sans-serif" font-weight="700" fill="#000" text-anchor="middle" dominant-baseline="central" ${extra || ''}>${esc(s)}</text>`;
  if (o && o.bare) { /* 縮小表示（テンプレートの見本）: 数字や「客席」などの文字は省く */ } else if (FB) {
    for (let k = -10; k <= 10; k++) { const yl = 50 - Math.abs(k) * 5; if (yl % 10 === 0 && yl > 0) { g += tx(k * 8, Yf(9), String(yl), `font-size="${3.4}" fill="#9a9a9a"`) + tx(k * 8, Yf(F.bsl - 9), String(yl), `font-size="${3.4}" fill="#9a9a9a" transform="rotate(180 ${k * 8} ${Yf(F.bsl - 9)})"`); } }
    for (let j = 0; j * 8 <= F.bsl; j++) g += tx(x1 + 2.6, Yf(j * 8), String(j * 8), `font-size="${fs}"`);
    g += tx(0, Yf(-2.8), '▼ 客席（フロントサイドライン）', `font-size="${fs * 1.1}"`);
  } else {
    const gym = F.type === 'gym';
    for (let i = Math.ceil(x0 / 5 - 1e-9); i <= Math.floor(x1 / 5 + 1e-9); i++) g += tx(i * 5, Yf(y0 - 1.5), String(Math.abs(i * 5)) + (i === 0 && gym ? 'm' : ''));
    for (let j = Math.ceil(y0 / 5 - 1e-9); j <= Math.floor(y1 / 5 + 1e-9); j++) g += tx(x1 + 1.9, Yf(j * 5), String(gym ? Math.abs(j * 5) : j * 5) + (j === 0 && gym ? 'm' : ''));
    g += `<text x="${x0 - 0.4}" y="${Yf(y0 - 1.5)}" font-size="${fs}" font-family="sans-serif" fill="#000" text-anchor="end" dominant-baseline="central">下手</text><text x="${x1 + 0.4}" y="${Yf(y0 - 1.5)}" font-size="${fs}" font-family="sans-serif" fill="#000" text-anchor="start" dominant-baseline="central">上手</text>`;
    g += tx(0, Yf(y0 - 2.5), '▼ 客席', `font-size="${fs * 1.1}"`);
    g += `<text x="${x1 + 1.9}" y="${Yf(y1 + 1.4)}" font-size="${fs}" font-family="sans-serif" fill="#000" text-anchor="middle">奥</text>`;
  }
  // 人
  const r = FB ? 0.95 : 0.36, secOf = p => D.sections[D.performers[p].sec], shapeOf = p => jkField.PRINT_SHAPES[D.performers[p].sec % jkField.PRINT_SHAPES.length];
  const sym = (p, pos, rr, w) => jkField.symbol(shapeOf(p), pos[0], Yf(pos[1]), rr, {fill: secOf(p).color, stroke: '#000', 'stroke-width': w || 1.2, 'vector-effect': 'non-scaling-stroke'});
  const placed = [];
  const lab = (p, pos, size) => {      // 名前は、ほかの名前と重ならない位置（上→下→さらに上・下）に置く
    const id = D.performers[p].id, w = id.length * size * 0.62, h = size * 1.05, cx = pos[0];
    for (const off of [1.55, -1.7, 2.7, -2.8, 3.8, -3.9]) {
      const cy = Yf(pos[1]) - r * off, bx = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
      if (placed.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
      placed.push(bx);
      return `<text x="${cx}" y="${cy}" font-size="${size}" font-family="sans-serif" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="#000" stroke="#fff" stroke-width="2.4" paint-order="stroke" vector-effect="non-scaling-stroke">${esc(id)}</text>`;
    }
    return '';
  };
  if (o.who != null && o.who >= 0) {
    const who = o.who, pp = D.sets.map(s => s.pos[who]);
    for (let p = 0; p < D.performers.length; p++) if (p !== who) g += jkField.symbol(shapeOf(p), D.sets[o.k || 0].pos[p][0], Yf(D.sets[o.k || 0].pos[p][1]), r * 0.62, {fill: '#fff', stroke: '#9a9a9a', 'stroke-width': 0.8, 'vector-effect': 'non-scaling-stroke'});
    g += stroke(pp.map((q, i) => `${i ? 'L' : 'M'}${q[0]} ${Yf(q[1])}`).join(''), '#000', 1.6, 'stroke-dasharray="6 4"');
    pp.forEach((q, i) => {
      const nr = jkField.nearest(F, q[0], q[1]);                       // 自分の 5m ポイント: 丸で囲む
      if (nr) g += `<circle cx="${nr[0]}" cy="${Yf(nr[1])}" r="${r * 2.1}" fill="none" stroke="#000" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`;
    });
    pp.forEach((q, i) => { g += sym(who, q, r * 1.7, 1.8); g += `<text x="${q[0]}" y="${Yf(q[1]) - r * 2.5}" font-size="${12 * u}" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="#000" stroke="#fff" stroke-width="3" paint-order="stroke" vector-effect="non-scaling-stroke">${esc(D.sets[i].name)}</text>`; });
  } else {
    const pos = o.pos || D.sets[o.k || 0].pos, size = (FB ? 1.9 : 0.52);
    for (let p = 0; p < pos.length; p++) g += sym(p, pos[p], r);
    if (o.labels !== false) for (let p = 0; p < pos.length; p++) g += lab(p, pos[p], size);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ax0} 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;display:block;max-height:${o.maxH || '165mm'}" role="img">${g}</svg>`;
};
jkField.nearest = function (F, x, y) {
  const FB = F.type === 'football', M = FB ? 8 : 5;
  let x0, x1, y0, y1;
  if (FB) { x0 = -96; x1 = 96; y0 = 0; y1 = F.bsl; } else if (F.type === 'gym') { x0 = -F.w / 2; x1 = F.w / 2; y0 = -F.d / 2; y1 = F.d / 2; } else { x0 = -F.w / 2; x1 = F.w / 2; y0 = 0; y1 = F.d; }
  const cl = (v, lo, hi) => Math.max(Math.ceil(lo / M - 1e-9) * M, Math.min(Math.floor(hi / M + 1e-9) * M, Math.round(v / M) * M));
  return [cl(x, x0, x1), cl(y, y0, y1)];
};
jkField.printLegend = function (D) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), FB = D.field.type === 'football';
  const items = D.sections.map((s, i) => {
    const cnt = D.performers.filter(p => p.sec === i).length;
    return `<span class="lg"><svg width="16" height="16" viewBox="0 0 16 16">${jkField.symbol(jkField.PRINT_SHAPES[i % jkField.PRINT_SHAPES.length], 8, 8, 6, {fill: s.color, stroke: '#000', 'stroke-width': 1.2})}</svg>${esc(s.label)}（${cnt}）</span>`;
  }).join('');
  const st = FB ? '1歩 = 22.5インチ（8 to 5）' : `1歩 = ${Math.round((D.field.stride_m || 0.625) * 1000) / 10}cm（5m = ${Math.round(500 / ((D.field.stride_m || 0.625) * 100) * 10) / 10}歩）`;
  return `<div class="lgs">${items}</div><div class="lgn">${st} ／ 線: 薄い灰=1歩　中間の灰=${FB ? '4' : '4'}歩ごと　濃い灰=${FB ? '8歩（5ヤード）' : '5m'}　黒の太線=${FB ? 'サイドライン・エンドライン' : '30m・20mの枠と中央線'} ／ +印=${FB ? '8歩' : '5m'}ポイント</div>`;
};
jkField.printHtml = function (D, kind, who) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), FB = D.field.type === 'football';
  const legend = jkField.printLegend(D);
  const sheet = i => {
    const p = D.performers[i], sec = D.sections[p.sec];
    const rows = D.dots[i].map((d, k) => `<tr><td class="k">${esc(D.sets[k].name)}</td><td>${k ? D.sets[k].counts : '—'}</td><td class="pos">${esc(d.h)}</td><td class="pos">${esc(d.v)}</td><td>${esc(d.face)}</td><td>${esc(d.step)}</td></tr>`).join('');
    return `<section class="pg port"><h3><svg width="22" height="22" viewBox="0 0 22 22" style="vertical-align:-5px">${jkField.symbol(jkField.PRINT_SHAPES[p.sec % jkField.PRINT_SHAPES.length], 11, 11, 8, {fill: sec.color, stroke: '#000', 'stroke-width': 1.4})}</svg> ${esc(p.id)}（${esc(sec.label)}） — ${esc(D.name)}</h3>${jkField.printSvg(D, {who: i, maxH: '118mm', cssW: FB ? 700 : 520})}${legend}<table class="dt"><tr><th>セット</th><th>カウント</th><th>左右（${FB ? 'ヤードライン' : 'センター'}から）</th><th>前後</th><th>向き</th><th>歩幅</th></tr>${rows}</table></section>`;
  };
  const setPage = k => {
    const s = D.sets[k];
    return `<section class="pg land"><h3>${esc(D.name)} ― セット ${esc(s.name)}${k ? `（${s.counts}カウントで移動${s.hold ? '＋ホールド' + s.hold : ''}）` : '（開始位置）'}</h3>${jkField.printSvg(D, {k})}${legend}</section>`;
  };
  if (kind === 'sets') return D.sets.map((_, k) => setPage(k)).join('');
  if (kind === 'member') return sheet(who);
  return D.performers.map((_, i) => sheet(i)).join('');
};
jkField.PRINT_CSS = `@media print{
  @page{margin:9mm}
  html,body{background:#fff!important;color:#000!important}
  body>*:not(#print){display:none!important}
  #print{display:block!important}
  #print *{box-sizing:border-box}
  #print .pg{break-after:page;page-break-after:always;font-family:system-ui,"Hiragino Sans","Noto Sans JP",sans-serif;color:#000}
  #print .pg:last-child{break-after:auto;page-break-after:auto}
  #print .pg.land{page:jkland} #print .pg.port{page:jkport}
  #print h3{margin:0 0 3mm;font-size:13pt}
  #print svg{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  #print .lgs{display:flex;flex-wrap:wrap;gap:1mm 5mm;margin:2.5mm 0 1mm;font-size:9pt}
  #print .lg svg{vertical-align:-3px;margin-right:1mm}
  #print .lgn{font-size:8pt;color:#333;margin-bottom:2mm}
  #print table.dt{border-collapse:collapse;width:100%;font-size:10pt;margin-top:2mm}
  #print table.dt th{background:#eee!important;border:1px solid #000;padding:1.2mm 1.6mm;text-align:left;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  #print table.dt td{border:1px solid #777;padding:1.2mm 1.6mm;vertical-align:top;color:#000}
  #print table.dt td.k{font-weight:800;font-size:12pt}
  #print table.dt td.pos{font-weight:700;font-size:11pt}
}
@page jkland{size:A4 landscape;margin:8mm}
@page jkport{size:A4 portrait;margin:10mm}`;
jkField.print = function (D, kind, who) {
  const box = document.getElementById('print'); if (!box) return;
  let st = document.getElementById('jkprintcss'); if (!st) { st = document.createElement('style'); st.id = 'jkprintcss'; st.textContent = jkField.PRINT_CSS; document.head.appendChild(st); }
  box.innerHTML = jkField.printHtml(D, kind, who);
  const done = () => { box.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
};
