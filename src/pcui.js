// PC・タブレットの画面まわり: メニューバー・ツールレール・インスペクタ（1行タブ）・下のドック（再生 + タイムライン）・ステータスバー・
// 分割バーでの幅/高さの変更・集中モード・テーマ・文字サイズ。見た目は src/pcui.css。いちばん最後に読む。
// 既存の部品（#tools / #tlbar / #cbar / #pwbar / #nextbar / #selbar …）は、作り直さず「置き場所を移す」だけにして、
// スマホ（html.mp）になったら元の場所へ戻す。ほかの機能が画面に足すための入口は window.jkUI（src/ux.js の冒頭に説明）。
(function () {
'use strict';
const html = document.documentElement, body = document.body;
const $ = id => document.getElementById(id);
const mpOn = () => html.classList.contains('mp');
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const el = (tag, cls, h) => { const e = document.createElement(tag); if (cls) e.className = cls; if (h != null) e.innerHTML = h; return e; };
const safe = (f, d) => { try { return f(); } catch (e) { return d; } };
const API = () => window.JKSCAPI || null;
const BYID = () => (API() && API().BYID) || {};
const MAC = /Mac|iPhone|iPad|iPod/.test((navigator.platform || '') + ' ' + (navigator.userAgent || ''));
if (MAC) html.classList.add('mac');

// ---------------- 保存される設定 ----------------
const KEY = 'jk_pcui_v1';
const DEF = {theme: 'dark', fs: 'm', inspW: 400, inspOpen: true, railMode: 'auto', railOpen: true, tlH: 132, focus: false, acc: {}, float: {}};
const S = Object.assign({}, DEF, {acc: {}, float: {}});
try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') Object.assign(S, o); } catch (e) { /* 使えない環境 */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 使えない環境 */ } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uiz = () => ({s: 0.92, m: 1, l: 1.12}[S.fs] || 1);

// ---------------- 置き場所の出し入れ（スマホに戻るとき元に戻せるように） ----------------
const moved = new Map();
function mv(node, parent, before) {
  if (!node || !parent) return;
  if (!moved.has(node)) moved.set(node, {p: node.parentNode, n: node.nextSibling});
  if (node.parentNode !== parent || (before !== undefined && node.nextSibling !== before)) parent.insertBefore(node, before || null);
}
function unmvAll() {
  [...moved.entries()].reverse().forEach(([node, o]) => {
    if (o.p) o.p.insertBefore(node, o.n && o.n.parentNode === o.p ? o.n : null);
  });
  moved.clear();
}

// ---------------- テーマ・文字サイズ ----------------
function applyTheme() {
  const t = S.theme === 'auto' ? (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : S.theme;
  html.setAttribute('data-theme', t);
  html.setAttribute('data-fs', S.fs);
  const cs = document.querySelector('meta[name=color-scheme]'); if (cs) cs.setAttribute('content', t === 'light' ? 'light' : 'dark');
  const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.setAttribute('content', t === 'light' ? '#f0efeb' : t === 'hc' ? '#000000' : '#171a20');
  syncSegs();
}
function setTheme(t) { S.theme = t; save(); applyTheme(); }
function setFs(f) { S.fs = f; save(); applyTheme(); fitSoon(); }
if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (S.theme === 'auto') applyTheme(); }); } catch (e) { /* 古いブラウザ */ } }

// ---------------- フィールドの再フィット（レイアウトが変わったとき） ----------------
let fitRaf = 0;
function fitSoon() {
  if (fitRaf) return;
  fitRaf = requestAnimationFrame(() => {
    fitRaf = 0;
    try { window.JKUX && JKUX.invalidateRect && JKUX.invalidateRect(); } catch (e) { /* 無視 */ }
    window.dispatchEvent(new Event('resize'));
  });
}

// ---------------- レイアウト（幅・高さ・開閉） ----------------
function inspNow() { return S.inspUser ? S.inspW : Math.min(S.inspW, Math.max(320, Math.round(innerWidth * 0.34))); }
function inspMax() { return Math.max(300, Math.min(720, Math.round(innerWidth * 0.5))); }
function applyLayout() {
  if (mpOn()) return;
  const w = clamp(inspNow(), 300, inspMax());
  html.style.setProperty('--insp-w', w + 'px');
  html.style.setProperty('--tl-h', clamp(S.tlH, 100, Math.max(120, Math.round(innerHeight * 0.55))) + 'px');
  html.classList.toggle('insp-off', !S.inspOpen);
  html.classList.toggle('focus', !!S.focus);
  const rail = $('rail');
  if (rail) {
    const icons = S.railMode === 'icons' || (S.railMode === 'auto' && innerWidth < 1360);
    rail.classList.toggle('icons', icons);
    rail.classList.toggle('hidden', !S.railOpen);
  }
  syncToggles();
}
function setInsp(on) { S.inspOpen = on; save(); applyLayout(); fitSoon(); setTimeout(tabsOverflow, 0); }
function setRail(on) { S.railOpen = on; save(); applyLayout(); fitSoon(); }
function toggleRailLabels() { const rail = $('rail'); const icons = rail && rail.classList.contains('icons'); S.railMode = icons ? 'labels' : 'icons'; S.railOpen = true; save(); applyLayout(); fitSoon(); }
function setFocus(on) { S.focus = on; save(); applyLayout(); fitSoon(); setTimeout(tabsOverflow, 0); }
function resetLayout() { Object.assign(S, {inspW: DEF.inspW, inspUser: false, inspOpen: true, railMode: 'auto', railOpen: true, tlH: DEF.tlH, focus: false}); save(); applyLayout(); fitSoon(); setTimeout(tabsOverflow, 0); }

// ================= 部品の置き場所 =================
let placed = false;
function place() {
  if (mpOn()) return;
  const rail = $('rail'), cw = $('canvaswrap'), tlbar = $('tlbar');
  if (!rail || !cw || !tlbar) return;
  if (!rail.firstChild) {
    rail.innerHTML = `<div class="railhd"><span class="rt">ツール</span><button type="button" id="railtog" title="ラベルを隠す・出す（Alt+1 でレール全体）" aria-label="ツールのラベルを隠す・出す"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button></div><div class="railbody"></div>`;
    $('railtog').onclick = toggleRailLabels;
  }
  mv($('tools'), rail.querySelector('.railbody'));
  mv($('nextbar'), cw); mv($('selbar'), cw);
  mv($('playset'), tlbar); mv($('pw-sb'), tlbar); mv($('pw-sf'), tlbar);
  if (!$('focusexit')) { const b = el('button', '', '集中モードを終了'); b.id = 'focusexit'; b.type = 'button'; b.title = '集中モードを終了（Ctrl+. / ⌘.）'; b.onclick = () => setFocus(false); cw.appendChild(b); }
  buildViewPop();
  const vp = $('vpbody');
  if (vp) {
    mv($('seekwrap'), vp.querySelector('[data-slot=seek]'));
    const su = $('pw-su'); if (su && su.parentNode && su.parentNode.tagName === 'LABEL' && !su.parentNode.querySelector('.vl2')) su.parentNode.insertBefore(el('span', 'vl2', 'コマ送りの幅'), su);
    mv($('pwbar'), vp.querySelector('[data-slot=pw]'));
    const pw = $('pwbar'); if (pw) pw.hidden = false;
    mv($('cbar'), vp.querySelector('[data-slot=cbar]'));
  }
  buildStatus();
  mv($('info'), $('sb-msg'));
  if (!$('viewbtn')) {
    const b = el('button', 'dockviewbtn', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg><span>表示</span>');
    b.id = 'viewbtn'; b.type = 'button'; b.title = '刻み・速度・ループ・グリッド・吸着・表示オプション'; b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    b.onclick = e => { e.stopPropagation(); toggleViewPop(); };
    tlbar.appendChild(b);
  }
  placed = true;
}
function restore() {
  closeMenu(); closeViewPop();
  unmvAll();
  const pw = $('pwbar'); if (pw && window.jkPw && !pw.dataset.keep) { /* 表示状態は pyware_ui が決める */ }
  placed = false;
}

// ================= ツールレール（グループ分け・ラベル） =================
const RAIL_GROUPS = [
  ['選択', ['select', 'spotlight', 'profile', 'measure', 'dt-selback', 'dt-selfwd', 'dt-chips', 'dt-recent']],
  ['描く', ['line', 'arc', 'circle', 'curve', 'bezier', 'freeform', 'polygon', 'fill', 'spiral', 'block', 'point']],
  ['動かす', ['follow', 'float', 'track']],
  ['まとめる', ['knife', 'dt-more']]
];
const RAIL_LABEL = {'dt-selback': '選択を戻す', 'dt-selfwd': '選択を進める', 'dt-chips': '条件で選ぶ', 'dt-recent': '最近の選択', 'dt-more': '整える・つなぐ', select: '選択'};
function railLabel(b) {
  const id = b.dataset.tool || b.id;
  if (RAIL_LABEL[id]) return RAIL_LABEL[id];
  let t = (b.getAttribute('data-name') || b.title || '').split(/\s*[（(：:]/)[0].replace(/ツール$/, '').trim();
  return t || id;
}
function regroupTools() {
  const box = $('tools'); if (!box || mpOn() || !placed) return;
  if (box.parentNode && box.parentNode.classList && !box.parentNode.classList.contains('railbody')) return;
  const btns = [...box.querySelectorAll('button')];
  if (!btns.length) return;
  const key = b => b.dataset.tool || b.id;
  const used = new Set();
  box.innerHTML = '';
  const mk = (title, list, strip) => {
    if (!list.length) return;
    const g = el('div', 'rg'); g.appendChild(el('h4', '', title));
    const addBtn = (b, host) => { used.add(b); if (!b.querySelector('.rl')) { b.setAttribute('data-name', railLabel(b)); b.appendChild(el('span', 'rl', esc(railLabel(b)))); if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', railLabel(b)); } host.appendChild(b); };
    const st = strip ? strip.filter(Boolean) : [];
    list.forEach(b => addBtn(b, g));
    if (st.length) { const row = el('div', 'rstrip'); st.forEach(b => addBtn(b, row)); g.appendChild(row); }
    box.appendChild(g);
  };
  const byId = id => btns.find(b => key(b) === id);
  const selList = ['select', 'spotlight', 'profile', 'measure'].map(byId).filter(Boolean);
  mk('選択', selList, ['dt-selback', 'dt-selfwd', 'dt-chips', 'dt-recent'].map(byId));
  for (const [title, ids] of RAIL_GROUPS.slice(1)) mk(title, ids.map(byId).filter(Boolean));
  const rest = btns.filter(b => !used.has(b));
  mk('ほか', rest);
  // 表示を整える: .kb（キー）が無いボタンはそのまま
}

// ================= インスペクタのタブ（1行・アイコン + 名前・あふれは ⋯） =================
const svgUri = inner => 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${inner}</svg>`) + '")';
const TAB_ICONS = {
  pset: "<circle cx='6' cy='7' r='2.2'/><circle cx='12' cy='7' r='2.2'/><circle cx='18' cy='7' r='2.2'/><circle cx='9' cy='16' r='2.2'/><circle cx='15' cy='16' r='2.2'/>",
  psec: "<circle cx='9' cy='8' r='3.2'/><path d='M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6'/><path d='M16 5.2a3 3 0 010 5.6M18 14.4c2 .8 3.2 2.8 3.2 5.6'/>",
  pshow: "<rect x='3' y='5' width='18' height='14' rx='2'/><path d='M3 10h18M8 5v5M13 5v5'/>",
  pscore: "<path d='M9 18V5l11-2v13'/><circle cx='6.5' cy='18' r='2.5'/><circle cx='17.5' cy='16' r='2.5'/>",
  pwarn: "<circle cx='12' cy='12' r='9'/><path d='M8 12.5l3 3 5-6'/>",
  pcode: "<path d='M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16'/>",
  pclinic: "<path d='M4 12h4l2-6 4 12 2-6h4'/>",
  pmusic: "<path d='M3 12v0M7 8v8M11 4v16M15 9v6M19 7v10'/>",
  pprod: "<rect x='4' y='3' width='16' height='18' rx='2'/><path d='M8 8h8M8 12h8M8 16h5'/>"
};
const TAB_GENERIC = "<rect x='4' y='4' width='6.5' height='6.5' rx='1.5'/><rect x='13.5' y='4' width='6.5' height='6.5' rx='1.5'/><rect x='4' y='13.5' width='6.5' height='6.5' rx='1.5'/><rect x='13.5' y='13.5' width='6.5' height='6.5' rx='1.5'/>";
const tabsEl = () => document.querySelector('#right .tabs');
let tabBusy = false, tabMO = null;
function decorateTabs() {
  const tabs = tabsEl(); if (!tabs) return;
  tabs.querySelectorAll('button[data-p]').forEach(b => { b.style.setProperty('--ti', svgUri(TAB_ICONS[b.dataset.p] || TAB_GENERIC)); if (!b.getAttribute('aria-label')) { /* ラベルは本文から */ } });
  if (!tabs.querySelector('.tabmore')) {
    const m = el('button', 'tabmore', '⋯'); m.type = 'button'; m.title = 'そのほかのタブ'; m.setAttribute('aria-haspopup', 'true'); m.hidden = true; m.onclick = e => { e.stopPropagation(); openTabMore(m); };
    tabs.appendChild(m);
  }
}
function tabsOverflow() {
  const tabs = tabsEl(); if (!tabs || mpOn() || tabBusy) return;
  const right = $('right'); if (!right || right.offsetParent === null) return;
  tabBusy = true;
  try {
    const more = tabs.querySelector('.tabmore'); if (!more) return;
    const btns = [...tabs.querySelectorAll('button[data-p]')];
    btns.forEach(b => b.classList.remove('ovf'));
    tabs.classList.remove('icons');
    const vis = btns.filter(b => getComputedStyle(b).display !== 'none');
    const avail = () => tabs.clientWidth - 8;
    const widths = () => vis.map(b => b.offsetWidth + 2);
    const fits = (w) => w.reduce((a, b) => a + b, 0) <= avail();
    let w = widths();
    more.hidden = true;
    if (!fits(w)) {
      more.hidden = false; const mw = more.offsetWidth + 4; w = widths();
      const act = vis.find(b => b.classList.contains('on'));
      let sum = mw; const keep = new Set();
      if (act) { keep.add(act); sum += w[vis.indexOf(act)]; }
      vis.forEach((b, i) => { if (keep.has(b)) return; if (sum + w[i] <= avail()) { keep.add(b); sum += w[i]; } });
      // 並びは変えず、入らなかったものだけ隠す
      vis.forEach(b => { if (!keep.has(b)) b.classList.add('ovf'); });
    }
    more.classList.toggle('on', !!vis.find(b => b.classList.contains('ovf') && b.classList.contains('on')));
  } finally { if (tabMO) tabMO.takeRecords(); tabBusy = false; }
}
function openTabMore(anchor) {
  const tabs = tabsEl(); if (!tabs) return;
  const items = [...tabs.querySelectorAll('button[data-p].ovf')].map(b => ({t: 'item', label: (b.getAttribute('data-label') || b.textContent).trim(), icon: null, action: () => b.click(), check: b.classList.contains('on')}));
  openMenuAt(anchor, [{t: 'head', label: 'そのほかのパネル'}].concat(items), 'right');
}
function installTabs() {
  const tabs = tabsEl(); if (!tabs) return;
  decorateTabs();
  if (tabMO) tabMO.disconnect();
  tabMO = new MutationObserver(() => { if (!tabBusy) { decorateTabs(); tabsOverflow(); } });
  tabMO.observe(tabs, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'style']});
  if (window.ResizeObserver) new ResizeObserver(() => tabsOverflow()).observe($('right'));
  tabsOverflow();
}

// ================= 下のドックのあふれ（優先度の低い操作から ⋯ へ） =================
const DOCK_ORDER = [['delset', '#delset'], ['downset', '#downset'], ['upset', '#upset'], ['splitwrap', '#splitbtn'], ['dupset', '#dupset'], ['paradebtn', '#paradebtn']];
let dockBusy = false;
const setHidden = (e, v) => { if (e.hidden !== v) e.hidden = v; };
function dockOverflow() {
  const tb = $('tlbar'); if (!tb || mpOn() || !placed || dockBusy) return;
  dockBusy = true;
  try {
    let more = $('tlmore');
    if (!more) { more = el('button', 'ghost', '⋯'); more.id = 'tlmore'; more.type = 'button'; more.title = 'そのほかのセット操作'; more.setAttribute('aria-haspopup', 'true'); more.hidden = true; tb.appendChild(more);
      more.onclick = e => { e.stopPropagation(); const items = DOCK_ORDER.filter(([id]) => { const x = $(id); return x && x.classList.contains('ovf2'); }).reverse().map(([id, sel_]) => { const b = document.querySelector(sel_); return {t: 'item', label: ((b && (b.getAttribute('data-t') || b.title)) || (b && b.textContent) || id).split(/[（(：]/)[0].trim() || id, action: () => { if (b) b.click(); }}; }); openMenuAt(more, items, 'right'); }; }
    DOCK_ORDER.forEach(([id]) => { const x = $(id); if (x) x.classList.remove('ovf2'); });
    tb.classList.remove('cmp', 'cmp2');
    setHidden(more, true);
    for (const [id] of DOCK_ORDER) {
      if (tb.scrollWidth <= tb.clientWidth + 1) break;
      const x = $(id); if (!x || x.hidden || getComputedStyle(x).display === 'none') continue;
      x.classList.add('ovf2'); setHidden(more, false);
    }
    if (tb.scrollWidth > tb.clientWidth + 1) tb.classList.add('cmp');
    if (tb.scrollWidth > tb.clientWidth + 1) tb.classList.add('cmp2');
  } finally { dockBusy = false; }
}

// ================= アコーディオン（見出しごとに畳める。開閉は保存） =================
// ショー: 「会場と見た目」「ショーの設定」。隊形: 各カードを畳める（そのセットの間だけ覚える）
let accBusy = false;
function mkAcc(key, title, nodes) {
  const sec = el('section', 'acc'), hd = el('button', 'acc-h'), bd = el('div', 'acc-b');
  hd.type = 'button'; hd.textContent = title;
  const open = S.acc[key] !== false;
  sec.classList.toggle('open', open); hd.setAttribute('aria-expanded', String(open));
  hd.onclick = () => { const o = !sec.classList.contains('open'); sec.classList.toggle('open', o); hd.setAttribute('aria-expanded', String(o)); S.acc[key] = o; save(); };
  nodes.forEach(x => bd.appendChild(x));
  sec.append(hd, bd);
  return sec;
}
function accShow(pane) {
  if (!pane || accBusy || mpOn() || pane.querySelector(':scope > .acc')) return;
  const kids = [...pane.children];
  const iRow = kids.findIndex(k => k.classList.contains('row'));
  const pick = kids.filter((k, i) => (iRow < 0 || i < iRow) && k.tagName === 'DIV' && !k.className && k.textContent.trim());
  const rows = kids.filter(k => k.classList.contains('row'));
  accBusy = true;
  try {
    const wrapGroup = (key, title, list) => { if (!list.length) return; const ph = document.createComment(''); pane.insertBefore(ph, list[0]); pane.replaceChild(mkAcc(key, title, list.slice()), ph); };
    wrapGroup('pshow:venue', '会場と見た目', pick);
    wrapGroup('pshow:set', 'ショーの設定', rows);
  } finally { accBusy = false; }
}
const cardOff = new Set();
function accCards(pane) {
  if (!pane || accBusy || mpOn()) return;
  accBusy = true;
  try {
    pane.querySelectorAll(':scope > .card[data-si]').forEach(card => {
      const top = card.querySelector(':scope > .top'); if (!top || top.querySelector('.cardtog')) return;
      const key = (typeof curSet !== 'undefined' ? curSet : 0) + ':' + card.dataset.si;
      const b = el('button', 'ghost cardtog', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>'); b.type = 'button'; b.title = 'このカードを畳む・開く'; b.setAttribute('aria-label', 'このカードを畳む・開く');
      const apply = off => { card.classList.toggle('collapsed', off); b.classList.toggle('off', off); };
      apply(cardOff.has(key));
      b.onclick = e => { e.stopPropagation(); const off = !card.classList.contains('collapsed'); if (off) cardOff.add(key); else cardOff.delete(key); apply(off); };
      top.insertBefore(b, top.firstChild);
    });
  } finally { accBusy = false; }
}
function watchAcc() {
  const sh = $('pshow'); if (sh) { new MutationObserver(() => { if (!accBusy && !mpOn()) accShow(sh); }).observe(sh, {childList: true}); accShow(sh); }
  const ps = $('pset'); if (ps) { new MutationObserver(() => { if (!accBusy && !mpOn()) accCards(ps); }).observe(ps, {childList: true}); accCards(ps); }
}

// ================= 次にやること: 閉じられるチップ =================
let nbDismissed = '';
function watchNext() {
  const nb = $('nextbar'); if (!nb) return;
  const sync = () => {
    if (mpOn()) return;
    const msg = (nb.querySelector('.nb-m') || {}).textContent || '';
    if (!msg) { nb.classList.remove('off'); return; }
    if (!nb.querySelector('.nb-x')) {
      const x = el('button', 'nb-x', '✕'); x.type = 'button'; x.title = 'このヒントを閉じる'; x.setAttribute('aria-label', 'このヒントを閉じる');
      x.onclick = () => { nbDismissed = msg; nb.classList.add('off'); };
      nb.appendChild(x);
    }
    nb.classList.toggle('off', nbDismissed === msg);
  };
  new MutationObserver(sync).observe(nb, {childList: true});
  sync();
}

// ================= メニュー =================
const MENU_NAMES = ['ファイル', '編集', '表示', '選択', 'ツール', 'セット', '再生', '書き出し', 'ヘルプ'];
const MENU_ADV = {'選択': 1, 'ツール': 1};
const ID_MENU = {save: 'ファイル', home: 'ファイル', undo: '編集', redo: '編集', palette: 'ヘルプ', shortcuts: 'ヘルプ', help: 'ヘルプ', mode: 'ヘルプ', preview: '書き出し', video: '書き出し',
  'pw-sync-export': '書き出し', 'pw-reports': '書き出し', 'pw-report-director': '書き出し', 'pw-report-perf': '書き出し', 'pw-sync-import': 'ファイル', 'pw-music': 'ファイル', 'pw-music-load': 'ファイル', 'pw-music-apply': 'セット',
  'pw-count-editor': 'セット', 'pw-prod': '表示', 'pw-clinic': 'ツール', autofix: 'ツール', 'dt-griddesign': '表示'};
const GROUP_MENU = {gen: 'ファイル', mem: '編集', sel: '選択', mov: 'ツール', tool: 'ツール', set: 'セット', view: '表示', pane: '表示', pw: 'ツール'};
const PLAY_RE = /^(play|step-|bar-|set-prev|set-next|set-first|set-last|pw-loop|pw-speed|pw-music-tap)/;
const SKIP_ID = new Set(['toggle-names', 'toggle-prev', 'select-all-dup']);
function menuOf(a) {
  if (ID_MENU[a.id]) return ID_MENU[a.id];
  if (PLAY_RE.test(a.id)) return '再生';
  return GROUP_MENU[a.group] || 'ツール';
}
const SPEC = {
  'ファイル': ['home', '_open', '_new', '_history', '_sync', '|', 'save', '|', '*'],
  '編集': ['undo', 'redo', '|', 'cut', 'copy', 'paste', '|', 'duplicate', 'add-member', 'delete', 'delete-reflow', '|', '*'],
  '表示': ['fit', 'zoom-in', 'zoom-out', '|', '_toggles', '_snap', '_grid', '|', '_panels', '_layout', '_theme', '_fs', '|', '_viewpop', '|', '*'],
  '選択': ['select-all', 'escape', '|', 'member-next', 'member-prev', '_secsub', '|', '*'],
  'ツール': ['*group:tool', '|', '*group:mov', '|', 'autofix', '*'],
  'セット': ['dup-set', 'add-set', 'sets-bulk', 'sets-song', 'tap-split', '|', 'set-counts', 'set-longer', 'set-shorter', '|', '*'],
  '再生': ['play', 'play-from-set', 'play-set', '|', 'set-prev', 'set-next', 'set-first', 'set-last', '|', 'step-back', 'step-fwd', 'bar-back', 'bar-fwd', '|', '_seek', '_speed', '_loop', '|', '*'],
  '書き出し': ['preview', 'video', '_vcam', '|', '_print', '|', '*'],
  'ヘルプ': ['help', 'shortcuts', 'palette', '|', 'mode', '|', '*']
};
const keyLabel = id => { const f = window.scKeyLabel; return f && id ? safe(() => f(id), '') : ''; };
function keysHtml(label) {
  if (!label) return '';
  const parts = label.includes('+') && label.length > 1 && !/^\+$/.test(label) ? label.split('+') : (MAC ? [...label] : [label]);
  return parts.map(p => `<kbd>${esc(p || '+')}</kbd>`).join('');
}
function needOff(a) {
  const R_ = safe(() => (typeof R !== 'undefined' ? R : null), null);
  if (a.need === 'show' && !R_) return true;
  const n = safe(() => (typeof sel !== 'undefined' ? sel.size : 0), 0);
  if (a.need === 'sel' && !n && !(a.alt && safe(a.alt, false))) return true;
  if (a.need === 'sel2' && n < 2) return true;
  return false;
}
function cmdItem(id, o) {
  const a = BYID()[id]; if (!a || SKIP_ID.has(id)) return null;
  if (a.if && !safe(a.if, true)) return null;
  return Object.assign({t: 'item', id, label: a.name, iconHtml: safe(() => API().icon(a.icon || 'gen', 15), ''), keys: keyLabel(id), off: needOff(a), action: () => { if (window.scRun) window.scRun(id); }}, o || {});
}
const clickItem = (label, sel_, o) => Object.assign({t: 'item', label, action: () => { const b = document.querySelector(sel_); if (b) b.click(); }}, o || {});
function selectSub(label, selId) {
  const s = $(selId); if (!s) return null;
  return {t: 'sub', label, items: () => [...s.options].map(o => ({t: 'item', label: o.textContent.replace(/^刻み:\s*/, ''), check: s.value === o.value, action: () => { s.value = o.value; s.dispatchEvent(new Event('change', {bubbles: true})); }}))};
}
function chk(label, id) { const c = $(id); if (!c) return null; return {t: 'item', label, check: c.checked, action: () => c.click()}; }
function custom(key) {
  const local = !!window.JK_LOCAL;
  switch (key) {
    case '_open': return local ? clickItem('開く…（.jk ファイル）', '#open') : null;
    case '_new': return local ? clickItem('新規…（ひな形から）', '#newfile') : null;
    case '_history': return local ? clickItem('下書き履歴…', '#drafthistory') : null;
    case '_sync': return local ? clickItem('端末間同期…', '#projectsync') : null;
    case '_print': return {t: 'item', label: '印刷…（隊形図・ドットシート）', iconHtml: safe(() => API().icon('save', 15), ''), action: () => { const b = $('printbtn'); if (b) b.click(); }};
    case '_toggles': return [chk('前のセットを表示（ゴースト）', 'showprev'), chk('名前を表示', 'shownames'), chk('5mポイントを表示', 'gridpts')].filter(Boolean);
    case '_snap': return selectSub('吸着（ドラッグの刻み）', 'snap');
    case '_grid': return selectSub('グリッドの細かさ', 'gridmode');
    case '_seek': return selectSub('再生位置の刻み', 'seekunit');
    case '_speed': return selectSub('再生の速さ', 'pw-sp');
    case '_loop': return selectSub('ループ', 'pw-lp');
    case '_vcam': return selectSub('3D動画のカメラ', 'vcam');
    case '_viewpop': return {t: 'item', label: '再生・表示の設定を開く…', action: () => setTimeout(() => openViewPop(), 0)};
    case '_panels': return {t: 'sub', label: 'パネル', items: () => panelItems()};
    case '_layout': return {t: 'sub', label: 'レイアウト', items: () => layoutItems()};
    case '_theme': return {t: 'sub', label: 'テーマ', items: () => [['dark', 'ダーク'], ['light', 'ライト'], ['hc', '高コントラスト'], ['auto', 'システムに合わせる']].map(([v, n]) => ({t: 'item', label: n, check: S.theme === v, action: () => setTheme(v)}))};
    case '_fs': return {t: 'sub', label: '文字サイズ', items: () => [['s', '小'], ['m', '中'], ['l', '大']].map(([v, n]) => ({t: 'item', label: n, check: S.fs === v, action: () => setFs(v)}))};
    case '_secsub': {
      const ids = Object.keys(BYID()).filter(i => /^select-sec-\d+$/.test(i));
      if (!ids.length) return null;
      return {t: 'sub', label: 'セクションを選ぶ（1〜9）', items: () => ids.map(i => cmdItem(i, {label: BYID()[i].name})).filter(Boolean)};
    }
    default: return null;
  }
}
function panelItems() {
  const out = [];
  const tabs = tabsEl();
  if (tabs) tabs.querySelectorAll('button[data-p]').forEach(b => { if (getComputedStyle(b).display === 'none' && !b.classList.contains('ovf')) return; out.push({t: 'item', label: (b.getAttribute('data-label') || b.textContent).replace(/\s*[⚠✓]\S*$/, '').trim(), check: b.classList.contains('on'), action: () => { if (S.focus) setFocus(false); if (!S.inspOpen) setInsp(true); b.click(); }}); });
  jk.bottomOrFloat().forEach(p => out.push({t: 'item', label: p.title, check: jk.isOpen(p.id), action: () => jk.toggle(p.id)}));
  return out;
}
function layoutItems() {
  const rail = $('rail'), icons = rail && rail.classList.contains('icons');
  return [
    {t: 'item', label: S.inspOpen ? 'インスペクタを隠す' : 'インスペクタを表示', keys: 'Alt+2', action: () => setInsp(!S.inspOpen)},
    {t: 'item', label: S.railOpen ? 'ツールレールを隠す' : 'ツールレールを表示', keys: 'Alt+1', action: () => setRail(!S.railOpen)},
    {t: 'item', label: icons ? 'ツールレールのラベルを表示' : 'ツールレールをアイコンだけにする', action: toggleRailLabels},
    {t: 'item', label: S.focus ? '集中モードを終了' : '集中モード（画面まわりを隠す）', keys: MAC ? '⌘.' : 'Ctrl+.', action: () => setFocus(!S.focus)},
    {t: 'sep'},
    {t: 'item', label: 'タイムラインの高さをもとに戻す', action: () => { S.tlH = DEF.tlH; save(); applyLayout(); fitSoon(); }},
    {t: 'item', label: 'レイアウトを初期状態に戻す', action: resetLayout}
  ];
}
function buildMenu(name) {
  const spec = SPEC[name] || ['*'];
  const all = Object.values(BYID()).filter(a => !a.noPal && !SKIP_ID.has(a.id));
  const placedIds = new Set();
  const out = [];
  const pushSep = () => { if (out.length && out[out.length - 1].t !== 'sep') out.push({t: 'sep'}); };
  const addAction = a => { if (placedIds.has(a.id)) return; const it = cmdItem(a.id); if (it) { out.push(it); } placedIds.add(a.id); };
  const mine = a => menuOf(a) === name;
  // 指定済みの id を先に集める（'*' が重ねて出さないように）
  spec.forEach(t => { if (BYID()[t]) placedIds.add(t); });
  placedIds.clear();
  const pinned = new Set(spec.filter(t => BYID()[t]));
  for (const tok of spec) {
    if (tok === '|') { pushSep(); continue; }
    if (tok === '*') {
      const rest = all.filter(a => mine(a) && !pinned.has(a.id) && !placedIds.has(a.id) && !(a.merge && !/-1$/.test(a.id)));
      let lastG = null;
      rest.forEach(a => { if (lastG !== null && a.group !== lastG) pushSep(); lastG = a.group; addAction(a); });
      continue;
    }
    if (tok.startsWith('*group:')) {
      const g = tok.slice(7);
      const rest = all.filter(a => a.group === g && mine(a) && !pinned.has(a.id) && !placedIds.has(a.id));
      rest.forEach(a => addAction(a));
      continue;
    }
    if (tok.startsWith('_')) { const c = custom(tok); if (Array.isArray(c)) c.forEach(x => out.push(x)); else if (c) out.push(c); continue; }
    const a = BYID()[tok]; if (a) addAction(a);
  }
  // jkUI.registerMenuItem で足されたもの
  const extra = jk.menuItems(name);
  if (extra.length) { pushSep(); extra.forEach(m => { if (m.sep) pushSep(); const w = m.when ? safe(m.when, true) : true; if (w === false) return; const it = {t: 'item', label: m.label || m.id, keys: m.shortcutId ? keyLabel(m.shortcutId) : '', off: w === 'disabled', action: m.action || (() => {}) }; if (m.icon) it.iconHtml = jk.iconHtml(m.icon, 15); out.push(it); }); }
  while (out.length && out[out.length - 1].t === 'sep') out.pop();
  while (out.length && out[0].t === 'sep') out.shift();
  return out;
}
// ---- 描画とキー操作 ----
let menuEl = null, menuOwner = null, menuStack = [], menuIdx = -1, menuName = null;
const zoomNow = () => uiz();
function ensureMenuEl() {
  if (menuEl) return menuEl;
  menuEl = el('div'); menuEl.id = 'pcmenu'; menuEl.setAttribute('role', 'menu'); menuEl.hidden = true; document.body.appendChild(menuEl);
  menuEl.addEventListener('click', e => {
    const b = e.target.closest('.mi'); if (!b || b.disabled) return;
    const i = +b.dataset.i, it = menuEl._items[i]; if (!it) return;
    if (it.t === 'sub') { menuStack.push(menuEl._items); renderMenu(typeof it.items === 'function' ? it.items() : it.items, {back: it.label}); return; }
    if (it.back) { const prev = menuStack.pop(); renderMenu(prev || [], {back: menuStack.length ? '戻る' : null}); return; }
    closeMenu();
    setTimeout(() => { try { it.action && it.action(); } catch (err) { console.error('menu', err); } }, 0);
  });
  menuEl.addEventListener('mousemove', e => { const b = e.target.closest('.mi'); if (b && !b.disabled) { menuIdx = +b.dataset.i; markMenu(); } });
  return menuEl;
}
function renderMenu(items, o) {
  const m = ensureMenuEl(); o = o || {};
  const list = [];
  if (o.back) { list.push({t: 'item', back: true, label: '‹  ' + o.back, action: null}); list.push({t: 'sep'}); }
  items.forEach(x => list.push(x));
  m._items = list;
  m.innerHTML = list.map((it, i) => {
    if (it.t === 'sep') return '<div class="ms"></div>';
    if (it.t === 'head') return `<div class="mh">${esc(it.label)}</div>`;
    if (it.t === 'note') return `<div class="mw">${esc(it.label)}</div>`;
    const ic = it.check ? '<span class="mk">✓</span>' : (it.iconHtml || '');
    return `<button type="button" class="mi${it.t === 'sub' ? ' sub' : ''}" role="menuitem${it.check != null ? 'radio' : ''}" data-i="${i}" ${it.off ? 'disabled' : ''}${it.check ? ' aria-checked="true"' : ''}><span class="mic">${ic}</span><span class="ml" style="overflow:hidden;text-overflow:ellipsis">${esc(it.label)}</span><span class="ks">${it.keys ? keysHtml(it.keys) : ''}</span></button>`;
  }).join('');
  menuIdx = list.findIndex(it => it.t !== 'sep' && it.t !== 'head' && it.t !== 'note' && !it.off);
  markMenu();
}
function markMenu() { if (!menuEl) return; menuEl.querySelectorAll('.mi').forEach(b => b.classList.toggle('on', +b.dataset.i === menuIdx)); const cur = menuEl.querySelector('.mi.on'); if (cur && cur.scrollIntoView) cur.scrollIntoView({block: 'nearest'}); }
function placeBox(box, x, y, anchorRight) {
  const z = zoomNow();
  box.style.left = '0px'; box.style.top = '0px'; box.hidden = false;
  const r = box.getBoundingClientRect();
  let L = anchorRight ? x - r.width : x;
  L = clamp(L, 6, innerWidth - r.width - 6);
  const T = clamp(y, 6, Math.max(6, innerHeight - r.height - 6));
  box.style.left = (L / z) + 'px'; box.style.top = (T / z) + 'px';
  box.style.maxHeight = ((innerHeight - 12) / z) + 'px';
}
function openMenuAt(anchor, items, side) {
  const m = ensureMenuEl(); menuStack = []; menuOwner = anchor;
  renderMenu(items, {});
  const r = anchor.getBoundingClientRect();
  placeBox(m, side === 'right' ? r.right : r.left, r.bottom + 4, side === 'right');
  document.querySelectorAll('#menubar>button').forEach(b => b.classList.toggle('open', b === anchor));
}
function openMenu(name, btn) {
  closeViewPop();
  menuName = name;
  openMenuAt(btn, buildMenu(name));
  btn.setAttribute('aria-expanded', 'true');
}
function closeMenu() {
  if (menuEl) menuEl.hidden = true;
  menuName = null; menuOwner = null; menuStack = [];
  document.querySelectorAll('#menubar>button').forEach(b => { b.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); });
}
const menuIsOpen = () => !!(menuEl && !menuEl.hidden);
function stepMenu(d) {
  const l = menuEl._items || []; if (!l.length) return;
  let i = menuIdx; for (let n = 0; n < l.length; n++) { i = (i + d + l.length) % l.length; const it = l[i]; if (it.t !== 'sep' && it.t !== 'head' && it.t !== 'note' && !it.off) break; }
  menuIdx = i; markMenu();
}
function menuKey(e) {
  if (!menuIsOpen()) return;
  const k = e.key;
  if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); const o = menuOwner; closeMenu(); if (o && o.focus) o.focus(); return; }
  if (k === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); stepMenu(1); return; }
  if (k === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); stepMenu(-1); return; }
  if (k === 'Enter' || k === ' ') { const b = menuEl.querySelector('.mi.on'); if (b) { e.preventDefault(); e.stopPropagation(); b.click(); } return; }
  if ((k === 'ArrowRight' || k === 'ArrowLeft') && menuName) {
    e.preventDefault(); e.stopPropagation();
    const names = [...document.querySelectorAll('#menubar>button')].filter(b => b.offsetParent !== null && !b.classList.contains('mmore'));
    const i = names.findIndex(b => b.dataset.menu === menuName); const n = names[(i + (k === 'ArrowRight' ? 1 : -1) + names.length) % names.length];
    if (n) openMenu(n.dataset.menu, n);
  }
}
function menuNames() {
  const extra = [];
  jk.menuNamesExtra().forEach(n => { if (!MENU_NAMES.includes(n) && !extra.includes(n)) extra.push(n); });
  const base = MENU_NAMES.slice(); base.splice(base.length - 1, 0, ...extra);
  return base;
}
function buildMenubar() {
  const bar = $('menubar'); if (!bar) return;
  bar.innerHTML = '';
  menuNames().forEach(name => {
    const b = el('button', '', esc(name)); b.type = 'button'; b.dataset.menu = name; b.setAttribute('role', 'menuitem'); b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    if (MENU_ADV[name]) b.dataset.adv = '1';
    b.onclick = e => { e.stopPropagation(); if (menuIsOpen() && menuName === name) closeMenu(); else openMenu(name, b); };
    b.onmouseenter = () => { if (menuIsOpen() && menuName && menuName !== name) openMenu(name, b); };
    bar.appendChild(b);
  });
}
document.addEventListener('pointerdown', e => { if (menuIsOpen() && !menuEl.contains(e.target) && !e.target.closest('#menubar') && !e.target.closest('.tabmore')) closeMenu(); }, true);
document.addEventListener('keydown', menuKey, true);
window.addEventListener('blur', () => closeMenu());

// ================= 表示ポップオーバー =================
function buildViewPop() {
  if ($('viewpop')) return;
  const p = el('div'); p.id = 'viewpop'; p.hidden = true; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', '再生・表示の設定');
  p.innerHTML = `<div id="vpbody"><h5>再生</h5><div data-slot="seek"><div class="vl">再生位置の刻み</div></div><div data-slot="pw"></div><h5>フィールドの表示</h5><div data-slot="cbar"></div><h5>画面</h5>
    <div class="vrow" style="align-items:center;justify-content:space-between;margin-bottom:8px"><span>テーマ</span><span class="vseg" data-seg="theme"><button type="button" data-v="dark">ダーク</button><button type="button" data-v="light">ライト</button><button type="button" data-v="hc">高コントラスト</button></span></div>
    <div class="vrow" style="align-items:center;justify-content:space-between"><span>文字サイズ</span><span class="vseg" data-seg="fs"><button type="button" data-v="s">小</button><button type="button" data-v="m">中</button><button type="button" data-v="l">大</button></span></div></div>`;
  document.body.appendChild(p);
  p.querySelectorAll('[data-seg=theme] button').forEach(b => b.onclick = () => setTheme(b.dataset.v));
  p.querySelectorAll('[data-seg=fs] button').forEach(b => b.onclick = () => setFs(b.dataset.v));
  document.addEventListener('pointerdown', e => { if (!p.hidden && !p.contains(e.target) && !e.target.closest('#viewbtn') && !e.target.closest('#pcmenu')) closeViewPop(); }, true);
}
function syncSegs() {
  const p = $('viewpop'); if (!p) return;
  p.querySelectorAll('[data-seg=theme] button').forEach(b => b.classList.toggle('on', b.dataset.v === S.theme));
  p.querySelectorAll('[data-seg=fs] button').forEach(b => b.classList.toggle('on', b.dataset.v === S.fs));
}
function openViewPop() {
  const p = $('viewpop'), b = $('viewbtn'); if (!p || !b) return;
  closeMenu(); syncSegs(); p.hidden = false;
  const r = b.getBoundingClientRect(), z = zoomNow(), pr = p.getBoundingClientRect();
  p.style.left = (clamp(r.right - pr.width, 6, innerWidth - pr.width - 6) / z) + 'px';
  p.style.top = (Math.max(6, r.top - pr.height - 8) / z) + 'px';
  p.style.maxHeight = ((r.top - 16) / z) + 'px';
  b.classList.add('open'); b.setAttribute('aria-expanded', 'true');
}
function closeViewPop() { const p = $('viewpop'), b = $('viewbtn'); if (p) p.hidden = true; if (b) { b.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); } }
function toggleViewPop() { const p = $('viewpop'); if (p && !p.hidden) closeViewPop(); else openViewPop(); }

// ================= スプリッタ =================
function dragSplit(handle, axis) {
  let start = 0, base = 0, drag = false;
  const val = () => axis === 'x' ? S.inspW : S.tlH;
  const setv = v => {
    if (axis === 'x') { S.inspW = clamp(Math.round(v), 300, inspMax()); S.inspUser = true; html.style.setProperty('--insp-w', S.inspW + 'px'); }
    else { S.tlH = clamp(Math.round(v), 100, Math.max(120, Math.round(innerHeight * 0.55))); html.style.setProperty('--tl-h', S.tlH + 'px'); }
    fitSoon();
  };
  handle.addEventListener('pointerdown', e => {
    if (e.button !== 0) return; e.preventDefault();
    drag = true; start = axis === 'x' ? e.clientX : e.clientY; base = axis === 'x' ? inspNow() : S.tlH;
    try { handle.setPointerCapture(e.pointerId); } catch (z) { /* 無視 */ }
    handle.classList.add('drag'); body.classList.add('resizing'); body.classList.toggle('h', axis === 'y');
  });
  handle.addEventListener('pointermove', e => { if (!drag) return; const d = (axis === 'x' ? e.clientX : e.clientY) - start; setv(base - d); });
  const end = () => { if (!drag) return; drag = false; handle.classList.remove('drag'); body.classList.remove('resizing', 'h'); save(); tabsOverflow(); };
  handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  handle.addEventListener('dblclick', () => { if (axis === 'x') { S.inspUser = false; S.inspW = DEF.inspW; applyLayout(); fitSoon(); } else setv(DEF.tlH); save(); tabsOverflow(); });
  handle.addEventListener('keydown', e => {
    const k = e.key, st = e.shiftKey ? 48 : 16;
    const grow = axis === 'x' ? (k === 'ArrowLeft' ? 1 : k === 'ArrowRight' ? -1 : 0) : (k === 'ArrowUp' ? 1 : k === 'ArrowDown' ? -1 : 0);
    if (!grow) return; e.preventDefault(); setv((axis === 'x' ? inspNow() : S.tlH) + grow * st); save(); tabsOverflow();
  });
}

// ================= ステータスバー =================
const sbReg = {};
function buildStatus() {
  const sb = $('statusbar'); if (!sb || sb.firstChild) return;
  sb.innerHTML = `<span class="si" id="sb-save" title="保存の状態"></span><span class="si" id="sb-set" title="いまのセットとカウント"></span><span class="si" id="sb-sel" title="選んでいる人数"></span><span class="si" id="sb-cur" title="カーソルの位置（5mポイント + 歩）"></span><span class="si" id="sb-msg"></span><span id="sb-x"></span>
    <button type="button" class="si r" id="sb-warn" title="チェック（警告の数）を開く"></button><button type="button" class="si r" id="sb-zoom" title="全体を表示（ズーム）"></button><button type="button" class="si r sbtog" id="sb-rail" title="ツールレールを隠す・出す (Alt+1)" aria-label="ツールレール"><svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9 4.5v15"/></svg></button><button type="button" class="si r sbtog" id="sb-insp" title="インスペクタを隠す・出す (Alt+2)" aria-label="インスペクタ"><svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M15 4.5v15"/></svg></button>`;
  $('sb-warn').onclick = () => { if (!S.inspOpen) setInsp(true); safe(() => showTab('pwarn')); };
  $('sb-zoom').onclick = () => { const z = $('zfit'); if (z) z.click(); };
  $('sb-rail').onclick = () => setRail(!S.railOpen);
  $('sb-insp').onclick = () => setInsp(!S.inspOpen);
  $('sb-save').onclick = () => { const s = $('save'); if (s) s.click(); };
  $('sb-save').style.cursor = 'pointer';
  Object.keys(sbReg).forEach(id => sbMount(sbReg[id].spec));
  updateStatus();
}
function syncToggles() {
  const r = $('sb-rail'), i = $('sb-insp');
  if (r) r.classList.toggle('okc', S.railOpen); if (i) i.classList.toggle('okc', S.inspOpen);
}
function setBox(id, h) { const e = $(id); if (e && e._h !== h) { e._h = h; e.innerHTML = h; } }
const P5 = t => String(t).replace(/ポイント/g, 'P');
function curText(p) {
  if (!p) return '<span style="opacity:.6">カーソル: —</span>';
  try {
    if (typeof isFB === 'function' && isFB()) return `カーソル <b>${esc(dX(p[0]))}</b> ・ <b>${esc(dY(p[1]))}</b>`;
    const ax = Math.abs(p[0]), ay = Math.abs(p[1]), gym = typeof F === 'function' && F().type === 'gym';
    const xs = ax < 0.005 ? 'センター' : `${p[0] < 0 ? '下手' : '上手'} ${P5(pointSteps(ax))}`;
    const ys = ay < 0.005 ? (gym ? 'センター' : '前端') : `${gym && p[1] < 0 ? '客席側' : '奥'} ${P5(pointSteps(ay))}`;
    return `カーソル <b>${esc(xs)}</b> ／ <b>${esc(ys)}</b> <span style="opacity:.7">(${p[0].toFixed(1)}m, ${p[1].toFixed(1)}m)</span>`;
  } catch (e) { return ''; }
}
let curPos = null, curRaf = 0;
function updateStatus() {
  if (mpOn() || !$('statusbar')) return;
  const st = $('status'), stT = st ? st.textContent.trim() : '', cls = st ? st.className : '';
  const saveH = cls.includes('err') ? `<span style="color:var(--bad)">● エラー</span>` : cls.includes('dirty') || /未保存/.test(stT) ? `<span style="color:var(--acc)">● 未保存</span>` : `<span style="color:var(--ok)">●</span> ${esc(stT && !/読み込み/.test(stT) ? stT : '保存済み')}`;
  const ps = $('projectstate'), ds = ps && !ps.hidden && !body.classList.contains('easy') ? [$('draftstatus'), $('syncstatus')].map(e => e && e.textContent.trim()).filter(Boolean).join('・') : '';
  setBox('sb-save', saveH + (ds ? ` <span style="opacity:.75">・ ${esc(ds)}</span>` : ''));
  const hasM = typeof M !== 'undefined' && M && typeof R !== 'undefined' && R;
  if (hasM) {
    const tl = (($('tltime') || {}).textContent || '').split(/[|｜]/).pop().trim();
    setBox('sb-set', `セット <b>${esc(safe(() => setLbl(curSet), curSet + 1))}</b> / ${M.sets.length}${tl ? ' ・ ' + esc(tl) : ''}`);
    const n = safe(() => sel.size, 0);
    setBox('sb-sel', n ? `選択 <b>${n}</b>人` : `<span style="opacity:.7">選択なし</span>`);
    const nw = safe(() => R.data.warnings.length, 0);
    const w = $('sb-warn'); if (w) { w.className = 'si r ' + (nw ? 'warnc' : 'okc'); setBox('sb-warn', nw ? `<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/></svg> 警告 <b>${nw}</b>` : `<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg> 警告なし`); }
    const v = safe(() => JKUX.getView().k, 1);
    setBox('sb-zoom', `${Math.round((v || 1) * 100)}%`);
  }
  setBox('sb-cur', curText(curPos));
  Object.keys(sbReg).forEach(id => sbRender(id));
}
function sbMount(spec) {
  const host = $('sb-x'); if (!host) return;
  let e = $('sbx-' + spec.id);
  if (!e) {
    e = el(spec.onClick ? 'button' : 'span', 'si' + (spec.align === 'right' ? ' r' : '')); e.id = 'sbx-' + spec.id; if (spec.title) e.title = spec.title; if (spec.onClick) { e.type = 'button'; e.onclick = spec.onClick; }
    if (spec.align === 'right') $('statusbar').insertBefore(e, $('sb-warn')); else $('statusbar').insertBefore(e, $('sb-msg'));
  }
  sbReg[spec.id] = {spec}; sbRender(spec.id);
}
function sbRender(id) {
  const r = sbReg[id]; if (!r) return; const e = $('sbx-' + id); if (!e) return;
  let v = null; try { v = r.spec.render(); } catch (err) { v = null; }
  if (v == null || v === '') { e.style.display = 'none'; return; }
  e.style.display = '';
  if (typeof v === 'string') { if (e._h !== v) { e._h = v; e.innerHTML = v; } } else if (v.nodeType) { e.innerHTML = ''; e.appendChild(v); e._h = null; }
}
function watchStatus() {
  const bar = $('statusbar'); if (!bar) return;
  const svg = $('svg');
  if (svg) {
    svg.addEventListener('pointermove', e => { if (mpOn() || e.pointerType === 'touch') return; curPos = safe(() => toField(e), null); if (!curRaf) curRaf = requestAnimationFrame(() => { curRaf = 0; setBox('sb-cur', curText(curPos)); }); }, {passive: true});
    svg.addEventListener('pointerleave', () => { curPos = null; setBox('sb-cur', curText(null)); });
  }
  window.addEventListener('jk-view', () => updateStatus());
  const mo = new MutationObserver(() => updateStatus());
  ['status', 'tltime'].forEach(id => { const e = $(id); if (e) mo.observe(e, {childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class']}); });
}

// ================= ツールチップ（名前 + ショートカット） =================
let tipEl = null, tipFor = null, tipTimer = 0;
const TIP_SEL = '#appbar button,#rail button,#right .tabs button,#tlbar button,#statusbar button,#statusbar .si,#zoomctl button,#selbar button,#menubar button,#focusexit,.dockviewbtn';
function tipParts(t) {
  let keys = '', text = t;
  const m = t.match(/\s*[（(]([A-Za-z0-9+\[\]⌘⇧⌥\-.,/ ]{1,18})[）)]/);
  if (m && /^[A-Za-z0-9⌘⇧⌥]/.test(m[1]) && m[1].length <= 18) { keys = m[1].trim(); text = t.replace(m[0], ''); }
  const i = text.search(/[：:]/);
  let head = text, detail = '';
  if (i > 0) { head = text.slice(0, i); detail = text.slice(i + 1); }
  return {head: head.trim(), detail: detail.trim(), keys};
}
function showTip(target) {
  const t = target.getAttribute('data-t'); if (!t) return;
  if (!tipEl) { tipEl = el('div'); tipEl.id = 'pctip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
  const p = tipParts(t);
  tipEl.innerHTML = `<b>${esc(p.head)}</b>${p.keys ? keysHtml(p.keys.includes('+') ? p.keys : p.keys) : ''}${p.detail ? `<small>${esc(p.detail)}</small>` : ''}`;
  tipEl.classList.add('on');
  const r = target.getBoundingClientRect(), tr = tipEl.getBoundingClientRect();
  let x = r.right + 8, y = r.top + (r.height - tr.height) / 2;
  const inRail = !!target.closest('#rail');
  if (!inRail) { x = r.left + (r.width - tr.width) / 2; y = r.bottom + 8; if (y + tr.height > innerHeight - 4) y = r.top - tr.height - 8; }
  tipEl.style.left = clamp(x, 4, innerWidth - tr.width - 4) + 'px'; tipEl.style.top = clamp(y, 4, innerHeight - tr.height - 4) + 'px';
}
function hideTip() { clearTimeout(tipTimer); if (tipEl) tipEl.classList.remove('on'); tipFor = null; }
document.addEventListener('mouseover', e => {
  if (mpOn()) return;
  const t = e.target.closest && e.target.closest(TIP_SEL);
  if (!t) { if (tipFor) hideTip(); return; }
  if (t === tipFor) return;
  const raw = t.getAttribute('title');
  if (raw) { if (!t.getAttribute('aria-label') && !t.textContent.trim()) t.setAttribute('aria-label', raw.split(/[（(：]/)[0]); t.setAttribute('data-t', raw); t.removeAttribute('title'); }
  if (!t.getAttribute('data-t')) { hideTip(); return; }
  hideTip(); tipFor = t;
  tipTimer = setTimeout(() => { if (tipFor === t) showTip(t); }, 420);
});
document.addEventListener('mouseout', e => { if (tipFor && !(e.relatedTarget && tipFor.contains(e.relatedTarget))) hideTip(); });
document.addEventListener('pointerdown', hideTip, true);
document.addEventListener('keydown', hideTip, true);

// ================= キー（集中モード・パネルの開閉） =================
const typing = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
document.addEventListener('keydown', e => {
  if (mpOn() || e.isComposing || e.keyCode === 229) return;
  const mod = MAC ? e.metaKey : e.ctrlKey;
  if (mod && !e.shiftKey && !e.altKey && (e.key === '.' || e.code === 'Period')) { e.preventDefault(); setFocus(!S.focus); return; }
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'Digit1' || e.code === 'Digit2')) {
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault(); if (e.code === 'Digit1') setRail(!S.railOpen); else setInsp(!S.inspOpen);
  }
}, true);

// ================= jkUI: あとから足せるパネル・メニュー・ステータス =================
const jk = (function () {
  const Q = (window.jkUI && window.jkUI._q) || {panels: [], menus: [], status: []};
  const open = new Set(), rendered = new Map();
  const floatPos = S.float || (S.float = {});
  const find = id => Q.panels.find(p => p.id === id);
  const iconHtml = (icon, size) => { if (!icon) return ''; if (/^\s*</.test(icon)) return icon; try { return (window.ic ? window.ic(icon, size || 16) : '') || ''; } catch (e) { return ''; } };
  function paneId(p) { return 'jkp-' + p.id; }
  function callRender(p, box) {
    let r; try { r = p.render && p.render(box, {id: p.id, where: p.where, ui: window.jkUI}); } catch (err) { console.error('jkUI panel', p.id, err); box.innerHTML = '<div class="hint">表示できませんでした</div>'; return; }
    if (typeof r === 'string') box.innerHTML = r; else if (r && r.nodeType) { box.innerHTML = ''; box.appendChild(r); }
  }
  function addPanelInspector(p) {
    const tabs = tabsEl(), right = $('right'); if (!tabs || !right) return;
    const id = paneId(p); let pane = $(id), btn = tabs.querySelector(`button[data-p="${id}"]`);
    if (!pane) { pane = el('div', 'pane jkpane'); pane.id = id; right.appendChild(pane); }
    if (!btn) {
      btn = el('button', 'reg'); btn.type = 'button'; btn.dataset.p = id; btn.dataset.label = p.title;
      btn.innerHTML = `<span class="ti">${iconHtml(p.icon, 16)}</span>${esc(p.title)}`;
      btn.style.setProperty('--ti', svgUri(TAB_GENERIC));
      if (p.adv) btn.dataset.adv = '1';
      btn.title = p.title;
      btn.onclick = () => { safe(() => showTab(id)); renderInspector(p); if (p.onShow) safe(p.onShow); };
      const more = tabs.querySelector('.tabmore'); tabs.insertBefore(btn, more || null);
    }
    setTimeout(tabsOverflow, 0);
  }
  function renderInspector(p) { const pane = $(paneId(p)); if (pane) callRender(p, pane); }
  // 下のドック
  function dockTabs() {
    const tl = $('timeline'); if (!tl) return null;
    let bar = $('docktabs');
    const list = Q.panels.filter(p => p.where === 'bottom');
    if (!list.length) { if (bar) bar.remove(); return null; }
    if (!bar) { bar = el('div', 'dock-tabs'); bar.id = 'docktabs'; tl.insertBefore(bar, tl.firstChild); }
    bar.innerHTML = '<button type="button" data-d="">タイムライン</button>' + list.map(p => `<button type="button" data-d="${esc(p.id)}">${esc(p.title)}</button>`).join('');
    bar.querySelectorAll('button').forEach(b => b.onclick = () => dockShow(b.dataset.d));
    dockMark(); return bar;
  }
  let dockCur = '';
  function dockMark() { const bar = $('docktabs'); if (bar) bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.d === dockCur)); const tl = $('timeline'); if (tl) tl.classList.toggle('bp-on', !!dockCur); }
  function dockShow(id) {
    dockCur = id || '';
    let host = $('dockx');
    if (!host) { host = el('div'); host.id = 'dockx'; $('timeline').appendChild(host); }
    dockMark();
    if (id) { const p = find(id); if (p) { callRender(p, host); if (p.onShow) safe(p.onShow); } }
    fitSoon();
  }
  // 動かせるウィンドウ
  function floatBox(p) {
    let layer = $('floatlayer'); if (!layer) { layer = el('div'); layer.id = 'floatlayer'; document.body.appendChild(layer); }
    let box = layer.querySelector(`[data-f="${p.id}"]`);
    if (box) return box;
    box = el('div', 'fpanel'); box.dataset.f = p.id; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', p.title);
    box.innerHTML = `<div class="fh"><span>${esc(p.title)}</span><button type="button" class="fx" aria-label="閉じる" title="閉じる">✕</button></div><div class="fb"></div>`;
    layer.appendChild(box);
    const pos = floatPos[p.id] || {x: Math.max(20, innerWidth - 760), y: 110};
    box.style.left = pos.x + 'px'; box.style.top = pos.y + 'px'; if (pos.w) box.style.width = pos.w + 'px'; if (pos.h) box.style.height = pos.h + 'px';
    box.querySelector('.fx').onclick = () => closeP(p.id);
    const fh = box.querySelector('.fh'); let d = null;
    fh.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; d = {x: e.clientX - box.offsetLeft, y: e.clientY - box.offsetTop}; try { fh.setPointerCapture(e.pointerId); } catch (z) { /* 無視 */ } });
    fh.addEventListener('pointermove', e => { if (!d) return; box.style.left = clamp(e.clientX - d.x, 0, innerWidth - 60) + 'px'; box.style.top = clamp(e.clientY - d.y, 0, innerHeight - 40) + 'px'; });
    fh.addEventListener('pointerup', () => { if (!d) return; d = null; floatPos[p.id] = Object.assign(floatPos[p.id] || {}, {x: box.offsetLeft, y: box.offsetTop, w: box.offsetWidth, h: box.offsetHeight}); save(); });
    return box;
  }
  function openP(id) {
    const p = find(id); if (!p) return false;
    if (p.where === 'inspector') { if (S.focus) setFocus(false); if (!S.inspOpen) setInsp(true); const b = tabsEl() && tabsEl().querySelector(`button[data-p="${paneId(p)}"]`); if (b) b.click(); return true; }
    if (p.where === 'bottom') { dockTabs(); dockShow(p.id); return true; }
    const box = floatBox(p); box.style.display = 'flex'; open.add(id); (floatPos[id] = floatPos[id] || {}).open = true; save(); callRender(p, box.querySelector('.fb')); if (p.onShow) safe(p.onShow); return true;
  }
  function closeP(id) {
    const p = find(id); if (!p) return false;
    if (p.where === 'float') { const l = $('floatlayer'), b = l && l.querySelector(`[data-f="${id}"]`); if (b) b.style.display = 'none'; open.delete(id); (floatPos[id] = floatPos[id] || {}).open = false; save(); return true; }
    if (p.where === 'bottom') { dockShow(''); return true; }
    safe(() => showTab('pset')); return true;
  }
  const isOpen = id => { const p = find(id); if (!p) return false; if (p.where === 'float') return open.has(id); if (p.where === 'bottom') return dockCur === id; const pane = $(paneId(p)); return !!(pane && pane.classList.contains('on')); };
  function refreshAll() {
    Q.panels.forEach(p => {
      if (p.where === 'inspector') { const pane = $(paneId(p)); if (pane && pane.classList.contains('on')) callRender(p, pane); }
      else if (p.where === 'bottom') { if (dockCur === p.id && $('dockx')) callRender(p, $('dockx')); }
      else if (open.has(p.id)) { const l = $('floatlayer'), b = l && l.querySelector(`[data-f="${p.id}"] .fb`); if (b) callRender(p, b); }
    });
    updateStatus();
  }
  const api = {
    addPanel(p) { if (p.where === 'inspector') addPanelInspector(p); else if (p.where === 'bottom') dockTabs(); else { if (floatPos[p.id] && floatPos[p.id].open) setTimeout(() => openP(p.id), 0); } },
    addMenuItem() { buildMenubar(); },
    addStatus(s) { if ($('statusbar') && $('sb-x')) sbMount(s); else sbReg[s.id] = {spec: s}; },
    openPanel: openP, closePanel: closeP, togglePanel: id => isOpen(id) ? closeP(id) : openP(id), refresh: refreshAll
  };
  return Object.assign(api, {
    toggle: api.togglePanel, isOpen, iconHtml,
    bottomOrFloat: () => Q.panels.filter(p => p.where !== 'inspector'),
    menuItems: name => Q.menus.filter(m => (m.menu || 'ツール') === name),
    menuNamesExtra: () => Q.menus.map(m => m.menu || 'ツール')
  });
})();

// ================= 画面の更新に合わせる =================
function wrapFn(name, after) {
  const orig = window[name]; if (typeof orig !== 'function') return;
  window[name] = function () { const r = orig.apply(this, arguments); try { after.apply(this, arguments); } catch (e) { console.error('pcui', name, e); } return r; };
}
let upRaf = 0;
const upSoon = () => { if (upRaf) return; upRaf = requestAnimationFrame(() => { upRaf = 0; if (mpOn()) return; if (!placed) { place(); applyLayout(); } updateStatus(); dockOverflow(); jk.refresh(); }); };

function init() {
  applyTheme();
  buildMenubar();
  place();
  applyLayout();
  regroupTools();
  installTabs();
  watchAcc();
  watchNext();
  watchStatus();
  dragSplit($('split-r'), 'x');
  dragSplit($('split-b'), 'y');
  if (window.jkUI && window.jkUI._bind) window.jkUI._bind(jk);
  // 再描画のたびに
  ['refresh', 'updateSel'].forEach(n => wrapFn(n, upSoon));
  wrapFn('renderTools', () => { if (!mpOn()) { place(); regroupTools(); } });
  wrapFn('showTab', () => { tabsOverflow(); jk.refresh(); });
  wrapFn('setTool', () => { regroupTools(); });
  // フィールドまわりの大きさが変わったら、再フィット + タブのあふれを計算し直す
  if (window.ResizeObserver) {
    let last = '';
    new ResizeObserver(() => { const c = $('canvaswrap'); if (!c) return; const k = c.clientWidth + 'x' + c.clientHeight; if (k !== last) { last = k; fitSoon(); } }).observe($('canvaswrap'));
    new ResizeObserver(() => dockOverflow()).observe($('tlbar'));
    const pbtn = $('paradebtn'); if (pbtn) new MutationObserver(() => dockOverflow()).observe(pbtn, {attributes: true, attributeFilter: ['hidden']});
    const tr = $('tltrack'); if (tr) new ResizeObserver(() => { const x = clamp(tr.clientHeight - 52, 0, 160); tr.style.setProperty('--tlx', x + 'px'); }).observe(tr);
  }
  window.addEventListener('resize', () => { if (mpOn()) return; applyLayout(); tabsOverflow(); dockOverflow(); if (menuIsOpen()) closeMenu(); closeViewPop(); });
  // スマホ ⇔ PC の切り替え（画面の向きを変えたときなど）
  let was = mpOn();
  new MutationObserver(() => { const now = mpOn(); if (now === was) return; was = now; if (now) restore(); else { place(); applyLayout(); regroupTools(); tabsOverflow(); updateStatus(); } fitSoon(); }).observe(html, {attributes: true, attributeFilter: ['class']});
  setTimeout(() => { tabsOverflow(); dockOverflow(); updateStatus(); regroupTools(); jk.refresh(); }, 300);
  setTimeout(() => { place(); tabsOverflow(); dockOverflow(); }, 1200);
  window.jkPcui = {S, save, setTheme, setFs, setFocus, setInsp, setRail, resetLayout, tabsOverflow, openMenu: n => { const b = document.querySelector(`#menubar>button[data-menu="${n}"]`); if (b) openMenu(n, b); }, closeMenu, buildMenu, openViewPop, closeViewPop, updateStatus};
}
init();
})();
