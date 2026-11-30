// スマホの「流行りのアプリっぽい操作」の計算部分の検証: node tests/mobile_trend.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const T = require('../src/mobile_trend_core.js');
const RP = require('../src/reports.js');
const {jinkeiCompile} = require('../web/engine.js');
const ROOT = path.resolve(__dirname, '..');
let n = 0;
const ok = (c, m) => { assert(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

// ---- リアクション: 付ける・外す・数える ----
ok(T.REACTIONS.length === 6 && T.REACTIONS.map(r => r.l).join() === '了解,質問,要注意,できた,もう一回,いいね', 'リアクションは 6 種');
let r = T.rx.toggle([], {k: 'ok', w: '指導者', t: 1000});
eq(r.on, true); eq(r.list, [['ok', '指導者', 1000]]);
r = T.rx.toggle(r.list, {k: 'done', w: '部員', t: 1100, m: 'tp3'});
eq(r.list.length, 2); eq(r.list[1], ['done', '部員', 1100, 'tp3']);
r = T.rx.toggle(r.list, {k: 'ok', w: '指導者'});
eq(r.on, false, '同じものをもう一度押すと取り消し'); eq(r.list.length, 1);
ok(T.rx.toggle([], {k: 'nope', w: 'x'}).list.length === 0, '知らない種類は無視');
const sm = T.rx.summary([['ok', 'a', 1], ['ok', 'b', 2], ['done', 'a', 3, 'tp1']], 'a');
eq(sm.map(x => x.k + x.n), ['ok2', 'done1']); ok(sm[0].mine && sm[0].who.length === 2 && sm[1].who[0].m === 'tp1');

// ---- トーク ----
let t = T.th.add([], {w: '指導者', role: 'teacher', t: 5, text: '  ここは速く  '});
t = T.th.add(t, {w: '部員', role: 'student', t: 6, text: '了解です'});
t = T.th.add(t, {w: 'x', text: '   '});
eq(t.length, 2, '空のメッセージは足さない');
eq(T.th.list(t).map(m => m.role + ':' + m.text), ['teacher:  ここは速く', 'student:了解です']);
let big = []; for (let i = 0; i < 230; i++) big = T.th.add(big, {w: 'a', t: i, text: 'm' + i});
ok(big.length === 200 && big[0][3] === 'm30', '200 件まで（古いものから捨てる）');
ok(T.th.add([], {w: 'a', text: 'x'.repeat(999)})[0][3].length === 300, '本文は 300 字まで');

// ---- .jk のコメント行との往復（メモ n・pc_power のメモと同居） ----
let note = RP.meta.set([], 'set', {n: '8歩で移動'});
note = T.social.write(note, {rx: r.list, th: t});
let s1 = T.social.read(note);
eq(s1.n, '8歩で移動', '既存のメモは消えない'); eq(s1.rx.length, 1); eq(s1.th.length, 2);
ok(note.length === 1 && note[0].startsWith('@jk set '), '1 行にまとまる');
note = T.social.write(note, {rx: [], th: []});
eq(T.social.read(note), {n: '8歩で移動', rx: [], th: []}, '空にするとメモだけ残る');
// 実際の .jk に入れて、コンパイルでき、セットの note として戻る
const src = fs.readFileSync(path.join(ROOT, 'examples/battery.jk'), 'utf8');
const withNote = src.replace(/^(\s*)set 2/m, (m, sp) => `${sp}# ${T.social.write([], {rx: [['done', '部員', 9]], th: [['指導者', 't', 8, 'ここ大事']]})[0]}\n${m}`);
ok(withNote !== src, 'battery.jk に挿せる');
ok(jinkeiCompile(withNote).ok, '@jk の行が付いてもコンパイルできる');
const stripped = T.social.stripSource(withNote);
ok(!/ここ大事/.test(stripped) && jinkeiCompile(stripped).ok, '共有リンク用はトークを外す');
ok(/@jk set/.test(T.social.stripSource(src.replace(/^(\s*)set 2/m, (m, sp) => `${sp}# @jk set {"n":"memo","rx":[["ok","a",1]]}\n${m}`))), 'メモは残す');

// ---- ストーリーの状態機械 ----
const D = jinkeiCompile(fs.readFileSync(path.join(ROOT, 'examples/opener.jk'), 'utf8')).data;
const segs = T.story.segments(D), whos = T.story.whos(D);
eq(segs.length, D.sets.length); ok(segs.every(s => s.dur >= 3 && s.dur <= 12), '1 本 3〜12 秒');
eq(whos.length, 1 + D.sections.length + D.performers.length); eq(whos[0].id, 'all'); eq(whos[1].kind, 'sec'); eq(whos[whos.length - 1].kind, 'one');
ok(T.story.segments({sets: [{name: '1', start: 0, counts: 0, hold: 0}, {name: '2', start: 0, counts: 8, hold: 0, sub: true}], tempo: 120}).map(s => s.sub).join() === 'false,true', 'サブセットは細い帯');
const g = (dx, dy, dt, x) => T.story.classify({dx, dy, dt, x});
eq(g(0, 0, 90, 0.8), 'tapRight'); eq(g(2, 3, 90, 0.1), 'tapLeft'); eq(g(0, 0, 400, 0.5), 'hold');
eq(g(-90, 8, 200, 0.5), 'swipeLeft'); eq(g(90, -5, 200, 0.5), 'swipeRight'); eq(g(5, 130, 200, 0.5), 'swipeDown'); eq(g(0, -130, 200, 0.5), 'swipeUp');
eq(g(30, 30, 100, 0.5), null, '中途半端な動きは何もしない');
const S = T.story.create({segs, nWho: whos.length});
eq([S.i, S.p, S.who], [0, 0, 0]);
S.tick(1); ok(S.p > 0 && S.p < 1, 'tick で進む');
const dur0 = segs[0].dur; let evn = null; for (let i = 0; i < 400 && !evn; i++) evn = S.tick(dur0 / 4);
ok(evn && evn.ev === 'next' && S.i === 1 && S.p === 0, '時間が来たら次のセットへ');
eq(S.apply('tapRight').ev, 'next'); eq(S.i, 2);
eq(S.apply('tapLeft').ev, 'prev'); eq(S.i, 1);
S.hold(true); const before = S.p; S.tick(5); eq(S.p, before, '長押しの間は止まる'); S.hold(false); S.tick(0.5); ok(S.p > before, '離すと再開');
eq(S.apply('hold').ev, 'pause'); S.hold(false);
eq(S.apply('swipeLeft').ev, 'who'); eq([S.who, S.i], [1, 0], '左スワイプで次の相手（全体 → セクション）');
eq(S.apply('swipeRight').ev, 'who'); eq(S.who, 0);
eq(S.apply('swipeRight').ev, 'none', '最初の相手で右スワイプは何もしない');
eq(S.apply('swipeDown').ev, 'close'); ok(S.closed, '下スワイプで閉じる');
const S2 = T.story.create({segs, nWho: 2}); for (let i = 0; i < segs.length - 1; i++) S2.next();
eq(S2.next().ev, 'who', '最後のセットで右タップ = 次の相手の最初から'); eq([S2.who, S2.i], [1, 0]);
for (let i = 0; i < segs.length - 1; i++) S2.next(); eq(S2.next().ev, 'close', '最後の相手の最後で右タップ = 閉じる');
const S3 = T.story.create({segs, nWho: 1, i: segs.length - 1}); let e3 = null; for (let i = 0; i < 100 && !e3; i++) e3 = S3.tick(1);
eq(e3.ev, 'end'); ok(S3.ended && S3.p === 1, '最後まで行ったら止まる');
eq(S3.fill(0), 1); eq(S3.fill(segs.length - 1), 1); eq(T.story.create({segs, nWho: 1, i: 2}).fill(1), 1, '過ぎた帯は満タン');
ok(Math.abs(T.story.create({segs, nWho: 1, i: 1}).time() - segs[1].t0) < 1e-9, '時刻は帯の頭から');
eq(S.prev().ev, 'restart', '最初のセットで戻る = 頭から');

// ---- 練習ログ: 日ごとのまとめ・カレンダー ----
const d = (y, m, dd, h) => new Date(y, m - 1, dd, h || 10).getTime();
const E = [
  {t: d(2026, 11, 30, 18), kind: 'check', id: 'c3', set: '3', late: true}, {t: d(2026, 11, 30, 9), kind: 'msg', set: '2', w: '指導者'},
  {t: d(2026, 11, 29, 17), kind: 'rx', set: '2', w: '部員'}, {t: d(2026, 11, 28, 17), kind: 'check', id: 'c1', set: '1'}, {t: 0, kind: 'bad'},
];
const G = T.log.groupByDay(E);
eq(Object.keys(G).sort(), ['2026-11-28', '2026-11-29', '2026-11-30']); eq(G['2026-11-30'].map(e => e.kind), ['msg', 'check'], '日の中は古い順');
eq(T.log.dayKey(d(2026, 1, 5)), '2026-01-05'); eq(T.log.dayTitle('2026-11-30'), '11月30日（月）');
const counts = Object.fromEntries(Object.entries(G).map(([k, v]) => [k, v.length]));
const grid = T.log.monthGrid(2026, 10, counts, '2026-11-30');
eq(grid.length, 6); ok(grid.every(w => w.length === 7), '6 週 × 7 日'); const flat = grid.flat(); eq(flat.filter(c => c.inMonth).length, 30, '11 月は 30 日'); eq(flat.find(c => c.today).key, '2026-11-30'); eq(flat.find(c => c.key === '2026-11-30').n, 2);
eq(new Date(grid[0][0].key + 'T12:00:00').getDay(), 0, '日曜はじまり');
eq(T.log.shiftMonth(2026, 10, 2), {y: 2027, m: 0}); eq(T.log.shiftMonth(2026, 0, -1), {y: 2025, m: 11}); eq(T.log.monthLabel(2026, 10), '2026年11月');
eq(T.log.streak(Object.keys(G), '2026-11-30'), 3, '3 日連続'); eq(T.log.streak(['2026-11-29', '2026-11-28'], '2026-11-30'), 2, '今日まだなら昨日から数える'); eq(T.log.streak(['2026-11-20'], '2026-11-30'), 0);
eq(T.log.unread(E, d(2026, 11, 29, 0), '部員'), 1, '自分以外・見たあと・チェック以外'); eq(T.log.unread(E, d(2026, 11, 29, 0), '指導者'), 1, '指導者から見ると部員のリアクションが未読'); eq(T.log.unread(E, d(2026, 11, 29, 0), 'だれか'), 2); eq(T.log.unread(E, d(2026, 11, 29, 0), 'だれか', ['rx']), 1, '種類で絞れる'); eq(T.log.unread(E, d(2026, 11, 30, 23), '指導者'), 0);
eq(T.log.setsWorked(G['2026-11-30']), ['2', '3']);
const plan = T.log.summaryPlan(G['2026-11-30']);
eq(plan.scenes.map(s => s.type), ['intro', 'set', 'set', 'photo', 'outro']); ok(plan.total > 6 && plan.total < 40, '台本の長さ ' + plan.total); eq(plan.scenes[1].t0, plan.scenes[0].t1);
ok(plan.scenes.find(s => s.type === 'photo').late === true, '遅れた写真には印');
eq(T.log.summaryPlan([]).scenes.map(s => s.type), ['intro', 'outro']);

// ---- 練習チェック: カウントダウンと「遅れて投稿」 ----
eq(T.check.fmt(120), '2:00'); eq(T.check.fmt(59.2), '1:00'); eq(T.check.fmt(0), '0:00'); eq(T.check.fmt(-3), '0:00');
eq(T.check.remaining(0, 30000), 90); eq(T.check.remaining(0, 999999), 0);
eq(T.check.late(0, 119000), {late: false, over: 0}); eq(T.check.late(0, 125500), {late: true, over: 6});
ok(/遅れて投稿/.test(T.check.label({late: true, over: 65})) && !/遅れて/.test(T.check.label({late: false})));

// ---- 共有リンク ----
(async () => {
  const links = await RP.shareLinks(withNote, 'https://example.test/jinkei/');
  const book = T.share.link(links, 'book', {who: 'tp3'});
  ok(/\?performer=tp3/.test(book), '個人ドリルブック = 既存の ?performer=ID');
  const st = T.share.link(links, 'story', {set: '3'});
  ok(/#jk=/.test(st) && /&story=3$/.test(st), 'セットのストーリー = #…&story=セット');
  const mem = T.share.link(links, 'member', {who: 'tp3', set: '2'});
  ok(/\?performer=tp3#jk=.*&mode=story&story=2$/.test(mem), '部員用 = ストーリーで開く');
  const back = await RP.parseShare('?performer=tp3', mem.slice(mem.indexOf('#')));
  ok(back.who === 'tp3' && back.source && /set 2/.test(back.source), '共有データ(jk)は壊れず読める');
  eq(T.share.parse('?performer=tp3', mem.slice(mem.indexOf('#'))), {who: 'tp3', story: '2', mode: 'story'});
  eq(T.share.parse('?performer=tp3', '#jk=abc'), {who: 'tp3', story: null, mode: null}, '従来の QR リンクはストーリーにならない');
  eq(T.share.parse('', '#jk=abc&story=3'), {who: null, story: '3', mode: 'story'});
  eq(T.share.addFrag('https://x/', {a: 1}), 'https://x/#a=1'); eq(T.share.addFrag('https://x/#jk=z', {a: '日本'}), 'https://x/#jk=z&a=%E6%97%A5%E6%9C%AC');
  const pl = T.share.payload('題', '見てね', 'https://x/'); eq(pl.text, '見てね\nhttps://x/');
  ok(T.share.lineUrl('a b').startsWith('https://line.me/R/msg/text/?a%20b'));
  ok(T.QUICK.one.length === 6 && T.QUICK.set.length === 6, '長押しのクイック操作は 6 つ');
  console.log(`mobile_trend: ${n} 件 OK`);
})().catch(e => { console.error(e); process.exit(1); });
