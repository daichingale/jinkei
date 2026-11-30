#!/usr/bin/env node
// Cargo 不要。JavaScript エンジン入りのオフラインエディタを作る。2 通り:
//   build()                  単体の 1 つの HTML（ファイルを開くだけで動く）。機能の部品は gzip+base64 で入れ、使うときに DecompressionStream で展開する
//   build({pages: true, ...}) GitHub Pages 用: 起動に要る分だけ index.html に入れ、機能ごとの部品は m/*.js|css として別ファイル（{html, files} を返す）
// どちらも JS・CSS・アイコン(SVG) は圧縮する（tools/minify.js。tools/ で npm install すると esbuild を使う）。
// 部品の読み込みの仕組みは tools/jkmod.js（ランタイム）と、下の UNITS の表（端末ごとの読み込み方: 'ui' 起動に要る / 'idle' 画面が出たあと / 'dem' 使うとき / 0 読まない）。
// 使用例: node tools/build_browser_app.js jinkei-editor.html
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const mini = require('./minify.js');
const {previewScaffold} = require('./build_preview.js');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const js = s => JSON.stringify(s).replace(/</g, '\\u003c');
// 動きの計算（プレビュー・エディタ共通）。譜面の部品（楽譜フォント・五線・リール・MusicXML）は 'score' として別にして、初めて譜面を開くときに読む
const MOTION_CORE = ['motion.js', 'strike.js', 'audio.js'], MOTION_SCORE = ['bravura.js', 'staff.js', 'reel.js', 'musicxml.js'];

// Ascii85（4 バイト → 5 文字。base64 の 4/3 倍より小さい 5/4 倍）。'!'〜'u' の 85 文字。最後の端数は標準どおり（復号は web/shim.js の humanB64）
function a85(buf) {
  let out = ''; const n = buf.length;
  for (let i = 0; i < n; i += 4) {
    const k = Math.min(4, n - i); let v = 0;
    for (let j = 0; j < 4; j++) v = v * 256 + (j < k ? buf[i + j] : 0);
    const c = [0, 0, 0, 0, 0]; for (let j = 4; j >= 0; j--) { c[j] = v % 85; v = Math.floor(v / 85); }
    out += String.fromCharCode(...c.slice(0, k + 1).map(x => x + 33));
  }
  return out;
}
// アイコン（SVG）も圧縮してから入れる
function iconsCode() {
  const code = read('src/ui_icons.js');
  const m = code.match(/var ICONS = (\{[\s\S]*?\});\n/);
  if (!m) return code;
  const icons = JSON.parse(m[1]);
  for (const k of Object.keys(icons)) icons[k] = mini.svg(icons[k]);
  return code.replace(m[0], () => 'var ICONS = ' + JSON.stringify(icons) + ';\n');
}

// 部品の表。順番 = 元の <script> の読み込み順。d = PC・タブレット、m = スマホ（html.mp）での読み込み方
//   late: 後から読んでも、操作表（shortcuts.js）へ足すための関数の名前   need: 先に要る部品（使うとき）
function units() {
  const examples = (() => {
    const ex = fs.readdirSync(path.join(ROOT, 'examples')).filter(f => /\.jk$/.test(f)).sort();
    return 'window.JK_EXAMPLES=' + js(ex.map(f => ({file: f, src: read('examples/' + f)}))) + ';';
  })();
  const S = f => read('src/' + f);
  return [
    {n: 'icons', t: 'js', code: iconsCode(), d: 'ui', m: 'ui'},
    {n: 'examples', t: 'js', code: examples, d: 'dem', m: 'dem'},
    {n: 'score', t: 'js', code: MOTION_SCORE.map(f => S(f)).join('\n'), d: 'dem', m: 'dem'},
    {n: 'dt_core', t: 'js', code: S('drilltools.js'), d: 'ui', m: 'ui'},
    {n: 'qr', t: 'js', code: S('qr.js'), d: 'ui', m: 'ui'},
    {n: 'clinic', t: 'js', code: S('clinic.js'), d: 'ui', m: 'ui'},
    {n: 'reports', t: 'js', code: S('reports.js'), d: 'ui', m: 'ui'},
    {n: 'audio_sync', t: 'js', code: S('audio_sync.js'), d: 'idle', m: 'idle'},
    {n: 'mobile_css', t: 'css', id: 'mobile-css', code: S('mobile.css'), d: 0, m: 'ui'},
    {n: 'mobile_trend_css', t: 'css', id: 'mobile-trend-css', code: S('mobile_trend.css'), d: 0, m: 'ui'},
    {n: 'pcui_css', t: 'css', id: 'pcui-css', code: S('pcui.css'), d: 'ui', m: 'ui'},
    {n: 'pc_power_css', t: 'css', id: 'pcpower-css', code: S('pc_power.css'), d: 'ui', m: 0},
    {n: 'ux', t: 'js', code: S('ux.js'), d: 'ui', m: 'ui'},
    {n: 'pyware_ui', t: 'js', code: S('pyware_ui.js'), d: 'idle', m: 'idle', late: ['jkPwActions']},
    {n: 'dt_ui', t: 'js', code: S('drilltools_ui.js'), d: 'ui', m: 'ui', late: ['jkDtActions'], need: ['dt_core']},
    {n: 'floor_ed', t: 'js', code: S('floor_ed.js'), d: 'idle', m: 'idle', late: ['jkFlActions'], need: ['dt_core']},
    {n: 'pc_power_core', t: 'js', code: S('pc_power_core.js'), d: 'ui', m: 0},
    {n: 'pc_power', t: 'js', code: S('pc_power.js'), d: 'ui', m: 0, late: ['jkPcActions'], need: ['pc_power_core']},
    {n: 'parade', t: 'js', code: S('parade.js'), d: 'dem', m: 'dem'},
    {n: 'parade_ui', t: 'js', code: S('parade_ui.js'), d: 'dem', m: 'dem', need: ['parade']},
    {n: 'shortcuts', t: 'js', code: S('shortcuts.js'), d: 'ui', m: 'ui'},
    {n: 'cmd_core', t: 'js', code: S('cmd_core.js'), d: 'idle', m: 'idle'},
    {n: 'cmd_ui', t: 'js', code: S('cmd_ui.js'), d: 'idle', m: 'idle', need: ['cmd_core']},
    {n: 'mobile', t: 'js', code: S('mobile.js'), d: 0, m: 'ui'},
    {n: 'mobile_trend_core', t: 'js', code: S('mobile_trend_core.js'), d: 0, m: 'ui'},
    {n: 'mobile_trend', t: 'js', code: S('mobile_trend.js'), d: 0, m: 'ui'},
    {n: 'pcui', t: 'js', code: S('pcui.js'), d: 'ui', m: 'ui'},
    {n: 'cmd_model', t: 'txt', ext: 'json', code: S('cmd_model.json').trim(), d: 'dem', m: 'dem', raw: true},
  ];
}

// 差し込み位置（<script> 1 つぶん）を、表の部品として取り出して消す
function cutBlock(html, token) {
  const i = html.indexOf(token); if (i < 0) throw new Error(token + ' が見つかりません');
  const a = html.lastIndexOf('<script', i), b = html.indexOf('</script>', i) + 9;
  return [html.slice(0, a), html.slice(b), a];
}

function build(opts) {
  opts = opts || {};
  const pages = !!opts.pages;
  const UN = units();
  const motion = MOTION_CORE.map(f => read('src/' + f)).join('\n');
  const min = (c, name) => mini.js(c, {name});
  // ---- 骨組み（起動に要るもの）----
  let html = read('src/editor.html');
  // 部品として別にするものの <script> を消す（位置を覚えておく: 最初の ux の位置に起動の呼び出しを入れる）
  const drop = ['__UI_ICONS__', '__EXAMPLES__', '__DT__', '__QR__', '__PW_UI__', '__DT_UI__', '__FLOOR_ED__', '__PC_POWER_CORE__', '__PC_POWER__', '__SC__', '__MOBILE__', '__MOBILE_TREND_CORE__', '__MOBILE_TREND__', '__PCUI__'];
  let bootAt = null;
  html = html.replace('__UX__', '__UX_BOOT__');
  for (const t of ['__UX_BOOT__'].concat(drop)) {
    const [h1, h2, at] = cutBlock(html, t);
    html = h1 + (t === '__UX_BOOT__' ? '<script>jkMod.boot();</script>' : '') + h2;
  }
  // 単体 HTML: 核のスクリプトも部品（gzip）にして、先頭で順に実行する（Pages は起動を早くするためインラインのまま）
  const coreUnits = [];
  if (!pages) {
    const cut = (token, n, code) => { const [h1, h2] = cutBlock(html, token); html = h1 + h2; coreUnits.push({n, t: 'js', code, d: 'ui', m: 'ui', core: true}); };
    cut('__UX_CORE__', 'ux_core', read('src/ux_core.js'));
    cut('__SC_CORE__', 'sc_core', read('src/shortcuts_core.js'));
    cut('<script>__FIELD2D__</script>', 'field2d', read('src/field2d.js'));
    cut('__PRINTER__', 'printer', read('src/printer.js'));
    cut('<script>__MOTION__</script>', 'motion', motion);
    const mk = "<script>\n'use strict';", a = html.indexOf(mk), b = html.indexOf('</script>', a);
    if (a < 0) throw new Error('エディタのスクリプト挿入位置が見つかりません');
    const mainCode = html.slice(a + 8, b);
    html = html.slice(0, a) + html.slice(b + 9);
    coreUnits.push({n: 'engine', t: 'js', code: read('web/engine.js'), d: 'ui', m: 'ui', core: true});
    coreUnits.push({n: 'project', t: 'js', code: read('web/project.js'), d: 'ui', m: 'ui', core: true});
    coreUnits.push({n: 'shim', t: 'js', code: read('web/shim.js').replace('__JK_TEMPLATE_SHOW__', () => js(read('src/server.rs').match(/pub const TEMPLATE_SHOW: &str = r##"([\s\S]*?)"##;/)[1])), d: 'ui', m: 'ui', core: true});
    coreUnits.push({n: 'main', t: 'js', code: mainCode, d: 'ui', m: 'ui', core: true});
  }
  // CSS の差し込み（スマホ・PC・便利機能の分は部品の css として別にする）
  html = html.replace(/<style id="(mobile-css|mobile-trend-css|pcui-css|pcpower-css)">[\s\S]*?<\/style>\n?/g, '');
  const repl = {
    '__UX_CSS__': read('src/ux.css'), '__HEAD_LINKS__': opts.headLinks || '', '__BOOT__': read('src/boot.html'),
  };
  if (pages) {
    html = html.replace('<script>__FIELD2D__</script>', () => '<script id="jk-src-field2d">__FIELD2D__</script>').replace('<script>__MOTION__</script>', () => '<script id="jk-src-motion">__MOTION__</script>');
    repl.__FIELD2D__ = read('src/field2d.js'); repl.__MOTION__ = motion;
    repl.__UX_CORE__ = read('src/ux_core.js'); repl.__SC_CORE__ = read('src/shortcuts_core.js'); repl.__PRINTER__ = read('src/printer.js');
  }
  for (const [k, v] of Object.entries(repl)) html = html.replaceAll(k, () => v);
  const left = (html.match(/__[A-Z][A-Z0-9_]{2,}__/g) || []).filter(x => !/^__JK_|^__UX_CSS_BEGIN__$/.test(x));
  if (left.length) throw new Error('置換されていない差し込み位置: ' + [...new Set(left)].join(', '));
  // ---- エンジン・プロジェクト・shim（main スクリプトの直前）----
  const shim = read('web/shim.js').replace('__JK_TEMPLATE_SHOW__', () => js(read('src/server.rs').match(/pub const TEMPLATE_SHOW: &str = r##"([\s\S]*?)"##;/)[1]));
  const marker = "<script>\n'use strict';";
  if (pages && !html.includes(marker)) throw new Error('エディタのスクリプト挿入位置が見つかりません');
  if (pages) html = html.replace(marker, () => `<script id="jk-engine">${read('web/engine.js')}</script>\n<script>${read('web/project.js')}</script>\n<script>${shim}</script>\n${marker}`);
  // ---- 圧縮（インラインの <script>・<style>）----
  html = html.replace(/<script(?![^>]*\btype=)([^>]*)>([\s\S]*?)<\/script>/g, (m, a, c) => '<script' + a + '>' + min(c, 'inline.js') + '</script>');
  html = html.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (m, a, c) => '<style' + a + '>' + mini.css(c) + '</style>');
  // ---- 部品 ----
  const files = {}, REG = {};
  const outs = [];
  coreUnits.concat(UN).forEach((u, i) => {
    const code = u.t === 'js' ? min(u.code, u.n) : u.t === 'css' ? mini.css(u.code) : u.code;
    outs.push({u, buf: Buffer.from(code, 'utf8')});
  });
  // プレビューのひな形と、単体のときだけ要る 3D の部品（preview の中身は実行時に組み立てる）
  const scaffold = previewScaffold({pages});
  outs.push({u: {n: 'preview', t: 'txt', ext: 'html', d: 'dem', m: 'dem'}, buf: Buffer.from(scaffold, 'utf8')});
  if (!pages) {
    outs.push({u: {n: 'three', t: 'txt', ext: 'js', d: 'dem', m: 'dem'}, buf: fs.readFileSync(path.join(ROOT, 'vendor/three.min.js'))});
    outs.push({u: {n: 'view3d', t: 'txt', ext: 'js', d: 'dem', m: 'dem'}, buf: Buffer.from(min(read('src/view3d.js'), 'view3d'), 'utf8')});
  }
  let zels = '';
  outs.forEach(({u, buf}, i) => {
    const r = {t: u.t, o: i, d: u.d, m: u.m};
    if (u.late) r.late = u.late; if (u.need) r.need = u.need; if (u.id) r.i = u.id;
    if (pages) {
      const h = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
      const ext = u.ext || (u.t === 'css' ? 'css' : 'js');
      const f = `m/${u.n}.${h}.${ext}`; files[f] = buf; r.u = f;
    } else {
      const z = zlib.gzipSync(buf, {level: 9}).toString('base64');
      r.z = 'z-' + u.n; zels += `<script type="application/octet-stream" id="z-${u.n}">${z}</script>\n`;
    }
    REG[u.n] = r;
  });
  // 単体: 人体データ（gzip のまま base64）。プレビューを作るときに差し込む
  if (!pages) {
    const h85 = a85(fs.readFileSync(path.join(ROOT, 'assets/human2.bin.gz')));
    if (/<\/script|<!--/i.test(h85)) throw new Error('人体データの Ascii85 に </script が入っています');
    zels += `<script type="text/plain" id="jk-human" data-enc="a85">${h85}</script>\n`;
  }
  const runtime = mini.js(read('tools/jkmod.js').replace(/^\/\/.*\n/gm, ''), {name: 'jkmod'});
  const stub = mini.js("window.jkOpenParade=function s(){return jkMod.use(['parade','parade_ui']).then(function(){if(window.jkOpenParade!==s)return window.jkOpenParade();});};");
  const head = `<script>window.JK_MOD=${JSON.stringify(REG)};</script><script>${runtime}</script><script>${stub}</script>`;
  const firstScript = html.indexOf('<script>');
  const headEnd = html.indexOf('</script>', firstScript) + 9;
  html = html.slice(0, headEnd) + head + html.slice(headEnd);
  // 単体: 部品のデータは起動の呼び出し（jkMod.boot）より前に置く
  if (!pages) html = html.replace('<script>jkMod.boot();</script>', () => zels + '<script>jkMod.boot();</script>');
  return pages ? {html, files} : html;
}
module.exports = {build, units};
if (require.main === module) {
  const out = process.argv[2];
  if (!out) { console.error('使い方: node tools/build_browser_app.js 出力.html'); process.exit(2); }
  const html = build();
  fs.writeFileSync(out, html);
  console.log(path.resolve(out), `(${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MiB)`);
}
