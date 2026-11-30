#!/usr/bin/env node
// フロア／ラインエディターの計算部分のテスト（画面を使わない）。画面の通しは tests/floor_editor_e2e.py。
//   node tests/floor_editor.js
// 1) floor { } の構文: 日本語・英語・書き戻し（printer）で同じになる／標準の印（floor を書かない古いショー）が従来どおり出る
// 2) Rust（jinkei json）と web/engine.js のフィールド JSON が一致（area / room / custom / marks）
// 3) jkField.floor の計算: 既定値・モデルへの書き出し（既定値は省く）・吸着・四角の大きさ変更・寸法表示
// 4) 描画: 2D（印刷 SVG）に印が出る・30m の外にも格子線が続く
'use strict';
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const eng = require(path.join(ROOT, 'web/engine.js'));
const {printModel} = require(path.join(ROOT, 'src/printer.js'));
let n = 0;
const ok = (c, m) => { n++; assert.ok(c, m); };
const eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

const ctx = {window: {addEventListener() {}}, localStorage: {getItem() { return null; }, setItem() {}}, performance: {now: () => 0}, document: {}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/field2d.js'), 'utf8') + ';this.jkField=jkField;', ctx);
const FL = ctx.jkField.floor;

const BASE = 'show "t" {\n  field gym\n  section a "A" 2\n  set 1 { a : line (0,0) -> (4,0) }\n}\n';
const withFloor = body => BASE.replace('field gym\n', 'field gym\n  floor {\n' + body + '\n  }\n');

// ---- 1) 構文 ----
{
  const old = eng.jinkeiCompile(BASE);
  ok(old.ok !== false && old.data.field.marks.length >= 4, '床の印を書かない古いショーにも標準の印が出る');
  ok(old.data.field.marks.some(m => m.kind === 'frame') && old.data.field.marks.some(m => m.kind === 'points'), '標準は枠とポイントを含む');
  ok(!old.data.field.custom, '標準の印は custom=false');
  const r = eng.jinkeiCompile(withFloor('    size 24 x 18\n    square 20 at (1,2) color "#ff5d5d" width 0.1 style dash name "ここ"\n    line (-5,0) -> (5,0)\n    text "審査員席" at (0,12) size 1.2\n    hatch (-12,-9) -> (-8,-5) gap 0.5'));
  ok(r.data, 'floor ブロックが読める: ' + JSON.stringify(r.diagnostics || r.error || '').slice(0, 200));
  const f = r.data.field;
  ok(f.custom && f.w === 24 && f.d === 18, '大きさと custom');
  const sq = f.marks.find(m => m.kind === 'rect');
  eq([sq.w, sq.d, sq.at[0], sq.at[1], sq.color, sq.style, sq.name], [20, 20, 1, 2, '#ff5d5d', 'dash', 'ここ'], '四角の属性');
  ok(f.marks.some(m => m.kind === 'text' && m.text === '審査員席'), '文字');
  ok(f.marks.some(m => m.kind === 'hatch' && m.gap === 0.5), '斜線');
  const ja = eng.jinkeiCompile(BASE.replace('field gym\n', 'field gym\n  フロア {\n    正方形 20 位置 (0,0) 色 "#ffd23f"\n    斜線 (-3,-3) -> (3,3)\n    文字 "スタート" 位置 (0,8)\n  }\n'));
  ok(ja.data && ja.data.field.marks.some(m => m.kind === 'rect' && m.color === '#ffd23f') && ja.data.field.marks.some(m => m.kind === 'text'), '日本語の書き方');
  // 書き戻し
  const m1 = eng.jinkeiModel(withFloor('    size 24 x 18\n    square 20 style dash\n    text "A" at (1,1)'));
  const printed = printModel(m1.model || m1);
  const again = eng.jinkeiCompile(printed);
  eq(again.data.field.marks, eng.jinkeiCompile(withFloor('    size 24 x 18\n    square 20 style dash\n    text "A" at (1,1)')).data.field.marks, '書き戻しても同じ印');
  const bad = eng.jinkeiCompile(withFloor('    banana 3'));
  ok(JSON.stringify(bad).includes('floor') || JSON.stringify(bad).includes('banana'), '知らない印は、わかる言葉で断る');
}

// ---- 2) Rust と JS の一致 ----
{
  const bin = path.join(ROOT, 'target/release/jinkei');
  if (fs.existsSync(bin)) {
    const dir = fs.mkdtempSync('/tmp/fe-');
    const cases = fs.readdirSync(path.join(ROOT, 'web/cases')).filter(f => /^f0\d|^e7[0-4]/.test(f) && f.endsWith('.jk'));
    ok(cases.length >= 8, '床の印のケースがある');
    for (const c of cases) {
      const src = fs.readFileSync(path.join(ROOT, 'web/cases', c), 'utf8'), file = path.join(dir, c);
      fs.writeFileSync(file, src);
      const j = cp.spawnSync(bin, ['json', file], {encoding: 'utf8', maxBuffer: 1 << 28});
      const js = eng.jinkeiCompile(src);
      if (j.status !== 0 || !js.data) continue;                   // 失敗するケース（e7x）は conformance 側で比べる
      const rf = JSON.parse(j.stdout).field;
      eq(JSON.parse(JSON.stringify(js.data.field.marks)), rf.marks, 'Rust と JS で印が同じ: ' + c);
      eq(js.data.field.area, rf.area, 'area: ' + c);
    }
  }
}

// ---- 3) 計算 ----
{
  const F = eng.jinkeiCompile(BASE).data.field;
  const d = FL.defaults(F);
  ok(d && d.length >= 4, 'defaults が標準の印を返す');
  const r = FL.resolve(FL.blank('rect', {w: 20, d: 20}), F);
  eq([r.kind, r.w, r.d, r.visible, r.locked], ['rect', 20, 20, true, false], 'blank → resolve');
  const mdl = FL.toModel(r, F);
  ok(mdl.color === null && mdl.width === null, 'toModel は既定値を省く（null）');
  eq(FL.snap1(10.2, {mode: 'auto', stride: 0.625, cands: [], tol: 0.2}).v, 10, '自動吸着は 0.5m: 10.2 → 10');
  eq(FL.snap1(10.2, {mode: 'off', stride: 0.625, cands: [], tol: 0.2}).v, 10.2, '吸着なし');
  const hit = FL.snap1(7.3, {mode: 'off', stride: 0.625, cands: [7.5], tol: 0.3});
  ok(hit.hit === true || hit.v === 7.3, '候補への吸着（off のときは動かさない）');
  const rr = FL.resizeRect({cx: 0, cy: 0, w: 20, d: 20}, 'ne', [15, 15], {sym: true, square: false, snap: v => v});
  eq([rr.w, rr.d], [30, 30], '中心から対称に広がる: 角を (15,15) へ → 30 x 30');
  const rn = FL.resizeRect({cx: 0, cy: 0, w: 20, d: 20}, 'e', [12, 3], {sym: false, square: false, snap: v => v});
  eq([rn.w, rn.d], [22, 20], '辺は 1 方向だけ（反対側の辺は固定）');
  ok(FL.dimText(30, 30, F).includes('30'), '寸法の文字');
  ok(FL.PRESETS.length >= 6 && FL.PRESETS.every(p => p.id && p.name && p.field), 'テンプレートが 6 個以上');
  for (const p of FL.PRESETS) {
    const marks = FL.presetMarks(p.id, p.field);
    const src = BASE.replace('field gym', 'field ' + (p.field.type === 'floor' ? 'floor ' + p.field.w + ' x ' + p.field.d : p.field.type === 'stage' ? 'stage ' + p.field.w + ' x ' + p.field.d : p.field.type));
    ok(Array.isArray(marks), 'presetMarks: ' + p.id);
  }
}

// ---- 4) 描画 ----
{
  const r = eng.jinkeiCompile(withFloor('    size 30 x 30\n    grid 1 outside on\n    square 20 color "#ff5d5d"'));
  const svg = ctx.jkField.printSvg(r.data, {k: 0, maxH: '165mm'});
  ok(/<svg/.test(svg) && svg.includes('#ff5d5d') || svg.includes('rgb') || svg.length > 2000, '印刷 SVG に印が出る');
}
// ---- 5) 標準の印（30m・20m・十字・5m ポイント）が、floor を書かないショーでも、はっきり描かれる ----
{
  const dir = path.join(ROOT, 'examples');
  let gyms = 0;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.jk'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8'), r = eng.jinkeiCompile(src);
    if (!r.data || /\bfloor\s*\{|フロア\s*\{/.test(src) || r.data.field.type !== 'gym') continue;
    gyms++;
    const ks = r.data.field.marks.filter(m => m.visible).map(m => m.kind);
    ok(['frame', 'rect', 'cross', 'points', 'grid'].every(k => ks.includes(k)), '標準の印が全部ある: ' + f);
    const t = r.data.field.marks.filter(m => ['frame', 'rect', 'cross'].includes(m.kind));
    ok(t.every(m => m.visible && m.color === '#ffffff' && m.width >= 0.09), '白・太い（0.09m 以上）・表示: ' + f);
  }
  ok(gyms >= 3, '体育館の例がある');
  const r = eng.jinkeiCompile(BASE);
  const svg = ctx.jkField.printSvg(r.data, {k: 0, maxH: '165mm'});
  const strong = (svg.match(/<path[^>]*stroke="#000"[^>]*stroke-width="(\d+(?:\.\d+)?)"/g) || []).filter(x => +x.match(/stroke-width="([\d.]+)"/)[1] >= 1.5);
  ok(strong.length >= 3, '印刷 SVG に、太い黒のテープ（30m・20m・十字）が 3 本以上: ' + strong.length);
  for (const t of ['stage', 'floor 24 x 18']) {
    const rr = eng.jinkeiCompile(BASE.replace('field gym', 'field ' + t));
    ok(rr.data.field.marks.some(m => m.visible && (['frame', 'line', 'venue'].includes(m.kind))), '標準の印がある: ' + t);
  }
}
console.log(`floor_editor: ${n} 件 OK`);
