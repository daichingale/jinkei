#!/usr/bin/env node
// スマホ対応のテスト（ブラウザ不要の部分）。
// 使い方: node tests/mobile.js            ビルド物・CSS・Pages 一式の検査
//         node tests/mobile.js --e2e URL  さらに実機相当の通し検証（Playwright + Chromium が必要）を実行する
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0;
const ok = (c, m) => { assert(c, m); n++; };

// 1) 単体 HTML のビルド: プレースホルダが残らず、スマホ用の部品が入っている
const {build} = require('../tools/build_browser_app.js');
const one = build();
const PH = /__(MOBILE_CSS|MOBILE_TREND_CSS|MOBILE_TREND_CORE|MOBILE_TREND|MOBILE|BOOT|HEAD_LINKS|UX_CSS|UI_ICONS|EXAMPLES|UX_CORE|FIELD2D|PRINTER|MOTION|SC_CORE|UX|SC)__/;
ok(!PH.test(one), '置換されていないプレースホルダがある: ' + (one.match(PH) || [''])[0]);
ok(/viewport-fit=cover/.test(one), 'viewport-fit=cover');
ok(/id="jkboot"/.test(one) && /window\.jkBoot/.test(one), '読み込み画面');
ok(/classList\.toggle\(['"]mp['"]/.test(one), 'html.mp の早期判定');
const mb = (one.length / 1048576);
ok(mb > 1.5 && mb < 3, `単体 HTML の大きさ ${mb.toFixed(2)} MiB（3 MiB 以下のはず。JS・CSS は圧縮、機能の部品と人体データは gzip / Ascii85 で入れて、使うときに展開する）`);
ok(!/<script id="jk-engine"/.test(one) && /id="z-main"/.test(one) && /id="z-engine"/.test(one), '単体 HTML は核のスクリプトも gzip で入れる');
ok(!/src="assets\//.test(one), '単体 HTML は外部ファイルを読まない');

// 2) スマホ用 CSS は .mp の下だけ（デスクトップ・タブレットの見た目を変えない）
const stripC = t => t.replace(/\/\*[\s\S]*?\*\//g, '');
const css = stripC(rd('src/mobile.css'));
function outsideRules(text, allow) {   // .mp の外（許す接頭辞に当たらない）の規則を集める
  const bad = [];
  (function scan(t) {
    let i = 0;
    while (i < t.length) {
      const o = t.indexOf('{', i); if (o < 0) break;
      const head = t.slice(i, o).trim();
      let d = 1, j = o + 1; while (j < t.length && d) { if (t[j] === '{') d++; else if (t[j] === '}') d--; j++; }
      const body = t.slice(o + 1, j - 1);
      if (/^@media|^@supports/.test(head)) scan(body);
      else if (!/^@/.test(head)) for (const sel of head.split(',').map(x => x.trim()).filter(Boolean)) if (!allow.test(sel)) bad.push(sel);
      i = j;
    }
  })(text);
  return bad;
}
const bad = outsideRules(css, /^(html\.mp|\.mp|#mb|#zpct|#jkboot)/);
// 流行りのアプリっぽい操作の CSS（mobile_trend.css）: 自分の部品（#mt… / .mt… / .flyrx / .popmark）か html.mp の下だけ
const badTrend = outsideRules(stripC(rd('src/mobile_trend.css')), /^(html\.mp|\.mp|#mt|\.mt|\.flyrx|\.popmark)/);
ok(badTrend.length === 0, 'mobile_trend.css に自分の部品の外の規則がある: ' + badTrend.slice(0, 4).join(' | '));
ok(bad.length === 0, 'mobile.css に .mp の外の規則がある: ' + bad.slice(0, 4).join(' | '));
ok(/\.mp[^{]*input[^{]*\{[^}]*font-size:\s*16px/.test(css) || /font-size:\s*16px\s*!important/.test(css), '入力欄は 16px 以上（iOS のズーム防止）');
ok(/safe-area-inset-bottom/.test(css) && /safe-area-inset-top/.test(css), 'セーフエリア');
ok(!/:hover\b[^{]*\{[^}]*display\s*:\s*(block|flex)/.test(css), 'ホバー頼みの表示がない');

// 2b) 親指で届く操作・ルーペ・キーボード・性能まわりの部品が入っている（働きは tests/mobile_e2e.py で実機相当に確かめる）
const mjs = rd('src/mobile.js'), uxjs = rd('src/ux.js'), ed = rd('src/editor.html'), f2d = rd('src/field2d.js');
ok(/id = 'mbdock'/.test(mjs) && /mbt-more/.test(mjs) && /mbt-ai/.test(mjs) && /jk_mb_recent/.test(mjs), '下のドック（よく使うツール・その他・AI）と最近のツールの記憶');
ok(/CATS = \[\s*\['描く'/.test(mjs) && /'選ぶ'/.test(mjs) && /'動かす'/.test(mjs) && /'まとめる'/.test(mjs), 'ツール一覧は 描く／選ぶ／動かす／まとめる');
ok(/mbloupe/.test(mjs) && /jk-dragstep/.test(mjs) && /navigator\.vibrate/.test(mjs), 'ルーペと吸着の触感');
ok(/visualViewport/.test(mjs) && /--kb/.test(mjs) && /jkKeyboard/.test(mjs), 'キーボード（visualViewport）');
ok(/touch-action:manipulation/.test(css) && /overscroll-behavior:none/.test(css) && /interactive-widget=resizes-content/.test(ed) && /name="theme-color"/.test(ed), 'PWA: ダブルタップ拡大・引っ張って更新・theme-color');
ok(/#mbdock \.dk\{[^}]*min-width:44px/.test(css) && /height:46px/.test(css), 'ドックのボタンは 44px 以上');
ok(/liveStart/.test(uxjs) && /requestAnimationFrame/.test(uxjs) && /xformView/.test(uxjs), 'ピンチ・パンは rAF と transform（毎コマ viewBox を書き換えない）');
ok(/MOBILE_LITE/.test(ed) && /dragStep/.test(ed) && /toFieldFast/.test(ed), 'ドラッグは rAF にまとめ、行列を使い回す');
ok(/redraw\(fast\)/.test(f2d) || /function redraw\(fast\)/.test(f2d), '格子の描き直しは拡大・移動のとき測り直さない');
ok(fs.existsSync(path.join(ROOT, 'tests/mobile_perf.py')) && fs.existsSync(path.join(ROOT, 'tests/mobile_audit.py')), 'fps・監査のスクリプト');

// 3) 画面ごとのスクリプトが読み込める（構文）
for (const f of ['src/mobile.js', 'src/view3d.js', 'src/audio.js', 'web/shim.js']) {
  const code = rd(f).replace('__JK_TEMPLATE_SHOW__', '""');
  try { new Function(code); n++; } catch (e) { assert.fail(`${f}: ${e.message}`); }
}
ok(/jkAudio|unlock\(\)/.test(rd('src/audio.js')) && /unlock\(\) \{/.test(rd('src/audio.js')), 'jkAudio.unlock');
ok(/PHONE/.test(rd('src/view3d.js')) && /JK_HUMAN_BIN/.test(rd('src/view3d.js')), '3D のスマホ向け設定と別ファイルの人体データ');

// 4) Pages 一式
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jk-pages-'));
const r = spawnSync('node', [path.join(ROOT, 'tools/build_pages.js'), tmp], {encoding: 'utf8'});
assert.equal(r.status, 0, 'build_pages.js が失敗: ' + r.stderr);
const f = x => path.join(tmp, x);
for (const x of ['index.html', 'sw.js', 'manifest.webmanifest', 'assets/three.min.js', 'assets/view3d.js', 'assets/human2.bin.gz', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'snare-preview.html', '.nojekyll']) ok(fs.existsSync(f(x)), x + ' がない');
const png = x => { const b = fs.readFileSync(f(x)); assert.equal(b.slice(1, 4).toString(), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
assert.deepEqual(png('icons/icon-192.png'), [192, 192]); assert.deepEqual(png('icons/icon-512.png'), [512, 512]); n += 2;
const man = JSON.parse(fs.readFileSync(f('manifest.webmanifest'), 'utf8'));
ok(man.display === 'standalone' && man.icons.some(i => i.sizes === '512x512') && man.icons.some(i => i.sizes === '192x192'), 'manifest');
const sw = fs.readFileSync(f('sw.js'), 'utf8');
const files = JSON.parse(sw.match(/const FILES = (\[.*\]);/)[1]);
for (const x of files) ok(x === './' || fs.existsSync(f(x)), 'sw.js のキャッシュ一覧にある ' + x + ' がない');
ok(files.includes('index.html') && !files.some(x => /^assets\//.test(x)), 'sw.js は起動に要る分だけ先に取り込む（3D の部品は初回利用時）');
const lazy = JSON.parse(sw.match(/const LAZY = (\[.*\]);/)[1]);
ok(lazy.includes('assets/human2.bin.gz') && lazy.includes('assets/three.min.js') && lazy.every(x => fs.existsSync(f(x))), 'sw.js が3D の部品を実行時にキャッシュする');
const idx = fs.readFileSync(f('index.html'), 'utf8');
ok(/rel="manifest"/.test(idx) && /serviceWorker/.test(idx), 'index.html が manifest と SW を使う');
const pv = fs.readdirSync(f('m')).find(x => /^preview\./.test(x));
ok(!/<script type="text\/plain" id="jk-three"/.test(idx) && pv && /jkLoad3d/.test(fs.readFileSync(f('m/' + pv), 'utf8')), '3D の部品は初めて開くときに別ファイルから読む（ひな形も m/ に分けてある）');
ok(idx.length / 1048576 < 0.6, `Pages の index.html は核だけ（${(idx.length / 1048576).toFixed(2)} MiB）`);
ok(!idx.includes('JKH1') && !/window\.JK_HUMAN="/.test(idx), '人体データを index.html に埋め込まない');
// 機能の部品（m/）: 端末ごとの読み込み方（PC 専用はスマホで 'ui' に入れない・スマホ専用は PC で読まない・重い部品は使うときまで）
const REG = JSON.parse(idx.match(/window\.JK_MOD=(\{.*?\});<\/script>/)[1]);
for (const [name, r] of Object.entries(REG)) ok(fs.existsSync(f(r.u)), 'm/ の部品がある: ' + name);
ok(['pc_power', 'pc_power_core', 'pc_power_css'].every(n => REG[n].m === 0 && REG[n].d === 'ui'), 'PC 専用の部品（pc_power: スマホでは何もしない）はスマホで読まない');
ok(['mobile', 'mobile_trend', 'mobile_trend_core', 'mobile_css', 'mobile_trend_css'].every(n => REG[n].d === 0 && REG[n].m === 'ui'), 'スマホ専用の部品（mobile・mobile_trend）は PC で読まない');
ok(['cmd_model', 'parade', 'parade_ui', 'examples', 'score', 'preview'].every(n => REG[n].d === 'dem' && REG[n].m === 'dem'), '日本語の指示のモデル・パレード・サンプル・譜面・プレビューのひな形は使うときに読む');
ok(!Object.values(REG).some(r => r.d === 'ui' && r.u && /cmd_model/.test(r.u)), 'モデルは起動に入れない');
// gzip が展開でき、人体データとして正しい
const bin = require('zlib').gunzipSync(fs.readFileSync(f('assets/human2.bin.gz')));
ok(bin.slice(0, 4).toString() === 'JKH1' && bin.equals(fs.readFileSync(path.join(ROOT, 'assets/human2.bin'))), 'human2.bin.gz が元と一致');
// 内容が同じなら SW のバージョンも同じ、違えば変わる
const ver = s => s.match(/const CACHE = '([^']+)'/)[1];
const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'jk-pages-'));
spawnSync('node', [path.join(ROOT, 'tools/build_pages.js'), tmp2], {encoding: 'utf8'});
ok(ver(sw) === ver(fs.readFileSync(path.join(tmp2, 'sw.js'), 'utf8')), 'SW のバージョンが再現できる');
// プレビューのひな形（Pages 版）: base と別ファイルの読み込み
const snare = fs.readFileSync(f('snare-preview.html'), 'utf8');
ok(/<base href="\.\/">/.test(snare) && /assets\/view3d\.js/.test(snare) && !snare.includes('JKH1'), 'snare-preview.html は別ファイルの 3D 部品を使う');
fs.rmSync(tmp, {recursive: true, force: true}); fs.rmSync(tmp2, {recursive: true, force: true});
console.log(`mobile: ${n} checks ok`);

const i = process.argv.indexOf('--e2e');
if (i > 0) {
  const e = spawnSync('python3', [path.join(__dirname, 'mobile_e2e.py'), process.argv[i + 1] || 'file://' + path.join(ROOT, 'docs/index.html'), '/tmp/mb'], {stdio: 'inherit'});
  process.exit(e.status || 0);
}
