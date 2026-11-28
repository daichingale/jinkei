// Pyware 3D の基本ツールに対応する機能の、画面に依存しない部分（幾何・選び方・モデルの書き換え）。
// ブラウザでは window.JKDT、Node では module.exports（tests/tools_pyware.js で検証）。
// モデル（M）を書き換える関数は M をその場で書き換える（エディタの edited() が1回の操作＝元に戻す1回にまとめる）。
//   M = エディタの編集モデル（jinkei model の JSON）  R = 組み立て結果 { data, handles, members, owner }
//   k = セットの番号  ids = メンバーの番号（R.data.performers の添字）
(function (root) {
'use strict';
const clone = o => JSON.parse(JSON.stringify(o));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r3 = v => Math.round(v * 1000) / 1000;
const num6 = v => { const x = Math.round(v * 1e6) / 1e6; return String(Object.is(x, -0) ? 0 : x); };
const P2 = p => [num6(p[0]), num6(p[1])];
const numOf = v => {
  if (typeof v === 'number') return v;
  if (v == null) return NaN;
  const s = String(v).trim();
  if (s === '' || !/^[-+*/().\d\s]+$/.test(s)) return NaN;
  try { const r = Function('"use strict";return (' + s + ')')(); return typeof r === 'number' && isFinite(r) ? r : NaN; } catch (e) { return NaN; }
};

// ================= 会場の単位 =================
// 1歩の長さ（座標の単位）。football は座標そのものが歩、それ以外はメートル（1歩 = stride_m。既定 62.5cm）
function stepUnit(field) { return field && field.type === 'football' ? 1 : (field && field.stride_m) || 0.625; }
// 「N to 5」の1歩の長さ（座標の単位）。5m（football は 8 歩）を N 歩で歩く
function paceUnit(field, perFive) { return (field && field.type === 'football' ? 8 : 5) / perFive; }

// ================= 図形の作り方（描いた線 → 隊形の定義） =================
// Douglas-Peucker: 折れ線を、ずれが tol 以下になるまで間引く
function rdp(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Array(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let md = -1, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segDist(pts[i], pts[a], pts[b]);
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol) { keep[mi] = true; stack.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return dist(p, [a[0] + dx * t, a[1] + dy * t]);
}
function polyLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }
// 手描きの線 → 曲線（通過点を最大 maxPts 個に間引く）。ほぼ直線なら直線
function freeformShape(stroke, o) {
  o = o || {};
  const maxPts = o.maxPts || 12, len = polyLen(stroke);
  if (stroke.length < 2 || len < 0.5) return null;
  const a = stroke[0], b = stroke[stroke.length - 1];
  let tol = o.tol || Math.max(len * 0.012, 0.15), pts = rdp(stroke, tol);
  for (let g = 0; pts.length > maxPts && g < 40; g++) { tol *= 1.3; pts = rdp(stroke, tol); }
  if (pts.length === 2 || stroke.every(p => segDist(p, a, b) < Math.max(0.25, len * 0.02))) return {kind: 'line', a: P2(a), b: P2(b)};
  return {kind: pts.length === 2 ? 'line' : 'curve', pts: pts.map(P2)};
}
// ペンツール: 点（anchor）とそこから引いた手（h = 出ていく側の制御点。引かなければ anchor と同じ）→ bezier の点列（3n+1 個）
function bezierPts(anchors) {
  const out = [];
  anchors.forEach((a, i) => {
    const h = a.h || a.p, inC = [2 * a.p[0] - h[0], 2 * a.p[1] - h[1]];
    if (i > 0) out.push(inC);
    out.push(a.p);
    if (i < anchors.length - 1) out.push(h);
  });
  return out;
}
function ngonPts(c, r, sides, rotDeg) {
  const n = Math.max(3, Math.round(sides)), a0 = (rotDeg == null ? -90 : rotDeg) * Math.PI / 180, v = [];
  for (let i = 0; i < n; i++) { const t = a0 + 2 * Math.PI * i / n; v.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); }
  return v;
}

// ================= 塗りつぶし（エンジンの fill と同じ式。プレビューと人数の確認用） =================
function inPoly(p, poly) {
  const m = poly.length;
  let inside = false;
  for (let i = 0; i < m; i++) {
    const a = poly[i], b = poly[(i + 1) % m];
    if (segDist(p, a, b) < 1e-9) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function polyArea(poly) { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; }
function fillLattice(poly, s) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const nx = Math.floor((x1 - x0) / s + 1e-9) + 1, ny = Math.floor((y1 - y0) / s + 1e-9) + 1;
  const ox = x0 + ((x1 - x0) - (nx - 1) * s) / 2, oy = y0 + ((y1 - y0) - (ny - 1) * s) / 2, v = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = [ox + i * s, oy + j * s]; if (inPoly(p, poly)) v.push(p); }
  return v;
}
// 輪郭 poly の内側の位置を n 点。spacing = 格子の間隔（null なら人数ぴったりになる最大の間隔）。失敗すると文字列
function fillPositions(poly, spacing, n) {
  if (poly.length < 3) return 'fill は3点以上の輪郭が必要です';
  const area = polyArea(poly);
  if (area <= 1e-9) return 'fill の輪郭が閉じた面になっていません（3点が一直線です）';
  if (spacing != null && spacing <= 0) return 'fill の spacing は正の数にしてください';
  let s = spacing != null ? spacing : Math.sqrt(area / Math.max(n, 1)) * 1.2;
  let pts = fillLattice(poly, s), tries = 0;
  while (pts.length < n) { s *= 0.995; pts = fillLattice(poly, s); if (++tries > 4000 || s < 1e-3) return 'fill: 輪郭が小さすぎて人数ぶんの位置が取れません'; }
  const total = pts.length;
  if (pts.length > n) {
    const c = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
    const dd = pts.map(p => dist(p, c)), idx = pts.map((_, i) => i).sort((a, b) => (dd[a] < dd[b] ? -1 : dd[a] > dd[b] ? 1 : a - b));
    pts = idx.slice(0, n).sort((a, b) => a - b).map(i => pts[i]);
  }
  pts.lattice = total; pts.spacing = s;
  return pts;
}

// ================= 選び方 =================
// スポットライト: 中心 c・半径 r の円の中の人
function spotlight(pos, c, r) { const out = []; pos.forEach((p, i) => { if (dist(p, c) <= r + 1e-9) out.push(i); }); return out; }
// プロファイル: 描いた線（折れ線）から tol 以内にいる人。線に沿った順（始点側から）で返す
function profile(pos, line, tol) {
  const out = [];
  pos.forEach((p, i) => {
    let best = Infinity, along = 0, acc = 0;
    for (let j = 1; j < line.length; j++) {
      const a = line[j - 1], b = line[j], L = dist(a, b), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0, d = dist(p, [a[0] + dx * t, a[1] + dy * t]);
      if (d < best) { best = d; along = acc + L * t; }
      acc += L;
    }
    if (line.length === 1) { best = dist(p, line[0]); }
    if (best <= tol + 1e-9) out.push([i, along]);
  });
  return out.sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(x => x[0]);
}
// 楽器 → 系統
const FAMILY = {};
for (const x of ['trumpet', 'mellophone', 'marching_horn', 'horn', 'trombone', 'euphonium', 'marching_euphonium', 'tuba', 'marching_tuba', 'sousaphone']) FAMILY[x] = ['brass', '金管'];
for (const x of ['piccolo', 'flute', 'oboe', 'bassoon', 'eb_clarinet', 'clarinet', 'alto_clarinet', 'bass_clarinet', 'soprano_sax', 'alto_sax', 'tenor_sax', 'baritone_sax']) FAMILY[x] = ['wood', '木管'];
for (const x of ['snare', 'tenors', 'bass_drum', 'bass1', 'bass2', 'bass3', 'bass4', 'bass5', 'cymbals_mid', 'cymbals_high', 'glockenspiel', 'xylophone']) FAMILY[x] = ['perc', '打楽器'];
FAMILY.flag = ['flag', 'フラッグ'];
// 選択のためのチップ（セクション・系統・奇数/偶数・前/後ろ・左/右半分）。それぞれ {id, label, ids}
function selectChips(D, pos) {
  const chips = [], N = D.performers.length, all = D.performers.map((_, i) => i);
  chips.push({id: 'all', label: '全員', ids: all});
  D.sections.forEach((s, j) => chips.push({id: 'sec' + j, label: s.label, color: s.color, ids: all.filter(i => D.performers[i].sec === j)}));
  const fam = new Map();
  D.sections.forEach((s, j) => { const f = FAMILY[s.instrument]; if (f) { if (!fam.has(f[0])) fam.set(f[0], {id: 'fam-' + f[0], label: f[1], ids: []}); fam.get(f[0]).ids.push(...all.filter(i => D.performers[i].sec === j)); } });
  if (fam.size >= 2 || (fam.size === 1 && D.sections.length > 1)) for (const f of fam.values()) chips.push(f);
  if (pos && N > 1) {
    const num = i => parseInt((D.performers[i].id.match(/(\d+)$/) || [0, i + 1])[1], 10);
    chips.push({id: 'odd', label: '奇数番', ids: all.filter(i => num(i) % 2 === 1)}, {id: 'even', label: '偶数番', ids: all.filter(i => num(i) % 2 === 0)});
    const ys = pos.map(p => p[1]).sort((a, b) => a - b), xs = pos.map(p => p[0]).sort((a, b) => a - b), my = (ys[0] + ys[N - 1]) / 2, mx = (xs[0] + xs[N - 1]) / 2;
    chips.push({id: 'front', label: '前半分（客席側）', ids: all.filter(i => pos[i][1] < my)}, {id: 'back', label: '後ろ半分', ids: all.filter(i => pos[i][1] >= my)},
      {id: 'left', label: '下手半分', ids: all.filter(i => pos[i][0] < mx)}, {id: 'right', label: '上手半分', ids: all.filter(i => pos[i][0] >= mx)});
  }
  return chips.filter(c => c.ids.length);
}
// 選択の履歴（戻る・進む・最近の選択）
function SelHistory(max) { this.max = max || 30; this.list = []; this.i = -1; }
SelHistory.prototype.push = function (ids) {
  const a = [...ids].sort((x, y) => x - y);
  if (a.length < 1) return;
  const key = a.join(',');
  if (this.i >= 0 && this.list[this.i].join(',') === key) return;
  this.list = this.list.slice(0, this.i + 1);
  this.list.push(a);
  if (this.list.length > this.max) this.list.shift();
  this.i = this.list.length - 1;
};
SelHistory.prototype.canBack = function () { return this.i > 0; };
SelHistory.prototype.canFwd = function () { return this.i >= 0 && this.i < this.list.length - 1; };
SelHistory.prototype.back = function () { if (!this.canBack()) return null; this.i--; return this.list[this.i].slice(); };
SelHistory.prototype.fwd = function () { if (!this.canFwd()) return null; this.i++; return this.list[this.i].slice(); };
// 最近の選択（新しい順・重複なし・2人以上）
SelHistory.prototype.recent = function (n) { const seen = new Set(), out = []; for (let j = this.list.length - 1; j >= 0 && out.length < (n || 8); j--) { const k = this.list[j].join(','); if (!seen.has(k)) { seen.add(k); out.push(this.list[j].slice()); } } return out; };

// ================= 人の並び（経路順） =================
// 近い人を順にたどった並び（端から）。線・曲線に並んだ人は、そのまま線に沿った順になる
function chainOrder(pos, ids) {
  if (ids.length <= 2) return ids.slice();
  const c = [ids.reduce((a, i) => a + pos[i][0], 0) / ids.length, ids.reduce((a, i) => a + pos[i][1], 0) / ids.length];
  let sxx = 0, syy = 0, sxy = 0;
  for (const i of ids) { const dx = pos[i][0] - c[0], dy = pos[i][1] - c[1]; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const a = 0.5 * Math.atan2(2 * sxy, sxx - syy), u = [Math.cos(a), Math.sin(a)];
  const proj = i => (pos[i][0] - c[0]) * u[0] + (pos[i][1] - c[1]) * u[1];
  let start = ids[0];
  for (const i of ids) if (proj(i) < proj(start) - 1e-9 || (Math.abs(proj(i) - proj(start)) <= 1e-9 && i < start)) start = i;
  const left = new Set(ids), out = [start];
  left.delete(start);
  while (left.size) {
    const last = pos[out[out.length - 1]];
    let best = -1, bd = Infinity;
    for (const i of ids) if (left.has(i)) { const d = dist(pos[i], last); if (d < bd - 1e-9) { bd = d; best = i; } }
    out.push(best); left.delete(best);
  }
  return out;
}
// 並び順 → 並べ方の名前
const ORDERS = [['lr', '下手から上手へ'], ['rl', '上手から下手へ'], ['fb', '客席側から奥へ'], ['bf', '奥から客席側へ'], ['chain', '並んでいる順（線・曲線に沿って）'], ['sel', '番号順']];
function orderIds(pos, ids, how) {
  const a = ids.slice();
  const by = f => a.sort((x, y) => (f(x) - f(y)) || (x - y));
  switch (how) {
    case 'lr': return by(i => pos[i][0]);
    case 'rl': return by(i => -pos[i][0]);
    case 'fb': return by(i => pos[i][1]);
    case 'bf': return by(i => -pos[i][1]);
    case 'chain': return chainOrder(pos, ids);
    default: return a.sort((x, y) => x - y);
  }
}

// ================= 位置の変更（結果は Map(番号 → [x, y]) ） =================
// 押す: 選んだ人を dx, dy 動かす。mirror = 中心線（cx）より下手側の人は左右を逆に（左右対称に開く・閉じる）
function pushMoves(pos, ids, o) {
  const dx = o.dx || 0, dy = o.dy || 0, out = new Map();
  let cx = o.cx;
  if (cx == null) cx = ids.reduce((a, i) => a + pos[i][0], 0) / Math.max(ids.length, 1);
  for (const i of ids) {
    const left = pos[i][0] < cx - 1e-9, onC = Math.abs(pos[i][0] - cx) <= 1e-9;
    const sx = o.mirror && left ? -dx : (o.mirror && onC ? 0 : dx);
    out.set(i, [r3(pos[i][0] + sx), r3(pos[i][1] + dy)]);
  }
  return out;
}
// 固定間隔のフロート: 選んだ人を、人どうしの間隔（並んでいる順に隣との距離）を保ったまま動かす。
// grab の人を target に置き、両側の人が順にその人を追いかける（ロープ）。隣との距離は動かす前と同じ
function floatRope(pos, ids, grab, target) {
  const order = chainOrder(pos, ids), g = order.indexOf(grab), out = new Map();
  if (g < 0) return out;
  out.set(grab, target.slice());
  const walk = dir => {
    let prevNew = target;
    for (let j = g + dir; j >= 0 && j < order.length; j += dir) {
      const i = order[j], was = order[j - dir], d = dist(pos[i], pos[was]);
      let vx = pos[i][0] - prevNew[0], vy = pos[i][1] - prevNew[1], L = Math.hypot(vx, vy);
      if (L < 1e-9) { vx = pos[i][0] - pos[was][0]; vy = pos[i][1] - pos[was][1]; L = Math.hypot(vx, vy) || 1; }
      const np = [prevNew[0] + vx / L * d, prevNew[1] + vy / L * d];
      out.set(i, np);
      prevNew = np;
    }
  };
  walk(1); walk(-1);
  for (const [i, p] of out) out.set(i, [r3(p[0]), r3(p[1])]);
  return out;
}
// 吸着: grid = 値 g の格子 / step = 最寄りの 5m ポイントからの歩数が整数になるように / point = 最寄りの 5m ポイント
function snapMoves(pos, ids, mode, o) {
  o = o || {};
  const out = new Map(), u = o.unit || 1, g = o.grid || 0.5;
  for (const i of ids) {
    const p = pos[i];
    let q;
    if (mode === 'point' && o.nearest) q = o.nearest(p[0], p[1]);
    else if (mode === 'step' && o.nearest) { const n = o.nearest(p[0], p[1]); q = [n[0] + Math.round((p[0] - n[0]) / u) * u, n[1] + Math.round((p[1] - n[1]) / u) * u]; }
    else q = [Math.round(p[0] / g) * g, Math.round(p[1] / g) * g];
    out.set(i, [r3(q[0]), r3(q[1])]);
  }
  return out;
}
// 2人の位置を入れ替える
function swapMoves(pos, a, b) { return new Map([[a, pos[b].slice()], [b, pos[a].slice()]]); }
// 前の形に合わせて順番で割り当てる並び: 前のセットでの位置を dir（今の隊形の始点→終点の向き）に射影した順
function matchOrder(prevPos, ids, dir) {
  const d = dir && Math.hypot(dir[0], dir[1]) > 1e-9 ? dir : [1, 0];
  return ids.slice().sort((a, b) => ((prevPos[a][0] * d[0] + prevPos[a][1] * d[1]) - (prevPos[b][0] * d[0] + prevPos[b][1] * d[1])) || (a - b));
}

// ================= スタッガー・ペース・トランジションの長さ =================
// スタッガー: 並んだ順に delay カウントずつ出発を遅らせる。counts = そのセットの移動カウント。
// mode 'ripple' = 全員が同じ時間かけて動く（最後の人はセットの終わりに着く）、'arrive' = 出発だけ遅らせ、着くのは全員いっしょ
function staggerPlan(order, o) {
  const n = order.length, counts = o.counts, delay = o.delay;
  if (n < 2 || !(counts > 0)) return {ok: false, error: '2人以上と、移動のあるセットが必要です'};
  let d = delay;
  const maxDelay = (counts - Math.max(0.5, o.minMove || 1)) / (n - 1);
  let clamped = false;
  if (d * (n - 1) > counts - 0.5 + 1e-9) { d = Math.floor(Math.max(maxDelay, 0) * 100) / 100; clamped = true; }
  if (!(d > 0)) return {ok: false, error: `カウントが足りません（${n}人を ${delay} カウントずつ遅らせるには ${r3(delay * (n - 1) + 1)} カウント以上が必要です）`};
  const dur = o.mode === 'arrive' ? null : counts - d * (n - 1);
  const items = order.map((id, j) => ({id, wait: r3(d * j), within: dur == null ? r3(counts - d * j) : r3(dur)}));
  return {ok: true, items, delay: d, clamped};
}
// 動く距離（経路があれば経路、曲がり bend があれば弧の長さ）
function moveLen(prev, cur, route, bend) {
  if (route && route.length) { let s = 0, a = prev; for (const p of route) { s += dist(a, p); a = p; } return s + dist(a, cur) * 0; }
  const d = dist(prev, cur);
  if (bend && Math.abs(bend) > 1e-6 && d > 1e-9) { const th = Math.abs(bend) * Math.PI / 180; return d * th / (2 * Math.sin(th / 2)); }
  return d;
}
// ペース: 全員が stepLen（座標の単位）以下の歩幅で歩けるカウント数
function pacePlan(D, k, stepLen, o) {
  o = o || {};
  if (k < 1 || !D.sets[k]) return {ok: false, error: '最初のセットには移動がありません'};
  const prev = D.sets[k - 1].pos, cur = D.sets[k].pos, S = D.sets[k];
  let worst = 0, who = -1;
  cur.forEach((p, i) => {
    const wait = (S.wait && S.wait[i]) || 0, L = moveLen(prev[i], p, S.route && S.route[i], S.bend && S.bend[i]);
    const need = L / stepLen + wait;
    if (need > worst + 1e-12) { worst = need; who = i; }
  });
  let counts = Math.max(1, Math.ceil(worst - 1e-9));
  const m = o.multiple || 1;
  if (m > 1) counts = Math.ceil(counts / m) * m;
  return {ok: true, counts, raw: worst, who, moves: worst > 1e-9};
}

// ================= モデルの書き換え（M をその場で変更） =================
const isIndividual = st => st.shape.kind === 'at' && !st.xf.length && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(st.group.trim()) && st.group.trim() !== 'all';
const mkStmt = (group, shape) => ({group, shape, xf: [], assign: null, wait: null, within: null, bend: null, face: null, step: null, action: null, pose: null, carry: null, note: [], tail: null, line: 0});
// 属性だけの文より前に入れる
function pushPositional(set, st, at) {
  let i = at != null ? at : set.stmts.length;
  if (at == null) while (i > 0 && set.stmts[i - 1].shape.kind === 'attr') i--;
  set.stmts.splice(i, 0, st);
  return st;
}
// 1人の個別の位置（at 文）を置く／更新する。wait / within / bend を一緒に指定できる
function setPos(M, R, k, i, x, y, extra) {
  const id = R.data.performers[i].id, set = M.sets[k];
  const idx = set.stmts.findIndex(st => isIndividual(st) && st.group.trim() === id);
  const own = R.owner && R.owner[k] ? R.owner[k][i] : -1;
  let st;
  if (idx >= 0 && (own === idx || idx === set.stmts.length - 1 || set.stmts.slice(idx + 1).every(s => isIndividual(s) || s.shape.kind === 'attr'))) { st = set.stmts[idx]; st.shape.p = [num6(x), num6(y)]; }
  else {
    let keep = null;
    if (idx >= 0) { keep = set.stmts[idx]; set.stmts.splice(idx, 1); }
    st = pushPositional(set, mkStmt(id, {kind: 'at', p: [num6(x), num6(y)]}));
    if (keep) for (const f of ['wait', 'within', 'bend', 'face', 'step', 'action', 'pose', 'carry']) st[f] = keep[f];
  }
  if (extra) Object.assign(st, extra);
  return st;
}
function applyMoves(M, R, k, moves) { for (const [i, p] of moves) setPos(M, R, k, i, p[0], p[1]); return moves.size; }
function removeIndividuals(M, R, k, ids) {
  const names = new Set(ids.map(i => R.data.performers[i].id));
  M.sets[k].stmts = M.sets[k].stmts.filter(st => !(isIndividual(st) && names.has(st.group.trim())));
}
// メンバーの並びから「tp3..tp5」のような対象の文字列を作る
function groupOf(D, ids) {
  const info = ids.map(i => { const p = D.performers[i], sid = D.sections[p.sec].id; return {sid, n: parseInt(p.id.slice(sid.length)), id: p.id}; });
  const out = [];
  for (let j = 0; j < info.length;) {
    let e = j;
    while (e + 1 < info.length && info[e + 1].sid === info[j].sid && info[e + 1].n === info[e].n + 1) e++;
    out.push(e - j >= 2 ? `${info[j].id}..${info[e].id}` : info.slice(j, e + 1).map(x => x.id).join(' + '));
    j = e + 1;
  }
  return out.join(' + ');
}
// 新しい隊形の文を入れる。対象が全員この文で上書きされる古い隊形は消す。at は先頭の消えた文の場所に入れる
function addPositional(M, R, k, ids, group, shape, extra) {
  const chosen = new Set(ids), mem = R.members[k] || [], set = M.sets[k], names = new Set(ids.map(i => R.data.performers[i].id));
  const aligned = set.stmts.length === mem.length;
  set.stmts = set.stmts.filter((st, si) => {
    if (isIndividual(st) && names.has(st.group.trim())) return false;
    if (aligned && st.shape.kind !== 'attr' && !isIndividual(st) && mem[si] && mem[si].length && mem[si].every(i => chosen.has(i))) return false;
    return true;
  });
  const st = pushPositional(set, mkStmt(group, shape));
  if (extra) Object.assign(st, extra);
  return st;
}

// ---- 文の並び順（スロット順）と経路 ----
// 文 si の対象メンバーを、隊形の席の順（slots）に並べたもの
function membersInSlotOrder(R, k, si) {
  const mem = R.members[k][si] || [], sl = R.data.sets[k].slots && R.data.sets[k].slots[si];
  if (!sl || sl.length !== mem.length) return mem.slice();
  return mem.map((id, j) => [id, sl[j]]).sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(x => x[0]);
}
// 文の形の「通る線」を点列にしたもの（座標はハンドルから）。作れなければ null
function pathOfStmt(M, R, k, si) {
  const st = M.sets[k].stmts[si], hs = R.handles[k] && R.handles[k][si];
  if (!st || !hs || !hs.length) return null;
  const by = Object.fromEntries(hs.map(h => [h[0], [h[1], h[2]]]));
  const s = st.shape;
  switch (s.kind) {
    case 'line': return by.a && by.b ? {pts: [by.a, by.b], curved: false} : null;
    case 'poly': return {pts: hs.map(h => [h[1], h[2]]), curved: false};
    case 'curve': case 'follow': return {pts: hs.map(h => [h[1], h[2]]), curved: true};
    case 'bezier': {
      const pts = hs.map(h => [h[1], h[2]]), dense = [];
      for (let q = 0; q + 3 < pts.length; q += 3) for (let t = 0; t < 12; t++) { const u = t / 12, a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3; dense.push([a * pts[q][0] + b * pts[q + 1][0] + c * pts[q + 2][0] + d * pts[q + 3][0], a * pts[q][1] + b * pts[q + 1][1] + c * pts[q + 2][1] + d * pts[q + 3][1]]); }
      dense.push(pts[pts.length - 1]);
      return {pts: dense, curved: true};
    }
    case 'arc': {
      if (!by.c || !by.a1) return null;
      const c = by.c, r = dist(c, by.a1), a1 = numOf(s.a1), a2 = numOf(s.a2);
      if (!isFinite(a1) || !isFinite(a2)) return null;
      const n = Math.max(2, Math.ceil(Math.abs(a2 - a1) / 20)), pts = [];
      for (let j = 0; j <= n; j++) { const a = (a1 + (a2 - a1) * j / n) * Math.PI / 180; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
      return {pts, curved: true};
    }
    default: return null;
  }
}
// 経路を端から端へつなぐ。始点・向きは、つなぎ目のすきまの合計がいちばん小さくなるものにする
function joinPaths(paths) {
  const chainFrom = (start, flip) => {
    const rest = paths.map((p, i) => i).filter(i => i !== start);
    const first = {i: start, rev: flip, pts: flip ? paths[start].pts.slice().reverse() : paths[start].pts.slice()};
    const order = [first];
    let gap = 0, cur = first;
    while (rest.length) {
      const end = cur.pts[cur.pts.length - 1];
      let bj = 0, bf = false, bd = Infinity;
      rest.forEach((q, j) => {
        const pts = paths[q].pts, d0 = dist(end, pts[0]), d1 = dist(end, pts[pts.length - 1]);
        if (d0 < bd - 1e-9) { bd = d0; bj = j; bf = false; }
        if (d1 < bd - 1e-9) { bd = d1; bj = j; bf = true; }
      });
      const qi = rest.splice(bj, 1)[0], pts = paths[qi].pts.slice();
      if (bf) pts.reverse();
      cur = {i: qi, rev: bf, pts};
      order.push(cur); gap += bd;
    }
    return {order, gap};
  };
  let best = null;
  paths.forEach((_, i) => { for (const flip of [false, true]) { const c = chainFrom(i, flip); if (!best || c.gap < best.gap - 1e-9) best = c; } });
  const pts = [];
  for (const p of best.order) for (const q of p.pts) if (!pts.length || dist(pts[pts.length - 1], q) > 1e-6) pts.push(q);
  return {order: best.order, pts, curved: best.order.some(p => paths[p.i].curved)};
}

// ---- つなぐ（グルー） ----
// 選んだ人の隊形（2つ以上）を1つの形にまとめる。選んだ人がちょうど複数の文の対象全員なら、それぞれの形の線をつないで 1 本の曲線／折れ線に。
// そうでなければ、選んだ人を並んでいる順（経路順）にたどる曲線にする。
function glue(M, R, k, ids) {
  ids = [...new Set(ids)];
  if (ids.length < 2) return {ok: false, error: '2人以上選んでください（つなげる人を選びます）'};
  const set = M.sets[k], D = R.data, chosen = new Set(ids), mem = R.members[k] || [];
  const aligned = set.stmts.length === mem.length;
  const owners = new Set();
  ids.forEach(i => { const o = R.owner && R.owner[k] ? R.owner[k][i] : -1; if (o >= 0) owners.add(o); });
  const whole = si => aligned && set.stmts[si] && set.stmts[si].shape.kind !== 'attr' && !isIndividual(set.stmts[si]) && mem[si] && mem[si].length && mem[si].every(i => chosen.has(i));
  const sis = [...owners].filter(whole).sort((a, b) => a - b);
  const covered = new Set(); sis.forEach(si => mem[si].forEach(i => covered.add(i)));
  const exact = sis.length >= 2 && ids.every(i => covered.has(i));
  const paths = exact ? sis.map(si => pathOfStmt(M, R, k, si)) : [];
  let shape, order;
  if (exact && paths.every(Boolean)) {
    const j = joinPaths(paths);
    order = [];
    j.order.forEach(p => { const ms = membersInSlotOrder(R, k, sis[p.i]); order.push(...(p.rev ? ms.slice().reverse() : ms)); });
    if (!j.curved) shape = {kind: 'poly', pts: j.pts.map(P2)};
    else {
      let tol = 0.05, pts = rdp(j.pts, tol);
      while (pts.length > 16 && tol < 5) { tol *= 1.4; pts = rdp(j.pts, tol); }
      shape = {kind: 'curve', pts: pts.map(P2)};
    }
  } else {
    const pos = D.sets[k].pos;
    order = chainOrder(pos, ids);
    const line = order.map(i => pos[i]);
    let pts = rdp(line, 0.12), tol = 0.12;
    while (pts.length > 8 && tol < 6) { tol *= 1.35; pts = rdp(line, tol); }
    shape = pts.length === 2 ? {kind: 'line', a: P2(pts[0]), b: P2(pts[1])} : {kind: 'curve', pts: pts.map(P2)};
  }
  const dropFlags = set.stmts.map((st, si) => whole(si));
  const firstDrop = dropFlags.indexOf(true);
  const names = new Set(ids.map(i => D.performers[i].id));
  const before = set.stmts;
  const kept = before.filter((st, si) => !dropFlags[si] && !(isIndividual(st) && names.has(st.group.trim())));
  const insertAt = firstDrop >= 0 ? before.slice(0, firstDrop).filter((st, si) => !dropFlags[si] && !(isIndividual(st) && names.has(st.group.trim()))).length : null;
  set.stmts = kept;
  const st = mkStmt(groupOf(D, order), shape);
  st.assign = 'keep';
  pushPositional(set, st, insertAt);
  return {ok: true, shape, order, exact: exact && paths.every(Boolean), joined: exact ? sis.length : 0};
}

// ---- ナイフ（形を2つに切る） ----
// 文 si の形を、席 c の手前（席 1..c と c+1..）で切って2つの文にする。
// line / arc / circle（回転・拡大の変形がないもの）は位置がそのまま。ほかは、それぞれの人の今の位置を通る曲線／折れ線に作り直す。
function knifeAt(M, R, k, si, cutAfter) {
  const set = M.sets[k], st = set.stmts[si], D = R.data;
  if (!st || ['attr', 'same', 'at', 'follow'].includes(st.shape.kind)) return {ok: false, error: 'この隊形は切れません（直線・弧・円・曲線・ブロックなどの形で使えます）'};
  const ordered = membersInSlotOrder(R, k, si), n = ordered.length;
  if (n < 2) return {ok: false, error: '2人以上の形だけ切れます'};
  const c = Math.max(1, Math.min(n - 1, cutAfter));
  const A = ordered.slice(0, c), B = ordered.slice(c), pos = D.sets[k].pos;
  const skips = (st.skip || []).slice().sort((a, b) => a - b), gt = n + skips.length;
  // 席の番号: 人 j（0始まり）の席 = slots[j]（1始まり。空きを含む）
  const slotOf = {}; const sl = D.sets[k].slots && D.sets[k].slots[si], mem = R.members[k][si];
  if (sl && sl.length === mem.length) mem.forEach((id, j) => { slotOf[id] = sl[j]; });
  const seatCut = slotOf[B[0]] != null ? slotOf[B[0]] : c + 1;     // B の最初の席
  const s = st.shape, plainXf = st.xf.every(x => x.kind === 'shift');
  const mk = (ms, shape, skip) => { const t = mkStmt(groupOf(D, ms), shape); for (const f of ['face', 'step', 'action', 'pose', 'carry', 'wait', 'within', 'bend']) t[f] = st[f]; t.assign = 'keep'; t.xf = clone(st.xf); if (skip && skip.length) t.skip = skip; return t; };
  const fromPos = ms => {
    if (ms.length === 1) { const t = mkStmt(groupOf(D, ms), {kind: 'at', p: P2(pos[ms[0]])}); for (const f of ['face', 'step', 'action', 'pose', 'carry', 'wait', 'within', 'bend']) t[f] = st[f]; return t; }
    const pts = ms.map(i => pos[i]);
    const shape = ['poly', 'polygon', 'fill'].includes(s.kind) || ms.length === 2 ? (ms.length === 2 ? {kind: 'line', a: P2(pts[0]), b: P2(pts[1])} : {kind: 'poly', pts: pts.map(P2)}) : {kind: 'curve', pts: rdpKeep(pts).map(P2)};
    const t = mkStmt(groupOf(D, ms), shape);
    for (const f of ['face', 'step', 'action', 'pose', 'carry', 'wait', 'within', 'bend']) t[f] = st[f];
    t.assign = 'keep';
    return t;
  };
  const exactKind = plainXf && (s.kind === 'line' || s.kind === 'arc' || s.kind === 'circle');
  let a, b;
  if (exactKind) {
    const nA = seatCut - 1, nB = gt - nA;                              // 席数
    const skA = skips.filter(x => x <= nA), skB = skips.filter(x => x > nA).map(x => x - nA);
    if (s.kind === 'line') {
      const pa = [numOf(s.a[0]), numOf(s.a[1])], pb = [numOf(s.b[0]), numOf(s.b[1])];
      const at = j => { const t = (j - 1) / Math.max(gt - 1, 1); return [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t]; };
      if (pa.concat(pb).every(isFinite) && nA >= 1 && nB >= 1) {
        const mkLine = (ms, j0, j1, sk) => (j1 === j0 ? mkStmt(groupOf(D, ms), {kind: 'at', p: P2(at(j0))}) : mk(ms, {kind: 'line', a: P2(at(j0)), b: P2(at(j1))}, sk));
        a = nA === 1 ? mkLine(A, 1, 1) : mkLine(A, 1, nA, skA);
        b = nB === 1 ? mkLine(B, gt, gt) : mkLine(B, nA + 1, gt, skB);
      }
    } else if (s.kind === 'arc') {
      const a1 = numOf(s.a1), a2 = numOf(s.a2), r = numOf(s.r), cc = [numOf(s.c[0]), numOf(s.c[1])];
      if ([a1, a2, r, cc[0], cc[1]].every(isFinite) && nA >= 2 && nB >= 2) {
        const ang = j => a1 + (a2 - a1) * (j - 1) / Math.max(gt - 1, 1);
        a = mk(A, {kind: 'arc', c: s.c.slice(), r: s.r, a1: num6(ang(1)), a2: num6(ang(nA))}, skA);
        b = mk(B, {kind: 'arc', c: s.c.slice(), r: s.r, a1: num6(ang(nA + 1)), a2: num6(ang(gt))}, skB);
      }
    } else if (s.kind === 'circle') {
      const a0 = s.start != null && s.start !== '' ? numOf(s.start) : 270, r = numOf(s.r), cc = [numOf(s.c[0]), numOf(s.c[1])];
      if ([a0, r, cc[0], cc[1]].every(isFinite) && nA >= 2 && nB >= 2) {
        const ang = j => a0 + 360 * (j - 1) / gt;
        a = mk(A, {kind: 'arc', c: s.c.slice(), r: s.r, a1: num6(ang(1)), a2: num6(ang(nA))}, skA);
        b = mk(B, {kind: 'arc', c: s.c.slice(), r: s.r, a1: num6(ang(nA + 1)), a2: num6(ang(gt))}, skB);
      }
    }
  }
  if (!a || !b) { a = fromPos(A); b = fromPos(B); }
  set.stmts.splice(si, 1, a, b);
  return {ok: true, parts: [A, B], exact: !!exactKind && a.shape.kind !== 'curve' && a.shape.kind !== 'poly'};
}
// 多すぎる点を間引く（形を保つ程度に。曲線の通過点は最大 8 個）
function rdpKeep(pts) { let tol = 0.05, v = rdp(pts, tol); while (v.length > 8 && tol < 8) { tol *= 1.4; v = rdp(pts, tol); } return v.length < 3 && pts.length >= 3 ? [pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]] : v; }
// クリックした位置（cl）に近い切り目 → [si, cutAfter]。席の並びで隣り合う人の間のうち、クリックにいちばん近いところ
function knifeTarget(M, R, k, cl, tol) {
  const D = R.data, pos = D.sets[k].pos;
  let best = null;
  (M.sets[k].stmts || []).forEach((st, si) => {
    if (['attr', 'same', 'at', 'follow'].includes(st.shape.kind)) return;
    const ms = membersInSlotOrder(R, k, si);
    for (let j = 0; j + 1 < ms.length; j++) {
      const a = pos[ms[j]], b = pos[ms[j + 1]], d = segDist(cl, a, b);
      if (d <= tol && (!best || d < best.d - 1e-9)) best = {si, cutAfter: j + 1, d};
    }
  });
  return best;
}

// ---- 前に書き足す（ライティング・バックワード） ----
// 今のセットの形をそのまま、いまのセットの「前」に新しいセットとして入れる（そこから動かして、前の隊形を後ろ向きに作っていく）
function writeBackwards(M, R, k, o) {
  o = o || {};
  const set = M.sets[k], D = R.data, pos = D.sets[k].pos, mem = R.members[k] || [];
  const stmts = [];
  set.stmts.forEach((st, si) => {
    if (st.shape.kind === 'same' || st.shape.kind === 'follow') {
      (mem[si] || []).forEach(i => {
        const t = mkStmt(D.performers[i].id, {kind: 'at', p: P2(pos[i])});
        for (const f of ['face', 'step', 'action', 'pose', 'carry']) t[f] = st[f];
        stmts.push(t);
      });
    } else { const t = clone(st); t.note = []; t.tail = null; t.line = 0; if (t.wait != null && k > 0) t.wait = null; if (t.within != null) t.within = null; stmts.push(t); }
  });
  const names = M.sets.map(s => s.name), base = k > 0 ? M.sets[k - 1].name : '0';
  let name = base + 'b';
  for (let q = 0; names.includes(name) && q < 26; q++) name = base + String.fromCharCode(98 + q + 1);
  let i2 = 2; while (names.includes(name)) name = `${base}b${i2++}`;
  const ns = {name, counts: k === 0 ? 0 : set.counts, hold: k === 0 ? (set.hold || 4) : 0, tempo: null, mark: false, sub: false, letter: null, tabcolor: null, note: [], tail: null, foot: [], line: 0, stmts};
  M.sets.splice(k, 0, ns);
  if (k === 0) { const old = M.sets[1]; if (!(+old.counts > 0)) old.counts = o.counts || '8'; }
  return {ok: true, name, at: k};
}

// ---- 全員をずらす（シフト） ----
const addX = (s, d) => {
  if (!d) return s;
  const n = numOf(s);
  if (isFinite(n) && /^[-+]?[\d.]+$/.test(String(s).trim())) return num6(n + d);
  return d > 0 ? `${s} + ${num6(d)}` : `${s} - ${num6(-d)}`;
};
const shiftP = (p, dx, dy) => [addX(p[0], dx), addX(p[1], dy)];
function shiftStmt(st, dx, dy) {
  const s = st.shape;
  switch (s.kind) {
    case 'line': s.a = shiftP(s.a, dx, dy); s.b = shiftP(s.b, dx, dy); break;
    case 'arc': case 'circle': case 'block': case 'spiral': case 'oval': s.c = shiftP(s.c, dx, dy); break;
    case 'curve': case 'poly': case 'follow': case 'bezier': case 'polygon': case 'fill': s.pts = s.pts.map(p => shiftP(p, dx, dy)); break;
    case 'at': s.p = shiftP(s.p, dx, dy); break;
    default: break;
  }
  for (const x of st.xf) if (x.kind === 'rotate' && x.about) x.about = shiftP(x.about, dx, dy);
  if (st.face && /^toward/.test(String(st.face).trim())) {
    const mm = /^toward\s*\((.*),(.*)\)$/.exec(String(st.face).trim());
    if (mm) st.face = `toward (${addX(mm[1].trim(), dx)}, ${addX(mm[2].trim(), dy)})`;
  }
}
function shiftAll(M, dx, dy) {
  if (!dx && !dy) return {ok: false, error: '動かす量が 0 です'};
  let n = 0;
  for (const set of M.sets) for (const st of set.stmts) { shiftStmt(st, dx, dy); n++; }
  return {ok: true, stmts: n};
}

// ---- トランジションの長さ ----
// counts を delta 変える（位置はそのまま）。keepTotal なら、同じ分だけホールドを逆に変える（セット全体の長さを保つ）
function lengthenTransition(M, k, delta, keepTotal) {
  const set = M.sets[k];
  if (!set || k === 0) return {ok: false, error: '最初のセットには移動がありません'};
  const c0 = numOf(set.counts), h0 = numOf(set.hold) || 0;
  if (!isFinite(c0)) return {ok: false, error: '移動のカウントが式のため変えられません'};
  let c = Math.max(1, c0 + delta), h = h0;
  if (keepTotal) { h = Math.max(0, h0 - (c - c0)); if (h0 - (c - c0) < 0) c = c0 + h0; }
  set.counts = num6(c); set.hold = num6(h);
  return {ok: true, counts: c, hold: h};
}

// ---- ページタブ・格子 ----
function setTab(M, k, o) {
  const set = M.sets[k];
  if (!set) return false;
  if ('letter' in o) set.letter = o.letter ? String(o.letter) : null;
  if ('color' in o) set.tabcolor = o.color || null;
  return true;
}
function setGrid(M, g) {
  if (!g || !(+g.sp > 0)) { M.grid = null; return; }
  M.grid = {sp: +g.sp, ox: +g.ox || 0, oy: +g.oy || 0, color: g.color || null};
}
// 自分の格子の線の位置（範囲 [lo,hi] の中）
function gridLines(sp, origin, lo, hi) {
  const out = [];
  if (!(sp > 0)) return out;
  for (let q = Math.ceil((lo - origin) / sp - 1e-9); q <= Math.floor((hi - origin) / sp + 1e-9) && out.length < 2000; q++) out.push(r3(origin + q * sp));
  return out;
}


// ================= 伝統ドリル（順次プッシュ・カウンターマーチ・ゲート） =================
// 向き（名前 → 単位ベクトル。x = 上手、y = 奥）
const DIRS = {front: [0, -1], back: [0, 1], kami: [1, 0], shimo: [-1, 0]};
const DIR_NAMES = [['back', '奥へ'], ['front', '客席側へ'], ['kami', '上手へ'], ['shimo', '下手へ']];
// 順次プッシュ: 進む向き dir に対して、前の列から順に delay カウントずつ遅れて出発する。同じ列（向きと直角の位置が同じ）は同時
function rankGroups(pos, ids, dir, tol) {
  const d = DIRS[dir] || dir, t = tol == null ? 0.4 : tol, key = i => pos[i][0] * d[0] + pos[i][1] * d[1];
  const sorted = ids.slice().sort((a, b) => (key(b) - key(a)) || (a - b));      // 進む向きの先頭から
  const groups = [];
  for (const i of sorted) { const g = groups[groups.length - 1]; if (g && Math.abs(key(g[0]) - key(i)) <= t) g.push(i); else groups.push([i]); }
  return groups;
}
function sequentialPush(groups, o) {
  const n = groups.length, counts = o.counts, delay = o.delay;
  if (n < 2) return {ok: false, error: '2列以上の人を選んでください（前後に並んだ列が必要です）'};
  const plan = staggerPlan(groups.map((_, j) => j), {counts, delay, mode: o.mode});
  if (!plan.ok) return plan;
  const items = [];
  groups.forEach((g, j) => g.forEach(id => items.push({id, wait: plan.items[j].wait, within: plan.items[j].within})));
  return {ok: true, items, delay: plan.delay, clamped: plan.clamped, ranks: n};
}
// カウンターマーチ: 前のセットで dir（進む向き）に並んでいた縦の列（file）が、それぞれ先頭が折り返して、隣の列との間の道を戻る。
// 列ごとに follow の文を作る。side = 折り返す側（'r' 進行方向の右（既定）、'l' 左。全部の列が同じ側の道に入る）、fwd = 折り返す前にまっすぐ進む距離
function counterMarch(M, R, k, ids, o) {
  o = o || {};
  if (k < 1) return {ok: false, error: '最初のセットでは使えません（前のセットからの動きが必要です）'};
  const D = R.data, prev = D.sets[k - 1].pos, d = DIRS[o.dir || 'back'], lat = [-d[1], d[0]];   // lat = 進行方向の左
  const along = i => prev[i][0] * d[0] + prev[i][1] * d[1], across = i => prev[i][0] * lat[0] + prev[i][1] * lat[1];
  const sorted = ids.slice().sort((a, b) => across(a) - across(b) || along(b) - along(a));
  const files = [];
  for (const i of sorted) { const f = files[files.length - 1]; if (f && Math.abs(across(f[0]) - across(i)) <= (o.tol == null ? 0.5 : o.tol)) f.push(i); else files.push([i]); }
  if (!files.length || files.every(f => f.length < 2)) return {ok: false, error: '縦に2人以上並んだ列を選んでください'};
  const lanes = files.map(f => across(f[0]));
  const gap = lanes.length > 1 ? Math.min(...lanes.slice(1).map((v, j) => v - lanes[j])) : 2 * (o.spacing || 1.2);
  const sp = o.spacing || (() => { const f = files.find(x => x.length > 1); const a = f.slice().sort((x, y) => along(y) - along(x)); return dist(prev[a[0]], prev[a[1]]) || 1.2; })();
  const fwd = o.fwd != null ? o.fwd : sp * 1.5;
  const stmts = [];
  files.forEach(f => {
    f.sort((a, b) => along(b) - along(a) || a - b);                      // 先頭から
    if (f.length < 2) return;
    const lead = prev[f[0]], len = (f.length - 1) * sp;
    const off = (o.side === 'l' ? 1 : -1) * gap / 2;
    const P = (a, b) => [lead[0] + d[0] * a + lat[0] * b, lead[1] + d[1] * a + lat[1] * b];
    const pts = [P(0, 0), P(fwd, 0), P(fwd, off), P(fwd - (fwd + len), off)];
    const st = mkStmt(groupOf(D, f), {kind: 'follow', pts: pts.map(P2), spacing: num6(sp)});
    st.assign = 'keep';
    stmts.push(st);
  });
  const set = M.sets[k], used = new Set(); files.forEach(f => f.forEach(i => used.add(i)));
  const names = new Set([...used].map(i => D.performers[i].id));
  const mem = R.members[k] || [], aligned = set.stmts.length === mem.length;
  set.stmts = set.stmts.filter((st, si) => !(isIndividual(st) && names.has(st.group.trim())) && !(aligned && st.shape.kind !== 'attr' && !isIndividual(st) && mem[si] && mem[si].length && mem[si].every(i => used.has(i))));
  for (const st of stmts) pushPositional(set, st);
  return {ok: true, files: files.length, stmts: stmts.length};
}
// ゲート: 並んだ列が、一方の端（pivot）を軸に扉のように angle 度（反時計回りが正）回る。全員が軸を中心とした弧を歩く
function gate(M, R, k, ids, o) {
  o = o || {};
  if (k < 1) return {ok: false, error: '最初のセットでは使えません（前のセットからの動きが必要です）'};
  if (ids.length < 3) return {ok: false, error: '3人以上の列を選んでください'};
  const D = R.data, prev = D.sets[k - 1].pos, order = chainOrder(prev, ids);
  const pivotEnd = o.pivot === 'last' ? order[order.length - 1] : order[0];
  const ang = o.angle == null ? 90 : o.angle, a = ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), pv = prev[pivotEnd];
  const rot = p => [pv[0] + (p[0] - pv[0]) * c - (p[1] - pv[1]) * s, pv[1] + (p[0] - pv[0]) * s + (p[1] - pv[1]) * c];
  const ordered = o.pivot === 'last' ? order.slice().reverse() : order;                   // 軸の人が先頭
  const a0 = prev[ordered[0]], b0 = prev[ordered[ordered.length - 1]], b1 = rot(b0);
  const set = M.sets[k], names = new Set(ids.map(i => D.performers[i].id)), mem = R.members[k] || [], aligned = set.stmts.length === mem.length, chosen = new Set(ids);
  set.stmts = set.stmts.filter((st, si) => !(isIndividual(st) && names.has(st.group.trim())) && !(aligned && st.shape.kind !== 'attr' && !isIndividual(st) && mem[si] && mem[si].length && mem[si].every(i => chosen.has(i))));
  const st = mkStmt(groupOf(D, ordered), {kind: 'line', a: P2(a0), b: P2(b1)});
  st.assign = 'keep';
  // 各人は軸のまわりの弧を歩く。弧の中心角 = angle（反時計回りは進行方向の左へ曲がるので、弦の右にふくらむ = bend は負）
  st.bend = String(num6(Math.max(-179, Math.min(179, -ang))));
  pushPositional(set, st);
  return {ok: true, pivot: D.performers[pivotEnd].id, angle: ang};
}

// ---- 経路（トラック） ----
// 描いた経路の動き: 終点までの移動量と、経路のふくらみ（bend の度数）
function trackPlan(path) {
  if (path.length < 2) return null;
  const a = path[0], b = path[path.length - 1], L = dist(a, b);
  if (L < 1e-6) return null;
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], nrm = [-u[1], u[0]];
  let best = 0;
  for (const p of path) { const d = (p[0] - a[0]) * nrm[0] + (p[1] - a[1]) * nrm[1]; if (Math.abs(d) > Math.abs(best)) best = d; }
  // 弦 L・ふくらみ h の弧の中心角 θ = 4 atan(2h / L)。bend が正のとき、経路は進行方向の左に膨らむ（エンジンの bend と同じ向き。tests/tools_pyware.js で確認）
  const theta = 4 * Math.atan2(2 * Math.abs(best), L) * 180 / Math.PI;
  return {dx: r3(b[0] - a[0]), dy: r3(b[1] - a[1]), bend: Math.abs(best) < L * 0.02 ? 0 : r3(best > 0 ? theta : -theta), len: polyLen(path)};
}

const API = {
  stepUnit, paceUnit, rdp, polyLen, freeformShape, bezierPts, ngonPts, fillLattice, fillPositions, inPoly, polyArea,
  spotlight, profile, selectChips, FAMILY, SelHistory, chainOrder, orderIds, ORDERS,
  pushMoves, floatRope, snapMoves, swapMoves, matchOrder, staggerPlan, moveLen, pacePlan,
  isIndividual, mkStmt, setPos, applyMoves, removeIndividuals, groupOf, addPositional, membersInSlotOrder, pathOfStmt, glue, knifeAt, knifeTarget,
  writeBackwards, shiftAll, shiftStmt, lengthenTransition, setTab, setGrid, gridLines, trackPlan, segDist, numOf,
  DIRS, DIR_NAMES, rankGroups, sequentialPush, counterMarch, gate,
};
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.JKDT = API;
}(typeof window !== 'undefined' ? window : this));
