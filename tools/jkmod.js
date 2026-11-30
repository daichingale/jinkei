// 機能ごとの読み込み（ランタイム）。ビルドが <head> の先頭に埋め込む（圧縮してから）。
//   JK_MOD = {名前: {t: 'js'|'css'|'txt', u: URL（Pages）| z: 要素の id（単体 HTML: gzip+base64）, o: 元の読み込み順, d: 'ui'|'idle'|'dem'|0（PC）, m: …（スマホ）, late: [操作表を後から足す関数名]}}
//   ・'ui'   起動に要る画面の部品。読み込み終わるまで読み込み画面を出す（jkModReady）。元の <script> の順番どおりに実行する。
//   ・'idle' 画面が出たあと、ひまなときに読む（スマホでは「使うとき」にも前倒しで読む）。操作表（shortcuts）へは後から足す。
//   ・'dem'  初めて使うときだけ読む（jkMod.use）。
//   ・0      この端末では読まない（PC 専用の部品はスマホで、スマホ専用の部品は PC で）。画面の幅が変わって種類が変わったら、足りない分を読む。
// 実行は <script> の差し込み（グローバルの let/const を共有する。元のインライン <script> と同じ）。Pages は URL、単体 HTML は DecompressionStream で展開。
(function () {
  'use strict';
  var H = document.documentElement, REG = window.JK_MOD || {}, P = {}, TXT = {}, ready, okReady, ngReady, booted = false, idleDone = false;
  window.JK_MOD = REG;
  ready = new Promise(function (ok, ng) { okReady = ok; ngReady = ng; });
  window.jkModReady = ready;
  var plat = function () { return H.classList.contains('mp') ? 'm' : 'd'; };
  var names = function () { return Object.keys(REG).sort(function (a, b) { return REG[a].o - REG[b].o; }); };
  var tierOf = function (n) { var r = REG[n]; return r[plat()]; };

  function b64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function unz(id) {
    var el = document.getElementById(id);
    if (!el) return Promise.reject(new Error('data ' + id));
    var u = b64(el.textContent.trim());
    if (!window.DecompressionStream) return Promise.reject(new Error('DecompressionStream がありません'));
    var ds = new DecompressionStream('gzip'), w = ds.writable.getWriter();
    w.write(u); w.close();
    return new Response(ds.readable).text();
  }
  function text(n) {   // 中身の文字列（Pages: 取得 / 単体: 展開）
    var r = REG[n]; if (!r) return Promise.reject(new Error('unknown ' + n));
    if (TXT[n]) return TXT[n];
    return (TXT[n] = r.z ? unz(r.z) : fetch(r.u).then(function (x) { if (!x.ok) throw new Error(r.u + ' ' + x.status); return x.text(); }));
  }
  // 古い版のページ（キャッシュ）が残っていて、部品のファイルが新しい版で入れ替わっていたとき: 一度だけ読み直す（SW が新しいページに替わっている）
  function stale() {
    try { if (!sessionStorage.getItem('jk_mod_reload') && navigator.onLine !== false) { sessionStorage.setItem('jk_mod_reload', '1'); location.reload(); return true; } } catch (e) { /* 使えない環境 */ }
    return false;
  }
  function runJs(n, code) {
    var s = document.createElement('script'); s.setAttribute('data-mod', n); s.textContent = code + '\n//# sourceURL=jk-mod/' + n + '.js';
    document.head.appendChild(s);
  }
  function after(n) {   // 後から読んだ部品の操作を、すでにできている操作表へ足す
    var r = REG[n]; if (!r.late || !window.jkScLate) return;
    r.late.forEach(function (f) { if (typeof window[f] === 'function') { try { window.jkScLate(window[f], f); } catch (e) { console.error('jkMod late', n, e); } } });
  }
  var scLive = function () { return !!window.jkScLate; };
  // 1 つ読む。js は src の差し込み（読み込みは並列・実行は差し込んだ順）、css は <link>。呼ぶ順番 = 実行の順番
  function one(n, chain) {
    if (P[n]) return P[n];
    var r = REG[n], el;
    if (r.t === 'css') {
      return (P[n] = new Promise(function (ok) {
        if (r.z) { text(n).then(function (c) { el = document.createElement('style'); el.id = r.i || ''; el.textContent = c; document.head.appendChild(el); ok(); }, ok); return; }
        el = document.createElement('link'); el.rel = 'stylesheet'; el.href = r.u; if (r.i) el.id = r.i;
        el.onload = el.onerror = function () { ok(); }; document.head.appendChild(el);
      }));
    }
    if (r.t === 'js' && !r.z) {
      return (P[n] = new Promise(function (ok, ng) {
        el = document.createElement('script'); el.src = r.u; el.async = false; el.setAttribute('data-mod', n);
        el.onload = function () { after(n); ok(); }; el.onerror = function () { delete P[n]; if (stale()) return; ng(new Error(n + ' を読み込めませんでした')); };
        document.head.appendChild(el);
      }));
    }
    var t = text(n);
    return (P[n] = (chain || Promise.resolve()).then(function () { return t; }).then(function (code) { runJs(n, code); after(n); }));
  }
  function seq(list) {   // CSS を先にそろえてから、JS を順番に実行（ダウンロードは並列）。CSS が先に効いていないと、JS が測る画面の大きさがずれる
    var css = list.filter(function (n) { return REG[n].t === 'css'; }), js = list.filter(function (n) { return REG[n].t !== 'css'; });
    var cp = Promise.all(css.map(function (n) { return one(n); }));
    var texts = {}; js.forEach(function (n) { if (REG[n].z && !P[n]) texts[n] = text(n); });   // 単体: 展開は先に並列で始める
    return cp.then(function () {
      var chain = Promise.resolve(), out = [];
      js.forEach(function (n) {
        if (P[n]) { out.push(chain = chain.then(function () { return P[n]; })); return; }
        var pr = one(n, chain); out.push(pr); chain = pr.catch(function () {});
      });
      return Promise.all(out);
    });
  }
  function pending(tier) { return names().filter(function (n) { return tierOf(n) === tier && !P[n]; }); }
  // 部品ごとの依存（「使うとき」に読む名前 → 先に要る名前）は REG[n].need に入れてある
  function use(list) {
    list = [].concat(list); var all = [];
    (function add(n) { var r = REG[n]; if (!r) return; (r.need || []).forEach(add); if (all.indexOf(n) < 0) all.push(n); })(list[0]);
    list.slice(1).forEach(function (n) { (function add(n) { var r = REG[n]; if (!r) return; (r.need || []).forEach(add); if (all.indexOf(n) < 0) all.push(n); })(n); });
    all.sort(function (a, b) { return REG[a].o - REG[b].o; });
    return seq(all);
  }
  function boot() {   // ui の部品を読んで ready にする。main スクリプトの直後に呼ぶ
    if (booted) return ready; booted = true;
    var list = pending('ui'), total = list.length, n0 = 0;
    var pr = seq(list).then(function () { okReady(); }, function (e) { ngReady(e); if (window.jkBoot && jkBoot.fail) jkBoot.fail(e && e.message); });
    list.forEach(function (n, i) { (P[n] || Promise.resolve()).then(function () { n0++; if (window.jkBoot) jkBoot(.55 + .4 * n0 / total); }); });
    ready.then(function () { try { sessionStorage.removeItem('jk_mod_reload'); } catch (e) { /* 無視 */ } watchPlat(); idle(); bootWatch(); }, function () {});
    return ready;
  }
  // 最初の描画（R か lastErr ができる）まで待って、読み込み画面を消す（スマホは mobile.js も消すが、PC には無いのでここで）
  function bootWatch() {
    var t0 = Date.now();
    (function chk() {
      var ok = false; try { ok = typeof R !== 'undefined' && (R || lastErr); } catch (e) { /* まだ */ }
      if (ok || Date.now() - t0 > 15000) { if (window.jkBoot && jkBoot.done) jkBoot.done(); } else setTimeout(chk, 50);
    })();
  }
  var idleP = null;
  function loadIdle() {
    if (idleP) return idleP;
    var list = pending('idle'); if (!list.length) return (idleP = Promise.resolve());
    return (idleP = seq(list).then(function () { return true; }, function (e) { console.error('jkMod idle', e); idleP = null; }));
  }
  function idle() {
    var c = navigator.connection, slow = c && (c.saveData || /2g/.test(c.effectiveType || ''));
    var go = function () { if (!slow) loadIdle(); };
    if (plat() === 'm') {   // スマホ: まず画面を使えるようにして、少しひまになったら読む（操作表・メニューを開いたときは待たずに読む）
      (window.requestIdleCallback || function (f) { return setTimeout(f, 1500); })(function () { setTimeout(go, 800); }, {timeout: 6000});
    } else {
      (window.requestIdleCallback || function (f) { return setTimeout(f, 300); })(go, {timeout: 1500});
    }
  }
  // 画面の種類が変わったとき（PC の窓を狭く/広く、スマホを横に…）、その種類に要る部品で足りないものを読む
  var lastPlat = null;
  function watchPlat() {
    lastPlat = plat();
    var mo = new MutationObserver(function () {
      if (plat() === lastPlat) return; lastPlat = plat();
      var list = pending('ui');
      if (list.length) seq(list).then(function () { window.dispatchEvent(new Event('jk-mod-plat')); }, function (e) { console.error('jkMod plat', e); });
      idleP = null; idle();
    });
    mo.observe(H, {attributes: true, attributeFilter: ['class']});
  }
  // Pages: 起動に要る部品は、先に（HTML を読んでいる間に）ダウンロードだけ始める。実行は boot() が順番どおりに
  names().forEach(function (n) { var r = REG[n]; if (r.u && tierOf(n) === 'ui') { var l = document.createElement('link'); l.rel = 'preload'; l.as = r.t === 'css' ? 'style' : 'script'; l.href = r.u; document.head.appendChild(l); } });
  window.jkMod = {boot: boot, settled: function () { return ready.then(loadIdle); }, use: use, text: text, ready: ready, idle: loadIdle, plat: plat, reg: REG,
    loaded: function (n) { return !!P[n]; }, urls: function () { return Object.keys(P).map(function (n) { return REG[n].u; }).filter(Boolean); },
    isIdleDone: function () { return !!idleP; }};
})();
