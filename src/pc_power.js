// PC の便利機能（マウス＋キーボード向け）の画面側。計算は src/pc_power_core.js（JKPC）。デスクトップ専用: スマホ（html.mp）では何もしない。
//   1 移動・拡大（ホイール・Space/中ボタンドラッグ・ミニマップ）  2 定規・ガイド・スマートガイド・計測・座標表示  3 整列と配分  4 選択（条件式・名前つき・ロック/隠す/ソロ）
//   5 見せ方（残像・移動線・歩幅の色・ホバーカード・2セット比較）  6 履歴・スナップショット・ドロップ・最近のファイル・自動保存  7 CSV/PNG/SVG・名簿の取り込み
//   8 まとめて編集・数値変換  9 別窓の3D・発表モード  10 メモ・カウント計算・Alt+矢印・押している間だけのツール
// editor.html の関数は、あとから包んで使う（updateSel と同じ作り）: drawCanvas / moveSelected / recordEdit / updatePlayhead / adoptLocal。
// 画面の置き場所は window.jkUI（パネル・メニュー・ステータス）があればそこへ。なければ、小さな浮かぶパネルとメニューで代用する。
// 操作はすべて「操作の表」（shortcuts.js）に登録する（window.jkPcActions）。ショートカット一覧・コマンド検索に出る。
(function () {
'use strict';
const P = window.JKPC;
if (!P || typeof R === 'undefined' || typeof sel === 'undefined' || typeof drawCanvas !== 'function') return;
const doc = document, html = doc.documentElement;
// reports.js / clinic.js は const 宣言なので window の持ち物ではない（名前で直接見る）
const JKR = typeof JKReports !== 'undefined' ? JKReports : null, JKC = typeof JKClinic !== 'undefined' ? JKClinic : null;
const $$ = id => doc.getElementById(id);
const isMob = () => html.classList.contains('mp');
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 使えない環境 */ } };
const E = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ready = () => !!(M && R && R.data && FLD && R.data.sets.length === M.sets.length);
const kNow = () => Math.min(curSet, R.data.sets.length - 1);
const selIds = () => [...sel].filter(i => R && R.data && R.data.performers[i]).sort((a, b) => a - b);
const cssv = (n, d) => d;
const rad = d => d * Math.PI / 180;
const r2 = v => Math.round(v * 100) / 100;
const r1 = v => Math.round(v * 10) / 10;
const fnum = v => { const t = Math.round(v * 100) / 100; return Number.isInteger(t) ? String(t) : String(t); };
function toast(msg, kind, o) {
  o = o || {};
  if (typeof window.scToast === 'function') return window.scToast(msg, Object.assign({kind: kind || 'ok'}, o));
  if (window.jkUI && jkUI.toast) return jkUI.toast(msg, kind || 'ok');
  const i = $$('info'); if (i) i.textContent = msg;
}
const say = m => { const i = $$('info'); if (i) i.textContent = m; };
// ひとつの関数を、あとから包む（editor.html の関数宣言は window の持ち物なので、差し替えれば呼び出し側にも効く）
function wrapFn(name, make) {
  const o = window[name];
  if (typeof o !== 'function' || o.__pc) return false;
  const w = make(o); w.__pc = true; window[name] = w; return true;
}

// ================================================================ 設定とショーごとの記憶
const SKEY = 'jk_pc_v1';
const S0 = {minimap: false, rulers: false, rulerUnit: 'm', guideSnap: true, smartLines: true, smartSnap: false, onion: false, onionPrev: 1, onionNext: 1, paths: false, pathScope: 'in', pathLabels: false,
  heat: false, hover: true, spring: true, springMs: 350, autosaveSec: 0, measureKeep: true, compare: -1, spaceHand: true, guides: true, shows: {}};
let S = Object.assign({}, S0);
try { Object.assign(S, JSON.parse(lsGet(SKEY) || '{}')); } catch (e) { /* 壊れていたら既定 */ }
if (!S.shows || typeof S.shows !== 'object') S.shows = {};
function saveS() {
  const keys = Object.keys(S.shows); if (keys.length > 40) for (const k of keys.slice(0, keys.length - 40)) delete S.shows[k];
  lsSet(SKEY, JSON.stringify(S));
}
const showKey = () => (R && R.data && R.data.name) || '';
function SH() {
  const k = showKey(), o = S.shows[k] || (S.shows[k] = {});
  for (const f of ['locked', 'hidden', 'solo', 'named', 'guides', 'measures']) if (!Array.isArray(o[f])) o[f] = [];
  return o;
}
// ID（tp3 など）で持っているので、人数が変わっても使える。番号の集合にして返す
function idxSet(list) { const m = new Map(R.data.performers.map((p, i) => [p.id, i])); return new Set(list.map(n => m.get(n)).filter(i => i != null)); }
const lockedSet = () => (ready() ? idxSet(SH().locked) : new Set());
function hiddenSet() {
  if (!ready()) return new Set();
  const h = idxSet(SH().hidden), so = idxSet(SH().solo);
  if (so.size) R.data.performers.forEach((_, i) => { if (!so.has(i)) h.add(i); });
  return h;
}
const idOf = i => R.data.performers[i].id;

// ================================================================ 画面の置き場所（jkUI があれば使い、なければ代用）
const HOST = {panels: [], menus: [], status: [], mode: 'pending', floatEl: null};
function hostPanel(p) { HOST.panels.push(p); if (HOST.mode === 'jkui') jkReg(p); else if (HOST.mode === 'fallback') fbRefresh(); }
function hostMenu(m) { HOST.menus.push(m); if (HOST.mode === 'jkui') jkMenu(m); else if (HOST.mode === 'fallback') fbRefresh(); }
function hostStatus(s) { HOST.status.push(s); if (HOST.mode === 'jkui') jkStat(s); else if (HOST.mode === 'fallback') fbStatus(); }
function jkReg(p) {
  if (isMob()) return;      // スマホ（html.mp）には、何も足さない
  jkUI.registerPanel({id: p.id, title: p.title, icon: p.icon || 'tool', where: p.where || 'inspector', adv: !!p.adv, render: c => p.render(c), onShow: () => { if (p.onShow) p.onShow(); }});
}
function jkMenu(m) {
  // 操作の表（shortcuts.js）に載せたものは、グループごとに自動でメニューへ入る（pcui.js）。重複させない
  if (m.shortcutId) return;
  jkUI.registerMenuItem({menu: m.menu, id: m.id, label: m.label, action: m.action, shortcutId: m.shortcutId, icon: m.icon, when: m.when, sep: m.sep, adv: m.adv});
}
function jkStat(s) {
  if (isMob()) return;
  if (s.only === 'fallback') return;      // pcui.js のステータスバーが、すでにカーソル位置を出している
  jkUI.registerStatus({id: s.id, render: s.render, align: s.align || 'left', title: s.title, onClick: s.onClick});
}
function chooseHost() {
  // pcui.js（jkUI を画面に結びつける側）がまだ読まれていなければ、浮かぶパネルで代用する
  const bound = !!(window.jkUI && jkUI._q && jkUI._q.bound);
  HOST.mode = bound ? 'jkui' : 'fallback';
  if (HOST.mode === 'jkui') { HOST.panels.forEach(jkReg); HOST.menus.forEach(jkMenu); HOST.status.forEach(jkStat); }
  else fbInit();
  if (HOST.pendingOpen) { const id = HOST.pendingOpen; HOST.pendingOpen = null; setTimeout(() => openPanel(id), 0); }
}
function startHost() {
  if (!window.jkUI || !jkUI.onReady) { HOST.mode = 'fallback'; fbInit(); return; }
  let done = false;
  jkUI.onReady(() => { if (done) return; done = true; HOST.mode = 'pending'; chooseHost(); });
  // 結びつけが来なければ（pcui.js なし）、少し待って代用に切り替える
  setTimeout(() => { if (!done && HOST.mode === 'pending') { done = true; chooseHost(); } }, 900);
}
// ---- 代用: 浮かぶパネル（タブ）＋ 「便利」ボタンのメニュー ----
function fbInit() {
  if (isMob() || HOST.floatEl) return;
  const wrap = $$('canvaswrap') || doc.body;
  const btn = doc.createElement('button'); btn.type = 'button'; btn.id = 'pcp-fbbtn'; btn.className = 'pcp-fbbtn'; btn.textContent = '便利'; btn.title = 'PC の便利機能（整列・選択・見せ方・履歴・データ）';
  wrap.appendChild(btn);
  const box = doc.createElement('div'); box.id = 'pcp-fbmenu'; box.className = 'pcp-menu'; box.hidden = true; doc.body.appendChild(box);
  const win = doc.createElement('div'); win.id = 'pcp-fbwin'; win.className = 'pcp-win'; win.hidden = true;
  win.innerHTML = '<div class="pcp-wh"><b>PC の便利機能</b><span class="pcp-tabs"></span><button type="button" class="pcp-x" aria-label="閉じる">×</button></div><div class="pcp-wb"></div>';
  doc.body.appendChild(win);
  HOST.floatEl = win; HOST.menuEl = box; HOST.curPanel = null;
  btn.onclick = e => { e.stopPropagation(); box.hidden = !box.hidden; if (!box.hidden) { fbMenuFill(); const r = btn.getBoundingClientRect(); box.style.left = Math.max(8, Math.min(innerWidth - 270, r.right - 260)) + 'px'; box.style.top = r.bottom + 6 + 'px'; } };
  doc.addEventListener('pointerdown', e => { if (!box.hidden && !e.target.closest('#pcp-fbmenu,#pcp-fbbtn')) box.hidden = true; });
  win.querySelector('.pcp-x').onclick = () => { win.hidden = true; };
  let drag = null; const head = win.querySelector('.pcp-wh');
  head.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; const r = win.getBoundingClientRect(); drag = {dx: e.clientX - r.left, dy: e.clientY - r.top}; head.setPointerCapture(e.pointerId); });
  head.addEventListener('pointermove', e => { if (!drag) return; win.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - drag.dx)) + 'px'; win.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - drag.dy)) + 'px'; win.style.right = 'auto'; });
  head.addEventListener('pointerup', () => { drag = null; });
  fbRefresh(); fbStatus();
}
function fbRefresh() {
  if (!HOST.floatEl) return;
  const tabs = HOST.floatEl.querySelector('.pcp-tabs');
  tabs.innerHTML = HOST.panels.map(p => `<button type="button" data-pid="${p.id}" class="${HOST.curPanel === p.id ? 'on' : ''}">${E(p.title)}</button>`).join('');
  tabs.onclick = e => { const b = e.target.closest('[data-pid]'); if (b) fbOpen(b.dataset.pid); };
}
function fbOpen(id) {
  if (!HOST.floatEl) return false;
  const p = HOST.panels.find(x => x.id === id); if (!p) return false;
  HOST.curPanel = id; HOST.floatEl.hidden = false;
  const body = HOST.floatEl.querySelector('.pcp-wb'); body.textContent = '';
  const r = p.render(body); if (r instanceof Node) body.appendChild(r); else if (typeof r === 'string') body.innerHTML = r;
  if (p.onShow) p.onShow();
  fbRefresh(); return true;
}
function fbMenuFill() {
  const by = {};
  HOST.menus.forEach(m => { (by[m.menu] = by[m.menu] || []).push(m); });
  HOST.menuEl.innerHTML = Object.keys(by).map(g => `<div class="pcp-mg">${E(g)}</div>` + by[g].map(m => {
    const dis = m.when && m.when() === false ? ' disabled' : '';
    return `<button type="button" class="pcp-mi" data-mid="${m.id}"${dis}>${E(m.label)}<span class="ks">${E(m.shortcutId && window.scKeyLabel ? scKeyLabel(m.shortcutId) : '')}</span></button>`;
  }).join('')).join('');
  HOST.menuEl.onclick = e => { const b = e.target.closest('[data-mid]'); if (!b) return; HOST.menuEl.hidden = true; const m = HOST.menus.find(x => x.id === b.dataset.mid); if (m) m.action(); };
}
let fbBar = null;
function fbStatus() {
  if (HOST.mode !== 'fallback' || !HOST.status.length) return;
  const wrap = $$('canvaswrap'); if (!wrap) return;
  if (!fbBar) { fbBar = doc.createElement('div'); fbBar.id = 'pcp-fbstat'; fbBar.className = 'pcp-fbstat'; wrap.appendChild(fbBar); }
  fbBar.hidden = false;
}
function fbStatusUpdate() {
  if (!fbBar) return;
  const parts = []; for (const s of HOST.status) { let v = null; try { v = s.render(); } catch (e) { v = null; } if (v instanceof Node) v = v.textContent; if (v) parts.push(String(v).replace(/<[^>]+>/g, '')); }
  fbBar.textContent = parts.join('　');
}
// 外から: パネルを開く（jkUI なら jkUI.openPanel、代用なら浮かぶパネル）
function openPanel(id) {
  if (HOST.mode === 'jkui') { try { return jkUI.openPanel(id) !== false; } catch (e) { return false; } }
  if (HOST.mode === 'pending') { HOST.pendingOpen = id; return true; }
  return fbOpen(id);
}
const refreshPanels = () => { if (HOST.mode === 'jkui') { try { jkUI.refresh(); } catch (e) { /* 無視 */ } } else if (HOST.floatEl && !HOST.floatEl.hidden && HOST.curPanel) fbOpen(HOST.curPanel); };

// パネルの定義。render は「いつも同じ要素」を返す（入力中の文字が消えないように）。中身の更新は upd() で
function mkPanel(id, title, icon, where, build, upd, o) {
  const root = doc.createElement('div'); root.className = 'pcp pcp-' + id.replace(/^pc-/, ''); root.id = 'pcp-p-' + id;
  let built = false;
  const p = Object.assign({id, title, icon, where, onShow() { if (upd) try { upd(root); } catch (e) { console.error(e); } }, render() {
    if (!built) { built = true; build(root); }
    if (upd) try { upd(root); } catch (e) { console.error(e); }
    return root;
  }}, o || {});
  p.root = root; hostPanel(p); return p;
}
// 小さな部品
const btn = (act, label, o) => `<button type="button" class="pcp-b${o && o.cls ? ' ' + o.cls : ''}" data-act="${act}"${o && o.title ? ` title="${E(o.title)}"` : ''}${o && o.dis ? ' disabled' : ''}>${o && o.ic ? o.ic : ''}${label}</button>`;
const chk = (key, label, o) => `<label class="pcp-ck"><input type="checkbox" data-set="${key}"> ${label}</label>`;
const sec = (title, body, o) => `<section class="pcp-s"><h4>${title}</h4>${body}</section>`;
const hint = t => `<div class="pcp-h">${t}</div>`;

// ================================================================ 画面の座標・拡大率
const svgEl = () => $$('svg');
const wrapEl = () => $$('canvaswrap') || svgEl().parentElement;
const inSvg = e => e.target instanceof Node && svgEl().contains(e.target);
function isTypingEl() {
  const a = doc.activeElement; if (!a) return false;
  if (a.tagName === 'INPUT') return !/^(checkbox|radio|button|submit|reset|color|file|image|range)$/i.test(a.type || 'text');
  return a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || !!a.isContentEditable;
}
const onButtonEl = () => { const a = doc.activeElement; return !!a && (/^(BUTTON|A|SUMMARY)$/.test(a.tagName) || (a.tagName === 'INPUT' && /^(checkbox|radio|button|submit|reset|color|file|range)$/i.test(a.type))); };
function vInfo() {
  const s = svgEl(), vb = (s.getAttribute('viewBox') || '').trim().split(/\s+/).map(Number), r = s.getBoundingClientRect();
  if (vb.length < 4 || !(r.width > 0) || !(vb[2] > 0)) return null;
  const sc = Math.min(r.width / vb[2], r.height / vb[3]), v = window.JKUX && JKUX.getView ? JKUX.getView() : {k: 1};
  return {vb, r, s: sc, k: v.k || 1, fit: sc / (v.k || 1)};
}
const pxPerUnit = () => { const m = svgEl().getScreenCTM(); return m ? m.a : 1; };
const REF_PX_PER_M = 40;                                                    // 「100%」= 1m が画面の 40px
function zoomPercent() { const vi = vInfo(); return vi && ready() ? Math.round(vi.s / P.unitM(R.data) / REF_PX_PER_M * 100) : 100; }
function zoomTo(pct, ax, ay) {
  if (!window.JKUX || !ready()) return false;
  const vi = vInfo(); if (!vi) return false;
  const r = vi.r, cx = ax == null ? r.left + r.width / 2 : ax, cy = ay == null ? r.top + r.height / 2 : ay;
  const f = (REF_PX_PER_M * pct / 100 * P.unitM(R.data)) / vi.s;
  JKUX.zoomAt(cx, cy, f); return true;
}
function zoomFit() { if (window.JKUX) JKUX.applyView(0, 0, 1); }
function zoomBy(f) { const vi = vInfo(); if (!vi || !window.JKUX) return; JKUX.zoomAt(vi.r.left + vi.r.width / 2, vi.r.top + vi.r.height / 2, f); }
function zoomToSel() {
  if (!ready() || !window.JKUX) return false;
  const ids = selIds(); if (!ids.length) { toast('先に人を選んでください', 'info'); return false; }
  const pos = R.data.sets[kNow()].pos, xs = ids.map(i => pos[i][0]), ys = ids.map(i => pos[i][1]);
  const pad = Math.max(3, (isFB() ? 6 : 2.5)), x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  const vi = vInfo(), baseW = vi.vb[2] * vi.k, baseH = vi.vb[3] * vi.k;
  const k = Math.min(baseW / (x1 - x0), baseH / (y1 - y0));
  JKUX.applyView((x0 + x1) / 2, FLD.Y((y0 + y1) / 2), Math.max(1, k)); return true;
}
const fieldAt = (cx, cy) => { const m = svgEl().getScreenCTM(); if (!m) return [0, 0]; return [(cx - m.e) / m.a, FLD.Y1 - (cy - m.f) / m.d]; };
const clientOf = (x, y) => { const m = svgEl().getScreenCTM(); return [m.a * x + m.e, m.d * (FLD.Y1 - y) + m.f]; };

// ================================================================ 重ね描きの層（点の下・上）
let OV = null, ovKey = '';
function ensureOv() {
  if (!FLD || !layers.dots) return null;
  if (OV && OV.fld === FLD && OV.under.isConnected && OV.over.isConnected) return OV;
  const svg0 = svgEl();
  const under = FLD.el('g', {id: 'Lpcu', 'pointer-events': 'none'});
  svg0.insertBefore(under, layers.dots);
  const over = FLD.el('g', {id: 'Lpco', 'pointer-events': 'none'});
  OV = {fld: FLD, under, over, smart: null}; ovKey = ''; return OV;
}
const clearOv = ov => { ov.under.textContent = ''; ov.over.textContent = ''; ov.smart = null; };
const el = (tag, a, parent) => FLD.el(tag, a, parent);
const hexA = (c, a) => c;     // 色はそのまま（不透明度は opacity で）

// ---- 点の見た目（ロック・隠す・ソロ・歩幅の色・ホバー用の title 外し）----
function memberStyles(anim) {
  const dots = layers.dots; if (!dots) return;
  const lk = lockedSet(), hd = hiddenSet(), D = R.data, k = kNow();
  const heat = S.heat && !anim && k > 0;
  let cur = -1;
  for (const n of dots.children) {
    const tag = n.tagName;
    if (tag === 'circle' && n.hasAttribute('data-i')) {
      cur = +n.getAttribute('data-i');
      if (S.hover && !anim) { const t = n.querySelector('title'); if (t) t.remove(); }
      if (heat && !hd.has(cur)) { const sp = P.stepsPerCount(D, k, cur, JKC && JKClinic.moveInfo); n.setAttribute('fill', P.heatColor(sp ? sp.perCount : 0)); }
    } else if (tag === 'circle' && n.getAttribute('fill') === '#5b8def' && !n.hasAttribute('data-i')) continue;     // 選択の光（次の人のもの）
    if (cur < 0) continue;
    if (hd.has(cur)) { n.style.opacity = '0.1'; n.style.pointerEvents = 'none'; }
    else if (lk.has(cur) && n.hasAttribute('data-i')) { n.style.pointerEvents = 'none'; n.style.cursor = 'not-allowed'; }
  }
}
function lockMarks(ov) {
  const lk = lockedSet(); if (!lk.size) return;
  const pos = R.data.sets[kNow()].pos, u = DOT();
  for (const i of lk) { if (!pos[i]) continue; el('circle', {cx: pos[i][0], cy: FLD.Y(pos[i][1]), r: u * 1.45, fill: 'none', stroke: '#ffb454', 'stroke-width': u * 0.12, 'stroke-dasharray': `${u * 0.4} ${u * 0.3}`, opacity: 0.9}, ov.over); }
}
// 選択から、ロック中・隠した人を外す（範囲選択・全員選択でも入らない）
function stripSel() {
  const bad = lockedSet(); for (const i of hiddenSet()) bad.add(i);
  if (!bad.size) return;
  let ch = false; for (const i of [...sel]) if (bad.has(i)) { sel.delete(i); ch = true; }
  if (ch) { try { updateSel(); } catch (e) { /* 無視 */ } }
}

// ---- 描き直しのたびに ----
const redrawHooks = [];       // 各機能が、描き直しのあとに呼ばれたい関数を足す
let drawSeq = 0;
function afterDraw(anim) {
  if (!ready() || isMob()) return;
  memberStyles(anim);
  const ov = ensureOv(); if (!ov) return;
  const k = kNow(), key = `${k}|${drawSeq}|${R.data.sets.length}`;
  if (anim && key === ovKey) return;
  ovKey = key;
  if (!anim || true) clearOv(ov);
  lockMarks(ov);
  for (const f of redrawHooks) { try { f(ov, k, anim); } catch (e) { console.error(e); } }
  // ドラッグ中は、描き直しで消えたスマートガイドを引き直す
  if (smartLines.last && typeof pdrag !== 'undefined' && pdrag && pdrag.moved) { try { smartLines(smartLines.last[0], smartLines.last[1], smartLines.last[2]); } catch (e) { /* 無視 */ } }
}
const changed = () => { drawSeq++; };                                       // 設定が変わった（残像などを描き直す）
function redrawNow() { changed(); if (ready()) { try { drawCanvas(); } catch (e) { console.error(e); } } }
wrapFn('drawCanvas', o => function (anim) {
  if (!isMob() && ready()) { try { if (!anim) stripSel(); } catch (e) { console.error(e); } }
  const r = o.apply(this, arguments);
  try { afterDraw(anim); } catch (e) { console.error(e); }
  return r;
});

// ================================================================ 1. 移動・拡大
let spaceHeld = false, spaceT0 = 0, spacePanned = false, panS = null, lastShift = false;
function setupNav() {
  const s = svgEl();
  // 横スクロール・Shift+ホイール = 左右に動かす（Alt+ホイール = 上下）。ふつうのホイール・Ctrl+ホイールの拡大は既存のまま
  s.addEventListener('wheel', e => {
    if (isMob() || !window.JKUX) return;
    const horiz = e.shiftKey && !e.ctrlKey && !e.metaKey, vert = e.altKey && !e.ctrlKey && !e.metaKey, dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey;
    if (!horiz && !vert && !dx) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const d = horiz ? (e.deltaX || e.deltaY) : dx ? e.deltaX : 0, dv = vert ? (e.deltaY || e.deltaX) : 0;
    JKUX.panBy(-d, -dv);
  }, {passive: false, capture: true});
  // 中ボタン・Space を押しながらドラッグ = 手のひら（つかんで動かす）
  s.addEventListener('mousedown', e => { if (e.button === 1 && !isMob()) e.preventDefault(); });
  s.addEventListener('pointerdown', e => {
    if (isMob() || !window.JKUX) return;
    if (!(e.button === 1 || (e.button === 0 && spaceHeld))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    panS = {id: e.pointerId, x: e.clientX, y: e.clientY}; spacePanned = true;
    try { s.setPointerCapture(e.pointerId); } catch (x) { /* 無視 */ }
    wrapEl().classList.add('pcp-panning');
  }, true);
  s.addEventListener('pointermove', e => {
    lastShift = e.shiftKey;
    if (!panS || e.pointerId !== panS.id) return;
    e.stopImmediatePropagation();
    JKUX.panBy(e.clientX - panS.x, e.clientY - panS.y); panS.x = e.clientX; panS.y = e.clientY;
  }, true);
  const endPan = e => { if (panS && e.pointerId === panS.id) { panS = null; wrapEl().classList.remove('pcp-panning'); } };
  s.addEventListener('pointerup', endPan, true); s.addEventListener('pointercancel', endPan, true);
  doc.addEventListener('keydown', e => {
    if (isMob() || e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (!S.spaceHand || !ready() || isTypingEl() || onButtonEl() || doc.querySelector('dialog[open]')) return;
    if (typeof busy === 'function' && busy()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!spaceHeld) { spaceHeld = true; spaceT0 = performance.now(); spacePanned = false; wrapEl().classList.add('pcp-hand'); }
  }, true);
  doc.addEventListener('keyup', e => {
    if (e.code !== 'Space' || !spaceHeld) return;
    spaceHeld = false; wrapEl().classList.remove('pcp-hand');
    if (!spacePanned && performance.now() - spaceT0 < 700 && typeof window.scRun === 'function') { e.preventDefault(); window.scRun('play'); }   // 動かさずに離したら、これまでどおり再生・停止
  }, true);
  window.addEventListener('blur', () => { spaceHeld = false; wrapEl().classList.remove('pcp-hand'); });
  window.addEventListener('pointermove', e => { lastShift = e.shiftKey; }, true);
}

// ---- ミニマップ ----
let mini = null;
function miniEnsure() {
  if (mini && mini.el.isConnected) return mini;
  const wrap = wrapEl(); if (!wrap) return null;
  const box = doc.createElement('div'); box.id = 'pcp-mini'; box.className = 'pcp-mini'; box.hidden = true;
  box.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"></svg><span class="pcp-mx" title="ミニマップを閉じる">×</span>';
  wrap.appendChild(box);
  mini = {el: box, svg: box.querySelector('svg'), fld: null};
  box.querySelector('.pcp-mx').onclick = e => { e.stopPropagation(); setMini(false); };
  let drag = false;
  const go = e => {
    if (!window.JKUX || !FLD) return;
    const r = mini.svg.getBoundingClientRect(), vb = mini.svg.viewBox.baseVal, sc = Math.min(r.width / vb.width, r.height / vb.height);
    const ox = r.left + (r.width - vb.width * sc) / 2, oy = r.top + (r.height - vb.height * sc) / 2;
    const x = vb.x + (e.clientX - ox) / sc, y = vb.y + (e.clientY - oy) / sc, vi = vInfo();
    JKUX.applyView(x, y, vi ? vi.k : 1);
  };
  box.addEventListener('pointerdown', e => { if (e.target.closest('.pcp-mx')) return; drag = true; box.setPointerCapture(e.pointerId); go(e); e.stopPropagation(); });
  box.addEventListener('pointermove', e => { if (drag) go(e); });
  box.addEventListener('pointerup', () => { drag = false; });
  return mini;
}
function miniUpdate() {
  if (!S.minimap || isMob() || !ready()) { if (mini) mini.el.hidden = true; return; }
  const m = miniEnsure(); if (!m) return;
  m.el.hidden = false;
  const D = R.data, vbA = (svgEl().getAttribute('viewBox') || '').trim().split(/\s+/).map(Number), vi = vInfo(); if (!vi) return;
  const baseW = vi.vb[2] * vi.k, baseH = vi.vb[3] * vi.k;
  // 全体の枠（拡大していないときの viewBox）= 現在の中心まわりに k 倍したもの。fieldBox から作る
  const X0 = FLD.X0, Y1 = FLD.Y1, W = FLD.X1 - FLD.X0, H = FLD.Y1 - FLD.Y0;
  m.svg.setAttribute('viewBox', `${X0} 0 ${W} ${H}`);
  const w = 168, h = Math.max(60, Math.min(150, Math.round(w * H / W)));
  m.svg.style.width = w + 'px'; m.svg.style.height = h + 'px';
  const fb = P.fieldBox(D), pos = D.sets[kNow()].pos, u = DOT() * 1.1;
  const hd = hiddenSet();
  let g = `<rect x="${X0}" y="0" width="${W}" height="${H}" fill="#14161a"/><rect x="${fb.x0}" y="${Y1 - fb.y1}" width="${fb.x1 - fb.x0}" height="${fb.y1 - fb.y0}" fill="#5b4a3a" fill-opacity=".55" stroke="#8a8f99" stroke-width="${W / 220}"/>`;
  pos.forEach((p, i) => { if (!hd.has(i)) g += `<circle cx="${p[0]}" cy="${Y1 - p[1]}" r="${u * (isFB() ? 1.2 : 1.1)}" fill="${secColor(i)}"/>`; });
  g += `<rect x="${vbA[0]}" y="${vbA[1]}" width="${vbA[2]}" height="${vbA[3]}" fill="#ffd23f" fill-opacity=".12" stroke="#ffd23f" stroke-width="${W / 120}"/>`;
  m.svg.innerHTML = g;
}
function setMini(on) { S.minimap = !!on; saveS(); miniUpdate(); syncChecks(); }

// ---- 定規とガイド ----
let rul = null;
function rulEnsure() {
  if (rul && rul.top.isConnected) return rul;
  const wrap = wrapEl(); if (!wrap) return null;
  const mk = cls => { const c = doc.createElement('canvas'); c.className = 'pcp-rul ' + cls; c.hidden = true; wrap.appendChild(c); return c; };
  rul = {top: mk('pcp-rt'), left: mk('pcp-rl'), corner: doc.createElement('div')};
  rul.corner.className = 'pcp-rc'; rul.corner.hidden = true; rul.corner.title = '定規の単位（m / 歩）を切り替え'; wrap.appendChild(rul.corner);
  rul.corner.onclick = () => { S.rulerUnit = S.rulerUnit === 'm' ? 'steps' : 'm'; saveS(); rulUpdate(); syncChecks(); };
  // 定規からドラッグしてガイドを引く
  const start = (axis, e) => {
    if (!ready()) return; e.preventDefault(); e.stopPropagation();
    const g = {a: axis, v: 0}; SH().guides.push(g); guideDrag = {g, new: true, id: e.pointerId}; moveGuide(e); try { e.target.setPointerCapture(e.pointerId); } catch (x) { /* 無視 */ }
  };
  rul.top.addEventListener('pointerdown', e => start('y', e)); rul.left.addEventListener('pointerdown', e => start('x', e));
  for (const c of [rul.top, rul.left]) { c.addEventListener('pointermove', e => { if (guideDrag) moveGuide(e); }); c.addEventListener('pointerup', e => endGuide(e)); c.addEventListener('pointercancel', e => endGuide(e)); }
  return rul;
}
let guideDrag = null;
function snapGuideVal(v, e) {
  if (e && e.shiftKey) return Math.round(v * 100) / 100;
  const g = +($$('snap') && $$('snap').value) || 0.5; return Math.round(v / g) * g;
}
function moveGuide(e) {
  if (!guideDrag) return;
  const p = fieldAt(e.clientX, e.clientY), g = guideDrag.g;
  g.v = r2(snapGuideVal(g.a === 'x' ? p[0] : p[1], e)); changed(); if (ready()) drawCanvasLite(); rulUpdate();
  const u = P.unitM(R.data); say(`ガイド ${g.a === 'x' ? 'X' : 'Y'} = ${fnum(g.v * u)}m（${fnum(P.toSteps(R.data, g.v))}歩）  ドラッグで動かす・定規へ戻すと消える・ダブルクリックで消す`);
}
function endGuide(e) {
  if (!guideDrag) return;
  const gd = guideDrag; guideDrag = null;
  const wr = wrapEl().getBoundingClientRect(), onRuler = gd.g.a === 'y' ? e.clientY < wr.top + 20 : e.clientX < wr.left + 20;
  const out = e.clientX < wr.left || e.clientX > wr.right || e.clientY < wr.top || e.clientY > wr.bottom;
  const list = SH().guides;
  if (onRuler || out) { const i = list.indexOf(gd.g); if (i >= 0) list.splice(i, 1); }
  saveS(); changed(); drawCanvasLite(); rulUpdate(); refreshPanels();
}
function drawCanvasLite() { if (ready()) { try { const ov = ensureOv(); if (ov) { clearOv(ov); lockMarks(ov); for (const f of redrawHooks) f(ov, kNow(), false); } } catch (e) { console.error(e); } } }
function rulUpdate() {
  const r = rulEnsure(); if (!r) return;
  const on = S.rulers && !isMob() && ready();
  r.top.hidden = r.left.hidden = r.corner.hidden = !on;
  if (!on) return;
  const wr = wrapEl().getBoundingClientRect(), m = svgEl().getScreenCTM(), D = R.data; if (!m || !wr.width) return;
  const T = 18, dpr = window.devicePixelRatio || 1, u = P.unitM(D), unit = S.rulerUnit === 'steps' ? P.strideM(D) : 1, fu = unit / u;     // fu: 表示の1単位が何フィールド単位か
  const W = Math.round(wr.width - T), H = Math.round(wr.height - T);
  r.top.style.cssText = `left:${T}px;top:0;width:${W}px;height:${T}px`; r.left.style.cssText = `left:0;top:${T}px;width:${T}px;height:${H}px`;
  r.top.width = W * dpr; r.top.height = T * dpr; r.left.width = T * dpr; r.left.height = H * dpr;
  r.corner.textContent = S.rulerUnit === 'steps' ? '歩' : 'm';
  const bg = '#1c1f25f2', fg = '#aab2bf', tick = '#6f7888';
  const ctx = r.top.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, T); ctx.font = '10px system-ui,sans-serif'; ctx.textBaseline = 'top'; ctx.fillStyle = fg; ctx.strokeStyle = tick;
  const loX = (wr.left + T - m.e) / m.a, hiX = (wr.right - m.e) / m.a;
  const tx = P.rulerTicks(loX / fu, hiX / fu, m.a * fu, {minPx: 7, labelPx: 42});
  ctx.beginPath();
  for (const t of tx.ticks) { const px = t.v * fu * m.a + m.e - wr.left - T; ctx.moveTo(Math.round(px) + 0.5, t.major ? 8 : 13); ctx.lineTo(Math.round(px) + 0.5, T); if (t.major) ctx.fillText(String(t.n), px + 3, 1); }
  ctx.stroke();
  const c2 = r.left.getContext('2d'); c2.setTransform(dpr, 0, 0, dpr, 0, 0); c2.fillStyle = bg; c2.fillRect(0, 0, T, H); c2.font = '10px system-ui,sans-serif'; c2.fillStyle = fg; c2.strokeStyle = tick;
  const hiY = FLD.Y1 - (wr.top + T - m.f) / m.d, loY = FLD.Y1 - (wr.bottom - m.f) / m.d;
  const ty = P.rulerTicks(loY / fu, hiY / fu, m.d * fu, {minPx: 7, labelPx: 30});
  c2.beginPath();
  for (const t of ty.ticks) {
    const py = m.d * (FLD.Y1 - t.v * fu) + m.f - wr.top - T;
    c2.moveTo(t.major ? 8 : 13, Math.round(py) + 0.5); c2.lineTo(T, Math.round(py) + 0.5);
    if (t.major) { c2.save(); c2.translate(10, py - 3); c2.rotate(-Math.PI / 2); c2.fillText(String(t.n), 0, -1); c2.restore(); }
  }
  c2.stroke();
  // ガイドの位置に印
  if (S.guides) for (const g of SH().guides) {
    if (g.a === 'x') { const px = m.a * g.v + m.e - wr.left - T; ctx.fillStyle = '#00d2ff'; ctx.fillRect(Math.round(px) - 1, 0, 2, T); }
    else { const py = m.d * (FLD.Y1 - g.v) + m.f - wr.top - T; c2.fillStyle = '#00d2ff'; c2.fillRect(0, Math.round(py) - 1, T, 2); }
  }
}
function setRulers(on) { S.rulers = !!on; saveS(); rulUpdate(); syncChecks(); }
// ガイドを層に描く
function drawGuides(ov) {
  if (!S.guides) return;
  const gs = SH().guides; if (!gs.length) return;
  const X0 = FLD.X0, X1 = FLD.X1, Y0 = FLD.Y0, Y1 = FLD.Y1;
  gs.forEach((g, i) => {
    const a = g.a === 'x' ? {x1: g.v, x2: g.v, y1: FLD.Y(Y0), y2: FLD.Y(Y1)} : {x1: X0, x2: X1, y1: FLD.Y(g.v), y2: FLD.Y(g.v)};
    el('line', Object.assign({stroke: '#00d2ff', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', 'stroke-dasharray': '6 4', opacity: 0.85, 'pointer-events': 'none'}, a), ov.under);
    el('line', Object.assign({stroke: '#00d2ff', 'stroke-opacity': 0, 'stroke-width': 10, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'stroke', 'data-guide': i, style: `cursor:${g.a === 'x' ? 'col-resize' : 'row-resize'}`}, a), ov.under);
  });
}
redrawHooks.push(drawGuides);
function setupGuideEvents() {
  const s = svgEl();
  s.addEventListener('pointerdown', e => {
    if (isMob() || e.button !== 0 || spaceHeld) return;
    const gl = e.target.closest && e.target.closest('[data-guide]'); if (!gl) return;
    if (typeof tool !== 'undefined' && tool !== 'select') return;
    e.preventDefault(); e.stopImmediatePropagation();
    const g = SH().guides[+gl.getAttribute('data-guide')]; if (!g) return;
    guideDrag = {g, id: e.pointerId}; try { s.setPointerCapture(e.pointerId); } catch (x) { /* 無視 */ }
  }, true);
  s.addEventListener('pointermove', e => { if (guideDrag && guideDrag.id === e.pointerId && !guideDrag.new) { e.stopImmediatePropagation(); moveGuide(e); } }, true);
  s.addEventListener('pointerup', e => { if (guideDrag && guideDrag.id === e.pointerId && !guideDrag.new) { e.stopImmediatePropagation(); endGuide(e); } }, true);
  s.addEventListener('dblclick', e => {
    const gl = e.target.closest && e.target.closest('[data-guide]'); if (!gl) return;
    SH().guides.splice(+gl.getAttribute('data-guide'), 1); saveS(); redrawNow(); rulUpdate(); refreshPanels();
  });
}
// ドラッグで、ガイド・ほかの人にぴたっと合わせる（Shift で無効）。既存の moveSelected の前で、動かす量を直す
function snapDelta(g, dx, dy) {
  const u = pxPerUnit(), thr = 7 / Math.max(u, 1e-6), cx = g[0] + dx, cy = g[1] + dy;
  const xs = [], ys = [];
  if (S.guideSnap && S.guides) for (const q of SH().guides) (q.a === 'x' ? xs : ys).push(q.v);
  if (S.smartSnap) { const pos = R.data.sets[curSet].pos, hd = hiddenSet(); pos.forEach((p, j) => { if (sel.has(j) || hd.has(j)) return; xs.push(p[0]); ys.push(p[1]); }); }
  const near = (v, list) => { let b = null, bd = thr; for (const t of list) { const d = Math.abs(t - v); if (d < bd) { bd = d; b = t; } } return b; };
  const nx = near(cx, xs), ny = near(cy, ys);
  return [nx == null ? dx : nx - g[0], ny == null ? dy : ny - g[1]];
}
wrapFn('moveSelected', o => function (dx, dy, orig) {
  try {
    if (!isMob() && pdrag && pdrag.moved && orig === pdrag.orig && !lastShift && (S.guideSnap || S.smartSnap)) { const g = orig.get(pdrag.grab); if (g) { const q = snapDelta(g, dx, dy); dx = q[0]; dy = q[1]; smartLines.last = [g[0] + dx, g[1] + dy, pdrag.grab]; } }
  } catch (e) { console.error(e); }
  return o.call(this, dx, dy, orig);
});
// スマートガイド: ドラッグ中、ほかの人とそろったら線を引く
function smartLines(x, y, grab) {
  if (!S.smartLines || isMob() || !ready()) return;
  const ov = ensureOv(); if (!ov) return;
  if (ov.smart) ov.smart.remove();
  const g = ov.smart = el('g', {'pointer-events': 'none'}, ov.over);
  const pos = R.data.sets[curSet].pos, tol = 0.012 * Math.max(1, P.unitM(R.data) === 1 ? 1 : 1), hd = hiddenSet(), W = {stroke: '#ff4fd8', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', 'stroke-dasharray': '4 3'};
  let n = 0;
  pos.forEach((p, j) => {
    if (sel.has(j) || hd.has(j)) return;
    if (Math.abs(p[0] - x) < tol) { el('line', Object.assign({x1: x, x2: x, y1: FLD.Y(Math.min(y, p[1]) - 1), y2: FLD.Y(Math.max(y, p[1]) + 1)}, W), g); el('circle', {cx: p[0], cy: FLD.Y(p[1]), r: DOT() * 1.3, fill: 'none', stroke: '#ff4fd8', 'stroke-width': DOT() * 0.1}, g); n++; }
    if (Math.abs(p[1] - y) < tol) { el('line', Object.assign({y1: FLD.Y(y), y2: FLD.Y(y), x1: Math.min(x, p[0]) - 1, x2: Math.max(x, p[0]) + 1}, W), g); el('circle', {cx: p[0], cy: FLD.Y(p[1]), r: DOT() * 1.3, fill: 'none', stroke: '#ff4fd8', 'stroke-width': DOT() * 0.1}, g); n++; }
  });
  for (const q of SH().guides) { if (S.guides && ((q.a === 'x' && Math.abs(q.v - x) < tol) || (q.a === 'y' && Math.abs(q.v - y) < tol))) n++; }
  smartLines.n = n;
}
window.addEventListener('jk-dragstep', e => { if (!isMob()) { smartLines.last = [e.detail.x, e.detail.y, e.detail.grab]; smartLines(e.detail.x, e.detail.y, e.detail.grab); } });
window.addEventListener('pointerup', () => { smartLines.last = null; if (OV && OV.smart) { OV.smart.remove(); OV.smart = null; } }, true);

// ================================================================ 2. 座標の表示（ステータスバー）・計測ツール
const curs = {x: null, y: null, in: false};
function fmtCoord(D, v) { const m = v * P.unitM(D), st = P.toSteps(D, v), sg = x => (x > 0.0005 ? '+' : x < -0.0005 ? '−' : ''); return `${sg(v)}${fnum(Math.abs(m))}m（${sg(v)}${fnum(Math.abs(st))}歩）`; }
function cursorText() {
  if (!ready() || !curs.in) return '';
  const D = R.data; return `カーソル 横 ${fmtCoord(D, curs.x)} ・ 縦 ${fmtCoord(D, curs.y)}`;
}
function setupCursor() {
  const s = svgEl();
  s.addEventListener('pointermove', e => {
    if (isMob() || !ready() || e.pointerType === 'touch') return;
    const p = fieldAt(e.clientX, e.clientY); curs.x = p[0]; curs.y = p[1]; curs.in = true;
    if (HOST.mode === 'fallback') fbStatusUpdate();
    else if (HOST.mode === 'jkui' && !jkStatTimer) jkStatTimer = requestAnimationFrame(() => { jkStatTimer = 0; try { jkUI.refresh(); } catch (x) { /* 無視 */ } });
  });
  s.addEventListener('pointerleave', () => { curs.in = false; if (HOST.mode === 'fallback') fbStatusUpdate(); });
}
let jkStatTimer = 0;

// ---- 計測ツール（距離・歩数・角度。2点をドラッグ、またはクリック→クリック。人に吸い付く）----
const MEAS = {pend: null, drag: null, live: null};
const measTool = ['measure', '計測', 'M', '<path d="M3 15L15 3l4 4L7 19z"/><path d="M6.5 12l2 2M9 9l1.5 1.5M11.5 6.5l2 2"/>', '計測ツール', 'けいそく めじゃー ものさし きょり かくど 歩数 measure distance angle ruler'];
function registerMeasureTool() {
  if (typeof TOOLS === 'undefined' || TOOLS.some(t => t[0] === 'measure')) return;
  TOOLS.push(measTool);
  try { renderTools(); } catch (e) { /* 起動前 */ }
}
wrapFn('renderTools', o => function () {
  const r = o.apply(this, arguments);
  try { const b = $$('tools') && $$('tools').querySelector('button[data-tool="measure"]'); if (b) b.title = `計測ツール (${(window.scKeyLabel && scKeyLabel('tool-measure')) || 'M'})：2点をドラッグ（またはクリック→クリック）で距離・歩数・角度。人に近づくと吸い付きます。Esc でやめる`; } catch (e) { /* 無視 */ }
  return r;
});
function measPt(e) {
  const raw = fieldAt(e.clientX, e.clientY), D = R.data, pos = D.sets[kNow()].pos, thr = DOT() * 2.2, hd = hiddenSet();
  let best = -1, bd = thr;
  if (!e.altKey) pos.forEach((p, i) => { if (hd.has(i)) return; const d = Math.hypot(p[0] - raw[0], p[1] - raw[1]); if (d < bd) { bd = d; best = i; } });
  if (best >= 0) return {x: pos[best][0], y: pos[best][1], id: D.performers[best].id};
  const q = typeof snapPt === 'function' ? snapPt(raw, e) : raw; return {x: q[0], y: q[1]};
}
const ptOf = (o, D) => { if (o.id) { const j = D.performers.findIndex(p => p.id === o.id); if (j >= 0) { const p = D.sets[kNow()].pos[j]; return [p[0], p[1]]; } } return [o.x, o.y]; };
function measText(D, a, b) {
  const m = P.measure(D, a, b);
  return {main: `${fnum(r2(m.m))}m ・ ${fnum(r1(m.steps))}歩`, sub: `横 ${fnum(r1(m.dxSteps))}歩 ・ 縦 ${fnum(r1(m.dySteps))}歩 ・ ${fnum(m.angle)}°`, m};
}
function drawMeasure(ov) {
  const D = R.data, list = SH().measures.slice();
  if (MEAS.live) list.push(MEAS.live);
  const u = DOT();
  list.forEach((q, n) => {
    const a = ptOf(q.a, D), b = ptOf(q.b, D), live = q === MEAS.live, c = live ? '#ffd23f' : '#7ee0ff';
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) return;
    el('line', {x1: a[0], y1: FLD.Y(a[1]), x2: b[0], y2: FLD.Y(b[1]), stroke: c, 'stroke-width': u * 0.14}, ov.over);
    // 直角の補助線（横・縦の歩数）
    el('path', {d: `M${a[0]} ${FLD.Y(a[1])}L${b[0]} ${FLD.Y(a[1])}L${b[0]} ${FLD.Y(b[1])}`, fill: 'none', stroke: c, 'stroke-width': u * 0.07, 'stroke-dasharray': `${u * 0.4} ${u * 0.3}`, opacity: 0.6}, ov.over);
    for (const p of [a, b]) el('circle', {cx: p[0], cy: FLD.Y(p[1]), r: u * 0.5, fill: c, stroke: '#000', 'stroke-width': u * 0.08}, ov.over);
    const t = measText(D, a, b), mx = (a[0] + b[0]) / 2, my = (b[1] + a[1]) / 2;
    const T = FLD.text(mx, my + u * 1.1, t.main, u * 1.35, {fill: '#fff', stroke: '#000', 'stroke-width': u * 0.28, 'paint-order': 'stroke', 'font-weight': 700}, ov.over);
    FLD.text(mx, my - u * 0.6, t.sub, u * 1.05, {fill: c, stroke: '#000', 'stroke-width': u * 0.22, 'paint-order': 'stroke'}, ov.over);
  });
}
redrawHooks.push(drawMeasure);
function measDone(a, b) {
  const D = R.data;
  if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-6 && !(a.id && b.id && a.id !== b.id)) return;
  if (!S.measureKeep) SH().measures.length = 0;
  SH().measures.push({a, b}); if (SH().measures.length > 30) SH().measures.shift();
  saveS(); MEAS.live = null; MEAS.pend = null; redrawNow(); refreshPanels();
  const t = measText(D, ptOf(a, D), ptOf(b, D)); say(`計測: ${t.main}（${t.sub}）`);
}
function setupMeasure() {
  const cw = wrapEl();
  cw.addEventListener('pointerdown', e => {
    if (isMob() || typeof tool === 'undefined' || tool !== 'measure' || e.button !== 0 || !inSvg(e) || !ready() || spaceHeld) return;
    e.stopPropagation(); e.stopImmediatePropagation(); e.preventDefault();
    if (typeof playT !== 'undefined' && (playT !== null || playing)) exitScrub();
    const p = measPt(e);
    if (MEAS.pend) { measDone(MEAS.pend, p); return; }
    MEAS.drag = {a: p, x: e.clientX, y: e.clientY, moved: false};
    MEAS.live = {a: p, b: p}; try { svgEl().setPointerCapture(e.pointerId); } catch (x) { /* 無視 */ }
  }, true);
  window.addEventListener('pointermove', e => {
    if (typeof tool === 'undefined' || tool !== 'measure' || !ready() || isMob()) return;
    if (MEAS.drag) { if (Math.hypot(e.clientX - MEAS.drag.x, e.clientY - MEAS.drag.y) > 4) MEAS.drag.moved = true; MEAS.live = {a: MEAS.drag.a, b: measPt(e)}; redrawLite(); }
    else if (MEAS.pend && inSvg(e)) { MEAS.live = {a: MEAS.pend, b: measPt(e)}; redrawLite(); }
  }, true);
  window.addEventListener('pointerup', e => {
    if (!MEAS.drag) return;
    const d = MEAS.drag; MEAS.drag = null;
    if (d.moved) measDone(d.a, measPt(e)); else { MEAS.pend = d.a; MEAS.live = {a: d.a, b: d.a}; redrawLite(); say('計測: もう1点をクリック（Esc でやめる）'); }
  }, true);
  doc.addEventListener('keydown', e => {
    if (e.key === 'Escape' && typeof tool !== 'undefined' && tool === 'measure' && (MEAS.pend || MEAS.drag)) { MEAS.pend = null; MEAS.drag = null; MEAS.live = null; redrawLite(); e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
}
let liteRaf = 0;
function redrawLite() { if (liteRaf) return; liteRaf = requestAnimationFrame(() => { liteRaf = 0; if (ready()) { changed(); drawCanvasLite(); } }); }
function clearMeasures() { SH().measures.length = 0; MEAS.pend = null; MEAS.live = null; saveS(); redrawNow(); refreshPanels(); }

// ================================================================ 5. 見せ方
const moveInfoFn = () => (JKC ? JKClinic.moveInfo : null);
// 残像（前後の N セットを薄く）
function drawOnion(ov, k) {
  if (!S.onion) return;
  const D = R.data, hd = hiddenSet(), u = DOT();
  for (const L of P.onionData(D, k, S.onionPrev, S.onionNext)) {
    const g = el('g', {opacity: L.op}, ov.under), past = L.offset < 0;
    L.pos.forEach((p, i) => {
      if (hd.has(i)) return;
      el('circle', {cx: p[0], cy: FLD.Y(p[1]), r: u * 0.9, fill: secColor(i), 'fill-opacity': 0.35, stroke: secColor(i), 'stroke-width': u * 0.12, 'stroke-dasharray': past ? `${u * 0.35} ${u * 0.25}` : 'none'}, g);
    });
    const p0 = L.pos[0]; if (p0) FLD.text(p0[0], p0[1] + u * 1.9, (past ? '◀ ' : '') + 'セット ' + D.sets[L.k].name + (past ? '' : ' ▶'), u * 1.1, {fill: '#cfd6e6', opacity: 0.9}, g);
  }
}
redrawHooks.push(drawOnion);
// 移動の経路（矢印つき）。scope: 'in' = 今のセットへ入る動き / 'out' = 今のセットから出る動き / 'both' / 'all' = ショー全体
function transPts(D, j, i) {
  const s = D.sets[j], a = D.sets[j - 1].pos[i], b = s.pos[i], rt = s.route && s.route[i];
  if (rt && rt.length > 1) return rt.map(q => [q[0], q[1]]);
  const bd = (s.bend || [])[i] || 0;
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) return [];
  if (!bd || typeof jkArc !== 'function') return [[a[0], a[1]], [b[0], b[1]]];
  const out = []; for (let q = 0; q <= 16; q++) out.push(jkArc(a, b, bd, q / 16)); return out;
}
function arrowHead(pts, u, col, parent, op) {
  const n = pts.length; if (n < 2) return;
  let a = pts[n - 2], b = pts[n - 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let q = n - 3; d < 1e-6 && q >= 0; q--) { a = pts[q]; d = Math.hypot(b[0] - a[0], b[1] - a[1]); }
  if (d < 1e-6) return;
  const ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d, L = u * 1.2, W = u * 0.55, bx = b[0] - ux * L, by = b[1] - uy * L;
  el('path', {d: `M${b[0]} ${FLD.Y(b[1])}L${bx - uy * W} ${FLD.Y(by + ux * W)}L${bx + uy * W} ${FLD.Y(by - ux * W)}Z`, fill: col, opacity: op, stroke: 'none'}, parent);
}
function drawPaths(ov, k) {
  if (!S.paths) return;
  const D = R.data, hd = hiddenSet(), u = DOT(), sc = S.pathScope, n = D.sets.length;
  const js = sc === 'all' ? D.sets.map((_, j) => j).filter(j => j > 0) : sc === 'out' ? [k + 1] : sc === 'both' ? [k, k + 1] : [k];
  const ids = selIds(), labelAll = D.performers.length <= 24;
  for (const j of js) {
    if (j < 1 || j >= n) continue;
    const cur = j === k || j === k + 1, all = sc === 'all', op = all ? (cur ? 0.7 : 0.22) : 0.85, sw = u * (all ? (cur ? 0.1 : 0.06) : 0.16);
    D.performers.forEach((_, i) => {
      if (hd.has(i)) return;
      const pts = transPts(D, j, i); if (pts.length < 2) return;
      const col = secColor(i);
      el('polyline', {points: pts.map(q => `${q[0]},${FLD.Y(q[1])}`).join(' '), fill: 'none', stroke: col, 'stroke-width': sw, opacity: op, 'stroke-linejoin': 'round'}, ov.under);
      if (!all || cur) arrowHead(pts, u * (all ? 0.7 : 1), col, ov.under, op);
      // 歩数・カウントの札
      if (S.pathLabels && (!all || cur) && (ids.length ? ids.includes(i) : labelAll)) {
        const sp = P.stepsPerCount(D, j, i, moveInfoFn()), m = pts[Math.floor(pts.length / 2)], m2 = pts[Math.min(pts.length - 1, Math.floor(pts.length / 2) + 1)];
        const mid = pts.length === 2 ? [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2] : [(m[0] + m2[0]) / 2, (m[1] + m2[1]) / 2];
        if (sp) FLD.text(mid[0], mid[1] + u * 0.2, `${fnum(r1(sp.steps))}歩／${fnum(sp.counts)}c`, u * 0.95, {fill: '#fff', stroke: '#000', 'stroke-width': u * 0.2, 'paint-order': 'stroke'}, ov.over);
      }
    });
  }
}
redrawHooks.push(drawPaths);
// 2セットの重ね比べ
function drawCompare(ov, k) {
  const c = S.compare; if (c == null || c < 0 || !ready()) return;
  const D = R.data; if (c >= D.sets.length || c === k) return;
  const u = DOT(), cur = D.sets[k].pos, oth = D.sets[c].pos, hd = hiddenSet();
  D.performers.forEach((_, i) => {
    if (hd.has(i)) return;
    const d = Math.hypot(cur[i][0] - oth[i][0], cur[i][1] - oth[i][1]);
    if (d > 1e-6) el('line', {x1: cur[i][0], y1: FLD.Y(cur[i][1]), x2: oth[i][0], y2: FLD.Y(oth[i][1]), stroke: '#ff7ad9', 'stroke-width': u * 0.1, 'stroke-dasharray': `${u * 0.3} ${u * 0.25}`, opacity: 0.8}, ov.over);
    el('circle', {cx: oth[i][0], cy: FLD.Y(oth[i][1]), r: u * 0.95, fill: 'none', stroke: d > 1e-6 ? '#ff7ad9' : '#9aa0aa', 'stroke-width': u * 0.14, opacity: 0.9}, ov.over);
  });
  const cs = P.compareSets(D, c, k);
  FLD.text(FLD.X0 + (FLD.X1 - FLD.X0) / 2, FLD.Y1 - 0.8 * u - 0.4, `セット ${D.sets[c].name} と比べる: ${cs.moved}人が違う（最大 ${fnum(r1(P.toSteps(D, cs.maxDist)))}歩）`, u * 1.5, {fill: '#ff7ad9', stroke: '#000', 'stroke-width': u * 0.3, 'paint-order': 'stroke', 'font-weight': 700}, ov.over);
}
redrawHooks.push(drawCompare);
// スナップショットとの比べ（別のショーの今のセットと同名のセットの位置を重ねる）
let snapCmp = null;       // {name, D, byId}
function drawSnapCompare(ov, k) {
  if (!snapCmp) return;
  const D = R.data, Dn = snapCmp.D, name = D.sets[k].name, kn = Dn.sets.findIndex(s => s.name === name); if (kn < 0) return;
  const u = DOT(), idx = new Map(Dn.performers.map((p, i) => [p.id, i]));
  D.performers.forEach((p, i) => {
    const j = idx.get(p.id); if (j == null) return; const q = Dn.sets[kn].pos[j], c = D.sets[k].pos[i], d = Math.hypot(q[0] - c[0], q[1] - c[1]);
    if (d > 1e-6) el('line', {x1: c[0], y1: FLD.Y(c[1]), x2: q[0], y2: FLD.Y(q[1]), stroke: '#6fdc8c', 'stroke-width': u * 0.1, 'stroke-dasharray': `${u * 0.3} ${u * 0.25}`, opacity: 0.85}, ov.over);
    el('circle', {cx: q[0], cy: FLD.Y(q[1]), r: u * 0.95, fill: 'none', stroke: d > 1e-6 ? '#6fdc8c' : '#9aa0aa', 'stroke-width': u * 0.14, opacity: 0.9}, ov.over);
  });
  FLD.text(FLD.X0 + (FLD.X1 - FLD.X0) / 2, FLD.Y1 - 0.8 * u - 0.4, `「${snapCmp.name}」と比べる（緑の丸 = 保存したときの位置）`, u * 1.5, {fill: '#6fdc8c', stroke: '#000', 'stroke-width': u * 0.3, 'paint-order': 'stroke', 'font-weight': 700}, ov.over);
}
redrawHooks.push(drawSnapCompare);
// 歩幅の色の凡例
let legendEl = null;
function legendUpdate() {
  const wrap = wrapEl(); if (!wrap) return;
  const on = S.heat && !isMob() && ready();
  if (!legendEl) { legendEl = doc.createElement('div'); legendEl.className = 'pcp-legend'; legendEl.hidden = true; wrap.appendChild(legendEl); }
  legendEl.hidden = !on; if (!on) return;
  legendEl.innerHTML = `<b>1カウントの歩幅（歩）</b>` + P.HEAT.map(h => `<span><i style="background:${h[1]}"></i>${h[2]}</span>`).join('');
}
redrawHooks.push(legendUpdate);
redrawHooks.push(() => { miniUpdate(); rulUpdate(); });

// ---- ホバーカード（名前・パート・位置・前後の歩幅）----
let hc = null, hcTimer = 0, hcI = -1;
const castMap = () => { try { return (JKR && JKReports.meta.get(M.header, 'cast')) || {}; } catch (e) { return {}; } };
const memberNotes = () => { try { return (JKR && JKReports.meta.get(M.header, 'pcmember')) || {}; } catch (e) { return {}; } };
function cardHtml(i) {
  const D = R.data, k = kNow(), p = D.performers[i], sec = D.sections[p.sec], pos = D.sets[k].pos[i], nm = castMap()[p.id], note = memberNotes()[p.id];
  const ins = JKR ? JKReports.instrName(sec.instrument) : sec.instrument;
  const stepTxt = (kk, label) => {
    if (kk < 1 || kk >= D.sets.length) return `<div class="r"><span>${label}</span><b>—</b></div>`;
    const sp = P.stepsPerCount(D, kk, i, moveInfoFn());
    if (!sp || sp.moved < 1e-6) return `<div class="r"><span>${label}</span><b>動かない</b></div>`;
    return `<div class="r"><span>${label}</span><b>${fnum(r1(sp.steps))}歩（${fnum(r2(sp.meters))}m）／${fnum(sp.counts)}カウント ＝ <u style="color:${P.heatColor(sp.perCount)}">${fnum(r2(sp.perCount))}歩/カウント</u></b></div>`;
  };
  return `<div class="t"><i style="background:${sec.color}"></i><b>${E(p.id)}</b>${nm ? ' ' + E(nm) : ''}</div><div class="s">${E(sec.label)}${ins && ins !== sec.label ? '（' + E(ins) + '）' : ''}</div>` +
    `<div class="r"><span>位置</span><b>${fnum(r2(pos[0] * P.unitM(D)))}m, ${fnum(r2(pos[1] * P.unitM(D)))}m（${fnum(r1(P.toSteps(D, pos[0])))}歩, ${fnum(r1(P.toSteps(D, pos[1])))}歩）</b></div><div class="r d">${E(dShort(pos))}</div>` +
    stepTxt(k, `セット${E(D.sets[k - 1] ? D.sets[k - 1].name : '')}→${E(D.sets[k].name)}`) + (k + 1 < D.sets.length ? stepTxt(k + 1, `セット${E(D.sets[k].name)}→${E(D.sets[k + 1].name)}`) : '') +
    (note ? `<div class="n">メモ: ${E(note)}</div>` : '');
}
function hideCard() { clearTimeout(hcTimer); hcI = -1; if (hc) hc.hidden = true; }
function setupHover() {
  const s = svgEl();
  s.addEventListener('pointermove', e => {
    if (isMob() || !S.hover || !ready() || e.pointerType === 'touch' || (typeof pdrag !== 'undefined' && (pdrag || dragging || band || playing || panS))) { if (hcI >= 0) hideCard(); return; }
    const t = e.target, i = t && t.getAttribute && t.hasAttribute('data-i') ? +t.getAttribute('data-i') : -1;
    if (i < 0) { if (hcI >= 0) hideCard(); return; }
    const place = () => { if (!hc) return; const w = 330, h = hc.offsetHeight || 140; hc.style.left = Math.max(6, Math.min(innerWidth - w - 8, e.clientX + 16)) + 'px'; hc.style.top = Math.max(6, Math.min(innerHeight - h - 8, e.clientY + 18)) + 'px'; };
    if (i === hcI) { place(); return; }
    hideCard(); hcI = i;
    hcTimer = setTimeout(() => {
      if (!ready() || !R.data.performers[i]) return;
      if (!hc) { hc = doc.createElement('div'); hc.className = 'pcp-card'; hc.setAttribute('role', 'tooltip'); doc.body.appendChild(hc); }
      hc.innerHTML = cardHtml(i); hc.hidden = false; place();
    }, 220);
  });
  s.addEventListener('pointerleave', hideCard); s.addEventListener('pointerdown', hideCard, true);
}

// ================================================================ 3. 整列と配分（位置は setIndividual で書き込む。1回の操作 = 元に戻す1回）
function ensureEdit() {
  if (!ready()) { toast('ショーを読み込んでから使えます', 'info'); return false; }
  if (typeof lastErr !== 'undefined' && lastErr) { toast('エラーを直してから使えます', 'info'); return false; }
  if ((typeof playT !== 'undefined' && playT !== null) || (typeof playing !== 'undefined' && playing)) { try { exitScrub(); } catch (e) { /* 無視 */ } }
  return true;
}
function applyMoves(moves, label, sub) {
  if (!moves || !moves.size) return false;
  const lk = lockedSet(); let n = 0;
  for (const [i, p] of moves) { if (lk.has(i)) continue; setIndividual(curSet, i, f3(p[0]), f3(p[1])); n++; }
  if (!n) { toast('選んだ人はロックされています', 'info'); return false; }
  edited(true); toast(`${label}（${n}人）`, 'ok', {undo: true, sub: sub || ''}); return true;
}
function needSel(min) {
  if (!ensureEdit()) return null;
  const ids = selIds();
  if (ids.length < min) { toast(min > 1 ? `${min}人以上選んでください` : '先に人を選んでください', 'info', {sub: 'クリック・範囲ドラッグ・Ctrl+A で選べます'}); return null; }
  return ids;
}
const curPos = () => R.data.sets[kNow()].pos;
const U = () => P.unitM(R.data), strideU = () => P.strideM(R.data) / P.unitM(R.data);      // 1歩 = フィールド単位でいくつか
const OPS = {
  align(mode) {
    const ids = needSel(2); if (!ids) return false;
    const nm = {left: '左（下手側）', right: '右（上手側）', front: '前（客席側）', back: '奥', hcenter: '左右の中央', vcenter: '前後の中央'}[mode];
    return applyMoves(P.align(curPos(), ids, mode), `${nm}にそろえました`);
  },
  distribute(axis) {
    const ids = needSel(3); if (!ids) return false;
    return applyMoves(axis === 'path' ? P.distributePath(curPos(), ids) : P.distribute(curPos(), ids, axis), axis === 'x' ? '横に等間隔にしました' : axis === 'y' ? '縦に等間隔にしました' : '線に沿って等間隔にしました');
  },
  equalize(steps) {
    const ids = needSel(2); if (!ids) return false;
    const n = +steps; if (!(n > 0)) { toast('歩数を入れてください（例: 2）', 'info'); return false; }
    return applyMoves(P.equalizeSpacing(curPos(), ids, n * strideU()), `となりの人との間を ${fnum(n)}歩にそろえました`);
  },
  mirror(axis) {
    const ids = needSel(1); if (!ids) return false;
    const mid = P.fieldMid(R.data);
    return applyMoves(P.mirrorAcross(curPos(), ids, axis, axis === 'x' ? mid[0] : mid[1]), axis === 'x' ? '中央線で左右を入れ替えました' : '中央線で前後を入れ替えました');
  },
  symmetric(source) {
    const ids = needSel(2); if (!ids) return false;
    const r = P.makeSymmetric(curPos(), ids, P.fieldMid(R.data)[0], source);
    if (!r.sourceCount) { toast(`${source === 'left' ? '下手' : '上手'}側に選んだ人がいません`, 'info'); return false; }
    const ok = applyMoves(r.moves, `${source === 'left' ? '下手' : '上手'}側を元に左右対称にしました`, r.unmatched.length ? `対になる相手がいない人が${r.unmatched.length}人（動かしていません）` : '');
    return ok;
  },
  lattice() {
    const ids = needSel(1); if (!ids) return false;
    return applyMoves(P.snapLattice(curPos(), ids, strideU(), [0, 0]), '位置を歩の格子に合わせました');
  },
};
// 数値で変換（リアルタイムのプレビューつき）
const XF = {prev: null, o: {dx: 0, dy: 0, rot: 0, scale: 100, pivot: 'mean', unit: 'steps'}};
function xfCompute() {
  const ids = selIds(), o = XF.o; if (!ready() || !ids.length) return null;
  const k = o.unit === 'm' ? 1 / U() : strideU(), pos = curPos();
  return P.transform(pos, ids, {dx: o.dx * k, dy: o.dy * k, rot: o.rot, scale: o.scale, pivot: P.centerOf(pos, ids, o.pivot, R.data)});
}
function drawXfPreview(ov) {
  if (!XF.prev) return;
  const pos = curPos(), u = DOT();
  for (const [i, q] of XF.prev) {
    el('line', {x1: pos[i][0], y1: FLD.Y(pos[i][1]), x2: q[0], y2: FLD.Y(q[1]), stroke: '#ffd23f', 'stroke-width': u * 0.1, 'stroke-dasharray': `${u * 0.3} ${u * 0.25}`, opacity: 0.8}, ov.over);
    el('circle', {cx: q[0], cy: FLD.Y(q[1]), r: u, fill: secColor(i), 'fill-opacity': 0.45, stroke: '#ffd23f', 'stroke-width': u * 0.16}, ov.over);
  }
}
redrawHooks.push(drawXfPreview);
function xfPreview() { XF.prev = xfCompute(); const inf = $$('pcp-xf-info'); if (inf) inf.textContent = XF.prev ? `${XF.prev.size}人をこう動かします（黄色の丸）` : '先に人を選んでください'; redrawLite(); }
function openTransform() {
  if (!ensureEdit()) return;
  const ids = selIds(); if (!ids.length) { toast('先に人を選んでください', 'info'); return; }
  const o = XF.o, f = (id, label, v, step, extra) => `<label class="pcp-f"><span>${label}</span><input type="number" id="pcp-xf-${id}" value="${v}" step="${step}" ${extra || ''}></label>`;
  dialog('pcp-xf', '数値で変換（移動・回転・拡大）', `<div class="pcp-grid2">${f('dx', '右（上手）へ', o.dx, 0.5)}${f('dy', '奥へ', o.dy, 0.5)}${f('rot', '回す（度・時計回りが＋）', o.rot, 5)}${f('scale', '拡大（％）', o.scale, 5, 'min="1"')}</div>` +
    `<div class="pcp-row"><label>単位 <select id="pcp-xf-unit"><option value="steps"${o.unit === 'steps' ? ' selected' : ''}>歩</option><option value="m"${o.unit === 'm' ? ' selected' : ''}>m</option></select></label>` +
    `<label>回す中心 <select id="pcp-xf-pivot"><option value="mean">選んだ人の重心</option><option value="bbox">選んだ人の外接の中心</option><option value="first">最初の人</option><option value="field">会場の中心</option></select></label></div>` +
    `<div class="pcp-h" id="pcp-xf-info"></div><div class="pcp-row"><button type="button" class="pcp-b pri" id="pcp-xf-ok">適用</button><button type="button" class="pcp-b" id="pcp-xf-reset">0に戻す</button><button type="button" class="pcp-b" id="pcp-xf-cancel">閉じる</button></div>`,
  d => {
    $$('pcp-xf-pivot').value = o.pivot;
    const rd = () => { o.dx = +$$('pcp-xf-dx').value || 0; o.dy = +$$('pcp-xf-dy').value || 0; o.rot = +$$('pcp-xf-rot').value || 0; o.scale = +$$('pcp-xf-scale').value || 100; o.unit = $$('pcp-xf-unit').value; o.pivot = $$('pcp-xf-pivot').value; xfPreview(); };
    d.addEventListener('input', rd); d.addEventListener('change', rd);
    $$('pcp-xf-ok').onclick = () => { rd(); const m = XF.prev; closeDialog('pcp-xf'); if (m) applyMoves(m, `数値で変換しました（移動 ${fnum(o.dx)},${fnum(o.dy)}・回転 ${fnum(o.rot)}°・拡大 ${fnum(o.scale)}%）`); };
    $$('pcp-xf-reset').onclick = () => { for (const [id, v] of [['dx', 0], ['dy', 0], ['rot', 0], ['scale', 100]]) $$('pcp-xf-' + id).value = v; rd(); };
    $$('pcp-xf-cancel').onclick = () => closeDialog('pcp-xf');
    rd();
  }, () => { XF.prev = null; redrawLite(); });
}

// ---- 浮かぶ小さなダイアログ（編集の邪魔をしない。フィールドが見えたまま使える）----
const DLG = new Map();
function dialog(id, title, body, onMount, onClose) {
  closeDialog(id);
  const d = doc.createElement('div'); d.className = 'pcp-dlg'; d.id = id; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', title);
  d.innerHTML = `<div class="pcp-dh"><b>${E(title)}</b><button type="button" class="pcp-x" aria-label="閉じる">×</button></div><div class="pcp-db">${body}</div>`;
  doc.body.appendChild(d);
  const pos = DLG.size, off = 24 * pos;
  d.style.left = Math.max(12, innerWidth - 400 - off) + 'px'; d.style.top = (96 + off) + 'px';
  d.querySelector('.pcp-x').onclick = () => closeDialog(id);
  const head = d.querySelector('.pcp-dh'); let drag = null;
  head.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; const r = d.getBoundingClientRect(); drag = {dx: e.clientX - r.left, dy: e.clientY - r.top}; head.setPointerCapture(e.pointerId); });
  head.addEventListener('pointermove', e => { if (!drag) return; d.style.left = Math.max(0, Math.min(innerWidth - 120, e.clientX - drag.dx)) + 'px'; d.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - drag.dy)) + 'px'; });
  head.addEventListener('pointerup', () => { drag = null; });
  d.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeDialog(id); } });
  DLG.set(id, {el: d, onClose});
  if (onMount) onMount(d);
  { const w = d.offsetWidth; d.style.left = Math.max(12, Math.min(parseFloat(d.style.left) || 12, innerWidth - w - 16)) + 'px'; }      // 画面の右にはみ出さない
  const first = d.querySelector('input,textarea,select'); if (first) first.focus();
  return d;
}
function closeDialog(id) { const x = DLG.get(id); if (!x) return; DLG.delete(id); x.el.remove(); if (x.onClose) try { x.onClose(); } catch (e) { /* 無視 */ } }

// ================================================================ 4. 選ぶ
function setSel(ids, label) {
  const bad = lockedSet(); for (const i of hiddenSet()) bad.add(i);
  const good = ids.filter(i => !bad.has(i));
  sel = new Set(good); curStmt = -1;
  try { updateSel(); markCards(); drawCanvas(); } catch (e) { console.error(e); }
  const skipped = ids.length - good.length;
  if (label) toast(`${label}: ${good.length}人を選びました`, good.length ? 'ok' : 'info', {sub: skipped ? `ロック・隠している${skipped}人は除きました` : ''});
  return good.length;
}
const extra = () => ({cast: castMap(), selected: sel, locked: lockedSet(), hidden: hiddenSet(), instrName: JKR ? JKReports.instrName : null});
const SEL = {
  filter(text, mode) {
    if (!ready()) return {ok: false, error: 'ショーを読み込んでから使えます', n: 0};
    const r = P.selectBy(R.data, kNow(), text, extra());
    if (!r.ok) return {ok: false, error: r.error, n: 0};
    let ids = r.ids;
    if (mode === 'add') ids = [...new Set([...sel, ...ids])]; else if (mode === 'sub') ids = [...sel].filter(i => !ids.includes(i));
    const n = setSel(ids, mode === 'add' ? '追加' : mode === 'sub' ? '外す' : '条件で選ぶ');
    return {ok: true, n};
  },
  sameSection() { if (!needSel(1)) return false; return setSel(P.sameSection(R.data, selIds()), '同じパート') > 0; },
  sameInstrument() { if (!needSel(1)) return false; return setSel(P.sameInstrument(R.data, selIds()), '同じ楽器') > 0; },
  invert() { if (!ensureEdit()) return false; setSel(P.invert(R.data.performers.length, selIds()), '選択を反転'); return true; },
  crossing() {
    if (!ensureEdit()) return false;
    const D = R.data, k = kNow(); if (k < 1) { toast('最初のセットには、前からの動きがありません', 'info'); return false; }
    const paths = D.performers.map((_, i) => transPts(D, k, i));
    const r = P.crossingMembers(paths);
    if (!r.ids.length) { toast('このセットへの動きで、通り道が交差している人はいません', 'ok'); return true; }
    setSel(r.ids, `通り道が交差している人（${r.pairs.length}組）`); return true;
  },
};
// ---- ロック・隠す・ソロ ----
function lockOps(kind, ids, on) {
  if (!ready()) return;
  const key = {lock: 'locked', hide: 'hidden', solo: 'solo'}[kind], cur = new Set(SH()[key]);
  for (const i of ids) { const n = idOf(i); if (on === undefined ? !cur.has(n) : on) cur.add(n); else cur.delete(n); }
  SH()[key] = [...cur]; saveS();
  stripSel(); redrawNow(); refreshPanels();
}
function lockSelected(kind) {
  const ids = selIds(); if (!ids.length) { toast('先に人を選んでください', 'info'); return; }
  const key = {lock: 'locked', hide: 'hidden', solo: 'solo'}[kind], cur = new Set(SH()[key]);
  const all = ids.every(i => cur.has(idOf(i)));
  lockOps(kind, ids, !all);
  toast(`${ids.length}人を${{lock: all ? 'ロック解除' : 'ロック', hide: all ? '表示に戻' : '隠', solo: all ? 'ソロ解除' : 'ソロに'}[kind]}${all ? 'しました' : 'しました'}`, 'ok');
}
function sectionToggle(kind, si) {
  const D = R.data, ids = D.performers.map((p, i) => p.sec === si ? i : -1).filter(i => i >= 0), key = {lock: 'locked', hide: 'hidden', solo: 'solo'}[kind], cur = new Set(SH()[key]);
  lockOps(kind, ids, !ids.every(i => cur.has(idOf(i))));
}
function clearLocks() { const s = SH(); s.locked = []; s.hidden = []; s.solo = []; saveS(); redrawNow(); refreshPanels(); toast('ロック・隠す・ソロをすべて解除しました', 'ok'); }
// ---- 名前をつけた選択 ----
function namedSave(slot, name) {
  if (!ensureEdit()) return false;
  const ids = selIds(); if (!ids.length) { toast('先に人を選んでください', 'info'); return false; }
  const cur = SH().named[slot];
  SH().named = P.saveNamed(SH().named, slot, name || (cur && cur.name) || '', ids.map(idOf)); saveS(); refreshPanels();
  toast(`選択を スロット${slot + 1}「${SH().named[slot].name}」に保存しました（${ids.length}人）`, 'ok', {sub: `呼び出し: ${window.scKeyLabel ? scKeyLabel('pc-named-' + (slot + 1)) || '' : ''}`}); return true;
}
function namedRecall(slot) {
  if (!ready()) return false;
  const ids = P.recallNamed(SH().named, slot, R.data);
  if (!ids) { toast(`スロット${slot + 1}は空です`, 'info', {sub: `Ctrl+Alt+Shift+${slot + 1} で今の選択を保存できます`}); return false; }
  setSel(ids, `「${SH().named[slot].name}」`); return true;
}
function namedDelete(slot) { const l = SH().named; if (l[slot]) { l[slot] = null; while (l.length && !l[l.length - 1]) l.pop(); saveS(); refreshPanels(); } }
function namedRename(slot, name) { const l = SH().named; if (l[slot] && name) { l[slot].name = name; saveS(); refreshPanels(); } }

// ---- Alt+矢印で、いちばん近い人へ選択を移す ----
let focusI = -1;
function focusMove(dir) {
  if (!ready()) return false;
  const pos = curPos(), ids = selIds(), skip = i => lockedSet().has(i) || hiddenSet().has(i);
  let cur = focusI >= 0 && sel.has(focusI) ? focusI : ids.length ? ids[ids.length - 1] : -1;
  if (cur < 0) { // 選んでいなければ、中央にいちばん近い人から
    const mid = P.fieldMid(R.data); let best = -1, bd = Infinity; pos.forEach((p, i) => { if (skip(i)) return; const d = Math.hypot(p[0] - mid[0], p[1] - mid[1]); if (d < bd) { bd = d; best = i; } });
    cur = best; if (cur < 0) return false;
    focusI = cur; setSel([cur]); revealMember(cur); say(`${idOf(cur)} を選びました（Alt+矢印で、となりの人へ）`); return true;
  }
  const nx = P.nearestInDirection(pos, cur, dir, skip);
  if (nx < 0) { toast('その向きに、もう人がいません', 'info'); return true; }
  focusI = nx; setSel([nx]); revealMember(nx);
  say(`${idOf(nx)} を選びました（${dShort(pos[nx])}）`); return true;
}
function revealMember(i) {
  if (!window.JKUX || !ready()) return;
  const vi = vInfo(); if (!vi || vi.k <= 1.001) return;
  const p = curPos()[i], c = clientOf(p[0], p[1]), r = vi.r, m = 40;
  if (c[0] < r.left + m || c[0] > r.right - m || c[1] < r.top + m || c[1] > r.bottom - m) JKUX.panBy(r.left + r.width / 2 - c[0], r.top + r.height / 2 - c[1]);
}

// ---- 押している間だけ使えるツール（キーを長押し → 離すと元のツールへ）----
const spring = {key: null, prev: null, t: 0, wait: false};
function setupSpring() {
  doc.addEventListener('keydown', e => {
    if (isMob() || !S.spring || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || isTypingEl() || !ready() || typeof tool === 'undefined') return;
    const t = TOOLS.find(x => String(x[2]).toLowerCase() === e.key.toLowerCase());
    if (!t) return;
    if (spring.key && spring.key !== e.key.toLowerCase()) return;
    spring.key = e.key.toLowerCase(); spring.prev = tool; spring.t = performance.now(); spring.tool = t[0]; spring.wait = false;
  }, true);
  const revert = () => { const p = spring.prev; spring.key = null; spring.wait = false; if (p && typeof tool !== 'undefined' && tool !== p) { try { setTool(p); } catch (e) { /* 無視 */ } say('元のツールに戻しました'); } };
  doc.addEventListener('keyup', e => {
    if (!spring.key || e.key.toLowerCase() !== spring.key) return;
    const dur = performance.now() - spring.t;
    if (dur < S.springMs || tool !== spring.tool) { spring.key = null; return; }          // 短く押しただけ = ふつうの切り替え
    if (typeof busy === 'function' && busy() || MEAS.drag || (typeof draw !== 'undefined' && draw)) { spring.wait = true; return; }
    revert();
  }, true);
  window.addEventListener('pointerup', () => { if (spring.wait) setTimeout(() => { if (spring.wait) { if (typeof busy === 'function' && busy()) return; const p = spring.prev; spring.key = null; spring.wait = false; if (p && tool !== p) setTool(p); } }, 60); }, true);
  window.addEventListener('blur', () => { spring.key = null; spring.wait = false; });
}

// ================================================================ 8. まとめて編集（向き・姿勢・構え・名前）
const BATCH = {
  face(deg) { const ids = needSel(1); if (!ids) return false; if (!isFinite(deg)) { toast('向きを数字（度）で入れてください', 'info'); return false; } setAttr(ids, {face: faceStrOf(+deg)}); toast(`${ids.length}人の向きを ${fnum(deg)}° にしました（客席 0°・上手 90°・奥 180°・下手 −90°）`, 'ok', {undo: true}); return true; },
  faceWord(w) { const ids = needSel(1); if (!ids) return false; setAttr(ids, {face: w}); toast(`${ids.length}人の向きを「${{front: '客席', back: '奥', kami: '上手', shimo: '下手', center: '中心', out: '外', travel: '進行方向'}[w]}」にしました`, 'ok', {undo: true}); return true; },
  pose(v) { const ids = needSel(1); if (!ids) return false; applyFx('sel', 'pose', v); toast(`${ids.length}人の姿勢を変えました`, 'ok', {undo: true}); return true; },
  carry(v) { const ids = needSel(1); if (!ids) return false; applyFx('sel', 'carry', v); toast(`${ids.length}人の楽器の構えを変えました`, 'ok', {undo: true}); return true; },
  // 場所の順（左→右・前→奥など）に、名前を割り当てる。選んでいなければ全員
  names(order, mode, text, start, pad, scope) {
    if (!ensureEdit()) return false;
    const D = R.data, ids0 = selIds(), ids = ids0.length && scope !== 'all' ? ids0 : D.performers.map((_, i) => i), ord = P.orderOnField(curPos(), ids, order);
    let names;
    if (mode === 'list') names = String(text || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    else names = P.serialNames(text || 'メンバー{n}', ord.length, +start || 1, +pad || 0);
    if (!names.length) { toast('名前（1行に1人）を入れてください', 'info'); return false; }
    const cast = Object.assign({}, castMap()); let n = 0;
    ord.forEach((i, j) => { if (names[j] != null) { cast[D.performers[i].id] = names[j]; n++; } });
    M.header = JKReports.meta.set(M.header, 'cast', cast); edited(false);
    toast(`${n}人に名前をつけました（${ORDER_NAMES[order]}の順）`, 'ok', {undo: true, sub: names.length > ord.length ? `名前が${names.length - ord.length}個あまりました` : names.length < ord.length ? `名前が足りず${ord.length - names.length}人は変えていません` : ''}); return true;
  },
};
const ORDER_NAMES = {'lr-fb': '左→右・前→奥', 'rl-fb': '右→左・前→奥', 'fb-lr': '前→奥・左→右', 'bf-lr': '奥→前・左→右'};
// ---- メモ（セット・メンバー）。.jk のコメント行に入る。レポートに出る ----
function setNote(k) { try { return (JKReports.meta.get(M.sets[k].note, 'set') || {}).n || ''; } catch (e) { return ''; } }
function writeSetNote(k, text) {
  const cur = JKReports.meta.get(M.sets[k].note, 'set') || {};
  M.sets[k].note = JKReports.meta.set(M.sets[k].note, 'set', Object.assign({}, cur, {n: text.trim()})); edited(false);
}
function writeMemberNote(id, text) {
  const cur = Object.assign({}, memberNotes()); if (text.trim()) cur[id] = text.trim(); else delete cur[id];
  M.header = JKReports.meta.set(M.header, 'pcmember', cur); edited(false);
}

// ================================================================ 6. 履歴・スナップショット・最近のファイル・ドロップ・自動保存
const HIST = {list: [], seq: 0, kind: null, subs: []};
const HIST_MAX = 400, HIST_CHARS = 30e6;
const hhmmss = t => { const d = new Date(t), z = n => String(n).padStart(2, '0'); return `${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
function histInit() { if (HIST.list.length || !ready() || isMob()) return; HIST.list.push({id: ++HIST.seq, t: Date.now(), label: '開いた時点', src: currentSource(), kind: 'base', baseSrc: currentSource()}); }
function histLog(source) {
  if (!HIST.list.length || isMob()) return;
  const last = HIST.list[HIST.list.length - 1]; if (last.src === source) return;
  const kind = HIST.kind || 'edit', now = Date.now();
  if (kind === 'edit' && last.kind === 'edit' && now - last.t < 1600) { last.src = source; last.t = now; last.label = P.describeEdit(last.baseSrc, source); histNotify(); return; }
  const d = P.describeEdit(last.src, source);
  HIST.list.push({id: ++HIST.seq, t: now, label: kind === 'undo' ? `元に戻した（${d}）` : kind === 'redo' ? `やり直した（${d}）` : kind === 'jump' ? `${HIST.jumpLabel || '以前の状態'}に戻した` : kind === 'snap' ? `スナップショット「${HIST.jumpLabel}」を復元` : d, src: source, kind, baseSrc: last.src});
  let chars = 0; for (const e of HIST.list) chars += e.src.length;
  while (HIST.list.length > HIST_MAX || (chars > HIST_CHARS && HIST.list.length > 20)) { const r = HIST.list.splice(1, 1)[0]; chars -= r.src.length; }
  histNotify();
}
const histNotify = () => { HIST.subs.forEach(f => f()); };
wrapFn('recordEdit', o => function (source) { const r = o.apply(this, arguments); try { histLog(source); } catch (e) { console.error(e); } return r; });
for (const nm of ['undo', 'redo']) wrapFn(nm, o => function () { HIST.kind = nm; try { return o.apply(this, arguments); } finally { HIST.kind = null; } });
wrapFn('adoptLocal', o => function () { HIST.list.length = 0; HIST.seq = 0; histNotify(); const p = o.apply(this, arguments); Promise.resolve(p).then(() => { try { recentAdd(); } catch (e) { /* 無視 */ } }); return p; });
function applySource(s, kind, label) {
  if (typeof bumpBefore !== 'undefined' && bumpBefore !== null) flushBump();
  stopPlay(); playT = null; pushUndo(currentSource()); clearEditTimers();
  HIST.kind = kind; HIST.jumpLabel = label; try { recordEdit(s); } finally { HIST.kind = null; }
  return compile(s, true);
}
function histJump(id) {
  const e = HIST.list.find(x => x.id === id); if (!e || !ready()) return;
  if (e.src === currentSource()) { toast('今の状態です', 'info'); return; }
  applySource(e.src, 'jump', `「${e.label}」の時点`); toast(`「${e.label}」の時点に戻しました`, 'ok', {undo: true, sub: '以前の履歴はそのまま残っています'});
}

// ---- IndexedDB（スナップショット・最近のファイル）----
let dbP = null;
function idb() {
  if (dbP) return dbP;
  dbP = new Promise((res, rej) => {
    if (!window.indexedDB) { rej(new Error('IndexedDB なし')); return; }
    const rq = indexedDB.open('jk_pc', 1);
    rq.onupgradeneeded = () => { const db = rq.result; db.createObjectStore('snaps', {keyPath: 'id', autoIncrement: true}).createIndex('show', 'show'); db.createObjectStore('recent', {keyPath: 'name'}); };
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  });
  return dbP;
}
function dbDo(store, mode, fn) {
  return idb().then(db => new Promise((res, rej) => { const t = db.transaction(store, mode), rq = fn(t.objectStore(store)); t.oncomplete = () => res(rq ? rq.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }));
}
const snapAdd = (name, src, auto) => dbDo('snaps', 'readwrite', s => s.add({show: showKey(), name, t: Date.now(), src, auto: !!auto, sets: M ? M.sets.length : 0, people: R ? R.data.performers.length : 0}));
const snapAll = () => dbDo('snaps', 'readonly', s => s.index('show').getAll(showKey())).then(l => (l || []).sort((a, b) => b.t - a.t));
const snapDel = id => dbDo('snaps', 'readwrite', s => s.delete(id));
const snapGet = id => dbDo('snaps', 'readonly', s => s.get(id));
async function snapSave(name, auto) {
  if (!ready()) return false;
  const nm = (name || '').trim() || `チェックポイント ${hhmmss(Date.now())}`;
  try {
    await snapAdd(nm, currentSource(), auto);
    if (auto) { const l = (await snapAll()).filter(x => x.auto); for (const x of l.slice(8)) await snapDel(x.id); }
    if (!auto) toast(`スナップショット「${nm}」を保存しました`, 'ok', {sub: 'この端末のブラウザに保存されます（.jk ファイルとは別）'});
    snapNotify(); return true;
  } catch (e) { toast('スナップショットを保存できませんでした', 'err'); return false; }
}
const snapSubs = []; const snapNotify = () => snapSubs.forEach(f => f());
async function snapRestore(id) {
  const s = await snapGet(id); if (!s || !ready()) return;
  applySource(s.src, 'snap', s.name); toast(`「${s.name}」を復元しました`, 'ok', {undo: true, sub: '今までの状態は「元に戻す」で戻れます'});
}
async function snapCompare(id) {
  const s = await snapGet(id); if (!s || !ready()) return null;
  const r = await fetch('/api/compile', {method: 'POST', body: s.src}).then(x => x.json());
  if (!r.ok) { toast('このスナップショットは読めません', 'err'); return null; }
  snapCmp = {name: s.name, D: r.data}; redrawNow();
  return P.diffShows(snapCmp.D, R.data);
}
function snapCompareClear() { snapCmp = null; redrawNow(); }
// ---- 最近のファイル（ブラウザ版のみ。中身も控える）----
function recentAdd() {
  if (!window.JK_LOCAL || !ready() || isMob()) return;
  const name = $$('fname') ? $$('fname').textContent : ''; if (!name) return;
  const srcT = currentSource(); if (srcT.length > 3e6) return;
  dbDo('recent', 'readwrite', s => s.put({name, t: Date.now(), src: srcT, sets: M.sets.length})).then(() => dbDo('recent', 'readonly', s => s.getAll())).then(l => {
    l.sort((a, b) => b.t - a.t); return Promise.all(l.slice(10).map(x => dbDo('recent', 'readwrite', s => s.delete(x.name))));
  }).then(() => snapNotify()).catch(() => { /* 保存できなくても困らない */ });
}
const recentAll = () => dbDo('recent', 'readonly', s => s.getAll()).then(l => (l || []).sort((a, b) => b.t - a.t));
async function recentOpen(name) {
  const l = await recentAll(), it = l.find(x => x.name === name); if (!it) return;
  if (typeof loadLocal === 'function' && window.JK_LOCAL) loadLocal(it.src, it.name, null);
}
// 保存したときも最近に入れる（.jk の中身が最新になる）
wrapFn('save', o => function () { const r = o.apply(this, arguments); Promise.resolve(r).then(() => { try { recentAdd(); } catch (e) { /* 無視 */ } }); return r; });

// ---- 自動保存の間隔 ----
let autoTimer = 0, autoLast = '';
function autosaveApply() {
  clearInterval(autoTimer); autoTimer = 0;
  if (!(S.autosaveSec > 0) || isMob()) return;
  autoTimer = setInterval(async () => {
    if (!ready() || document.hidden) return;
    const cur = currentSource(); if (cur === autoLast || (typeof dirty !== 'undefined' && !dirty)) return;
    autoLast = cur;
    try {
      if (window.JK_PROJECT && JK_PROJECT.checkpoint) JK_PROJECT.checkpoint();
      if (!window.JK_LOCAL) { await save(); }                                                 // ローカルサーバ版は、ファイルへ保存
      else await snapSave('自動保存 ' + hhmmss(Date.now()), true);
      say(`自動保存しました（${hhmmss(Date.now())}）`);
    } catch (e) { /* 次の回に */ }
  }, S.autosaveSec * 1000);
}

// ---- ファイルのドロップ（.jk は今までどおり。ほかの種類はここで受ける）----
function setupDrop() {
  window.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files') && !isMob()) e.preventDefault(); }, true);
  window.addEventListener('drop', async e => {
    if (isMob() || !e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    const files = [...e.dataTransfer.files];
    if (files.every(f => /\.jk$/i.test(f.name))) return;                                   // .jk だけなら、editor.html の処理に任せる
    e.preventDefault(); e.stopImmediatePropagation();
    for (const f of files) await dropOne(f);
  }, true);
}
async function dropOne(f) {
  const n = f.name || '';
  try {
    if (/\.jk$/i.test(n)) { if (typeof loadLocal === 'function') await loadLocal(await f.text(), n, null); }
    else if (/\.(musicxml|mxl|xml)$/i.test(n)) await dropXml(f);
    else if (/\.(mp3|wav|m4a|aac|ogg|oga|flac|opus|webm)$/i.test(n) || /^audio\//.test(f.type)) await dropAudio(f);
    else if (/\.(csv|tsv|txt)$/i.test(n) || /(csv|tab-separated|plain)/.test(f.type)) { const t = await f.text(); castDialog(t, n); }
    else toast(`「${n}」は読み込めません`, 'info', {sub: '.jk・.musicxml・音声・.csv に対応しています'});
  } catch (e) { toast(`「${n}」を読み込めませんでした: ${e.message || e}`, 'err'); }
}
async function dropXml(f) {
  if (!ready()) { toast('先にショーを開いてください', 'info'); return; }
  if (typeof jkImportMusicXml === 'undefined' && window.jkMod) await jkMod.use('score');   // 譜面の部品は初めて使うときに読む
  const text = /\.mxl$/i.test(f.name) ? await jkUnpackMxl(await f.arrayBuffer()) : await f.text();
  let r = jkImportMusicXml(text);
  if (r.parts.length > 1) {
    const pick = await modal('MusicXML の読み込み', `「${f.name}」のどのパートを読み込みますか？`, [{label: 'やめる', value: -1}, ...r.parts.map((nm, k) => ({label: nm, value: k, cls: k === 0 ? 'pri' : ''}))]);
    if (typeof pick !== 'number' || pick < 0) return;
    r = jkImportMusicXml(text, pick);
  }
  M.parts.push({name: r.name, group: defaultPartGroup(), meter: r.meter, start: null, src: r.notation, note: [], line: 0});
  edited(true); toast(`楽譜のパート「${r.name}」を取り込みました`, 'ok', {undo: true, sub: r.warnings && r.warnings.length ? r.warnings[0] : '「楽譜」タブで、どの人たちが弾くか決められます'});
}
async function dropAudio(f) {
  if (!window.jkPw || !jkPw.loadAudioBlob) { toast('音楽の読み込みはこの版では使えません', 'info'); return; }
  if (!ready()) { toast('先にショーを開いてください', 'info'); return; }
  try { jkPw.openPane('pmusic'); } catch (e) { /* 無視 */ }
  await jkPw.loadAudioBlob(f, f.name);
  toast(`音楽「${f.name}」を読み込みました`, 'ok', {sub: '「音楽」タブで、カウントを曲に合わせられます'});
}

// ================================================================ 7. データの書き出し・取り込み
function download(name, text, type) {
  const b = new Blob([text], {type: type || 'text/plain'}), a = doc.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return b.size;
}
const baseName = () => (($$('fname') && $$('fname').textContent) || R.data.name || 'show').replace(/\.jk$/i, '');
const rowsOpts = o => Object.assign({cast: castMap(), instrName: JKR ? JKReports.instrName : null}, o);
const DATA = {
  csv(o) {
    if (!ready()) return false; o = Object.assign({units: 'both', all: true}, o);
    const rows = P.coordsRows(R.data, rowsOpts({units: o.units, sets: o.all ? null : [kNow()]}));
    const n = download(`${baseName()}_座標${o.all ? '' : '_セット' + R.data.sets[kNow()].name}.csv`, P.toCSV(rows), 'text/csv;charset=utf-8');
    toast(`座標表を書き出しました（${rows.length - 1}行）`, 'ok', {sub: 'Excel で開けます（UTF-8・BOMつき）'}); return n;
  },
  async copy(o) {
    if (!ready()) return false;
    const rows = P.coordsRows(R.data, rowsOpts({units: (o && o.units) || 'both', sets: [kNow()]})), t = P.toTSV(rows);
    try { await navigator.clipboard.writeText(t); toast(`セット ${R.data.sets[kNow()].name} の座標表をコピーしました（${rows.length - 1}人）`, 'ok', {sub: 'Excel やスプレッドシートにそのまま貼れます'}); DATA.lastCopied = t; return true; }
    catch (e) { dialog('pcp-copy', '座標表（コピーできなかったので、ここからコピーしてください）', `<textarea readonly rows="10" style="width:100%;min-width:420px">${E(t)}</textarea>`, d => d.querySelector('textarea').select()); return false; }
  },
  svgText(o) {
    const D = R.data; o = o || {};
    // 印刷用の SVG は、同じ属性が2回出る要素がある（HTML としては先の方が使われる）。単独の SVG・PNG（XML）では不正なので、先の方だけ残す
    const dedupe = t => t.replace(/<([a-zA-Z][\w-]*)((?:\s+[\w:-]+="[^"]*")+)(\s*\/?)>/g, (m, tag, attrs, end) => { const seen = new Set(); return `<${tag}` + attrs.replace(/\s+([\w:-]+)="[^"]*"/g, (a, n) => (seen.has(n) ? '' : (seen.add(n), a))) + end + '>'; });
    return dedupe(jkField.printSvg(D, {k: kNow(), maxH: '1000mm'})).replace('<svg ', '<svg width="1400" ');
  },
  svg() { if (!ready()) return false; const t = DATA.svgText(); download(`${baseName()}_セット${R.data.sets[kNow()].name}.svg`, t, 'image/svg+xml'); toast('隊形図を SVG で書き出しました（グリッドつき）', 'ok'); return true; },
  png() {
    if (!ready()) return false;
    const t = DATA.svgText(), img = new Image(), url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t);
    img.onload = () => {
      const w = 1600, h = Math.round(w * (img.naturalHeight || 900) / (img.naturalWidth || 1600)), c = doc.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      c.toBlob(b => { const a = doc.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${baseName()}_セット${R.data.sets[kNow()].name}.png`; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('隊形図を PNG で書き出しました（グリッドつき）', 'ok'); }, 'image/png');
    };
    img.onerror = () => toast('PNG を作れませんでした（SVG なら書き出せます）', 'err');
    img.src = url; return true;
  },
};
// ---- 名簿の取り込み（CSV・TSV・Excel からの貼り付け）----
function castDialog(text, fileName) {
  if (!ready()) { toast('先にショーを開いてください', 'info'); return; }
  const D = R.data;
  const body = `<div class="pcp-h">Excel・スプレッドシートからコピーした表を貼り付けるか、CSV/TSV を読み込みます。${fileName ? `（読み込み: ${E(fileName)}）` : ''}</div>` +
    `<textarea id="pcp-cast-t" rows="7" spellcheck="false" placeholder="ID\t名前&#10;tp1\t山田 太郎&#10;tp2\t鈴木 花子" style="width:100%;min-width:440px">${E(text || '')}</textarea>` +
    `<div class="pcp-row"><label>割り当て方 <select id="pcp-cast-mode"><option value="auto">自動で判断</option><option value="id">ID の列（tp1 など）</option><option value="part-num">パートの列＋その中の順番</option><option value="order">並びの順（下で決める）</option></select></label>` +
    `<label>並び <select id="pcp-cast-order"><option value="">名簿の順（tp1, tp2 … のまま）</option><option value="lr-fb">場所の順: 左→右・前→奥</option><option value="fb-lr">場所の順: 前→奥・左→右</option><option value="rl-fb">場所の順: 右→左・前→奥</option><option value="bf-lr">場所の順: 奥→前・左→右</option></select></label>` +
    `<label class="pcp-ck"><input type="checkbox" id="pcp-cast-keep" checked> いまの名前は残す（空の人だけ）</label></div>` +
    `<div class="pcp-row"><span class="pcp-h">列の指定:</span><label>ID <select id="pcp-cast-cid"></select></label><label>名前 <select id="pcp-cast-cnm"></select></label><label>パート <select id="pcp-cast-cpt"></select></label></div>` +
    `<div class="pcp-prev" id="pcp-cast-prev"></div><div class="pcp-row"><button type="button" class="pcp-b pri" id="pcp-cast-ok">名簿に入れる</button><button type="button" class="pcp-b" id="pcp-cast-pick">ファイルを選ぶ…</button><button type="button" class="pcp-b" id="pcp-cast-close">閉じる</button></div>`;
  dialog('pcp-cast', '名簿（名前）の取り込み', body, d => {
    const upd = () => {
      const rows = P.parseTable($$('pcp-cast-t').value), mode = $$('pcp-cast-mode').value, ord = $$('pcp-cast-order').value;
      const ncol = Math.max(0, ...rows.map(r => r.length)), head = rows[0] || [];
      for (const id of ['cid', 'cnm', 'cpt']) {
        const s = $$('pcp-cast-' + id), cur = s.value, want = '<option value="">自動</option>' + Array.from({length: ncol}, (_, c) => `<option value="${c}">${c + 1}列${head[c] ? '（' + E(String(head[c]).slice(0, 8)) + '）' : ''}</option>`).join('');
        if (s.dataset.n !== String(ncol) + '|' + head.join(',')) { s.innerHTML = want; s.dataset.n = String(ncol) + '|' + head.join(','); s.value = cur; }
      }
      const opt = {mode};
      for (const [id, key] of [['cid', 'idCol'], ['cnm', 'nameCol'], ['cpt', 'partCol']]) { const v = $$('pcp-cast-' + id).value; if (v !== '') opt[key] = +v; } if (ord) opt.order = P.orderOnField(curPos(), D.performers.map((_, i) => i), ord);
      const r = P.mapCast(rows, D, opt); d.__r = r;
      const names = Object.entries(r.assign);
      $$('pcp-cast-prev').innerHTML = rows.length ? `<b>${names.length}人に入ります</b>（判断: ${{id: 'IDの列', 'part-num': 'パート＋順番', order: '並び順'}[r.mode]}${r.header ? '・1行目は見出し' : ''}）` +
        `<div class="pcp-chips">${names.slice(0, 40).map(([id, nm]) => `<span><b>${E(id)}</b> ${E(nm)}</span>`).join('')}${names.length > 40 ? `<span>…ほか${names.length - 40}人</span>` : ''}</div>` +
        (r.problems.length ? `<div class="pcp-warn">${r.problems.slice(0, 4).map(E).join('<br>')}${r.problems.length > 4 ? `<br>…ほか${r.problems.length - 4}件` : ''}</div>` : '') : '<div class="pcp-h">表を貼り付けると、ここに結果が出ます</div>';
      $$('pcp-cast-ok').disabled = !names.length;
    };
    d.addEventListener('input', upd); d.addEventListener('change', upd);
    $$('pcp-cast-pick').onclick = () => { const f = doc.createElement('input'); f.type = 'file'; f.accept = '.csv,.tsv,.txt,text/*'; f.onchange = async () => { if (f.files[0]) { $$('pcp-cast-t').value = await f.files[0].text(); upd(); } }; f.click(); };
    $$('pcp-cast-close').onclick = () => closeDialog('pcp-cast');
    $$('pcp-cast-ok').onclick = () => {
      const r = d.__r; if (!r) return; const cur = castMap(), keep = $$('pcp-cast-keep').checked, out = Object.assign({}, cur);
      for (const [id, nm] of Object.entries(r.assign)) if (!(keep && cur[id])) out[id] = nm;
      M.header = JKReports.meta.set(M.header, 'cast', out); edited(false); closeDialog('pcp-cast');
      toast(`${Object.keys(r.assign).length}人の名前を名簿に入れました`, 'ok', {undo: true, sub: '名簿・個人ドリルブック・ホバーカードに出ます'});
    };
    upd();
  });
}

// ================================================================ 9. 別窓の3D・発表モード
const BC_NAME = 'jk-pc-sync';
let bc = null, popup = null, popTimer = 0, popLastT = -1, popBusy = false;
const SYNC_JS = `(function(){try{var bc=new BroadcastChannel('${BC_NAME}'),me=Math.random().toString(36).slice(2),post=0;
function setT(v){t=v;playing=false;try{$('play').textContent='▶ 再生'}catch(e){}if(window.__jkpOd)window.__jkpOd();}
var od=draw;window.__jkpOd=function(){od()};draw=function(){od();var n=Date.now();if(n-post>60){post=n;bc.postMessage({type:'t',t:t,from:me,pop:1});}};
bc.onmessage=function(ev){var m=ev.data||{};if(m.from===me)return;
if(m.type==='t'){t=m.t;if(playing){playing=false;try{$('play').textContent='▶ 再生'}catch(e){}}od();}
else if(m.type==='sel'){sel=m.ids&&m.ids.length?m.ids[0]:-1;od();}
else if(m.type==='ping')bc.postMessage({type:'ready',from:me});};
document.title='【別窓】'+document.title;bc.postMessage({type:'ready',from:me});}catch(e){}})();`;
function previewHtmlFor() {
  let h = null;
  try { h = window.JK_LOCAL ? JK_LOCAL.previewHtml(R.data, R.data.name) : null; } catch (e) { return null; }   // ひな形をまだ読んでいないとき（popoutOpen が先に待つ）
  if (h == null) return null;
  return h.replace(/<\/body>/i, () => '<script>' + SYNC_JS + '<' + '/script></body>');
}
function popoutOpen() {
  if (!ready()) { toast('先にショーを開いてください', 'info'); return false; }
  if (typeof lastErr !== 'undefined' && lastErr) { toast('エラーを直してから開いてください', 'info'); return false; }
  if (window.JK_LOCAL && JK_LOCAL.previewIsReady && !JK_LOCAL.previewIsReady()) { JK_LOCAL.previewReady().then(() => popoutOpen(), () => toast('別窓を準備できませんでした', 'err')); return true; }   // ひな形は初めて使うときに読む
  const h = previewHtmlFor();
  if (h == null) { // サーバ版: プレビューのページをそのまま別窓に（時刻・選択の同期はブラウザ版のみ）
    window.open('/preview', '_blank', 'popup,width=1100,height=760'); toast('別窓で開きました（同期はブラウザ版で使えます）', 'info'); return true;
  }
  if (!bc && window.BroadcastChannel) {
    bc = new BroadcastChannel(BC_NAME);
    bc.onmessage = ev => {
      const m = ev.data || {};
      if (m.type === 'ready') { popSendAll(); }
      else if (m.type === 't' && m.pop && ready() && !popBusy) { if (Math.abs(m.t - popLastT) < 1e-6) return; popLastT = m.t; popBusy = true; try { if (!playing) drawAt(m.t); } catch (e) { /* 無視 */ } popBusy = false; }
    };
  }
  const url = URL.createObjectURL(new Blob([h], {type: 'text/html'})) + '#view=3d';
  if (popup && !popup.closed) { popup.location.replace(url); popup.focus(); }
  else popup = window.open(url, 'jk-pc-popout', 'popup,width=1180,height=780');
  if (!popup) { toast('別窓がブロックされました。ブラウザの設定で許可してください', 'err'); return false; }
  toast('別窓で3Dを開きました', 'ok', {sub: '再生位置と選んだ人が連動します。2台目のモニターへ動かしてください'}); popSendAll(); return true;
}
function popSendAll() { if (!bc) return; try { bc.postMessage({type: 't', t: playheadT(), from: 'ed'}); bc.postMessage({type: 'sel', ids: selIds(), from: 'ed'}); } catch (e) { /* 無視 */ } }
const popAlive = () => !!(popup && !popup.closed);
function setupPopSync() {
  // 発表モードのキーは、ショートカット表（shortcuts.js。window の捕捉段階）より先に受ける。この関数は shortcuts.js より前に呼ばれる
  window.addEventListener('keydown', e => { if (PRES.el && PRES.onKey) PRES.onKey(e); }, true);
  wrapFn('updatePlayhead', o => function () { const r = o.apply(this, arguments); try { if (bc && popAlive() && R) { const t = playheadT(); if (Math.abs(t - popLastT) > 1e-6) { popLastT = t; bc.postMessage({type: 't', t, from: 'ed'}); } } } catch (e) { /* 無視 */ } return r; });
  const o = window.updateSel; if (typeof o === 'function') { const w = function () { const r = o.apply(this, arguments); try { if (bc && popAlive()) bc.postMessage({type: 'sel', ids: selIds(), from: 'ed'}); } catch (e) { /* 無視 */ } return r; }; w.__pc = true; window.updateSel = w; }
  // ショーを直したら、少し待って別窓を作り直す（別窓の絵は、開いたときのデータ）
  redrawHooks.push(() => { if (!popAlive()) return; clearTimeout(popTimer); popTimer = setTimeout(() => { if (popAlive() && ready()) { const h = previewHtmlFor(); if (h) popup.location.replace(URL.createObjectURL(new Blob([h], {type: 'text/html'})) + '#view=3d'); } }, 1500); });
}
// ---- 発表モード（全画面で、セット名・カウントを大きく。リハーサルの投影用）----
const PRES = {el: null, raf: 0, t: 0, playing: false, last: 0, fld: null, dots: [], speed: 1, onKey: null, names: false};
function presOpen() {
  if (!ready()) { toast('先にショーを開いてください', 'info'); return false; }
  if (PRES.el) return true;
  const D = R.data, total = totalOf(D);
  const o = doc.createElement('div'); o.id = 'pcp-pres'; o.className = 'pcp-pres'; o.tabIndex = -1;
  o.innerHTML = `<div class="ph"><div class="pt">${E(D.name)}</div><div class="px"><button type="button" data-p="names" title="名前を出す（N）">名前</button><button type="button" data-p="full" title="全画面（F）">全画面</button><button type="button" data-p="close" title="終了（Esc）">終了 Esc</button></div></div>` +
    `<div class="pm"><div class="pset"><span class="pl">セット</span><b id="pcp-pset">1</b></div><div class="pc"><span class="pl">カウント</span><b id="pcp-pcnt">0</b><small id="pcp-pcnt2"></small></div></div>` +
    `<svg id="pcp-psvg"></svg><div class="pb"><button type="button" data-p="prev">◀ 前のセット</button><button type="button" data-p="play" id="pcp-pplay">▶ 再生</button><button type="button" data-p="next">次のセット ▶</button><input type="range" id="pcp-pslide" min="0" max="${total}" step="0.01" value="0"><select id="pcp-pspeed"><option value="0.5">×0.5</option><option value="1" selected>×1</option><option value="1.5">×1.5</option></select><span class="pk">Space 再生 ・ ←→ セット ・ N 名前 ・ F 全画面 ・ Esc 終了</span></div>`;
  doc.body.appendChild(o); PRES.el = o; PRES.t = typeof playT !== 'undefined' && playT !== null ? playT : (D.sets[kNow()].start + D.sets[kNow()].counts); PRES.playing = false;
  stopPlay(); const s2 = o.querySelector('#pcp-psvg'); PRES.fld = jkField(s2, D.field); PRES.svg = s2;
  const Y = PRES.fld.Y, dotR = (isFB() ? 0.95 : 0.34) * 1.15;
  const g = PRES.fld.el('g', {}); PRES.dots = D.performers.map((p, i) => {
    const grp = PRES.fld.el('g', {}, g), c = PRES.fld.el('circle', {r: dotR, fill: D.sections[p.sec].color, stroke: '#000', 'stroke-width': dotR * 0.18}, grp);
    const f = PRES.fld.el('line', {stroke: '#000', 'stroke-width': dotR * 0.3, 'stroke-linecap': 'round', opacity: 0.75}, grp);
    const t = PRES.fld.el('text', {'font-size': dotR * 1.5, 'text-anchor': 'middle', fill: '#fff', stroke: '#000', 'stroke-width': dotR * 0.25, 'paint-order': 'stroke', display: 'none'}, grp); t.textContent = p.id;
    return {c, f, t};
  });
  const draw = () => {
    const t = Math.max(0, Math.min(PRES.t, total)), k = jkSetAt(D, t), s = D.sets[k];
    for (let i = 0; i < PRES.dots.length; i++) {
      const st = jkState(D, i, t), [x, y] = st.p, fa = jkFacing(st) * Math.PI / 180, d = PRES.dots[i];
      d.c.setAttribute('cx', x); d.c.setAttribute('cy', Y(y)); d.f.setAttribute('x1', x); d.f.setAttribute('y1', Y(y)); d.f.setAttribute('x2', x + Math.cos(fa) * dotR * 1.1); d.f.setAttribute('y2', Y(y + Math.sin(fa) * dotR * 1.1));
      d.t.setAttribute('x', x); d.t.setAttribute('y', Y(y) - dotR * 1.3); d.t.setAttribute('display', PRES.names ? 'inline' : 'none');
    }
    const into = t - s.start, inMove = into < s.counts - 1e-9, cnt = k === 0 ? Math.floor(t) + 1 : inMove ? Math.min(s.counts, Math.floor(into) + 1) : s.counts + Math.min(s.hold, Math.floor(into - s.counts) + 1);
    o.querySelector('#pcp-pset').textContent = s.name;
    o.querySelector('#pcp-pcnt').textContent = String(Math.max(1, Math.floor(cnt)));
    o.querySelector('#pcp-pcnt2').textContent = k === 0 ? (s.hold ? `ホールド ${fnum(s.hold)}` : '開始位置') : inMove ? `/ ${fnum(s.counts)}　移動` : `ホールド / ${fnum(s.hold)}`;
    o.querySelector('#pcp-pslide').value = t;
    o.classList.toggle('hold', !inMove);
  };
  const tick = now => {
    if (!PRES.el) return;
    if (PRES.playing) { const dt = Math.min(0.1, (now - PRES.last) / 1000); PRES.t += dt * jkTempoAt(D, PRES.t) / 60 * PRES.speed; if (PRES.t >= total) { PRES.t = total; PRES.playing = false; o.querySelector('#pcp-pplay').textContent = '▶ 最初から'; } }
    PRES.last = now; draw(); PRES.raf = requestAnimationFrame(tick);
  };
  const jump = dir => { const arrive = k => D.sets[k].start + D.sets[k].counts; let tt = PRES.t; if (dir > 0) { tt = total; for (let k = 0; k < D.sets.length; k++) if (arrive(k) > PRES.t + 1e-6) { tt = arrive(k); break; } } else { tt = 0; for (let k = D.sets.length - 1; k >= 0; k--) if (arrive(k) < PRES.t - 1e-6) { tt = arrive(k); break; } } PRES.t = tt; };
  const toggle = () => { if (PRES.t >= total - 1e-6) PRES.t = 0; PRES.playing = !PRES.playing; PRES.last = performance.now(); o.querySelector('#pcp-pplay').textContent = PRES.playing ? '❚❚ 停止' : '▶ 再生'; };
  o.addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) { if (e.target.closest('#pcp-psvg')) toggle(); return; }
    const a = b.dataset.p;
    if (a === 'close') presClose(); else if (a === 'play') toggle(); else if (a === 'prev') jump(-1); else if (a === 'next') jump(1);
    else if (a === 'names') PRES.names = !PRES.names; else if (a === 'full') presFull();
  });
  o.querySelector('#pcp-pslide').oninput = e => { PRES.t = +e.target.value; PRES.playing = false; o.querySelector('#pcp-pplay').textContent = '▶ 再生'; };
  o.querySelector('#pcp-pspeed').onchange = e => { PRES.speed = +e.target.value; };
  PRES.onKey = e => {
    if (e.target && /^(INPUT|SELECT)$/.test(e.target.tagName) && e.key !== 'Escape') return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); presClose(); }
    else if (e.code === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); toggle(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); jump(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); jump(-1); }
    else if (e.key === 'Home') { e.preventDefault(); e.stopImmediatePropagation(); PRES.t = 0; }
    else if (e.key === 'End') { e.preventDefault(); e.stopImmediatePropagation(); PRES.t = total; }
    else if (/^n$/i.test(e.key)) { e.stopImmediatePropagation(); PRES.names = !PRES.names; }
    else if (/^f$/i.test(e.key)) { e.stopImmediatePropagation(); presFull(); }
    else e.stopImmediatePropagation();
  };
  PRES.raf = requestAnimationFrame(tick); o.focus();
  return true;
}
function presFull() { const o = PRES.el; if (!o) return; if (doc.fullscreenElement) doc.exitFullscreen(); else if (o.requestFullscreen) o.requestFullscreen().catch(() => { /* 無視 */ }); }
function presClose() {
  if (!PRES.el) return;
  cancelAnimationFrame(PRES.raf);
  if (doc.fullscreenElement) doc.exitFullscreen().catch(() => { /* 無視 */ });
  PRES.el.remove(); PRES.el = null; PRES.playing = false;
}

// ================================================================ 10. カウント計算
function countCalcOpen() {
  const D = ready() ? R.data : null, k = D ? kNow() : 0, tempo = D ? (D.sets[k].tempo || D.tempo) : 120, cnt = D ? (D.sets[k].counts || 8) : 8;
  dialog('pcp-calc', 'カウント計算', `<div class="pcp-grid2"><label class="pcp-f"><span>テンポ（BPM）</span><input type="number" id="pcp-cc-bpm" value="${fnum(tempo)}" min="1" step="1"></label><label class="pcp-f"><span>カウント数</span><input type="number" id="pcp-cc-cnt" value="${fnum(cnt)}" min="0" step="1"></label>` +
    `<label class="pcp-f"><span>拍子（1小節の拍数）</span><input type="number" id="pcp-cc-bar" value="4" min="1" step="1"></label><label class="pcp-f"><span>逆算: 秒数 → カウント</span><input type="number" id="pcp-cc-sec" value="10" min="0" step="0.5"></label></div>` +
    `<div class="pcp-out" id="pcp-cc-out"></div><div class="pcp-h">ショーのテンポは ${fnum(tempo)}（今のセット${D ? ' ' + E(D.sets[k].name) : ''}）。Esc で閉じます。</div>`,
  d => {
    const upd = () => {
      const r = P.countCalc({bpm: $$('pcp-cc-bpm').value, counts: $$('pcp-cc-cnt').value, seconds: $$('pcp-cc-sec').value, beatsPerBar: +$$('pcp-cc-bar').value || 4});
      $$('pcp-cc-out').innerHTML = r ? `<div><b>${fnum(r2(r.seconds))}</b> 秒（${r.mmss}）</div><div>${fnum(r.bars)} 小節</div><div>1カウント = ${fnum(Math.round(r.secPerCount * 1000) / 1000)} 秒</div><div>${fnum($$('pcp-cc-sec').value)} 秒 = <b>${fnum(r2(r.countsFor))}</b> カウント</div>` : '<div>テンポを入れてください</div>';
    };
    d.addEventListener('input', upd); upd();
  });
}

// ================================================================ 11. パネル（整列・選択・見え方・履歴・データ・メモ）
const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  align: ic('<path d="M4 4v16M8 7h10M8 12h6M8 17h12"/>'), sel: ic('<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2.4"/><circle cx="9" cy="10" r="1.8"/><circle cx="15" cy="14" r="1.8"/>'),
  view: ic('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'), hist: ic('<path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.7M4 4v4h4M12 8v4l3 2"/>'),
  data: ic('<path d="M5 6c0-1.4 3.1-2.5 7-2.5s7 1.1 7 2.5-3.1 2.5-7 2.5S5 7.4 5 6zM5 6v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6"/>'), memo: ic('<path d="M5 4h14v16H5zM8 9h8M8 13h8M8 17h5"/>'),
};
const setHtml = (el, h) => { if (el && el.__h !== h) { el.__h = h; el.innerHTML = h; } };
const optNum = (key, vals, fmt) => `<select data-set="${key}">${vals.map(v => `<option value="${v}">${fmt ? fmt(v) : v}</option>`).join('')}</select>`;
function syncChecks() {
  doc.querySelectorAll('[data-set]').forEach(e => { const k = e.dataset.set; if (!(k in S)) return; if (e.type === 'checkbox') e.checked = !!S[k]; else if (doc.activeElement !== e) e.value = String(S[k]); });
}
function setOpt(key, val) {
  S[key] = val; saveS();
  if (key === 'minimap') miniUpdate(); else if (key === 'rulers' || key === 'rulerUnit') rulUpdate(); else if (key === 'autosaveSec') autosaveApply(); else redrawNow();
  syncChecks(); refreshPanels();
}
const ACT = {};
function bindPanel(root) {
  root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled || !root.contains(b)) return; const i = b.dataset.act.indexOf(':'), a = i < 0 ? b.dataset.act : b.dataset.act.slice(0, i), arg = i < 0 ? '' : b.dataset.act.slice(i + 1); const f = ACT[a]; if (f) { try { f(arg, root, b, e); } catch (x) { console.error(x); toast('うまくいきませんでした: ' + (x.message || x), 'err'); } } });
  root.addEventListener('change', e => { const t = e.target; if (!t.dataset || !t.dataset.set) return; const k = t.dataset.set; setOpt(k, t.type === 'checkbox' ? t.checked : typeof S0[k] === 'number' ? +t.value : t.value); });
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) { e.preventDefault(); const b = root.querySelector(`[data-act="${e.target.dataset.enter}"]`); if (b) b.click(); } e.stopPropagation(); });
  root.addEventListener('keyup', e => e.stopPropagation());
}
const rq = (root, s) => root.querySelector(s);
const inVal = (root, s) => { const e = rq(root, s); return e ? e.value : ''; };

// ---- 整列 ----
const PANEL = {};
PANEL.align = mkPanel('pc-align', '整列', ICON.align, 'inspector', root => {
  root.innerHTML =
    sec('そろえる', `<div class="pcp-g3">${btn('align:left', '左（下手）端')}${btn('align:hcenter', '左右の中央')}${btn('align:right', '右（上手）端')}${btn('align:front', '前（客席）端')}${btn('align:vcenter', '前後の中央')}${btn('align:back', '奥端')}</div>` + hint('選んだ人（2人以上）を、いちばん端（または中央）にそろえます。')) +
    sec('等間隔にする', `<div class="pcp-g3">${btn('dist:x', '横に等間隔')}${btn('dist:y', '縦に等間隔')}${btn('dist:path', '線に沿って')}</div>` +
      `<div class="pcp-row"><label>となりと <input type="number" data-enter="eq" id="pcp-eq-n" value="2" min="0.5" step="0.5" style="width:4.2em"> 歩</label>${btn('eq', 'この間隔にそろえる')}</div>` + hint('3人以上で等間隔。「歩」は、いまの歩幅（8 to 5 なら 22.5in）で数えます。')) +
    sec('左右対称・格子', `<div class="pcp-g2">${btn('mirror:x', '左右を入れ替え（中央線）')}${btn('mirror:y', '前後を入れ替え')}${btn('sym:left', '下手側を元に対称に')}${btn('sym:right', '上手側を元に対称に')}</div><div class="pcp-g1">${btn('lattice', '位置を歩の格子に合わせる')}</div>`) +
    sec('数値で変換', `<div class="pcp-g1">${btn('xform', '移動・回転・拡大を数字で…', {title: '動き方を黄色でプレビューしながら入力できます'})}</div>`) +
    sec('まとめて向き・姿勢', `<div class="pcp-row"><label>向き <input type="number" data-enter="face" id="pcp-face-n" value="0" step="15" style="width:4.6em">°</label>${btn('face', '設定')}</div>` +
      `<div class="pcp-g4">${[['front', '客席'], ['back', '奥'], ['kami', '上手'], ['shimo', '下手'], ['center', '中心'], ['out', '外'], ['travel', '進行方向']].map(([v, l]) => btn('facew:' + v, l)).join('')}</div>` +
      `<div class="pcp-row"><label>姿勢 <select id="pcp-pose"><option value="">ふつう（解除）</option>${['attention:気をつけ', 'rest:休め', 'wide:足開き', 'cross:クロス', 'kneel:片膝', 'kneel2:膝つき', 'lunge:ランジ', 'crouch:しゃがみ', 'toe:つま先'].map(s => { const [v, l] = s.split(':'); return `<option value="${v}">${l}</option>`; }).join('')}</select></label>${btn('pose', '設定')}</div>` +
      `<div class="pcp-row"><label>構え <select id="pcp-carry"><option value="">もとのまま</option>${['play:演奏', 'right:右手', 'left:左手', 'front:正面', 'diag:斜め'].map(s => { const [v, l] = s.split(':'); return `<option value="${v}">${l}</option>`; }).join('')}</select></label>${btn('carry', '設定')}</div>` +
      hint('向きは 客席 0°・上手 90°・奥 180°・下手 −90°。選んだ人すべてに入ります。')) +
    sec('名前をつける（場所の順）', `<div class="pcp-row"><label>順 <select id="pcp-nm-order">${Object.entries(ORDER_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>` +
      `<label>範囲 <select id="pcp-nm-scope"><option value="sel">選んだ人</option><option value="all">全員</option></select></label></div>` +
      `<div class="pcp-row"><label>書き方 <select id="pcp-nm-mode"><option value="pat">連番</option><option value="list">リスト</option></select></label><label>型 <input id="pcp-nm-pat" value="メンバー{n}" style="width:8em"></label><label>開始 <input type="number" id="pcp-nm-start" value="1" style="width:3.6em"></label></div>` +
      `<textarea id="pcp-nm-list" rows="3" placeholder="名前を1行に1人（リストのとき）" hidden></textarea><div class="pcp-g1">${btn('names', '場所の順に名前をつける')}</div>` + hint('座っている場所の順（左→右・前→奥など）に、名簿の名前を入れます。IDは変わりません。'));
  rq(root, '#pcp-nm-mode').onchange = e => { rq(root, '#pcp-nm-list').hidden = e.target.value !== 'list'; rq(root, '#pcp-nm-pat').disabled = e.target.value === 'list'; };
  bindPanel(root);
});
Object.assign(ACT, {
  align: m => OPS.align(m), dist: a => OPS.distribute(a), eq: (a, r) => OPS.equalize(inVal(r, '#pcp-eq-n')), mirror: a => OPS.mirror(a), sym: s => OPS.symmetric(s), lattice: () => OPS.lattice(), xform: () => openTransform(),
  face: (a, r) => BATCH.face(parseFloat(inVal(r, '#pcp-face-n'))), facew: w => BATCH.faceWord(w), pose: (a, r) => BATCH.pose(inVal(r, '#pcp-pose')), carry: (a, r) => BATCH.carry(inVal(r, '#pcp-carry')),
  names: (a, r) => { const mode = inVal(r, '#pcp-nm-mode') === 'list' ? 'list' : 'pat'; BATCH.names(inVal(r, '#pcp-nm-order'), mode, mode === 'list' ? inVal(r, '#pcp-nm-list') : inVal(r, '#pcp-nm-pat'), inVal(r, '#pcp-nm-start'), 0, inVal(r, '#pcp-nm-scope')); },
});

// ---- 選択 ----
const FILTER_EX = ['楽器=トランペット かつ 上手側', 'パート=ホルン または パート=トロンボーン', '前側 かつ 奇数', 'x>0 かつ y<10', '警告', '！上手側'];
PANEL.sel = mkPanel('pc-select', '選択', ICON.sel, 'inspector', root => {
  root.innerHTML =
    sec('条件で選ぶ', `<input id="pcp-flt" data-enter="flt:set" placeholder="例: 楽器=トランペット かつ 上手側" spellcheck="false" autocomplete="off">` +
      `<div class="pcp-g3">${btn('flt:set', '選ぶ')}${btn('flt:add', '足す')}${btn('flt:sub', '外す')}</div><div class="pcp-err" id="pcp-flt-err" hidden></div>` +
      `<div class="pcp-chips ex">${FILTER_EX.map(t => `<button type="button" class="pcp-chip" data-act="flt-ex:${E(t)}">${E(t)}</button>`).join('')}</div>` +
      hint('パート／楽器／ID／名前／番号／x／y を = != ~（含む）&gt; &lt; で。上手側・下手側・前側・奥側・奇数・偶数・選択中・警告・ロック中 もそのまま書けます。かつ／または／！、かっこも使えます。')) +
    sec('広げる・反転', `<div class="pcp-g2">${btn('selsame:sec', '同じパートを選ぶ')}${btn('selsame:ins', '同じ楽器を選ぶ')}${btn('selinv', '選択を反転')}${btn('selcross', '通り道が交差する人')}</div>`) +
    sec('名前をつけた選択', `<div class="pcp-dyn" id="pcp-named"></div>` + hint('選んでから「保存」。呼び出しは Ctrl+Alt+1〜9、保存は Ctrl+Alt+Shift+1〜9。')) +
    sec('ロック・隠す・ソロ', `<div class="pcp-g3">${btn('lk:lock', 'ロック')}${btn('lk:hide', '隠す')}${btn('lk:solo', 'ソロ')}</div><div class="pcp-dyn" id="pcp-secs"></div><div class="pcp-g1">${btn('lk-clear', 'すべて解除')}</div>` +
      hint('ロックした人は選べず、ドラッグでも動きません。隠した人は薄くなります。ソロは、その人たちだけを見せます。'));
  bindPanel(root);
}, root => {
  if (!ready()) return;
  const sl = SH().named, rows = [];
  for (let n = 0; n < 9; n++) { const s = sl[n]; rows.push(`<div class="pcp-nr${s ? '' : ' empty'}"><kbd>${n + 1}</kbd><span class="nm">${s ? E(s.name) + `<small>${s.ids.length}人</small>` : '（空）'}</span>` + (s ? `<button type="button" class="pcp-b sm" data-act="nm-call:${n}">呼び出す</button>` : '') + `<button type="button" class="pcp-b sm" data-act="nm-save:${n}" title="今の選択をここに保存">保存</button>` + (s ? `<button type="button" class="pcp-b sm" data-act="nm-ren:${n}" title="名前を変える">名前</button><button type="button" class="pcp-b sm" data-act="nm-del:${n}" title="削除">×</button>` : '') + '</div>'); }
  setHtml(rq(root, '#pcp-named'), rows.join(''));
  const D = R.data, lk = new Set(SH().locked), hd = new Set(SH().hidden), so = new Set(SH().solo);
  const secRow = D.sections.map((s, si) => {
    const ids = D.performers.filter(p => p.sec === si), all = set => ids.length && ids.every(p => set.has(p.id));
    const t = (kind, label, on) => `<button type="button" class="pcp-tg${on ? ' on' : ''}" data-act="sectg:${kind}-${si}" title="${label}">${label[0]}</button>`;
    return `<div class="pcp-sr"><i style="background:${E(s.color)}"></i><span>${E(s.label)}</span>${t('lock', 'ロック', all(lk))}${t('hide', '隠す', all(hd))}${t('solo', 'ソロ', all(so))}</div>`;
  });
  setHtml(rq(root, '#pcp-secs'), secRow.join(''));
});
Object.assign(ACT, {
  flt: (mode, r) => { const t = inVal(r, '#pcp-flt'), res = SEL.filter(t, mode), er = rq(r, '#pcp-flt-err'); er.hidden = res.ok; er.textContent = res.ok ? '' : res.error; },
  'flt-ex': (t, r) => { const i = rq(r, '#pcp-flt'); i.value = t; i.focus(); },
  selsame: k => (k === 'sec' ? SEL.sameSection() : SEL.sameInstrument()), selinv: () => SEL.invert(), selcross: () => SEL.crossing(),
  'nm-call': n => namedRecall(+n), 'nm-save': n => namedSave(+n), 'nm-del': n => namedDelete(+n),
  'nm-ren': n => { const cur = SH().named[+n]; if (!cur) return; dialog('pcp-ren', `スロット${+n + 1}の名前`, `<input id="pcp-ren-i" value="${E(cur.name)}" style="width:100%"><div class="pcp-row"><button type="button" class="pcp-b pri" id="pcp-ren-ok">決定</button></div>`, d => { const ok = () => { namedRename(+n, rq(d, '#pcp-ren-i').value.trim()); closeDialog('pcp-ren'); }; rq(d, '#pcp-ren-ok').onclick = ok; rq(d, '#pcp-ren-i').onkeydown = e => { if (e.key === 'Enter') ok(); }; rq(d, '#pcp-ren-i').select(); }); },
  lk: k => lockSelected(k), 'lk-clear': () => clearLocks(), sectg: a => { const i = a.lastIndexOf('-'); sectionToggle(a.slice(0, i), +a.slice(i + 1)); },
});

// ---- 見え方（拡大・定規・ガイド・残像・移動線・歩幅・比べる）----
PANEL.view = mkPanel('pc-view', '見え方', ICON.view, 'inspector', root => {
  root.innerHTML =
    sec('拡大・移動', `<div class="pcp-g4">${btn('zoom:fit', '全体')}${btn('zoom:100', '100%')}${btn('zoom:200', '200%')}${btn('zoom:sel', '選択に')}</div>` +
      `<div class="pcp-row">${chk('minimap', 'ミニマップ')}${chk('rulers', '定規')}<label>単位 ${`<select data-set="rulerUnit"><option value="m">m</option><option value="steps">歩</option></select>`}</label></div>` +
      hint('ホイール = カーソル位置を中心に拡大／Shift+ホイール = 横移動／Space+ドラッグ・中ボタンドラッグ = 手のひら移動。')) +
    sec('ガイド・計測', `<div class="pcp-row">${chk('guideSnap', 'ガイドに吸い付く')}${chk('smartLines', 'スマートガイド')}${chk('smartSnap', '吸い付く')}</div>` +
      `<div class="pcp-g3">${btn('tool-measure', '計測ツール')}${btn('guides-clear', 'ガイドを消す')}${btn('meas-clear', '計測を消す')}</div>${chk('measureKeep', '計測を残す')}` +
      hint('定規からドラッグしてガイドを引けます（ダブルクリックで削除）。計測は M キー: 2点の距離（m・歩）と角度。')) +
    sec('残像・移動線', `<div class="pcp-row">${chk('onion', '残像')}<label>前 ${optNum('onionPrev', [0, 1, 2, 3, 4])}</label><label>後 ${optNum('onionNext', [0, 1, 2, 3, 4])}</label></div>` +
      `<div class="pcp-row">${chk('paths', '移動線（矢印）')}<label>どの動き ${`<select data-set="pathScope"><option value="in">このセットへ</option><option value="out">このセットから</option><option value="both">前後</option><option value="all">全部</option></select>`}</label></div>` +
      `<div class="pcp-row">${chk('pathLabels', '歩数・カウントの札')}${chk('heat', '歩幅の色')}</div>` + hint('歩幅の色: 1カウントの歩幅。青は楽、赤は速い（無理な歩幅）。')) +
    sec('2つのセットを重ねる', `<div class="pcp-row"><label>比べる相手 <select data-set="compare" id="pcp-cmp"></select></label></div>`) +
    sec('その他', `<div class="pcp-row">${chk('hover', '人にカーソルを乗せるとカード')}${chk('spring', '押している間だけのツール')}</div>` + hint('ツールのキーを長押しすると、その間だけ切り替わり、離すと戻ります。'));
  bindPanel(root);
}, root => {
  if (!ready()) return;
  const D = R.data, h = '<option value="-1">なし</option>' + D.sets.map((s, k) => `<option value="${k}">セット ${E(s.name)}</option>`).join('');
  const sel = rq(root, '#pcp-cmp'); if (sel.__h !== h) { sel.__h = h; sel.innerHTML = h; }
  syncChecks();
});
Object.assign(ACT, {
  zoom: a => ZOOM(a), 'tool-measure': () => { if (typeof setTool === 'function') setTool('measure'); }, 'guides-clear': () => { SH().guides.length = 0; saveS(); redrawNow(); rulUpdate(); toast('ガイドを消しました', 'ok'); }, 'meas-clear': () => { clearMeasures(); },
});
function ZOOM(a) {
  if (!ready()) return false;
  if (a === 'fit') zoomFit(); else if (a === '100') zoomTo(100); else if (a === '200') zoomTo(200); else if (a === 'sel') zoomToSel(); else if (a === 'in') zoomBy(1.25); else if (a === 'out') zoomBy(0.8);
  say(`表示 ${zoomPercent()}%`); miniUpdate(); rulUpdate(); return true;
}

// ---- 履歴・スナップショット ----
PANEL.hist = mkPanel('pc-history', '履歴', ICON.hist, 'inspector', root => {
  root.innerHTML =
    sec('操作の履歴', `<div class="pcp-row"><button type="button" class="pcp-b" data-act="undo">戻す</button><button type="button" class="pcp-b" data-act="redo">やり直す</button><span class="pcp-h" id="pcp-hist-n"></span></div><div class="pcp-hl" id="pcp-hist"></div>` + hint('クリックで、その時点に戻ります。戻したことも履歴に残るので、元の流れも失われません。')) +
    sec('名前をつけて残す（スナップショット）', `<div class="pcp-row"><input id="pcp-snap-name" data-enter="snap-save" placeholder="例: 提出前 v1" style="flex:1">${btn('snap-save', '保存', {cls: 'pri'})}</div><div class="pcp-dyn" id="pcp-snaps"></div><div id="pcp-snap-cmp" class="pcp-cmpbox" hidden></div>` + hint('この端末のブラウザの中に保存します（.jk ファイルとは別）。復元は「元に戻す」で取り消せます。')) +
    sec('最近のファイル', `<div class="pcp-dyn" id="pcp-recent"></div>`) +
    sec('自動保存', `<label>間隔 ${`<select data-set="autosaveSec"><option value="0">しない</option><option value="30">30秒</option><option value="60">1分</option><option value="120">2分</option><option value="300">5分</option></select>`}</label>` + hint('変更があるときだけ、ブラウザ内にチェックポイントを残します（ローカルサーバ版はファイルへ保存）。'));
  bindPanel(root);
}, root => {
  if (!ready()) return;
  histInit();
  const cur = currentSource(), list = HIST.list.slice().reverse(), at = HIST.list.slice().reverse().findIndex(e => e.src === cur);
  setHtml(rq(root, '#pcp-hist'), list.map((e, i) => `<button type="button" class="pcp-hi${i === at ? ' cur' : ''} k-${e.kind}" data-act="hist:${e.id}"><time>${hhmmss(e.t)}</time><span>${E(e.label)}</span>${i === at ? '<em>いま</em>' : ''}</button>`).join('') || '<div class="pcp-h">まだ操作がありません</div>');
  rq(root, '#pcp-hist-n').textContent = `${HIST.list.length}件`;
  snapAll().then(l => { setHtml(rq(root, '#pcp-snaps'), l.length ? l.map(s => `<div class="pcp-sn"><span class="nm">${E(s.name)}${s.auto ? '<small>自動</small>' : ''}<small>${new Date(s.t).toLocaleString('ja-JP', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'})}・${s.sets}セット</small></span><button type="button" class="pcp-b sm" data-act="snap-restore:${s.id}">復元</button><button type="button" class="pcp-b sm" data-act="snap-compare:${s.id}">比べる</button><button type="button" class="pcp-b sm" data-act="snap-del:${s.id}">×</button></div>`).join('') : '<div class="pcp-h">まだありません</div>'); }).catch(() => setHtml(rq(root, '#pcp-snaps'), '<div class="pcp-h">この環境では保存できません（プライベートブラウズなど）</div>'));
  const rec = rq(root, '#pcp-recent');
  if (!window.JK_LOCAL) rec.parentElement.hidden = true;
  else recentAll().then(l => setHtml(rec, l.length ? l.map(r => `<div class="pcp-sn"><span class="nm">${E(r.name)}<small>${new Date(r.t).toLocaleString('ja-JP', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'})}・${r.sets}セット</small></span><button type="button" class="pcp-b sm" data-act="recent:${E(r.name)}">開く</button></div>`).join('') : '<div class="pcp-h">開く・保存すると、ここに並びます</div>')).catch(() => { /* なし */ });
  syncChecks();
});
let histRaf = 0;
HIST.subs.push(() => { if (histRaf) return; histRaf = requestAnimationFrame(() => { histRaf = 0; if (HOST.mode === 'jkui' || (HOST.floatEl && !HOST.floatEl.hidden)) refreshPanels(); }); });
snapSubs.push(() => refreshPanels());
Object.assign(ACT, {
  undo: () => { if (typeof undo === 'function') undo(); }, redo: () => { if (typeof redo === 'function') redo(); }, hist: id => histJump(+id),
  'snap-save': (a, r) => { const i = rq(r, '#pcp-snap-name'); snapSave(i.value).then(ok => { if (ok) i.value = ''; }); },
  'snap-restore': id => snapRestore(+id),
  'snap-compare': async (id, r) => {
    const diff = await snapCompare(+id), box = rq(r, '#pcp-snap-cmp'); if (!diff) return;
    const ch = diff.sets.filter(s => s.status !== 'same');
    box.hidden = false;
    box.innerHTML = `<b>「${E(snapCmp.name)}」との違い: ${ch.length}セット</b>` + (diff.membersAdded.length ? `<div>増えた人: ${diff.membersAdded.map(E).join(' ')}</div>` : '') + (diff.membersRemoved.length ? `<div>減った人: ${diff.membersRemoved.map(E).join(' ')}</div>` : '') +
      `<div class="pcp-chips">${ch.slice(0, 40).map(s => `<span class="${s.status}">${E(s.name)}${s.status === 'changed' ? ` <b>${s.moved}人</b>` : s.status === 'added' ? '（今回増えた）' : '（消えた）'}</span>`).join('') || '<span>違いはありません</span>'}</div><div class="pcp-hint">フィールドの緑の丸が、保存したときの位置です。</div>` + btn('snap-cmp-clear', '比較を消す');
  },
  'snap-cmp-clear': (a, r) => { snapCompareClear(); const b = rq(r, '#pcp-snap-cmp'); if (b) b.hidden = true; },
  'snap-del': id => snapDel(+id).then(() => { snapNotify(); }), recent: name => recentOpen(name),
});

// ---- データ（書き出し・取り込み・別窓・発表）----
PANEL.data = mkPanel('pc-data', 'データ', ICON.data, 'inspector', root => {
  root.innerHTML =
    sec('座標の表（CSV）', `<div class="pcp-g2">${btn('csv:both', '全セット（歩＋m）')}${btn('csv:m', '全セット（mだけ）')}${btn('csv:steps', '全セット（歩だけ）')}${btn('csv:set', 'このセットだけ')}</div>` + hint('1人1行。セット・ID・パート・楽器・名前・x・y を並べます。Excel で開けます。')) +
    sec('隊形図の画像', `<div class="pcp-g2">${btn('png', 'PNG（グリッドつき）')}${btn('svg', 'SVG（ベクター）')}</div>`) +
    sec('クリップボード', `<div class="pcp-g1">${btn('copy', 'このセットの座標をコピー（Excelに貼れる）')}</div>`) +
    sec('名簿', `<div class="pcp-g1">${btn('cast', '名前の取り込み（CSV・Excelから貼り付け）…')}</div>` + hint('.csv をウィンドウへドラッグしても開きます。')) +
    sec('別窓・発表', `<div class="pcp-g1">${btn('pop', '3D表示を別窓で開く')}${btn('pres', '発表モード（全画面・大きなカウント）')}</div>` + hint('別窓は2台目のモニター用。再生位置と選んだ人が連動します。')) +
    sec('計算', `<div class="pcp-g1">${btn('calc', 'カウント計算（BPM × カウント → 秒）…')}</div>`) +
    sec('ドロップ', hint('.jk を開く／.musicxml・.mxl を譜面のパートに追加／音声ファイルを音楽に読み込む／.csv を名簿に、をウィンドウへドラッグするだけでできます。'));
  bindPanel(root);
});
Object.assign(ACT, { csv: a => DATA.csv(a === 'set' ? {units: 'both', all: false} : {units: a, all: true}), png: () => DATA.png(), svg: () => DATA.svg(), copy: () => DATA.copy(), cast: () => castDialog(''), pop: () => popoutOpen(), pres: () => presOpen(), calc: () => countCalcOpen() });

// ---- メモ ----
PANEL.memo = mkPanel('pc-memo', 'メモ', ICON.memo, 'inspector', root => {
  root.innerHTML =
    sec('このセットのメモ', `<div class="pcp-h" id="pcp-sn-title"></div><textarea id="pcp-sn" rows="3" placeholder="例: ここでトランペットは客席側を向く／全体で息を合わせる"></textarea>` + hint('レポート（隊形図・制作表・ディレクターレポート）の「メモ」に出ます。')) +
    sec('選んだ人のメモ', `<div class="pcp-h" id="pcp-mn-title"></div><textarea id="pcp-mn" rows="3" placeholder="例: 左足にけがあり、歩幅は小さめ"></textarea>` + hint('個人ドリルブックにも出ます。1人だけ選ぶと書けます。')) +
    sec('メモのある人', `<div class="pcp-dyn" id="pcp-mn-list"></div>`);
  const commit = (ta, fn) => { ta.addEventListener('change', () => { try { fn(ta.value); } catch (e) { console.error(e); } }); };
  commit(rq(root, '#pcp-sn'), v => { if (ready()) { writeSetNote(kNow(), v); toast('セットのメモを保存しました', 'ok'); } });
  commit(rq(root, '#pcp-mn'), v => { const ids = selIds(); if (ready() && ids.length === 1) { writeMemberNote(idOf(ids[0]), v); toast('メモを保存しました', 'ok'); } });
  bindPanel(root);
}, root => {
  if (!ready()) return;
  const k = kNow(), sn = rq(root, '#pcp-sn'); rq(root, '#pcp-sn-title').textContent = `セット ${R.data.sets[k].name}`;
  if (doc.activeElement !== sn) sn.value = setNote(k);
  const ids = selIds(), mn = rq(root, '#pcp-mn'), notes = memberNotes();
  mn.disabled = ids.length !== 1;
  rq(root, '#pcp-mn-title').textContent = ids.length === 1 ? `${idOf(ids[0])} ${castMap()[idOf(ids[0])] || ''}` : ids.length ? '1人だけ選んでください' : '人を1人選ぶと、メモが書けます';
  if (doc.activeElement !== mn) mn.value = ids.length === 1 ? (notes[idOf(ids[0])] || '') : '';
  const ent = Object.entries(notes);
  setHtml(rq(root, '#pcp-mn-list'), ent.length ? ent.map(([id, t]) => `<button type="button" class="pcp-hi" data-act="mn-go:${E(id)}"><time>${E(id)}</time><span>${E(t)}</span></button>`).join('') : '<div class="pcp-h">まだありません</div>');
});
ACT['mn-go'] = id => { if (!ready()) return; const i = R.data.performers.findIndex(p => p.id === id); if (i >= 0) { setSel([i]); revealMember(i); } };

// ================================================================ 12. ステータス・メニュー・操作の登録
hostStatus({id: 'pc-cursor', only: 'fallback', render: () => (isMob() ? null : cursorText() || null), align: 'left', title: 'カーソルの位置（フィールドの中央が 0）'});
hostStatus({id: 'pc-zoom', render: () => (isMob() || !ready() ? null : `実寸 ${zoomPercent()}%`), align: 'right', title: '1m = 40px を 100% としたときの倍率。Ctrl+1 で 100%、Ctrl+0 で全体表示', onClick: () => ZOOM('100')});

const pcIf = () => !isMob();
window.jkPcActions = function (def, addGroup) {
  const A = (id, name, group, keys, o, run) => { def('pc-' + id, name, group, keys, Object.assign({need: 'show', if: pcIf, run: (e, c) => { const r = run(e, c); return r === false ? false : undefined; }}, o)); hostMenu({menu: {view: '表示', sel: '選択', mov: 'ツール', set: 'セット', gen: 'ファイル', pane: '表示'}[group] || 'ツール', id: 'pc-' + id, label: name, shortcutId: 'pc-' + id, action: () => { if (window.scRun) scRun('pc-' + id); else run(); }}); };
  const open = id => { openPanel(id); return true; };
  // 拡大・移動
  A('zoom-fit', '全体を表示（Ctrl+0）', 'view', ['Mod+0'], {icon: 'fit', kw: 'ぜんたい ひょうじ ふぃっと ずーむ fit zoom', always: true, need: null}, () => ZOOM('fit'));
  A('zoom-100', '表示 100%（1m = 40px）', 'view', ['Mod+1'], {icon: 'zoomin', kw: 'ひゃくぱーせんと 100 ずーむ ていけい zoom actual', need: 'show'}, () => ZOOM('100'));
  A('zoom-200', '表示 200%', 'view', ['Mod+2'], {icon: 'zoomin', kw: 'にひゃく 200 ずーむ zoom', need: 'show'}, () => ZOOM('200'));
  A('zoom-sel', '選んだ人に合わせて拡大', 'view', ['Mod+3'], {icon: 'select', kw: 'せんたく あわせる ずーむ zoom selection fit', need: 'sel'}, () => ZOOM('sel'));
  A('zoom-in', '拡大（Ctrl++）', 'view', ['Mod+=', 'Mod+Plus'], {icon: 'zoomin', kw: 'かくだい ずーむ zoom in', repeat: true, need: 'show'}, () => ZOOM('in'));
  A('zoom-out', '縮小（Ctrl+−）', 'view', ['Mod+-'], {icon: 'zoomout', kw: 'しゅくしょう ずーむ zoom out', repeat: true, need: 'show'}, () => ZOOM('out'));
  A('minimap', 'ミニマップを出す／隠す', 'view', ['Mod+Alt+M'], {icon: 'layers', kw: 'みにまっぷ ぜんたいず minimap overview', need: null, always: true}, () => { setOpt('minimap', !S.minimap); });
  A('rulers', '定規を出す／隠す（m・歩）', 'view', ['Mod+Alt+R'], {icon: 'fit', kw: 'じょうぎ るーらー めもり ruler guide がいど', need: null, always: true}, () => { setOpt('rulers', !S.rulers); });
  A('ruler-unit', '定規の単位を切り替える（m／歩）', 'view', [], {icon: 'fit', kw: 'じょうぎ たんい めーとる ほ steps meters', need: null}, () => { setOpt('rulerUnit', S.rulerUnit === 'm' ? 'steps' : 'm'); });
  A('guides-clear', 'ガイドをすべて消す', 'view', [], {icon: 'esc', kw: 'がいど けす くりあ guide clear', need: 'show'}, () => { ACT['guides-clear'](); });
  A('measure-clear', '計測をすべて消す', 'view', [], {icon: 'esc', kw: 'けいそく けす くりあ measure clear', need: 'show'}, () => { clearMeasures(); });
  A('smart-guides', 'スマートガイド（ドラッグ中の整列線）を切り替える', 'view', [], {icon: 'select', kw: 'すまーと がいど せいれつせん snap smart guide', need: null}, () => { setOpt('smartLines', !S.smartLines); });
  // 見せ方
  A('onion', '残像（前後のセットを薄く表示）', 'view', ['Mod+Alt+O'], {icon: 'layers', kw: 'ざんぞう おにおん まえ うしろ onion skin', need: 'show'}, () => { setOpt('onion', !S.onion); });
  A('paths', '移動線（すべての動きを矢印で）', 'view', ['Mod+Alt+P'], {icon: 'follow', kw: 'いどうせん やじるし けいろ みち paths arrows transition', need: 'show'}, () => { setOpt('paths', !S.paths); });
  A('path-labels', '移動線に歩数とカウントの札を出す', 'view', [], {icon: 'follow', kw: 'いどうせん ほすう かうんと ふだ labels', need: 'show'}, () => { if (!S.paths) S.paths = true; setOpt('pathLabels', !S.pathLabels); });
  A('heat', '歩幅の色（ヒートマップ）', 'view', ['Mod+Alt+H'], {icon: 'eye', kw: 'ほはば いろ ひーとまっぷ heatmap stride はやい', need: 'show'}, () => { setOpt('heat', !S.heat); });
  A('compare-prev', 'ひとつ前のセットと重ねて比べる', 'view', ['Mod+Alt+C'], {icon: 'layers', kw: 'かさねる くらべる まえ ひかく compare overlay', need: 'show'}, () => { const k = kNow(); setOpt('compare', S.compare >= 0 ? -1 : Math.max(0, k - 1)); });
  A('hover-card', '人のホバーカード（カーソルを乗せて情報）', 'view', [], {icon: 'people', kw: 'ほばー かーど じょうほう hover card tooltip', need: null}, () => { setOpt('hover', !S.hover); });
  // 選ぶ
  A('sel-section', '同じパートを選ぶ', 'sel', ['Mod+Shift+A'], {icon: 'people', kw: 'おなじ ぱーと せくしょん same section 一括', need: 'sel'}, () => SEL.sameSection());
  A('sel-instrument', '同じ楽器を選ぶ', 'sel', [], {icon: 'people', kw: 'おなじ がっき instrument same', need: 'sel'}, () => SEL.sameInstrument());
  A('sel-invert', '選択を反転', 'sel', ['Mod+Alt+I'], {icon: 'selall', kw: 'はんてん せんたく ぎゃく invert inverse', need: 'show'}, () => SEL.invert());
  A('sel-filter', '条件式で選ぶ（楽器=トランペット かつ 上手側）…', 'sel', ['Mod+Alt+F'], {icon: 'search', kw: 'じょうけん しき ふぃるたー えらぶ filter query expression かつ または', need: 'show'}, () => { open('pc-select'); setTimeout(() => { const i = $$('pcp-flt'); if (i) { i.focus(); i.select(); } }, 80); });
  A('sel-crossing', '通り道が交差する人を選ぶ', 'sel', [], {icon: 'follow', kw: 'こうさ ぶつかる みち つうろ crossing collision cross', need: 'show'}, () => SEL.crossing());
  for (let n = 1; n <= 9; n++) {
    A('named-' + n, `名前つき選択 ${n} を呼び出す`, 'sel', ['Mod+Alt+' + n], {icon: 'select', kw: 'なまえ ほぞん せんたく よびだし named selection recall', need: 'show', noPal: n > 3}, () => namedRecall(n - 1));
    A('named-save-' + n, `今の選択を 名前つき選択 ${n} に保存`, 'sel', ['Mod+Alt+Shift+' + n], {icon: 'select', kw: 'なまえ ほぞん せんたく save named selection', need: 'sel', noPal: n > 3}, () => namedSave(n - 1));
  }
  A('lock', '選んだ人をロック／解除', 'sel', ['Alt+L'], {icon: 'unpin', kw: 'ろっく かためる うごかない lock', need: 'sel'}, () => lockSelected('lock'));
  A('hide', '選んだ人を隠す／戻す', 'sel', ['Alt+H'], {icon: 'eye', kw: 'かくす ひひょうじ うすく hide', need: 'sel'}, () => lockSelected('hide'));
  A('solo', '選んだ人だけ見せる（ソロ）／解除', 'sel', ['Alt+O'], {icon: 'eye', kw: 'そろ だけ みせる solo isolate', need: 'sel'}, () => lockSelected('solo'));
  A('unlock-all', 'ロック・隠す・ソロをすべて解除', 'sel', [], {icon: 'esc', kw: 'ろっく かいじょ ぜんぶ すべて unlock show all', need: 'show'}, () => clearLocks());
  for (const [d, nm, k] of [['l', '左（下手）', 'ArrowLeft'], ['r', '右（上手）', 'ArrowRight'], ['u', '奥', 'ArrowUp'], ['d', '手前（客席側）', 'ArrowDown']])
    A('focus-' + d, `となりの人（${nm}）へ選択を移す`, 'sel', ['Alt+' + k], {icon: {l: 'left', r: 'right', u: 'up', d: 'down'}[d], kw: 'となり つぎ ひと せんたく やじるし きーぼーど focus move next', repeat: true, noPal: d !== 'l'}, () => focusMove(d));
  // 動かす・整える
  for (const [m, nm] of [['left', '左（下手）端にそろえる'], ['right', '右（上手）端にそろえる'], ['front', '前（客席側）にそろえる'], ['back', '奥にそろえる'], ['hcenter', '左右の中央にそろえる'], ['vcenter', '前後の中央にそろえる']])
    A('align-' + m, '整列: ' + nm, 'mov', [], {icon: 'select', kw: 'せいれつ そろえる あらいん align ' + m, need: 'sel2'}, () => OPS.align(m));
  A('dist-x', '等間隔にする（横）', 'mov', [], {icon: 'fliph', kw: 'とうかんかく はいぶん ひとしく よこ distribute space horizontal', need: 'sel2'}, () => OPS.distribute('x'));
  A('dist-y', '等間隔にする（縦）', 'mov', [], {icon: 'flipv', kw: 'とうかんかく はいぶん ひとしく たて distribute space vertical', need: 'sel2'}, () => OPS.distribute('y'));
  A('dist-path', '線に沿って等間隔にする', 'mov', [], {icon: 'curve', kw: 'とうかんかく せん そって みち distribute path', need: 'sel2'}, () => OPS.distribute('path'));
  A('equalize', 'となりとの間をそろえる（歩数を入れる）…', 'mov', [], {icon: 'fliph', kw: 'かんかく ほすう そろえる spacing equalize steps', need: 'sel2'}, () => { open('pc-align'); setTimeout(() => { const i = $$('pcp-eq-n'); if (i) { i.focus(); i.select(); } }, 80); });
  A('mirror-x', '中央線で左右を入れ替える', 'mov', [], {icon: 'fliph', kw: 'ちゅうおうせん さゆう いれかえ はんてん mirror swap', need: 'sel'}, () => OPS.mirror('x'));
  A('symmetric', '下手側を元に左右対称にする', 'mov', [], {icon: 'fliph', kw: 'たいしょう さゆう しんめとりー symmetric', need: 'sel2'}, () => OPS.symmetric('left'));
  A('symmetric-r', '上手側を元に左右対称にする', 'mov', [], {icon: 'fliph', kw: 'たいしょう さゆう しんめとりー symmetric', need: 'sel2'}, () => OPS.symmetric('right'));
  A('lattice', '位置を歩の格子に合わせる', 'mov', [], {icon: 'fit', kw: 'こうし ぐりっど すてっぷ すなっぷ lattice grid snap steps', need: 'sel'}, () => OPS.lattice());
  A('transform', '数値で変換（移動・回転・拡大）…', 'mov', ['Mod+Alt+T'], {icon: 'rotcw', kw: 'すうち へんかん いどう かいてん かくだい transform numeric rotate scale', need: 'sel'}, () => openTransform());
  A('batch', 'まとめて向き・姿勢・名前をつける…', 'mov', [], {icon: 'people', kw: 'まとめて むき しせい なまえ れなむ batch rename renumber face pose', need: 'show'}, () => open('pc-align'));
  // 履歴・ファイル・データ
  A('history', '履歴・スナップショットを開く', 'gen', ['Mod+Alt+Z'], {icon: 'undo', kw: 'りれき すなっぷしょっと ばーじょん history snapshot version', need: null, always: true}, () => open('pc-history'));
  A('snapshot', 'スナップショットを保存…（名前をつけて残す）', 'gen', ['Mod+Alt+S'], {icon: 'save', kw: 'すなっぷしょっと ほぞん ばーじょん snapshot version save', need: 'show'}, () => { open('pc-history'); setTimeout(() => { const i = $$('pcp-snap-name'); if (i) i.focus(); }, 100); });
  A('data', 'データの書き出し・取り込みを開く', 'gen', [], {icon: 'save', kw: 'でーた かきだし とりこみ csv export import', need: null}, () => open('pc-data'));
  A('export-csv', '座標の表を CSV で書き出す（全セット）', 'gen', [], {icon: 'save', kw: 'ざひょう ひょう csv えくせる excel かきだし export coordinates', need: 'show'}, () => DATA.csv({units: 'both', all: true}));
  A('export-csv-set', 'このセットの座標を CSV で書き出す', 'gen', [], {icon: 'save', kw: 'ざひょう csv えくせる このせっと export', need: 'show'}, () => DATA.csv({units: 'both', all: false}));
  A('copy-coords', 'このセットの座標をクリップボードへ（Excel に貼れる）', 'gen', ['Mod+Alt+Shift+C'], {icon: 'dup', kw: 'ざひょう こぴー くりっぷぼーど えくせる copy clipboard table', need: 'show'}, () => DATA.copy());
  A('export-png', '隊形図を PNG で書き出す（グリッドつき）', 'gen', [], {icon: 'save', kw: 'がぞう png かきだし しゃしん えず image export', need: 'show'}, () => DATA.png());
  A('export-svg', '隊形図を SVG で書き出す（グリッドつき）', 'gen', [], {icon: 'save', kw: 'がぞう svg べくたー かきだし えず vector export', need: 'show'}, () => DATA.svg());
  A('cast-import', '名簿を取り込む（CSV・Excel から貼り付け）…', 'gen', [], {icon: 'adduser', kw: 'めいぼ なまえ とりこみ csv えくせる はりつけ cast roster import paste', need: 'show'}, () => castDialog(''));
  A('autosave', '自動保存の間隔を切り替える（なし／1分）', 'gen', [], {icon: 'save', kw: 'じどう ほぞん かんかく autosave interval', need: null}, () => { setOpt('autosaveSec', S.autosaveSec ? 0 : 60); toast(S.autosaveSec ? '自動保存: 1分ごと' : '自動保存: しない', 'info'); });
  // 別窓・発表・メモ・計算
  A('popout', '3D表示を別窓で開く（2台目のモニターへ）', 'view', ['Mod+Alt+D'], {icon: 'eye3d', kw: 'べつまど 3d にだいめ もにたー ぽっぷあうと popout window second monitor', need: 'show'}, () => popoutOpen());
  A('present', '発表モード（全画面・大きなセット名とカウント）', 'set', ['Mod+Shift+Enter'], {icon: 'play', kw: 'はっぴょう ぷれぜん ぜんがめん ぷろじぇくたー present presenter fullscreen', need: 'show'}, () => presOpen());
  A('notes', 'メモを開く（セット・人）', 'sel', ['Mod+Alt+N'], {icon: 'dup', kw: 'めも ぷろじゅくしょん のーと notes comment', need: 'show'}, () => { open('pc-memo'); setTimeout(() => { const i = $$('pcp-sn'); if (i) i.focus(); }, 80); });
  A('count-calc', 'カウント計算（BPM × カウント → 秒）', 'set', ['Mod+Alt+B'], {icon: 'gen', kw: 'かうんと けいさん びーぴーえむ びょう bpm seconds calculator tempo', need: null, always: true}, () => countCalcOpen());
  A('spring', '押している間だけのツールを切り替える', 'view', [], {icon: 'select', kw: 'ながおし いちじてき つーる spring loaded tool hold', need: null}, () => { setOpt('spring', !S.spring); toast(S.spring ? '押している間だけのツール: オン' : '押している間だけのツール: オフ', 'info'); });
  A('panel-align', '整列パネルを開く', 'pane', [], {icon: 'fit', kw: 'せいれつ ぱねる align panel', need: null}, () => open('pc-align'));
  A('panel-select', '選択パネルを開く', 'pane', [], {icon: 'select', kw: 'せんたく ぱねる select panel じょうけん', need: null}, () => open('pc-select'));
  A('panel-view', '見え方パネルを開く', 'pane', [], {icon: 'eye', kw: 'みえかた ぱねる view panel ざんぞう', need: null}, () => open('pc-view'));
};

// ================================================================ 13. 起動と、テスト用の入口
function pcInit() {
  if (window.__pcpInit) return; window.__pcpInit = true;
  if (!isMob()) registerMeasureTool();      // スマホには計測ツールを足さない（html.mp は <head> で決まっている）
  redrawHooks.push(() => { histInit(); });
  for (const f of [setupNav, setupGuideEvents, setupCursor, setupMeasure, setupHover, setupSpring, setupDrop, setupPopSync]) { try { f(); } catch (e) { console.error('PC-POWER init', f.name, e); } }
  startHost(); autosaveApply(); syncChecks();
  if (typeof updateSel === 'function') { /* 選択が変わったらパネル（メモ・選択）も更新 */ wrapFn('updateSel', o => function () { const r = o.apply(this, arguments); try { if (HOST.mode === 'fallback' && HOST.floatEl && !HOST.floatEl.hidden) fbOpen(HOST.curPanel); } catch (e) { /* 無視 */ } return r; }); }
}
window.jkPc = {S, P, HIST, OPS, SEL, DATA, BATCH, PRES, XF, ZOOM, SH, ready, kNow, setOpt, setSel, namedSave, namedRecall, lockSelected, histJump, snapSave, snapAll, snapRestore, snapCompare, snapCompareClear, snapDel, dropOne, castDialog, popoutOpen, presOpen, presClose, countCalcOpen, openTransform, focusMove, writeSetNote, writeMemberNote, setNote, memberNotes, castMap, openPanel, HOST, lockedSet, hiddenSet, vInfo, zoomPercent, zoomTo, fieldAt, clientOf, MEAS, histInit, applySource, ACT, autosaveApply, recentAll, recentAdd, idxSet};
pcInit();
})();
