#!/usr/bin/env node
// Pyware 3D 基本ツール相当の機能（src/pyware.js）と、言語に足した図形（bezier / spiral / fill / polygon / oval）のテスト。
// 実行: node tests/tools_pyware.js     （Rust 版との一致は node web/conformance.js）
'use strict';
const fs = require('fs'), path = require('path');
const engine = require('../web/engine.js');
const PW = require('../src/drilltools.js');
const {printModel} = require('../src/printer.js');
const root = path.join(__dirname, '..');
const jkArc = new Function(fs.readFileSync(path.join(root, 'src/motion.js'), 'utf8') + '; return jkArc;')();

let fail = 0, n = 0;
function ok(c, msg) { n++; if (!c) { fail++; console.log('NG ', msg); } }
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 1e-3 : t);
const nearP = (a, b, t) => near(a[0], b[0], t) && near(a[1], b[1], t);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function load(src) {
  const R = engine.jinkeiCompile(src);
  if (!R.ok) throw new Error('compile: ' + JSON.stringify(R.error));
  return {M: JSON.parse(JSON.stringify(R.model)), R};
}
const reload = M => { const src = printModel(M), R = engine.jinkeiCompile(src); if (!R.ok) throw new Error('recompile: ' + JSON.stringify(R.error) + '\n' + src); return {M: JSON.parse(JSON.stringify(R.model)), R, src}; };
const posOf = (R, k) => R.data.sets[k].pos;

// ---------------- 図形（言語） ----------------
{
  const mk = shape => `show "t" {\n field gym\n section a "A" ${shape.n}\n set 1 hold 4 {\n a : ${shape.s}\n }\n}\n`;
  const run = (n, s) => { const R = engine.jinkeiCompile(mk({n, s})); if (!R.ok) throw new Error(s + ': ' + R.error.msg); return R.data.sets[0].pos; };
  // bezier: 両端が始点・終点、弧長で等間隔
  const bz = run(9, 'bezier (-8, -4) (-3, 6) (3, -10) (8, 2)');
  ok(nearP(bz[0], [-8, -4]) && nearP(bz[8], [8, 2]), 'bezier 両端');
  const gaps = bz.slice(1).map((p, i) => dist(p, bz[i]));
  ok(Math.max(...gaps) - Math.min(...gaps) < 0.12, 'bezier 等間隔 ' + gaps.map(g => g.toFixed(3)));
  // 2区間のベジェは途中の anchor を通る
  const bz2 = run(13, 'bezier (-8, 0) (-6, 5) (-2, 5) (0, 0) (2, -5) (6, -5) (8, 0)');
  ok(bz2.some(p => nearP(p, [0, 0], 0.3)), 'bezier 2区間で中間の点の近くを通る');
  // spiral
  const sp = run(20, 'spiral (0, 0) radius 1 to 6 turns 2 start 0');
  const rs = sp.map(p => Math.hypot(p[0], p[1]));
  ok(near(rs[0], 1, 0.01) && near(rs[19], 6, 0.01) && rs.every((r, i) => i === 0 || r >= rs[i - 1] - 1e-6), 'spiral 半径が 1→6 に増える');
  // oval
  const ov = run(24, 'oval (0, 0) radius 8 by 4 start 0');
  ok(ov.every(p => near((p[0] / 8) ** 2 + (p[1] / 4) ** 2, 1, 2e-3)), 'oval 点がだ円の上');
  const og = ov.map((p, i) => dist(p, ov[(i + 1) % 24]));
  ok(Math.max(...og) - Math.min(...og) < 0.05, 'oval 弧長で等間隔');
  // polygon（三角形）: 周で等間隔、閉じている
  const pg = run(9, 'polygon (0, 6) -> (-6, -4) -> (6, -4)');
  ok(nearP(pg[0], [0, 6]), 'polygon 最初の点');
  const pgap = pg.map((p, i) => dist(p, pg[(i + 1) % 9]));
  ok(pgap.every(g => g > 3), 'polygon 最後の人と最初の人が重ならない（閉じた周で等間隔）');
  // fill
  const sq = '(-6, -6) -> (6, -6) -> (6, 6) -> (-6, 6)';
  const f1 = run(25, `fill ${sq} spacing 3`);
  ok(f1.length === 25 && f1.every(p => PW.inPoly(p, [[-6, -6], [6, -6], [6, 6], [-6, 6]])), 'fill 間隔3 の 5x5');
  ok(new Set(f1.map(p => p.join(','))).size === 25, 'fill 重ならない');
  const f2 = run(10, `fill ${sq}`);
  ok(f2.length === 10, 'fill 間隔なし = 人数ぴったり');
  const f3 = run(30, `fill ${sq} spacing 5`);      // 格子 3x3=9 しかないので間隔が詰まる
  ok(f3.length === 30 && f3.every((p, i) => f3.every((q, j) => i === j || dist(p, q) > 0.5)), 'fill 席が足りないとき間隔を詰める');
  // pyware.js の fillPositions はエンジンと同じ位置
  const pf = PW.fillPositions([[-6, -6], [6, -6], [6, 6], [-6, 6]], 3, 25);
  ok(pf.length === 25 && pf.every((p, i) => nearP(p, f1[i], 2e-3)), 'fillPositions = エンジンの fill');
  const pf2 = PW.fillPositions([[-6, -6], [6, -6], [6, 6], [-6, 6]], null, 10);
  ok(pf2.every((p, i) => nearP(p, f2[i], 2e-3)), 'fillPositions（自動）= エンジンの fill');
  // 三角形の中
  const f4 = run(8, 'fill (-5, -4) -> (5, -4) -> (0, 6) spacing 2.5');
  ok(f4.every(p => PW.inPoly(p, [[-5, -4], [5, -4], [0, 6]])), 'fill 三角形の内側');
  // エラー
  for (const [s, re] of [['bezier (0, 0) (1, 1) (2, 2)', /3n\+1/], ['fill (0, 0) -> (4, 0) -> (8, 0)', /閉じた面/], ['polygon (0, 0) -> (4, 0)', /3点以上/]]) {
    const r = engine.jinkeiCompile(mk({n: 4, s}));
    ok(!r.ok && re.test(r.error.msg), 'エラー: ' + s);
  }
  // 書き戻し（printer）で同じ位置
  for (const s of ['bezier (-8, -4) (-3, 6) (3, -10) (8, 2)', 'spiral (0, 0) radius 1 to 6 turns 2 start 0', 'fill (-6, -6) -> (6, -6) -> (0, 6) spacing 2', 'polygon (0, 6) -> (-6, -4) -> (6, -4)', 'oval (0, 0) radius 8 by 4 start 0']) {
    const {M, R} = load(mk({n: 9, s}));
    const R2 = reload(M).R;
    ok(R.data.sets[0].pos.every((p, i) => nearP(p, R2.data.sets[0].pos[i], 1e-9)), 'printer 往復: ' + s.split(' ')[0]);
  }
  // 自分用の格子・セットのタブ
  const g = load('show "g" {\n field gym\n grid 1.25 origin 0.5 -0.25 color "#44aa66"\n section a "A" 2\n set 1 hold 4 letter A tabcolor "#ff6600" {\n a : line (-2, 0) -> (2, 0)\n }\n}\n');
  ok(g.M.grid && g.M.grid.sp === 1.25 && g.M.grid.ox === 0.5 && g.M.grid.color === '#44aa66', 'grid を読む');
  ok(g.M.sets[0].letter === 'A' && g.M.sets[0].tabcolor === '#ff6600', 'letter / tabcolor を読む');
  const g2 = reload(g.M);
  ok(g2.M.grid.oy === -0.25 && g2.M.sets[0].letter === 'A', 'grid / letter の往復');
}

// ---------------- 描き方（フリーフォーム・ペン・多角形） ----------------
{
  const stroke = []; for (let i = 0; i <= 60; i++) { const t = i / 60; stroke.push([t * 20, 4 * Math.sin(t * Math.PI * 2)]); }
  const ff = PW.freeformShape(stroke, {});
  ok(ff.kind === 'curve' && ff.pts.length >= 4 && ff.pts.length <= 12, 'freeform: 手描きの線が少ない点の曲線になる ' + ff.pts.length);
  ok(PW.freeformShape([[0, 0], [5, 0.05], [10, -0.04], [20, 0]], {}).kind === 'line', 'freeform: ほぼ直線なら直線');
  ok(PW.freeformShape([[0, 0], [0.1, 0]], {}) === null, 'freeform: 短すぎる線は作らない');
  const pts = PW.bezierPts([{p: [0, 0], h: [2, 3]}, {p: [10, 0], h: [12, -3]}, {p: [20, 0]}]);
  ok(pts.length === 7 && nearP(pts[1], [2, 3]) && nearP(pts[2], [8, 3]) && nearP(pts[3], [10, 0]), 'bezierPts: 手を引くと反対側にも対称に制御点');
  const ng = PW.ngonPts([0, 0], 5, 5);
  ok(ng.length === 5 && ng.every(p => near(Math.hypot(p[0], p[1]), 5, 1e-9)), 'ngonPts');
}

// ---------------- 選び方 ----------------
{
  const pos = [[0, 0], [1, 0], [2, 0], [5, 5], [-3, 0]];
  ok(PW.spotlight(pos, [1, 0], 1.2).join() === '0,1,2', 'スポットライト');
  ok(PW.spotlight(pos, [1, 0], 0).join() === '1', 'スポットライト 半径0');
  ok(PW.profile(pos, [[-4, 0], [3, 0]], 0.5).join() === '4,0,1,2', 'プロファイル: 線に沿った順');
  ok(PW.profile(pos, [[-4, 0], [3, 0]], 0.5).indexOf(3) < 0, 'プロファイル: 離れた人は入らない');
  const h = new PW.SelHistory();
  h.push([1, 2]); h.push([3]); h.push([3]); h.push([4, 5]);
  ok(h.list.length === 3, '履歴: 同じ選択は重ねない');
  ok(h.back().join() === '3' && h.back().join() === '1,2' && h.back() === null, '履歴: 戻る');
  ok(h.fwd().join() === '3' && h.canFwd(), '履歴: 進む');
  h.push([9]);
  ok(!h.canFwd() && h.list.length === 3, '履歴: 途中で選ぶと先は捨てる');
  ok(h.recent(2)[0].join() === '9', '最近の選択');
  const {R} = load('show "c" {\n field gym\n section tp "ト" 4 instrument trumpet\n section fl "フ" 4 instrument flute\n section sn "ス" 2 instrument snare\n set 1 hold 4 {\n tp : line (-6, 0) -> (6, 0)\n fl : line (-6, 3) -> (6, 3)\n sn : line (-6, 6) -> (6, 6)\n }\n}\n');
  const chips = PW.selectChips(R.data, R.data.sets[0].pos), by = Object.fromEntries(chips.map(c => [c.id, c]));
  ok(by['fam-brass'].ids.length === 4 && by['fam-wood'].ids.length === 4 && by['fam-perc'].ids.length === 2, 'チップ: 金管・木管・打楽器');
  ok(by.sec0.ids.length === 4 && by.all.ids.length === 10, 'チップ: セクション・全員');
  ok(by.odd.ids.length + by.even.ids.length === 10, 'チップ: 奇数・偶数');
  ok(by.front.ids.length > 0 && by.back.ids.length > 0, 'チップ: 前・後ろ');
}

// ---------------- 位置の変更 ----------------
{
  const pos = [[-4, 0], [-2, 0], [2, 0], [4, 0]];
  const m = PW.pushMoves(pos, [0, 1, 2, 3], {dx: 1, dy: 0, mirror: true});
  ok(m.get(0)[0] === -5 && m.get(1)[0] === -3 && m.get(2)[0] === 3 && m.get(3)[0] === 5, '押す: 左右ミラー（開く）');
  const m2 = PW.pushMoves(pos, [0, 1, 2, 3], {dx: 1, dy: 2});
  ok(m2.get(0)[0] === -3 && m2.get(3)[1] === 2, '押す: そのまま');
  const m3 = PW.pushMoves(pos, [0, 1, 2, 3], {dx: -1, dy: 0, mirror: true});
  ok(m3.get(0)[0] === -3 && m3.get(3)[0] === 3, '押す: 左右ミラー（閉じる）');
  // 固定間隔のフロート
  const line = [[0, 0], [1.5, 0], [3, 0], [4.5, 0], [6, 0]];
  const fr = PW.floatRope(line, [0, 1, 2, 3, 4], 2, [3, 4]);
  const ord = [0, 1, 2, 3, 4];
  ok(nearP(fr.get(2), [3, 4]), 'フロート: つかんだ人が目標へ');
  ok(ord.slice(1).every(i => near(dist(fr.get(i), fr.get(i - 1)), 1.5, 2e-3)), 'フロート: 隣との間隔が保たれる ' + ord.map(i => fr.get(i)).join('|'));
  ok(fr.get(0)[1] > 0 && fr.get(4)[1] > 0, 'フロート: 両端も引かれて動く');
  const fr2 = PW.floatRope(line, [1, 2, 3], 3, [4.5, 1]);
  ok(near(dist(fr2.get(1), fr2.get(2)), 1.5, 2e-3) && near(dist(fr2.get(2), fr2.get(3)), 1.5, 2e-3), 'フロート: 一部だけ選んでも間隔を保つ');
  // 吸着
  const sn = PW.snapMoves([[0.37, 1.12], [2.9, -0.4]], [0, 1], 'grid', {grid: 0.5});
  ok(nearP(sn.get(0), [0.5, 1]) && nearP(sn.get(1), [3, -0.5]), '吸着: 格子');
  const nearest = (x, y) => [Math.round(x / 5) * 5, Math.round(y / 5) * 5];
  const sp = PW.snapMoves([[4.6, 0.3], [1.0, 6.0]], [0, 1], 'point', {nearest});
  ok(nearP(sp.get(0), [5, 0]) && nearP(sp.get(1), [0, 5]), '吸着: 5m ポイント');
  const ss = PW.snapMoves([[5.3, 0.1], [9.4, 0.7]], [0, 1], 'step', {nearest, unit: 0.625});
  ok(nearP(ss.get(0), [5 + 0.625 * Math.round(0.3 / 0.625), 0], 1e-3) && near((ss.get(1)[0] - 10) / 0.625, Math.round((ss.get(1)[0] - 10) / 0.625), 1e-3), '吸着: 歩の単位');
  const sw = PW.swapMoves([[1, 1], [2, 2], [3, 3]], 0, 2);
  ok(nearP(sw.get(0), [3, 3]) && nearP(sw.get(2), [1, 1]), '入れ替え');
  ok(PW.matchOrder([[5, 0], [-5, 0], [0, 0]], [0, 1, 2], [1, 0]).join() === '1,2,0', '前の形に合わせる: 順番');
  // 並び
  const sc = [[3, 0.1], [0, 0], [1, -0.1], [2, 0]];
  ok(PW.chainOrder(sc, [0, 1, 2, 3]).join() === '1,2,3,0', '並びの順');
  ok(PW.orderIds(sc, [0, 1, 2, 3], 'rl').join() === '0,3,2,1', '並びの順: 上手から');
  // スタッガー
  const sg = PW.staggerPlan([5, 6, 7, 8], {counts: 16, delay: 2});
  ok(sg.ok && sg.items.map(x => x.wait).join() === '0,2,4,6' && sg.items.every(x => x.within === 10), 'スタッガー: 順に2カウント遅らせる（同じ時間で動く）');
  const sg2 = PW.staggerPlan([5, 6, 7, 8], {counts: 16, delay: 2, mode: 'arrive'});
  ok(sg2.items.map(x => x.within).join() === '16,14,12,10', 'スタッガー: 着くのは同時');
  const sg3 = PW.staggerPlan([1, 2, 3, 4, 5], {counts: 8, delay: 4});
  ok(sg3.ok && sg3.clamped && sg3.items[4].wait + sg3.items[4].within <= 8 + 1e-9, 'スタッガー: 入りきらないときは間隔を縮める');
  ok(!PW.staggerPlan([1, 2], {counts: 0, delay: 1}).ok, 'スタッガー: 移動がないと作らない');
}

// ---------------- モデルの書き換え（エンジンで確かめる） ----------------
const SHOW = `show "ops" {
  field gym
  section tp "ト" 8
  section tb "ト2" 4
  set 1 hold 4 {
    tp : line (-8, -8) -> (8, -8)
    tb : line (-4, -4) -> (4, -4)
  }
  set 2 counts 16 hold 4 {
    tp : circle (0, 2) radius 5
    tb : arc (0, 8) radius 4 from 200 to 340
  }
  set 3 counts 8 {
    tp : curve (-8, 0) -> (0, 6) -> (8, 0)
    tb : line (-3, 9) -> (3, 9)
  }
}
`;
{
  // 全員をずらす
  const {M, R} = load(SHOW);
  const before = R.data.sets.map(s => s.pos.map(p => p.slice()));
  const r = PW.shiftAll(M, 2, -1);
  const R2 = reload(M).R;
  const key = ps => ps.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).sort().join(' ');   // 同じ距離の割り当てが入れ替わっても、位置の集まりが同じならよい
  ok(r.ok && R2.data.sets.every((s, k) => key(s.pos) === key(before[k].map(p => [p[0] + 2, p[1] - 1]))), 'ずらす: 全セット・全員が同じだけ動く');
  ok(R2.data.sets[0].pos.every((p, i) => nearP(p, [before[0][i][0] + 2, before[0][i][1] - 1])), 'ずらす: 最初のセットは1人ずつ同じだけ');
  const M0 = load(SHOW).M;
  ok(!PW.shiftAll(M0, 0, 0).ok, 'ずらす: 0 は何もしない');
  // 式の座標でも
  const e = load(`show "e" {\n field gym\n section a "A" 3\n set 1 hold 4 {\n a : line (SHIMO20, FRONT20) -> (KAMI20, FRONT20 + 4)\n }\n set 2 counts 8 {\n a : same rotate 30\n }\n}\n`);
  const eb = e.R.data.sets.map(s => s.pos.map(p => p.slice()));
  PW.shiftAll(e.M, 1.5, 0.5);
  const e2 = reload(e.M).R;
  ok(e2.data.sets.every((s, k) => s.pos.every((p, i) => nearP(p, [eb[k][i][0] + 1.5, eb[k][i][1] + 0.5], 2e-3))), 'ずらす: 式で書いた座標・same も');
}
{
  // 移動の長さ
  const {M} = load(SHOW);
  ok(PW.lengthenTransition(M, 1, 4, false).counts === 20 && M.sets[1].counts === '20' && M.sets[1].hold === '4', '長く: カウントだけ');
  ok(PW.lengthenTransition(M, 1, 2, true).hold === 2 && M.sets[1].counts === '22', '長く: セット全体の長さを保つ（ホールドが減る）');
  PW.lengthenTransition(M, 1, -30, false);
  ok(M.sets[1].counts === '1', '短く: 1 カウントより短くならない');
  ok(!PW.lengthenTransition(M, 0, 2).ok, '最初のセットは変えない');
  const {R} = load(SHOW);
  const before = JSON.stringify(R.data.sets.map(s => s.pos));
  const M2 = load(SHOW).M; PW.lengthenTransition(M2, 2, 8, false);
  ok(JSON.stringify(reload(M2).R.data.sets.map(s => s.pos)) === before, '長く: 位置は変わらない');
}
{
  // ペース
  const {R} = load(SHOW);
  const D = R.data, st = PW.stepUnit(D.field);
  ok(near(st, 0.625), '1歩 = 62.5cm');
  const p = PW.pacePlan(D, 1, PW.paceUnit(D.field, 8), {});
  let worst = 0; D.sets[1].pos.forEach((q, i) => { worst = Math.max(worst, dist(q, D.sets[0].pos[i])); });
  ok(p.ok && p.counts === Math.ceil(worst / 0.625 - 1e-9), 'ペース: 8 to 5 で必要なカウント ' + p.counts);
  const p6 = PW.pacePlan(D, 1, PW.paceUnit(D.field, 6), {});
  ok(p6.counts < p.counts && p6.counts === Math.ceil(worst / (5 / 6) - 1e-9), 'ペース: 6 to 5 は少ないカウント');
  ok(PW.pacePlan(D, 1, 0.625, {multiple: 8}).counts % 8 === 0, 'ペース: 8の倍数に丸める');
  ok(!PW.pacePlan(D, 0, 0.625).ok, 'ペース: 最初のセットは対象外');
  // その歩幅で警告が出ない
  const {M} = load(SHOW); M.sets[1].counts = String(p.counts);
  const R2 = reload(M).R;
  ok(R2.data.sets[1].counts === p.counts, 'ペース: カウントを適用できる');
}
{
  // スタッガーの適用（個別の at 文 + wait / in）
  const {M, R} = load(SHOW);
  const ids = [0, 1, 2, 3], order = PW.orderIds(R.data.sets[1].pos, ids, 'lr'), plan = PW.staggerPlan(order, {counts: 16, delay: 2});
  for (const it of plan.items) { const p = R.data.sets[1].pos[it.id]; PW.setPos(M, R, 1, it.id, p[0], p[1], {wait: String(it.wait), within: String(it.within)}); }
  const R2 = reload(M).R;
  ok(order.every((id, j) => near(R2.data.sets[1].wait[id], 2 * j)), 'スタッガー: 適用後の出発が順にずれる');
  ok(ids.every(i => nearP(R2.data.sets[1].pos[i], R.data.sets[1].pos[i])), 'スタッガー: 位置は変わらない');
  ok(order.every((id, j) => near(R2.data.sets[1].end[id] - R2.data.sets[1].wait[id], plan.items[j].within)), 'スタッガー: 動く時間');
}
{
  // 入れ替え・押す・吸着（個別の位置として適用）
  const {M, R} = load(SHOW);
  const pos = R.data.sets[0].pos, mv = PW.swapMoves(pos, 0, 7);
  PW.applyMoves(M, R, 0, mv);
  const R2 = reload(M).R;
  ok(nearP(R2.data.sets[0].pos[0], pos[7]) && nearP(R2.data.sets[0].pos[7], pos[0]), '入れ替え: エンジンで位置が入れ替わる');
  PW.applyMoves(M, R, 0, PW.pushMoves(pos, [8, 9, 10, 11], {dx: 1.25, dy: 0, mirror: true}));
  const R3 = reload(M).R;
  ok(R3.data.sets[0].pos[8][0] < pos[8][0] && R3.data.sets[0].pos[11][0] > pos[11][0], '押す: 左右対称に開く');
}
{
  // つなぐ（グルー）
  const src = `show "glue" {\n field gym\n section a "A" 4\n section b "B" 4\n set 1 hold 4 {\n a : line (-8, 0) -> (-2, 0)\n b : line (-2, 0) -> (4, 4)\n }\n}\n`;
  const {M, R} = load(src);
  const ids = R.data.performers.map((_, i) => i), before = R.data.sets[0].pos.map(p => p.slice());
  const r = PW.glue(M, R, 0, ids);
  ok(r.ok && r.exact && r.joined === 2, 'グルー: 2つの直線を1つにつなぐ');
  ok(M.sets[0].stmts.length === 1 && (M.sets[0].stmts[0].shape.kind === 'poly'), 'グルー: 1つの折れ線の文になる');
  const R2 = reload(M).R, after = R2.data.sets[0].pos;
  // つないだ折れ線は全長を8人で等間隔にするので、両端は元と同じ
  const xs = before.map(p => p[0]);
  ok(Math.min(...after.map(p => p[0])) === Math.min(...xs) && nearP(after.find(p => p[0] > 3.9), [4, 4], 1e-3), 'グルー: 両端の位置は変わらない');
  ok(M.sets[0].stmts[0].group.split('+').length + M.sets[0].stmts[0].group.split('..').length > 2, 'グルー: 対象は全員');
  // 位置から（隊形がばらばら）
  const src2 = `show "g2" {\n field gym\n section a "A" 6\n set 1 hold 4 {\n a1 : at (-6, 0)\n a2 : at (-3, 1)\n a3 : at (0, 2)\n a4 : at (3, 1)\n a5 : at (6, 0)\n a6 : at (9, -1)\n }\n}\n`;
  const g = load(src2), r2 = PW.glue(g.M, g.R, 0, [0, 1, 2, 3, 4, 5]);
  ok(r2.ok && !r2.exact && g.M.sets[0].stmts.length === 1 && g.M.sets[0].stmts[0].shape.kind === 'curve', 'グルー: 位置から曲線にする');
  const gp = reload(g.M).R.data.sets[0].pos;
  ok(nearP(gp[0], [-6, 0], 1e-3) && nearP(gp[5], [9, -1], 1e-3), 'グルー: 曲線の両端');
  ok(!PW.glue(g.M, g.R, 0, [0]).ok, 'グルー: 1人では作らない');
}
{
  // ナイフ（切る）
  const exactCase = (src, si, cut, label) => {
    const {M, R} = load(src), before = R.data.sets[0].pos.map(p => p.slice());
    const r = PW.knifeAt(M, R, 0, si, cut);
    ok(r.ok, label + ': 切れる ' + (r.error || ''));
    if (!r.ok) return;
    const R2 = reload(M).R, after = R2.data.sets[0].pos;
    ok(M.sets[0].stmts.length === 2 && before.every((p, i) => nearP(p, after[i], 2e-3)), label + ': 切っても全員の位置が同じ ' + before.map((p, i) => dist(p, after[i]).toFixed(3)).join(','));
    return {M, R2, r};
  };
  const hdr = n => `show "k" {\n field gym\n section a "A" ${n}\n set 1 hold 4 {\n`;
  const L = exactCase(hdr(10) + ' a : line (-9, -3) -> (9, 3)\n }\n}\n', 0, 4, 'ナイフ(直線)');
  ok(L && L.M.sets[0].stmts.every(s => s.shape.kind === 'line'), 'ナイフ: 直線は2本の直線');
  const A = exactCase(hdr(9) + ' a : arc (0, 0) radius 6 from 200 to 340\n }\n}\n', 0, 5, 'ナイフ(弧)');
  ok(A && A.M.sets[0].stmts.every(s => s.shape.kind === 'arc'), 'ナイフ: 弧は2つの弧');
  const C = exactCase(hdr(12) + ' a : circle (0, 0) radius 6\n }\n}\n', 0, 7, 'ナイフ(円)');
  ok(C && C.M.sets[0].stmts.every(s => s.shape.kind === 'arc'), 'ナイフ: 円は2つの弧');
  const S = exactCase(hdr(9) + ' a : line (-9, 0) -> (9, 0) skip 4\n }\n}\n'.replace('9 a', '8 a'), 0, 3, 'ナイフ(空き)');
  void S;
  const Cv = (() => { const {M, R} = load(hdr(12) + ' a : curve (-9, 0) -> (0, 6) -> (9, 0)\n }\n}\n'), before = R.data.sets[0].pos.map(p => p.slice()); const r = PW.knifeAt(M, R, 0, 0, 6); const after = reload(M).R.data.sets[0].pos; return {r, d: Math.max(...before.map((p, i) => dist(p, after[i]))), M}; })();
  ok(Cv.r.ok && Cv.d < 0.6 && Cv.M.sets[0].stmts.length === 2, 'ナイフ(曲線): 位置を通る形に作り直す（ずれ ' + Cv.d.toFixed(2) + 'm）');
  // 一部だけ x 変形つき（回転）の円は位置から作り直す
  const {M, R} = load(hdr(8) + ' a : circle (0, 0) radius 5 rotate 20\n }\n}\n'), b = R.data.sets[0].pos.map(p => p.slice());
  ok(PW.knifeAt(M, R, 0, 0, 4).ok, 'ナイフ(回転つき)');
  const af = reload(M).R.data.sets[0].pos;
  ok(Math.max(...b.map((p, i) => dist(p, af[i]))) < 1.2, 'ナイフ(回転つき): ほぼ同じ位置');
  // クリック位置から切り目を探す
  const kt = load(hdr(6) + ' a : line (-5, 0) -> (5, 0)\n }\n}\n');
  const tg = PW.knifeTarget(kt.M, kt.R, 0, [0.2, 0.3], 1);
  ok(tg && tg.cutAfter === 3, 'ナイフ: クリックの近くの切り目 ' + JSON.stringify(tg));
  ok(PW.knifeTarget(kt.M, kt.R, 0, [0, 5], 1) === null, 'ナイフ: 遠い所では切らない');
  ok(!PW.knifeAt(load(hdr(1) + ' a : at (0, 0)\n }\n}\n').M, load(hdr(1) + ' a : at (0, 0)\n }\n}\n').R, 0, 0, 1).ok, 'ナイフ: 1人の形は切れない');
}
{
  // 前に書き足す
  const {M, R} = load(SHOW);
  const before = R.data.sets.map(s => s.pos.map(p => p.slice()));
  const r = PW.writeBackwards(M, R, 2);
  const R2 = reload(M).R;
  ok(r.ok && M.sets.length === 4 && M.sets[2].name === '2b', '前に書き足す: セットが1つ増える ' + M.sets.map(s => s.name));
  ok(R2.data.sets[2].pos.every((p, i) => nearP(p, before[2][i])), '前に書き足す: 新しいセットは今の形と同じ');
  ok(R2.data.sets[3].pos.every((p, i) => nearP(p, before[2][i])) && R2.data.sets[1].pos.every((p, i) => nearP(p, before[1][i])), '前に書き足す: ほかのセットの位置は変わらない');
  // same を含むセット
  const s2 = load(`show "s" {\n field gym\n section a "A" 4\n section b "B" 3\n set 1 hold 4 {\n a : line (-6, 0) -> (6, 0)\n b : line (-4, 5) -> (4, 5)\n }\n set 2 counts 8 {\n a : circle (0, 0) radius 4\n b : same\n }\n set 3 counts 8 {\n a : same rotate 30\n b : same\n }\n}\n`);
  const b2 = s2.R.data.sets.map(s => s.pos.map(p => p.slice()));
  PW.writeBackwards(s2.M, s2.R, 1);
  const r2 = reload(s2.M).R.data.sets;
  ok(r2[1].pos.every((p, i) => nearP(p, b2[1][i])) && r2[2].pos.every((p, i) => nearP(p, b2[1][i])) && r2[3].pos.every((p, i) => nearP(p, b2[2][i])), '前に書き足す: same も位置のまま');
  // 最初のセット
  const f = load(SHOW), fb = f.R.data.sets.map(s => s.pos.map(p => p.slice()));
  PW.writeBackwards(f.M, f.R, 0);
  const fr = reload(f.M).R.data.sets;
  ok(fr.length === 4 && fr[0].pos.every((p, i) => nearP(p, fb[0][i])) && fr[1].pos.every((p, i) => nearP(p, fb[0][i])), '前に書き足す: 最初のセットの前にも');
}
{
  // ページタブ・格子
  const {M} = load(SHOW);
  PW.setTab(M, 1, {letter: 'B', color: '#3366ff'});
  ok(M.sets[1].letter === 'B' && M.sets[1].tabcolor === '#3366ff', 'タブ: 記号と色');
  const R2 = reload(M);
  ok(R2.M.sets[1].letter === 'B' && R2.M.sets[1].tabcolor === '#3366ff' && R2.src.includes('letter B'), 'タブ: ファイルに書いて読み戻せる');
  PW.setTab(M, 1, {letter: '', color: null});
  ok(M.sets[1].letter === null && M.sets[1].tabcolor === null, 'タブ: 消せる');
  PW.setGrid(M, {sp: 1.25, ox: 0.5, oy: 0, color: '#44aa66'});
  ok(reload(M).M.grid.sp === 1.25, '格子: 保存できる');
  PW.setGrid(M, null);
  ok(M.grid === null, '格子: 消せる');
  ok(PW.gridLines(2, 0.5, -5, 5).join() === '-3.5,-1.5,0.5,2.5,4.5', '格子: 線の位置 ' + PW.gridLines(2, 0.5, -5, 5));
}
{
  // トラック: 描いた経路の動き
  const pathLeft = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pathLeft.push([t * 10, 3 * Math.sin(t * Math.PI)]); }   // 進行方向（+x）の左（+y）にふくらむ
  const tp = PW.trackPlan(pathLeft);
  ok(near(tp.dx, 10, 0.01) && near(tp.dy, 0, 0.01) && tp.bend > 20, 'トラック: 左にふくらむ経路は bend が正 ' + tp.bend);
  ok(PW.trackPlan(pathLeft.map(p => [p[0], -p[1]])).bend < -20, 'トラック: 右にふくらむと負');
  ok(PW.trackPlan([[0, 0], [5, 0.01], [10, 0]]).bend === 0, 'トラック: ほぼ直線は bend なし');
  // エンジンの bend の向きと一致する（経路の中ほどがふくらむ側）
  const mid = jkArc([0, 0], [10, 0], tp.bend, 0.5);
  ok(mid[1] > 2 && near(mid[1], 3, 0.8), 'トラック: bend で通る中点が描いた経路に近い ' + mid.map(v => v.toFixed(2)));
  const src = `show "tr" {\n field gym\n section a "A" 4\n set 1 hold 4 {\n a : line (-6, 0) -> (0, 0)\n }\n set 2 counts 16 {\n a : same shift (${tp.dx}, ${tp.dy}) bend ${tp.bend}\n }\n}\n`;
  const R = engine.jinkeiCompile(src);
  ok(R.ok && R.data.sets[1].bend.every(b => near(b, tp.bend, 1e-3)), 'トラック: same shift bend がエンジンで通る');
}

{
  // 伝統ドリル: 順次プッシュ・カウンターマーチ・ゲート
  const src = `show "trad" {\n field gym\n section a "A" 12\n set 1 hold 4 {\n a : block (0, 0) cols 4 spacing 2 rows 2\n }\n set 2 counts 16 {\n a : same shift (0, 8)\n }\n}\n`;
  const {M, R} = load(src);
  const prev = R.data.sets[0].pos, ids = prev.map((_, i) => i);
  const gr = PW.rankGroups(prev, ids, 'back');
  ok(gr.length === 3 && gr[0].every(i => near(prev[i][1], Math.max(...prev.map(p => p[1])))), '順次プッシュ: 奥へ進むなら奥の列から ' + gr.length + '列');
  const sp = PW.sequentialPush(gr, {counts: 16, delay: 2});
  ok(sp.ok && sp.ranks === 3 && sp.items.filter(x => x.wait === 0).length === 4 && sp.items.filter(x => x.wait === 4).length === 4, '順次プッシュ: 列ごとに2カウントずつ遅れる');
  for (const it of sp.items) { const p = R.data.sets[1].pos[it.id]; PW.setPos(M, R, 1, it.id, p[0], p[1], {wait: String(it.wait), within: String(it.within)}); }
  const R2 = reload(M).R;
  ok(gr[2].every(i => near(R2.data.sets[1].wait[i], 4)), '順次プッシュ: エンジンで出発が遅れる');
  ok(!PW.sequentialPush([[1, 2]], {counts: 8, delay: 1}).ok, '順次プッシュ: 1列では作らない');

  // カウンターマーチ: 縦2列が、列の間の道を折り返す
  const cm = `show "cm" {\n field gym\n section a "A" 8\n set 1 hold 4 {\n a : block (0, 0) cols 2 spacing 4 rows 1.5\n }\n set 2 counts 24 {\n a : same\n }\n}\n`;
  const c = load(cm), cp = c.R.data.sets[0].pos, cids = cp.map((_, i) => i);
  const r = PW.counterMarch(c.M, c.R, 1, cids, {dir: 'back'});
  ok(r.ok && r.files === 2, 'カウンターマーチ: 2列 ' + JSON.stringify(r));
  const cR = reload(c.M).R, cq = cR.data.sets[1].pos;
  // 各列は向きが逆になる（先頭だった人が後ろに）、間の道 (x=0) に入り、全員の x は動かす前と同じ列の間
  const xsBefore = [...new Set(cp.map(p => p[0]))], xsAfter = [...new Set(cq.map(p => Math.round(p[0] * 10) / 10))];
  ok(xsBefore.length === 2 && xsAfter.length === 2 && !xsAfter.some(x => xsBefore.some(b => near(b, x, 0.2))), 'カウンターマーチ: 隣の列の間の道に入る ' + xsBefore + ' → ' + xsAfter);
  const frontBefore = cids.filter(i => near(cp[i][1], Math.max(...cp.map(p => p[1]))));
  ok(frontBefore.every(i => cq[i][1] <= Math.min(...cq.map(p => p[1])) + 0.2), 'カウンターマーチ: 先頭だった人が列の後ろ（客席側）になる');
  ok(!PW.counterMarch(load(cm).M, load(cm).R, 0, cids, {}).ok, 'カウンターマーチ: 最初のセットでは使えない');

  // ゲート: 横一列が左端を軸に90°回る
  const gs = `show "gate" {\n field gym\n section a "A" 6\n set 1 hold 4 {\n a : line (-6, 0) -> (4, 0)\n }\n set 2 counts 16 {\n a : same\n }\n}\n`;
  const g = load(gs), gp = g.R.data.sets[0].pos;
  const gr2 = PW.gate(g.M, g.R, 1, gp.map((_, i) => i), {angle: 90});
  ok(gr2.ok && g.M.sets[1].stmts.length === 1, 'ゲート: 作れる ' + JSON.stringify(gr2));
  const gR = reload(g.M).R, gq = gR.data.sets[1].pos, pv = gp.reduce((a, p) => (p[0] < a[0] ? p : a), gp[0]);
  ok(gq.every((p, i) => near(dist(p, pv), dist(gp[i], pv), 0.05)), 'ゲート: 軸からの距離は変わらない（扉のように回る）');
  const far = gp.reduce((a, p) => (dist(p, pv) > dist(a, pv) ? p : a), gp[0]), fi = gp.indexOf(far);
  ok(nearP(gq[fi], [pv[0], pv[1] + 10], 0.05), 'ゲート: 反時計回りに90°で、遠い端は軸の真上（奥）へ ' + gq[fi]);
  const mid = jkArc(gp[fi], gq[fi], gR.data.sets[1].bend[fi], 0.5);
  ok(near(dist(mid, pv), 10, 0.15) && mid[0] > pv[0] + 3 && mid[1] > pv[1] + 3, 'ゲート: 途中も軸を中心にした弧を歩く（半径 ' + dist(mid, pv).toFixed(2) + '）');
  const g2 = load(gs), g2r = PW.gate(g2.M, g2.R, 1, gp.map((_, i) => i), {angle: -90, pivot: 'last'});
  const g2q = reload(g2.M).R.data.sets[1].pos;
  ok(g2r.ok && g2q.every((p, i) => near(dist(p, gp[5]), dist(gp[i], gp[5]), 0.05)), 'ゲート: 右端を軸に時計回り');
}
console.log(fail ? `NG: ${fail} 件失敗 / ${n}` : `OK: ${n} 件`);
process.exit(fail ? 1 : 0);
