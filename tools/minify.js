// 圧縮（JS / CSS / SVG）。依存なしで動く。tools/ で `npm install` してあれば esbuild を使い（より小さくなる）、
// 無ければ下の簡易版（コメント・行頭の空白・空行を落とすだけ。文字列や正規表現の中は触らない）に落ちる。
// どちらでも動作は変えない（トップレベルの名前は変えない・'use strict' はそのまま）。
'use strict';
let esb = null;
try { esb = require('./node_modules/esbuild'); } catch (e) { /* 無ければ簡易版 */ }

// ---- 簡易版 JS: 行単位。行頭が // のコメント行と空行を落とし、行頭の空白を詰める。ブロックコメントは行頭から始まり行末で閉じるものだけ ----
function lite(code) {
  const out = []; let inBlock = false, inTpl = false;
  for (const raw of code.split('\n')) {
    if (inTpl) { out.push(raw); if ((raw.match(/(?<!\\)`/g) || []).length % 2) inTpl = false; continue; }
    if (inBlock) { if (raw.includes('*/')) inBlock = false; continue; }
    const t = raw.trim();
    if (!t || t.startsWith('//')) continue;
    if (t.startsWith('/*') && !t.startsWith('/*!')) { if (!t.includes('*/')) inBlock = true; else if (!/\*\/\s*\S/.test(t)) continue; else out.push(t); continue; }
    out.push(t);
    if ((t.match(/(?<!\\)`/g) || []).length % 2) inTpl = true;
  }
  return out.join('\n');
}
function js(code, opt) {
  opt = opt || {};
  if (process.env.JK_NO_MINIFY) return code;
  if (!esb) return lite(code);
  const r = esb.transformSync(code, {minify: true, legalComments: 'none', charset: 'utf8', target: 'es2022', sourcemap: opt.map ? 'external' : false, sourcefile: opt.name || 'chunk.js'});
  if (opt.map && opt.onMap) opt.onMap(r.map);
  return r.code.replace(/\n$/, '');
}
function css(code) {
  if (process.env.JK_NO_MINIFY || process.env.JK_NO_MINIFY_CSS) return code;
  if (esb) return esb.transformSync(code, {loader: 'css', minify: true, legalComments: 'none', charset: 'utf8'}).code.replace(/\n$/, '');
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n').replace(/\s*([{};,>])\s*/g, '$1').replace(/;}/g, '}').trim();
}
// SVG（アイコン）: コメント・タグの間の空白・余計な桁を落とす。見た目は変えない（小数は 2 桁まで）
function svg(s) {
  return s.replace(/<!--[\s\S]*?-->/g, '').replace(/<\?xml[\s\S]*?\?>/g, '').replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').replace(/\s+\/>/g, '/>')
    .replace(/(\d+\.\d{2})\d+/g, '$1').replace(/(\d)\.0+(?=\D)/g, '$1').trim();
}
module.exports = {js, css, svg, engine: () => (esb ? 'esbuild ' + esb.version : 'lite')};
