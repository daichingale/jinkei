// 陣形エディタの「描く・選ぶ・つなぐ／切る・整える・伝統ドリル・格子／タブ」ツール（Pyware 3D の基本ツール相当）の画面側。
// 計算は src/drilltools.js（JKDT）。ここは、ツールの登録・ドラッグの受け付け・操作パネル・ショートカット登録だけ。
// editor.html の描画ハンドラは触らず、#canvaswrap の capture で自分のツールのときだけ受ける（スマホの2本指拡大は邪魔しない）。
(function () {
'use strict';
const JK = window.JKDT;
if (!JK || typeof TOOLS === 'undefined' || typeof renderTools !== 'function') return;
const $$ = id => document.getElementById(id);
const S2 = p => [fmt(p[0]), fmt(p[1])];
const dg = r => r * 180 / Math.PI;
const U = () => (isFB() ? 1 : strideM());                       // 1歩の長さ（座標の単位）
const uName = () => (isFB() ? '歩' : 'm');
const kNow = () => Math.min(curSet, R.data.sets.length - 1);
const curPos = () => R.data.sets[kNow()].pos;
const selIds = () => [...sel].filter(i => R && R.data.performers[i]).sort((a, b) => a - b);
const O = {cmode: 'circle', sides: 5, fillSp: 0, turns: 2, ptol: 2, add: false};
const say = (m, kind) => { try { $$('info').textContent = m; } catch (e) { /* 無視 */ } if (window.scToast) window.scToast(m, {kind: kind || 'info'}); };
const ready = () => !!(M && R && R.data && FLD);

// ================= ツールの登録 =================
const SV = {
  bezier: '<path d="M3 17C4 3 12 3 11 11S18 19 19 5"/><circle cx="3" cy="17" r="1.5"/><circle cx="19" cy="5" r="1.5"/><path d="M3 17l2-8M19 5l-2 8" stroke-dasharray="1.5 1.5"/>',
  freeform: '<path d="M3 15c2-7 4 2 6-3s3-5 5 0 3 5 5-1"/><circle cx="3" cy="15" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="14" cy="12" r="1.3"/><circle cx="19" cy="14" r="1.3"/>',
  fill: '<path d="M4 5h14v12H4z"/><circle cx="8" cy="9" r=".9"/><circle cx="11" cy="9" r=".9"/><circle cx="14" cy="9" r=".9"/><circle cx="8" cy="13" r=".9"/><circle cx="11" cy="13" r=".9"/><circle cx="14" cy="13" r=".9"/>',
  point: '<circle cx="11" cy="11" r="3"/><path d="M11 2.5v4M11 15.5v4M2.5 11h4M15.5 11h4"/>',
  polygon: '<path d="M11 3l8 6-3 9H6L3 9z"/>',
  spiral: '<path d="M11 11c0-1.6 2.2-1.6 2.2 0s-1.6 3.2-3.4 3.2-4-1.8-4-4.4 2.4-5.4 5.4-5.4 6.4 2.6 6.4 6.4-3.2 7.6-7.6 7.6"/>',
  spotlight: '<circle cx="11" cy="11" r="7.5" stroke-dasharray="2.5 2"/><circle cx="8" cy="9" r="1.2"/><circle cx="13" cy="10" r="1.2"/><circle cx="10" cy="14" r="1.2"/><path d="M11 11l5-5"/>',
  profile: '<path d="M3 16C8 6 14 16 19 6"/><circle cx="8" cy="9.5" r="1.3"/><circle cx="14" cy="13" r="1.3"/><circle cx="17" cy="8" r="1.3"/>',
  knife: '<circle cx="5.5" cy="16" r="2.4"/><circle cx="5.5" cy="6" r="2.4"/><path d="M7.7 7.2L19 15M7.7 14.8L19 7"/>',
  float: '<circle cx="4" cy="13" r="1.6"/><circle cx="9" cy="10" r="1.6"/><circle cx="14" cy="7" r="1.6"/><circle cx="19" cy="4.5" r="1.6"/><path d="M3 18.5h13M13.5 16l2.8 2.5-2.8 2.5"/>',
  track: '<path d="M3 17c6 0 3-10 9-10s3 6 7 6"/><circle cx="3" cy="17" r="1.6"/><path d="M16.5 10.5L19.5 13l-3 2.5"/>',
  selback: '<rect x="3" y="4" width="16" height="14" rx="2" stroke-dasharray="2.5 2"/><path d="M12.5 8L9 11l3.5 3"/>',
  selfwd: '<rect x="3" y="4" width="16" height="14" rx="2" stroke-dasharray="2.5 2"/><path d="M9.5 8L13 11l-3.5 3"/>',
  chips: '<circle cx="7" cy="8" r="3.2"/><circle cx="15" cy="8" r="3.2"/><circle cx="11" cy="15" r="3.2"/>',
  recent: '<circle cx="11" cy="11" r="7.5"/><path d="M11 6.5V11l3 2"/>',
  more: '<circle cx="5" cy="11" r="1.7"/><circle cx="11" cy="11" r="1.7"/><circle cx="17" cy="11" r="1.7"/>',
  glue: '<path d="M3 15c3-8 6-8 8-3s6 3 8-5"/><circle cx="3" cy="15" r="1.4"/><circle cx="19" cy="7" r="1.4"/><path d="M8 4l-2 3M14 4l2 3" opacity=".6"/>',
  swap: '<circle cx="5" cy="6" r="2"/><circle cx="17" cy="16" r="2"/><path d="M8 6h8l-2-2.5M14 18.5H6l2 2.5" /><path d="M16 6l-2 2.5M6 16l2-2.5"/>',
  morph: '<path d="M3 14C6 5 9 5 11 11s6 6 8-3"/><rect x="2" y="12" width="3.4" height="3.4"/><rect x="9.4" y="9.3" width="3.4" height="3.4"/><rect x="16.6" y="6" width="3.4" height="3.4"/>',
  adjust: '<path d="M11 3v16M3 11h16M11 3l-2.5 2.5M11 3l2.5 2.5M11 19l-2.5-2.5M11 19l2.5-2.5M3 11l2.5-2.5M3 11l2.5 2.5M19 11l-2.5-2.5M19 11l-2.5 2.5"/>',
  snap: '<path d="M3 7h16M3 15h16M7 3v16M15 3v16" opacity=".5"/><circle cx="7" cy="7" r="2.2"/>',
  stagger: '<path d="M3 5h8M5 9h8M7 13h8M9 17h8"/>',
  pace: '<path d="M3 17h16"/><path d="M4 14l2-6 2 6M10 14l2-6 2 6M16 14l1.5-4"/>',
  lengthen: '<path d="M3 11h16M6 7l-3 4 3 4M16 7l3 4-3 4"/>',
  shiftall: '<rect x="4" y="4" width="9" height="9" stroke-dasharray="2 2"/><path d="M9 9l9 9M14 18h4v-4"/>',
  match: '<circle cx="5" cy="5" r="1.6"/><circle cx="11" cy="5" r="1.6"/><circle cx="17" cy="5" r="1.6"/><circle cx="5" cy="17" r="1.6"/><circle cx="11" cy="17" r="1.6"/><circle cx="17" cy="17" r="1.6"/><path d="M5 7.5v7M11 7.5v7M17 7.5v7"/>',
  backwards: '<path d="M19 11H6M10 6l-5 5 5 5"/><path d="M3 4v14" stroke-dasharray="2 2"/>',
  seqpush: '<path d="M4 4v14M9 5v13M14 7v11M19 9v9" opacity=".7"/><path d="M3 20h16M15 17.5l3 2.5-3 2"/>',
  counter: '<path d="M4 18V8a3 3 0 016 0v10M12 4v10a3 3 0 006 0V4"/>',
  gate: '<path d="M4 18V5M4 18L17 12"/><circle cx="4" cy="18" r="1.8"/><path d="M12 4a9 9 0 013 2" stroke-dasharray="2 1.5"/>',
  gridd: '<path d="M3 3h16v16H3zM8.3 3v16M13.7 3v16M3 8.3h16M3 13.7h16"/>',
  tabed: '<path d="M3 6h6l1.5 2H19v10H3z"/><path d="M6 12h6"/>',
};
const ADD = [
  ['bezier', 'ベジェ', 'Y', SV.bezier, 'ベジェ曲線ツール', 'べじぇ ぺん ぺんつーる bezier かーぶ はんどる'],
  ['freeform', 'フリー', 'D', SV.freeform, 'フリーフォームツール', 'ふりー ふりーふぉーむ freeform ふでがき てがき ふりーはんど'],
  ['fill', '塗り', 'G', SV.fill, '塗りつぶしツール', 'ぬりつぶし ふぃる fill ふぃるど めんをうめる ひろがり'],
  ['point', 'ポイント', 'O', SV.point, 'ポイントツール', 'ぽいんと point いっこ ひとり おく'],
  ['polygon', '多角形', 'Q', SV.polygon, '多角形（輪郭）ツール', 'たかっけい ぽりごん polygon りんかく しかく さんかく'],
  ['spiral', '渦', 'W', SV.spiral, '渦巻きツール', 'うずまき らせん spiral ぐるぐる'],
  ['spotlight', 'スポット', 'T', SV.spotlight, 'スポットライト（円で選ぶ）', 'すぽっとらいと spotlight えんでえらぶ はんい'],
  ['profile', 'プロファイル', 'U', SV.profile, 'プロファイル（線の近くを選ぶ）', 'ぷろふぁいる profile せんのちかく なぞる'],
  ['knife', 'ナイフ', 'K', SV.knife, 'ナイフ（形を切る）', 'ないふ knife きる わける かっと'],
  ['float', 'フロート', 'X', SV.float, 'フロート（間隔を保って動かす）', 'ふろーと float かんかくをたもつ ひっぱる ろーぷ'],
  ['track', 'トラック', 'J', SV.track, 'トラック（描いた道で動かす）', 'とらっく track みちにそって いどう'],
];
for (const a of ADD) if (!TOOLS.some(t => t[0] === a[0])) TOOLS.push(a);
const MYT = new Set(ADD.map(a => a[0]));
const HINT = {
  bezier: 'ベジェ: クリックで点を置き、ドラッグで曲がり（ハンドル）を引く。ダブルクリック・Enter・「完了」で確定',
  freeform: 'フリーフォーム: なぞって描く。線の上に均等に並べます',
  fill: '塗りつぶし: 輪郭の角をクリックで置く（3点以上）。最初の点に戻る・ダブルクリック・Enter・「完了」で、中を格子状に並べます',
  point: 'ポイント: 人を選んでから、置きたい場所をクリック（複数選んだ場合は選んだ順に1人ずつ）',
  polygon: '多角形: 角をクリックで置く（3点以上）。最初の点に戻る・ダブルクリック・Enter・「完了」で、周りに並べます',
  spiral: '渦巻き: 中心から外側へドラッグ（回数は下で選べます）',
  spotlight: 'スポットライト: 中心から半径までドラッグ。円の中の人を選びます（Shift で追加）',
  profile: 'プロファイル: 線をなぞる。その近くにいる人を、線に沿った順で選びます',
  knife: 'ナイフ: 切りたい所（隣り合う2人のあいだ）をクリック。形が2つに分かれます',
  float: 'フロート: 人を2人以上選び、そのうちの1人をつかんで動かす。人どうしの間隔を保って追いかけます',
  track: 'トラック: 人を選び、動かしたい道をなぞる。終点まで、なぞった曲がりで動きます',
  circle: '',
};
const NEED_PREV = new Set(['track']);

// ================= 選択の履歴 =================
const hist = new JK.SelHistory(40);
let histLock = false;
const _updateSel = updateSel;
updateSel = function () {
  _updateSel();
  if (!histLock && R && R.data && sel.size) hist.push([...sel]);
  histBtns();
};
function histGo(dir) {
  const ids = dir < 0 ? hist.back() : hist.fwd();
  if (!ids) { say(dir < 0 ? 'これより前の選択はありません' : 'これより先の選択はありません'); return false; }
  histLock = true;
  try { sel.clear(); ids.forEach(i => { if (R.data.performers[i]) sel.add(i); }); updateSel(); drawCanvas(); } finally { histLock = false; }
  histBtns();
  say(`選択を${dir < 0 ? '戻しました' : '進めました'}（${sel.size}人）`);
  return true;
}
function histBtns() {
  const b = $$('dt-selback'), f = $$('dt-selfwd');
  if (b) b.disabled = !hist.canBack();
  if (f) f.disabled = !hist.canFwd();
}

// ================= ツールバー（#tools） =================
const ACT = [
  ['selback', '選択を戻す（Alt+[）', () => histGo(-1)],
  ['selfwd', '選択を進める（Alt+]）', () => histGo(1)],
  ['chips', 'セクション・楽器・奇数偶数などで選ぶ', () => OPS.chips.run()],
  ['recent', '最近の選択', () => OPS.recent.run()],
  ['more', '整える・つなぐ・伝統ドリルなどの操作', () => OPS.more.run()],
];
const _renderTools = renderTools;
renderTools = function () {
  _renderTools();
  const box = $$('tools'); if (!box) return;
  box.classList.add('dtgrid');
  box.querySelectorAll('button[data-tool]').forEach(b => { const id = b.dataset.tool; if (HINT[id]) b.title = `${(TOOLS.find(t => t[0] === id) || [])[4] || id}（${(window.scKeyLabel && scKeyLabel('tool-' + id)) || ''}）：${HINT[id]}`; });
  ACT.forEach(([id, t, fn]) => {
    const b = document.createElement('button');
    b.id = 'dt-' + id; b.className = 'dtact'; b.type = 'button'; b.title = t; b.setAttribute('aria-label', t);
    b.innerHTML = `<svg viewBox="0 0 22 22">${SV[id]}</svg>`;
    b.onclick = fn; box.appendChild(b);
  });
  histBtns(); optBar();
};
const _setTool = setTool;
setTool = function (t) {
  if (NEED_PREV.has(t) && ready() && curSet === 0) { say('このツールは最初のセットでは使えません（前のセットからの動きが必要です）'); return; }
  _setTool(t);
  gReset();
  if (MYT.has(t)) $$('info').textContent = HINT[t] + '（Esc でやめる）';
  else if (t === 'circle' && O.cmode !== 'circle') $$('info').textContent = (O.cmode === 'oval' ? 'だ円: 中心から角へドラッグ（横・縦の半径が決まります）' : '正多角形: 中心から頂点へドラッグ') + '（Esc でやめる）';
  optBar();
};
const _cancelDraw = cancelDraw;
cancelDraw = function () { _cancelDraw(); G = null; if (typeof gReset === 'function') gReset(true); };

// ================= 下に出す小さなオプションバー =================
let optEl_ = null;
function optEl() {
  if (optEl_) return optEl_;
  optEl_ = document.createElement('div'); optEl_.id = 'dtopt'; optEl_.setAttribute('role', 'toolbar'); optEl_.setAttribute('aria-label', 'ツールの設定');
  $$('canvaswrap').appendChild(optEl_);
  optEl_.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cm) { O.cmode = b.dataset.cm; setTool('circle'); return; }
    if (b.dataset.act === 'done') { finishG(null); return; }
    if (b.dataset.act === 'cancel') { gReset(); setTool('select'); return; }
    if (b.dataset.fsp != null) { O.fillSp = +b.dataset.fsp; optBar(); if (G) renderPrev(); return; }
    if (b.dataset.turns != null) { O.turns = +b.dataset.turns; optBar(); return; }
    if (b.dataset.ptol != null) { O.ptol = +b.dataset.ptol; optBar(); return; }
  });
  optEl_.addEventListener('change', e => { const t = e.target; if (t.id === 'dt-sides') { O.sides = Math.max(3, Math.min(16, Math.round(+t.value) || 5)); t.value = O.sides; } });
  return optEl_;
}
function optBar() {
  const el = optEl(), t = tool;
  if (!ready() || !(MYT.has(t) || t === 'circle')) { el.style.display = 'none'; return; }
  const chip = (attr, val, label, on) => `<button type="button" class="dtc${on ? ' on' : ''}" ${attr}="${val}">${label}</button>`;
  let h = '';
  if (t === 'circle') h += ['circle|円', 'oval|だ円', 'ngon|正多角形'].map(s => { const [v, n] = s.split('|'); return chip('data-cm', v, n, O.cmode === v); }).join('') + (O.cmode === 'ngon' ? `<label class="dtl">辺 <input id="dt-sides" type="number" min="3" max="16" value="${O.sides}"></label>` : '');
  if (t === 'fill') h += '<span class="dtl">間隔</span>' + [[0, '人数ぴったり'], [1, '1歩'], [2, '2歩'], [3, '3歩'], [4, '4歩']].map(([v, n]) => chip('data-fsp', v, n, O.fillSp === v)).join('');
  if (t === 'spiral') h += '<span class="dtl">回数</span>' + [[1, '1'], [1.5, '1.5'], [2, '2'], [3, '3'], [4, '4'], [-2, '逆2']].map(([v, n]) => chip('data-turns', v, n, O.turns === v)).join('');
  if (t === 'profile') h += '<span class="dtl">線からの幅</span>' + [[1, '1歩'], [2, '2歩'], [3, '3歩'], [5, '5歩']].map(([v, n]) => chip('data-ptol', v, n, O.ptol === v)).join('');
  if (['bezier', 'polygon', 'fill'].includes(t)) h += `<button type="button" class="dtc pri" data-act="done">完了</button>`;
  if (MYT.has(t)) h += `<button type="button" class="dtc" data-act="cancel">やめる</button>`;
  el.innerHTML = h || '';
  el.style.display = h ? 'flex' : 'none';
}

// ================= ドラッグ・クリックの受け付け =================
let G = null, lastClient = {clientX: 300, clientY: 300};
const act = new Set();
const mineNow = () => MYT.has(tool) || (tool === 'circle' && O.cmode !== 'circle');
const key = () => (tool === 'circle' ? O.cmode : tool);
const inSvg = e => !!(e.target && e.target.closest && e.target.closest('#svg'));
function gReset(soft) { G = null; if (layers && layers.draw) layers.draw.innerHTML = ''; try { hideGLabel(); } catch (e) { /* 無視 */ } if (!soft) optBar(); }
const styleOf = () => ({stroke: '#ffd23f', 'stroke-width': HND() * 0.16, fill: 'none', 'stroke-dasharray': `${HND() * 0.5} ${HND() * 0.3}`, 'pointer-events': 'none'});
const dot = (L, p, c, r) => FLD.el('circle', {cx: p[0], cy: FLD.Y(p[1]), r: HND() * (r || 0.45), fill: c || '#ffd23f', stroke: '#000', 'stroke-width': HND() * 0.08, 'pointer-events': 'none'}, L);
const pathD = (pts, close) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${FLD.Y(p[1])}`).join('') + (close ? 'Z' : '');
function bezPath(pts) {
  let d = '';
  for (let j = 0; j + 3 < pts.length; j += 3) d += (j ? '' : `M${pts[j][0]} ${FLD.Y(pts[j][1])}`) + `C${pts[j + 1][0]} ${FLD.Y(pts[j + 1][1])} ${pts[j + 2][0]} ${FLD.Y(pts[j + 2][1])} ${pts[j + 3][0]} ${FLD.Y(pts[j + 3][1])}`;
  return d;
}
function renderPrev(e) {
  if (!layers.draw || !G || !FLD) return;
  const L = layers.draw, st = styleOf(), el = FLD.el, Y = FLD.Y; L.innerHTML = '';
  let label = '';
  const t = G.t;
  if (t === 'bezier') {
    const an = G.anchors.map(a => ({p: a.p, h: a.h})), cur = G.cur && (!G.pressed || !G.anchors.length) ? G.cur : null;
    const list = an.concat(cur ? [{p: cur, h: null}] : []);
    if (list.length >= 2) { const pts = JK.bezierPts(list); el('path', Object.assign({d: bezPath(pts)}, st), L); }
    G.anchors.forEach(a => { if (a.h) { el('line', Object.assign({x1: a.p[0], y1: Y(a.p[1]), x2: a.h[0], y2: Y(a.h[1])}, st, {'stroke-dasharray': 'none', 'stroke-width': HND() * 0.08}), L); dot(L, a.h, '#fff', 0.28); const m = [2 * a.p[0] - a.h[0], 2 * a.p[1] - a.h[1]]; el('line', Object.assign({x1: a.p[0], y1: Y(a.p[1]), x2: m[0], y2: Y(m[1])}, st, {'stroke-dasharray': 'none', 'stroke-width': HND() * 0.08, opacity: 0.5}), L); dot(L, m, '#fff', 0.2); } dot(L, a.p); });
    label = `${G.anchors.length}点（ダブルクリックか Enter で完了）`;
  } else if (t === 'polygon' || t === 'fill') {
    const pts = G.pts.concat(G.cur ? [G.cur] : []);
    if (pts.length >= 2) el('path', Object.assign({d: pathD(pts, pts.length >= 3)}, st), L);
    G.pts.forEach((p, i) => dot(L, p, i === 0 ? '#7CFC9a' : '#ffd23f'));
    if (t === 'fill' && G.pts.length >= 3) {
      const n = sel.size || 0, poly = G.pts, sp = O.fillSp ? O.fillSp * U() : null;
      let r = null;
      if (n > 0) r = JK.fillPositions(poly, sp, n); else if (sp) r = JK.fillLattice(poly, sp);
      if (Array.isArray(r)) { r.forEach(p => el('circle', {cx: p[0], cy: Y(p[1]), r: HND() * 0.3, fill: '#ffd23f', opacity: 0.8, 'pointer-events': 'none'}, L)); label = `${r.length}点${n ? '（' + n + '人ぶん）' : ''}`; }
      else if (typeof r === 'string') label = r;
    } else label = `${G.pts.length}点（3点以上で完了できます）`;
  } else if (t === 'freeform' || t === 'profile' || t === 'track') {
    el('path', Object.assign({d: pathD(G.stroke)}, st), L);
    if (t === 'profile' && G.stroke.length > 1) {
      const line = JK.rdp(G.stroke, 0.1), ids = JK.profile(curPos(), line, O.ptol * U());
      ids.forEach(i => { const p = curPos()[i]; el('circle', {cx: p[0], cy: Y(p[1]), r: HND() * 0.75, fill: 'none', stroke: '#ffd23f', 'stroke-width': HND() * 0.14, 'pointer-events': 'none'}, L); });
      label = `${ids.length}人`;
    }
    if (t === 'track') { const pl = JK.trackPlan(JK.rdp(G.stroke, 0.1)); if (pl) label = `移動 ${fmt(pl.dx / U())}, ${fmt(pl.dy / U())} ${uName() === '歩' ? '歩' : '歩'}${pl.bend ? '　曲がり ' + Math.round(pl.bend) + '°' : ''}`; }
    if (t === 'freeform') { const sh = JK.freeformShape(G.stroke, {}); label = sh ? (sh.kind === 'line' ? '直線になります' : `曲線（${sh.pts.length}点）に均等に並べます`) : ''; }
  } else if (t === 'spiral' || t === 'oval' || t === 'ngon' || t === 'spotlight') {
    const a = G.a, b = G.b, r = dist(a, b);
    if (t === 'spiral') { const pts = []; const turns = O.turns, r1 = r, r0 = r / 5, a0 = Math.atan2(b[1] - a[1], b[0] - a[0]); for (let j = 0; j <= 80; j++) { const f = j / 80, ang = a0 + turns * 2 * Math.PI * f, rr = r0 + (r1 - r0) * f; pts.push([a[0] + rr * Math.cos(ang), a[1] + rr * Math.sin(ang)]); } el('path', Object.assign({d: pathD(pts)}, st), L); dot(L, a); label = `半径 ${fmt(r / U())}歩`; }
    else if (t === 'oval') { const rx = Math.max(0.3, Math.abs(b[0] - a[0])), ry = Math.max(0.3, Math.abs(b[1] - a[1])); el('ellipse', Object.assign({cx: a[0], cy: Y(a[1]), rx, ry}, st), L); dot(L, a); label = `横 ${fmt(rx / U())}歩 × 縦 ${fmt(ry / U())}歩`; }
    else if (t === 'ngon') { const rot = dg(Math.atan2(b[1] - a[1], b[0] - a[0])); el('path', Object.assign({d: pathD(JK.ngonPts(a, r, O.sides, rot), true)}, st), L); dot(L, a); label = `正${O.sides}角形 半径 ${fmt(r / U())}歩`; }
    else { el('circle', Object.assign({cx: a[0], cy: Y(a[1]), r}, st), L); const ids = JK.spotlight(curPos(), a, r); ids.forEach(i => { const p = curPos()[i]; el('circle', {cx: p[0], cy: Y(p[1]), r: HND() * 0.75, fill: 'none', stroke: '#ffd23f', 'stroke-width': HND() * 0.14, 'pointer-events': 'none'}, L); }); label = `${ids.length}人`; }
  } else if (t === 'float') {
    if (G.moves) G.moves.forEach(p => dot(L, p, '#7CFC9a', 0.5));
    label = G.moves ? `${G.moves.size}人が間隔を保って動きます` : '';
  } else if (t === 'knife') {
    if (G.hit) { const q = G.hit.at; el('path', {d: `M${q[0] - HND()} ${Y(q[1]) - HND()}L${q[0] + HND()} ${Y(q[1]) + HND()}M${q[0] - HND()} ${Y(q[1]) + HND()}L${q[0] + HND()} ${Y(q[1]) - HND()}`, stroke: '#ff5d5d', 'stroke-width': HND() * 0.22, 'stroke-linecap': 'round', 'pointer-events': 'none'}, L); label = 'ここで切る'; }
  }
  if (e && label) showGLabel(label, e);
}
function knifeHover(p) {
  const k = kNow(), t = JK.knifeTarget(M, R, k, p, HND() * 2.5);
  if (!t) return null;
  const ms = JK.membersInSlotOrder(R, k, t.si), pos = curPos(), a = pos[ms[t.cutAfter - 1]], b = pos[ms[t.cutAfter]];
  return Object.assign({at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]}, t);
}
const cw = $$('canvaswrap');
cw.addEventListener('pointerdown', e => {
  act.add(e.pointerId);
  if (act.size > 1) { if (G && !G.pts && !G.anchors) gReset(); return; }          // 2本指 = 拡大・移動に任せる
  if (!mineNow() || !inSvg(e) || e.button !== 0 || !ready()) return;
  e.stopPropagation(); e.stopImmediatePropagation(); e.preventDefault();
  if (playT !== null || playing) exitScrub();
  $$('whopop').style.display = 'none'; pendingDraw = null;
  lastClient = {clientX: e.clientX, clientY: e.clientY};
  const raw = toField(e), p = snapPt(raw, e), t = key();
  const pressed = {x: e.clientX, y: e.clientY};
  if (t === 'bezier') {
    if (!G) G = {t, anchors: [], cur: p};
    G.pressed = pressed; G.anchors.push({p, h: null}); G.cur = p; renderPrev(e); return;
  }
  if (t === 'polygon' || t === 'fill') {
    if (!G) G = {t, pts: [], cur: p};
    G.pressed = pressed; G.cur = p; return;                                         // 点は指を離したとき（スクロール・拡大と区別）
  }
  if (t === 'point' || t === 'knife') { G = {t, a: p, pressed, hit: t === 'knife' ? knifeHover(p) : null}; renderPrev(e); return; }
  if (t === 'freeform' || t === 'profile' || t === 'track') {
    if (t === 'track' && !selIds().length) { say('先に動かしたい人を選んでください'); return; }
    G = {t, stroke: [raw], pressed}; return;
  }
  if (t === 'float') {
    const ids = selIds(); if (ids.length < 2) { say('2人以上選んでから、そのうちの1人をつかんで動かします'); return; }
    const pos = curPos(); let best = -1, bd = HND() * 2.6;
    ids.forEach(i => { const d = dist(pos[i], raw); if (d < bd) { bd = d; best = i; } });
    if (best < 0) { say('選んだ人のうちの1人をつかんでください'); return; }
    G = {t, ids, grab: best, pressed, a: raw, b: raw, moves: null}; return;
  }
  G = {t, a: p, b: p, pressed};                                                      // spiral / oval / ngon / spotlight
  if (t === 'spotlight') G.add = e.shiftKey || e.ctrlKey || e.metaKey || O.add;
  renderPrev(e);
}, true);
window.addEventListener('pointermove', e => {
  if (!G || !ready()) { if (!G && tool === 'knife' && ready() && inSvg(e) && act.size <= 1) { const h = knifeHover(toField(e)); if (layers.draw) { G = null; layers.draw.innerHTML = ''; if (h) { G = {t: 'knife', hover: true, hit: h}; renderPrev(e); G = null; } } } return; }
  if (!G.hover && !G.pressed && !G.pts && !G.anchors) return;
  const raw = toField(e), p = snapPt(raw, e);
  lastClient = {clientX: e.clientX, clientY: e.clientY};
  const t = G.t;
  if (t === 'bezier') { G.cur = p; const a = G.anchors[G.anchors.length - 1]; if (G.pressed && a && dist(p, a.p) > HND() * 0.4) a.h = p; }
  else if (t === 'polygon' || t === 'fill') G.cur = p;
  else if (t === 'freeform' || t === 'profile' || t === 'track') { const l = G.stroke[G.stroke.length - 1]; if (dist(l, raw) > HND() * 0.18) G.stroke.push(raw); }
  else if (t === 'float') { G.b = raw; G.moves = JK.floatRope(curPos(), G.ids, G.grab, snapPt(raw, e)); }
  else if (t === 'knife') { G.hit = knifeHover(raw); }
  else if (G.pressed) G.b = p;
  renderPrev(e);
}, true);
window.addEventListener('pointerup', e => {
  act.delete(e.pointerId);
  if (!G || !ready()) return;
  const t = G.t, moved = G.pressed ? Math.hypot(e.clientX - G.pressed.x, e.clientY - G.pressed.y) : 0;
  lastClient = {clientX: e.clientX, clientY: e.clientY};
  if (t === 'bezier') { G.pressed = null; renderPrev(e); return; }
  if (t === 'polygon' || t === 'fill') {
    if (!G.pressed) return;
    G.pressed = null;
    if (moved > 10) return;
    const p = G.cur;
    if (G.pts.length >= 3 && dist(p, G.pts[0]) <= HND() * 1.2) { finishG(e); return; }
    if (!G.pts.length || dist(p, G.pts[G.pts.length - 1]) > 0.05) G.pts.push(p);
    renderPrev(e); return;
  }
  const d = G; G = null; layers.draw.innerHTML = ''; try { hideGLabel(); } catch (x) { /* 無視 */ }
  if (t === 'point') return doPoint(d.a);
  if (t === 'knife') { const h = knifeHover(d.a) || d.hit; return doKnife(h); }
  if (t === 'freeform') return doFreeform(d.stroke, e);
  if (t === 'profile') return doProfile(d.stroke);
  if (t === 'track') return doTrack(d.stroke);
  if (t === 'float') return doFloat(d);
  if (t === 'spotlight') return doSpot(d);
  if (t === 'spiral' || t === 'oval' || t === 'ngon') return doShapeDrag(d, e);
}, true);
window.addEventListener('pointercancel', e => { act.delete(e.pointerId); if (G && !G.pts && !G.anchors) gReset(); }, true);
cw.addEventListener('dblclick', e => { if (G && (G.pts || G.anchors) && inSvg(e)) { e.preventDefault(); e.stopPropagation(); finishG(e); } }, true);
window.addEventListener('keydown', e => {
  if (e.key === 'Enter' && G && (G.pts || G.anchors) && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); e.stopImmediatePropagation(); finishG(null); }
  else if (e.key === 'Escape' && G) gReset();
}, true);

function finishG(e) {
  if (!G) { if (MYT.has(tool) && ['bezier', 'polygon', 'fill'].includes(tool)) say('点を置いてから完了してください'); return; }
  const d = G, ev = e && e.clientX != null ? e : lastClient, t = d.t;
  let shape = null;
  if (t === 'bezier') {
    const an = [];
    d.anchors.forEach(a => { const l = an[an.length - 1]; if (!l || dist(l.p, a.p) > 0.2) an.push({p: a.p, h: a.h}); });
    if (an.length < 2) { say('点を2つ以上置いてください'); return; }
    shape = {kind: 'bezier', pts: JK.bezierPts(an).map(S2)};
  } else {
    let pts = d.pts.slice(); if (pts.length >= 2 && dist(pts[pts.length - 1], pts[0]) < 0.05) pts.pop();
    if (pts.length < 3) { say('3点以上で囲んでください'); return; }
    if (JK.polyArea(pts) < 1e-6) { say('3点が一直線です。輪郭が面になるように置いてください'); return; }
    shape = t === 'polygon' ? {kind: 'polygon', pts: pts.map(S2)} : {kind: 'fill', pts: pts.map(S2), spacing: O.fillSp ? fmt(O.fillSp * U()) : null};
  }
  gReset();
  finishDraw({kind: 'dt', shape}, ev);
}
function doFreeform(stroke, e) {
  const sh = JK.freeformShape(stroke, {});
  if (!sh) { say('短すぎます。もう少し長くなぞってください'); return; }
  const shape = sh.kind === 'line' ? {kind: 'line', a: S2(sh.a), b: S2(sh.b)} : {kind: 'curve', pts: sh.pts.map(S2)};
  finishDraw({kind: 'dt', shape}, e);
}
function doShapeDrag(d, e) {
  const a = d.a, b = d.b, r = dist(a, b);
  if (r < 0.5) { say('小さすぎます。もう少し大きくドラッグしてください'); return; }
  let shape;
  if (d.t === 'spiral') shape = {kind: 'spiral', c: S2(a), r0: fmt(r / 5), r1: fmt(r), turns: String(O.turns), start: fmt(dg(Math.atan2(b[1] - a[1], b[0] - a[0])))};
  else if (d.t === 'oval') { const rx = Math.max(0.5, Math.abs(b[0] - a[0])), ry = Math.max(0.5, Math.abs(b[1] - a[1])); shape = {kind: 'oval', c: S2(a), rx: fmt(rx), ry: fmt(ry), start: null}; }
  else shape = {kind: 'polygon', pts: JK.ngonPts(a, r, O.sides, dg(Math.atan2(b[1] - a[1], b[0] - a[0]))).map(S2)};
  finishDraw({kind: 'dt', shape}, e);
}
function doSpot(d) {
  const r = dist(d.a, d.b);
  if (r < 0.3) return;
  const ids = JK.spotlight(curPos(), d.a, r);
  if (!d.add) sel.clear();
  ids.forEach(i => sel.add(i));
  updateSel(); drawCanvas();
  say(ids.length ? `円の中の${ids.length}人を選びました` : '円の中に人がいません');
}
function doProfile(stroke) {
  if (stroke.length < 2) return;
  const ids = JK.profile(curPos(), JK.rdp(stroke, 0.1), O.ptol * U());
  sel.clear(); ids.forEach(i => sel.add(i)); updateSel(); drawCanvas();
  say(ids.length ? `線の近くの${ids.length}人を選びました（線に沿った順）` : '線の近くに人がいません。幅を広げてみてください');
}
function doPoint(p) {
  const ids = selIds();
  if (!ids.length) { say('先に置きたい人を選んでください'); return; }
  const k = kNow(), i = ids[0];
  JK.setPos(M, R, k, i, p[0], p[1]);
  if (ids.length > 1) sel.delete(i);
  edited(true); updateSel(); drawCanvas();
  say(ids.length > 1 ? `${R.data.performers[i].id} を置きました。あと${ids.length - 1}人（選んだ順に置きます）` : `${R.data.performers[i].id} を置きました`);
}
function doKnife(h) {
  if (!h) { say('隣り合う2人のあいだをクリックしてください（直線・弧・円・曲線などの形で使えます）'); return; }
  const r = JK.knifeAt(M, R, kNow(), h.si, h.cutAfter);
  if (!r.ok) { say(r.error); return; }
  edited(true); say(r.exact ? '形を2つに切りました（位置はそのまま）' : '形を2つに切りました（曲線は点を引き継いで分けています）');
}
function doFloat(d) {
  const to = d.moves; if (!to || !to.size) return;
  JK.applyMoves(M, R, kNow(), to);
  edited(true); say(`${to.size}人を間隔を保って動かしました`);
}
function doTrack(stroke) {
  const ids = selIds(), plan = JK.trackPlan(JK.rdp(stroke, 0.1));
  if (!ids.length) { say('先に動かしたい人を選んでください'); return; }
  if (!plan) { say('短すぎます。動かしたい道をもう少し長くなぞってください'); return; }
  const k = kNow(), pos = curPos();
  ids.forEach(i => JK.setPos(M, R, k, i, pos[i][0] + plan.dx, pos[i][1] + plan.dy, k > 0 && plan.bend ? {bend: String(plan.bend)} : undefined));
  edited(true); say(`${ids.length}人を動かしました${k > 0 && plan.bend ? '（なぞった曲がりで）' : ''}`);
}

// ================= 操作パネル =================
const PN = {el: null, key: null, upd: null};
function panelEl() {
  if (PN.el) return PN.el;
  const d = document.createElement('div'); d.id = 'dtpanel'; d.setAttribute('role', 'dialog'); d.style.display = 'none';
  $$('canvaswrap').appendChild(d); PN.el = d; return d;
}
function closePanel() { if (PN.el) PN.el.style.display = 'none'; PN.key = null; PN.upd = null; }
function openPanel(key, title, body, bind, upd) {
  if (!ready()) return null;
  const el = panelEl();
  el.innerHTML = `<div class="dth"><b>${title}</b><button type="button" class="dtx" aria-label="閉じる">×</button></div><div class="dtb">${body}</div>`;
  el.style.display = 'block'; el.scrollTop = 0;
  el.querySelector('.dtx').onclick = closePanel;
  PN.key = key; PN.upd = upd || null;
  if (bind) bind(el);
  if (upd) upd();
  return el;
}
const _drawCanvas = drawCanvas;
drawCanvas = function (a) { syncCustomGrid(); _drawCanvas(a); if (PN.upd && PN.el && PN.el.style.display !== 'none') { try { PN.upd(); } catch (e) { /* 無視 */ } } };
const rowH = (label, inner, cls) => `<label class="dtr ${cls || ''}"><span>${label}</span>${inner}</label>`;
const numH = (id, v, step, min, max) => `<input id="${id}" type="number" inputmode="decimal" step="${step || 'any'}" value="${v}"${min != null ? ` min="${min}"` : ''}${max != null ? ` max="${max}"` : ''}>`;
const btnH = (id, t, cls) => `<button type="button" id="${id}" class="dtb2 ${cls || ''}">${t}</button>`;
const val = id => { const v = parseFloat($$(id).value); return isFinite(v) ? v : NaN; };
function commit(r, msg) {
  if (!r || !r.ok) { say((r && r.error) || 'できませんでした', 'warn'); return false; }
  edited(true); if (msg) say(typeof msg === 'function' ? msg(r) : msg); return true;
}
const needSel = (n, what) => { if (selIds().length < n) { say(n === 1 ? `先に${what || '動かす人'}を選んでください` : `${n}人以上選んでください${what ? '（' + what + '）' : ''}`); return false; } return true; };
const idsOrAll = () => { const s = selIds(); return s.length ? s : R.data.performers.map((_, i) => i); };

const OPS = {};
const op = (id, name, run, o) => { OPS[id] = Object.assign({id, name, run}, o || {}); };

// ---- つなぐ・切る・入れ替え・モーフ ----
op('glue', 'つなぐ（グルー）', () => {
  if (!ready() || !needSel(2, 'つなげる人')) return;
  commit(JK.glue(M, R, kNow(), selIds()), r => r.exact ? `${selIds().length}人を1つの形にまとめました` : `${selIds().length}人を1本の曲線にまとめました（位置は同じ）`);
}, {icon: 'glue', kw: 'ぐるー glue つなぐ くっつける まとめる 接着 ひとつにする', need: 'sel2', desc: '選んだ人を、位置のまま1つの形（1本の曲線や折れ線）にまとめます'});
op('swap', '2人の位置を入れ替える', () => {
  if (!ready()) return;
  const ids = selIds(); if (ids.length !== 2) { say('ちょうど2人を選んでください'); return; }
  JK.applyMoves(M, R, kNow(), JK.swapMoves(curPos(), ids[0], ids[1]));
  edited(true); say(`${R.data.performers[ids[0]].id} と ${R.data.performers[ids[1]].id} の位置を入れ替えました`);
}, {icon: 'swap', kw: 'いれかえ いれかえる すわっぷ swap こうかん', need: 'sel2', desc: 'ちょうど2人を選んで、位置を入れ替えます'});
op('morph', 'モーフ（ハンドルで形を整える）', () => {
  if (!ready()) return;
  const k = kNow(), set = M.sets[k], mem = R.members[k] || [];
  const aligned = set.stmts.length === mem.length;
  let si = -1;
  if (aligned && curStmt >= 0 && set.stmts[curStmt] && !['attr', 'at', 'same', 'follow'].includes(set.stmts[curStmt].shape.kind)) si = curStmt;
  if (si < 0 && aligned && selIds().length) { const s = new Set(selIds()); si = set.stmts.findIndex((st, j) => !['attr', 'at', 'same', 'follow'].includes(st.shape.kind) && mem[j] && mem[j].length >= 3 && mem[j].every(i => s.has(i)) && s.size === mem[j].length); }
  let ids, st = null;
  if (si >= 0) { st = set.stmts[si]; ids = JK.membersInSlotOrder(R, k, si); }
  else { ids = selIds(); if (ids.length < 3) { say('3人以上の形（または3人以上の選択）が必要です'); return; } ids = JK.chainOrder(curPos(), ids); }
  if (st && ['curve', 'bezier', 'poly'].includes(st.shape.kind)) { curStmt = si; tool = 'select'; renderTools(); showTab && showTab('pset'); renderPanels(); drawCanvas(); say('すでに曲線です。ハンドル（■）をドラッグすると、人の位置が均等に並び直ります'); return; }
  const n = Math.max(3, Math.min(8, Math.round(ids.length / 3) + 2)), pos = curPos(), pts = [];
  for (let j = 0; j < n; j++) pts.push(S2(pos[ids[Math.round(j * (ids.length - 1) / (n - 1))]]));
  if (st) { st.shape = {kind: 'curve', pts}; st.xf = []; st.assign = 'keep'; st.group = JK.groupOf(R.data, ids); }
  else { const ns = JK.addPositional(M, R, k, ids, JK.groupOf(R.data, ids), {kind: 'curve', pts}); ns.assign = 'keep'; }
  edited(true);
  say(`曲線（ハンドル${n}個）に変えました。ハンドル（■）をドラッグすると、人の位置が均等に並び直ります`);
}, {icon: 'morph', kw: 'もーふ morph へんけい はんどる ぐにゃっと かたちをととのえる', need: 'show', desc: 'いまの形（または選んだ人）を少ないハンドルの曲線にして、ドラッグで形を整えられるようにします'});

// ---- 前の形に合わせる・前に書き足す ----
op('match', '前の形に合わせて割り当てる', () => {
  if (!ready()) return;
  const k = kNow(); if (k < 1) { say('最初のセットには、合わせる前の形がありません'); return; }
  const D = R.data, prev = D.sets[k - 1].pos, cur = D.sets[k].pos, mem = R.members[k] || [], set = M.sets[k], s = new Set(selIds());
  if (set.stmts.length !== mem.length) { say('この形はまだ合わせられません（先に整理してください）'); return; }
  let n = 0;
  set.stmts.forEach((st, si) => {
    if (['attr', 'same', 'at', 'follow'].includes(st.shape.kind) || JK.isIndividual(st)) return;
    const m = mem[si]; if (!m || m.length < 2) return;
    if (s.size && !m.every(i => s.has(i))) return;
    const ms = JK.membersInSlotOrder(R, k, si), a = cur[ms[0]], b = cur[ms[ms.length - 1]];
    const ord = JK.matchOrder(prev, ms, [b[0] - a[0], b[1] - a[1]]);
    st.group = JK.groupOf(D, ord); st.assign = 'keep'; n++;
  });
  if (!n) { say('合わせられる形がありません（選んだ人が1つの形に入っているか確認してください）'); return; }
  edited(true); say(`${n}つの形で、前の並びの順に割り当てました（ぶつからない動きになります）`);
}, {icon: 'match', kw: 'まっちんぐ matching ふぉーむ まえのかたち じゅんばん わりあて あわせる', need: 'show', desc: '前の隊形での並び順のとおりに、新しい形の席へ割り当てます'});
op('backwards', '前に書き足す（ライティング・バックワード）', () => {
  if (!ready()) return;
  const k = kNow(), name = M.sets[k].name;
  if (!commit(JK.writeBackwards(M, R, k, {}), r => `セット ${name} の前に「${r.name}」を作りました。ここから動かして、前の隊形を作ります`)) return;
  curStmt = -1;
}, {icon: 'backwards', kw: 'ばっくわーど backwards うしろから まえにかく さかのぼる まえのせっと', need: 'show', desc: 'いまの形をそのまま、いまのセットの前に新しいセットとして置きます'});

// ---- 押す・微調整 ----
op('adjust', '押す・微調整（アジャスター）', () => {
  openPanel('adjust', '押す・微調整', `
    ${rowH('1回に動かす量（歩）', numH('dt-amt', O_.amt, 0.25, 0.05, 99))}
    <div class="dtchips">${[0.25, 0.5, 1, 2, 4, 8].map(v => `<button type="button" class="dtc" data-amt="${v}">${v}</button>`).join('')}</div>
    <label class="dtk"><input type="checkbox" id="dt-mir"${O_.mirror ? ' checked' : ''}> 左右ミラー（中心から左右に開く・閉じる）</label>
    <div class="dtpad"><span></span>${btnH('dt-up', '奥へ ↑')}<span></span>${btnH('dt-lf', O_.mirror ? '← 閉じる' : '← 下手へ')}<span class="dtc0" id="dt-cnt">選んだ人</span>${btnH('dt-rt', O_.mirror ? '開く →' : '上手へ →')}<span></span>${btnH('dt-dn', '手前 ↓')}<span></span></div>
    <div class="dtn" id="dt-adjn"></div>`, el => {
    const amt = () => { const v = val('dt-amt'); return v > 0 ? v : 1; };
    el.querySelectorAll('[data-amt]').forEach(b => b.onclick = () => { $$('dt-amt').value = b.dataset.amt; O_.amt = +b.dataset.amt; });
    $$('dt-amt').onchange = () => { O_.amt = amt(); };
    $$('dt-mir').onchange = () => { O_.mirror = $$('dt-mir').checked; OPS.adjust.run(); };
    const go = (sx, sy) => { if (!needSel(1)) return; const ids = selIds(), a = amt() * U(); const cx = O_.mirror ? (curPos()[ids[0]][0] * 0 + ids.reduce((s, i) => s + curPos()[i][0], 0) / ids.length) : undefined; JK.applyMoves(M, R, kNow(), JK.pushMoves(curPos(), ids, {dx: sx * a, dy: sy * a, mirror: O_.mirror, cx})); edited(true); };
    $$('dt-up').onclick = () => go(0, 1); $$('dt-dn').onclick = () => go(0, -1); $$('dt-lf').onclick = () => go(-1, 0); $$('dt-rt').onclick = () => go(1, 0);
  }, () => { const n = $$('dt-adjn'); if (n) n.textContent = selIds().length ? `${selIds().length}人を選んでいます。ミラーは、選んだ人の中心から左右に開く・閉じる動きです` : '先に動かす人を選んでください'; });
}, {icon: 'adjust', kw: 'あじゃすたー adjuster ぷっしゅ push びちょうせい ずらす すうち ちょっとだけ', need: 'show', desc: '選んだ人を、歩数を決めて上下左右に動かします。左右ミラーで中心から開く・閉じるもできます'});
const O_ = {amt: 1, mirror: false};

// ---- 吸着 ----
op('snapto', '吸着（グリッド・5mポイント・ポイントから整数歩）', () => {
  openPanel('snapto', '位置をそろえる（吸着）', `
    <div class="dtn">${selIds().length ? selIds().length + '人を' : '選んでいないので全員を'}そろえます</div>
    <div class="dtlist">
      <button type="button" class="dtb2" data-m="grid">マス目にそろえる</button>
      <button type="button" class="dtb2" data-m="step">最寄りの${isFB() ? '8歩' : '5m'}ポイントからの歩数が整数になるよう</button>
      <button type="button" class="dtb2" data-m="point">最寄りの${isFB() ? '8歩' : '5m'}ポイントに</button>
    </div>
    ${rowH('マス目（歩）', numH('dt-sg', O_.sg, 0.25, 0.05, 99))}`, el => {
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const m = b.dataset.m, ids = idsOrAll(), g = Math.max(0.05, val('dt-sg') || 1); O_.sg = g;
      const nearest = (x, y) => FLD.nearestPoint(x, y);
      const mv = JK.snapMoves(curPos(), ids, m, {unit: U(), grid: m === 'grid' ? g * U() : 0.5, nearest});
      let n = 0; for (const [i, p] of mv) { const q = curPos()[i]; if (dist(p, q) > 0.0005) n++; else mv.delete(i); }
      if (!n) { say('すでにそろっています'); return; }
      JK.applyMoves(M, R, kNow(), mv); edited(true); say(`${n}人の位置をそろえました`);
    });
  });
}, {icon: 'snap', kw: 'すなっぷ snap そろえる きゅうちゃく ぐりっど ごめーとる ごめーとるぽいんと せいすうほ', need: 'show', desc: '選んだ人（なければ全員）をマス目や5mポイントにそろえます'});
O_.sg = 1;

// ---- スタッガー ----
op('stagger', 'スタッガー（波のように時間差をつける）', () => {
  const k = kNow(); if (k < 1) { say('最初のセットには移動がありません。2つ目以降のセットで使ってください'); return; }
  openPanel('stagger', 'スタッガー', `
    <div class="dtn" id="dt-stn"></div>
    ${rowH('順番', `<select id="dt-sto">${JK.ORDERS.map(([v, n]) => `<option value="${v}"${O_.sto === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`)}
    ${rowH('1人ごとの遅れ（カウント）', numH('dt-std', O_.std, 0.25, 0.25, 32))}
    ${rowH('着き方', `<select id="dt-stm"><option value="ripple"${O_.stm === 'ripple' ? ' selected' : ''}>波（全員が同じ時間かけて動く）</option><option value="arrive"${O_.stm === 'arrive' ? ' selected' : ''}>出発だけずらす（着くのはそろう）</option></select>`)}
    ${btnH('dt-stgo', '時間差をつける', 'pri')}`, el => {
    $$('dt-stgo').onclick = () => {
      const ids = idsOrAll(); if (ids.length < 2) { say('2人以上が必要です'); return; }
      O_.sto = $$('dt-sto').value; O_.std = Math.max(0.25, val('dt-std') || 1); O_.stm = $$('dt-stm').value;
      const kk = kNow(), cnt = JK.numOf(M.sets[kk].counts);
      const plan = JK.staggerPlan(JK.orderIds(R.data.sets[kk].pos, ids, O_.sto), {counts: cnt, delay: O_.std, mode: O_.stm});
      if (!plan.ok) { say(plan.error); return; }
      const pos = R.data.sets[kk].pos;
      plan.items.forEach(it => JK.setPos(M, R, kk, it.id, pos[it.id][0], pos[it.id][1], {wait: String(it.wait), within: String(it.within)}));
      edited(true); say(`${ids.length}人に時間差をつけました（${plan.delay}カウントずつ${plan.clamped ? '。カウントに収まるよう短くしました' : ''}）`);
    };
  }, () => { const n = $$('dt-stn'); if (n) n.textContent = `${selIds().length ? selIds().length + '人' : '選んでいないので全員'}・このセットの移動 ${fmt(JK.numOf(M.sets[kNow()].counts))} カウント`; });
}, {icon: 'stagger', kw: 'すたっがー stagger なみ じかんさ ずらして でる リップル ripple', need: 'show', desc: '並んだ順に、出発を少しずつ遅らせます（wait で表します）'});
O_.sto = 'lr'; O_.std = 1; O_.stm = 'ripple';

// ---- ペース・トランジションの長さ ----
op('pace', 'ペース（歩幅からカウント数を決める）', () => {
  const k = kNow(); if (k < 1) { say('最初のセットには移動がありません'); return; }
  const calc = kk => JK.pacePlan(R.data, kk, JK.paceUnit(R.data.field, O_.pn));
  openPanel('pace', 'ペース（Nカウントで5m）', `
    <div class="dtn">${isFB() ? '8歩（5ヤード）' : '5m'}を何カウントで歩くか（歩幅）を決めると、移動に必要なカウント数が出ます</div>
    ${rowH(isFB() ? '8歩を' : '5mを', `<select id="dt-pn">${[4, 6, 8, 10, 12, 16].map(v => `<option value="${v}"${O_.pn === v ? ' selected' : ''}>${v} カウント（${v}-to-5）</option>`).join('')}</select>`)}
    ${rowH('カウントを切り上げる単位', `<select id="dt-pm"><option value="1">1</option><option value="2">2</option><option value="4">4</option><option value="8">8</option></select>`)}
    <div class="dtn" id="dt-pres"></div>
    ${btnH('dt-pgo', 'このセットに合わせる', 'pri')}${btnH('dt-pall', '全セットに合わせる')}`, el => {
    $$('dt-pn').onchange = () => { O_.pn = +$$('dt-pn').value; PN.upd && PN.upd(); };
    $$('dt-pm').onchange = () => PN.upd && PN.upd();
    const apply = all => {
      const o = {multiple: +$$('dt-pm').value || 1}; let n = 0;
      for (let kk = all ? 1 : kNow(); kk < (all ? M.sets.length : kNow() + 1); kk++) {
        if (kk < 1) continue;
        const r = JK.pacePlan(R.data, kk, JK.paceUnit(R.data.field, O_.pn), o);
        if (r.ok && r.moves && isFinite(JK.numOf(M.sets[kk].counts))) { M.sets[kk].counts = String(r.counts); n++; }
      }
      if (!n) { say('変えられるセットがありません（動きがない、またはカウントが式です）'); return; }
      edited(true); say(`${n}つのセットのカウント数を、${O_.pn}-to-5 の歩幅に合わせました`);
    };
    $$('dt-pgo').onclick = () => apply(false); $$('dt-pall').onclick = () => apply(true);
  }, () => {
    const n = $$('dt-pres'); if (!n) return;
    const kk = kNow(), r = JK.pacePlan(R.data, kk, JK.paceUnit(R.data.field, O_.pn), {multiple: +($$('dt-pm') || {value: 1}).value || 1});
    n.textContent = !r.ok ? r.error : !r.moves ? 'このセットには動きがありません' : `いちばん長く動く人（${R.data.performers[r.who].id}）に合わせて ${r.counts} カウント（いまは ${fmt(JK.numOf(M.sets[kk].counts))}）`;
  });
}, {icon: 'pace', kw: 'ぺーす pace ほはば あゆみ とぅーふぁいぶ to-5 かうんとをけいさん きょり', need: 'show', desc: '「8カウントで5m」などの歩幅から、移動に必要なカウント数を計算して入れます'});
O_.pn = 8;
op('lengthen', '移動を長く・短くする', () => {
  const k = kNow(); if (k < 1) { say('最初のセットには移動がありません'); return; }
  openPanel('lengthen', '移動の長さ', `
    <div class="dtn" id="dt-lgn"></div>
    <div class="dtchips">${[-4, -2, -1, 1, 2, 4].map(v => `<button type="button" class="dtc" data-d="${v}">${v > 0 ? '+' : ''}${v}</button>`).join('')}</div>
    ${rowH('好きな量（カウント）', numH('dt-lgd', 2, 0.5))}
    ${btnH('dt-lgg', '変える', 'pri')}
    <label class="dtk"><input type="checkbox" id="dt-lgk"${O_.keep ? ' checked' : ''}> セット全体の長さは変えない（ホールドを逆に増減）</label>`, el => {
    const go = d => { if (!d) return; O_.keep = $$('dt-lgk').checked; commit(JK.lengthenTransition(M, kNow(), d, O_.keep), r => `移動を ${fmt(r.counts)} カウントにしました（終わりの位置はそのまま）`); };
    el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => go(+b.dataset.d));
    $$('dt-lgg').onclick = () => go(val('dt-lgd'));
  }, () => { const n = $$('dt-lgn'); if (n) { const s = M.sets[kNow()]; n.textContent = `いま: 移動 ${fmt(JK.numOf(s.counts))} カウント／ホールド ${fmt(JK.numOf(s.hold) || 0)}`; } });
}, {icon: 'lengthen', kw: 'ながく みじかく れんぐせん しょーとん lengthen shorten いどうをのばす かうんとをふやす', need: 'show', desc: '終わりの位置を変えずに、移動のカウント数を増減します'});
O_.keep = false;

// ---- 全員をずらす ----
op('shiftall', '全員をずらす（全セット）', () => {
  openPanel('shiftall', '全員をずらす', `
    <div class="dtn">すべてのセットの形を、同じだけ動かします（ショー全体の位置合わせ）</div>
    ${rowH('横（歩）上手＋', numH('dt-sx', 0, 0.5))}${rowH('縦（歩）奥＋', numH('dt-sy', 0, 0.5))}
    ${btnH('dt-sgo', 'ずらす', 'pri')}`, () => {
    $$('dt-sgo').onclick = () => { const dx = (val('dt-sx') || 0) * U(), dy = (val('dt-sy') || 0) * U(); commit(JK.shiftAll(M, dx, dy), r => `全セットの形（${r.stmts}か所）をずらしました`); };
  });
}, {icon: 'shiftall', kw: 'ぜんいんをずらす しふと shift all まるごと ぜんたい いち', need: 'show', desc: 'ショー全体を、まるごと上下左右に動かします'});

// ---- 伝統ドリル ----
const dirSel = id => `<select id="${id}">${JK.DIR_NAMES.map(([v, n]) => `<option value="${v}"${O_.dir === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
O_.dir = 'back';
op('seqpush', 'シークエンシャル・プッシュ', () => {
  const k = kNow(); if (k < 1) { say('最初のセットには移動がありません'); return; }
  openPanel('seqpush', 'シークエンシャル・プッシュ', `
    <div class="dtn">進む向きの先頭の列から順に、出発を遅らせます（列ごと）</div>
    ${rowH('進む向き', dirSel('dt-sqd'))}${rowH('1列ごとの遅れ（カウント）', numH('dt-sqe', O_.sqe, 0.25, 0.25, 32))}
    ${rowH('着き方', `<select id="dt-sqm"><option value="ripple">波（全員が同じ時間かけて動く）</option><option value="arrive">出発だけずらす（着くのはそろう）</option></select>`)}
    ${btnH('dt-sqg', '適用', 'pri')}`, () => {
    $$('dt-sqg').onclick = () => {
      const ids = idsOrAll(), kk = kNow(); O_.dir = $$('dt-sqd').value; O_.sqe = Math.max(0.25, val('dt-sqe') || 1);
      const basis = (R.data.sets[kk - 1] || R.data.sets[kk]).pos, groups = JK.rankGroups(basis, ids, O_.dir, 0.4 * U() / (isFB() ? 1 : 0.625));
      const r = JK.sequentialPush(groups, {counts: JK.numOf(M.sets[kk].counts), delay: O_.sqe, mode: $$('dt-sqm').value});
      if (!r.ok) { say(r.error); return; }
      const pos = R.data.sets[kk].pos;
      r.items.forEach(it => JK.setPos(M, R, kk, it.id, pos[it.id][0], pos[it.id][1], {wait: String(it.wait), within: String(it.within)}));
      edited(true); say(`${r.ranks}列に順番の時間差をつけました（${r.delay}カウントずつ）`);
    };
  });
}, {icon: 'seqpush', kw: 'しーくえんしゃる ぷっしゅ sequential push じゅんばんにでる れつごと ずらす でんとう', need: 'show', desc: '列ごとに、前の列から順に出発をずらします'});
O_.sqe = 2;
op('countermarch', 'カウンターマーチ', () => {
  const k = kNow(); if (k < 1) { say('最初のセットには移動がありません'); return; }
  openPanel('cm', 'カウンターマーチ', `
    <div class="dtn">縦に並んだ列が、先頭から折り返して、隣の列との間の道を戻ります。前のセットの並びが元になります</div>
    ${rowH('進む向き', dirSel('dt-cmd'))}
    ${rowH('折り返す側', `<select id="dt-cms"><option value="r">進行方向の右</option><option value="l">進行方向の左</option></select>`)}
    ${btnH('dt-cmg', '適用', 'pri')}`, () => {
    $$('dt-cmg').onclick = () => { if (!needSel(2, '縦に並んだ人たち')) return; O_.dir = $$('dt-cmd').value; commit(JK.counterMarch(M, R, kNow(), selIds(), {dir: O_.dir, side: $$('dt-cms').value}), r => `${r.files}列をカウンターマーチにしました`); };
  });
}, {icon: 'counter', kw: 'かうんたーまーち counter march おりかえす れつ ぱれーど', need: 'show', desc: '選んだ列が折り返して、列と列のあいだを戻ります'});
op('gate', 'ゲート（扉のように回る）', () => {
  const k = kNow(); if (k < 1) { say('最初のセットには移動がありません'); return; }
  openPanel('gate', 'ゲート', `
    <div class="dtn">1列の人が、片方の端を軸に、扉のように回ります（前のセットの並びが元です）</div>
    ${rowH('軸にする端', `<select id="dt-gp"><option value="first">並びの始め</option><option value="last">並びの終わり</option></select>`)}
    ${rowH('回る角度（反時計回りが正）', numH('dt-ga', 90, 15))}
    ${btnH('dt-gg', '適用', 'pri')}`, () => {
    $$('dt-gg').onclick = () => { if (!needSel(3, '1列に並んだ人たち')) return; commit(JK.gate(M, R, kNow(), selIds(), {pivot: $$('dt-gp').value, angle: val('dt-ga') || 90}), r => `${r.pivot} を軸に ${r.angle}° 回します`); };
  });
}, {icon: 'gate', kw: 'げーと gate とびら かいてん ひらく ゲート おうぎ', need: 'show', desc: '1列が片方の端を軸に、扉のように回ります'});

// ---- 自分の格子・ページタブ ----
op('griddesign', '自分の格子（グリッドデザイナー）', () => {
  const g = M.grid || {sp: isFB() ? 4 : 1, ox: 0, oy: 0, color: '#ffd23f'};
  openPanel('grid', '格子をデザインする', `
    <div class="dtn">このショーだけの格子線を、好きな間隔・原点・色で引きます。吸着で「自分の格子」を選ぶと、ドラッグがこの線にそろいます</div>
    ${rowH(`間隔（${uName()}）`, numH('dt-gsp', fmt(g.sp), 0.25, 0.1, 50))}
    <div class="dtchips">${(isFB() ? [1, 2, 4, 8] : [0.5, 1, 2.5, 5]).map(v => `<button type="button" class="dtc" data-sp="${v}">${v}${uName()}</button>`).join('')}<button type="button" class="dtc" data-sp="${fmt(U())}">1歩</button></div>
    ${rowH(`原点 横（${uName()}）`, numH('dt-gox', fmt(g.ox || 0), 0.25))}${rowH(`原点 縦（${uName()}）`, numH('dt-goy', fmt(g.oy || 0), 0.25))}
    ${rowH('色', `<input id="dt-gcol" type="color" value="${/^#[0-9a-f]{6}$/i.test(g.color || '') ? g.color : '#ffd23f'}">`)}
    ${btnH('dt-ggo', '格子を引く', 'pri')}${btnH('dt-gsn', '吸着も自分の格子に')}${btnH('dt-gno', '格子を消す')}`, el => {
    el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { $$('dt-gsp').value = b.dataset.sp; });
    $$('dt-ggo').onclick = () => { const sp = val('dt-gsp'); if (!(sp >= 0.1 && sp <= 50)) { say('間隔は 0.1〜50 の数にしてください'); return; } JK.setGrid(M, {sp, ox: val('dt-gox') || 0, oy: val('dt-goy') || 0, color: $$('dt-gcol').value}); edited(true); say('自分の格子を引きました'); };
    $$('dt-gsn').onclick = () => { if (!M.grid) { say('先に「格子を引く」を押してください'); return; } syncSnapOpt(); $$('snap').value = 'grid'; say('吸着を自分の格子にしました'); };
    $$('dt-gno').onclick = () => { if (!M.grid) { say('格子はありません'); return; } JK.setGrid(M, null); edited(true); say('自分の格子を消しました'); };
  });
}, {icon: 'gridd', kw: 'ぐりっど でざいなー grid designer じぶんのこうし かんかく げんてん いろ ますめ', need: 'show', desc: 'ショー専用の格子線（間隔・原点・色）を引き、吸着にも使えます'});
op('tabs', 'ページタブ（記号と色）', () => {
  const k = kNow();
  openPanel('tab', 'ページタブ', `
    <div class="dtn" id="dt-tbn"></div>
    ${rowH('記号（リハーサルマーク）', `<input id="dt-tbl" type="text" maxlength="4" placeholder="A, B, 1…" value="${esc(M.sets[k].letter || '')}">`)}
    <div class="dtchips">${['', 'A', 'B', 'C', 'D', 'E', 'F'].map(v => `<button type="button" class="dtc" data-l="${v}">${v || 'なし'}</button>`).join('')}</div>
    ${rowH('タブの色', `<input id="dt-tbc" type="color" value="${/^#[0-9a-f]{6}$/i.test(M.sets[k].tabcolor || '') ? M.sets[k].tabcolor : '#3b82f6'}">`)}
    <div class="dtchips">${['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'].map(c => `<button type="button" class="dtc dtsw" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}<button type="button" class="dtc" data-c="">色なし</button></div>
    ${btnH('dt-tbg', 'このセットに付ける', 'pri')}`, el => {
    el.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { $$('dt-tbl').value = b.dataset.l; });
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { if (b.dataset.c) $$('dt-tbc').value = b.dataset.c; else $$('dt-tbc').dataset.none = '1'; if (b.dataset.c) delete $$('dt-tbc').dataset.none; });
    $$('dt-tbg').onclick = () => { const kk = kNow(), l = $$('dt-tbl').value.trim().replace(/[\s"{}]/g, ''), c = $$('dt-tbc').dataset.none ? null : $$('dt-tbc').value; JK.setTab(M, kk, {letter: l || null, color: c}); edited(true); say(`セット ${M.sets[kk].name} のタブを更新しました`); };
  }, () => { const n = $$('dt-tbn'); if (n) n.textContent = `セット ${M.sets[kNow()].name} のタブ。タイムラインに記号と色が出ます`; });
}, {icon: 'tabed', kw: 'ぺーじたぶ たぶ tab かくにんきごう りはーさるまーく ばーしーぐな ふぁいる いろ きごう めも', need: 'show', desc: 'セットのタブに、記号（A, B…）と色をつけます。タイムラインに出ます'});

// ---- 選ぶ ----
op('chips', 'セクション・楽器・奇数偶数で選ぶ', () => {
  if (!ready()) return;
  const chips = JK.selectChips(R.data, curPos());
  openPanel('chips', 'まとめて選ぶ', `
    <label class="dtk"><input type="checkbox" id="dt-cadd"${O.add ? ' checked' : ''}> いまの選択に足す</label>
    <div class="dtchips">${chips.map(c => `<button type="button" class="dtc dtchip" data-c="${c.id}"${c.color ? ` style="border-left:5px solid ${c.color}"` : ''}>${esc(c.label)}<small>${c.ids.length}</small></button>`).join('')}</div>`, el => {
    $$('dt-cadd').onchange = () => { O.add = $$('dt-cadd').checked; };
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      const c = chips.find(x => x.id === b.dataset.c); if (!c) return;
      if (!O.add) sel.clear(); c.ids.forEach(i => sel.add(i)); updateSel(); drawCanvas(); say(`${c.label}（${c.ids.length}人）を選びました`);
    });
  });
}, {icon: 'chips', kw: 'ちっぷ くいっくせれくと せくしょん がっき きかん もっかん だきゅうき きすう ぐうすう まえ うしろ ひだり みぎ しぼりこみ', need: 'show', desc: 'セクション・楽器の系統・奇数番／偶数番・前後左右の半分でまとめて選びます'});
op('recent', '最近の選択を選び直す', () => {
  if (!ready()) return;
  const rec = hist.recent(8).filter(a => a.length >= 1);
  if (!rec.length) { say('まだ選択の履歴がありません'); return; }
  const D = R.data, nm = a => a.slice(0, 4).map(i => D.performers[i] ? D.performers[i].id : '?').join(', ') + (a.length > 4 ? ' …' : '');
  openPanel('recent', '最近の選択', `<div class="dtlist">${rec.map((a, j) => `<button type="button" class="dtb2" data-r="${j}">${a.length}人　<small>${esc(nm(a))}</small></button>`).join('')}</div>`, el => {
    el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const a = rec[+b.dataset.r]; sel.clear(); a.forEach(i => { if (D.performers[i]) sel.add(i); }); updateSel(); drawCanvas(); say(`${sel.size}人を選びました`); });
  });
}, {icon: 'recent', kw: 'さいきん recent せんたくれきし まえにえらんだ もういちど ひすとりー', need: 'show', desc: '最近選んだ人の組を、もう一度選びます'});
op('selback', '選択を戻す', () => { histGo(-1); }, {icon: 'selback', kw: 'せんたくをもどす せんたくれきし ひすとりー back ひとつまえのせんたく', need: 'show', desc: '一つ前の選択に戻します'});
op('selfwd', '選択を進める', () => { histGo(1); }, {icon: 'selfwd', kw: 'せんたくをすすめる せんたくれきし forward ひとつさきのせんたく', need: 'show', desc: '戻した選択を、一つ先へ進めます'});

// ---- まとめのメニュー ----
const SHORT = {chips: 'まとめて選ぶ', recent: '最近の選択', selback: '選択を戻す', selfwd: '選択を進める', glue: 'つなぐ', swap: '入れ替え', morph: 'モーフ', match: '前の形に合わせる', backwards: '前に書き足す',
  adjust: '押す・微調整', snapto: '吸着', stagger: 'スタッガー', pace: 'ペース', lengthen: '長さを変える', shiftall: '全員ずらし', seqpush: '順次プッシュ', countermarch: 'カウンターマーチ', gate: 'ゲート', griddesign: '自分の格子', tabs: 'ページタブ'};
const MENU = [
  ['選ぶ', ['chips', 'recent', 'selback', 'selfwd']],
  ['つなぐ・切る・整える', ['glue', 'swap', 'morph', 'match', 'backwards']],
  ['動かす', ['adjust', 'snapto', 'stagger', 'pace', 'lengthen', 'shiftall']],
  ['伝統ドリル', ['seqpush', 'countermarch', 'gate']],
  ['ショーの設定', ['griddesign', 'tabs']],
];
op('more', '整えるメニュー', () => {
  openPanel('more', '整える・つなぐ', MENU.map(([t, ids]) => `<div class="dtsec">${t}</div><div class="dtgrid2">${ids.map(id => `<button type="button" class="dtmi" data-op="${id}" title="${esc(OPS[id].desc || '')}"><svg viewBox="0 0 22 22">${SV[OPS[id].icon] || ''}</svg><span>${SHORT[id] || OPS[id].name}</span></button>`).join('')}</div>`).join(''), el => {
    el.querySelectorAll('[data-op]').forEach(b => b.onclick = () => { const o = OPS[b.dataset.op]; closePanel(); o.run(); });
  });
}, {icon: 'more', kw: 'めにゅー もっと その他 いろいろ へんしゅう ぜんぶ いちらん', need: 'show', desc: '選ぶ・つなぐ・動かす・伝統ドリル・格子などの操作の一覧'});

// ================= 自分の格子（描画・吸着） =================
function syncCustomGrid() {
  if (!window.jkField || !jkField.cfg) return;
  const g = M && M.grid && M.grid.sp > 0 ? {sp: M.grid.sp, ox: M.grid.ox || 0, oy: M.grid.oy || 0, color: M.grid.color || null} : null;
  const key = JSON.stringify(g);
  if (jkField.cfg._cu !== key) { jkField.cfg._cu = key; jkField.cfg.custom = g; if (FLD && FLD.redraw) { try { FLD.redraw(); } catch (e) { /* 無視 */ } } }
  syncSnapOpt();
}
function syncSnapOpt() {
  const sn = $$('snap'); if (!sn) return;
  const has = [...sn.options].some(o => o.value === 'grid');
  if (M && M.grid && M.grid.sp > 0) { if (!has) { const o = document.createElement('option'); o.value = 'grid'; o.textContent = '自分の格子'; sn.insertBefore(o, sn.lastElementChild); } }
  else if (has) { if (sn.value === 'grid') sn.value = '0.5'; [...sn.options].find(o => o.value === 'grid').remove(); }
}
const _syncGridUI = syncGridUI;
syncGridUI = function () { _syncGridUI(); syncSnapOpt(); };
window.JKDT_snap = function (v, ax) {
  const g = M && M.grid; if (!g || !(g.sp > 0)) return null;
  const o = (ax === 1 ? g.oy : g.ox) || 0;
  return Math.round(((Math.round((v - o) / g.sp) * g.sp + o)) * 1000) / 1000;
};

// ================= タイムラインのタブ（記号・色） =================
const _renderTimeline = renderTimeline;
renderTimeline = function () {
  _renderTimeline();
  if (!M) return;
  document.querySelectorAll('#tltrack .tlb[data-k]').forEach(b => {
    const s = M.sets[+b.dataset.k]; if (!s) return;
    if (s.tabcolor) { b.style.borderTop = `4px solid ${s.tabcolor}`; b.style.setProperty('--dttab', s.tabcolor); }
    if (s.letter) { const i = document.createElement('i'); i.className = 'dtlet'; i.textContent = s.letter; if (s.tabcolor) i.style.background = s.tabcolor; b.appendChild(i); b.title = (b.title || '') + `\n記号 ${s.letter}`; }
  });
};

// ================= 見た目 =================
const css = document.createElement('style');
css.textContent = `
#tools.dtgrid{display:grid;grid-template-columns:repeat(2,34px);max-height:calc(100% - 20px);overflow-y:auto;scrollbar-width:thin}
#tools.dtgrid button.dtact{color:#9fb4d8}
#tools.dtgrid button.dtact:disabled{opacity:.35}
#dtopt{position:absolute;left:50%;top:8px;transform:translateX(-50%);z-index:4;display:none;flex-wrap:wrap;gap:4px;align-items:center;justify-content:center;max-width:min(92%,640px);background:#1c1f25f0;border:1px solid var(--line);border-radius:9px;padding:5px 7px;box-shadow:0 2px 10px #0006}
#dtopt .dtl,#dtpanel .dtl{font-size:11px;color:var(--mut,#9aa3b2)}
.dtc{min-height:28px;padding:2px 9px;border-radius:14px;font-size:12px;border:1px solid var(--line);background:#252a33;color:inherit;cursor:pointer}
.dtc.on,.dtc.pri{background:var(--blue);border-color:var(--blue);color:#fff}
.dtc small{margin-left:4px;opacity:.7}
.dtsw{width:28px;padding:0}
#dtopt input[type=number]{width:52px}
#dtpanel{position:absolute;left:92px;top:10px;width:310px;max-height:calc(100% - 24px);overflow-y:auto;z-index:6;background:#1c1f25f7;border:1px solid var(--line);border-radius:10px;box-shadow:0 4px 18px #0008;color:var(--fg,#e6e9ef)}
#dtpanel .dth{display:flex;align-items:center;justify-content:space-between;padding:8px 10px 4px;font-size:13px;position:sticky;top:0;background:#1c1f25;border-radius:10px 10px 0 0}
#dtpanel .dtx{width:30px;height:30px;font-size:18px;line-height:1;padding:0}
#dtpanel .dtb{padding:4px 10px 10px;display:flex;flex-direction:column;gap:7px}
#dtpanel .dtn{font-size:11.5px;color:var(--mut,#9aa3b2);line-height:1.45}
#dtpanel .dtr{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px}
#dtpanel .dtr input,#dtpanel .dtr select{width:140px;min-height:30px}
#dtpanel .dtr input[type=color]{width:64px;padding:1px}
#dtpanel .dtk{font-size:12px;display:flex;gap:6px;align-items:center}
#dtpanel .dtchips{display:flex;flex-wrap:wrap;gap:5px}
#dtpanel .dtlist{display:flex;flex-direction:column;gap:5px}
#dtpanel .dtb2{min-height:34px;padding:4px 10px;border-radius:8px;font-size:12.5px;text-align:left;border:1px solid var(--line);background:#252a33;color:inherit;cursor:pointer}
#dtpanel .dtb2.pri{background:var(--blue);border-color:var(--blue);color:#fff;text-align:center}
#dtpanel .dtb2:disabled{opacity:.4}
#dtpanel .dtpad{display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;align-items:center;text-align:center}
#dtpanel .dtc0{font-size:11px;color:var(--mut,#9aa3b2)}
#dtpanel .dtsec{font-size:11px;color:var(--mut,#9aa3b2);margin-top:4px}
#dtpanel .dtgrid2{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
#dtpanel .dtmi{min-width:0;overflow:hidden;display:flex;flex-direction:column;align-items:center;gap:2px;min-height:58px;padding:5px 3px;border-radius:8px;border:1px solid var(--line);background:#252a33;color:inherit;font-size:10.5px;line-height:1.2;text-align:center;cursor:pointer}
#dtpanel .dtmi svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.dtlet{position:absolute;right:2px;top:-1px;min-width:14px;height:14px;padding:0 3px;border-radius:7px;background:#3b82f6;color:#fff;font:700 10px/14px sans-serif;text-align:center;font-style:normal;pointer-events:none}
.tlb{position:relative}
.mp #dtpanel{position:fixed;left:0;right:0;bottom:0;top:auto;width:auto;max-height:58vh;border-radius:14px 14px 0 0;z-index:80;padding-bottom:env(safe-area-inset-bottom)}
.mp #tools.dtgrid{display:flex;overflow-x:auto;overflow-y:hidden;max-height:none;max-width:100%}
.mp #tools.dtgrid button{flex:none}
.mp #dtopt{top:auto;bottom:6px;max-width:96%}
.mp .dtc{min-height:44px;min-width:44px;padding:2px 12px}
.mp #dtpanel .dtr input,.mp #dtpanel .dtr select{min-height:42px;font-size:16px}
.mp #dtpanel .dtb2,.mp #dtpanel .dtmi{min-height:44px}
`;
document.head.appendChild(css);

// ================= ショートカット・コマンド検索への登録 =================
window.jkDtActions = function (def, IC) {
  Object.keys(SV).forEach(k => { if (!IC[k]) IC[k] = SV[k]; });
  const sh = (id, name, keys, o, fn) => def(id, name, o.group || 'sel', keys, Object.assign({need: 'show', run: fn}, o));
  sh('sel-back', '選択を戻す（履歴）', ['Alt+['], {icon: 'selback', kw: OPS.selback.kw, group: 'sel'}, () => { histGo(-1); });
  sh('sel-fwd', '選択を進める（履歴）', ['Alt+]'], {icon: 'selfwd', kw: OPS.selfwd.kw, group: 'sel'}, () => { histGo(1); });
  const items = [
    ['chips', ['Alt+Q'], 'sel'], ['recent', ['Alt+R'], 'sel'],
    ['glue', ['Alt+G'], 'mov'], ['swap', ['Alt+X'], 'mov'], ['morph', ['Alt+M'], 'mov'], ['match', [], 'mov'], ['backwards', ['Alt+B'], 'set'],
    ['adjust', ['Alt+J'], 'mov'], ['snapto', ['Alt+S'], 'mov'], ['stagger', [], 'mov'], ['pace', [], 'set'], ['lengthen', [], 'set'], ['shiftall', [], 'mov'],
    ['seqpush', [], 'mov'], ['countermarch', [], 'mov'], ['gate', [], 'mov'], ['griddesign', [], 'view'], ['tabs', [], 'set'], ['more', ['Alt+E'], 'mov'],
  ];
  items.forEach(([id, keys, group]) => { const o = OPS[id]; def('dt-' + id, o.name, group, keys, {icon: o.icon, kw: o.kw, need: o.need || 'show', run: () => { o.run(); }}); });
};

window.JKDT_UI = {ops: OPS, hist, histGo, O, openPanel, closePanel, say, finishG, optBar, MYT};
// 起動時: 道具箱を作り直して、新しいボタンを出す
try { if ($$('tools')) renderTools(); } catch (e) { /* 起動順の都合で失敗しても、のちの renderTools で出る */ }
}());
