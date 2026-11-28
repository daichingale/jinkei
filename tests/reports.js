// レポート・印刷物・QR の検証: node tests/reports.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cp = require('child_process');
const os = require('os');
const {jinkeiCompile} = require('../web/engine.js');
for (const f of ['motion.js', 'field2d.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../src', f), 'utf8'));
const JKQR = require('../src/qr.js'); global.JKQR = JKQR;
const JKClinic = require('../src/clinic.js'); global.JKClinic = JKClinic;
const JKReports = require('../src/reports.js');
let n = 0;
const ok = (c, m) => { assert(c, m); n++; };
const src = f => fs.readFileSync(path.join(__dirname, '../examples', f), 'utf8');
const comp = s => { const r = jinkeiCompile(s); assert(r.ok, JSON.stringify(r.error)); return r; };
const text = h => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const pages = h => (h.match(/<section class="rpg/g) || []).length;

const SHOW = `show "テストショー" {
  field gym
  tempo 120
  section tp "トランペット" 4 instrument trumpet
  section sn "スネア" 2 instrument snare
  set 1 hold 8 { tp : line (-8, -4) -> (-2, -4)   sn : line (2, -4) -> (4, -4) }
  set 2 counts 6 { tp : same shift (3.75, 0)   sn : same }
  set 3 counts 16 { tp : line (4, 6) -> (4, -6)   sn : same }
}`;
const r = comp(SHOW), D = r.data;
const meta = {show: {venue: '市民体育館', date: '2026-12-01', by: '吹奏楽部', title: 'テスト公演'}, cast: {tp1: '山田 太郎', tp2: '佐藤 花子'}};
// ---- 指導者レポート ----
{
  const h = JKReports.directorReport(D, {meta, setMeta: [{}, {r: 'A', m: '1-8'}, {n: '客席を見る'}]}), t = text(h);
  ok(pages(h) >= 1, '指導者レポートのページ');
  ok(/6拍で上手へ前進（6歩×8 to 5）/.test(t), '説明文: ' + (t.match(/トランペット[^セ]{0,80}/g) || []).join(' | '));
  ok(/トランペット/.test(t) && /スネア/.test(t) && /テンポ 120/.test(t), 'パート・テンポ');
  ok(/リハ A/.test(t) && /小節 1-8/.test(t) && /客席を見る/.test(t), 'リハ・小節・メモ');
  ok(/会場: 市民体育館/.test(t), '会場');
  ok(/奥・|客席側/.test(t), "縦方向の言葉");
  const big = comp(src('parade_contest80.jk')).data, hb = JKReports.directorReport(big, {});
  ok(pages(hb) >= 20 && text(hb).length > 20000, '大きいショーも作れる ' + pages(hb));
}
// ---- 個人ドリルブック ----
{
  const a5 = JKReports.performerSheets(D, {meta, size: 'a5'}), a4 = JKReports.performerSheets(D, {meta, size: 'a4'});
  ok(pages(a5) === D.performers.length && /rpg a5/.test(a5), '1人1ページ (A5)'); ok(/rpg a4p/.test(a4), 'A4');
  const t = text(JKReports.performerSheets(D, {meta, who: [0]}));
  ok(/tp1/.test(t) && /山田 太郎/.test(t) && /トランペット/.test(t), '名前・パート');
  ok(t.includes(D.dots[0][1].h) && t.includes(D.dots[0][2].v), '位置は ポイント+歩 の表記 ' + D.dots[0][1].h);
  ok(/下手へ|上手へ/.test(t) && /歩/.test(t) && /客席向き/.test(t), '移動・向き');
  ok(/<svg[^>]*viewBox/.test(JKReports.performerSheets(D, {who: [0]})), '本人の隊形図');
  ok(JKReports.memberRows(D, 0).length === D.sets.length, '行');
  // 冊子: 4の倍数に詰める・面付けの順
  ok(JSON.stringify(JKReports.booklet.order(8)) === JSON.stringify([[7, 0], [1, 6], [5, 2], [3, 4]]), '中綴じの順 ' + JSON.stringify(JKReports.booklet.order(8)));
  const bk = JKReports.performerSheets(D, {booklet: true, meta});
  ok((bk.match(/class="sheet2"/g) || []).length === 4, '6人 → 8ページ → 4面（表裏2枚）: ' + (bk.match(/class="sheet2"/g) || []).length);
}
// ---- 名簿・表紙・隊形図・制作表 ----
{
  const c = text(JKReports.castSheet(D, {meta}));
  ok(/山田 太郎/.test(c) && /スネアドラム/.test(c) && /トランペット/.test(c) && /tp4/.test(c) && /sn2/.test(c), '名簿');
  const cv = text(JKReports.coverSheet(D, {meta}));
  ok(/テスト公演/.test(cv) && /市民体育館/.test(cv) && /2026-12-01/.test(cv) && /6\s*人/.test(cv) && /3\s*セット/.test(cv) && /30\s*カウント/.test(cv), '表紙: ' + cv.slice(0, 300));
  const ch = JKReports.charts(D, {}), ch2 = JKReports.charts(D, {sets: [2], every: 4});
  ok(pages(ch) === 3 && /rpg a4l/.test(ch), '隊形図は セット数 ページ'); ok(pages(ch2) === 4, 'セット3を4カウントごと: ' + pages(ch2));
  ok(/4 カウント目/.test(text(ch2)) && /12 カウント目/.test(text(ch2)), '途中経過のページ');
  const ps = text(JKReports.productionSheet(D, [{}, {r: 'B', m: '9-16', n: 'メモ', c: '#f00'}, {}], {meta}));
  ok(/制作表/.test(ps) && /リハ/.test(ps) && /9-16/.test(ps) && /0:15\.0/.test(ps), '制作表 ' + ps.slice(0, 300));
}
// ---- .jk コメントのメタ情報 ----
{
  const L = ['自由な行', '@jk show {"venue":"A"}'];
  ok(JKReports.meta.get(L, 'show').venue === 'A' && JKReports.meta.get(L, 'cast') === null, 'meta get');
  const L2 = JKReports.meta.set(L, 'show', {venue: 'B', date: ''}); ok(L2.length === 2 && JKReports.meta.get(L2, 'show').venue === 'B' && !('date' in JKReports.meta.get(L2, 'show')), 'meta set');
  ok(JKReports.meta.set(L2, 'show', {venue: ''}).length === 1 && JKReports.meta.free(L2).length === 1, 'meta 空なら消す');
  // 本物のエンジンで往復（コメントは保たれる）
  const {printModel} = require('../src/printer.js');
  const m = comp(SHOW).model; m.header = JKReports.meta.set(m.header, 'show', {venue: '体育館', memo: '改行\nあり'}); m.sets[1].note = JKReports.meta.set(m.sets[1].note, 'set', {r: 'A', m: '5-12'});
  const printed = printModel(m), r2 = comp(printed);
  ok(JKReports.meta.get(r2.model.header, 'show').venue === '体育館' && JKReports.meta.get(r2.model.sets[1].note, 'set').r === 'A', '.jk に書いて読み直せる');
  ok(printModel(r2.model) === printed, '再出力が同じ');
  ok(r2.data.sets.length === 3, 'コメントがあっても計算は同じ');
}
// ---- QR と共有リンク ----
(async () => {
  const sl = await JKReports.shareLinks(SHOW, 'https://example.github.io/jinkei/');
  ok(!sl.tooBig && sl.url('tp1').startsWith('https://example.github.io/jinkei/?performer=tp1#jk='), 'URL の形 ' + sl.url('tp1').slice(0, 80));
  ok(sl.url('tp1').length < 2600, 'URL の長さ ' + sl.url('tp1').length);
  const u = new URL(sl.url('tp1')), back = await JKReports.parseShare(u.search, u.hash);
  ok(back.who === 'tp1' && back.source === SHOW, '共有 URL から .jk を取り出せる');
  { const withC = '# 長いコメント\n' + SHOW.replace('set 1', '# @jk set {"r":"A"}\n  # ふつうのコメント\n  set 1') + '\n'; const s2 = await JKReports.shareLinks(withC, 'https://x/'); const u2 = new URL(s2.url('tp1')), b2 = await JKReports.parseShare(u2.search, u2.hash); ok(b2.source.includes('@jk set') && !b2.source.includes('ふつうの') && !b2.source.includes('長い'), 'QR にはふつうのコメントを入れない（@jk は残す）'); ok(jinkeiCompile(b2.source).ok, '圧縮して戻した .jk がコンパイルできる'); }
  const big = await JKReports.shareLinks(src('parade_contest80.jk'), 'https://example.github.io/jinkei/');
  ok(big.tooBig && big.url('fl3') === 'https://example.github.io/jinkei/?performer=fl3', '大きいショーは ?performer= だけの URL ' + big.bytes + 'B');
  console.log(`  共有リンク: 小さいショー ${sl.url('tp1').length} 文字 / 大きいショーは圧縮後 ${big.bytes}B で QR に入らない → 案内のみ`);
  // 個人シートの QR を実際に読み取る（python + cv2 があれば）
  const html = JKReports.performerSheets(D, {meta, who: [0, 3], share: sl});
  ok((html.match(/class="qr"/g) || []).length === 2, 'QR が各シートに');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jk-qr-')); const svg = JKQR.svg(sl.url('sn1'), {ecc: sl.ecc, px: 900, margin: 4}); fs.writeFileSync(path.join(tmp, 'q.svg'), svg);
  let dec = null;
  try { cp.execFileSync('rsvg-convert', ['-w', '900', '-o', path.join(tmp, 'q.png'), path.join(tmp, 'q.svg')]); dec = cp.execFileSync('python3', ['-I', '-c', "import cv2,sys;v,_,_=cv2.QRCodeDetector().detectAndDecode(cv2.imread(sys.argv[1]));sys.stdout.write(v)", path.join(tmp, 'q.png')]).toString(); } catch (e) { console.log('  (QR の読み取り確認は python3+cv2+rsvg-convert が無いので省略)'); }
  if (dec !== null) ok(dec === sl.url('sn1'), 'QR を読み取ると共有 URL と一致');
  console.log(`reports: ${n} 件 OK`);
})().catch(e => { console.error(e); process.exit(1); });
