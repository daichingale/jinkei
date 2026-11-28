// 仮想クリニックの検証: node tests/clinic.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {jinkeiCompile} = require('../web/engine.js');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../src/motion.js'), 'utf8'));   // jkState など
const JKClinic = require('../src/clinic.js');
let n = 0;
const ok = (c, m) => { assert(c, m); n++; };
const comp = src => { const r = jinkeiCompile(src); assert(r.ok, JSON.stringify(r.error)); return r.data; };

// 1. 歩幅: 8カウントで 16m は 2m/カウント（上限 0.8）→ 大股。8カウントで 4m は 標準 8to5 を超えない
{
  const D = comp(`show "s" { field gym  tempo 120
    section a "A" 2
    set 1 { a : line (-10, 0) -> (-8, 0) }
    set 2 counts 8 { a : line (-10, 12) -> (6, 12) }
    set 3 counts 8 { a : line (-10, 8) -> (-6, 8) } }`);
  const r = JKClinic.analyze(D);
  const big = r.findings.filter(f => f.cat === 'stride' && f.sev === 'bad');
  ok(big.length >= 1 && big[0].set === 1, '大股を見つける');
  ok(r.stats.max > 0.8 && r.stats.moves === 4, '歩幅の最大 ' + r.stats.max);
  ok(r.stats.hist.reduce((a, b) => a + b.n, 0) === r.stats.moves, 'ヒストグラムの合計');
  ok(r.stats.worst[0].per === r.stats.max, '一番大きい順');
  ok(r.score < 100 && r.cats.stride.score < 100, 'スコアが下がる');
  // 上限を緩めれば出ない
  const r2 = JKClinic.analyze(D, {maxstep: 2.5}); ok(r2.findings.filter(f => f.sev === 'bad' && f.cat === 'stride').length === 0, '上限を上げれば大股でない');
  // 歩幅の説明
  ok(/カウントで5m/.test(r.stats.perText(0.625)) && /^8/.test(r.stats.perText(0.625)), '8 to 5 の説明 ' + r.stats.perText(0.625));
}
// 2. 衝突: すれ違う二人
{
  const D = comp(`show "c" { field gym  tempo 120
    section a "A" 1
    section b "B" 1
    set 1 { a : at (-4, 0)  b : at (4, 0) }
    set 2 counts 8 { a : at (4, 0)  b : at (-4, 0) } }`);
  const r = JKClinic.analyze(D);
  const c = r.findings.filter(f => f.cat === 'collision');
  ok(c.length >= 1 && c[0].who.length === 2, '衝突を見つける ' + JSON.stringify(r.findings.map(f => f.title)));
  ok(D.warnings.some(w => w.kind === '衝突') ? c.some(f => f.sev === 'bad') : true, '衝突は重大');
}
// 3. 方向転換: 右へ進んだ直後に止まらずに左へ（反転）。ホールドがあれば出ない
{
  const mk = hold => comp(`show "d" { field gym  tempo 120
    section a "A" 1
    set 1 { a : at (-8, 0) }
    set 2 counts 8${hold ? ' hold 4' : ''} { a : at (0, 0) }
    set 3 counts 8 { a : at (-8, 0) }
    set 4 counts 8 { a : at (-8, 8) } }`);
  const r = JKClinic.analyze(mk(false));
  const dd = r.findings.filter(f => f.cat === 'direction');
  ok(dd.length >= 1 && dd[0].angle > 170, '反転を見つける ' + JSON.stringify(dd.map(f => f.msg)));
  ok(/上手へ/.test(dd[0].msg) || /下手へ/.test(dd[0].msg), '向きを日本語で ' + dd[0].msg);
  ok(JKClinic.compass(mk(false), 90) === '奥へ' && JKClinic.compass(mk(false), -90) === '客席側へ', 'compass');
  const r2 = JKClinic.analyze(mk(true));
  ok(r2.findings.filter(f => f.cat === 'direction' && f.sev !== 'info' && f.set === 2).length === 0, 'ホールドで止まれば急な転換ではない');
}
// 4. 連続性: カウント0の移動（飛び）・同じパートの動線の交差
{
  const D = comp(`show "k" { field gym  tempo 120
    section a "A" 4
    set 1 { a : line (-6, 0) -> (6, 0) }
    set 2 counts 8 { a : line (6, 6) -> (-6, 6) assign keep }
    set 3 counts 8 { a : line (-6, 0) -> (6, 0) } }`);
  const r = JKClinic.analyze(D);
  const x = r.findings.filter(f => f.title === '動線の交差');
  ok(x.length >= 1, '同じパートの動線の交差（行列を反転すると交差する） ' + JSON.stringify(r.findings.map(f => f.title)));
  const clickable = r.findings.every(f => Number.isInteger(f.set) && f.set >= 0 && f.set < D.sets.length && typeof f.at === 'number' && Array.isArray(f.who));
  ok(clickable, '全ての指摘に セット・カウント・人 がある');
}
// 5. 実例ショーに対して落ちない・並びが重大度順・スコアは 0〜100
for (const f of ['battery.jk', 'gym.jk', 'floor.jk', 'stage.jk', 'opener.jk', 'carry.jk', 'parade_contest.jk']) {
  const D = comp(fs.readFileSync(path.join(__dirname, '../examples', f), 'utf8'));
  const t0 = Date.now(), r = JKClinic.analyze(D), ms = Date.now() - t0;
  ok(r.score >= 0 && r.score <= 100 && r.stats.moves >= 0, f);
  const rank = {bad: 0, warn: 1, info: 2}; ok(r.findings.every((x, i, a) => !i || rank[a[i - 1].sev] <= rank[x.sev]), f + ' の並び');
  ok(ms < 4000, f + ' ' + ms + 'ms');
  console.log(`  ${f}: スコア ${r.score}  重大 ${r.counts.bad} 注意 ${r.counts.warn} 参考 ${r.counts.info}  ${ms}ms`);
}
// 6. 80人・143セットでも速い
{
  const D = comp(fs.readFileSync(path.join(__dirname, '../examples/parade_contest80.jk'), 'utf8'));
  const t0 = Date.now(); JKClinic.analyze(D); const ms = Date.now() - t0;
  ok(ms < 6000, '80人 ' + ms + 'ms'); console.log('  80人×143セット: ' + ms + 'ms');
}
console.log(`clinic: ${n} 件 OK`);
