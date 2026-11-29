// PC の便利機能（src/pc_power_core.js）の検証: node tests/pc_power.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {jinkeiCompile} = require('../web/engine.js');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../src/motion.js'), 'utf8'));
const JKClinic = require('../src/clinic.js');
const P = require('../src/pc_power_core.js');
let n = 0;
const ok = (c, m) => { assert(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const near = (a, b, m, e) => ok(Math.abs(a - b) <= (e || 1e-6), `${m}: ${a} ≠ ${b}`);
const comp = src => { const r = jinkeiCompile(src); assert(r.ok, JSON.stringify(r.error)); return r.data; };
const mp = (arr) => Object.fromEntries([...arr].map(([k, v]) => [k, v]));

const SHOW = `show "s" { field gym  tempo 120
  section tp "トランペット" 4 color "#ffd23f"
  section tb "トロンボーン" 4 color "#ee5253"
  section pc "打楽器" 2
  set 1 {
    tp : line (-6, 3) -> (0, 3)
    tb : line (2, -3) -> (8, -3)
    pc : line (-3, 7) -> (3, 7)
  }
  set 2 counts 8 {
    tp : line (-6, 6) -> (6, 6)
    tb : line (2, -4) -> (2, 8)
    pc : line (-3, 7) -> (3, 7)
  } }`;
const D = comp(SHOW);

// ---- 1. 整列 ----
{
  const pos = [[1, 2], [3, 5], [-2, 4], [0, -1]], ids = [0, 1, 2, 3];
  eq(mp(P.align(pos, ids, 'left')), {0: [-2, 2], 1: [-2, 5], 2: [-2, 4], 3: [-2, -1]}, '左揃え');
  eq(mp(P.align(pos, ids, 'right')), {0: [3, 2], 1: [3, 5], 2: [3, 4], 3: [3, -1]}, '右揃え');
  eq(mp(P.align(pos, ids, 'front')), {0: [1, -1], 1: [3, -1], 2: [-2, -1], 3: [0, -1]}, '前揃え（客席側 = y 最小）');
  eq(mp(P.align(pos, ids, 'back')), {0: [1, 5], 1: [3, 5], 2: [-2, 5], 3: [0, 5]}, '奥揃え');
  eq(mp(P.align(pos, ids, 'hcenter')), {0: [0.5, 2], 1: [0.5, 5], 2: [0.5, 4], 3: [0.5, -1]}, '左右中央');
  eq(mp(P.align(pos, ids, 'vcenter')), {0: [1, 2], 1: [3, 2], 2: [-2, 2], 3: [0, 2]}, '前後中央');
  eq(mp(P.align(pos, [0, 2], 'left')), {0: [-2, 2], 2: [-2, 4]}, '選んだ人だけ');
  eq(P.align(pos, [0], 'left').size, 0, '1人では何もしない');
  let thrown = false; try { P.align(pos, ids, 'xx'); } catch (e) { thrown = true; } ok(thrown, '知らないモードはエラー');
}
// ---- 2. 配分 ----
{
  const pos = [[0, 0], [1, 5], [7, 2], [10, 9], [3, 1]];
  const d = P.distribute(pos, [0, 1, 2, 3, 4], 'x');
  // x の順: 0(0) 1(1) 4(3) 2(7) 3(10) → 0, 2.5, 5, 7.5, 10。y は変わらない
  eq(mp(d), {0: [0, 0], 1: [2.5, 5], 4: [5, 1], 2: [7.5, 2], 3: [10, 9]}, 'x で等間隔');
  const dy = P.distribute(pos, [0, 1, 2, 3, 4], 'y');
  near(dy.get(3)[1], 9, 'y 配分の端は動かない'); near(dy.get(0)[1], 0, 'y 配分の端は動かない2');
  const ys = [...dy.values()].map(p => p[1]).sort((a, b) => a - b); near(ys[1] - ys[0], ys[2] - ys[1], 'y 等間隔'); near(ys[4] - ys[3], ys[1] - ys[0], 'y 等間隔2');
  eq(P.distribute(pos, [0, 1], 'x').size, 0, '2人では何もしない');
  // 線に沿った配分: 斜めの線にばらばらに並んだ人
  const line = [[0, 0], [1, 1], [5, 5], [6, 6], [2, 2.0]];
  const dp = P.distributePath(line, [0, 1, 2, 3, 4]);
  const ord = [...dp.entries()].sort((a, b) => a[1][0] - b[1][0]);
  const gaps = ord.slice(1).map((e, j) => Math.hypot(e[1][0] - ord[j][1][0], e[1][1] - ord[j][1][1]));
  ok(gaps.every(g => Math.abs(g - gaps[0]) < 1e-2), '線に沿って等間隔 ' + gaps);
  near(ord[0][1][0], 0, '端は動かない'); near(ord[4][1][0], 6, '端は動かない');
  // 円周に沿った配分（曲がった並び）でも端から順に
  const arc = [0, 10, 20, 35, 70, 90].map(a => [10 * Math.cos(a * Math.PI / 180), 10 * Math.sin(a * Math.PI / 180)]);
  const da = P.distributePath(arc, arc.map((_, i) => i));
  eq(da.size, 6, '弧でも全員');
  const o2 = P.chainOrder(arc); eq(o2.slice().sort(), [0, 1, 2, 3, 4, 5], '並び順は全員'); ok(o2[0] === 0 || o2[0] === 5, '弧の並びは端から');
}
// ---- 3. 歩幅をそろえる ----
{
  const pos = [[0, 0], [1, 0], [5, 0], [6, 0]];
  const e = P.equalizeSpacing(pos, [0, 1, 2, 3], 2);
  const xs = [0, 1, 2, 3].map(i => e.get(i)[0]).sort((a, b) => a - b);
  near(xs[1] - xs[0], 2, '間隔 2'); near(xs[2] - xs[1], 2, '間隔 2'); near(xs[3] - xs[2], 2, '間隔 2');
  near((xs[0] + xs[3]) / 2, 3, '全体の中心は動かない');
  eq(P.equalizeSpacing(pos, [0, 1], 0).size, 0, '間隔 0 は何もしない');
  // 歩数→フィールド単位（0.625m × 4歩 = 2.5m）
  near(2.5, 4 * P.strideM(D), '4歩 = 2.5m');
}
// ---- 4. 鏡・対称 ----
{
  const pos = [[-3, 1], [4, 2], [2, 5]];
  eq(mp(P.mirrorAcross(pos, [0, 1, 2], 'x', 0)), {0: [3, 1], 1: [-4, 2], 2: [-2, 5]}, 'x=0 で鏡映');
  eq(mp(P.mirrorAcross(pos, [0], 'y', 3)), {0: [-3, 5]}, 'y=3 で鏡映');
  // 下手側（左）を元に、上手側の人を鏡像へ
  const sym = P.makeSymmetric([[-3, 1], [-1, 4], [5, 0], [1, 2]], [0, 1, 2, 3], 0, 'left');
  eq(sym.sourceCount, 2, '元になる人は2人'); eq(sym.unmatched.length, 0, '余りなし');
  const set = new Set([...sym.moves.values()].map(p => p.join(',')));
  ok(set.has('3,1') && set.has('1,4'), '鏡像の位置に置く ' + [...set]);
  // 近い鏡像から割り当て: 人2(5,0)は(1,4)ではなく(3,1)へ、人3(1,2)は(1,4)へ
  eq(sym.moves.get(2), [3, 1], '近い組が先'); eq(sym.moves.get(3), [1, 4], '近い組が先2');
  const sym2 = P.makeSymmetric([[-3, 1], [5, 0]], [0, 1], 0, 'right');   // 上手側が元
  eq(sym2.moves.get(0), [-5, 0], '上手側を元にすると下手が動く');
}
// ---- 5. 歩の格子・数値変換 ----
{
  const pos = [[0.3, 0.9], [1.3, -0.4], [-2.9, 1.8]];
  eq(mp(P.snapLattice(pos, [0, 1, 2], 0.625)), {0: [0, 0.625], 1: [1.25, -0.625], 2: [-3.125, 1.875]}, '歩の格子に吸着');
  eq(P.snapLattice(pos, [0], 0).size, 0, '歩幅 0 は何もしない');
  const tr = P.transform([[1, 0], [3, 0]], [0, 1], {rot: 90});   // 時計回り 90°: 中心(2,0)まわり → (2,-1),(2,1)
  eq(mp(tr), {0: [2, 1], 1: [2, -1]}, '時計回り 90°（画面上で）'.replace('90°（画面上で）', '90° の向き'));
  const sc = P.transform([[0, 0], [2, 0]], [0, 1], {scale: 200}); eq(mp(sc), {0: [-1, 0], 1: [3, 0]}, '2倍に拡大（中心基準）');
  const mv = P.transform([[0, 0], [2, 0]], [0, 1], {dx: 1, dy: -2, pivot: [0, 0]}); eq(mp(mv), {0: [1, -2], 1: [3, -2]}, '移動');
  const mix = P.transform([[1, 0]], [0], {pivot: [0, 0], rot: -90, scale: 300, dx: 1}); near(mix.get(0)[0], 1, '反時計 90° ×3 +1: x'); near(mix.get(0)[1], 3, '反時計 90° ×3 +1: y');
  eq(P.centerOf([[0, 0], [4, 2]], [0, 1], 'mean'), [2, 1], '重心'); eq(P.centerOf([[0, 0], [4, 2]], [0, 1], 'first'), [0, 0], '最初の人');
  eq(P.centerOf([[0, 0], [4, 2], [1, 8]], [0, 1, 2], 'bbox'), [2, 4], '外接の中心'); eq(P.centerOf([[0, 0]], [0], 'field', D), [0, 0], '会場の中心');
  // 並び順
  const pos2 = [[3, 1], [1, 5], [1, 2], [-4, 0]];
  eq(P.orderOnField(pos2, [0, 1, 2, 3], 'lr-fb'), [3, 2, 1, 0], '左→右、同じ列は前→奥');
  eq(P.orderOnField(pos2, [0, 1, 2, 3], 'fb-lr'), [3, 0, 2, 1], '前→奥');
  eq(P.orderOnField(pos2, [0, 1, 2, 3], 'rl-fb'), [0, 2, 1, 3], '右→左');
  eq(P.orderOnField(pos2, [0, 1, 2, 3], 'bf-lr'), [1, 2, 0, 3], '奥→前');
}
// ---- 6. 条件式 ----
{
  const sel = (t, ex) => { const r = P.selectBy(D, 1, t, ex); assert(r.ok, t + ': ' + r.error); return r.ids; };
  const bad = t => { const r = P.selectBy(D, 1, t); return !r.ok; };
  // D の人: tp1-4 = 0-3, tb1-4 = 4-7, pc1-2 = 8-9
  eq(sel('パート=tp'), [0, 1, 2, 3], 'パート=tp');
  eq(sel('楽器=トランペット'), [0, 1, 2, 3], '楽器=ラベル');
  eq(sel('楽器=trumpet'), [0, 1, 2, 3], '楽器=英語名');
  eq(sel('楽器=とらんぺっと'), [0, 1, 2, 3], 'かな・カナの違いを無視');
  eq(sel('楽器=トランペット かつ 上手側'), [2, 3], '楽器=トランペット かつ 上手側（set2 の tp は x = -6, -2, 2, 6）');
  eq(sel('楽器=トランペット かつ 下手側'), [0, 1], '下手側');
  eq(sel('楽器=トランペット and x>0'), [2, 3], 'and と x>0');
  eq(sel('tp または pc'), [0, 1, 2, 3, 8, 9], 'または（パート名だけ）');
  eq(sel('パート=tb かつ 前側'), [4], 'tb は set2 で縦の列: 前側は y<0');
  eq(sel('パート=tb かつ y<0'), [4], 'y<0');
  eq(sel('パート=tb かつ y>=0'), [5, 6, 7], 'y>=0');
  eq(sel('番号=1'), [0, 4, 8], '番号=1');
  eq(sel('番号>=3'), [2, 3, 6, 7], '番号>=3');
  eq(sel('奇数 かつ パート=tp'), [0, 2], '奇数');
  eq(sel('偶数 and パート=tb'), [5, 7], '偶数');
  eq(sel('ID=tp3'), [2], 'ID は完全一致');
  eq(sel('tp3'), [2], '単独の ID');
  eq(sel('!パート=tp かつ パート=tb かつ 番号=2'), [5], '否定');
  eq(sel('パート=tp でない かつ 番号=1'), [4, 8], '後置の「でない」');
  eq(sel('(パート=tp または パート=tb) かつ 番号=1'), [0, 4], 'かっこ');
  eq(sel('パート=tp、番号=2'), [1], '読点は かつ');
  eq(sel('パート=tp 番号=2'), [1], '空白は かつ');
  eq(sel('パート＝ｔｐ　かつ　番号＝２'), [1], '全角');
  eq(sel('パート=pc または パート=tp かつ 番号=1'), [0, 8, 9], 'and は or より強い');
  eq(sel('名前=太郎', {cast: {tp2: '山田太郎', tb1: '太郎丸'}}), [1, 4], '名前（含む）');
  eq(sel('選択中', {selected: new Set([2, 5])}), [2, 5], '選択中');
  eq(sel('警告 または ロック中', {locked: new Set([0])}), [...new Set(sel('警告').concat([0]))].sort((a, b) => a - b), '警告・ロック中'); ok(sel('警告').length > 0, 'このショーには警告がある');
  eq(sel('センター かつ パート=pc'), [], '中央線上の人はいない');
  // エラー
  ok(bad('') && bad('   '), '空は エラー');
  ok(bad('かつ'), '演算子だけはエラー'); ok(bad('(パート=tp'), 'かっこの閉じ忘れ'); ok(bad('パート=tp)'), '余分な閉じかっこ'); ok(bad('色=赤'), '知らない項目'); ok(bad('ぬるぽ'), '知らない語');
  const e1 = P.parseFilter('色=赤', D); ok(/色/.test(e1.error), 'エラーに項目名');
  eq(P.selectBy(D, 1, '色=赤').ids, [], 'エラーなら選ばない');
  // 段階の構文木
  const ast = P.parseFilter('a=1 または b=2', null); ok(!ast.ok, '未知の項目 a');
  const ast2 = P.parseFilter('パート=tp または パート=tb かつ 上手側', D).ast; eq([ast2.t, ast2.b.t], ['or', 'and'], '優先順位の木');
}
// ---- 7. 選び方いろいろ・名前つき選択 ----
{
  eq(P.sameSection(D, [1]), [0, 1, 2, 3], '同じパート'); eq(P.sameSection(D, [1, 9]), [0, 1, 2, 3, 8, 9], '複数パート'); eq(P.sameSection(D, []), [], '空');
  eq(P.sameInstrument(D, [5]), [4, 5, 6, 7], '同じ楽器'); eq(P.invert(5, [0, 3]), [1, 2, 4], '反転'); eq(P.invert(3, []), [0, 1, 2], '空の反転は全員');
  let list = P.saveNamed(null, 2, '前列', ['tp1', 'tp2']);
  eq(list.length, 3, 'スロット 3 まで確保'); ok(list[0] === null && list[1] === null, '空きスロット');
  eq(list[2], {name: '前列', ids: ['tp1', 'tp2']}, '保存');
  eq(P.recallNamed(list, 2, D), [0, 1], '呼び出し'); eq(P.recallNamed(list, 0, D), null, '空きは null');
  list = P.saveNamed(list, 0, '', ['tb9', 'pc1']); eq(list[0].name, '選択1', '名前の既定');
  eq(P.recallNamed(list, 0, D), [8], '人数が変わって消えた人は無視');
  const l2 = P.saveNamed(list, 2, 'x', ['tp3']); eq(list[2].ids, ['tp1', 'tp2'], '元の配列は壊さない'); eq(l2[2].ids, ['tp3'], '上書き');
}
// ---- 8. 経路の交差 ----
{
  const X = P.crossingMembers([[[0, 0], [4, 4]], [[0, 4], [4, 0]], [[10, 0], [10, 5]], [[0, 0], [4, 0]]]);
  eq(X.ids, [0, 1], '×字の2人'); eq(X.pairs, [[0, 1]], '組');
  eq(P.crossingMembers([[[0, 0], [1, 1]], [[2, 2], [3, 3]]]).ids, [], '離れていれば無し');
  eq(P.crossingMembers([[[0, 0], [2, 2]], [[2, 2], [4, 0]]]).ids, [], '端点で触れるだけは交差でない');
  eq(P.crossingMembers([null, [[0, 0]], [[0, 0], [1, 1]]]).ids, [], '動かない人は無視');
  // 曲がった経路（折れ線）
  eq(P.crossingMembers([[[0, 0], [2, 3], [4, 0]], [[0, 2], [4, 2]]]).ids, [0, 1], '折れ線の交差');
  // ショーから: セット2で tp が横一列に・tb が縦一列に動く → どこかで交差する
  const paths = D.performers.map((_, i) => [D.sets[0].pos[i], D.sets[1].pos[i]]);
  ok(P.crossingMembers(paths).ids.length > 0, 'ショーの経路でも交差を見つける');
}
// ---- 9. 残像・歩幅の色 ----
{
  const o = P.onionData(D, 1, 2, 2);
  eq(o.map(x => x.offset), [-1], '前後がなければ増やさない（2セットのみ）');
  const D3 = comp(SHOW.replace('} }', '} set 3 counts 8 { tp : line (-6, 8) -> (6, 8) } }'));
  const o2 = P.onionData(D3, 1, 2, 2); eq(o2.map(x => x.offset), [-1, 1], '前1・後1');
  const o3 = P.onionData(D3, 2, 3, 3, {base: 0.6}); eq(o3.map(x => x.k), [1, 0], '後ろに戻る方向');
  near(o3[0].op, 0.6, '近い方が濃い'); near(o3[1].op, 0.3, '遠いほど薄い'); ok(o3[0].op > o3[1].op, '単調に薄く');
  eq(P.onionData(D3, 0, 0, 0).length, 0, '0枚');
  ok(o2[0].pos === D3.sets[0].pos, '位置は元のデータ');
  // 歩幅（クリニックの moveInfo を使う）
  const s = P.stepsPerCount(D, 1, 0, JKClinic.moveInfo);
  near(s.steps, 6 / 0.625 * 0 + P.toSteps(D, s.moved), '歩数の換算'); ok(s.perCount > 0 && s.counts === 8, '1カウントあたり');
  eq(P.stepsPerCount(D, 0, 0, JKClinic.moveInfo), 0, '最初のセットは動きなし');
  const s2 = P.stepsPerCount(D, 1, 8, JKClinic.moveInfo); near(s2.perCount, 0, '動かない人は 0');
  eq(P.heatColor(0), '#6b7280', '止まっている'); eq(P.heatColor(0.7), '#22c55e', '標準より遅い'); eq(P.heatColor(1.0), '#a3e635', '標準'); eq(P.heatColor(2.5), '#ef4444', '速すぎ');
  const cs = P.compareSets(D, 0, 1); ok(cs.moved > 0 && cs.same === D.performers.length - cs.moved, '2セットの比較'); ok(cs.maxDist > 0 && cs.maxWho >= 0, '一番動いた人');
  eq(P.compareSets(D, 1, 1).moved, 0, '同じセットは差なし');
  // 2つのショーの比較
  const Dm = comp(SHOW.replace('line (-3, 7) -> (3, 7)\n  }\n  set 2', 'line (-3, 6) -> (3, 6)\n  }\n  set 2'));
  const df = P.diffShows(D, Dm); eq(df.sets[0].status, 'changed', '変わったセット'); eq(df.sets[1].status, 'same', '同じセット'); ok(df.sets[0].moved === 2 && df.changed === 1, '動いた人数');
  const D4 = comp(SHOW.replace('section pc "打楽器" 2', 'section pc "打楽器" 3').replace(/pc : line \(-3, 7\) -> \(3, 7\)/g, 'pc : line (-3, 7) -> (3, 7)'));
  eq(P.diffShows(D, D4).membersAdded, ['pc3'], '増えた人');
  eq(P.diffShows(D4, D).membersRemoved, ['pc3'], '減った人');
}
// ---- 10. 履歴の一行説明 ----
{
  const a = SHOW, b = SHOW.replace('tp : line (-6, 6) -> (6, 6)', 'tp : line (-6, 6) -> (7, 6)');
  eq(P.describeEdit(a, a), '変更なし', '同じ');
  ok(/^セット 2 を編集（1行）$/.test(P.describeEdit(a, b)), 'セット 2: ' + P.describeEdit(a, b));
  const c = SHOW.replace('tempo 120', 'tempo 140'); ok(/^ショー設定を編集/.test(P.describeEdit(a, c)), '設定: ' + P.describeEdit(a, c));
  const d = a.replace('  set 2 counts 8 {', '  set 1b counts 8 {\n    tp : line (0, 0) -> (1, 1)\n  }\n  set 2 counts 8 {'); ok(/追加/.test(P.describeEdit(a, d)) && /1b/.test(P.describeEdit(a, d)), '追加: ' + P.describeEdit(a, d));
  ok(/削除/.test(P.describeEdit(d, a)), '削除: ' + P.describeEdit(d, a));
  const e = a.replace(/-6, 3/, '-5, 3').replace(/-4\) -> \(2, 8/, '-5) -> (2, 8'); ok(/セット 1・2/.test(P.describeEdit(a, e)), '複数セット: ' + P.describeEdit(a, e));
}
// ---- 11. CSV・表 ----
{
  const rows = P.coordsRows(D, {units: 'both', cast: {tp1: 'A, "太郎"'}, instrName: x => ({trumpet: 'トランペット'})[x] || x});
  eq(rows[0], ['セット', 'セット名', '開始カウント', 'カウント数', 'ID', 'パート', '楽器', '名前', 'X(m)', 'Y(m)', 'X(歩)', 'Y(歩)', '向き(度)'], '見出し');
  eq(rows.length, 1 + 2 * 10, '全セット×全員');
  eq(rows[1].slice(0, 8), [1, '1', 0, 0, 'tp1', 'トランペット', 'trumpet'.length ? 'トランペット' : '', 'A, "太郎"'], '1行目');
  eq(rows[1].slice(8, 12), ['-6', '3', '-9.6', '4.8'], 'm と 歩（0.625m/歩）');
  const only = P.coordsRows(D, {units: 'm', sets: [1]}); eq(only[0].length, 11, 'm だけ'); eq(only.length, 11, '1セットだけ'); eq(only[1][0], 2, 'セット番号は 1 始まり');
  const st = P.coordsRows(D, {units: 'steps'}); ok(!st[0].includes('X(m)') && st[0].includes('X(歩)'), '歩だけ');
  const csv = P.toCSV(rows); ok(csv.startsWith('﻿'), 'BOM つき（Excel）'); ok(csv.includes('"A, ""太郎"""'), '引用符のエスケープ'); ok(csv.endsWith('\r\n'), 'CRLF');
  ok(!P.toCSV(rows, {bom: false}).startsWith('﻿'), 'BOM なしも選べる');
  // 往復
  const back = P.parseTable(csv); eq(back.length, rows.length, '読み戻し（行数）'); eq(back[1][7], 'A, "太郎"', '読み戻し（引用符・カンマ）'); eq(back[0][0], 'セット', 'BOM を外して読む');
  const tsv = P.toTSV(rows); ok(!/\r/.test(tsv) && tsv.split('\n').length === rows.length, 'TSV');
  eq(P.parseTable(tsv)[2][4], 'tp2', 'TSV を読む');
  eq(P.parseTable('a\tb\n1\t2\n'), [['a', 'b'], ['1', '2']], 'タブ区切り（Excel の貼り付け）');
  eq(P.parseTable('a;b\n1;2'), [['a', 'b'], ['1', '2']], 'セミコロン');
  eq(P.parseTable('"a\nb",c\r\n1,2'), [['a\nb', 'c'], ['1', '2']], 'セル内改行・CRLF');
  eq(P.parseTable('\n\n山田 太郎\n鈴木 花子\n'), [['山田', '太郎'], ['鈴木', '花子']], '空白区切り');
  eq(P.parseTable('山田太郎  部長\n鈴木花子  副部長'), [['山田太郎', '部長'], ['鈴木花子', '副部長']], '空白2つ以上で区切る');
  eq(P.parseTable(''), [], '空');
}
// ---- 12. 名簿の取り込み ----
{
  let r = P.mapCast(P.parseTable('ID,名前\ntp1,山田\ntp2,鈴木\nzz9,誰か\n'), D);
  eq(r.assign, {tp1: '山田', tp2: '鈴木'}, 'ID の列で取り込む'); eq(r.mode, 'id', '自動判定: ID'); eq(r.problems.length, 1, '知らない ID は報告'); ok(r.header, '見出しの行を判定');
  r = P.mapCast(P.parseTable('パート\t名前\nトランペット\t田中\nトランペット\t佐藤\nトロンボーン\t高橋\n'), D);
  eq(r.mode, 'part-num', '自動判定: パート+順番'); eq(r.assign, {tp1: '田中', tp2: '佐藤', tb1: '高橋'}, 'パートの順に番号を振る');
  r = P.mapCast(P.parseTable('山田\n鈴木\n佐藤'), D); eq(r.mode, 'order', '自動判定: 並び順'); eq(r.assign, {tp1: '山田', tp2: '鈴木', tp3: '佐藤'}, '名簿の順');
  r = P.mapCast(P.parseTable('山田\n鈴木\n佐藤'), D, {order: [7, 3, 5]}); eq(r.assign, {tb4: '山田', tp4: '鈴木', tb2: '佐藤'}, '場所の順に割り当て');
  r = P.mapCast(P.parseTable('1,山田\n2,鈴木'), D, {mode: 'order', nameCol: 1}); eq(r.assign, {tp1: '山田', tp2: '鈴木'}, '名前の列を指定');
  r = P.mapCast(P.parseTable('山田\n鈴木\n佐藤'), D, {order: [0, 1]}); eq(r.assign, {tp1: '山田', tp2: '鈴木'}, '人数をこえたら報告'); ok(r.problems.length === 1, 'はみ出し1件');
  r = P.mapCast([['x', 'tp3', '名前A'], ['y', 'tb1', '名前B']], D, {header: false}); eq(r.assign, {tp3: '名前A', tb1: '名前B'}, '列が3つでも ID 列を探す'); eq(r.idCol, 1, 'ID 列の番号');
  eq(P.serialNames('メンバー{n}', 3, 1), ['メンバー1', 'メンバー2', 'メンバー3'], '連番'); eq(P.serialNames('{n}番', 3, 8, 2), ['08番', '09番', '10番'], '桁をそろえる');
  ok(P.looksLikeHeader(['ID', '名前']) && !P.looksLikeHeader(['tp1', '山田']), '見出しの判定');
}
// ---- 13. 計測・目盛り・カウント ----
{
  const m = P.measure(D, [0, 0], [3, 4]);
  near(m.m, 5, '距離 5m'); near(m.steps, 8, '5m = 8歩（0.625m）'); near(m.angle, 53.1, '角度', 0.05); near(m.dxSteps, 4.8, 'x の歩数');
  eq(P.measure(D, [0, 0], [0, -2]).angle, 270, '下向きは 270°'); eq(P.measure(D, [0, 0], [0, -2]).angle180, -90, '-90°');
  const fb = comp(`show "f" { field football  tempo 120\n section a "A" 2\n set 1 { a : line (0, 0) -> (4, 0) } }`);
  near(P.measure(fb, [0, 0], [8, 0]).steps, 8, 'フットボールは 1単位 = 1歩'); near(P.measure(fb, [0, 0], [8, 0]).m, 8 * P.unitM(fb), 'フットボールの m');
  eq(P.angleAt([1, 0], [0, 0], [0, 1]), 90, '3点の角'); eq(P.angleAt([1, 0], [0, 0], [-1, 0]), 180, '一直線'); eq(P.angleAt([0, 0], [0, 0], [1, 1]), 0, '点が重なる');
  const t = P.rulerTicks(-5, 5, 20); eq(t.minor, 1, '20px/m で 1m ごと'); ok(t.major >= 2, '数字の間引き'); eq(t.ticks.length, 11, '目盛りの数'); ok(t.ticks.find(x => x.v === 0).major, '0 は大目盛り');
  const t2 = P.rulerTicks(0, 40, 4); ok(t2.minor >= 2 && t2.minor * 4 >= 7, '狭いときは間引く ' + t2.minor);
  const ts = P.rulerTicks(0, 5, 100, {base: 0.625}); near(ts.ticks[1].v, 0.625, '歩の目盛り'); eq(ts.ticks.length, 9, '5m 以内の歩の数');
  const c = P.countCalc({bpm: 120, counts: 16, seconds: 10}); near(c.seconds, 8, '120BPM 16カウント = 8秒'); eq(c.mmss, '0:08.0', '分:秒'); near(c.bars, 4, '4小節'); near(c.countsFor, 20, '10秒 = 20カウント');
  eq(P.countCalc({bpm: 0, counts: 8}), null, 'BPM 0');
  near(P.countCalc({bpm: 90, counts: 90}).seconds, 60, '90BPM 90カウント = 60秒');
}
// ---- 14. 矢印キーで次の人 ----
{
  const pos = [[0, 0], [2, 0.3], [-2, 0], [0, 3], [0, -2], [5, 0]];
  eq(P.nearestInDirection(pos, 0, 'r'), 1, '右隣'); eq(P.nearestInDirection(pos, 0, 'l'), 2, '左隣'); eq(P.nearestInDirection(pos, 0, 'u'), 3, '奥'); eq(P.nearestInDirection(pos, 0, 'd'), 4, '手前');
  eq(P.nearestInDirection(pos, 1, 'r'), 5, '右へ進む'); eq(P.nearestInDirection(pos, 5, 'r'), -1, '端では -1');
  eq(P.nearestInDirection(pos, 0, 'r', i => i === 1), 5, '隠した人は飛ばす');
  eq(P.fieldMid(D), [0, 0], '体育館の中央'); eq(P.fieldMid(comp(`show "f" { field stage\n section a "A" 1\n set 1 { a : line (0,2) -> (0,2) } }`))[1] > 0, true, 'ステージは奥行の半分');
}
console.log(`pc_power: ${n} 件 OK`);
