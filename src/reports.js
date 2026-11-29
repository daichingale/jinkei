// レポートと印刷物（Pyware 3D の Printing: Charts / Coordinates / Cast Sheet / Cover Sheet / Instructions / QR に相当）。ブラウザ・node 共用。
// 計算済みデータ D（コンパイル結果）を読むだけ。隊形図は field2d.js の jkField.printSvg を使う。
//
//   JKReports.directorReport(D, o)    指導者レポート（セットごとに、カウント・テンポ・パートごとの動きを日本語で）
//   JKReports.performerSheets(D, o)   個人ドリルブック（1人1ページ。o.size = 'a4' | 'a5'、o.share = 共有 URL 関数で QR）
//   JKReports.castSheet(D, o)         名簿（人・パート・楽器・名前・最初の位置）
//   JKReports.coverSheet(D, o)        表紙（題名・会場・日付・人数・カウント・長さ）
//   JKReports.charts(D, o)            隊形図（o.sets = [番号] / o.every = Nカウントごとの途中経過）
//   JKReports.productionSheet(D, rows, o)  制作表（セットごとの カウント・テンポ・リハ記号・小節・色・メモ）
//   JKReports.booklet(pagesHtml[])    A5 のページを A4 横の中綴じ（2面付け）に並べ替え
//   JKReports.shareLinks(source, base) -> Promise<{url(id), tooBig, bytes}>   .jk を圧縮して URL の # に入れる（QR 用）
//   JKReports.meta                    .jk のコメント行（# @jk …）に入れるアプリ用の情報（会場・日付・名簿・リハ記号など）
// 「ページ」は <section class="rpg a4p|a4l|a5"> で、画面にも紙にも同じ HTML を使う。CSS は JKReports.CSS。
const JKReports = (function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const R1 = v => Math.round(v * 10) / 10, fmt1 = v => String(R1(v));
  const QR = () => (typeof JKQR !== 'undefined' ? JKQR : (typeof require !== 'undefined' ? require('./qr.js') : null));
  const CL = () => (typeof JKClinic !== 'undefined' ? JKClinic : (typeof require !== 'undefined' ? require('./clinic.js') : null));
  const FIELD = () => (typeof jkField !== 'undefined' ? jkField : null);
  const isFB = D => D.field && D.field.type === 'football';
  const INSTR = {trumpet: 'トランペット', mellophone: 'メロフォン', marching_horn: 'マーチングホルン', horn: 'ホルン', trombone: 'トロンボーン', euphonium: 'ユーフォニアム', marching_euphonium: 'マーチングユーフォニアム', tuba: 'チューバ', marching_tuba: 'マーチングチューバ', sousaphone: 'スーザフォン', piccolo: 'ピッコロ', flute: 'フルート', oboe: 'オーボエ', bassoon: 'ファゴット', eb_clarinet: 'E♭クラリネット', clarinet: 'クラリネット', alto_clarinet: 'アルトクラリネット', bass_clarinet: 'バスクラリネット', soprano_sax: 'ソプラノサックス', alto_sax: 'アルトサックス', tenor_sax: 'テナーサックス', baritone_sax: 'バリトンサックス', snare: 'スネアドラム', tenors: 'テナードラム', bass_drum: 'バスドラム', bass1: 'バスドラム1', bass2: 'バスドラム2', bass3: 'バスドラム3', bass4: 'バスドラム4', bass5: 'バスドラム5', cymbals_mid: 'シンバル', cymbals_high: 'シンバル（ハイ）', glockenspiel: 'グロッケン', xylophone: 'シロフォン', flag: 'カラーガード', none: '—'};
  const instrName = id => (INSTR[id] || id || '—');
  const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'cross', 'pentagon', 'hexagon'];
  const mmss = s => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${(r < 10 ? '0' : '') + r.toFixed(1)}`; };
  const fieldName = F => F.type === 'football' ? `フットボールフィールド（${F.level === 'college' ? '大学' : F.level === 'nfl' ? 'NFL' : '高校'}）` : F.type === 'gym' ? `体育館 ${F.w}m × ${F.d}m` : F.type === 'stage' ? `ステージ 間口${F.w}m × 奥行${F.d}m（袖 ${F.wing}m）` : `フロア ${F.w}m × ${F.d}m`;

  // ---------- .jk のコメント行に入れるアプリ用の情報 ----------
  // 「# @jk 種類 {JSON}」を 1 行ずつ。ショー全体は M.header、セットごとは M.sets[k].note（セットを動かせば一緒に動く）
  const meta = {
    TAG: '@jk ',
    get(lines, kind) {
      for (const l of lines || []) {
        const s = String(l).trim();
        if (s.startsWith(meta.TAG + kind + ' ')) { try { const o = JSON.parse(s.slice(meta.TAG.length + kind.length + 1)); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }
      }
      return null;
    },
    // 空のオブジェクト（全部空）なら行を消す。ほかのコメント行はそのまま
    set(lines, kind, obj) {
      const keep = (lines || []).filter(l => !String(l).trim().startsWith(meta.TAG + kind + ' '));
      const clean = {}; let any = false;
      for (const k of Object.keys(obj || {})) { const v = obj[k]; if (v !== '' && v != null && !(typeof v === 'object' && !Object.keys(v).length)) { clean[k] = v; any = true; } }
      if (any) keep.unshift(meta.TAG + kind + ' ' + JSON.stringify(clean).replace(/\n/g, ' '));
      return keep;
    },
    // 自由なコメント（@jk の行を除く）
    free(lines) { return (lines || []).filter(l => !String(l).trim().startsWith(meta.TAG)); },
  };

  // ---------- 共通の部品 ----------
  const css = {
    a4p: 'width:210mm;min-height:297mm', a4l: 'width:297mm;min-height:210mm', a5: 'width:148mm;min-height:210mm',
  };
  const CSS = `
.rp{font-family:system-ui,"Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif;color:#000;background:#fff;line-height:1.4}
.rp *{box-sizing:border-box}
.rp .rpg{background:#fff;color:#000;padding:10mm;margin:0 auto 8mm;position:relative;break-after:page;page-break-after:always;overflow:hidden}
.rp .rpg:last-child{break-after:auto;page-break-after:auto}
.rp .a4p{width:210mm;min-height:297mm;page:jka4p}.rp .a4l{width:297mm;min-height:210mm;page:jka4l}.rp .a5{width:148mm;min-height:210mm;padding:8mm;page:jka5}
.rp h1{font-size:22pt;margin:0 0 3mm}.rp h2{font-size:14pt;margin:0 0 2mm}.rp h3{font-size:11pt;margin:3mm 0 1.5mm}
.rp .sub{color:#333;font-size:9.5pt;margin:0 0 3mm}.rp .mut{color:#555}.rp .small{font-size:8pt}
.rp table.rt{border-collapse:collapse;width:100%;font-size:9.5pt;margin-top:2mm}
.rp table.rt th{background:#e8e8e8;border:1px solid #000;padding:1mm 1.6mm;text-align:left;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rp table.rt td{border:1px solid #777;padding:1mm 1.6mm;vertical-align:top}
.rp table.rt tr{break-inside:avoid;page-break-inside:avoid}
.rp table.rt thead{display:table-header-group}
.rp td.k{font-weight:800;font-size:11pt;white-space:nowrap}.rp td.n{text-align:right;white-space:nowrap}.rp td.c{white-space:nowrap}
.rp .sw{display:inline-block;width:3.2mm;height:3.2mm;border:1px solid #000;vertical-align:-0.5mm;margin-right:1mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rp .band{display:flex;gap:6mm;align-items:flex-start;justify-content:space-between}
.rp .qr{flex:0 0 auto;text-align:center;font-size:7pt;color:#333}.rp .qr svg{display:block;margin:0 auto 0.5mm}
.rp .qr.big svg{width:46mm!important;height:46mm!important}.rp .cover .qr{margin-top:6mm}
.rp .qrnote{max-width:46mm;text-align:left;line-height:1.25;font-size:7pt!important;font-weight:400!important;color:#333}.rp .qr.big .qrnote{max-width:none}
.rp .chart{margin:2mm 0}.rp .chart svg{width:100%;height:auto}
.rp .cover{text-align:center;padding-top:22mm}.rp .cover h1{font-size:30pt;margin-bottom:6mm}
.rp .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin:8mm 0}.rp .stat{border:1px solid #000;padding:3mm;text-align:center}.rp .stat b{display:block;font-size:18pt}.rp .stat span{font-size:8.5pt;color:#333}
.rp .setrow td{font-size:9.5pt}.rp .setrow td.hd{background:#f3f3f3;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rp ul.m{margin:0;padding:0;list-style:none}.rp ul.m li{margin:0 0 0.8mm}
.rp .tag{display:inline-block;border:1px solid #000;border-radius:2mm;padding:0 1.4mm;font-size:8pt;margin-right:1mm}
.rp .pnote{border:1px dashed #555;padding:2mm;font-size:8.5pt;margin-top:3mm}
.rp .hdr{display:flex;align-items:center;gap:3mm;border-bottom:1.5px solid #000;padding-bottom:2mm;margin-bottom:2mm}.rp .hdr h2{margin:0}
.rp .hdr .t{flex:1}.rp .big{font-size:20pt;font-weight:800}
.rp .pg-tab{display:inline-block;width:4mm;height:4mm;border-radius:1mm;border:1px solid #000;vertical-align:-0.7mm;margin-right:1mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rp .foot{position:absolute;left:8mm;right:8mm;bottom:4mm;font-size:7pt;color:#555;display:flex;justify-content:space-between}
.rp .sheet2{display:flex;gap:0;width:297mm;height:210mm;break-after:page;page-break-after:always;page:jka4l;margin:0 auto 8mm;background:#fff}
.rp .sheet2>div{width:148.5mm;height:210mm;overflow:hidden;position:relative}.rp .sheet2>div:first-child{border-right:1px dashed #bbb}
.rp .sheet2 .rpg{margin:0;width:148.5mm;height:210mm;min-height:0;break-after:auto;page-break-after:auto;page:auto}
@media screen and (max-width:900px){.rp .rpg{width:auto!important;min-height:0!important;margin-bottom:12px;padding:12px;border:1px solid #ccc;border-radius:6px;overflow:visible}.rp .sheet2{width:auto;height:auto;display:block}.rp .sheet2>div{width:auto;height:auto}.rp .sheet2 .rpg{width:auto;height:auto}.rp .stats{grid-template-columns:repeat(2,1fr)}.rp table.rt{font-size:11px}}
@media print{
  @page{margin:0}
  #print .rpg{margin:0!important;border:0!important}
  body>*:not(#print){display:none!important}
  #print{display:block!important}
  #print .rpg{page-break-after:always}#print .rpg:last-child{page-break-after:auto}
}
@page jka4p{size:A4 portrait;margin:0}@page jka4l{size:A4 landscape;margin:0}@page jka5{size:A5 portrait;margin:0}`;

  const sym = (D, sec, size) => {
    const f = FIELD(); if (!f) return '';
    const s = size || 18;
    return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" style="vertical-align:-${Math.round(s * 0.2)}px">${f.symbol(SHAPES[sec % SHAPES.length], s / 2, s / 2, s * 0.37, {fill: D.sections[sec].color, stroke: '#000', 'stroke-width': 1.3})}</svg>`;
  };
  const footer = (D, o, n) => `<div class="foot"><span>${esc(D.name)}</span><span>${n || ''}${o && o.stamp ? ' ／ ' + esc(o.stamp) : ''}</span></div>`;
  // QR（バージョンが大きいほど細かいので、紙の上では大きく刷る: 27 / 36 / 46mm）
  const qrSvg = (url, ecc) => { const q = QR(); if (!q || !url) return ''; try { ecc = ecc || (url.length > 700 ? 'L' : 'M'); const v = q.encode(url, {ecc}).version; return q.svg(url, {ecc, margin: 4}).replace('<svg ', `<svg data-v="${v}" style="width:${v <= 10 ? 27 : v <= 20 ? 36 : 46}mm;height:${v <= 10 ? 27 : v <= 20 ? 36 : 46}mm" `); } catch (e) { return ''; } };
  const total = D => { const s = D.sets[D.sets.length - 1]; return s.start + s.counts + s.hold; };
  function showSecs(D) {   // ショー全体の秒（セットごとのテンポ）
    let sec = 0; const per = [];
    D.sets.forEach(s => { const len = s.counts + s.hold, dur = len * 60 / (s.tempo || D.tempo); per.push({from: sec, dur, to: sec + dur}); sec += dur; });
    return {total: sec, per};
  }
  const stepUnit = D => isFB(D) ? 1 : (D.field.stride_m || 0.625);           // 1歩（フィールド単位）
  const stepsOf = (D, dist) => dist / stepUnit(D);
  const cntRange = (D, k) => k === 0 ? (D.sets[0].hold ? `0〜${fmt1(D.sets[0].hold)}（静止）` : '開始') : `${fmt1(D.sets[k].start + 1)}〜${fmt1(D.sets[k].start + D.sets[k].counts)}`;

  // ---------- 動きの説明（指導者レポート） ----------
  const to5Txt = v => !isFinite(v) ? '—' : Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : fmt1(v);
  const stTxt = v => Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : fmt1(v);
  // 同じように動く人のかたまり（ms = その人たちの moveInfo）を 1 つの文に
  function moveText(D, ms) {
    const C = CL(), m = ms[0];
    if (!m || m.moved < 1e-6) return 'その場で静止';
    const dirw = C.compass(D, m.angle);
    const fwd = m.step === 'back' ? '後退' : (m.face != null && C.angDiff(m.face, m.angle) > 100 ? (C.angDiff(m.face, m.angle) > 150 ? '後ろ向きに' : '横向きで') + '移動' : '前進');
    const steps = ms.map(x => stepsOf(D, x.moved)).sort((a, b) => a - b), to5s = ms.map(x => x.to5).sort((a, b) => a - b);
    const same = ms.every(x => Math.abs(stepsOf(D, x.moved) - steps[0]) < 0.3 && Math.abs(x.to5 - to5s[0]) < 0.6);
    const sp = v => v > 40 ? '' : `${to5Txt(v)} to 5`;
    let det;
    if (same) det = `${stTxt(steps[0])}歩${sp(to5s[0]) ? '×' + sp(to5s[0]) : ''}`;
    else det = `${stTxt(steps[0])}〜${stTxt(steps[steps.length - 1])}歩` + (to5s[0] > 40 ? '' : `、${to5Txt(to5s[0])}〜${to5s[to5s.length - 1] > 40 ? '40以上' : to5Txt(to5s[to5s.length - 1])} to 5`);
    let s = `${fmt1(m.dur)}拍で${dirw}${fwd}（${det}）`;
    const extra = [];
    if (m.wait > 0.01) extra.push(`${fmt1(m.wait)}拍待ってから動く`);
    if (m.end < m.counts - 0.01) extra.push(`${fmt1(m.end)}拍目までに到着`);
    if (m.route) extra.push('前の人を追って（フォロー）'); else if (Math.abs(m.bend) > 1e-6) extra.push(`カーブ ${fmt1(Math.abs(m.bend))}°`);
    if (extra.length) s += '／' + extra.join('、');
    return s;
  }
  function sectionLines(D, k) {
    const C = CL(), rows = [];
    D.sections.forEach((sec, si) => {
      const ids = []; D.performers.forEach((p, i) => { if (p.sec === si) ids.push(i); });
      if (!ids.length) return;
      if (k === 0) { rows.push({si, n: ids.length, text: '開始位置につく'}); return; }
      const groups = new Map();
      ids.forEach(i => {
        const m = C.moveInfo(D, k, i), still = m.moved < 1e-6;
        // 方角（45°）・カウント・待ち・歩き方が同じなら、同じ動きとしてまとめる
        const key = still ? 'still' : [Math.round(((m.angle + 360) % 360) / 45) % 8, fmt1(m.dur), fmt1(m.wait), m.step || '', m.route ? 'r' : '', Math.sign(Math.round(m.bend))].join('|');
        if (!groups.has(key)) groups.set(key, {ms: [], ids: []});
        const g = groups.get(key); g.ms.push(m); g.ids.push(i);
      });
      const gl = [...groups.values()].sort((a, b) => b.ids.length - a.ids.length);
      const main = gl.slice(0, 4), rest = gl.slice(4).reduce((a, g) => a + g.ids.length, 0);
      main.forEach(g => rows.push({si, n: g.ids.length, of: ids.length, text: moveText(D, g.ms), who: g.ids.length <= 4 && ids.length > g.ids.length ? g.ids.map(i => D.performers[i].id).join('・') : ''}));
      if (rest) rows.push({si, n: rest, of: ids.length, text: 'そのほかの動き（人によって違います）'});
      // 向きの指定（全員同じなら 1 行）
      const faces = new Set(ids.map(i => D.dots[i][k].face)); if (faces.size === 1 && !/自動/.test([...faces][0])) rows.push({si, n: ids.length, text: `到着したら ${[...faces][0]}`, sub: true});
    });
    return rows;
  }

  function directorReport(D, o) {
    o = o || {}; const M = o.model, tm = showSecs(D), mt = (o.meta && o.meta.show) || {};
    const per = Math.max(1, o.perPage || 6);
    const rowsHtml = D.sets.map((s, k) => {
      const sl = sectionLines(D, k), setMeta = (o.setMeta && o.setMeta[k]) || {};
      const lead = `<tr class="setrow"><td class="hd k" rowspan="${sl.length + 1 + (setMeta.n ? 1 : 0)}">${esc(s.name)}${setMeta.r ? `<div class="small">リハ ${esc(setMeta.r)}</div>` : ''}</td><td class="hd" colspan="3">${k ? `カウント ${cntRange(D, k)}（${fmt1(s.counts)}拍${s.hold ? '＋ホールド' + fmt1(s.hold) : ''}）` : `開始位置${s.hold ? '（' + fmt1(s.hold) + '拍 静止）' : ''}`}　テンポ ${fmt1(s.tempo || D.tempo)}　${mmss(tm.per[k].from)}〜${mmss(tm.per[k].to)}${setMeta.m ? `　小節 ${esc(setMeta.m)}` : ''}${setMeta.n ? `<div class="small">${esc(setMeta.n)}</div>` : ''}</td></tr>`;
      const body = sl.map(r => `<tr class="setrow"><td class="c">${sym(D, r.si, 13)} ${esc(D.sections[r.si].label)}</td><td class="n">${r.of && r.of !== r.n ? r.n + '/' + r.of : r.n}人</td><td>${r.sub ? '↳ ' : ''}${esc(r.text)}${r.who ? ` <span class="mut small">（${esc(r.who)}）</span>` : ''}</td></tr>`).join('');
      const noteRow = setMeta.n ? `<tr class="setrow"><td colspan="3" class="small"><b>メモ</b> ${esc(setMeta.n)}</td></tr>` : '';   // PC-POWER: セットのメモ（PC の便利機能）
      return lead + body + noteRow;
    });
    // ページに分ける: セットの行を、おおむね 1 ページに per セットずつ
    const pages = []; for (let i = 0; i < rowsHtml.length; i += per) pages.push(rowsHtml.slice(i, i + per));
    return `<div class="rp">` + pages.map((p, pi) => `<section class="rpg a4p"><div class="band"><div><h2>指導者レポート — ${esc(D.name)}</h2><p class="sub">${esc(fieldName(D.field))}　${D.performers.length}人・${D.sets.length}セット・全${fmt1(total(D))}カウント（${mmss(tm.total)}）${mt.venue ? '　会場: ' + esc(mt.venue) : ''}${mt.date ? '　' + esc(mt.date) : ''}</p></div></div>
<table class="rt"><thead><tr><th style="width:15mm">セット</th><th style="width:34mm">パート</th><th style="width:16mm">人数</th><th>動き</th></tr></thead><tbody>${p.join('')}</tbody></table>
<p class="small mut">歩数は ${isFB(D) ? '1歩（8 to 5 = 5ヤードを8歩）' : `1歩 = ${Math.round(stepUnit(D) * 1000) / 10}cm（5m = ${fmt1(5 / stepUnit(D))}歩）`}。「N歩×M to 5」は、M カウントで 5m（5ヤード）進む速さで N 歩分動く、の意味です。</p>${footer(D, o, `${pi + 1}/${pages.length}`)}</section>`).join('') + `</div>`;
  }

  // ---------- 個人ドリルブック ----------
  function memberRows(D, i) {
    const C = CL(), rows = [];
    D.sets.forEach((s, k) => {
      const d = D.dots[i][k], m = k ? C.moveInfo(D, k, i) : null;
      let mv = '—';
      if (k) {
        if (m.moved < 1e-6) mv = 'その場で' + (s.counts ? `${fmt1(s.counts)}拍` : '') + '静止';
        else { const st = stepsOf(D, m.moved); mv = `${C.compass(D, m.angle)}　${fmt1(st)}歩（${fmt1(m.moved)}${isFB(D) ? '歩' : 'm'}）<br><span class="mut">${fmt1(m.dur)}拍・${isFB(D) ? to5Txt(m.to5) + ' to 5' : d.step.replace(/（.*$/, '')}${m.wait > 0.01 ? `・${fmt1(m.wait)}拍待つ` : ''}</span>`; }
      }
      const extras = d.step.replace(/^[^・]*?(?=・|$)/, '').replace(/^・/, '');
      rows.push({k, name: s.name, counts: cntRange(D, k), h: d.h, v: d.v, mv, face: d.face, extra: extras, x: s.pos[i][0], y: s.pos[i][1], hold: s.hold});
    });
    return rows;
  }
  function performerPage(D, i, o) {
    o = o || {};
    const f = FIELD(), p = D.performers[i], sec = D.sections[p.sec], mt = (o.meta && o.meta.show) || {}, name = o.meta && o.meta.cast && o.meta.cast[p.id];
    const size = o.size === 'a4' ? 'a4p' : 'a5', fb = isFB(D), mnote = (o.meta && o.meta.pcmember && o.meta.pcmember[p.id]) || '';   // PC-POWER: 人ごとのメモ
    const rows = memberRows(D, i);
    const qrUrl = o.share && o.share.url ? o.share.url(p.id) : '';
    const qr = qrUrl ? `<div class="qr">${qrSvg(qrUrl, o.share.ecc)}<div class="qrnote">${o.share.tooBig ? 'スマホで読み取ると陣形エディタが開きます（ショーのファイルを開くと自分のシートを表示）' : 'スマホで読み取ると、自分の動きを見られます'}</div></div>` : '';
    const chart = f ? f.printSvg(D, {who: i, maxH: size === 'a4p' ? '125mm' : '78mm', cssW: fb ? 700 : 520}) : '';
    const legend = f ? f.printLegend(D) : '';
    return `<section class="rpg ${size} perf" data-who="${esc(p.id)}"><div class="hdr"><div class="sym">${sym(D, p.sec, 28)}</div><div class="t"><h2><span class="big">${esc(p.id)}</span>${name ? '　' + esc(name) : ''}</h2><div class="sub" style="margin:0">${esc(sec.label)}${sec.instrument ? '（' + esc(instrName(sec.instrument)) + '）' : ''} ／ ${esc(D.name)}${mt.venue ? ' ／ ' + esc(mt.venue) : ''}${mt.date ? ' ／ ' + esc(mt.date) : ''}</div></div>${qr}</div>
<div class="chart">${chart}</div>${size === 'a4p' ? legend : ''}${mnote ? `<p class="small" style="border-left:3px solid #999;padding:1mm 2.5mm;margin:2mm 0;background:#f4f4f4"><b>メモ</b> ${esc(mnote)}</p>` : ''}
<table class="rt"><thead><tr><th>セット</th><th>カウント</th><th>位置（${fb ? 'ヤードライン' : 'センター・5mポイント'}から）</th><th>移動</th><th>向き・備考</th></tr></thead><tbody>${rows.map(r => `<tr><td class="k">${esc(r.name)}</td><td class="c">${esc(r.counts)}${r.hold && r.k ? `<div class="small">＋ホールド${fmt1(r.hold)}</div>` : ''}</td><td><b>${esc(r.h)}</b><br><b>${esc(r.v)}</b></td><td>${r.mv}</td><td>${esc(r.face)}${r.extra ? `<div class="small">${esc(r.extra)}</div>` : ''}</td></tr>`).join('')}</tbody></table>
<p class="small mut">${fb ? '歩数は 8 to 5（5ヤード＝8歩）' : `1ポイント = 5m = ${fmt1(5 / stepUnit(D))}歩`}。下手＝舞台に向かって左・上手＝右（客席から見て）。</p>${footer(D, o, `${i + 1}/${D.performers.length}`)}</section>`;
  }
  function performerSheets(D, o) {
    o = Object.assign({}, o || {}); if (o.booklet) o.size = 'a5';
    const ids = o.who && o.who.length ? o.who : D.performers.map((_, i) => i);
    const pages = ids.map(i => performerPage(D, i, o));
    if (o.booklet) return `<div class="rp">${booklet(pages, o)}</div>`;
    return `<div class="rp">${pages.join('')}</div>`;
  }
  // A5 のページ列を、A4 横 2 面付け（中綴じ）の順に並べる。4 の倍数になるよう白紙を足す
  function booklet(pages, o) {
    const blank = '<section class="rpg a5"></section>', n = Math.ceil(pages.length / 4) * 4, P = pages.slice(); while (P.length < n) P.push(blank);
    const sheets = [];
    for (let s = 0; s < n / 4; s++) {
      const a = n - 1 - 2 * s, b = 2 * s;           // おもて: 最終ページ | 先頭 …
      sheets.push([P[a], P[b]], [P[b + 1], P[a - 1]]);   // うら:   先頭+1 | 最終-1
    }
    return sheets.map(([l, r]) => `<div class="sheet2"><div>${l}</div><div>${r}</div></div>`).join('');
  }
  booklet.order = n => { n = Math.ceil(n / 4) * 4; const o = []; for (let s = 0; s < n / 4; s++) { const a = n - 1 - 2 * s, b = 2 * s; o.push([a, b], [b + 1, a - 1]); } return o; };

  // ---------- 名簿 ----------
  function castSheet(D, o) {
    o = o || {}; const mt = (o.meta && o.meta.show) || {}, cast = (o.meta && o.meta.cast) || {};
    const rows = [];
    D.sections.forEach((s, si) => {
      const ids = []; D.performers.forEach((p, i) => { if (p.sec === si) ids.push(i); });
      ids.forEach((i, j) => {
        const p = D.performers[i];
        rows.push(`<tr><td class="n">${rows.length + 1}</td><td class="k">${esc(p.id)}</td><td>${j === 0 ? sym(D, si, 13) + ' ' + esc(s.label) + `<span class="small mut">（${ids.length}人）</span>` : ''}</td><td>${esc(instrName(s.instrument))}</td><td>${esc(cast[p.id] || '')}</td><td>${esc(D.dots[i][0].h)}<br>${esc(D.dots[i][0].v)}</td><td></td></tr>`);
      });
    });
    const per = o.perPage || 34, pages = []; for (let i = 0; i < rows.length; i += per) pages.push(rows.slice(i, i + per));
    return `<div class="rp">` + pages.map((p, pi) => `<section class="rpg a4p"><h2>名簿 — ${esc(D.name)}</h2><p class="sub">${D.performers.length}人・${D.sections.length}パート${mt.venue ? '　' + esc(mt.venue) : ''}</p><table class="rt"><thead><tr><th>#</th><th>ID</th><th>パート</th><th>楽器</th><th>名前</th><th>最初の位置</th><th>備考</th></tr></thead><tbody>${p.join('')}</tbody></table>${footer(D, o, `${pi + 1}/${pages.length}`)}</section>`).join('') + `</div>`;
  }

  // ---------- 表紙 ----------
  function coverSheet(D, o) {
    o = o || {}; const f = FIELD(), mt = (o.meta && o.meta.show) || {}, tm = showSecs(D);
    const tempos = D.sets.map(s => s.tempo || D.tempo), tmin = Math.min(...tempos), tmax = Math.max(...tempos);
    const qr = o.share && o.share.showUrl ? `<div class="qr big">${qrSvg(o.share.showUrl, o.share.ecc)}<div class="qrnote" style="margin:0 auto;text-align:center">スマホで読み取ると陣形エディタで開きます</div></div>` : '';
    const sections = D.sections.map((s, si) => `<tr><td>${sym(D, si, 13)} ${esc(s.label)}</td><td>${esc(instrName(s.instrument))}</td><td class="n">${D.performers.filter(p => p.sec === si).length}人</td></tr>`).join('');
    return `<div class="rp"><section class="rpg a4p cover"><h1>${esc(mt.title || D.name)}</h1><p class="sub" style="font-size:13pt">${esc(fieldName(D.field))}${mt.venue ? '　／　' + esc(mt.venue) : ''}</p>${mt.date ? `<p style="font-size:13pt">${esc(mt.date)}</p>` : ''}${mt.by ? `<p>${esc(mt.by)}</p>` : ''}
<div class="stats"><div class="stat"><b>${D.performers.length}</b><span>人</span></div><div class="stat"><b>${D.sets.length}</b><span>セット</span></div><div class="stat"><b>${fmt1(total(D))}</b><span>カウント</span></div><div class="stat"><b>${mmss(tm.total)}</b><span>長さ（テンポ ${tmin === tmax ? fmt1(tmin) : fmt1(tmin) + '〜' + fmt1(tmax)}）</span></div></div>
<div style="max-width:120mm;margin:0 auto 6mm;text-align:left"><table class="rt"><thead><tr><th>パート</th><th>楽器</th><th>人数</th></tr></thead><tbody>${sections}</tbody></table></div>
${f ? `<div class="chart" style="max-width:150mm;margin:0 auto">${f.printSvg(D, {k: 0, labels: false, maxH: '70mm', cssW: 520})}<div class="small mut">最初の隊形（セット${esc(D.sets[0].name)}）</div></div>` : ''}${qr}
${mt.memo ? `<div class="pnote" style="max-width:150mm;margin:4mm auto;text-align:left">${esc(mt.memo).replace(/\n/g, '<br>')}</div>` : ''}${footer(D, o, '表紙')}</section></div>`;
  }

  // ---------- 隊形図（セットごと・Nカウントごと）----------
  function posAt(D, t, st) {
    st = st || (typeof jkState === 'function' ? jkState : null);
    return D.performers.map((_, i) => st(D, i, t).p);
  }
  function charts(D, o) {
    o = o || {}; const f = FIELD(); if (!f) return '';
    const sets = o.sets && o.sets.length ? o.sets : D.sets.map((_, k) => k), every = o.every > 0 ? +o.every : 0, legend = f.printLegend(D), mt = (o.meta && o.meta.show) || {};
    const pages = [];
    const page = (k, pos, title, sub) => pages.push(`<section class="rpg a4l"><h2 style="margin:0 0 2mm">${esc(D.name)} ― ${title}</h2>${sub ? `<div class="sub" style="margin:0 0 1mm">${sub}</div>` : ''}${f.printSvg(D, {k, pos, maxH: '150mm'})}${legend}${footer(D, o, '')}</section>`);
    for (const k of sets) {
      const s = D.sets[k]; if (!s) continue;
      const meta = o.setMeta && o.setMeta[k] || {};
      const sub = [s.counts ? `カウント ${cntRange(D, k)}` : '', `テンポ ${fmt1(s.tempo || D.tempo)}`, meta.r ? 'リハ ' + esc(meta.r) : '', meta.m ? '小節 ' + esc(meta.m) : '', meta.n ? 'メモ ' + esc(meta.n) : ''].filter(Boolean).join('　');
      if (k > 0 && every > 0 && s.counts > every) {
        for (let c = every; c < s.counts - 1e-9; c += every) page(k, posAt(D, s.start + c, o.state), `セット ${esc(s.name)} の ${fmt1(c)} カウント目`, `セット ${esc(D.sets[k - 1].name)} → ${esc(s.name)} の途中`);
      }
      page(k, null, `セット ${esc(s.name)}${k ? `（${fmt1(s.counts)}カウントで移動${s.hold ? '＋ホールド' + fmt1(s.hold) : ''}）` : '（開始位置）'}`, sub);
    }
    return `<div class="rp">${pages.join('')}</div>`;
  }

  // ---------- 制作表 ----------
  function productionSheet(D, rows, o) {
    o = o || {}; rows = rows || []; const tm = showSecs(D), mt = (o.meta && o.meta.show) || {};
    const body = D.sets.map((s, k) => {
      const r = rows[k] || {};
      return `<tr><td class="k">${r.c ? `<span class="pg-tab" style="background:${esc(r.c)}"></span>` : ''}${esc(s.name)}</td><td class="n">${k ? fmt1(s.counts) : '—'}</td><td class="n">${s.hold ? fmt1(s.hold) : ''}</td><td class="n">${fmt1(s.start)}→${fmt1(s.start + s.counts + s.hold)}</td><td class="n">${fmt1(s.tempo || D.tempo)}</td><td class="n">${mmss(tm.per[k].from)}</td><td>${esc(r.r || '')}</td><td>${esc(r.m || '')}</td><td>${esc(r.n || '')}</td></tr>`;
    });
    const per = o.perPage || 30, pages = []; for (let i = 0; i < body.length; i += per) pages.push(body.slice(i, i + per));
    return `<div class="rp">` + pages.map((p, pi) => `<section class="rpg a4p"><h2>制作表（プロダクションシート） — ${esc(D.name)}</h2><p class="sub">全${D.sets.length}セット・${fmt1(total(D))}カウント・${mmss(tm.total)}${mt.venue ? '　' + esc(mt.venue) : ''}</p><table class="rt"><thead><tr><th>セット</th><th>カウント</th><th>ホールド</th><th>通し</th><th>テンポ</th><th>時刻</th><th>リハ</th><th>小節</th><th>メモ</th></tr></thead><tbody>${p.join('')}</tbody></table>${footer(D, o, `${pi + 1}/${pages.length}`)}</section>`).join('') + `</div>`;
  }

  // ---------- 共有リンク（QR 用）。.jk を圧縮して URL の # に入れる ----------
  const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = t => { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; const s = typeof atob === 'function' ? atob(t) : Buffer.from(t, 'base64').toString('binary'); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  async function pipe(bytes, stream) {
    const rs = new Blob([bytes]).stream().pipeThrough(stream), buf = await new Response(rs).arrayBuffer();
    return new Uint8Array(buf);
  }
  const deflate = bytes => pipe(bytes, new CompressionStream('deflate-raw'));
  const inflate = bytes => pipe(bytes, new DecompressionStream('deflate-raw'));
  const MAX_URL = 2000;
  async function shareLinks(source, base, o) {
    o = o || {};
    base = (base || 'https://daichingale.github.io/jinkei/').replace(/[?#].*$/, '');
    let hash = '', bytes = 0;
    // QR には、計算に要る部分だけを入れる（ふつうのコメント行は除く。# @jk の行は残す）
    const slim = String(source).split('\n').filter(l => !/^\s*#/.test(l) || /^\s*#\s*@jk /.test(l)).join('\n');
    try { const z = await deflate(new TextEncoder().encode(slim)); bytes = z.length; hash = 'jk=' + b64u(z); } catch (e) { hash = ''; }
    const full = id => `${base}?performer=${encodeURIComponent(id)}#${hash}`, light = id => `${base}?performer=${encodeURIComponent(id)}`;
    const tooBig = !hash || full('tp99').length + 12 > MAX_URL;
    return {tooBig, bytes, hashLen: hash.length, ecc: tooBig ? 'M' : 'L', url: id => tooBig ? light(id) : full(id), showUrl: tooBig ? base : `${base}#${hash}`};
  }
  // URL から取り出す（読み取り専用の個人ビュー用）
  async function parseShare(search, hash) {
    const q = new URLSearchParams(search || ''), who = q.get('performer') || null;
    const m = /(?:^#|&)jk=([A-Za-z0-9_-]+)/.exec(hash || '');
    if (!m) return {who, source: null};
    try { const raw = await inflate(unb64u(m[1])); return {who, source: new TextDecoder().decode(raw)}; } catch (e) { return {who, source: null, error: '共有データを読めません'}; }
  }

  return {CSS, meta, directorReport, performerSheets, performerPage, castSheet, coverSheet, charts, productionSheet, booklet, shareLinks, parseShare, sectionLines, memberRows, instrName, posAt, showSecs, esc, fieldName, mmss};
})();
if (typeof module !== 'undefined') module.exports = JKReports;
