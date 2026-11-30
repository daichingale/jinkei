// フロア／ライン エディター: 床の印（30m・20m の枠・十字・5m ポイント・格子・線・四角・円・点・文字・斜線）を、
// フィールドの上で直接つかんで編集する。保存はショーの floor { … } ブロック（src/floor.rs / web/engine.js）。
//   表示メニュー →「フロア／ラインを編集」・コマンド検索・Ctrl+K・日本語の指示（「20mの線を赤にして」）から開く。
//   右のインスペクタのタブ（スマホは下のシート）に、レイヤーの一覧とテンプレートギャラリー。
//   フィールド上: 四角の辺・角をつかんで大きさを変える（0.5m・歩・5m に吸着し、「30.0m × 30.0m」と寸法が出る）、ドラッグで移動。
//   1 回の編集 = 元に戻す 1 回（editor.html の編集の仕組み: M を書き換えて edited()）。計算は jkField.floor（field2d.js）。
(function () {
'use strict';
if (typeof jkField === 'undefined' || !jkField.floor || typeof M === 'undefined' || !window.jkUI) return;
const FL = jkField.floor;
const $$ = id => document.getElementById(id);
const clone = v => JSON.parse(JSON.stringify(v));
const E = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const isMob = () => document.documentElement.classList.contains('mp');
const KEY = 'jk.floor.ed';
const FE = window.JKFL = {on: false, sel: -1, tool: 'select', snap: 'auto', unit: 'm', origin: true, grid: false, clip: null, pane: null, D: null, guides: [], ghost: null};
try { Object.assign(FE, JSON.parse(localStorage.getItem(KEY) || '{}'), {on: false, sel: -1, tool: 'select', D: null}); } catch (e) { /* 無視 */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({snap: FE.snap, unit: FE.unit, origin: FE.origin})); } catch (e) { /* 無視 */ } };
const say = (m, kind) => { try { $$('info').textContent = m; } catch (e) { /* 無視 */ } if (window.uxToast) uxToast(m, kind || 'info'); };
const ready = () => !!(M && R && R.data && R.data.field && R.data.field.marks);
const RF = () => R.data.field;
const RM = () => RF().marks;
const FB = () => RF().type === 'football';
const strideM_ = () => RF().stride_m || 0.625;
const uk = () => (FB() ? 1 : FE.unit === 'step' ? strideM_() : 1);          // 入力欄の 1 目盛りは何 m（football は歩のまま）
const uName = () => (FB() || FE.unit === 'step' ? '歩' : 'm');
const dsp = v => String(Math.round(v / uk() * 100) / 100);
const syncDisp = () => { FL.disp.step = !FB() && FE.unit === 'step' ? strideM_() : 0; };
const nameOf = i => FL.nameOf(RM()[i], RF());
const KIND_JA = {frame: 'フロア枠', rect: '四角', cross: '十字', points: 'ポイント', grid: '格子', line: '線', circle: '円', point: '点', text: '文字', hatch: '斜線', venue: '会場のライン'};
const KIND_ICON = {
  frame: '<rect x="3" y="3" width="16" height="16"/>', rect: '<rect x="4" y="5" width="14" height="12" stroke-dasharray="0"/>', cross: '<path d="M11 3v16M3 11h16"/>',
  points: '<path d="M6 3v6M3 6h6M15 13v6M12 16h6" />', grid: '<path d="M3 7h16M3 15h16M7 3v16M15 3v16" opacity=".8"/>', line: '<path d="M3 17L19 5"/>', circle: '<circle cx="11" cy="11" r="7"/>',
  point: '<path d="M11 4v14M4 11h14"/><circle cx="11" cy="11" r="1.6"/>', text: '<path d="M5 5h12M11 5v13M8 18h6"/>', hatch: '<rect x="4" y="5" width="14" height="12"/><path d="M4 12L11 5M4 17L16 5M9 17l9-9M14 17l4-4"/>', venue: '<path d="M3 4h16v14H3zM11 4v14"/>', select: '<path d="M5 3l11 8-5 1.4 2.6 5-2.2 1.2-2.6-5L5 17z"/>',
};
const ico = (k, n) => `<svg viewBox="0 0 22 22" width="${n || 18}" height="${n || 18}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${KIND_ICON[k] || ''}</svg>`;

// ================= 編集（M と、計算済みの R の両方に同じ値を入れる）=================
function mat() {                                  // 標準の印のままなら、いまの印をモデルに書き出す（ここから floor ブロックができる）
  if (!M.floor) M.floor = {size: null, marks: RM().map(r => FL.toModel(r, RF()))};
  return M.floor;
}
function patch(i, o) {
  mat(); const m = M.floor.marks[i], r = RM()[i]; if (!m || !r) return;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (k === 'visible') { m.hidden = !v; r.visible = !!v; }
    else if (k === 'step' && r.kind === 'grid') { m.step = v; r.step = v === null ? (FB() ? 1 : strideM_()) : v; r.stride = v === null; }
    else { m[k] = clone(v); r[k] = clone(v); }
  }
}
const live = () => { if (FLD) FLD.redraw(); drawOv(); };
function commit(msg) { edited(true); live(); renderPanel(); if (msg) say(msg); }
function addMark(m, msg) {
  mat(); M.floor.marks.push(m); RM().push(FL.resolve(m, RF()));
  FE.sel = RM().length - 1; commit(msg);
}
function removeMark(i) {
  mat(); M.floor.marks.splice(i, 1); RM().splice(i, 1);
  FE.sel = Math.min(FE.sel, RM().length - 1); if (FE.sel === i) FE.sel = -1; commit(`${KIND_JA[M.floor.marks[0] ? '' : ''] || ''}`.trim() ? '' : '削除しました');
}
function setSize(w, d, wing) {
  const f = M.field; if (!f || f.type === 'football') return;
  f.w = +w; f.d = +d; if (wing != null && f.type === 'stage') f.wing = +wing;
  if (M.floor && M.floor.size) M.floor.size = [+w, +d];
  commit();
}

// ================= 吸着 =================
function cands(axis, skip) {                      // 吸い付く先: 原点・演技エリアの端・ほかの印の端や中心
  const A = RF().area, o = new Set([0, axis === 0 ? A.x0 : A.y0, axis === 0 ? A.x1 : A.y1, axis === 0 ? (A.x0 + A.x1) / 2 : (A.y0 + A.y1) / 2]);
  RM().forEach((m, i) => {
    if (i === skip || !m.visible) return;
    if (m.kind === 'rect') { const r = FL.rectOf(m, RF()); o.add(axis === 0 ? r[0] : r[1]); o.add(axis === 0 ? r[2] : r[3]); o.add(m.at[axis]); }
    else if (m.kind === 'line') { o.add(m.a[axis]); o.add(m.b[axis]); }
    else if (m.kind === 'circle' || m.kind === 'point' || m.kind === 'cross') o.add(m.at[axis]);
  });
  return [...o];
}
const pxu = () => { const m = svg.getScreenCTM(); return m && m.a ? 1 / m.a : 0.05; };
function sn(v, axis, noSnap, skip) {              // 1 つの座標を吸着（ガイド線も覚える）
  const r = FL.snap1(v, {mode: noSnap ? 'off' : FE.snap, stride: strideM_() / (RF().stride_m ? 1 : 1), cands: noSnap ? [] : cands(axis, skip), tol: Math.min(0.5, 8 * pxu())});
  if (r.hit) FE.guides.push([axis, r.v]);
  return r.v;
}
const snapP = (p, e, skip) => [sn(p[0], 0, e && e.shiftKey, skip), sn(p[1], 1, e && e.shiftKey, skip)];
const snapLen = (v, e) => FL.snap1(v, {mode: e && e.shiftKey ? 'off' : FE.snap, stride: strideM_(), tol: 0}).v;

// ================= 当たり判定 =================
const dSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0; return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
function hit(p) {
  const tol = (isMob() ? 14 : 9) * pxu(), F = RF(), ms = RM();
  for (let i = ms.length - 1; i >= 0; i--) {
    const m = ms[i]; if (!m.visible) continue;
    const rectHit = r => Math.min(dSeg(p, [r[0], r[1]], [r[2], r[1]]), dSeg(p, [r[2], r[1]], [r[2], r[3]]), dSeg(p, [r[2], r[3]], [r[0], r[3]]), dSeg(p, [r[0], r[3]], [r[0], r[1]])) <= tol;
    if (m.kind === 'frame' && rectHit(FL.rectOf(m, F))) return i;
    if (m.kind === 'rect' && rectHit(FL.rectOf(m, F))) return i;
    if (m.kind === 'hatch') { const r = FL.rectOf(m, F); if (rectHit(r) || (p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3])) return i; }
    if (m.kind === 'cross' && (Math.abs(p[0] - m.at[0]) <= tol || Math.abs(p[1] - m.at[1]) <= tol) && p[0] >= F.area.x0 - tol && p[0] <= F.area.x1 + tol && p[1] >= F.area.y0 - tol && p[1] <= F.area.y1 + tol) return i;
    if (m.kind === 'line' && dSeg(p, m.a, m.b) <= tol) return i;
    if (m.kind === 'circle' && Math.abs(Math.hypot(p[0] - m.at[0], p[1] - m.at[1]) - m.r) <= tol) return i;
    if (m.kind === 'point' && Math.hypot(p[0] - m.at[0], p[1] - m.at[1]) <= tol * 1.4) return i;
    if (m.kind === 'text') { const w = Math.max(1, m.text.length) * m.size * 0.62 / 2 + tol, h = m.size * 0.7 + tol; if (Math.abs(p[0] - m.at[0]) <= w && Math.abs(p[1] - m.at[1]) <= h) return i; }
  }
  return -1;
}

// ================= フィールド上の表示（選択・ハンドル・寸法・原点）=================
let ov = null;
function ovEl() {
  if (!FLD) return null;
  if (!ov || !ov.isConnected) { ov = FLD.el('g', {id: 'Lflov'}); ov.style.touchAction = 'none'; }
  else if (ov.parentNode.lastChild !== ov) ov.parentNode.appendChild(ov);
  return ov;
}
const HCUR = {e: 'ew-resize', w: 'ew-resize', n: 'ns-resize', s: 'ns-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize'};
function handlesOf(i) {                          // 選んだ印のハンドル [{h, x, y}]
  const m = RM()[i], F = RF(), out = [];
  if (!m || m.locked) return out;
  const rectH = (r, only) => { const [x0, y0, x1, y1] = r, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; const all = [['nw', x0, y1], ['ne', x1, y1], ['sw', x0, y0], ['se', x1, y0], ['n', cx, y1], ['s', cx, y0], ['w', x0, cy], ['e', x1, cy]]; return all.filter(q => !only || only.includes(q[0])).map(q => ({h: q[0], x: q[1], y: q[2]})); };
  if (m.kind === 'frame') return rectH(FL.rectOf(m, F), F.type === 'gym' ? null : ['n', 'e', 'w', 'ne', 'nw']);
  if (m.kind === 'rect' || m.kind === 'hatch') { out.push(...rectH(FL.rectOf(m, F))); if (m.kind === 'rect') out.push({h: 'c', x: m.at[0], y: m.at[1]}); return out; }
  if (m.kind === 'line') return [{h: 'a', x: m.a[0], y: m.a[1]}, {h: 'b', x: m.b[0], y: m.b[1]}];
  if (m.kind === 'circle') return [{h: 'r', x: m.at[0] + m.r, y: m.at[1]}, {h: 'c', x: m.at[0], y: m.at[1]}];
  if (m.kind === 'point' || m.kind === 'text' || m.kind === 'cross') return [{h: 'c', x: m.at[0], y: m.at[1]}];
  return out;
}
function outlineOf(m, F) {                       // 選んだ印の枠（青い点線）の SVG パス（フィールド座標）
  const Y = FLD.Y, P = (x, y) => `${x} ${Y(y)}`;
  if (m.kind === 'frame' || m.kind === 'rect' || m.kind === 'hatch') { const r = FL.rectOf(m, F); return `M${P(r[0], r[1])}L${P(r[2], r[1])}L${P(r[2], r[3])}L${P(r[0], r[3])}Z`; }
  if (m.kind === 'line') return `M${P(m.a[0], m.a[1])}L${P(m.b[0], m.b[1])}`;
  if (m.kind === 'cross') return `M${P(m.at[0], F.area.y0)}L${P(m.at[0], F.area.y1)}M${P(F.area.x0, m.at[1])}L${P(F.area.x1, m.at[1])}`;
  return '';
}
function dimOf(m, F, ghost) {                    // 寸法の文字と位置
  if (ghost) return {x: (ghost.x0 + ghost.x1) / 2, y: ghost.y1, t: FL.dimText(ghost.x1 - ghost.x0, ghost.y1 - ghost.y0, F)};
  if (m.kind === 'frame' || m.kind === 'rect' || m.kind === 'hatch') { const r = FL.rectOf(m, F); return {x: (r[0] + r[2]) / 2, y: r[3], t: FL.dimText(r[2] - r[0], r[3] - r[1], F)}; }
  if (m.kind === 'line') return {x: (m.a[0] + m.b[0]) / 2, y: (m.a[1] + m.b[1]) / 2, t: `長さ ${FL.len(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), F)}`};
  if (m.kind === 'circle') return {x: m.at[0], y: m.at[1] + m.r, t: `半径 ${FL.len(m.r, F)}（直径 ${FL.len(m.r * 2, F)}）`};
  if (m.kind === 'point' || m.kind === 'text' || m.kind === 'cross') return {x: m.at[0], y: m.at[1], t: `(${FL.len(m.at[0], F).replace(/[m歩]$/, '')}, ${FL.len(m.at[1], F)})`};
  return null;
}
function drawOv() {
  const g = ovEl(); if (!g) return;
  g.replaceChildren();
  if (!FE.on || !ready()) return;
  const u = pxu(), F = RF(), Y = FLD.Y, mob = isMob(), hr = (mob ? 11 : 6) * u, hit_ = (mob ? 20 : 12) * u;
  const el = (t, a, p) => FLD.el(t, a, p || g);
  const label = (x, y, text, dy) => { const w = (text.length * 6.8 + 14) * u, h = 19 * u, ty = Y(y) + (dy == null ? -16 : dy) * u; el('rect', {x: x - w / 2, y: ty - h / 2, width: w, height: h, rx: 5 * u, fill: '#0b1020', 'fill-opacity': 0.88, stroke: '#4da3ff', 'stroke-width': u, 'pointer-events': 'none'}); const t = el('text', {x, y: ty, 'font-size': 12 * u, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#fff', 'font-weight': 700, 'font-family': 'system-ui,sans-serif', 'pointer-events': 'none'}); t.textContent = text; };
  if (FE.origin) {                               // 原点（0, 0）の印
    const o = [0, 0], r = 9 * u;
    el('circle', {cx: 0, cy: Y(0), r, fill: 'none', stroke: '#ff6b6b', 'stroke-width': 1.4 * u, 'pointer-events': 'none'});
    el('path', {d: `M${-r * 1.7} ${Y(0)}H${r * 1.7}M0 ${Y(0) - r * 1.7}V${Y(0) + r * 1.7}`, stroke: '#ff6b6b', 'stroke-width': 1.4 * u, 'pointer-events': 'none'});
    const t = el('text', {x: r * 1.9, y: Y(0) - r * 1.1, 'font-size': 10.5 * u, fill: '#ffb4b4', 'font-weight': 700, 'font-family': 'system-ui,sans-serif', 'paint-order': 'stroke', stroke: '#000', 'stroke-width': 3 * u, 'pointer-events': 'none'}); t.textContent = F.type === 'gym' ? '原点（中心）' : '原点';
  }
  for (const [ax, v] of FE.guides) {            // 吸着のガイド線
    el('path', {d: ax === 0 ? `M${v} ${Y(F.room.y0)}V${Y(F.room.y1)}` : `M${F.room.x0} ${Y(v)}H${F.room.x1}`, stroke: '#ff6b6b', 'stroke-width': u, 'stroke-dasharray': `${4 * u} ${3 * u}`, 'pointer-events': 'none', opacity: 0.8});
  }
  const D = FE.D, m = RM()[FE.sel];
  if (D && D.kind === 'create' && D.b) {          // 作っている途中の形
    const a = D.a, b = D.b, st = {fill: 'none', stroke: '#4da3ff', 'stroke-width': 2 * u, 'stroke-dasharray': `${5 * u} ${3 * u}`, 'pointer-events': 'none'};
    if (D.tool === 'line') { el('path', Object.assign({d: `M${a[0]} ${Y(a[1])}L${b[0]} ${Y(b[1])}`}, st)); label((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, `長さ ${FL.len(Math.hypot(b[0] - a[0], b[1] - a[1]), F)}`); }
    else if (D.tool === 'circle') { const r = Math.hypot(b[0] - a[0], b[1] - a[1]); el('circle', Object.assign({cx: a[0], cy: Y(a[1]), r}, st)); label(a[0], a[1] + r, `半径 ${FL.len(r, F)}`); }
    else { const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); el('rect', Object.assign({x: x0, y: Y(y1), width: x1 - x0, height: y1 - y0}, st)); label((x0 + x1) / 2, y1, FL.dimText(x1 - x0, y1 - y0, F)); }
    return;
  }
  if (!m) return;
  const gh = FE.ghost;
  if (gh) {                                       // フロア枠の大きさを変えている途中（指を離したときに反映）
    el('rect', {x: gh.x0, y: Y(gh.y1), width: gh.x1 - gh.x0, height: gh.y1 - gh.y0, fill: 'rgba(77,163,255,.08)', stroke: '#4da3ff', 'stroke-width': 2 * u, 'stroke-dasharray': `${6 * u} ${3 * u}`, 'pointer-events': 'none'});
    const d = dimOf(m, F, gh); label(d.x, d.y, d.t, -18);
  } else {
    const d0 = outlineOf(m, F);
    if (d0) el('path', {d: d0, fill: 'none', stroke: '#4da3ff', 'stroke-width': 2.2 * u, 'stroke-dasharray': `${6 * u} ${3 * u}`, 'pointer-events': 'none', opacity: 0.95});
    else if (m.kind === 'circle') el('circle', {cx: m.at[0], cy: Y(m.at[1]), r: m.r, fill: 'none', stroke: '#4da3ff', 'stroke-width': 2.2 * u, 'stroke-dasharray': `${6 * u} ${3 * u}`, 'pointer-events': 'none'});
    else if (m.kind === 'point' || m.kind === 'text') el('circle', {cx: m.at[0], cy: Y(m.at[1]), r: hr * 2.2, fill: 'none', stroke: '#4da3ff', 'stroke-width': 2 * u, 'stroke-dasharray': `${4 * u} ${3 * u}`, 'pointer-events': 'none'});
    if (D || (m.kind !== 'text' && m.kind !== 'point')) { const d = dimOf(m, F); if (d && (D || m.kind === 'frame' || m.kind === 'rect' || m.kind === 'hatch')) label(d.x, d.y, d.t, D ? -18 : -17); }
  }
  for (const h of handlesOf(FE.sel)) {
    const hx = h.x, hy = Y(h.y), mv = h.h === 'c';
    el('circle', {cx: hx, cy: hy, r: hit_, fill: 'transparent', 'data-h': h.h, style: `cursor:${HCUR[h.h] || 'move'};touch-action:none`});
    el(mv ? 'path' : 'circle', mv ? {d: `M${hx - hr} ${hy}H${hx + hr}M${hx} ${hy - hr}V${hy + hr}`, stroke: '#4da3ff', 'stroke-width': 2.2 * u, 'pointer-events': 'none'} : {cx: hx, cy: hy, r: hr, fill: '#fff', stroke: '#2b6cb0', 'stroke-width': 1.8 * u, 'pointer-events': 'none'});
  }
}

// ================= ドラッグ（ハンドル・移動・作る）=================
const cw = $$('canvaswrap');
const act = new Set();
const inSvg = e => !!(e.target && e.target.closest && e.target.closest('#svg'));
function begin(kind, e, o) {
  FE.D = Object.assign({kind, before: currentSource(), start: toField(e), moved: false, pointerId: e.pointerId}, o);
  holdUndo = true; FE.guides = [];
}
function origOf(m) { return clone({at: m.at, a: m.a, b: m.b, w: m.w, d: m.d, r: m.r}); }
function dragMove(e) {
  const D = FE.D; if (!D) return;
  const raw = toField(e);
  if (!D.moved && Math.hypot(e.clientX - D.px, e.clientY - D.py) < 3) return;
  D.moved = true; FE.guides = [];
  const F = RF(), i = FE.sel, m = RM()[i], o = D.orig;
  if (D.kind === 'create') { D.b = D.tool === 'rect' && e.shiftKey ? squareFrom(D.a, snapP(raw, e)) : snapP(raw, e); drawOv(); return; }
  if (D.kind === 'handle') {
    const h = D.h;
    if (m.kind === 'frame') {                     // フロアの大きさ: 指を離したときにまとめて反映（ズームを保つ）
      const A = F.area, gym = F.type === 'gym', sym = true;
      const r = FL.resizeRect({cx: (A.x0 + A.x1) / 2, cy: (A.y0 + A.y1) / 2, w: A.x1 - A.x0, d: A.y1 - A.y0}, h, raw, {sym: gym || /[ew]/.test(h) && !/n/.test(h) ? true : false, square: e.shiftKey, snap: (v, ax) => snapLen(v, e)});
      let w = r.w, d = r.d;
      if (!gym) { const y1 = snapLen(raw[1], e); d = /n/.test(h) ? Math.max(0.5, y1) : (A.y1 - A.y0); w = /[ew]/.test(h) ? r.w : A.x1 - A.x0; }
      FE.ghost = gym ? {x0: -w / 2, x1: w / 2, y0: -d / 2, y1: d / 2} : {x0: -w / 2, x1: w / 2, y0: 0, y1: d};
      D.size = [w, d]; drawOv(); return;
    }
    if (m.kind === 'rect' || m.kind === 'hatch') {
      const R0 = m.kind === 'rect' ? {cx: o.at[0], cy: o.at[1], w: o.w, d: o.d} : (() => { const x0 = Math.min(o.a[0], o.b[0]), x1 = Math.max(o.a[0], o.b[0]), y0 = Math.min(o.a[1], o.b[1]), y1 = Math.max(o.a[1], o.b[1]); return {cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, d: y1 - y0}; })();
      if (h === 'c') { const c = [R0.cx + raw[0] - D.start[0], R0.cy + raw[1] - D.start[1]], q = snapP(c, e, i); patch(i, {at: q}); }
      else {
        const sym = m.kind === 'rect' && !e.altKey, sq = e.shiftKey || (m.kind === 'rect' && Math.abs(o.w - o.d) < 1e-9 && h.length === 2);
        const r = FL.resizeRect(R0, h, raw, {sym, square: sq, snap: (v, ax) => (ax === 'w' || ax === 'd') ? snapLen(v, e) : sn(v, ax === 'x' ? 0 : 1, e.shiftKey, i)});
        if (m.kind === 'rect') patch(i, {at: [r.cx, r.cy], w: r.w, d: r.d});
        else patch(i, {a: [r.cx - r.w / 2, r.cy - r.d / 2], b: [r.cx + r.w / 2, r.cy + r.d / 2]});
      }
    } else if (m.kind === 'line') { const q = snapP(raw, e, i); patch(i, h === 'a' ? {a: q} : {b: q}); }
    else if (m.kind === 'circle') { if (h === 'r') patch(i, {r: Math.max(0.25, snapLen(Math.hypot(raw[0] - o.at[0], raw[1] - o.at[1]), e))}); else patch(i, {at: snapP(raw, e, i)}); }
    else if (h === 'c') patch(i, {at: snapP(raw, e, i)});
  } else if (D.kind === 'move') {
    const dx = raw[0] - D.start[0], dy = raw[1] - D.start[1];
    if (m.kind === 'rect' || m.kind === 'circle') patch(i, {at: snapP([o.at[0] + dx, o.at[1] + dy], e, i)});
    else if (m.kind === 'line' || m.kind === 'hatch') { const q = snapP([o.a[0] + dx, o.a[1] + dy], e, i), ddx = q[0] - o.a[0], ddy = q[1] - o.a[1]; patch(i, {a: [o.a[0] + ddx, o.a[1] + ddy], b: [o.b[0] + ddx, o.b[1] + ddy]}); }
    else if (m.kind === 'cross' || m.kind === 'point' || m.kind === 'text') patch(i, {at: snapP([o.at[0] + dx, o.at[1] + dy], e, i)});
  }
  edited(false); live();
}
function squareFrom(a, b) { const k = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); return [a[0] + Math.sign(b[0] - a[0] || 1) * k, a[1] + Math.sign(b[1] - a[1] || 1) * k]; }
function dragEnd(e) {
  const D = FE.D; if (!D) return;
  FE.D = null; holdUndo = false; FE.guides = [];
  if (D.kind === 'create') {
    const a = D.a, b = D.b || D.a, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (D.tool === 'point') { addMark(FL.blank('point', {at: a}), '点を置きました'); setTool_('select'); return; }
    if (D.tool === 'text') { addMark(FL.blank('text', {at: a, text: D.text || '文字'}), '文字を置きました。右のパネルで文字を書き換えられます'); setTool_('select'); focusText(); return; }
    if (len < 0.4) { say('小さすぎます。もう少しドラッグしてください'); drawOv(); return; }
    let m;
    if (D.tool === 'line') m = FL.blank('line', {a, b});
    else if (D.tool === 'circle') m = FL.blank('circle', {at: a, r: Math.round(len * 100) / 100});
    else if (D.tool === 'hatch') m = FL.blank('hatch', {a: [Math.min(a[0], b[0]), Math.min(a[1], b[1])], b: [Math.max(a[0], b[0]), Math.max(a[1], b[1])]});
    else { const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); m = FL.blank('rect', {w: x1 - x0, d: y1 - y0, at: [(x0 + x1) / 2, (y0 + y1) / 2]}); }
    addMark(m, `${KIND_JA[m.kind]}を引きました`); setTool_('select'); return;
  }
  if (FE.ghost) {
    const gh = FE.ghost, sz = D.size; FE.ghost = null;
    if (sz && D.moved) { setSize(sz[0], sz[1]); say(`フロアを ${FL.dimText(sz[0], sz[1], RF())} にしました`); } else live();
    return;
  }
  if (D.moved) { pushUndo(D.before); edited(true); live(); renderPanel(); } else live();
}
function setTool_(t) { FE.tool = t; renderBar(); renderPanel(); if (cw) cw.classList.toggle('fe-draw', FE.on && t !== 'select'); }
function focusText() { setTimeout(() => { const t = $$('fe-text'); if (t) { t.focus(); t.select(); } }, 60); }

cw.addEventListener('pointerdown', e => {
  act.add(e.pointerId);
  if (act.size > 1) { if (FE.D && FE.D.kind === 'create') { FE.D = null; holdUndo = false; drawOv(); } return; }     // 2本指 = 拡大・移動
  if (!FE.on || !inSvg(e) || e.button !== 0 || !ready()) return;
  if (e.target.closest && e.target.closest('#zoomctl,#fe-bar')) return;
  e.stopPropagation(); e.stopImmediatePropagation(); e.preventDefault();
  if (typeof exitScrub === 'function' && (playT !== null || playing)) exitScrub();
  const raw = toField(e), t = FE.tool, hh = e.target.closest && e.target.closest('[data-h]');
  FE.guides = [];
  if (t !== 'select') { begin('create', e, {tool: t, a: snapP(raw, e), b: null, px: e.clientX, py: e.clientY, text: FE.textPre}); FE.D.start = raw; FE.D.moved = false; return; }
  if (hh && FE.sel >= 0) { const m = RM()[FE.sel]; begin('handle', e, {h: hh.getAttribute('data-h'), orig: origOf(m), px: e.clientX, py: e.clientY}); return; }
  const i = hit(raw);
  if (i < 0) { FE.sel = -1; drawOv(); renderPanel(); return; }
  FE.sel = i; renderPanel();
  const m = RM()[i];
  if (m.locked) { drawOv(); say('このレイヤーは固定されています（鍵のアイコンで解除）'); return; }
  if (m.kind === 'frame') { drawOv(); say('フロアの枠です。辺・角のハンドルで、フロアの大きさを変えられます'); return; }
  begin('move', e, {orig: origOf(m), px: e.clientX, py: e.clientY}); drawOv();
}, true);
window.addEventListener('pointermove', e => {
  if (!FE.D || e.pointerId !== FE.D.pointerId) return;
  if (FE.D.kind === 'create') { if (!FE.D.moved && Math.hypot(e.clientX - FE.D.px, e.clientY - FE.D.py) < 3) return; FE.D.moved = true; FE.guides = []; FE.D.b = FE.D.tool === 'rect' && e.shiftKey ? squareFrom(FE.D.a, snapP(toField(e), e)) : snapP(toField(e), e); drawOv(); return; }
  dragMove(e);
}, true);
window.addEventListener('pointerup', e => { act.delete(e.pointerId); if (FE.D && e.pointerId === FE.D.pointerId) dragEnd(e); }, true);
window.addEventListener('pointercancel', e => { act.delete(e.pointerId); if (FE.D) { const D = FE.D; FE.D = null; FE.ghost = null; holdUndo = false; if (D.kind !== 'create' && D.moved) { pushUndo(D.before); } live(); } }, true);

// ================= キーボード =================
window.addEventListener('keydown', e => {
  if (!FE.on || !ready()) return;
  const tg = (document.activeElement || {}).tagName || '';
  if (/INPUT|TEXTAREA|SELECT/.test(tg)) { if (e.key === 'Escape') document.activeElement.blur(); return; }
  if (document.querySelector('dialog[open]')) return;
  const k = e.key, mod = e.ctrlKey || e.metaKey, m = RM()[FE.sel];
  const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (k === 'Escape') { eat(); if (FE.tool !== 'select') setTool_('select'); else if (FE.sel >= 0) { FE.sel = -1; drawOv(); renderPanel(); } else close(); return; }
  if (mod && (k === 'c' || k === 'C') && m) { eat(); copy(); return; }
  if (mod && (k === 'v' || k === 'V')) { eat(); paste(); return; }
  if (mod && (k === 'd' || k === 'D') && m) { eat(); copy(); paste(); return; }
  if ((k === 'Delete' || k === 'Backspace') && m) { eat(); if (m.locked) { say('固定されたレイヤーは消せません'); return; } removeMark(FE.sel); return; }
  const key2tool = {v: 'select', l: 'line', r: 'rect', c: 'circle', p: 'point', t: 'text', h: 'hatch'};
  if (!mod && !e.altKey && key2tool[k.toLowerCase()]) { eat(); setTool_(key2tool[k.toLowerCase()]); return; }
  if (/^Arrow/.test(k) && m && !m.locked && !mod) {
    eat();
    const st = e.shiftKey ? 5 : e.altKey ? 0.1 : 0.5, dx = k === 'ArrowLeft' ? -st : k === 'ArrowRight' ? st : 0, dy = k === 'ArrowUp' ? st : k === 'ArrowDown' ? -st : 0;
    nudge(FE.sel, dx, dy);
  }
}, true);
function nudge(i, dx, dy) {
  const m = RM()[i], r3 = v => Math.round(v * 1000) / 1000; if (!m) return;
  if (m.kind === 'rect' || m.kind === 'circle' || m.kind === 'cross' || m.kind === 'point' || m.kind === 'text') patch(i, {at: [r3(m.at[0] + dx), r3(m.at[1] + dy)]});
  else if (m.kind === 'line' || m.kind === 'hatch') patch(i, {a: [r3(m.a[0] + dx), r3(m.a[1] + dy)], b: [r3(m.b[0] + dx), r3(m.b[1] + dy)]});
  else return;
  commit();
}
function copy() { const m = M.floor && M.floor.marks[FE.sel] || (RM()[FE.sel] && FL.toModel(RM()[FE.sel], RF())); if (m) { FE.clip = clone(m); say('コピーしました（Ctrl+V で貼り付け）'); } }
function paste() {
  if (!FE.clip) { say('コピーした印がありません'); return; }
  const m = clone(FE.clip); m.locked = false; m.note = []; m.tail = null; m.name = m.name ? m.name + ' のコピー' : null;
  for (const k of ['at', 'a', 'b']) if (m[k]) m[k] = [m[k][0] + 1, m[k][1] - 1];
  if (m.kind === 'frame') { say('フロア枠は 1 つだけです'); return; }
  addMark(m, '貼り付けました');
}

// ================= テンプレートギャラリー =================
function fieldFor(f, marks) {
  const F = Object.assign({stride_m: f.type === 'football' ? 0.5715 : 0.625, margin: 5}, f);
  if (f.type === 'football') { F.bsl = 160 * 12 / 22.5; F.hash = ({college: 60 * 12, nfl: 70 * 12 + 9}[f.level] || 53 * 12 + 4) / 22.5; F.area = {x0: -96, x1: 96, y0: 0, y1: F.bsl}; F.room = F.area; }
  else if (f.type === 'gym') { F.area = {x0: -f.w / 2, x1: f.w / 2, y0: -f.d / 2, y1: f.d / 2}; F.room = {x0: F.area.x0 - 5, x1: F.area.x1 + 5, y0: F.area.y0 - 5, y1: F.area.y1 + 5}; }
  else if (f.type === 'stage') { F.area = {x0: -f.w / 2, x1: f.w / 2, y0: 0, y1: f.d}; F.room = {x0: F.area.x0 - f.wing, x1: F.area.x1 + f.wing, y0: 0, y1: f.d}; }
  else { F.area = {x0: -f.w / 2, x1: f.w / 2, y0: 0, y1: f.d}; F.room = F.area; }
  F.marks = marks.map(m => FL.resolve(m, F));
  return F;
}
function thumb(pr) {
  const f = pr.field, marks = FL.presetMarks(pr.id, f), F = fieldFor(f, marks);
  try { return jkField.printSvg({field: F, sets: [], performers: [], sections: []}, {pos: [], bare: true, cssW: 220, maxH: '96px'}); } catch (e) { return ''; }
}
function gallery() {
  if (!ready()) return;
  let d = $$('fe-gallery-dlg'); if (d) { try { d.close(); } catch (e) { /* 閉じていた */ } d.remove(); }
  d = document.createElement('dialog'); d.id = 'fe-gallery-dlg'; d.className = 'uxdlg fe-dlg';
  d.innerHTML = `<div class="ux-head"><b>フロアのテンプレート</b><button type="button" class="ghost x" data-close aria-label="閉じる">✕</button></div>
  <div class="ux-body"><p class="fe-note">選ぶと、床の線と会場がそのテンプレートになります（「元に戻す」で戻せます）。人の位置はそのままです。</p>
  <div class="fe-gal">${FL.PRESETS.map(p => `<button type="button" class="fe-card" data-p="${p.id}"><div class="th">${thumb(p)}</div><b>${E(p.name)}</b><small>${E(p.desc)}</small></button>`).join('')}
  <button type="button" class="fe-card" data-p="__venue"><div class="th fe-th-venue">${ico('venue', 44)}</div><b>いまの会場に合わせる</b><small>会場（${E(({gym: '体育館', stage: 'ステージ', football: 'フットボール', floor: 'フロア'})[RF().type] || '')}）の標準の線に戻します</small></button></div></div>`;
  document.body.appendChild(d);
  d.addEventListener('click', ev => { if (ev.target.closest('[data-close]') || ev.target === d) { d.close(); return; } const b = ev.target.closest('[data-p]'); if (b) { d.close(); applyPreset(b.dataset.p); } });
  try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
}
function applyPreset(id) {
  if (!ready()) return;
  if (id === '__venue') { M.floor = null; FE.sel = -1; commit('いまの会場の標準の線に戻しました'); return; }
  const pr = FL.PRESETS.find(p => p.id === id); if (!pr) return;
  const keep = id === 'blank';
  if (!keep) M.field = clone(pr.field);
  const f = keep ? M.field : pr.field;
  const std = ['contest', 'stage', 'football'].includes(id);
  M.floor = std ? null : {size: null, marks: FL.presetMarks(id, Object.assign({}, f))};
  FE.sel = -1;
  commit(`テンプレート「${pr.name}」にしました`);
}

// ================= 右のパネル（レイヤー一覧と、選んだ印の設定）=================
const COLORS = ['#ffffff', '#ffd23f', '#ff5d5d', '#4da3ff', '#3cd070', '#111111'];
const num = (id, v, step, w) => `<input id="${id}" type="number" inputmode="decimal" step="${step || 0.1}" value="${E(v)}" ${w ? `style="width:${w}px"` : ''}>`;
function layerRow(m, i) {
  const sel = i === FE.sel, name = nameOf(i);
  return `<div class="fe-row${sel ? ' on' : ''}${m.visible ? '' : ' off'}" data-i="${i}" role="listitem">
    <button type="button" class="fe-eye" data-a="vis" title="${m.visible ? '表示中（押すと隠す）' : '非表示（押すと表示）'}" aria-label="表示 ${E(name)}" aria-pressed="${m.visible}">${m.visible ? '<svg viewBox="0 0 22 22" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 11s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="11" cy="11" r="2.6"/></svg>' : '<svg viewBox="0 0 22 22" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 11s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM4 18L18 4"/></svg>'}</button>
    <label class="fe-sw" title="色"><input type="color" data-a="color" value="${/^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#ffffff'}" aria-label="色 ${E(name)}"><span style="background:${E(m.color)}"></span></label>
    <button type="button" class="fe-name" data-a="pick" title="${E(name)}"><i>${ico(m.kind, 16)}</i><span>${E(name)}</span></button>
    <button type="button" class="fe-lock${m.locked ? ' on' : ''}" data-a="lock" title="${m.locked ? '固定中（押すと解除）' : '固定する（ドラッグで動かなくなります）'}" aria-label="固定 ${E(name)}" aria-pressed="${m.locked}"><svg viewBox="0 0 22 22" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5" y="10" width="12" height="9" rx="2"/>${m.locked ? '<path d="M8 10V7a3 3 0 016 0v3"/>' : '<path d="M8 10V7a3 3 0 015.6-1.5"/>'}</svg></button>
  </div>`;
}
function inspector(i) {
  const m = RM()[i], F = RF(); if (!m) return '<div class="fe-empty">レイヤーを選ぶか、フィールドの線をクリックすると、ここで色・太さ・大きさを変えられます。</div>';
  const k = m.kind, u = uName(), ck = uk(), lock = m.locked ? ' disabled' : '';
  const chips = (a, list, cur) => list.map(([v, n]) => `<button type="button" class="fe-chip${String(cur) === String(v) ? ' on' : ''}" data-a="${a}" data-v="${v}"${lock}>${n}</button>`).join('');
  const mm = Math.round(m.width * 1000), cur = FL.THICK.find(t => Math.abs(t[1] - m.width) < 0.006);
  const f2 = (v, ax) => dsp(v);
  let geo = '';
  if (k === 'rect') geo = `<div class="fe-g2"><label>幅（${u}）${num('fe-w', dsp(m.w), 0.5)}</label><label>奥行（${u}）${num('fe-d', dsp(m.d), 0.5)}</label><label>中心 横（${u}）${num('fe-x', dsp(m.at[0]), 0.5)}</label><label>中心 縦（${u}）${num('fe-y', dsp(m.at[1]), 0.5)}</label></div><div class="fe-btns"><button type="button" data-a="square"${lock}>正方形にする</button><button type="button" data-a="center"${lock}>中心を原点に</button></div>`;
  else if (k === 'cross') geo = `<div class="fe-g2"><label>中心 横（${u}）${num('fe-x', dsp(m.at[0]), 0.5)}</label><label>中心 縦（${u}）${num('fe-y', dsp(m.at[1]), 0.5)}</label></div>`;
  else if (k === 'points') geo = `<div class="fe-g2"><label>間隔（${u}）${num('fe-step', dsp(m.step), 0.5)}</label></div><div class="fe-chips">${chips('pstep', FB() ? [[8, '8歩'], [4, '4歩']] : [[5, '5m'], [2.5, '2.5m'], [10, '10m']], m.step)}</div>${outsideRow(m)}`;
  else if (k === 'grid') geo = `<div class="fe-chips">${chips('gstep', FB() ? [['s', '1歩ごと'], [2, '2歩'], [4, '4歩']] : [['s', '歩ごと'], [0.5, '0.5m'], [1, '1m'], [2.5, '2.5m'], [5, '5m']], m.stride ? 's' : m.step)}</div><div class="fe-g2"><label>間隔（${u}）${num('fe-step', dsp(m.step), 0.5)}</label></div>${outsideRow(m)}<div class="fe-note">${m.visible ? '' : '非表示です。目のアイコンで表示します。'}${!m.stride && Math.abs(m.step - 1) < 1e-9 ? 'ツールバーの「グリッド: 細かい」でも一時的に出せます。' : ''}</div>`;
  else if (k === 'line') geo = `<div class="fe-g2"><label>始点 横${num('fe-ax', dsp(m.a[0]), 0.5)}</label><label>始点 縦${num('fe-ay', dsp(m.a[1]), 0.5)}</label><label>終点 横${num('fe-bx', dsp(m.b[0]), 0.5)}</label><label>終点 縦${num('fe-by', dsp(m.b[1]), 0.5)}</label></div><div class="fe-note">長さ ${FL.len(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), F)}（${u}）</div>`;
  else if (k === 'circle') geo = `<div class="fe-g2"><label>半径（${u}）${num('fe-r', dsp(m.r), 0.5)}</label><label>中心 横${num('fe-x', dsp(m.at[0]), 0.5)}</label><label>中心 縦${num('fe-y', dsp(m.at[1]), 0.5)}</label></div>`;
  else if (k === 'point') geo = `<div class="fe-g2"><label>位置 横${num('fe-x', dsp(m.at[0]), 0.5)}</label><label>位置 縦${num('fe-y', dsp(m.at[1]), 0.5)}</label></div>`;
  else if (k === 'text') geo = `<label class="fe-wide">文字<input id="fe-text" type="text" maxlength="40" value="${E(m.text)}"${lock}></label><div class="fe-chips">${['審査員席', 'スタート', 'ゴール', '客席', '入場', '退場'].map(t => `<button type="button" class="fe-chip" data-a="textpre" data-v="${t}"${lock}>${t}</button>`).join('')}</div><div class="fe-g2"><label>大きさ（m）${num('fe-size', m.size, 0.1)}</label><label>位置 横${num('fe-x', dsp(m.at[0]), 0.5)}</label><label>位置 縦${num('fe-y', dsp(m.at[1]), 0.5)}</label></div>`;
  else if (k === 'hatch') { const r = FL.rectOf(m, F); geo = `<div class="fe-g2"><label>左${num('fe-hx0', dsp(r[0]), 0.5)}</label><label>手前${num('fe-hy0', dsp(r[1]), 0.5)}</label><label>右${num('fe-hx1', dsp(r[2]), 0.5)}</label><label>奥${num('fe-hy1', dsp(r[3]), 0.5)}</label><label>斜線の間隔（m）${num('fe-gap', m.gap, 0.1)}</label></div><div class="fe-chips"><button type="button" class="fe-chip" data-a="hcorner" data-v="sw"${lock}>手前左の角へ</button><button type="button" class="fe-chip" data-a="hcorner" data-v="se"${lock}>手前右の角へ</button><button type="button" class="fe-chip" data-a="hcorner" data-v="nw"${lock}>奥左の角へ</button><button type="button" class="fe-chip" data-a="hcorner" data-v="ne"${lock}>奥右の角へ</button></div>`; }
  else if (k === 'frame') geo = `<div class="fe-note">フロアの枠です。辺・角のハンドルか、上の「フロアの大きさ」で、フロア全体の大きさを変えます。</div>`;
  else if (k === 'venue') geo = `<div class="fe-note">会場の標準のライン（${F.type === 'football' ? 'ヤードライン・ハッシュ' : '舞台の前端・センター・端'}）です。色と表示だけ変えられます。</div>`;
  const nameRow = `<label class="fe-wide">名前<input id="fe-name" type="text" maxlength="30" placeholder="${E(FL.nameOf(Object.assign({}, m, {name: null}), F))}" value="${E(m.name || '')}"></label>`;
  const showLabel = !['points', 'grid', 'venue', 'text'].includes(k) ? `<label class="fe-chk"><input id="fe-label" type="checkbox" ${m.label ? 'checked' : ''}> 寸法のラベルを出す</label>` : k === 'points' ? `<label class="fe-chk"><input id="fe-label" type="checkbox" ${m.label ? 'checked' : ''}> 距離の数字を出す</label>` : '';
  const styleRow = k === 'text' ? '' : `<div class="fe-line"><span>太さ</span><div class="fe-chips">${FL.THICK.map(([n, v]) => `<button type="button" class="fe-chip${cur && cur[1] === v ? ' on' : ''}" data-a="width" data-v="${v}"${lock}>${n}</button>`).join('')}</div><label class="fe-mm">${num('fe-mm', mm, 5, 56)}<small>mm</small></label></div>
    <div class="fe-line"><span>線種</span><div class="fe-chips">${chips('style', FL.STYLES, m.style)}</div></div>`;
  return `<div class="fe-insp" data-i="${i}"><div class="fe-ih"><b>${ico(k, 16)} ${E(nameOf(i))}</b><span class="fe-ib"><button type="button" data-a="up" title="前に出す（上に重ねる）" aria-label="前に出す">▲</button><button type="button" data-a="down" title="後ろへ" aria-label="後ろへ">▼</button><button type="button" data-a="dup" title="複製（Ctrl+D）" aria-label="複製">複製</button><button type="button" data-a="del" class="fe-del" title="削除（Delete）" aria-label="削除">削除</button></span></div>
    ${nameRow}
    <div class="fe-line"><span>色</span><div class="fe-chips fe-cols">${COLORS.map(c => `<button type="button" class="fe-col${c.toLowerCase() === String(m.color).toLowerCase() ? ' on' : ''}" data-a="setcolor" data-v="${c}" style="background:${c}" aria-label="色 ${c}"${lock}></button>`).join('')}<label class="fe-col fe-colpick" title="好きな色"><input type="color" id="fe-color" value="${/^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#ffffff'}"${lock}>＋</label></div></div>
    ${styleRow}${showLabel}${geo}</div>`;
}
function outsideRow(m) { return `<label class="fe-chk"><input id="fe-outside" type="checkbox" ${m.outside ? 'checked' : ''}> 演技エリアの外にも続ける（外側は薄く）</label>`; }
function sizeBox() {
  const F = RF(); if (FB()) return `<div class="fe-note">フットボール場の大きさは決まっています。</div>`;
  const u = uName(), ck = uk();
  return `<div class="fe-size"><label>幅 ${num('fe-fw', dsp(F.w), 0.5, 76)}</label><span>×</span><label>奥行 ${num('fe-fd', dsp(F.d), 0.5, 76)}</label><b>${u}</b>${F.type === 'stage' ? `<label>袖 ${num('fe-fwing', dsp(F.wing), 0.5, 64)}</label>` : ''}<span class="fe-seg" role="group" aria-label="単位"><button type="button" data-a="unit" data-v="m" class="${FE.unit === 'm' ? 'on' : ''}">m</button><button type="button" data-a="unit" data-v="step" class="${FE.unit === 'step' ? 'on' : ''}">歩</button></span></div>`;
}
function bar() {
  const T = [['select', '選択', 'V'], ['line', '線', 'L'], ['rect', '四角', 'R'], ['circle', '円', 'C'], ['point', '点', 'P'], ['text', '文字', 'T'], ['hatch', '斜線', 'H']];
  return T.map(([t, n, k]) => `<button type="button" class="fe-tool${FE.tool === t ? ' on' : ''}" data-t="${t}" title="${n}ツール（${k}）" aria-pressed="${FE.tool === t}">${ico(t, 18)}<span>${n}</span></button>`).join('');
}
const SNAPS = [['auto', '自動（0.5m・5m）'], ['step', '1歩'], ['1', '1m'], ['5', '5m'], ['off', 'なし']];
const TOOL_HELP = {select: '印をクリックで選択。辺・角のハンドルで大きさ、ドラッグで移動（Shift で吸着オフ）', line: 'ドラッグで直線（テープ）を引きます', rect: 'ドラッグで四角（Shift で正方形）', circle: '中心から半径までドラッグ', point: 'クリックで点（テープの＋印）を置きます', text: 'クリックで文字を置きます（あとで書き換え）', hatch: 'ドラッグで斜線エリア（コンテストのスタートエリアなど）'};
function panelHtml() {
  const F = RF(), ms = RM(), rows = ms.map((m, i) => layerRow(m, i)).reverse().join('');
  return `<div class="fe" data-fe>
    <div class="fe-top"><b>フロア／ライン編集</b><button type="button" id="fe-done" class="pri">編集を終える</button></div>
    <div class="fe-hint" id="fe-hint">${E(TOOL_HELP[FE.tool])}</div>
    <div class="fe-acts"><button type="button" id="fe-gal">テンプレート…</button><button type="button" id="fe-venue" title="会場の標準の線に戻します">いまの会場に合わせる</button><label class="fe-chk"><input type="checkbox" id="fe-origin" ${FE.origin ? 'checked' : ''}> 原点を表示</label></div>
    <div class="fe-sec"><h4>フロアの大きさ</h4>${sizeBox()}</div>
    <div class="fe-sec"><h4>道具 <label class="fe-snap">吸着 <select id="fe-snap">${SNAPS.map(([v, n]) => `<option value="${v}"${FE.snap === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label></h4><div class="fe-tools" id="fe-tools2">${bar()}</div>
      <div class="fe-add"><select id="fe-addsel" aria-label="印を足す"><option value="">＋ 印を足す…</option><option value="cross">センター十字</option><option value="points">ポイント（＋印）</option><option value="grid-step">歩ごとの格子</option><option value="grid-1">1m の格子</option><option value="square-20">20m の正方形</option><option value="square-10">10m の正方形</option></select></div></div>
    <div class="fe-sec"><h4>レイヤー <small>上ほど手前</small></h4><div class="fe-list" id="fe-list" role="list">${rows || '<div class="fe-empty">印がありません。道具で描くか、テンプレートを選んでください。</div>'}</div></div>
    <div class="fe-sec" id="fe-insp">${inspector(FE.sel)}</div>
    <details class="fe-more" id="fe-gd"${FE.openGrid ? ' open' : ''}><summary>自分の格子（このショーだけの間隔・原点・色。吸着にも使えます）</summary>${gridBox()}</details>
  </div>`;
}
function gridBox() {
  const g = M.grid || {sp: FB() ? 4 : 1, ox: 0, oy: 0, color: '#ffd23f'}, u = FB() ? '歩' : 'm', U = FB() ? 1 : strideM_();
  return `<div class="fe-note">ほかの印とは別に、好きな間隔・原点・色の格子を 1 つ引けます（保存されます）。</div>
    <label class="fe-line"><span>間隔（${u}）</span><input id="dt-gsp" type="number" step="0.25" min="0.1" max="50" value="${E(fmt(g.sp))}"></label>
    <div class="fe-chips">${(FB() ? [1, 2, 4, 8] : [0.5, 1, 2.5, 5]).map(v => `<button type="button" class="fe-chip" data-sp="${v}">${v}${u}</button>`).join('')}<button type="button" class="fe-chip" data-sp="${fmt(U)}">1歩</button></div>
    <label class="fe-line"><span>原点 横</span><input id="dt-gox" type="number" step="0.25" value="${E(fmt(g.ox || 0))}"></label><label class="fe-line"><span>原点 縦</span><input id="dt-goy" type="number" step="0.25" value="${E(fmt(g.oy || 0))}"></label>
    <label class="fe-line"><span>色</span><input id="dt-gcol" type="color" value="${/^#[0-9a-f]{6}$/i.test(g.color || '') ? g.color : '#ffd23f'}"></label>
    <div class="fe-btns"><button type="button" id="dt-ggo" class="pri">格子を引く</button><button type="button" id="dt-gsn">吸着も自分の格子に</button><button type="button" id="dt-gno">格子を消す</button></div>`;
}
let rendering = false;
function renderPanel() {
  const box = FE.pane; if (!box || !box.isConnected) return;
  if (!ready()) { box.innerHTML = '<div class="fe-empty">ショーを開くと使えます。</div>'; return; }
  const ae = document.activeElement;
  if (ae && box.contains(ae) && /INPUT|SELECT/.test(ae.tagName) && ae.type !== 'checkbox' && ae.id !== 'fe-snap') return;      // 入力中は作り直さない
  syncDisp();
  const keep = box.scrollTop;
  box.innerHTML = panelHtml(); box.scrollTop = keep;
  renderBar();
}
function renderBar() {
  let b = $$('fe-bar');
  if (!FE.on) { if (b) b.style.display = 'none'; return; }
  if (!b) { b = document.createElement('div'); b.id = 'fe-bar'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'フロアの道具'); cw.appendChild(b); b.addEventListener('click', ev => { const t = ev.target.closest('[data-t]'); if (t) setTool_(t.dataset.t); const d = ev.target.closest('#fe-bar-done'); if (d) close(); }); }
  b.style.display = 'flex'; b.innerHTML = `<span class="fe-bt">フロア編集</span>${bar()}<button type="button" id="fe-bar-done" class="fe-tool" title="編集を終える（Esc）"><span>終える</span></button>`;
}

// ---- パネルの操作 ----
function onPanel(e) {
  const t = e.target, a = t.closest('[data-a]'), row = t.closest('.fe-row'), i = row ? +row.dataset.i : FE.sel;
  if (t.closest('#fe-done')) { close(); return; }
  if (t.closest('#fe-gal')) { gallery(); return; }
  if (t.closest('#fe-venue')) { applyPreset('__venue'); return; }
  const tb = t.closest('.fe-tool'); if (tb) { setTool_(tb.dataset.t); return; }
  if (t.closest('[data-sp]')) { $$('dt-gsp').value = t.closest('[data-sp]').dataset.sp; return; }
  if (!a) return;
  const act_ = a.dataset.a, v = a.dataset.v, m = RM()[i];
  if (act_ === 'pick') { FE.sel = i; renderPanel(); drawOv(); return; }
  if (act_ === 'unit') { FE.unit = v; save(); syncDisp(); live(); renderPanel(); return; }
  if (!m) return;
  if (act_ === 'vis') { patch(i, {visible: !m.visible}); FE.sel = i; commit(); return; }
  if (act_ === 'lock') { patch(i, {locked: !m.locked}); commit(); return; }
  if (act_ === 'color') return;
  if (m.locked && !['dup', 'up', 'down'].includes(act_)) return;
  if (act_ === 'setcolor') { patch(i, {color: v}); commit(); return; }
  if (act_ === 'width') { patch(i, {width: +v}); commit(); return; }
  if (act_ === 'style') { patch(i, {style: v}); commit(); return; }
  if (act_ === 'del') { removeMark(i); return; }
  if (act_ === 'dup') { FE.sel = i; copy(); paste(); return; }
  if (act_ === 'up' || act_ === 'down') { move(i, act_ === 'up' ? 1 : -1); return; }
  if (act_ === 'square') { const s = Math.max(m.w, m.d); patch(i, {w: s, d: s}); commit(); return; }
  if (act_ === 'center') { patch(i, {at: [0, 0]}); commit(); return; }
  if (act_ === 'pstep') { patch(i, {step: +v}); commit(); return; }
  if (act_ === 'gstep') { patch(i, {step: v === 's' ? null : +v}); commit(); return; }
  if (act_ === 'textpre') { patch(i, {text: v}); commit(); return; }
  if (act_ === 'hcorner') { hatchCorner(i, v); return; }
}
function move(i, d) {
  mat(); const j = i + d, ms = M.floor.marks, rs = RM(); if (j < 0 || j >= ms.length) return;
  [ms[i], ms[j]] = [ms[j], ms[i]]; [rs[i], rs[j]] = [rs[j], rs[i]]; FE.sel = j; commit();
}
function hatchCorner(i, c) {                       // 斜線エリアを、フロアの四隅のどれかに（いまの大きさのまま）
  const m = RM()[i], A = RF().area, r = FL.rectOf(m, RF()), w = r[2] - r[0], d = r[3] - r[1];
  const x0 = /w/.test(c) ? A.x0 : A.x1 - w, y0 = /s/.test(c) ? A.y0 : A.y1 - d;
  patch(i, {a: [x0, y0], b: [x0 + w, y0 + d]}); commit('斜線エリアを角に置きました');
}
function onChange(e) {
  const t = e.target, id = t.id, i = FE.sel, m = RM()[i], nv = () => parseFloat(t.value), k = uk();
  if (id === 'fe-snap') { FE.snap = t.value; save(); return; }
  if (id === 'fe-origin') { FE.origin = t.checked; save(); drawOv(); return; }
  if (id === 'fe-addsel') { const v = t.value; t.value = ''; addKind(v); return; }
  if (/^fe-f(w|d|wing)$/.test(id)) { const w = parseFloat($$('fe-fw').value) * k, d = parseFloat($$('fe-fd').value) * k, wing = $$('fe-fwing') ? parseFloat($$('fe-fwing').value) * k : null; if (!(w >= 2 && d >= 2 && w <= 500 && d <= 500)) { say('フロアの大きさは 2〜500 の数にしてください'); return; } setSize(Math.round(w * 1000) / 1000, Math.round(d * 1000) / 1000, wing != null && wing >= 0 ? Math.round(wing * 1000) / 1000 : null); say(`フロアを ${FL.dimText(w, d, RF())} にしました`); return; }
  if (t.closest('#dt-gsp,#dt-gox,#dt-goy,#dt-gcol')) return;
  if (!m || m.locked) return;
  const r3 = v => Math.round(v * 1000) / 1000;
  if (t.type === 'color' && id !== 'fe-color') { patch(+t.closest('.fe-row').dataset.i, {color: t.value}); FE.sel = +t.closest('.fe-row').dataset.i; commit(); return; }
  if (id === 'fe-color') { patch(i, {color: t.value}); commit(); return; }
  if (id === 'fe-name') { patch(i, {name: t.value.trim() || null}); commit(); return; }
  if (id === 'fe-label') { patch(i, {label: t.checked}); commit(); return; }
  if (id === 'fe-outside') { patch(i, {outside: t.checked}); commit(); return; }
  if (id === 'fe-text') { patch(i, {text: t.value}); commit(); return; }
  if (id === 'fe-mm') { const v = nv(); if (v >= 5 && v <= 400) { patch(i, {width: r3(v / 1000)}); commit(); } return; }
  const v = nv(); if (!isFinite(v)) return;
  const at = () => [m.at[0], m.at[1]];
  if (id === 'fe-w') patch(i, {w: Math.max(0.5, r3(v * k))}); else if (id === 'fe-d') patch(i, {d: Math.max(0.5, r3(v * k))});
  else if (id === 'fe-x') { const a = at(); a[0] = r3(v * k); patch(i, {at: a}); } else if (id === 'fe-y') { const a = at(); a[1] = r3(v * k); patch(i, {at: a}); }
  else if (id === 'fe-r') patch(i, {r: Math.max(0.25, r3(v * k))});
  else if (id === 'fe-step') patch(i, {step: Math.max(m.kind === 'points' ? 0.5 : 0.1, r3(v * k))});
  else if (id === 'fe-size') patch(i, {size: Math.max(0.2, v)}); else if (id === 'fe-gap') patch(i, {gap: Math.max(0.1, v)});
  else if (/^fe-[ab][xy]$/.test(id)) { const key = id[3], a = m[key].slice(); a[id[4] === 'x' ? 0 : 1] = r3(v * k); patch(i, {[key]: a}); }
  else if (/^fe-h[xy][01]$/.test(id)) { const r = FL.rectOf(m, RF()), q = r.slice(); q[{x0: 0, y0: 1, x1: 2, y1: 3}[id.slice(4)]] = r3(v * k); patch(i, {a: [Math.min(q[0], q[2]), Math.min(q[1], q[3])], b: [Math.max(q[0], q[2]), Math.max(q[1], q[3])]}); }
  else return;
  commit();
}
function addKind(v) {
  if (!v) return;
  const A = RF().area, B = FL.blank;
  if (v === 'cross') addMark(B('cross'), '十字を足しました');
  else if (v === 'points') addMark(B('points'), 'ポイントを足しました');
  else if (v === 'grid-step') addMark(B('grid'), '歩ごとの格子を足しました');
  else if (v === 'grid-1') addMark(B('grid', {step: 1}), '1m の格子を足しました');
  else if (v.startsWith('square-')) { const s = +v.slice(7); addMark(B('rect', {w: s, d: s}), `${s}m の正方形を足しました`); }
}
// 画面と一緒に使う窓口（開く・閉じる・日本語の指示から）
function open_(what) {
  if (!ready()) { say('ショーを開いてから使ってください'); return; }
  FE.on = true; FE.openGrid = what === 'grid'; syncDisp();
  if (typeof setTool === 'function' && tool !== 'select') setTool('select');
  jkUI.openPanel('floor-editor');
  setTimeout(() => { renderPanel(); renderBar(); drawOv(); if (FLD) FLD.redraw(); cw.classList.add('fe-on'); }, 0);
}
function close() {
  FE.on = false; FE.D = null; FE.ghost = null; holdUndo = false; FE.tool = 'select'; FE.guides = [];
  cw.classList.remove('fe-on', 'fe-draw'); drawOv(); renderBar();
  const tabs = document.querySelector('#right .tabs'); const b = tabs && tabs.querySelector('button[data-p="pset"]'); if (b) b.click();
}
FE.open = open_; FE.close = close; FE.patch = patch; FE.commit = commit; FE.add = addMark; FE.apply = applyPreset; FE.select = i => { FE.sel = i; renderPanel(); drawOv(); };
FE.setTool = setTool_; FE.nudge = nudge; FE.copy = copy; FE.paste = paste; FE.remove = removeMark; FE.gallery = gallery; FE.size = setSize; FE.marks = () => (ready() ? RM() : []);

// パネルの登録（右のタブ。スマホは下のシート）
jkUI.registerPanel({id: 'floor-editor', title: 'フロア', icon: 'tool', where: 'inspector', order: 40,
  render(box) {
    if (FE.pane !== box) {
      FE.pane = box;
      box.addEventListener('click', onPanel);
      box.addEventListener('change', onChange);
      box.addEventListener('input', e => { if (e.target.id === 'fe-text' && RM()[FE.sel]) { const i = FE.sel; patch(i, {text: e.target.value}); live(); edited(false); } });
      box.addEventListener('keydown', e => { if (e.key === 'Enter' && /INPUT/.test(e.target.tagName) && e.target.type !== 'checkbox') { e.target.blur(); } });
      box.addEventListener('pointerdown', e => { const l = e.target.closest('#dt-ggo,#dt-gsn,#dt-gno'); if (l) return; });
      new MutationObserver(() => { const on = box.classList.contains('on'); if (on && !FE.on && ready()) { FE.on = true; syncDisp(); renderPanel(); renderBar(); drawOv(); cw.classList.add('fe-on'); } else if (!on && FE.on) { FE.on = false; FE.D = null; FE.tool = 'select'; cw.classList.remove('fe-on', 'fe-draw'); drawOv(); renderBar(); } }).observe(box, {attributes: true, attributeFilter: ['class']});
    }
    renderPanel();
  },
  onShow() { if (ready() && !FE.on) { FE.on = true; syncDisp(); cw.classList.add('fe-on'); renderBar(); drawOv(); } }});
jkUI.registerMenuItem({menu: '表示', id: 'fl-edit', label: 'フロア／ラインを編集', action: () => open_(), shortcutId: 'fl-edit'});

// 自分の格子（このパネルの中。以前の「グリッドデザイナー」の設定はそのまま使える）
(function () {
  const JK = window.JKDT;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('#dt-ggo,#dt-gsn,#dt-gno'); if (!b || !JK || !ready()) return;
    const val = id => parseFloat($$(id).value);
    if (b.id === 'dt-ggo') { const sp = val('dt-gsp'); if (!(sp >= 0.1 && sp <= 50)) { say('間隔は 0.1〜50 の数にしてください'); return; } JK.setGrid(M, {sp, ox: val('dt-gox') || 0, oy: val('dt-goy') || 0, color: $$('dt-gcol').value}); edited(true); say('自分の格子を引きました'); }
    else if (b.id === 'dt-gsn') { if (!M.grid) { say('先に「格子を引く」を押してください'); return; } if (typeof syncSnapOpt === 'function') { try { syncSnapOpt(); } catch (x) { /* 無視 */ } } $$('snap').value = 'grid'; say('吸着を自分の格子にしました'); }
    else { if (!M.grid) { say('格子はありません'); return; } JK.setGrid(M, null); edited(true); say('自分の格子を消しました'); }
  });
})();

// 画面の更新・拡大のたびに、ハンドルと寸法を描き直す
const _refresh = refresh;
refresh = function (full) {
  _refresh(full);
  if (FE.sel >= (ready() ? RM().length : 0)) FE.sel = -1;
  if (FE.on) { ensureRedraw(); drawOv(); if (!FE.D) renderPanel(); }
};
let rq = 0;
function ensureRedraw() { if (FLD && FLD.F !== RF()) FLD.setField(RF()); }
if (typeof MutationObserver !== 'undefined') new MutationObserver(() => { if (FE.on && !rq) rq = requestAnimationFrame(() => { rq = 0; drawOv(); }); }).observe(svg, {attributes: true, attributeFilter: ['viewBox']});
const _setTool = setTool;
setTool = function (t) { if (FE.on && t !== 'select') close(); _setTool(t); };

// 見た目
const css = document.createElement('style');
css.textContent = `
.fe{padding:10px 12px;font-size:13px}.fe h4{margin:0 0 6px;font-size:12px;color:#9aa6bd;display:flex;align-items:center;gap:8px;justify-content:space-between}.fe h4 small{font-weight:400;color:#7d879c}
.fe-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}.fe-top b{font-size:15px}
.fe-hint{background:#16233a;border:1px solid #2b4a7a;color:#cfe3ff;border-radius:8px;padding:6px 9px;font-size:12px;margin-bottom:8px}
.fe-acts{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px}.fe-acts button{padding:7px 10px}
.fe-sec{border-top:1px solid #2a3040;padding:8px 0}.fe-note{font-size:11.5px;color:#9aa6bd;margin:4px 0}.fe-empty{color:#8a94aa;font-size:12px;padding:8px 2px}
.fe-size{display:flex;align-items:center;flex-wrap:wrap;gap:6px}.fe-size label{display:flex;align-items:center;gap:4px}.fe input[type=number],.fe input[type=text],.fe select{background:#11141a;border:1px solid #333b4d;color:#e8ecf5;border-radius:6px;padding:5px 6px;min-width:0}
.fe-seg{display:inline-flex;border:1px solid #333b4d;border-radius:7px;overflow:hidden}.fe-seg button{border:0;border-radius:0;padding:6px 11px;background:#161a22}.fe-seg button.on{background:#2b6cb0;color:#fff}
.fe-tools,.fe-chips{display:flex;flex-wrap:wrap;gap:5px}.fe-tool{display:inline-flex;flex-direction:column;align-items:center;gap:1px;min-width:46px;padding:5px 6px;border-radius:8px;background:#161a22;border:1px solid #333b4d;color:#d6dcea;font-size:11px}.fe-tool.on{background:#2b6cb0;border-color:#5aa0ee;color:#fff}.fe-tool span{line-height:1.1}
.fe-snap{font-weight:400;font-size:11.5px;color:#9aa6bd;display:flex;align-items:center;gap:4px}.fe-add{margin-top:6px}.fe-add select{width:100%}
.fe-list{display:flex;flex-direction:column;gap:3px}.fe-row{display:flex;align-items:center;gap:4px;border:1px solid #2a3040;border-radius:8px;background:#141821;padding:2px 4px;min-height:38px}.fe-row.on{border-color:#5aa0ee;background:#172640}.fe-row.off .fe-name{opacity:.5}
.fe-row button{background:none;border:0;color:#cdd5e6;padding:4px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;min-width:32px;min-height:32px}.fe-row .fe-name{flex:1;justify-content:flex-start;gap:7px;text-align:left;min-width:0}.fe-name i{display:inline-flex;color:#9fb4d8}.fe-name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fe-sw{position:relative;width:26px;height:26px;border-radius:7px;border:1px solid #4a5368;overflow:hidden;flex:none;cursor:pointer}.fe-sw span{position:absolute;inset:0}.fe-sw input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}
.fe-lock.on{color:#ffd23f}.fe-eye[aria-pressed=false]{color:#6b7488}
.fe-insp{background:#101420;border:1px solid #2a3040;border-radius:10px;padding:9px}.fe-ih{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px}.fe-ih b{display:flex;align-items:center;gap:6px;min-width:0}.fe-ib{display:flex;gap:4px}.fe-ib button{padding:5px 8px;font-size:12px}.fe-del{color:#ff8f8f}
.fe-line{display:flex;align-items:center;gap:8px;margin:6px 0}.fe-line>span{width:38px;color:#9aa6bd;font-size:12px;flex:none}.fe-mm{display:flex;align-items:center;gap:3px}.fe-mm small{color:#7d879c}
.fe-chip{padding:5px 9px;border-radius:999px;background:#161a22;border:1px solid #333b4d;color:#d6dcea;font-size:12px}.fe-chip.on{background:#2b6cb0;border-color:#5aa0ee;color:#fff}.fe-chip:disabled,.fe input:disabled{opacity:.45}
.fe-col{width:26px;height:26px;border-radius:50%;border:2px solid #4a5368;padding:0;position:relative;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:14px}.fe-col.on{border-color:#5aa0ee;box-shadow:0 0 0 2px #2b6cb0}.fe-colpick{background:#161a22;overflow:hidden}.fe-colpick input{position:absolute;inset:0;opacity:0;width:100%;height:100%}
.fe-g2{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0}.fe-g2 label,.fe-wide{display:flex;flex-direction:column;gap:2px;font-size:11.5px;color:#9aa6bd}.fe-g2 input,.fe-wide input{width:100%}.fe-wide{margin:6px 0}
.fe-chk{display:flex;align-items:center;gap:6px;font-size:12px;margin:5px 0;color:#cdd5e6}.fe-btns{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.fe-more{border-top:1px solid #2a3040;padding-top:8px;margin-top:6px}.fe-more summary{cursor:pointer;color:#9fb4d8;font-size:12px}
#fe-bar{position:absolute;z-index:40;top:8px;left:50%;transform:translateX(-50%);display:none;gap:4px;align-items:center;background:#161c2acc;border:1px solid #3a4a6a;border-radius:12px;padding:4px 6px;backdrop-filter:blur(6px);max-width:calc(100% - 16px);overflow-x:auto}#fe-bar .fe-bt{font-size:11px;color:#9fb4d8;padding:0 6px;white-space:nowrap}
#canvaswrap.fe-on #svg{cursor:default}#canvaswrap.fe-draw #svg{cursor:crosshair}
.fe-dlg{max-width:760px;width:calc(100vw - 24px)}.fe-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}.fe-card{display:flex;flex-direction:column;gap:3px;text-align:left;padding:8px;border-radius:12px;background:#171b24;border:1px solid #333b4d;color:#e6ebf5}.fe-card:hover,.fe-card:focus-visible{border-color:#5aa0ee}.fe-card .th{background:#fff;border-radius:8px;height:104px;display:flex;align-items:center;justify-content:center;overflow:hidden}.fe-card .th svg{max-height:100px;width:auto;max-width:100%}.fe-th-venue{background:#223!important;color:#9fb4d8}.fe-card small{color:#9aa6bd;font-size:11.5px}.fe-note{color:#9aa6bd}
.mp .fe-row{min-height:46px}.mp .fe-row button{min-width:44px;min-height:44px}.mp .fe-sw{width:40px;height:40px}.mp .fe-tool{min-width:56px;min-height:48px}.mp .fe-chip{min-height:40px;padding:8px 13px}.mp .fe-col{width:40px;height:40px}.mp .fe input[type=number],.mp .fe input[type=text],.mp .fe select{min-height:42px;font-size:16px}.mp .fe-seg button{min-height:40px}.mp .fe-acts button,.mp .fe-top button,.mp .fe-btns button,.mp .fe-ib button{min-height:44px}.mp .fe-chk{min-height:44px}.mp .fe-chk input{width:22px;height:22px}.mp #fe-bar{top:4px}.mp #fe-bar .fe-tool{min-width:54px;min-height:46px}
`;
document.head.appendChild(css);

// コマンド検索・ショートカット表への登録
window.jkFlActions = function (def) {
  const sh = (id, name, keys, kw, fn) => def(id, name, 'view', keys, {icon: 'gridd', kw, need: 'show', run: fn});
  sh('fl-edit', 'フロア／ラインを編集', [], 'ふろあ らいん へんしゅう ゆか せん ぐりっど でざいなー くろ 30m 20m 四角 円 もじ しゃせん てんぷれーと れいやー', () => open_());
  sh('fl-gallery', 'フロアのテンプレートを選ぶ', [], 'ふろあ てんぷれーと ばすけ ぱれーど ふっとぼーる すてーじ はくし こんてすと', () => { open_(); setTimeout(gallery, 80); });
  sh('fl-venue', 'フロアの線を会場の標準に戻す', [], 'ふろあ ひょうじゅん もどす りせっと', () => applyPreset('__venue'));
};
// 旧「自分の格子」の入口も、このエディターに集約する
if (window.JKDT_UI && JKDT_UI.ops && JKDT_UI.ops.griddesign) { JKDT_UI.ops.griddesign.run = () => open_('grid'); JKDT_UI.ops.griddesign.name = '自分の格子（フロア／ラインエディターの中）'; }
}());
