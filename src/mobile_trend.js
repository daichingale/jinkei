// ===== スマホの「流行りのアプリっぽい操作」（html.mp のときだけ働く。見た目は src/mobile_trend.css、計算は src/mobile_trend_core.js） =====
//  ・ストーリー再生（セットごとの帯・タップで次へ前へ・長押しで一時停止・下スワイプで閉じる・左右スワイプで相手を切替・2D/3D）
//  ・丸いチップの列（わたし・全体・セクション。タップ = 選ぶ、長押し = ソロ／非表示）
//  ・長押しのクイック操作とリアクション（LINE 風）／セットごとのトーク
//  ・練習チェック（2 分のカウントダウン・うしろ→インカメの 2 枚撮り・遅れて投稿の印）／練習ログ（カレンダー・今日のまとめ動画）
//  ・共有（共有シート → だめならリンクをコピー）・下のタブバー・左スワイプで 削除/複製・ダブルタップで ✅できた
// PC・タブレットでは何も表示せず、何もしない。サーバ不要（トークとリアクションは .jk の「# @jk set」に、写真は IndexedDB に入る）。
(function () {
  'use strict';
  if (typeof JKTrend === 'undefined') return;
  const T = JKTrend, html = document.documentElement, body = document.body;
  const mp = () => html.classList.contains('mp'), land = () => html.classList.contains('mp-land');
  const $$ = id => document.getElementById(id);
  const el = (tag, cls, h) => { const e = document.createElement(tag); if (cls) e.className = cls; if (h != null) e.innerHTML = h; return e; };
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const hap = ms => { try { if (mp() && navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) { /* 使えない端末 */ } };
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const toast = (m, k) => { if (window.uxToast) uxToast(m, k || 'ok'); };
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* なし */ } return null; };
  const jget = (k, d) => { try { const v = JSON.parse(ls(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const wrap = (name, after) => { const o = window[name]; if (typeof o !== 'function') return; window[name] = function () { const r = o.apply(this, arguments); try { after.apply(this, arguments); } catch (e) { console.error('trend', name, e); } return r; }; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

  const P = {   // 24x24 の線画
    home: '<path d="M4 11l8-7 8 7v8.5a1 1 0 01-1 1h-4.5v-6h-5v6H5a1 1 0 01-1-1z"/>',
    edit: '<path d="M4 20l1-4.5L16.5 4a1.9 1.9 0 012.7 0l.8.8a1.9 1.9 0 010 2.7L8.5 19z"/><path d="M14.5 6l3.5 3.5"/>',
    play: '<path d="M8 5.2l11 6.8-11 6.8z" fill="currentColor"/>',
    cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.6"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="M8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17h.01M12 17h.01"/>',
    more: '<circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 00-2-2h-7a2 2 0 00-2 2v7a2 2 0 002 2h2"/>',
    copy2: '<path d="M7 4.5h7l3.5 3.5V19a1.5 1.5 0 01-1.5 1.5H7A1.5 1.5 0 015.5 19V6A1.5 1.5 0 017 4.5z"/><path d="M13.5 4.5V8H17"/>',
    trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7"/>',
    grid: '<circle cx="6" cy="7" r="1.7"/><circle cx="12" cy="7" r="1.7"/><circle cx="18" cy="7" r="1.7"/><circle cx="6" cy="14" r="1.7"/><circle cx="12" cy="14" r="1.7"/><circle cx="18" cy="14" r="1.7"/>',
    face: '<circle cx="12" cy="12" r="8"/><path d="M12 12l3.5-5.5M12 4v1.6M20 12h-1.6M12 20v-1.6M4 12h1.6"/>',
    memo: '<path d="M5 5.5A1.5 1.5 0 016.5 4h11A1.5 1.5 0 0119 5.5v9a1.5 1.5 0 01-1.5 1.5H11l-4.5 3.5V16h0A1.5 1.5 0 015 14.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/>',
    swap: '<path d="M7 7h12M15 3.5l4 3.5-4 3.5M17 17H5M9 13.5L5 17l4 3.5"/>',
    cut: '<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="6.5" cy="17.5" r="2.5"/><path d="M8.5 8l11 9M8.5 16l11-9"/>',
    cam: '<rect x="3" y="7" width="18" height="12" rx="2.5"/><circle cx="12" cy="13" r="3.2"/><path d="M8.5 7l1.2-2h4.6l1.2 2"/>',
    send: '<path d="M4 12L20 4l-5.5 16-3-6.5z"/><path d="M11.5 13.5L20 4"/>',
    share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 12v7a1 1 0 001 1h12a1 1 0 001-1v-7"/>',
    link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    chevL: '<path d="M15 5l-7 7 7 7"/>', chevR: '<path d="M9 5l7 7-7 7"/>',
    cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    flat: '<rect x="3.5" y="6" width="17" height="12" rx="2.2"/><path d="M12 6v12M3.5 12h17"/><circle cx="12" cy="12" r="2.4"/>',
    film: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M8.5 4v16M15.5 4v16M3.5 9h5M3.5 15h5M15.5 9h5M15.5 15h5"/>',
    flip: '<path d="M4 8h13l-3.2-3.2M20 16H7l3.2 3.2"/>',
    user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
    note: '<path d="M6 4h9l4 4v12H6z"/><path d="M14.5 4v4.5H19M9 13h7M9 16.5h5"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.8 2.8L16.3 9.5"/>',
    pin: '<path d="M12 21s6-5.6 6-10.4A6 6 0 006 10.6C6 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
  };
  const svgI = (n, cls) => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ' class="' + cls + '"' : ''}>${P[n] || ''}</svg>`;
  const ic = (name, size) => (typeof window.jkIcon === 'function' ? window.jkIcon(name, size || 32) : '');

  // ============================================================ だれが話しているか（わたし）
  const ME = 'jk_mt_me';
  let me = Object.assign({role: 'teacher', name: '', ids: {}}, jget(ME, {}));
  if (!me.ids || typeof me.ids !== 'object') me.ids = {};
  const saveMe = () => ls(ME, JSON.stringify(me));
  const myName = () => (me.name && me.name.trim()) || T.ROLES[me.role] || T.ROLES.teacher;
  let viewer = null;   // 共有リンクで開いた読み取り専用の表示: {D, source, soc, who}
  const curD = () => (viewer ? viewer.D : (typeof R !== 'undefined' && R && R.data ? R.data : null));
  const showName = () => { const D = curD(); return (D && D.name) || ''; };
  const myId = () => (me.ids || {})[showName()] || null;
  const setMyId = id => { me.ids[showName()] = id; saveMe(); paintAll(); };

  // ============================================================ セットごとのトーク・リアクションの置き場
  // 編集中: モデル M のコメント行（# @jk set {…}）。共有リンクの表示: この端末の localStorage（その人だけの反応）
  const VKEY = () => 'jk_mt_v:' + showName();
  function notesFromSource(src) {   // 共有で受け取ったショーの、セットごとのメモ
    const out = []; let pend = null;
    for (const l of String(src || '').split('\n')) {
      const m = /^\s*#\s*@jk set (\{.*\})\s*$/.exec(l);
      if (m) { try { pend = JSON.parse(m[1]); } catch (e) { pend = null; } continue; }
      if (/^\s*set\b/.test(l)) { out.push(pend || {}); pend = null; }
    }
    return out;
  }
  const store = {
    get(k) {
      if (viewer) {
        const base = viewer.soc[k] || {}, mine = jget(VKEY(), {})[k] || {};
        return {n: base.n || '', rx: [...(base.rx || []), ...(mine.rx || [])], th: [...(base.th || []), ...(mine.th || [])]};
      }
      if (typeof M === 'undefined' || !M || !M.sets[k]) return {n: '', rx: [], th: []};
      return T.social.read(M.sets[k].note);
    },
    patch(k, patch) {
      if (viewer) {
        const all = jget(VKEY(), {}), cur = all[k] || {}, base = viewer.soc[k] || {};
        for (const f of ['rx', 'th']) if (patch[f] !== undefined) cur[f] = patch[f].slice((base[f] || []).length);
        all[k] = cur; ls(VKEY(), JSON.stringify(all)); changed(); return;
      }
      if (typeof M === 'undefined' || !M || !M.sets[k]) return;
      M.sets[k].note = T.social.write(M.sets[k].note, patch);
      edited(false); changed();
    },
    react(k, id, member) {
      const cur = store.get(k), r = T.rx.toggle(cur.rx, {k: id, w: myName(), m: member || ''});
      store.patch(k, {rx: r.list}); return r.on;
    },
    say(k, text) { store.patch(k, {th: T.th.add(store.get(k).th, {w: myName(), role: me.role, text})}); },
    nSets() { const D = curD(); return D ? D.sets.length : 0; },
    setName(k) { const D = curD(); return D && D.sets[k] ? String(D.sets[k].name) : String(k + 1); },
  };
  let changedT = 0;
  function changed() { clearTimeout(changedT); changedT = setTimeout(() => { paintBadges(); paintDots(); if (logOn) renderLog(); if (threadK != null) renderThread(); }, 30); }

  // ============================================================ 写真（IndexedDB）
  const idb = {
    db: null,
    open() {
      if (idb.db) return idb.db;
      idb.db = new Promise((res, rej) => {
        if (!window.indexedDB) { rej(new Error('noidb')); return; }
        const rq = indexedDB.open('jk_mt', 1);
        rq.onupgradeneeded = () => { const d = rq.result; if (!d.objectStoreNames.contains('checks')) d.createObjectStore('checks', {keyPath: 'id'}); };
        rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
      });
      return idb.db;
    },
    async tx(mode, f) { const d = await idb.open(); return new Promise((res, rej) => { const t = d.transaction('checks', mode), s = t.objectStore('checks'), r = f(s); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); },
    put(c) { return idb.tx('readwrite', s => s.put(c)); },
    del(id) { return idb.tx('readwrite', s => s.delete(id)); },
    all() { return idb.tx('readonly', s => s.getAll()).then(a => a || []).catch(() => []); },
    get(id) { return idb.tx('readonly', s => s.get(id)); },
  };
  const memURL = new Map();   // 写真の一時 URL（画面に出すあいだだけ）
  const urlOf = (c, key) => { const k = c.id + key; if (!memURL.has(k) && c[key]) memURL.set(k, URL.createObjectURL(c[key])); return memURL.get(k) || ''; };

  // ============================================================ 共通: 下から出るシート（引き下げで閉じる）
  const scrim = el('div'); scrim.id = 'mtscrim'; body.appendChild(scrim);
  const sheet = el('div'); sheet.id = 'mtsheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); body.appendChild(sheet);
  let sheetClose = null;
  function openSheet(o) {   // o: {title, sub, cls, build(bodyEl), onClose}
    closeSheet(true);
    sheet.className = 'on ' + (o.cls || ''); sheet.setAttribute('aria-label', o.title || '');
    sheet.innerHTML = `<div class="gr" id="mtsgr" role="button" aria-label="下へ引くと閉じます"></div>` + (o.title ? `<div class="shd"><b>${esc(o.title)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}<button type="button" class="x" aria-label="閉じる">${svgI('close')}</button></div>` : '') + '<div class="bd" id="mtsbd"></div>';
    scrim.classList.add('on'); sheetClose = o.onClose || null;
    sheet.querySelector('.x') && (sheet.querySelector('.x').onclick = () => closeSheet());
    o.build($$('mtsbd'));
    sheet.style.transform = ''; hap(6);
    return sheet;
  }
  function closeSheet(quiet) {
    if (!sheet.classList.contains('on')) return;
    sheet.classList.remove('on'); scrim.classList.remove('on'); sheet.style.transform = '';
    const f = sheetClose; sheetClose = null; if (f) f(quiet);
    threadK = threadK != null && !quiet ? null : threadK;
  }
  scrim.addEventListener('pointerdown', e => { e.preventDefault(); closeSheet(); });
  function pullClose(node, handle, close, o) {   // 下へ引いて閉じる
    o = o || {}; let d = null;
    handle.addEventListener('pointerdown', e => { if ((e.pointerType === 'mouse' && e.button) || (o.only && !e.target.closest(o.only))) return; d = {id: e.pointerId, y0: e.clientY, x0: e.clientX, t: performance.now(), on: false, dy: 0}; });
    handle.addEventListener('pointermove', e => {
      if (!d || d.id !== e.pointerId) return;
      const dy = e.clientY - d.y0, dx = e.clientX - d.x0;
      if (!d.on) { if (dy < 8 || Math.abs(dy) < Math.abs(dx)) return; d.on = true; try { handle.setPointerCapture(e.pointerId); } catch (x) { /* なし */ } node.style.transition = 'none'; }
      d.dy = Math.max(0, dy); node.style.transform = `translateY(${d.dy}px)`;
    });
    const end = e => {
      if (!d || (e && d.id !== e.pointerId)) return; const x = d; d = null;
      if (!x.on) return;
      node.style.transition = '';
      const v = x.dy / Math.max(1, performance.now() - x.t);
      if (x.dy > (o.dist || 90) || v > 0.6) { node.style.transform = ''; close(); hap(6); } else node.style.transform = '';
    };
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  }
  pullClose(sheet, sheet, () => closeSheet(), {only: '.gr,.shd'});   // 取っ手と見出しを下へ引くと閉じる（中身のスクロールは邪魔しない）
  // 既存の下メニュー（⋮ など）も、取っ手を引き下げて閉じられるようにする
  (function menuPull() {
    const menu = $$('mbmenu'); if (!menu) return;
    pullClose(menu, menu, () => { if (window.jkMenu) jkMenu.close(); }, {only: '.gr,.shd'});
  })();
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.classList.contains('on')) { closeSheet(); e.stopPropagation(); } }, true);

  // ============================================================ 左スワイプで 削除 / 複製（iOS のメール・LINE 風）
  // row を左へ引くと、右はしに操作が出る。row は position:relative の要素。操作は row の右の外側に置き、row ごと動かして見せる
  function swipeRow(row, acts, o) {
    o = o || {};
    if (row.__mtsw) return; row.__mtsw = 1;
    const w = acts.length * 66;
    const strip = el('div', 'mtsw-act'); strip.style.width = w + 'px';
    acts.forEach(a => { const b = el('button', 'mtsw-b ' + (a.cls || ''), `<span>${esc(a.label)}</span>`); b.type = 'button'; b.setAttribute('aria-label', a.label); b.onclick = ev => { ev.stopPropagation(); close(); a.run(); hap(8); }; strip.appendChild(b); });
    row.appendChild(strip); row.classList.add('mtsw');
    let d = null, open = false;
    const set = x => { row.style.transform = x ? `translateX(${x}px)` : ''; };
    const close = () => { open = false; row.classList.remove('mtsw-open'); row.style.transition = ''; set(0); };
    row.addEventListener('pointerdown', e => {
      if (e.target.closest('.mtsw-act,input,textarea,select,[contenteditable]') || (e.pointerType === 'mouse' && e.button) || (o.handle && !e.target.closest(o.handle))) return;
      d = {id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, base: open ? -w : 0};
    });
    row.addEventListener('pointermove', e => {
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
      if (!d.on) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.4) { if (Math.abs(dy) > 12) d = null; return; } d.on = true; row.style.transition = 'none'; try { row.setPointerCapture(e.pointerId); } catch (x) { /* なし */ } }
      set(Math.max(-w - 24, Math.min(0, d.base + dx)));
    });
    const end = e => {
      if (!d || (e && d.id !== e.pointerId)) return; const x = d; d = null; if (!x.on) return;
      row.style.transition = ''; const dx = e ? e.clientX - x.x0 : 0;
      const wasOpen = open; open = x.base + dx < -w * 0.45;
      if (open) { set(-w); row.classList.add('mtsw-open'); if (!wasOpen) hap(7); } else close();
    };
    row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end);
    row.addEventListener('click', e => { if (open && !e.target.closest('.mtsw-act')) { e.stopPropagation(); e.preventDefault(); close(); } }, true);
    row.__mtClose = close;
  }

  // ============================================================ 丸いチップの列（ストーリーの「リング」）
  const hidden = new Set(), solo = new Set();   // 非表示・ソロのセクション番号
  const tray = el('div'); tray.id = 'mttray'; tray.setAttribute('role', 'toolbar'); tray.setAttribute('aria-label', 'セクションの選択');
  const center = $$('center'), cw = $$('canvaswrap');
  center.insertBefore(tray, cw);
  let traySig = '';
  const ALLIC = '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" style="stroke:none"><g fill="#4b6bb5"><circle cx="8" cy="10" r="3"/><circle cx="16" cy="10" r="3"/><circle cx="24" cy="10" r="3"/><circle cx="8" cy="18" r="3" opacity=".75"/><circle cx="16" cy="18" r="3" opacity=".75"/><circle cx="24" cy="18" r="3" opacity=".75"/><circle cx="12" cy="26" r="3" opacity=".5"/><circle cx="20" cy="26" r="3" opacity=".5"/></g></svg>';
  const sectionWarn = D => { const m = {}; for (const w of D.warnings || []) { const ps = [w.a, w.b, w.i, w.j, w.p, w.q].filter(x => typeof x === 'number'); const seen = new Set(); for (const i of ps) { const sec = D.performers[i] && D.performers[i].sec; if (sec != null && !seen.has(sec)) { seen.add(sec); m[sec] = (m[sec] || 0) + 1; } } } return m; };
  const dirtyNow = () => { const s = $$('status'); return !!(s && s.classList.contains('dirty')); };
  function ring(o) {   // o: {id, label, color, icon, cls, badge, aria}
    const b = el('button', 'mtring ' + (o.cls || ''), `<span class="rg" style="--c:${o.color || '#8fb3ff'}"><span class="av">${o.icon || ''}</span>${o.badge ? `<i class="bd">${o.badge}</i>` : ''}</span><small>${esc(o.label)}</small>`);
    b.type = 'button'; b.dataset.who = o.id; b.setAttribute('aria-label', o.aria || o.label); if (o.cls && /\bon\b/.test(o.cls)) b.setAttribute('aria-pressed', 'true');
    return b;
  }
  function trayItems(D) {
    const items = [], mid = myId(), warn = sectionWarn(D), dirty = dirtyNow();
    const mi = mid ? D.performers.findIndex(p => p.id === mid) : -1;
    if (mi >= 0) { const sec = D.sections[D.performers[mi].sec]; items.push({id: 'me', label: 'わたし', color: sec.color, icon: ic('inst-' + sec.instrument, 36) || esc(mid), aria: `わたし（${mid}）を選ぶ`, cls: 'me'}); }
    else items.push({id: 'me', label: 'わたし', color: '#8fb3ff', icon: ic('mascot-wave', 40) || '＋', aria: 'わたしの担当を選ぶ（一度だけ）', cls: 'me empty'});
    items.push({id: 'all', label: dirty ? '全体・未保存' : '全体', color: dirty ? '#ffb347' : '#e8e9ec', icon: ALLIC, aria: '全体を選ぶ', cls: dirty ? 'dirty' : ''});
    D.sections.forEach((s, si) => {
      const n = D.performers.filter(p => p.sec === si).length, w = warn[si] || 0;
      const st = hidden.has(si) ? ' hid' : solo.has(si) ? ' solo' : (solo.size ? ' dim' : '');
      items.push({id: 'sec:' + si, label: s.label, color: s.color, icon: ic('inst-' + s.instrument, 36) || esc(s.label.slice(0, 1)), badge: w ? String(w) : '', cls: (w ? 'warn' : '') + st, aria: `${s.label}（${n}人）を選ぶ${w ? `。注意 ${w}件` : ''}。長押しでソロ・非表示${solo.has(si) ? '。いまソロ' : hidden.has(si) ? '。いま非表示' : ''}`});
    });
    return items;
  }
  function selectedWho(D) {   // 画面で選んでいるものを、ストーリーの「だれ」に直す
    const ids = typeof sel !== 'undefined' ? [...sel] : [];
    if (!ids.length) return 'all';
    if (ids.length === 1) return D.performers[ids[0]].id;
    const secs = new Set(ids.map(i => D.performers[i].sec));
    if (secs.size === 1) { const si = [...secs][0]; if (ids.length === D.performers.filter(p => p.sec === si).length) return 'sec:' + si; }
    return 'all';
  }
  function paintTray() {
    const D = curD(); if (!mp() || viewer) return;
    if (!D) { tray.innerHTML = ''; traySig = ''; return; }
    const items = trayItems(D), who = selectedWho(D);
    const sig = JSON.stringify([items.map(i => [i.id, i.label, i.cls, i.badge, i.color]), who, myId()]);
    if (sig === traySig) return; traySig = sig;
    tray.innerHTML = '';
    for (const it of items) {
      const on = (it.id === who) || (it.id === 'me' && myId() && who === myId());
      const b = ring(Object.assign({}, it, {cls: (it.cls || '') + (on ? ' on' : '')}));
      tray.appendChild(b);
    }
  }
  // タップ = そのセクションを選ぶ／長押し = ソロ → 非表示 → もとに戻す
  function applyDim() {
    if (typeof dotEls === 'undefined' || typeof R === 'undefined' || !R) return;
    const D = R.data;
    D.performers.forEach((p, i) => {
      const e = dotEls[i]; if (!e) return;
      const h = hidden.has(p.sec) || (solo.size && !solo.has(p.sec));
      e.style.opacity = h ? (hidden.has(p.sec) ? '0' : '0.18') : ''; e.style.pointerEvents = h ? 'none' : '';
    });
  }
  function selectWho(id) {
    const D = curD(); if (!D) return;
    let ids = [];
    if (id === 'me') { const mid = myId(), i = mid ? D.performers.findIndex(p => p.id === mid) : -1; if (i < 0) { openMeSheet(); return; } ids = [i]; }
    else if (id.startsWith('sec:')) { const si = +id.slice(4); ids = D.performers.map((p, i) => p.sec === si ? i : -1).filter(i => i >= 0); }
    else ids = [];
    const cur = [...sel].sort().join(), nw = ids.slice().sort().join();
    sel = new Set(cur === nw && ids.length ? [] : ids);   // 同じものをもう一度タップ = 解除
    updateSel(); markCards(); drawCanvas(); traySig = ''; paintTray(); hap(6);
  }
  function cycleSolo(id) {
    if (!id.startsWith('sec:')) return;
    const si = +id.slice(4), D = curD();
    if (solo.has(si)) { solo.delete(si); hidden.add(si); toast(`${D.sections[si].label}を非表示にしました`, 'info'); }
    else if (hidden.has(si)) { hidden.delete(si); toast(`${D.sections[si].label}をもとに戻しました`, 'info'); }
    else { solo.clear(); solo.add(si); toast(`${D.sections[si].label}だけ表示（ソロ）。もう一度長押しで非表示`, 'info'); }
    traySig = ''; paintTray(); applyDim(); hap(14);
  }
  (function trayGestures() {
    let t = null, fired = false;
    tray.addEventListener('pointerdown', e => { const b = e.target.closest('.mtring'); if (!b) return; fired = false; const x = e.clientX, y = e.clientY; clearTimeout(t); t = setTimeout(() => { fired = true; cycleSolo(b.dataset.who); }, 520); b.__p = [x, y]; });
    tray.addEventListener('pointermove', e => { const b = e.target.closest('.mtring'); if (t && b && b.__p && Math.hypot(e.clientX - b.__p[0], e.clientY - b.__p[1]) > 10) { clearTimeout(t); t = null; } });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => tray.addEventListener(n, () => { clearTimeout(t); t = null; }));
    tray.addEventListener('click', e => { const b = e.target.closest('.mtring'); if (!b) return; if (fired) { fired = false; e.preventDefault(); return; } selectWho(b.dataset.who); });
    tray.addEventListener('contextmenu', e => e.preventDefault());
  })();

  // ============================================================ 下のタブバー
  const tabs = [['home', 'ホーム', 'home'], ['edit', '編集', 'edit'], ['story', 'ストーリー', 'play'], ['log', 'ログ', 'cal'], ['more', 'その他', 'more']];
  const tabbar = el('nav'); tabbar.id = 'mtabbar'; tabbar.setAttribute('aria-label', 'メインメニュー');
  tabs.forEach(([id, label, icon]) => {
    const b = el('button', 'mtt' + (id === 'story' ? ' mid' : ''), `<span class="ico">${svgI(icon)}</span><span class="lb">${label}</span><i class="dot" hidden></i>`);
    b.type = 'button'; b.dataset.tab = id; b.setAttribute('aria-label', label + (id === 'story' ? '（ストーリー再生）' : '')); tabbar.appendChild(b);
  });
  body.appendChild(tabbar);
  let tab = 'edit';
  function setTab(t) {
    tab = t; tabbar.querySelectorAll('.mtt').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    html.dataset.mtTab = t;
  }
  tabbar.addEventListener('click', e => {
    const b = e.target.closest('.mtt'); if (!b) return; const t = b.dataset.tab; hap(6);
    closeSheet(true);
    if (t === 'edit') { showHome(false); showLog(false); setTab('edit'); }
    else if (t === 'home') { showLog(false); showHome(true); setTab('home'); }
    else if (t === 'log') { showHome(false); showLog(true); setTab('log'); }
    else if (t === 'story') { openStory({}); }
    else if (t === 'more') { if (window.jkMenu) { if (jkMenu.isOpen) jkMenu.close(); else { buildMoreExtras(); jkMenu.open(); } } }
  });
  const dotOf = t => tabbar.querySelector(`[data-tab="${t}"] .dot`);
  function allEntriesSync() {   // トーク・リアクションから作ったログの記録（写真は別）
    const D = curD(), out = []; if (!D) return out;
    for (let k = 0; k < D.sets.length; k++) {
      const s = store.get(k), nm = store.setName(k);
      for (const x of T.th.list(s.th)) out.push({t: x.t, kind: 'msg', set: nm, k, w: x.w, role: x.role, text: x.text, i: x.i});
      for (const x of s.rx) out.push({t: x[2], kind: 'rx', set: nm, k, w: x[1], rx: x[0], m: x[3] || ''});
    }
    return out;
  }
  function paintDots() {
    if (!mp()) return;
    const es = allEntriesSync(), seenLog = +ls('jk_mt_seen_log') || 0, seenSt = +ls('jk_mt_seen_story') || 0, nm = myName();
    const nl = T.log.unread(es, seenLog, nm), ns = T.log.unread(es, seenSt, nm, ['rx']);
    const set = (t, on, n) => { const d = dotOf(t); if (!d) return; d.hidden = !on; d.textContent = on && n > 1 ? String(Math.min(9, n)) : ''; };
    set('log', nl > 0 && tab !== 'log', nl); set('story', ns > 0, ns); set('home', nl > 0 && tab !== 'home' && tab !== 'log', nl);
    tabbar.querySelector('[data-tab="log"]').setAttribute('aria-label', 'ログ' + (nl ? `（新着${nl}件）` : ''));
  }
  const paintAll = () => { traySig = ''; paintTray(); paintDots(); paintBadges(); if (homeOn) renderHome(); };

  // ============================================================ 「わたし」を決める（一度だけ。覚えておく）
  function openMeSheet() {
    const D = curD(); if (!D) { toast('ショーを開いてから選んでください', 'info'); return; }
    openSheet({title: 'わたしは だれ？', sub: '一度選ぶと、次から覚えています', build(b) {
      const role = el('div', 'seg', ['teacher', 'student'].map(r => `<button type="button" data-r="${r}" class="${me.role === r ? 'on' : ''}">${T.ROLES[r]}</button>`).join(''));
      b.appendChild(el('div', 'lbl', 'メッセージで使う立場')); b.appendChild(role);
      const nm = el('input'); nm.type = 'text'; nm.placeholder = '名前（空なら「' + T.ROLES[me.role] + '」）'; nm.maxLength = 10; nm.value = me.name || ''; nm.setAttribute('aria-label', '表示する名前');
      b.appendChild(nm);
      role.onclick = e => { const x = e.target.closest('[data-r]'); if (!x) return; me.role = x.dataset.r; saveMe(); role.querySelectorAll('button').forEach(z => z.classList.toggle('on', z === x)); nm.placeholder = '名前（空なら「' + T.ROLES[me.role] + '」）'; hap(5); paintDots(); };
      nm.onchange = () => { me.name = nm.value.trim(); saveMe(); paintDots(); };
      b.appendChild(el('div', 'lbl', 'わたしの担当（人を選ぶ）'));
      const g = el('div', 'meg');
      D.sections.forEach((s, si) => {
        const row = el('div', 'mer', `<div class="mh" style="--c:${s.color}">${ic('inst-' + s.instrument, 22)}<b>${esc(s.label)}</b></div>`);
        const wrapb = el('div', 'mb');
        D.performers.forEach(p => { if (p.sec !== si) return; const x = el('button', 'meb' + (myId() === p.id ? ' on' : ''), esc(p.id)); x.type = 'button'; x.style.setProperty('--c', s.color); x.onclick = () => { nm.onchange(); setMyId(p.id); closeSheet(); toast(`わたし = ${p.id}（${s.label}）に決めました`, 'ok'); hap(10); }; wrapb.appendChild(x); });
        row.appendChild(wrapb); g.appendChild(row);
      });
      b.appendChild(g);
      if (myId()) { const clr = el('button', 'ghostb', '選びなおす（解除）'); clr.type = 'button'; clr.onclick = () => { delete me.ids[showName()]; saveMe(); paintAll(); closeSheet(); }; b.appendChild(clr); }
    }});
  }

  // ============================================================ ホーム（丸いチップ・大きな ▶・今日のようす）
  const home = el('section'); home.id = 'mthome'; home.setAttribute('aria-label', 'ホーム'); body.appendChild(home);
  let homeOn = false;
  function showHome(on) { homeOn = !!on; home.classList.toggle('on', homeOn); if (homeOn) renderHome(); }
  function renderHome() {
    const D = curD();
    if (!D) { home.innerHTML = '<div class="empty">ショーを開くと、ここにストーリー再生や練習のようすが出ます。</div>'; return; }
    const es = allEntriesSync(), nS = D.sets.length, total = Math.round(D.total || 0);
    const who = [{id: 'me', label: 'わたし'}, {id: 'all', label: '全体'}].concat(D.sections.map((s, si) => ({id: 'sec:' + si, label: s.label})));
    const items = trayItems(D);
    home.innerHTML = `
      <div class="hh"><h2>${esc(D.name || '無題のショー')}</h2><small>${D.performers.length}人・${nS}セット・${total}カウント</small></div>
      <button type="button" class="hero" id="mth-play" aria-label="ストーリー再生をはじめる">
        <span class="pl">${svgI('play')}</span><span class="tx"><b>ストーリー再生</b><small>セットごとに、タップでめくって見られます</small></span></button>
      <div class="rings" id="mth-rings" role="list" aria-label="だれのストーリーを見る？"></div>
      <div class="grid2">
        <button type="button" id="mth-check">${svgI('cam')}<b>練習チェック</b><small>2分でパシャ</small></button>
        <button type="button" id="mth-log">${svgI('cal')}<b>練習ログ</b><small>きょうのまとめ</small></button>
        <button type="button" id="mth-share">${svgI('share')}<b>共有・部員用リンク</b><small>LINEで送る</small></button>
        <button type="button" id="mth-me">${svgI('user')}<b>${myId() ? 'わたし: ' + esc(myId()) : 'わたしを決める'}</b><small>${esc(myName())}</small></button>
      </div>
      <h3>みんなの反応</h3><div class="recent" id="mth-recent"></div>
      <div class="foot"><button type="button" id="mth-open" class="ghostb">はじめに（サンプル・かんたん作成）</button></div>`;
    const rings = $$('mth-rings');
    items.forEach(it => { const b = ring(it); b.setAttribute('role', 'listitem'); b.onclick = () => { if (it.id === 'me' && !myId()) { openMeSheet(); return; } openStory({who: it.id === 'me' ? myId() : it.id}); }; rings.appendChild(b); });
    const rec = $$('mth-recent'), last = es.filter(e => e.kind !== 'check').sort((a, b) => b.t - a.t).slice(0, 5);
    if (!last.length) rec.innerHTML = '<div class="none">まだありません。セットを長押しして、リアクションやメモを残してみましょう。</div>';
    last.forEach(e => { const r = el('button', 'rrow', `<span class="e">${e.kind === 'rx' ? (T.RX_BY[e.rx] || {}).e : '\u{1F4AC}'}</span><span class="t"><b>${esc(e.w)}</b>・セット${esc(e.set)}<small>${esc(e.kind === 'rx' ? (T.RX_BY[e.rx] || {}).l : e.text)}</small></span><time>${fmtAgo(e.t)}</time>`); r.type = 'button'; r.onclick = () => openThread(e.k); rec.appendChild(r); });
    $$('mth-play').onclick = () => openStory({});
    $$('mth-check').onclick = () => startCheck();
    $$('mth-log').onclick = () => { showHome(false); showLog(true); setTab('log'); };
    $$('mth-share').onclick = () => openShare({});
    $$('mth-me').onclick = () => openMeSheet();
    $$('mth-open').onclick = () => { showHome(false); setTab('edit'); const b = $$('homebtn'); if (b) b.click(); };
  }
  function fmtAgo(t) {
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'いま'; if (s < 3600) return Math.floor(s / 60) + '分前'; if (s < 86400) return Math.floor(s / 3600) + '時間前';
    const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`;
  }
  const fmtClock = t => { const d = new Date(t); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };

  // ============================================================ 2D の描画（ストーリー・まとめ動画で共用）
  const FR = (() => {
    const ext = F => {
      if (F.type === 'football') return {x0: -96, x1: 96, y0: 0, y1: F.bsl};
      if (F.type === 'gym') return {x0: -F.w / 2, x1: F.w / 2, y0: -F.d / 2, y1: F.d / 2};
      return {x0: -F.w / 2, x1: F.w / 2, y0: 0, y1: F.d};
    };
    function bounds(D) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const s of D.sets) for (const p of s.pos) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      if (!(x1 >= x0)) { const e = ext(D.field); return e; }
      const fb = D.field.type === 'football', m = fb ? 8 : 3, minW = fb ? 48 : 12, minH = fb ? 24 : 8;
      let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.max(minW, x1 - x0 + m * 2), h = Math.max(minH, y1 - y0 + m * 2);
      return {x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2};
    }
    function make(D) {
      const F = D.field, E = ext(F), fb = F.type === 'football', B = bounds(D);
      const me = {D, V: null, bg: null, w: 0, h: 0, dpr: 1};
      me.resize = (w, h, dpr) => {
        w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
        if (me.w === w && me.h === h && me.dpr === dpr) return; me.w = w; me.h = h; me.dpr = dpr;
        const bw = B.x1 - B.x0, bh = B.y1 - B.y0, sc = Math.min(w / bw, h / bh), cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2;
        me.V = {sc, vx0: cx - w / sc / 2, vy1: cy + h / sc / 2};
        const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
        const g = c.getContext('2d'); g.scale(dpr, dpr); paintBg(g, w, h); me.bg = c;
      };
      const sx = x => (x - me.V.vx0) * me.V.sc, sy = y => (me.V.vy1 - y) * me.V.sc;
      me.sx = sx; me.sy = sy;
      function paintBg(g, w, h) {
        g.fillStyle = '#161a22'; g.fillRect(0, 0, w, h);
        const fx0 = sx(E.x0), fx1 = sx(E.x1), fy0 = sy(E.y1), fy1 = sy(E.y0);
        const floor = fb ? '#2f7d36' : F.type === 'gym' ? '#a47c4c' : F.type === 'stage' ? '#5a4636' : '#6a6f7a';
        if (F.type === 'stage' && F.wing) { g.fillStyle = '#2a2420'; g.fillRect(sx(E.x0 - F.wing), fy0, sx(E.x1 + F.wing) - sx(E.x0 - F.wing), fy1 - fy0); }
        g.fillStyle = floor; g.fillRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
        g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.28)'; g.beginPath();
        const step = fb ? 8 : 5;
        for (let x = Math.ceil(E.x0 / step) * step; x <= E.x1 + 1e-6; x += step) { g.moveTo(sx(x), fy0); g.lineTo(sx(x), fy1); }
        for (let y = Math.ceil(E.y0 / step) * step; y <= E.y1 + 1e-6; y += step) { g.moveTo(fx0, sy(y)); g.lineTo(fx1, sy(y)); }
        g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.strokeRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
        g.beginPath(); g.moveTo(sx(0), fy0); g.lineTo(sx(0), fy1); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '600 11px system-ui,"Noto Sans JP",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        if (fb) for (let x = -80; x <= 80; x += 16) g.fillText(String(50 - Math.abs(x) * 5 / 8), sx(x), sy(Math.min(E.y1, F.bsl) * 0.22));
        else for (let x = Math.ceil(E.x0 / 5) * 5; x <= E.x1; x += 5) g.fillText(String(Math.abs(x)), sx(x), fy1 - 9);
        g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '700 12px system-ui,"Noto Sans JP",sans-serif'; g.fillText('▼ 客席', sx(0), Math.min(h - 8, fy1 + 12));
      }
      // 描く。o: {who: {kind,i,si}, k: 今のセット, trails}
      me.draw = (g, t, o) => {
        o = o || {};
        if (!me.V) return;
        g.clearRect(0, 0, me.w, me.h); g.drawImage(me.bg, 0, 0, me.w, me.h);
        const who = o.who || {kind: 'all'}, r0 = Math.max(4.5, Math.min(11, (fb ? 0.55 : 0.4) * me.V.sc)), hs = o.hidden || null, so = o.solo || null;
        const k = Math.max(0, Math.min(D.sets.length - 1, o.k == null ? jkSetAt(D, t) : o.k));
        // 動いてきた道すじ（選んだ人／セクション）
        if (k > 0 && D.sets[k].counts > 0 && who.kind !== 'all') {
          g.lineWidth = 2; g.setLineDash([5, 4]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.beginPath();
          D.performers.forEach((p, i) => { if (who.kind === 'one' ? i !== who.i : p.sec !== who.si) return; const a = D.sets[k - 1].pos[i], b = D.sets[k].pos[i]; g.moveTo(sx(a[0]), sy(a[1])); g.lineTo(sx(b[0]), sy(b[1])); });
          g.stroke(); g.setLineDash([]);
        }
        const dim = who.kind === 'all' ? null : (p, i) => (who.kind === 'one' ? i !== who.i : p.sec !== who.si);
        let hi = null;
        D.performers.forEach((p, i) => {
          if (hs && hs.has(p.sec)) return;
          const st = jkState(D, i, t), x = sx(st.p[0]), y = sy(st.p[1]);
          const off = (dim && dim(p, i)) || (so && so.size && !so.has(p.sec));
          g.globalAlpha = off ? 0.2 : 1; g.fillStyle = D.sections[p.sec].color; g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = 1.2;
          g.beginPath(); g.arc(x, y, off ? r0 * 0.8 : r0, 0, 6.2832); g.fill(); g.stroke();
          if (who.kind === 'one' && i === who.i) hi = {x, y, id: p.id};
        });
        g.globalAlpha = 1;
        if (hi) {   // 選んだ人: 二重の輪と名前
          const pulse = o.pulse == null ? 0 : o.pulse;
          g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(hi.x, hi.y, r0 * 1.9 + pulse * 3, 0, 6.2832); g.stroke();
          g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(hi.x, hi.y, r0 * 2.8 + pulse * 6, 0, 6.2832); g.stroke();
          g.font = '800 13px system-ui,"Noto Sans JP",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(hi.id, hi.x, hi.y - r0 * 2.2); g.fillStyle = '#fff'; g.fillText(hi.id, hi.x, hi.y - r0 * 2.2);
          // 着く場所（セットの終わりの位置）を白抜きで
          const e = D.sets[k].pos[who.i]; g.setLineDash([3, 3]); g.lineWidth = 2; g.strokeStyle = '#ffd23f'; g.beginPath(); g.arc(sx(e[0]), sy(e[1]), r0 * 1.2, 0, 6.2832); g.stroke(); g.setLineDash([]);
        }
      };
      return me;
    }
    return {make, bounds, ext};
  })();

  // ============================================================ ストーリー再生
  const st = el('div'); st.id = 'mtstory'; st.setAttribute('role', 'dialog'); st.setAttribute('aria-modal', 'true'); st.setAttribute('aria-label', 'ストーリー再生'); st.hidden = true;
  st.innerHTML = `
    <div class="st-prog" id="mts-prog" aria-hidden="true"></div>
    <div class="st-head">
      <button type="button" class="st-who" id="mts-who" aria-label="見る人を変える"></button>
      <div class="st-sp"></div>
      <button type="button" class="st-b" id="mts-3d" aria-label="3Dにする" aria-pressed="false">${svgI('cube')}</button>
      <button type="button" class="st-b" id="mts-share" aria-label="共有">${svgI('share')}</button>
      <button type="button" class="st-b" id="mts-close" aria-label="閉じる">${svgI('close')}</button>
    </div>
    <div class="st-stage" id="mts-stage"><canvas id="mts-cv" aria-label="ドリルの動き"></canvas><iframe id="mts-3dfr" title="3Dのようす" hidden></iframe><div class="st-pause" id="mts-pause" aria-hidden="true">${svgI('play')}<span>一時停止</span></div><div class="st-time" id="mts-time"></div></div>
    <div class="st-info" id="mts-info"></div>
    <div class="st-rx" id="mts-rx"></div>
    <div class="st-hint" id="mts-hint" hidden>右をタップ＝次　左をタップ＝前<br>長押し＝一時停止　左右にスワイプ＝見る人を変える　下にスワイプ＝閉じる</div>`;
  body.appendChild(st);
  const SV = {on: false, D: null, S: null, whos: [], segs: [], r: null, raf: 0, last: 0, mode: '2d', blob: '', lastPost: 0, ctx: null, dpr: 1, pulse: 0, lastWho: -1, lastI: -1, lastFill: [], dismissed: false, drag: null};
  const cv = $$('mts-cv'), stage = $$('mts-stage');

  function openStory(o) {
    o = o || {};
    const D = curD(); if (!D) { toast('ショーを開いてから、ストーリー再生を使えます', 'info'); return; }
    if (typeof stopPlay === 'function' && !viewer) { try { stopPlay(); } catch (e) { /* なし */ } }
    closeSheet(true);
    SV.D = D; SV.segs = T.story.segments(D); SV.whos = T.story.whos(D);
    let wi = 0;
    if (o.who != null) wi = T.story.whoIndex(SV.whos, o.who); else if (!viewer) wi = T.story.whoIndex(SV.whos, selectedWho(D));
    let si = 0;
    if (o.set != null) { const j = SV.segs.findIndex(s => String(s.name) === String(o.set)); si = j < 0 ? 0 : j; } else if (!viewer && typeof curSet !== 'undefined') si = Math.min(curSet, SV.segs.length - 1);
    SV.S = T.story.create({segs: SV.segs, nWho: SV.whos.length, who: wi, i: si});
    SV.r = FR.make(D); SV.mode = '2d'; SV.last = 0; SV.lastWho = -1; SV.lastI = -1; SV.lastFill = [];
    st.hidden = false; st.classList.remove('out', 'hide'); st.style.transform = ''; st.style.opacity = ''; html.dataset.mtStory = '1';
    $$('mts-3dfr').hidden = true; cv.hidden = false; $$('mts-3d').setAttribute('aria-pressed', 'false');
    $$('mts-3d').hidden = !(window.JK_LOCAL && typeof JK_LOCAL.previewHtml === 'function');
    buildProg(); paintStoryAll(); ls('jk_mt_seen_story', String(Date.now())); paintDots();
    SV.on = true; hap(8);
    if (!ls('jk_mt_story_hint')) { const h = $$('mts-hint'); h.hidden = false; ls('jk_mt_story_hint', '1'); setTimeout(() => { h.hidden = true; }, 4200); }
    requestAnimationFrame(() => { sizeStage(); cancelAnimationFrame(SV.raf); SV.raf = requestAnimationFrame(loop); });
    try { st.focus({preventScroll: true}); } catch (e) { /* なし */ }
  }
  function closeStory(opts) {
    if (!SV.on) return; SV.on = false; cancelAnimationFrame(SV.raf);
    const done = () => { st.hidden = true; st.classList.remove('out'); st.style.transform = ''; st.style.opacity = ''; delete html.dataset.mtStory; const fr = $$('mts-3dfr'); fr.hidden = true; fr.removeAttribute('src'); if (SV.blob) { URL.revokeObjectURL(SV.blob); SV.blob = ''; } };
    if (reduced() || (opts && opts.now)) done(); else { st.classList.add('out'); setTimeout(done, 220); }
    hap(6);
    if (viewer && !(opts && opts.quiet)) setTimeout(endCard, 260);
    else if (!viewer && typeof selectSet === 'function' && SV.S && SV.segs[SV.S.i] && SV.S.i !== curSet && SV.D === curD()) { try { selectSet(Math.min(SV.S.i, M.sets.length - 1)); } catch (e) { /* なし */ } }
  }
  function endCard() {
    openSheet({title: 'ストーリーを見終わりました', sub: viewer && viewer.D ? viewer.D.name : '', build(b) {
      const mk = (ico, label, sub, fn) => { const x = el('button', 'srow', `${svgI(ico)}<span class="tx">${esc(label)}<small>${esc(sub)}</small></span>`); x.type = 'button'; x.onclick = () => { closeSheet(true); fn(); }; b.appendChild(x); };
      mk('play', 'もう一度見る', '最初のセットから', () => openStory({who: viewer && viewer.who, set: undefined}));
      mk('note', '個人ドリルブックを見る', '位置・歩数の一覧', () => { if (window.jkPw && jkPw.openViewer) jkPw.openViewer({who: viewer && viewer.who, source: viewer && viewer.source}); });
      mk('edit', 'エディタで開く', 'この端末で編集する', () => { if (typeof loadLocal === 'function' && viewer && viewer.source) { const nm = (viewer.D.name || '共有されたショー') + '.jk'; viewer = null; loadLocal(viewer0Source, nm, null); } });
    }});
  }
  let viewer0Source = '';
  function sizeStage() {
    const r = stage.getBoundingClientRect(); if (!r.width) return;
    SV.dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * SV.dpr); cv.height = Math.round(r.height * SV.dpr); cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    SV.ctx = cv.getContext('2d'); SV.ctx.setTransform(SV.dpr, 0, 0, SV.dpr, 0, 0);
    SV.r.w = 0; SV.r.resize(r.width, r.height, SV.dpr); SV.cw = r.width; SV.ch = r.height;
  }
  addEventListener('resize', () => { if (SV.on) sizeStage(); });
  function buildProg() {
    const p = $$('mts-prog'); p.innerHTML = '';
    SV.segs.forEach((s, i) => { const b = el('div', 'seg' + (s.sub ? ' sub' : ''), '<i></i>'); b.dataset.i = i; p.appendChild(b); });
    p.style.setProperty('--n', SV.segs.length);
  }
  function paintProg() {
    const S = SV.S, kids = $$('mts-prog').children;
    for (let j = 0; j < kids.length; j++) { const f = Math.round(S.fill(j) * 1000) / 1000; if (SV.lastFill[j] !== f) { SV.lastFill[j] = f; kids[j].firstChild.style.transform = `scaleX(${f})`; } kids[j].classList.toggle('cur', j === S.i); }
  }
  const whoObj = () => SV.whos[SV.S.who];
  function whoAvatar(w) {
    if (w.kind === 'all') return ALLIC;
    return ic('inst-' + (w.instrument || 'none'), 30);
  }
  function paintStoryAll() {
    const w = whoObj(), D = SV.D, S = SV.S, seg = SV.segs[S.i];
    const wb = $$('mts-who'); wb.innerHTML = `<span class="rg" style="--c:${w.color || '#e8e9ec'}"><span class="av">${whoAvatar(w)}</span></span><span class="tx"><b>${esc(w.kind === 'one' ? (D.sections[w.si].label + ' ' + w.label) : w.label)}</b><small>${w.kind === 'all' ? '全体' : w.kind === 'sec' ? D.performers.filter(p => p.sec === w.si).length + '人' : 'ひとり'}・${S.who + 1}/${SV.whos.length}</small></span><span class="ch">${svgI('chevR')}</span>`;
    wb.setAttribute('aria-label', `いま ${w.label} を表示。見る人を変える`);
    paintInfo(); paintRx(); sizeStage(); paintProg();
    SV.lastWho = S.who; SV.lastI = S.i;
    warmNext();
    if (SV.mode === '3d') post3d(true);
  }
  function stripTags(h) { return String(h || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); }
  function paintInfo() {
    const S = SV.S, seg = SV.segs[S.i], D = SV.D, w = whoObj(), soc = store.get(seg.k), box = $$('mts-info');
    const sub = seg.k === 0 ? (seg.hold ? `開始の形・${seg.hold}カウント` : '開始の形') : `${seg.counts}カウントで移動${seg.hold ? `＋${seg.hold}ホールド` : ''}`;
    let h = `<div class="ti"><b>セット ${esc(seg.name)}</b><small>${seg.k + 1} / ${SV.segs.length}・${esc(sub)}</small></div>`;
    if (w.kind === 'one') {
      const d = D.dots[w.i] && D.dots[w.i][seg.k], mv = (JKReports.memberRows ? (JKReports.memberRows(D, w.i)[seg.k] || {}).mv : '') || '';
      if (d) h += `<div class="pos"><div class="pr"><span class="k">横</span><span>${esc(d.h)}</span></div><div class="pr"><span class="k">縦</span><span>${esc(d.v)}</span></div><div class="pr"><span class="k">5mまで</span><span class="stp">${esc(d.step)}</span></div><div class="pr"><span class="k">向き</span><span>${esc(String(d.face).replace(/（自動）/, ''))}</span></div>${mv && seg.k ? `<div class="pr mv"><span class="k">動き</span><span>${esc(stripTags(mv))}</span></div>` : ''}</div>`;
    } else if (w.kind === 'sec' && seg.k > 0) {
      const ids = D.performers.map((p, i) => p.sec === w.si ? i : -1).filter(i => i >= 0), fb = D.field.type === 'football', stp = fb ? 1 : (D.field.stride_m || 0.625);
      const avg = ids.reduce((a, i) => a + Math.hypot(D.sets[seg.k].pos[i][0] - D.sets[seg.k - 1].pos[i][0], D.sets[seg.k].pos[i][1] - D.sets[seg.k - 1].pos[i][1]), 0) / Math.max(1, ids.length) / stp;
      h += `<div class="pos"><div class="pr"><span class="k">${ids.length}人</span><span>このセットの動き（平均） ${Math.round(avg * 10) / 10}歩</span></div></div>`;
    }
    if (soc.n) h += `<div class="cap">${esc(soc.n)}</div>`;
    const last = T.th.list(soc.th).slice(-1)[0];
    if (last) h += `<button type="button" class="chat" id="mts-chat"><span class="e">\u{1F4AC}</span><span class="t"><b>${esc(last.w)}</b> ${esc(last.text)}</span><i>${soc.th.length}</i></button>`;
    box.innerHTML = h;
    const c = $$('mts-chat'); if (c) c.onclick = () => openThread(seg.k, {fromStory: true});
  }
  function paintRx() {
    const seg = SV.segs[SV.S.i], soc = store.get(seg.k), w = whoObj(), mem = w.kind === 'one' ? w.label : '', box = $$('mts-rx');
    const mine = x => T.rx.has(soc.rx, x.id, myName(), mem);
    box.innerHTML = T.REACTIONS.map(x => { const n = soc.rx.filter(r => r[0] === x.id).length; return `<button type="button" class="rxb${mine(x) ? ' on' : ''}" data-k="${x.id}" aria-label="${x.l}${n ? '（' + n + '）' : ''}" aria-pressed="${mine(x)}"><span class="e">${x.e}</span>${n ? `<i>${n}</i>` : ''}</button>`; }).join('') +
      `<button type="button" class="rxb talk" id="mts-talk" aria-label="メモ・トークを開く">${svgI('memo')}${soc.th.length ? `<i>${soc.th.length}</i>` : ''}</button>`;
  }
  $$('mts-rx').addEventListener('click', e => {
    const b = e.target.closest('.rxb'); if (!b) return; const seg = SV.segs[SV.S.i], w = whoObj();
    if (b.id === 'mts-talk') { openThread(seg.k, {fromStory: true}); return; }
    const on = store.react(seg.k, b.dataset.k, w.kind === 'one' ? w.label : '');
    if (on) flyEmoji(b, T.RX_BY[b.dataset.k].e); hap(on ? 12 : 5); paintRx(); paintInfo();
  });
  function flyEmoji(from, emoji) {
    if (reduced()) return; const r = from.getBoundingClientRect(), f = el('div', 'flyrx', emoji);
    f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = r.top + 'px'; document.body.appendChild(f); setTimeout(() => f.remove(), 1100);
  }
  $$('mts-who').onclick = () => openWhoSheet();
  $$('mts-close').onclick = () => closeStory();
  $$('mts-share').onclick = () => { const seg = SV.segs[SV.S.i], w = whoObj(); openShare({set: String(seg.name), who: w.kind === 'one' ? w.label : '', from: 'story'}); };
  $$('mts-3d').onclick = () => toggle3d();
  function openWhoSheet() {
    SV.S.hold(true);
    openSheet({title: '見る人を変える', sub: '左右にスワイプでも切り替わります', onClose: () => { if (SV.on) SV.S.hold(false); }, build(b) {
      const g = el('div', 'whog');
      SV.whos.forEach((w, i) => {
        if (w.kind === 'one' && w.si !== (SV.whos[SV.S.who].kind === 'all' ? w.si : (SV.whos[SV.S.who].si != null ? SV.whos[SV.S.who].si : w.si))) return;
        const x = el('button', 'whb' + (i === SV.S.who ? ' on' : ''), `<span class="rg" style="--c:${w.color || '#e8e9ec'}"><span class="av">${whoAvatar(w)}</span></span><small>${esc(w.label)}</small>`);
        x.type = 'button'; x.onclick = () => { closeSheet(); SV.S.setWho(i); paintStoryAll(); hap(8); }; g.appendChild(x);
      });
      b.appendChild(g);
      const me2 = myId(); if (me2) { const x = el('button', 'srow', `${svgI('user')}<span class="tx">わたし（${esc(me2)}）の見え方<small>自分のドリルブックと同じ位置・歩数</small></span>`); x.type = 'button'; x.onclick = () => { closeSheet(); SV.S.setWho(T.story.whoIndex(SV.whos, me2)); paintStoryAll(); }; b.appendChild(x); }
    }});
  }
  // 次のセットの位置を先に計算しておく（めくった瞬間にコマ落ちしない）
  const warmCache = new Map();
  function warmNext() { const S = SV.S, D = SV.D, n = S.i + 1; if (n >= SV.segs.length) return; const key = D.name + ':' + n; if (warmCache.has(key)) return; const sg = SV.segs[n]; try { for (let i = 0; i < Math.min(D.performers.length, 400); i++) jkState(D, i, sg.t0); warmCache.set(key, 1); } catch (e) { /* なし */ } }
  // 時間を進めて描く（1コマごと）
  function loop(ts) {
    if (!SV.on) return;
    const S = SV.S; if (!SV.last) SV.last = ts;
    const dt = Math.min(0.1, (ts - SV.last) / 1000); SV.last = ts;
    const e = S.tick(dt);
    if (e) { if (S.who !== SV.lastWho || S.i !== SV.lastI) { paintStoryAll(); hap(4); } }
    paintProg();
    const seg = SV.segs[S.i];
    if (SV.mode === '2d' && SV.ctx) {
      const w = whoObj(), t = S.time(); SV.pulse = (Math.sin(ts / 260) + 1) / 2;
      SV.r.draw(SV.ctx, t, {who: w, k: seg.k, pulse: SV.pulse, hidden: hidden.size && !viewer ? hidden : null, solo: solo.size && !viewer ? solo : null});
    } else if (SV.mode === '3d') post3d(false);
    const tt = $$('mts-time'), cnt = Math.min(seg.counts, Math.round(S.p * (seg.counts + seg.hold) * 10) / 10);
    const txt = seg.k === 0 ? (seg.hold ? `${Math.min(seg.hold, Math.round(S.p * seg.hold))}/${seg.hold}` : '') : (S.p * (seg.counts + seg.hold) <= seg.counts ? `${Math.max(0, Math.min(seg.counts, Math.ceil(cnt)))} / ${seg.counts}` : 'ホールド');
    if (tt.textContent !== txt) tt.textContent = txt;
    SV.raf = requestAnimationFrame(loop);
  }
  // ---- 3D（プレビューページを枠の中に入れて、時刻だけ送る）----
  function toggle3d() {
    const fr = $$('mts-3dfr'), b = $$('mts-3d');
    if (SV.mode === '2d') {
      if (!(window.JK_LOCAL && JK_LOCAL.previewHtml)) { toast('この環境では3Dを使えません', 'info'); return; }
      if (!SV.blob && JK_LOCAL.previewReady && !(JK_LOCAL.previewIsReady && JK_LOCAL.previewIsReady())) { JK_LOCAL.previewReady().then(toggle3d, () => toast('3Dを準備できませんでした', 'err')); return; }   // ひな形は初めて使うときに読む
      try {
        if (!SV.blob) SV.blob = URL.createObjectURL(new Blob([JK_LOCAL.previewHtml(SV.D, SV.D.name)], {type: 'text/html'}));
      } catch (e) { toast('3Dを準備できませんでした', 'err'); return; }
      SV.mode = '3d'; cv.hidden = true; fr.hidden = false; fr.src = SV.blob + '#view=3d&embed=1' + (whoObj().kind === 'one' ? '&zoom=' + encodeURIComponent(whoObj().label) : '');
      b.setAttribute('aria-pressed', 'true'); b.innerHTML = svgI('flat'); b.setAttribute('aria-label', '2Dにする'); post3d(true);
    } else {
      SV.mode = '2d'; fr.hidden = true; fr.removeAttribute('src'); cv.hidden = false; b.setAttribute('aria-pressed', 'false'); b.innerHTML = svgI('cube'); b.setAttribute('aria-label', '3Dにする'); sizeStage();
    }
    hap(8);
  }
  function post3d(force) {
    const now = performance.now(); if (!force && now - SV.lastPost < 50) return; SV.lastPost = now;
    const fr = $$('mts-3dfr'); if (fr.hidden || !fr.contentWindow) return;
    try { fr.contentWindow.postMessage({jk: 'seek', t: SV.S.time()}, '*'); } catch (e) { /* なし */ }
  }
  // ---- 指の操作: タップ・長押し・スワイプ ----
  (function storyGestures() {
    let g = null;
    const free = e => e.target.closest('button,input,textarea,a,.st-info .chat');
    st.addEventListener('pointerdown', e => {
      if (!SV.on || free(e) || (e.pointerType === 'mouse' && e.button)) return;
      if (g) return;
      g = {id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), held: false, moved: false, timer: 0};
      g.timer = setTimeout(() => { if (!g || g.moved) return; g.held = true; SV.S.hold(true); st.classList.add('hide'); $$('mts-pause').classList.add('on'); hap(10); }, 260);
      try { st.setPointerCapture(e.pointerId); } catch (x) { /* なし */ }
    });
    st.addEventListener('pointermove', e => {
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
      if (!g.moved && Math.hypot(dx, dy) > 12) { g.moved = true; clearTimeout(g.timer); if (!g.held) SV.S.hold(true); }
      if (g.moved && !reduced()) {
        if (dy > 0 && Math.abs(dy) > Math.abs(dx)) { st.style.transform = `translateY(${dy * 0.9}px) scale(${1 - Math.min(0.12, dy / 2400)})`; st.style.opacity = String(1 - Math.min(0.5, dy / 700)); }
      }
    });
    const end = e => {
      if (!g || e.pointerId !== g.id) return; const x = g; g = null; clearTimeout(x.timer);
      const dx = e.clientX - x.x0, dy = e.clientY - x.y0, dt = performance.now() - x.t0, W = st.clientWidth || innerWidth;
      st.style.transition = ''; 
      SV.S.hold(false); st.classList.remove('hide'); $$('mts-pause').classList.remove('on');
      let name = T.story.classify({dx, dy, dt: x.held ? 999 : dt, x: x.x0 / W});
      if (x.held && name === 'hold') name = null;   // 長押しを離しただけ = 再開するだけ
      if (e.type === 'pointercancel') name = null;
      if (name === 'swipeDown') { closeStory(); return; }
      st.style.transform = ''; st.style.opacity = '';
      if (!name) return;
      const ev = SV.S.apply(name);
      if (ev.ev === 'close') { closeStory(); return; }
      if (ev.ev === 'none' || ev.ev === 'pause') return;
      if (ev.ev === 'thread') { openThread(SV.segs[SV.S.i].k, {fromStory: true}); return; }
      paintStoryAll(); hap(name.startsWith('swipe') ? 10 : 5);
      if (name.startsWith('swipe')) { st.classList.add('flip'); setTimeout(() => st.classList.remove('flip'), 260); }
    };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    st.addEventListener('keydown', e => {
      if (!SV.on) return;
      if (e.key === 'ArrowRight') { SV.S.apply('tapRight'); paintStoryAll(); } else if (e.key === 'ArrowLeft') { SV.S.apply('tapLeft'); paintStoryAll(); }
      else if (e.key === ' ') { e.preventDefault(); SV.S.paused = !SV.S.paused; $$('mts-pause').classList.toggle('on', SV.S.paused); }
      else if (e.key === 'Escape') closeStory();
    });
    st.tabIndex = -1;
    st.addEventListener('contextmenu', e => e.preventDefault());
  })();
  // 画面が隠れたら止める
  document.addEventListener('visibilitychange', () => { if (SV.on && document.hidden) { SV.S.paused = true; $$('mts-pause').classList.add('on'); } else if (SV.on && SV.S.paused) { SV.S.paused = false; $$('mts-pause').classList.remove('on'); SV.last = 0; } });

  // ============================================================ 長押し: クイック操作 + リアクション（LINE 風）
  const pop = el('div'); pop.id = 'mtpop'; pop.setAttribute('role', 'menu'); pop.hidden = true; body.appendChild(pop);
  let popCtx = null;
  const QICON = {copy: 'copy', trash: 'trash', grid: 'grid', face: 'face', memo: 'memo', copy2: 'copy2', swap: 'swap', cut: 'cut'};
  function closePop() { pop.hidden = true; pop.classList.remove('on'); popCtx = null; }
  function openPop(kind, c) {
    const D = curD(); if (!D) return;
    popCtx = Object.assign({kind}, c); const set = kind === 'set' ? c.k : curSet, mem = kind === 'one' ? (c.id || '') : '';
    const soc = store.get(set), q = T.QUICK[kind];
    const title = kind === 'set' ? `セット ${esc(store.setName(set))}` : `${esc(c.label || '選んだ人')}`;
    pop.innerHTML = `<div class="pt">${title}</div>
      <div class="rx" role="group" aria-label="リアクション">${T.REACTIONS.map(x => `<button type="button" role="menuitem" class="${T.rx.has(soc.rx, x.id, myName(), mem) ? 'on' : ''}" data-rx="${x.id}" aria-label="${x.l}"><span class="e">${x.e}</span><small>${x.l}</small></button>`).join('')}</div>
      <div class="qa" role="group" aria-label="クイック操作">${q.map(([id, label, icon]) => `<button type="button" role="menuitem" data-qa="${id}" aria-label="${label}">${svgI(QICON[icon] || icon)}<small>${label}</small></button>`).join('')}</div>
      <button type="button" class="more" data-qa="menu">くわしいメニュー…</button>`;
    pop.hidden = false;
    const W = innerWidth, pw = Math.min(W - 16, 340); pop.style.width = pw + 'px';
    const ph = pop.offsetHeight, x = Math.max(8, Math.min(W - pw - 8, c.x - pw / 2));
    let y = c.y - ph - 26; const top = (parseFloat(getComputedStyle(html).getPropertyValue('--sat')) || 0) + 8;
    const below = y < top + 40; if (below) y = Math.min(innerHeight - ph - 8, c.y + 30);
    pop.style.left = x + 'px'; pop.style.top = Math.max(top, y) + 'px'; pop.style.setProperty('--ax', Math.max(18, Math.min(pw - 18, c.x - x)) + 'px'); pop.classList.toggle('below', below);
    pop.classList.add('on'); hap(14);
  }
  pop.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !popCtx) return; const c = popCtx;
    if (b.dataset.rx) {
      const set = c.kind === 'set' ? c.k : curSet, on = store.react(set, b.dataset.rx, c.kind === 'one' ? c.id : '');
      if (on) flyEmoji(b, T.RX_BY[b.dataset.rx].e); hap(on ? 12 : 5); b.classList.toggle('on', on); setTimeout(closePop, reduced() ? 0 : 380); return;
    }
    const a = b.dataset.qa; closePop(); hap(8);
    const run = id => { if (window.scRun) scRun(id); };
    if (a === 'memo') openThread(c.kind === 'set' ? c.k : curSet, {member: c.kind === 'one' ? c.id : ''});
    else if (a === 'arr' || a === 'face') { const ev = {clientX: c.x, clientY: c.y, preventDefault() { /* なし */ }}; openCtx(ev, {type: 'sel'}); ctxView = a; renderCtx(); }
    else if (a === 'menu') { if (c.kind === 'set') { if (window.scSetCtx) window.scSetCtx(c.x, c.y, c.k, 0); } else openCtx({clientX: c.x, clientY: c.y}, {type: 'sel'}); }
    else run(a);
  });
  document.addEventListener('pointerdown', e => { if (!pop.hidden && !e.target.closest('#mtpop')) { closePop(); e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { closePop(); e.stopPropagation(); } }, true);
  document.addEventListener('contextmenu', e => {
    if (!mp() || viewer) return;
    const t = e.target; if (!t || !t.closest) return;
    const blk = t.closest('#tltrack .tlb'), dot = t.closest('#svg [data-i]');
    if (blk && !t.closest('.mtbdg')) {
      e.preventDefault(); e.stopImmediatePropagation();
      const k = +blk.dataset.k;
      if (!setSel.has(k)) { setSel.clear(); setSel.add(k); setAnchor = k; }
      sel = new Set(); tlFocus = true; if (k !== curSet) selectSet(k); else renderTimeline(); updateSel();
      openPop('set', {x: e.clientX, y: e.clientY, k, label: 'セット ' + store.setName(k)});
    } else if (dot && typeof tool !== 'undefined' && tool === 'select' && R) {
      e.preventDefault(); e.stopImmediatePropagation();
      const i = +dot.dataset.i; if (!sel.has(i)) { sel = new Set([i]); updateSel(); drawCanvas(); }
      const ids = [...sel], D = R.data, lab = ids.length === 1 ? D.performers[ids[0]].id : `${ids.length}人`;
      openPop('one', {x: e.clientX, y: e.clientY, id: ids.length === 1 ? D.performers[ids[0]].id : '', label: lab});
    }
  }, true);

  // ============================================================ タイムラインのバッジ・ダブルタップで ✅
  function paintBadges() {
    if (!mp() || typeof M === 'undefined' || !M) return;
    const track = $$('tltrack'); if (!track) return;
    track.querySelectorAll('.mtbdg').forEach(b => b.remove());
    track.querySelectorAll('.tlb[data-k]').forEach(blk => {
      const k = +blk.dataset.k, soc = store.get(k), n = soc.rx.length, m = soc.th.length; if (!n && !m) return;
      const seen = []; for (const x of soc.rx) { if (!seen.includes(x[0])) seen.push(x[0]); }
      const em = seen.slice(0, 3).map(id => T.RX_BY[id].e).join('');
      const b = el('button', 'mtbdg', `${em ? `<span class="e">${em}</span>${n > 1 || seen.length > 1 ? `<i>${n}</i>` : ''}` : ''}${m ? `<span class="m">\u{1F4AC}${m}</span>` : ''}`);
      b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-label', `セット${store.setName(k)}の反応${n}件・メモ${m}件。開く`);
      blk.appendChild(b);
    });
  }
  $$('tltrack').addEventListener('click', e => { const b = e.target.closest('.mtbdg'); if (!b || !mp()) return; e.stopPropagation(); e.preventDefault(); openThread(+b.dataset.k); hap(6); }, true);
  $$('tltrack').addEventListener('dblclick', e => { if (mp() && e.target.closest('.tlb') && !e.target.closest('.edge')) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  (function dblTap() {
    let down = null, last = null;
    const tl = $$('tltrack');
    tl.addEventListener('pointerdown', e => { down = {x: e.clientX, y: e.clientY, t: performance.now(), k: (e.target.closest('.tlb') || {dataset: {}}).dataset.k, edge: !!e.target.closest('.edge,.mtbdg')}; }, true);
    tl.addEventListener('pointerup', e => {
      if (!mp() || viewer || !down || e.pointerType === 'mouse') return;
      const d = down; down = null; if (d.k == null || d.edge || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || performance.now() - d.t > 400) { last = null; return; }
      const now = performance.now();
      if (last && last.k === d.k && now - last.t < 360) {
        last = null; const k = +d.k;
        const on = store.react(k, 'done', '');
        const blk = tl.querySelector(`.tlb[data-k="${k}"]`), r = (blk || tl).getBoundingClientRect();
        const m = el('div', 'popmark', on ? '✅' : '↩'); m.style.left = (r.left + r.width / 2) + 'px'; m.style.top = (r.top + r.height / 2) + 'px'; document.body.appendChild(m); setTimeout(() => m.remove(), 900);
        hap(on ? [10, 40, 14] : 6); toast(on ? `セット ${store.setName(k)} を ✅ できた にしました` : `セット ${store.setName(k)} の ✅ を外しました`, on ? 'ok' : 'info');
      } else last = {k: d.k, t: now};
    }, true);
  })();

  // ============================================================ セットごとのトーク（チャット風）
  let threadK = null, threadOpts = {};
  function openThread(k, o) {
    const D = curD(); if (!D || !D.sets[k]) return;
    threadK = k; threadOpts = o || {};
    openSheet({title: `セット ${store.setName(k)} のトーク`, sub: '', cls: 'thread', onClose: () => { if (threadOpts.fromStory && SV.on) { SV.S.hold(false); paintInfo(); paintRx(); } }, build(b) {
      b.innerHTML = `<div class="th-rx" id="mtth-rx"></div><div class="th-who" id="mtth-who"></div><div class="th-list" id="mtth-list" role="log" aria-live="polite"></div>
        <div class="th-in"><button type="button" class="cam" id="mtth-cam" aria-label="練習チェック（写真を撮る）">${svgI('cam')}</button><input type="text" id="mtth-in" maxlength="300" autocomplete="off" enterkeyhint="send" aria-label="メッセージ"><button type="button" class="snd" id="mtth-send" aria-label="送る">${svgI('send')}</button></div>`;
      const inp = $$('mtth-in'); inp.placeholder = threadOpts.member ? `${threadOpts.member} へのメモ…` : `${myName()}として書く…`;
      const send = () => { const v = inp.value.trim(); if (!v) return; store.say(k, (threadOpts.member ? '@' + threadOpts.member + ' ' : '') + v); inp.value = ''; hap(8); };
      $$('mtth-send').onclick = send; inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } });
      $$('mtth-cam').onclick = () => { closeSheet(true); startCheck({k}); };
      $$('mtth-rx').onclick = e => { const x = e.target.closest('[data-k]'); if (!x) return; const on = store.react(k, x.dataset.k, threadOpts.member || ''); if (on) flyEmoji(x, T.RX_BY[x.dataset.k].e); hap(on ? 12 : 5); };
      if (threadOpts.fromStory && SV.on) SV.S.hold(true);
      renderThread();
    }});
  }
  async function renderThread() {
    const k = threadK, bd = $$('mtth-list'); if (k == null || !bd) return;
    const soc = store.get(k), mem = threadOpts.member || '';
    const sub = sheet.querySelector('.shd small'); if (sub) sub.textContent = soc.n ? 'メモ: ' + soc.n : `${myName()}として話しています`;
    $$('mtth-rx').innerHTML = T.REACTIONS.map(x => { const n = soc.rx.filter(r => r[0] === x.id).length; return `<button type="button" data-k="${x.id}" class="${T.rx.has(soc.rx, x.id, myName(), mem) ? 'on' : ''}" aria-label="${x.l}${n ? '（' + n + '）' : ''}" aria-pressed="${T.rx.has(soc.rx, x.id, myName(), mem)}"><span class="e">${x.e}</span><small>${x.l}</small>${n ? `<i>${n}</i>` : ''}</button>`; }).join('');
    $$('mtth-who').innerHTML = T.rx.summary(soc.rx, myName()).map(s => `<span class="w"><b>${s.e}</b>${s.who.map(w => esc(w.w) + (w.m ? `<em>${esc(w.m)}</em>` : '')).join('・')}</span>`).join('') || '<span class="none">リアクションはまだありません。押すと、だれが押したかここに出ます。</span>';
    const checks = (await idb.all()).filter(c => c.show === showName() && String(c.k) === String(k));
    if (threadK !== k || !$$('mtth-list')) return;
    const items = [...T.th.list(soc.th).map(m => ({t: m.t, m})), ...checks.map(c => ({t: c.t, c}))].sort((a, b) => a.t - b.t);
    const list = $$('mtth-list'), wasBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80, n0 = list.children.length;
    list.innerHTML = ''; let lastDay = '';
    if (!items.length) list.innerHTML = '<div class="none">まだメッセージはありません。ここにメモを書くと、このセットの「流れ」として残ります。</div>';
    for (const it of items) {
      const dk = T.log.dayKey(it.t); if (dk !== lastDay) { lastDay = dk; list.appendChild(el('div', 'dsep', `<span>${T.log.dayTitle(dk)}</span>`)); }
      if (it.m) {
        const m = it.m, mine = m.w === myName(), r = el('div', 'bub ' + (mine ? 'me' : 'ot'), `${mine ? '' : `<span class="av" aria-hidden="true">${esc(String(m.w).slice(0, 1))}</span>`}<div class="bd">${mine ? '' : `<small class="nm">${esc(m.w)}${m.role === 'teacher' ? '<i>先生</i>' : ''}</small>`}<p>${esc(m.text).replace(/^(@\S+)/, '<b>$1</b>')}</p></div><time>${fmtClock(m.t)}</time>`);
        list.appendChild(r);
        if (mine) swipeRow(r, [{label: '削除', cls: 'del', run: () => { store.patch(k, {th: T.th.remove(store.get(k).th, m.i)}); }}]);
      } else {
        const c = it.c, r = el('div', 'bub me chk', `<div class="bd"><button type="button" class="ph" aria-label="練習チェックの写真を開く"><img alt="練習チェック ${fmtClock(c.t)}" src="${urlOf(c, 'comp')}"></button>${c.late ? `<span class="late">遅れて投稿${c.over ? '（+' + T.check.fmt(c.over) + '）' : ''}</span>` : ''}${c.caption ? `<p>${esc(c.caption)}</p>` : ''}</div><time>${fmtClock(c.t)}</time>`);
        r.querySelector('.ph').onclick = () => viewCheck(c); list.appendChild(r);
        swipeRow(r, [{label: '保存', run: () => saveCheckFile(c)}, {label: '削除', cls: 'del', run: async () => { await idb.del(c.id).catch(() => 0); renderThread(); if (logOn) renderLog(); }}]);
      }
    }
    if (wasBottom || n0 === 0) list.scrollTop = list.scrollHeight;
  }
  function viewCheck(c) {
    const o = el('div', 'mtimg', `<img alt="練習チェックの写真" src="${urlOf(c, 'comp')}"><div class="bar"><button type="button" class="sv">${svgI('share')}<span>保存・共有</span></button><button type="button" class="cl" aria-label="閉じる">${svgI('close')}</button></div>`);
    body.appendChild(o); o.querySelector('.cl').onclick = () => o.remove(); o.addEventListener('click', e => { if (e.target === o || e.target.tagName === 'IMG') o.remove(); });
    o.querySelector('.sv').onclick = () => saveCheckFile(c);
  }
  async function saveCheckFile(c) {
    const name = `practice-${T.log.dayKey(c.t)}-set${c.set}.jpg`, f = new File([c.comp], name, {type: 'image/jpeg'});
    try { if (navigator.canShare && navigator.canShare({files: [f]})) { await navigator.share({files: [f], title: '練習チェック'}); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    downloadBlob(c.comp, name); toast('写真を保存しました', 'ok');
  }
  function downloadBlob(blob, name) { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }

  // ============================================================ 共有（LINE など。共有シート → だめならリンクをコピー）
  const baseUrl = () => location.href.split(/[?#]/)[0];
  const curSource = () => (viewer ? viewer.source : (typeof currentSource === 'function' ? currentSource() : ''));
  let linksP = null, linksSrc = '';
  async function getLinks() {
    const src = T.social.stripSource(curSource());
    if (linksP && linksSrc === src) return linksP;
    linksSrc = src; linksP = JKReports.shareLinks(src, baseUrl()); return linksP;
  }
  async function copyText(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* 下へ */ }
    try { const t = el('textarea'); t.value = text; t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return !!ok; } catch (e) { return false; }
  }
  // 共有シートが使えれば使い、だめならリンクをコピーする。戻り値: 'shared' | 'copied' | 'cancel' | 'fail'
  async function shareOut(p) {
    if (navigator.share) {
      try { await navigator.share({title: p.title, text: p.text, url: p.url}); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    }
    const ok = await copyText(p.url || p.text);
    toast(ok ? 'リンクをコピーしました。LINEなどに貼り付けて送れます' : 'コピーできませんでした。リンクを長押しでコピーしてください', ok ? 'ok' : 'err');
    window.__mtLastShare = {fallback: true, ok, url: p.url}; return ok ? 'copied' : 'fail';
  }
  async function openShare(o) {
    const D = curD(); if (!D) { toast('ショーを開いてから共有できます', 'info'); return; }
    const k = o.set != null ? D.sets.findIndex(s => String(s.name) === String(o.set)) : (typeof curSet !== 'undefined' ? curSet : 0), setName = store.setName(Math.max(0, k));
    const who = o.who || myId() || (typeof sel !== 'undefined' && sel.size === 1 ? D.performers[[...sel][0]].id : D.performers[0].id);
    openSheet({title: '共有', sub: 'LINEなどに送れます。リンクを開くと、アプリのようにストーリーで見られます', cls: 'share', build: async b => {
      const links = await getLinks();
      const note = links.tooBig ? '<div class="warnb">ショーが大きいので、リンクにはデータが入りきりません。受け取った人は .jk ファイルも必要です。</div>' : '';
      b.innerHTML = note;
      const sel2 = el('label', 'who', `<span>人を選ぶ</span>`), ps = el('select'); ps.setAttribute('aria-label', '共有する人');
      ps.innerHTML = D.performers.map(p => `<option value="${esc(p.id)}"${p.id === who ? ' selected' : ''}>${esc(p.id)}（${esc(D.sections[p.sec].label)}）</option>`).join(''); sel2.appendChild(ps); b.appendChild(sel2);
      const rows = [
        {ic: 'play', t: `セット ${setName} のストーリー`, s: 'この場面を、みんなのスマホで再生', kind: 'story', text: () => `陣形「${D.name}」セット${setName}のストーリー`},
        {ic: 'user', t: '部員用リンク', s: 'この人のストーリーが、読み取り専用で開きます', kind: 'member', text: () => `陣形「${D.name}」${ps.value} 用のストーリー`},
        {ic: 'note', t: '個人ドリルブックのリンク', s: '位置・歩数の一覧（QRと同じリンク）', kind: 'book', text: () => `陣形「${D.name}」${ps.value} のドリルブック`},
      ];
      for (const r of rows) {
        const row = el('div', 'shr', `<span class="ico">${svgI(r.ic)}</span><span class="tx"><b>${esc(r.t)}</b><small>${esc(r.s)}</small></span><button type="button" class="line" data-a="send">${svgI('send')}<span>LINEで送る</span></button><button type="button" class="cp" data-a="copy" aria-label="リンクをコピー">${svgI('link')}</button>`);
        const url = () => T.share.link(links, r.kind, {who: ps.value, set: setName});
        row.querySelector('[data-a=send]').onclick = async () => { await shareOut(T.share.payload(D.name, r.text(), url())); hap(8); };
        row.querySelector('[data-a=copy]').onclick = async () => { const ok = await copyText(url()); toast(ok ? 'リンクをコピーしました' : 'コピーできませんでした', ok ? 'ok' : 'err'); hap(6); window.__mtLastShare = {copied: ok, url: url()}; };
        b.appendChild(row);
      }
      const vid = el('div', 'shr', `<span class="ico">${svgI('film')}</span><span class="tx"><b>今日のまとめ動画</b><small>きょうの練習を、縦の短い動画に</small></span><button type="button" class="line" data-a="vid">${svgI('film')}<span>つくる</span></button>`);
      vid.querySelector('button').onclick = () => { closeSheet(true); makeSummaryUI(T.log.dayKey(Date.now())); }; b.appendChild(vid);
      const ln = el('a', 'lineopen', `LINEアプリで開く`); ln.href = T.share.lineUrl(`陣形「${D.name}」 ` + T.share.link(links, 'member', {who, set: setName})); ln.target = '_blank'; ln.rel = 'noopener'; ln.setAttribute('role', 'button'); b.appendChild(ln);
    }});
  }

  // ============================================================ 練習チェック（2分のカウントダウン・うしろ→インカメの2枚撮り）
  const ck = el('div'); ck.id = 'mtcheck'; ck.hidden = true; ck.setAttribute('role', 'dialog'); ck.setAttribute('aria-modal', 'true'); ck.setAttribute('aria-label', '練習チェック');
  ck.innerHTML = `
    <div class="ck-top"><button type="button" class="ck-x" id="mtc-x" aria-label="やめる">${svgI('close')}</button>
      <div class="ck-timer" id="mtc-timer" role="timer" aria-live="off"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="pg" id="mtc-pg" cx="22" cy="22" r="19" pathLength="100"/></svg><b id="mtc-count">2:00</b></div>
      <div class="ck-set" id="mtc-set"></div></div>
    <div class="ck-view" id="mtc-view"><video id="mtc-video" playsinline muted autoplay></video><img id="mtc-prev" alt="撮った写真" hidden><div class="ck-msg" id="mtc-msg"></div><div class="ck-flash" id="mtc-flash"></div><div class="ck-inset" id="mtc-inset" hidden></div></div>
    <div class="ck-ctl" id="mtc-ctl"></div>`;
  body.appendChild(ck);
  const CK = {on: false, startedAt: 0, limit: T.check.LIMIT, timer: 0, stream: null, rear: null, front: null, comp: null, k: 0, phase: 'idle', busy: false, mode: 'dual', caption: ''};
  const mediaOK = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  async function openCam(facing) {
    stopCam();
    const tries = [{video: {facingMode: {ideal: facing}, width: {ideal: 1280}, height: {ideal: 1280}}, audio: false}, {video: true, audio: false}];
    for (const c of tries) { try { CK.stream = await navigator.mediaDevices.getUserMedia(c); break; } catch (e) { CK.stream = null; } }
    const v = $$('mtc-video');
    if (!CK.stream) { v.srcObject = null; return false; }
    v.srcObject = CK.stream; v.classList.toggle('mirror', facing === 'user');
    try { await v.play(); } catch (e) { /* 自動再生の制限 */ }
    for (let i = 0; i < 40 && !(v.videoWidth > 0); i++) await wait(50);
    return v.videoWidth > 0;
  }
  function stopCam() { if (CK.stream) { CK.stream.getTracks().forEach(t => t.stop()); CK.stream = null; } const v = $$('mtc-video'); if (v) v.srcObject = null; }
  async function grabFrame() {
    const v = $$('mtc-video'), vw = v.videoWidth, vh = v.videoHeight, TW = 720, TH = 960, c = document.createElement('canvas'); c.width = TW; c.height = TH;
    const g = c.getContext('2d'), s = Math.max(TW / vw, TH / vh), sw = TW / s, sh = TH / s;
    g.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, TW, TH);
    return new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
  }
  async function fileToBlob(f) {   // 写真を 720x960 に切りそろえる
    const bm = await createImageBitmap(f), TW = 720, TH = 960, c = document.createElement('canvas'); c.width = TW; c.height = TH;
    const g = c.getContext('2d'), s = Math.max(TW / bm.width, TH / bm.height), sw = TW / s, sh = TH / s;
    g.drawImage(bm, (bm.width - sw) / 2, (bm.height - sh) / 2, sw, sh, 0, 0, TW, TH); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
  }
  async function composeCheck(rear, front) {
    if (!front || !rear) return rear || front;
    const [a, b] = await Promise.all([createImageBitmap(rear), createImageBitmap(front)]), c = document.createElement('canvas'); c.width = 720; c.height = 960;
    const g = c.getContext('2d'); g.drawImage(a, 0, 0, 720, 960);
    const w = 224, h = 298, x = 24, y = 24, r = 26;
    g.save(); g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fillStyle = '#fff'; g.fill(); g.clip();
    g.drawImage(b, x + 4, y + 4, w - 8, h - 8); g.restore();
    g.lineWidth = 4; g.strokeStyle = '#fff'; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.stroke();
    return new Promise(res => c.toBlob(res, 'image/jpeg', 0.86));
  }
  function startCheck(o) {
    o = o || {}; const D = curD(); if (!D) { toast('ショーを開いてから、練習チェックを使えます', 'info'); return; }
    closeSheet(true); if (SV.on) closeStory({now: true, quiet: true});
    CK.k = o.k != null ? o.k : (SV.on || viewer ? 0 : (typeof curSet !== 'undefined' ? curSet : 0)); CK.k = Math.max(0, Math.min(D.sets.length - 1, CK.k));
    CK.on = true; CK.startedAt = Date.now(); CK.limit = T.check.LIMIT; CK.rear = CK.front = CK.comp = null; CK.mode = 'dual'; CK.phase = 'cam'; CK.busy = false; CK.caption = '';
    ck.hidden = false; html.dataset.mtCheck = '1'; $$('mtc-set').innerHTML = `<small>撮るセット</small><b>セット ${esc(store.setName(CK.k))}</b>`;
    clearInterval(CK.timer); CK.timer = setInterval(tickCheck, 250); tickCheck(); hap([20, 60, 20]);
    ckPhase('cam');
    (async () => {
      if (!mediaOK()) { ckFile(); return; }
      const ok = await openCam('environment');
      if (!CK.on) { stopCam(); return; }
      if (!ok) { ckFile(); return; }
      $$('mtc-msg').textContent = 'いまの練習のようすを撮ろう（うしろ → インカメの順に自動で2枚）';
    })();
  }
  function tickCheck() {
    if (!CK.on) return;
    const now = Date.now(), rem = T.check.remaining(CK.startedAt, now, CK.limit), late = T.check.late(CK.startedAt, now, CK.limit);
    const cnt = $$('mtc-count'); const txt = late.late ? '+' + T.check.fmt(late.over) : T.check.fmt(rem);
    if (cnt.textContent !== txt) { cnt.textContent = txt; $$('mtc-timer').setAttribute('aria-label', late.late ? `制限時間を過ぎました。${late.over}秒` : `残り${T.check.fmt(rem)}`); }
    $$('mtc-timer').classList.toggle('late', late.late); $$('mtc-timer').classList.toggle('warn', !late.late && rem <= 15);
    $$('mtc-pg').style.strokeDashoffset = String(100 - (late.late ? 100 : (rem / CK.limit) * 100));
    if (CK.phase === 'review') paintReviewLate();
  }
  function ckPhase(p) {
    CK.phase = p; ck.dataset.phase = p; const ctl = $$('mtc-ctl'); ctl.innerHTML = '';
    const view = $$('mtc-view'), v = $$('mtc-video'), pv = $$('mtc-prev'), ins = $$('mtc-inset');
    v.hidden = p !== 'cam' && p !== 'switching'; pv.hidden = p !== 'review'; ins.hidden = true;
    if (p === 'cam') {
      ctl.innerHTML = `<button type="button" class="sub" id="mtc-pick">${svgI('note')}<span>写真を選ぶ</span></button><button type="button" class="shutter" id="mtc-shutter" aria-label="撮影（うしろ → インカメ）"><i></i></button><span class="sp"></span>`;
      $$('mtc-shutter').onclick = shoot; $$('mtc-pick').onclick = () => ckFile(true);
    } else if (p === 'file') {
      const step = !CK.rear ? 'rear' : 'front';
      ctl.innerHTML = `<div class="filebox"><p id="mtc-fmsg">${step === 'rear' ? 'うしろ側（練習のようす）を撮ります' : 'こんどは自分側（インカメ）。なければ「1枚で投稿」'}</p><label class="fbtn"><input type="file" accept="image/*" ${step === 'rear' ? 'capture="environment"' : 'capture="user"'} id="mtc-file" aria-label="${step === 'rear' ? 'うしろのカメラで撮る' : 'インカメで撮る'}">${svgI('cam')}<span>${step === 'rear' ? '写真を撮る・選ぶ' : '自分側を撮る'}</span></label>${step === 'front' ? '<button type="button" class="fbtn alt" id="mtc-skip">1枚で投稿</button>' : ''}</div>`;
      $$('mtc-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const b = await fileToBlob(f); if (step === 'rear') { CK.rear = b; CK.mode = 'file'; ckPhase('file'); } else { CK.front = b; await toReview(); } } catch (x) { toast('写真を読み込めませんでした', 'err'); } };
      if ($$('mtc-skip')) $$('mtc-skip').onclick = () => toReview();
      $$('mtc-msg').textContent = mediaOK() ? 'カメラを使えないので、写真を選んでください' : 'この端末ではカメラを直接使えないので、写真を選んでください';
    } else if (p === 'review') {
      ctl.innerHTML = `<div class="rv"><div class="rvl" id="mtc-late"></div><input type="text" id="mtc-cap" maxlength="60" placeholder="ひとこと（なくてもOK）" aria-label="ひとこと"><div class="rvb"><button type="button" class="again" id="mtc-retake">${svgI('flip')}<span>撮り直す</span></button><button type="button" class="post" id="mtc-post">${svgI('send')}<span>投稿する</span></button></div></div>`;
      $$('mtc-retake').onclick = retake; $$('mtc-post').onclick = postCheck; paintReviewLate();
    }
  }
  function paintReviewLate() {
    const e = $$('mtc-late'); if (!e) return; const l = T.check.late(CK.startedAt, Date.now(), CK.limit);
    e.innerHTML = l.late ? `<span class="chip late">遅れて投稿（+${T.check.fmt(l.over)}）</span><small>制限時間を過ぎたので「遅れて投稿」の印が付きます</small>` : `<span class="chip ok">制限時間内</span><small>あと ${T.check.fmt(T.check.remaining(CK.startedAt, Date.now(), CK.limit))}・撮り直しできます</small>`;
  }
  async function shoot() {
    if (CK.busy || CK.phase !== 'cam') return; CK.busy = true; hap(20);
    try {
      CK.rear = await grabFrame(); flash();
      const prev = URL.createObjectURL(CK.rear); const ins = $$('mtc-inset'); ins.style.backgroundImage = `url(${prev})`; ins.hidden = false;
      ckPhase('switching'); $$('mtc-msg').textContent = 'つぎは自分側（インカメ）…'; $$('mtc-view').classList.add('sw');
      const ok = await openCam('user');
      if (ok && CK.on) {
        for (let n = 3; n >= 1; n--) { $$('mtc-msg').textContent = String(n); await wait(reduced() ? 250 : 420); if (!CK.on) return; }
        CK.front = await grabFrame(); flash(); CK.mode = 'dual';
      } else CK.mode = 'single';
      $$('mtc-view').classList.remove('sw'); URL.revokeObjectURL(prev); stopCam();
      await toReview();
    } catch (e) { console.error(e); toast('撮影できませんでした。もう一度試してください', 'err'); ckPhase('cam'); await openCam('environment'); }
    CK.busy = false;
  }
  function flash() { const f = $$('mtc-flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); hap(30); }
  async function toReview() {
    stopCam(); CK.comp = await composeCheck(CK.rear, CK.front);
    const pv = $$('mtc-prev'); if (pv.dataset.u) URL.revokeObjectURL(pv.dataset.u); pv.dataset.u = URL.createObjectURL(CK.comp); pv.src = pv.dataset.u;
    $$('mtc-msg').textContent = ''; $$('mtc-view').classList.remove('sw'); ckPhase('review');
  }
  async function retake() {
    CK.rear = CK.front = CK.comp = null; CK.mode = 'dual'; ckPhase('cam'); hap(8);
    if (!mediaOK()) { ckFile(); return; }
    const ok = await openCam('environment'); if (!ok) ckFile(); else $$('mtc-msg').textContent = '撮り直し中です（時間はそのまま進んでいます）';
  }
  function ckFile(manual) { stopCam(); if (manual) { CK.rear = CK.front = null; } ckPhase('file'); }
  async function postCheck() {
    if (!CK.comp) return; const now = Date.now(), l = T.check.late(CK.startedAt, now, CK.limit), D = curD();
    const rec = {id: 'c' + now.toString(36) + Math.random().toString(36).slice(2, 6), t: now, startedAt: CK.startedAt, show: showName(), k: CK.k, set: store.setName(CK.k), late: l.late, over: l.over, limit: CK.limit, caption: ($$('mtc-cap').value || '').trim().slice(0, 60), comp: CK.comp, rear: CK.rear, front: CK.front, mode: CK.mode};
    try { await idb.put(rec); } catch (e) { toast('この端末では写真を保存できませんでした（プライベートブラウズ中かもしれません）', 'err'); return; }
    hap([12, 40, 12]); closeCheck(); toast(l.late ? '「遅れて投稿」で投稿しました' : '練習チェックを投稿しました', 'ok');
    ls('jk_mt_last_check', String(now)); void D;
    paintDots(); if (logOn) renderLog(); openThread(rec.k);
  }
  function closeCheck() { CK.on = false; clearInterval(CK.timer); stopCam(); ck.hidden = true; delete html.dataset.mtCheck; $$('mtc-view').classList.remove('sw'); }
  $$('mtc-x').onclick = () => { if ((CK.rear || CK.comp) && !confirm('撮った写真は残りません。やめますか？')) return; closeCheck(); };

  // ============================================================ 練習ログ（カレンダー・その日のようす・まとめ動画）
  const logEl = el('section'); logEl.id = 'mtlog'; logEl.setAttribute('aria-label', '練習ログ'); body.appendChild(logEl);
  let logOn = false, logY = new Date().getFullYear(), logM = new Date().getMonth(), logDay = T.log.dayKey(Date.now()), logSeq = 0;
  function showLog(on) {
    logOn = !!on; logEl.classList.toggle('on', logOn);
    if (logOn) { const now = new Date(); logDay = T.log.dayKey(now.getTime()); logY = now.getFullYear(); logM = now.getMonth(); ls('jk_mt_seen_log', String(Date.now())); renderLog(); paintDots(); }
  }
  async function allEntries() {
    const out = allEntriesSync(), checks = await idb.all();
    for (const c of checks) if (!showName() || c.show === showName()) out.push({t: c.t, kind: 'check', id: c.id, set: c.set, k: c.k, late: c.late, over: c.over, caption: c.caption, c, w: ''});
    return out;
  }
  async function renderLog() {
    if (!logOn) return; const seq = ++logSeq, es = await allEntries(); if (seq !== logSeq) return;
    const g = T.log.groupByDay(es), counts = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.length])), today = T.log.dayKey(Date.now()), streak = T.log.streak(counts, today);
    const grid = T.log.monthGrid(logY, logM, counts, today), day = g[logDay] || [];
    logEl.innerHTML = `
      <div class="lh"><h2>練習ログ</h2><span class="stk${streak ? '' : ' none'}" id="mtl-stk">${streak ? streak + '日れんぞく' : 'きょうから はじめよう'}</span></div>
      <div class="mn"><button type="button" id="mtl-prev" aria-label="前の月">${svgI('chevL')}</button><b id="mtl-month">${T.log.monthLabel(logY, logM)}</b><button type="button" id="mtl-next" aria-label="次の月">${svgI('chevR')}</button></div>
      <div class="cal" role="grid" aria-label="カレンダー"><div class="wd" role="row">${'日月火水木金土'.split('').map(x => `<span role="columnheader">${x}</span>`).join('')}</div>
        ${grid.map(w => `<div class="wk" role="row">${w.map(c => `<button type="button" role="gridcell" class="d${c.inMonth ? '' : ' out'}${c.today ? ' today' : ''}${c.key === logDay ? ' sel' : ''}${c.n ? ' has' : ''}" data-day="${c.key}" aria-label="${T.log.dayTitle(c.key)}${c.n ? ' ' + c.n + '件' : ''}"${c.key === logDay ? ' aria-selected="true"' : ''}><span>${c.day}</span><i>${c.n ? '<b></b>'.repeat(Math.min(3, c.n)) : ''}</i></button>`).join('')}</div>`).join('')}</div>
      <div class="dh"><h3>${T.log.dayTitle(logDay)}${logDay === today ? '<em>きょう</em>' : ''}</h3><button type="button" class="vid" id="mtl-vid" ${day.length ? '' : 'disabled'}>${svgI('film')}<span>${logDay === today ? '今日' : 'この日'}のまとめ動画</span></button></div>
      <div class="feed" id="mtl-feed"></div>`;
    const feed = $$('mtl-feed');
    if (!day.length) feed.innerHTML = '<div class="none">この日の記録はまだありません。<br>練習チェックを撮ったり、セットにメモ・リアクションを残すと、ここに集まります。</div>';
    for (const e of day) {
      let r;
      if (e.kind === 'check') {
        r = el('div', 'fr chk', `<time>${fmtClock(e.t)}</time><div class="bd"><button type="button" class="ph" aria-label="写真を開く"><img alt="練習チェック" src="${urlOf(e.c, 'comp')}"></button><div class="mt"><b>練習チェック</b><span>セット${esc(e.set)}</span>${e.late ? `<span class="late">遅れて投稿</span>` : ''}</div>${e.caption ? `<p>${esc(e.caption)}</p>` : ''}</div>`);
        r.querySelector('.ph').onclick = () => viewCheck(e.c);
        swipeRow(r, [{label: '共有', run: () => saveCheckFile(e.c)}, {label: '削除', cls: 'del', run: async () => { await idb.del(e.id).catch(() => 0); renderLog(); }}]);
      } else if (e.kind === 'msg') {
        r = el('div', 'fr msg', `<time>${fmtClock(e.t)}</time><div class="bd"><div class="mt"><b>${esc(e.w)}</b><span>セット${esc(e.set)}</span></div><p>${esc(e.text)}</p></div>`);
        r.onclick = () => openThread(e.k);
        if (!viewer && e.w === myName()) swipeRow(r, [{label: '削除', cls: 'del', run: () => store.patch(e.k, {th: T.th.remove(store.get(e.k).th, e.i)})}]);
      } else {
        const x = T.RX_BY[e.rx] || {e: '', l: ''};
        r = el('div', 'fr rx', `<time>${fmtClock(e.t)}</time><div class="bd"><div class="mt"><span class="big">${x.e}</span><b>${esc(e.w)}</b><span>セット${esc(e.set)}${e.m ? '・' + esc(e.m) : ''}</span><span>${esc(x.l)}</span></div></div>`);
        r.onclick = () => openThread(e.k);
      }
      feed.appendChild(r);
    }
    $$('mtl-prev').onclick = () => { const s = T.log.shiftMonth(logY, logM, -1); logY = s.y; logM = s.m; renderLog(); hap(4); };
    $$('mtl-next').onclick = () => { const s = T.log.shiftMonth(logY, logM, 1); logY = s.y; logM = s.m; renderLog(); hap(4); };
    logEl.querySelectorAll('.d').forEach(b => b.onclick = () => { logDay = b.dataset.day; const d = new Date(logDay + 'T12:00:00'); logY = d.getFullYear(); logM = d.getMonth(); renderLog(); hap(5); });
    $$('mtl-vid').onclick = () => makeSummaryUI(logDay);
  }
  // 日付を横にスワイプ = 前の日・次の日
  (function logSwipe() {
    let d = null;
    logEl.addEventListener('pointerdown', e => { if (!e.target.closest('.dh,.feed') || e.target.closest('.mtsw')) return; d = {x: e.clientX, y: e.clientY}; });
    logEl.addEventListener('pointerup', e => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d = null; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) { const t = new Date(logDay + 'T12:00:00'); t.setDate(t.getDate() + (dx < 0 ? 1 : -1)); logDay = T.log.dayKey(t.getTime()); logY = t.getFullYear(); logM = t.getMonth(); renderLog(); hap(5); } });
    pullClose(logEl, logEl.parentNode ? logEl : logEl, () => { showLog(false); setTab('edit'); }, {only: '.lh'});
  })();

  // ---- 今日のまとめ動画（キャンバス → MediaRecorder。縦 9:16）----
  async function makeSummary(dayKey, onProgress) {
    const es = (T.log.groupByDay(await allEntries()))[dayKey] || [], D = curD();
    const plan = T.log.summaryPlan(es), W = 540, H = 960, cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H;
    const g = cvs.getContext('2d'), fr = D ? FR.make(D) : null; if (fr) fr.resize(W - 40, 420, 1);
    const photos = {}; for (const s of plan.scenes) if (s.type === 'photo') { try { const c = es.find(x => x.id === s.id); if (c && c.c) photos[s.id] = await createImageBitmap(c.c.comp); } catch (e) { /* 読めない写真は飛ばす */ } }
    const segs = D ? T.story.segments(D) : [];
    const mimes = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mime = mimes.find(m => { try { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';
    if (!window.MediaRecorder || !cvs.captureStream) throw new Error('この端末のブラウザは動画の録画に対応していません');
    const stream = cvs.captureStream(30), rec = new MediaRecorder(stream, mime ? {mimeType: mime, videoBitsPerSecond: 2500000} : undefined), chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise(res => { rec.onstop = () => res(new Blob(chunks, {type: (rec.mimeType || mime || 'video/webm').split(';')[0]})); });
    const title = T.log.dayTitle(dayKey), memo = k => (store.get(k).n || '');
    const grad = (a, b) => { const x = g.createLinearGradient(0, 0, 0, H); x.addColorStop(0, a); x.addColorStop(1, b); g.fillStyle = x; g.fillRect(0, 0, W, H); };
    const text = (s, x, y, size, color, weight, align) => { g.font = `${weight || 700} ${size}px system-ui,"Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif`; g.fillStyle = color || '#fff'; g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
    const ease = u => u * u * (3 - 2 * u);
    function drawScene(t) {
      const s = plan.scenes.find(z => t >= z.t0 && t < z.t1) || plan.scenes[plan.scenes.length - 1], u = Math.min(1, Math.max(0, (t - s.t0) / s.dur));
      grad('#0e1420', '#1b2a45'); g.globalAlpha = 1;
      const fade = Math.min(1, u * 6, (1 - u) * 6); g.globalAlpha = Math.max(0.0, fade);
      if (s.type === 'intro') {
        text('きょうの練習', W / 2, 380, 54, '#fff', 800); text(title, W / 2, 460, 30, '#ffd23f', 700);
        text(D ? D.name : '', W / 2, 520, 24, '#aab4c8', 600); text(`${plan.scenes.filter(z => z.type === 'set').length}セット・写真${plan.scenes.filter(z => z.type === 'photo').length}枚`, W / 2, 570, 22, '#8fb3ff', 600);
      } else if (s.type === 'set') {
        const j = segs.findIndex(z => String(z.name) === String(s.set));
        text(`セット ${s.set}`, W / 2, 130, 46, '#fff', 800);
        if (fr && j >= 0) {
          const sg = segs[j]; g.save(); g.translate(20, 190); g.beginPath(); g.roundRect ? g.roundRect(0, 0, W - 40, 420, 18) : g.rect(0, 0, W - 40, 420); g.clip();
          fr.draw(g, sg.t0 + (sg.t1 - sg.t0) * ease(u), {who: {kind: 'all'}, k: sg.k}); g.restore();
          text(j === 0 ? '開始の形' : `${sg.counts}カウントで移動${sg.hold ? '＋' + sg.hold + 'ホールド' : ''}`, W / 2, 660, 26, '#cfe0ff', 600);
          const m = memo(sg.k); if (m) text(m.slice(0, 22), W / 2, 720, 24, '#ffd23f', 600);
        } else text('この日の記録', W / 2, 400, 28, '#aab4c8', 600);
      } else if (s.type === 'photo') {
        const bm = photos[s.id]; text('練習チェック', W / 2, 90, 34, '#fff', 800); text(`セット ${s.set}`, W / 2, 138, 24, '#8fb3ff', 600);
        if (bm) { const bw = W - 80, bh = bw * bm.height / bm.width, z = 1 + u * 0.04; g.save(); g.translate(W / 2, 190 + Math.min(bh, 700) / 2); g.scale(z, z); g.beginPath(); g.roundRect ? g.roundRect(-bw / 2, -Math.min(bh, 700) / 2, bw, Math.min(bh, 700), 22) : g.rect(-bw / 2, -350, bw, 700); g.clip(); g.drawImage(bm, -bw / 2, -bh / 2, bw, bh); g.restore(); }
        if (s.late) { g.fillStyle = '#ff6b6b'; g.beginPath(); g.roundRect ? g.roundRect(W / 2 - 90, 880, 180, 44, 22) : g.rect(W / 2 - 90, 880, 180, 44); g.fill(); text('遅れて投稿', W / 2, 903, 22, '#fff', 800); }
      } else { text('おつかれさま！', W / 2, 440, 54, '#fff', 800); text('陣形エディタ', W / 2, 520, 26, '#8fb3ff', 700); }
      g.globalAlpha = 1;
      // 上の進み具合の帯
      const n = plan.scenes.length; plan.scenes.forEach((z, i) => { const x0 = 16 + i * (W - 32) / n, w = (W - 32) / n - 5; g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x0, 22, w, 4); g.fillStyle = '#fff'; g.fillRect(x0, 22, w * Math.min(1, Math.max(0, (t - z.t0) / z.dur)), 4); });
    }
    const t0 = performance.now(); drawScene(0); rec.start(250);
    await new Promise(res => { const iv = setInterval(() => { const t = (performance.now() - t0) / 1000; if (t >= plan.total) { clearInterval(iv); res(); return; } drawScene(t); if (onProgress) onProgress(t / plan.total); }, 33); });
    drawScene(plan.total - 0.01); await wait(120); rec.stop(); stream.getTracks().forEach(t => t.stop());
    const blob = await done; return {blob, mime: blob.type, total: plan.total, scenes: plan.scenes.length};
  }
  async function makeSummaryUI(dayKey) {
    openSheet({title: 'まとめ動画をつくっています', sub: '録画しながら作るので、動画と同じ長さかかります', cls: 'vid', build(b) { b.innerHTML = '<div class="vprog"><i id="mtv-pg"></i></div><p class="vp">そのままお待ちください…</p>'; }});
    let r; try { r = await makeSummary(dayKey, p => { const x = $$('mtv-pg'); if (x) x.style.transform = `scaleX(${p})`; }); } catch (e) { closeSheet(true); toast(String(e.message || 'まとめ動画をつくれませんでした'), 'err'); return; }
    window.__mtLastVideo = r;
    const url = URL.createObjectURL(r.blob), ext = /mp4/.test(r.mime) ? 'mp4' : 'webm', name = `practice-${dayKey}.${ext}`;
    openSheet({title: `${T.log.dayTitle(dayKey)}のまとめ動画`, sub: `${Math.round(r.total)}秒・${ext.toUpperCase()}`, cls: 'vid', onClose: () => setTimeout(() => URL.revokeObjectURL(url), 60000), build(b) {
      b.innerHTML = `<video id="mtv-video" src="${url}" controls playsinline muted loop autoplay></video>
        <div class="vbtns"><button type="button" class="post" id="mtv-save">${svgI('share')}<span>保存</span></button><button type="button" class="line" id="mtv-share">${svgI('send')}<span>LINEで送る</span></button></div>`;
      $$('mtv-save').onclick = () => { downloadBlob(r.blob, name); toast('動画を保存しました', 'ok'); };
      $$('mtv-share').onclick = async () => {
        const f = new File([r.blob], name, {type: r.mime});
        try { if (navigator.canShare && navigator.canShare({files: [f]})) { await navigator.share({files: [f], title: '今日の練習', text: '今日の練習のまとめ'}); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
        downloadBlob(r.blob, name); toast('共有を使えないので、動画を保存しました。LINEのトークから選んで送れます', 'info'); window.__mtLastShare = {fallback: true, file: name};
      };
    }});
  }

  // ============================================================ ⋮ メニューに足す・タブ「その他」
  const bigMenu = $$('mbmenu');
  function buildMoreExtras() { /* メニューが開いたときに MutationObserver が足す */ }
  if (bigMenu) new MutationObserver(() => {
    if (!mp() || !bigMenu.classList.contains('on') || bigMenu.classList.contains('tools') || bigMenu.querySelector('.mt-extra') || !bigMenu.querySelector('.st')) return;
    const mk = (ico, label, sub, fn) => { const b = el('button', 'mi mt-extra', `${svgI(ico)}<span class="tx">${label}<small>${sub}</small></span>`); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.onclick = () => { if (window.jkMenu) jkMenu.close(); setTimeout(fn, 30); }; return b; };
    const h = el('h3', 'mt-extra', 'ストーリー・練習・共有'), anchor = bigMenu.querySelector('.st');
    const items = [h, mk('play', 'ストーリー再生', 'セットごとに、タップでめくって見る', () => openStory({})), mk('cam', '練習チェック', '2分以内に、うしろ・インカメで撮る', () => startCheck()), mk('cal', '練習ログ', 'カレンダーと、今日のまとめ動画', () => { showHome(false); showLog(true); setTab('log'); }),
      mk('share', '共有・部員用リンク', 'LINEなどで送る', () => openShare({})), mk('user', myId() ? `わたし: ${myId()}` : 'わたしを決める', myName(), () => openMeSheet())];
    let ref = anchor; for (const x of items) { ref.after(x); ref = x; }
    const sep = el('div', 'sep mt-extra'); ref.after(sep);
  }).observe(bigMenu, {attributes: true, attributeFilter: ['class'], childList: true});

  // ============================================================ 読み取り専用のストーリー（部員用リンク）
  let blockPw = false;
  new MutationObserver(ms => { if (!blockPw) return; for (const m of ms) for (const n of m.addedNodes) if (n.id === 'pw-viewer') { try { n.close(); } catch (e) { /* なし */ } n.remove(); } }).observe(body, {childList: true});
  async function startViewer(sp) {
    const sh = await JKReports.parseShare(location.search, location.hash);
    if (!sh.source) { blockPw = false; return; }
    let r; try { r = await fetch('/api/compile', {method: 'POST', body: sh.source}).then(x => x.json()); } catch (e) { r = null; }
    if (!r || !r.ok) { blockPw = false; return; }
    viewer = {D: r.data, source: sh.source, soc: notesFromSource(sh.source), who: sh.who}; viewer0Source = sh.source;
    if (!jget(ME, null)) { me.role = 'student'; saveMe(); }
    html.dataset.mtViewer = '1'; setTimeout(() => { blockPw = false; }, 3000);
    openStory({who: sh.who || 'all', set: sp.story}); paintAll();
  }

  // ============================================================ 配線
  wrap('refresh', () => { if (!mp()) return; requestAnimationFrame(() => { paintTray(); paintDots(); paintBadges(); applyDim(); if (homeOn) renderHome(); }); });
  wrap('updateSel', () => { if (mp()) paintTray(); });
  // 描画ツールの設定バーが出ている間は、リングの列をたたんで盤面を広くする
  { const cw = document.getElementById('canvaswrap'); if (cw) { let mo = null;
    const sync = () => { const o = document.getElementById('dtopt'); if (!o) return; if (!mo) { mo = new MutationObserver(sync); mo.observe(o, {attributes: true, attributeFilter: ['style']}); }
      if (o.style.display === 'flex') html.dataset.mtDt = '1'; else delete html.dataset.mtDt; };
    new MutationObserver(sync).observe(cw, {childList: true}); sync(); } }
  wrap('drawCanvas', () => { if (mp() && (hidden.size || solo.size)) applyDim(); });
  wrap('renderTimeline', () => { if (mp()) paintBadges(); });
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('input[type=text],input:not([type]),textarea') && !e.target.closest('#mtsheet')) html.dataset.mtKb = '1'; });
  document.addEventListener('focusout', () => { setTimeout(() => { if (!document.activeElement || !document.activeElement.matches('input,textarea')) delete html.dataset.mtKb; }, 50); });
  pullClose(home, home, () => { showHome(false); setTab('edit'); }, {only: '.hh'});
  setTab('edit');
  { const sp = T.share.parse(location.search, location.hash); if (mp() && sp.mode === 'story' && /(^#|&)jk=/.test(location.hash)) { blockPw = true; startViewer(sp); } }
  setTimeout(() => { paintAll(); }, 800);

  window.jkTrend = {
    story: SV, open: openStory, close: closeStory, thread: openThread, share: openShare, check: startCheck, checkState: CK, log: showLog, home: showHome, me: openMeSheet, setTab, store, makeSummary, openPop, closePop, idb, shareOut, copyText, swipeRow,
    get viewer() { return viewer; }, get myName() { return myName(); }, get tab() { return tab; }, solo, hidden, paintTray, T,
  };
})();
