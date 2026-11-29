// Pyware 3D 相当の画面: 音楽との同期・再生の操作（速度・ループ・ジョグ）・仮想クリニック・制作表とカウント編集・レポートと印刷・QR の共有ビュー。
// editor.html の本体スクリプトのあと（ショートカットの前）に読み込まれ、そのグローバル（M, R, curSet, sel, drawAt, edited …）を使う。
// 計算済みデータ R.data（D）は読むだけ。モデル M はテンポ・コメント行（# @jk …）の書き換えだけを edited(true) 経由で行う（元に戻せる）。
// 部品: qr.js / clinic.js / reports.js / audio_sync.js（どれも画面に依存しない）。
(function () {
'use strict';
const $ = id => document.getElementById(id);
const J = typeof JKSync !== 'undefined' ? JKSync : null, C = typeof JKClinic !== 'undefined' ? JKClinic : null, RP = typeof JKReports !== 'undefined' ? JKReports : null, Q = typeof JKQR !== 'undefined' ? JKQR : null;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 使えない環境 */ } };
const fmt1 = v => String(Math.round(v * 10) / 10), fmt2 = v => String(Math.round(v * 100) / 100);
const toast = (m, kind) => { if (window.uxToast) window.uxToast(m, kind || 'ok'); else if (typeof notice === 'function') notice(m); };
const PAGES_URL = 'https://daichingale.github.io/jinkei/';
const showKey = () => ($('fname') && $('fname').textContent) || 'untitled';
const ready = () => typeof R !== 'undefined' && R && typeof lastErr !== 'undefined' && !lastErr && typeof M !== 'undefined' && M;
const mp = () => document.documentElement.classList.contains('mp');

// ============================================================ 状態
const st = {
  key: '', sync: null, buf: null, peaks: null, player: J ? new J.Player() : null, useMusic: true, vol: 0.9, click: false,
  speed: +lsGet('jk_pw_speed') || 1, loop: lsGet('jk_pw_loop') || 'off', stepU: +lsGet('jk_pw_stepu') || 1, barOn: lsGet('jk_pw_bar'),
  tap: null, clinic: null, clinicTimer: 0, run: null, busy: '', reportOpts: null,
};
const sh = {meta: () => (typeof M !== 'undefined' && M ? RP.meta.get(M.header, 'show') || {} : {}), cast: () => (typeof M !== 'undefined' && M ? RP.meta.get(M.header, 'cast') || {} : {})};

// ============================================================ CSS
const css = document.createElement('style'); css.id = 'pw-css';
css.textContent = `
@media print{html{color-scheme:light!important;background:#fff!important}}
#pwbar{display:flex;align-items:center;gap:6px 8px;flex-wrap:wrap;padding:3px 8px;border-top:1px solid #2a2f3a;background:#171a20;font-size:12px;color:#c9ced8}
#pwbar[hidden]{display:none}
#pwbar label{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
#pwbar select,#pwbar button{font-size:12px;padding:3px 7px;min-height:28px}
#pwbar .sp{flex:1}
#pwjog{position:relative;width:170px;height:30px;border-radius:15px;background:repeating-linear-gradient(90deg,#2b3140 0 2px,#1a1d24 2px 12px);border:1px solid #3a4152;cursor:ew-resize;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden;flex:none}
#pwjog::after{content:"ジョグ ◀ ▶";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;color:#9aa6bd;pointer-events:none;text-shadow:0 0 4px #000}
#pwjog.on{border-color:var(--acc,#ffd23f)}
#pwwave{position:relative;display:none;height:42px;overflow:hidden;background:#12151a;border-top:1px solid #2a2f3a;cursor:col-resize;touch-action:none}
#pwwave.on{display:block}
#pwwave canvas{position:absolute;left:0;top:0;height:42px}
#pwwph{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--acc,#ffd23f);pointer-events:none;z-index:2}
#pwwave .pwwl{position:absolute;right:6px;top:2px;font-size:10px;color:#8a93a6;pointer-events:none;background:#12151acc;padding:0 4px;border-radius:3px}
#tltrack .tlb[data-pwc]{border-top:4px solid var(--pwc)}
.pwpane{padding:2px 2px 14px}
.pwpane h3{margin:14px 0 6px;font-size:13px;color:#ffd23f;font-weight:700}
.pwpane h3:first-child{margin-top:4px}
.pwpane .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0}
.pwpane .hint,.pwpane .mut{color:var(--mut,#8a93a6);font-size:11.5px;line-height:1.5}
.pwpane button{padding:7px 12px}
.pwpane input[type=number],.pwpane input[type=text],.pwpane input[type=date],.pwpane select{padding:6px 8px;min-height:32px}
.pwbtn{background:#2a3140;border:1px solid #3a4152;border-radius:8px;color:inherit;cursor:pointer}
.pwbtn.pri{background:#2d5bd8;border-color:#2d5bd8;color:#fff}
.pwbtn:disabled{opacity:.45;cursor:default}
.pwcard{border:1px solid #2f3543;border-radius:10px;padding:8px 10px;background:#191c22;margin:6px 0}
.pwscore{display:flex;align-items:center;gap:12px}
.pwscore .big{font-size:38px;font-weight:800;line-height:1}
.pwscore .big.g{color:#4cd964}.pwscore .big.y{color:#ffd23f}.pwscore .big.r{color:#ff5a5a}
.pwcats{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin:8px 0}
.pwcat{border:1px solid #2f3543;border-radius:8px;padding:6px 8px;background:#191c22;cursor:pointer;text-align:left;color:inherit}
.pwcat b{display:block;font-size:12px}.pwcat span{font-size:11px;color:#9aa6bd}.pwcat .n{float:right;font-size:18px;font-weight:800}
.pwcat.on{border-color:#7fa6ff;background:#202a40}
.pwhist{display:grid;grid-template-columns:150px 1fr 30px;gap:3px 6px;align-items:center;font-size:11px;margin:6px 0}
.pwhist i{display:block;height:10px;border-radius:3px;background:#5b8def}.pwhist i.bad{background:#ff5a5a}
.pwfind{display:flex;gap:8px;align-items:flex-start;width:100%;text-align:left;border:1px solid #2f3543;border-radius:8px;background:#191c22;color:inherit;padding:7px 9px;margin:4px 0;cursor:pointer;font-size:12px;line-height:1.45}
.pwfind:hover{border-color:#7fa6ff}
.pwfind .sv{flex:none;width:18px;height:18px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#000}
.pwfind .sv.bad{background:#ff5a5a}.pwfind .sv.warn{background:#ffd23f}.pwfind .sv.info{background:#8fb6ff}
.pwfind small{display:block;color:#8a93a6}
.pwtbl{width:100%;border-collapse:collapse;font-size:12px}
.pwtbl th{position:sticky;top:0;background:#1c1f25;text-align:left;font-weight:600;padding:4px 5px;border-bottom:1px solid #3a4152;white-space:nowrap}
.pwtbl td{padding:2px 3px;border-bottom:1px solid #262b35;vertical-align:middle}
.pwtbl input{width:100%;min-width:34px;background:#12151a;border:1px solid #333a48;border-radius:5px;color:inherit;padding:4px 5px;font-size:12px}
.pwtbl input[type=color]{padding:0;height:26px;min-width:30px}
.pwtbl td.k{font-weight:700;white-space:nowrap}
.pwdlg{border:1px solid #3a4152;border-radius:12px;background:#1c1f25;color:#e6e9ef;padding:0;width:min(720px,96vw);max-height:92vh;overflow:hidden}
.pwdlg::backdrop{background:#000a}
.pwdlg .pwdh{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid #2f3543;font-size:15px}
.pwdlg .pwx{background:none;border:0;color:inherit;font-size:18px;min-width:40px;min-height:40px;cursor:pointer}
.pwdlg .pwdb{padding:12px 14px;overflow:auto;max-height:calc(92vh - 120px)}
.pwdlg .pwdf{display:flex;gap:8px;justify-content:flex-end;padding:10px 14px;border-top:1px solid #2f3543;flex-wrap:wrap}
.pwdlg label.ck{display:flex;gap:8px;align-items:center;padding:6px 0;min-height:34px}
.pwdlg fieldset{border:1px solid #2f3543;border-radius:8px;margin:8px 0;padding:6px 10px}
.pwdlg legend{padding:0 6px;color:#ffd23f;font-size:12px}
.pwdlg textarea{width:100%;min-height:140px;background:#12151a;color:inherit;border:1px solid #333a48;border-radius:6px;padding:6px;font-size:13px}
.pwdlg input[type=text],.pwdlg input[type=number],.pwdlg select{background:#12151a;color:inherit;border:1px solid #333a48;border-radius:6px;padding:6px 8px;min-height:34px}
.pwdlg button{min-height:38px}
.pwpv{position:fixed;inset:0;z-index:9000;background:#3a3d44;overflow:auto;padding:0 0 40px}
.pwpv .pwpvh{position:sticky;top:0;z-index:2;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 12px;background:#1c1f25;border-bottom:1px solid #3a4152;color:#e6e9ef}
.pwpv .pwpvh b{flex:1;min-width:120px}
.pwpv .pwpvh button,.pwpv .pwpvh select{min-height:40px}
.pwpv .pages{padding:14px 8px}
.pwview{border:0;padding:0;width:100vw;height:100vh;max-width:none;max-height:none;background:#3a3d44;color:#e6e9ef}
#printmenu .pwsep{height:1px;background:#3a4152;margin:4px 0}
@media (min-width:761px){#right .tabs{flex-wrap:wrap}#right .tabs button{flex:1 1 auto;padding:8px 9px}}
@media (max-width:760px){
  .mp #pwbar{flex-wrap:nowrap;overflow-x:auto;padding:4px 8px;scrollbar-width:none}.mp #pwbar>*{flex:none}
  .mp #pwbar select,.mp #pwbar button{min-height:44px;font-size:13px;padding:0 12px}
  .mp #pwjog{height:44px;width:200px;border-radius:22px;order:-1}
  .mp #pwbar label{min-height:44px}
  .mp #pwwave{height:36px}
  .pwcats{grid-template-columns:1fr 1fr}
  .pwhist{grid-template-columns:104px 1fr 28px}
  .mp .pwpane button,.mp .pwpane select,.mp .pwpane input:not([type=checkbox]):not([type=range]),.mp .pwdlg button,.mp .pwdlg select,.mp .pwdlg input:not([type=checkbox]):not([type=range]){min-height:44px!important}
  .mp .pwpane label.ck,.mp .pwdlg label.ck{min-height:44px}
  .mp .pwpane input[type=checkbox],.mp .pwdlg input[type=checkbox]{width:22px;height:22px}
  .pwtbl input{min-height:40px;min-width:54px}
  .pwfind{min-height:48px}
}
.mp #right .tabs button[data-p=pclinic]{--ti:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 12h4l2-6 4 12 2-6h4'/%3E%3C/svg%3E")}
.mp #right .tabs button[data-p=pmusic]{--ti:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M3 12v0M7 8v8M11 4v16M15 9v6M19 7v10'/%3E%3C/svg%3E")}
.mp #right .tabs button[data-p=pprod]{--ti:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='4' y='3' width='16' height='18' rx='2'/%3E%3Cpath d='M8 8h8M8 12h8M8 16h5'/%3E%3C/svg%3E")}
`;
document.head.appendChild(css);

// ============================================================ 小さな部品
function dialog(title, body, buttons, o) {
  o = o || {};
  const d = document.createElement('dialog'); d.className = 'pwdlg' + (o.cls ? ' ' + o.cls : '');
  d.innerHTML = `<div class="pwdh"><b>${title}</b><button class="pwx" aria-label="閉じる" type="button">✕</button></div><div class="pwdb">${body}</div>${buttons === false ? '' : '<div class="pwdf"></div>'}`;
  document.body.appendChild(d);
  d.querySelector('.pwx').onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  const foot = d.querySelector('.pwdf');
  (buttons || []).forEach(b => { const e = document.createElement('button'); e.type = 'button'; e.textContent = b.label; e.className = 'pwbtn' + (b.pri ? ' pri' : ''); if (b.id) e.id = b.id; e.onclick = async () => { const r = b.run ? await b.run(d, e) : null; if (r !== false && !b.keep) d.close(); }; foot.appendChild(e); });
  d.showModal();
  return d;
}
function openPane(id) {
  if (typeof showTab === 'function') showTab(id);
  if (window.jkSheet && mp() && window.jkSheet.state === 'peek') window.jkSheet.set('half', true);
  if (id === 'pclinic') runClinic(true); else if (id === 'pprod') renderProd(); else if (id === 'pmusic') renderMusic();
}
function setCurrentSet(k) { stopPlay(); playT = null; curSet = k; curStmt = -1; }

// ============================================================ タブとパネル
function installTabs() {
  const tabs = document.querySelector('#right .tabs'), right = $('right');
  if (!tabs || $('pw-tab-clinic')) return;
  const sep = tabs.querySelector('.tsep');
  const mk = (id, label, title) => { const b = document.createElement('button'); b.dataset.p = id; b.id = 'pw-tab-' + id.slice(1); b.textContent = label; b.title = title; tabs.insertBefore(b, sep); const p = document.createElement('div'); p.className = 'pane pwpane'; p.id = id; right.appendChild(p); b.addEventListener('click', () => { showTab(id); if (id === 'pclinic') runClinic(); else if (id === 'pmusic') renderMusic(); else renderProd(); }); };
  mk('pclinic', 'クリニック', '歩幅・衝突・連続性・方向転換を診断します（仮想クリニック）');
  mk('pmusic', '音楽', '曲を読み込んで、カウントを曲に合わせます');
  mk('pprod', '制作表', 'セットごとのカウント・テンポ・リハ記号・小節・色・メモの表');
}

// ============================================================ 音楽: 読み込み・保存・解析
function syncForSave() { return st.sync ? {audio: st.sync.audio || null, bpm: st.sync.bpm, anchor: st.sync.anchor, ratio: st.sync.ratio, perBar: st.sync.perBar, latency: st.sync.latency, offset: st.sync.offset, beats: st.sync.beats} : null; }
function saveSync() { if (st.sync) J.meta.save(st.key, syncForSave()); else J.meta.clear(st.key); }
function recalcOffset() { if (st.sync && st.sync.beats && st.sync.beats.length) st.sync.offset = J.beatTime(st.sync.beats, st.sync.anchor || 0); }
async function decodeFile(buf) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OC) throw new Error('このブラウザは音声の読み込みに対応していません');
  const ctx = new OC(2, 1, 44100);
  return await new Promise((res, rej) => { const p = ctx.decodeAudioData(buf, res, rej); if (p && p.catch) p.catch(rej); });
}
async function loadAudioBlob(blob, name, opts) {
  opts = opts || {};
  st.busy = '曲を読み込んでいます…'; renderMusic();
  try {
    const ab = await blob.arrayBuffer();
    const buf = await decodeFile(ab.slice(0));
    st.buf = buf; st.player.buf = buf;
    const mono = J.mixMono(buf);
    st.peaks = {data: J.peaks(mono, buf.sampleRate, 200), perSec: 200};
    if (!opts.keepSync || !st.sync) {
      st.busy = 'テンポと拍を解析しています…'; renderMusic(); await new Promise(r => setTimeout(r, 40));
      const a = J.analyze(mono, buf.sampleRate);
      st.sync = {audio: {name, size: blob.size, duration: buf.duration}, bpm: a.bpm, confidence: a.confidence, anchor: 0, ratio: 1, perBar: 4, latency: 0, offset: a.beats[0] || 0, beats: a.beats, candidates: a.candidates};
      recalcOffset();
    } else st.sync.audio = {name, size: blob.size, duration: buf.duration};
    if (opts.store !== false) { try { await J.store.put(st.key, blob, name); } catch (e) { toast('曲をこの端末に保存できませんでした（今回の間だけ使えます）', 'info'); } }
    saveSync();
    if (!opts.quiet) toast(`曲を読み込みました（${fmt1(buf.duration)}秒・${st.sync.beats.length}拍・♩=${fmt1(st.sync.bpm)}）`, 'ok');
  } catch (e) { st.buf = null; st.peaks = null; st.player.buf = null; toast('曲を読み込めません: ' + (e && e.message || e), 'err'); }
  st.busy = ''; renderMusic(); drawWave(); syncBar();
}
async function restoreForShow() {
  const key = showKey(); if (key === st.key) return;
  st.key = key; st.buf = null; st.peaks = null; st.player.stop(); st.player.buf = null; st.sync = J.meta.load(key) || null;
  // .jk のコメント行に書いてある同期（別の端末で適用した offset など）
  if (!st.sync && typeof M !== 'undefined' && M) { const m = RP.meta.get(M.header, 'sync'); if (m) st.sync = {audio: m.audio || null, bpm: m.bpm || 0, anchor: m.anchor || 0, ratio: m.ratio || 1, perBar: m.perBar || 4, latency: 0, offset: m.offset || 0, beats: []}; }
  try { const rec = await J.store.get(key); if (rec && rec.blob) { await loadAudioBlob(rec.blob, rec.name, {keepSync: !!st.sync, store: false, quiet: true}); return; } } catch (e) { /* 保存先なし */ }
  renderMusic(); drawWave();
}
function pickAudio() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac'; inp.style.display = 'none'; document.body.appendChild(inp);
  inp.onchange = () => { const f = inp.files[0]; inp.remove(); if (f) { st.sync = null; loadAudioBlob(f, f.name); } };
  inp.click();
}
function removeAudio() {
  st.player.stop(); st.buf = null; st.peaks = null; st.player.buf = null; st.sync = null; J.meta.clear(st.key); J.store.del(st.key).catch(() => { /* なし */ });
  renderMusic(); drawWave(); syncBar(); toast('曲を外しました（ショーのテンポはそのままです）', 'info');
}
function exportSync() {
  if (!st.sync) { toast('先に曲を読み込んでください', 'info'); return; }
  const blob = new Blob([J.toJSON(st.sync)], {type: 'application/json'}), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = (showKey().replace(/\.jk$/i, '') || 'show') + '.sync.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast('同期ファイルを書き出しました', 'ok');
}
function importSync() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.style.display = 'none'; document.body.appendChild(inp);
  inp.onchange = async () => {
    const f = inp.files[0]; inp.remove(); if (!f) return;
    try { const s = J.fromJSON(await f.text()); const keepBuf = st.sync && st.sync.audio; st.sync = Object.assign(s, {audio: s.audio || keepBuf || null, bpm: s.bpm || 0}); recalcOffset(); if (!s.beats.length && s.offset) st.sync.offset = s.offset; saveSync(); renderMusic(); drawWave(); toast(`同期ファイルを読み込みました（${s.beats.length}拍）` + (st.buf ? '' : '。曲のファイルも選んでください'), 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  };
  inp.click();
}

// ---- 拍のタップ ----
function startTap() {
  if (!st.buf) { toast('先に曲を読み込んでください', 'info'); return; }
  if (typeof stopPlay === 'function') stopPlay();
  st.tap = {taps: [], t0: 0};
  st.player.play(0, 0, 1, () => { if (st.tap) endTap(false); });   // 曲の頭から（offset 0 = 曲の時間そのまま）
  st.tap.t0 = 0; renderMusic();
}
function tapNow() {
  if (!st.tap || !st.player.playing) { if (!st.tap) { startTap(); } return; }
  const m = st.player.showSec();               // offset 0 で再生しているので 曲の秒
  st.tap.taps.push(m); st.player.click && st.click && st.player.click(st.tap.taps.length % 4 === 1);
  const b = $('pw-tapbtn'); if (b) { b.dataset.n = st.tap.taps.length; b.textContent = `タップ！（${st.tap.taps.length}）`; }
}
function endTap(accept) {
  const tp = st.tap; st.tap = null; st.player.stop();
  if (accept && tp && tp.taps.length >= 4) {
    const r = J.fromTaps(tp.taps, {latency: st.sync ? st.sync.latency : 0}), beats = $('pw-tapreg') && $('pw-tapreg').checked ? J.regularize(r.beats) : r.beats;
    st.sync = Object.assign(st.sync || {audio: null, anchor: 0, ratio: 1, perBar: 4, latency: 0}, {beats, bpm: r.bpm, anchor: 0}); recalcOffset(); saveSync();
    toast(`タップした ${beats.length} 拍を使います（♩=${fmt1(r.bpm)}）`, 'ok');
  } else if (accept) toast('4回以上タップしてください', 'info');
  renderMusic(); drawWave();
}

// ---- カウントを曲に合わせる ----
function openTempoDialog() {
  if (!ready()) { toast('エラーを直してから使ってください', 'info'); return; }
  if (!st.sync || !st.sync.beats || st.sync.beats.length < 4) { toast('先に曲を読み込む（またはタップで拍を刻む）と使えます', 'info'); return; }
  const D = R.data;
  const calc = snap => J.buildTempoMap(D, {beats: st.sync.beats, anchor: st.sync.anchor || 0, ratio: st.sync.ratio || 1}, {snapInt: snap ? 0.5 : 0});
  const body = () => {
    const snap = $('pw-snap') && $('pw-snap').checked, m = calc(snap);
    const rows = D.sets.map((s, k) => {
      const cur = s.tempo || D.tempo, nw = m.tempos[k], r = m.drift.rows[k];
      return `<tr><td>${esc(s.name)}</td><td style="text-align:right">${fmt1(s.counts + s.hold)}</td><td style="text-align:right">${fmt2(cur)}</td><td style="text-align:right"><b>${nw == null ? '—' : fmt2(nw)}</b></td><td style="text-align:right;color:${Math.abs(r.ms) > 20 ? '#ff5a5a' : '#9aa6bd'}">${(r.ms >= 0 ? '+' : '') + fmt1(r.ms)}ms</td></tr>`;
    }).join('');
    return `<table class="pwtbl"><tr><th>セット</th><th>カウント</th><th>いまのテンポ</th><th>曲に合わせると</th><th>ずれ</th></tr>${rows}</table>`;
  };
  const d = dialog('カウントを音楽に合わせる', `<p class="mut">曲の拍の間隔に合わせて、セットごとのテンポ（♩=）を計算し直します。1カウントが曲の1拍${st.sync.ratio && st.sync.ratio !== 1 ? `（今は 1カウント = ${st.sync.ratio}拍）` : ''}になり、セットの切れ目が曲の拍にそろいます。隊形の中身（形・カウント数）は変わりません。</p>
    <label class="ck"><input type="checkbox" id="pw-snap"> テンポを整数に丸める（±0.5以内。ずれが少し増えます）</label><div id="pw-tbl" style="max-height:44vh;overflow:auto">${body()}</div>
    <p class="mut" id="pw-sum"></p>`, [
    {label: 'キャンセル'},
    {label: 'テンポを適用（元に戻せます）', pri: true, run: () => {
      const m = calc($('pw-snap').checked); applyTempoMap(m); },
    }]);
  const upd = () => { $('pw-tbl').innerHTML = body(); const m = calc($('pw-snap').checked); $('pw-sum').textContent = `曲の拍とのずれ: 最大 ${fmt1(m.drift.maxMs)}ms ／ ショー頭 = 曲の ${fmt2(m.offset)} 秒`; };
  d.querySelector('#pw-snap').onchange = upd; upd();
}
function applyTempoMap(m) {
  if (!ready()) return;
  let cur = m.showTempo; M.tempo = String(cur);
  M.sets.forEach((set, k) => {
    const t = m.tempos[k];
    if (t == null) return;
    if (Math.abs(t - cur) < 0.0051) set.tempo = null; else set.tempo = String(t);
    cur = t;
  });
  const s = st.sync;
  M.header = RP.meta.set(M.header, 'sync', {offset: Math.round(m.offset * 1000) / 1000, anchor: s.anchor || 0, ratio: s.ratio || 1, bpm: s.bpm ? Math.round(s.bpm * 100) / 100 : 0, audio: s.audio ? s.audio.name : '', perBar: s.perBar || 4});
  s.offset = m.offset; saveSync();
  edited(true);
  toast(`テンポを ${m.tempos.filter(v => v != null).length} セットに設定しました（曲とのずれ 最大 ${fmt1(m.drift.maxMs)}ms）。Ctrl+Z で元に戻せます`, 'ok');
}

// ============================================================ 音楽パネル
function renderMusic() {
  const p = $('pmusic'); if (!p) return;
  const s = st.sync, hasBuf = !!st.buf;
  let h = '<h3>音楽を読み込んで同期</h3>';
  h += `<div class="hint">曲（mp3・wav・m4a など）を読み込むと、波形がタイムラインに出て、再生のときに曲が鳴ります。曲は <b>この端末のブラウザ</b>に保存され、.jk には入りません（共有するときは曲のファイルも渡してください）。</div>`;
  h += `<div class="row"><button class="pwbtn pri" id="pw-pick" ${st.busy ? 'disabled' : ''}>${hasBuf ? '別の曲を選ぶ…' : '音楽ファイルを選ぶ…'}</button>${hasBuf ? '<button class="pwbtn" id="pw-rm">曲を外す</button>' : ''}</div>`;
  if (st.busy) h += `<div class="pwcard">${esc(st.busy)}</div>`;
  if (s && s.audio) h += `<div class="pwcard"><b>${esc(s.audio.name)}</b><div class="mut">${fmt1(s.audio.duration || 0)}秒 ${s.audio.size ? '・' + Math.round(s.audio.size / 1024) + 'KB' : ''}${hasBuf ? '' : '（この端末に曲がありません。「曲を選ぶ」で選び直してください）'}</div></div>`;
  if (s && ((s.beats && s.beats.length) || s.offset)) {
    h += `<h3>テンポと拍</h3><div class="row"><label>テンポ <input type="number" id="pw-bpm" step="0.1" min="30" max="300" value="${s.bpm ? fmt2(s.bpm) : ''}" style="width:84px"> BPM</label><button class="pwbtn" id="pw-half">÷2</button><button class="pwbtn" id="pw-dbl">×2</button><button class="pwbtn" id="pw-redo" ${hasBuf ? '' : 'disabled'}>拍を探し直す</button></div>`;
    h += `<div class="mut">見つけた拍: ${s.beats ? s.beats.length : 0} 個${s.confidence != null ? '（確からしさ ' + Math.round(s.confidence * 100) + '%）' : ''}。テンポが倍・半分に出たら ×2・÷2 を押してください。</div>`;
    h += `<h3>ショーの頭（カウント0）の位置</h3><div class="row"><label>曲の <input type="number" id="pw-off" step="0.01" value="${fmt2(s.offset || 0)}" style="width:92px"> 秒</label><button class="pwbtn" data-nudge="-0.1">−0.1</button><button class="pwbtn" data-nudge="-0.01">−0.01</button><button class="pwbtn" data-nudge="0.01">＋0.01</button><button class="pwbtn" data-nudge="0.1">＋0.1</button></div>`;
    h += `<div class="row"><label>頭にする拍の番号 <input type="number" id="pw-anchor" step="1" min="0" value="${s.anchor || 0}" style="width:70px"></label><label>1カウント = <select id="pw-ratio"><option value="0.5" ${s.ratio === 0.5 ? 'selected' : ''}>半拍</option><option value="1" ${!s.ratio || s.ratio === 1 ? 'selected' : ''}>1拍</option><option value="2" ${s.ratio === 2 ? 'selected' : ''}>2拍</option></select></label><label>1小節 <select id="pw-perbar">${[2, 3, 4, 5, 6, 7, 8].map(n => `<option ${n === (s.perBar || 4) ? 'selected' : ''}>${n}</option>`).join('')}</select> 拍</label></div>`;
    h += `<div class="mut">波形の縦線は曲の拍です。ショーのカウントに合っていなければ、下の「カウントを音楽に合わせる」でテンポを計算し直します。</div>`;
  }
  h += `<h3>拍をタップして刻む</h3><div class="hint">曲を聞きながら、拍に合わせてボタン（またはキー <b>T</b>）を押します。自動で拍が見つからない曲や、拍の位置を人の感覚で決めたいときに。</div>`;
  if (st.tap) h += `<div class="row"><button class="pwbtn pri" id="pw-tapbtn" style="min-width:150px;min-height:56px;font-size:16px">タップ！（${st.tap.taps.length}）</button><button class="pwbtn" id="pw-tapok">これで決める</button><button class="pwbtn" id="pw-tapno">やめる</button></div><div class="row"><label class="ck"><input type="checkbox" id="pw-tapreg" checked> 手拍子のぶれをならす</label></div>`;
  else h += `<div class="row"><button class="pwbtn" id="pw-tapstart" ${hasBuf ? '' : 'disabled'}>タップを始める（曲を頭から再生）</button><label>遅れ補正 <input type="number" id="pw-lat" value="${s ? s.latency || 0 : 0}" step="5" style="width:70px"> ms</label></div>`;
  h += `<h3>再生</h3><div class="row"><label class="ck"><input type="checkbox" id="pw-use" ${st.useMusic ? 'checked' : ''} ${hasBuf ? '' : 'disabled'}> 再生するとき曲を鳴らす（合成音のかわり）</label></div><div class="row"><label>音量 <input type="range" id="pw-vol" min="0" max="1" step="0.05" value="${st.vol}"></label></div><div class="mut">再生速度を変えると、曲も速さが変わります（音の高さも変わります）。</div>`;
  h += `<h3>カウントを音楽に合わせる</h3><div class="hint">各セットのテンポ（♩=）を、曲の拍に合わせて自動で決めます。適用前に、セットごとの新しいテンポと曲とのずれ（ms）を確認できます。</div><div class="row"><button class="pwbtn pri" id="pw-apply" ${s && s.beats && s.beats.length >= 4 ? '' : 'disabled'}>カウントを音楽に合わせる…</button></div>`;
  h += `<h3>同期ファイル</h3><div class="row"><button class="pwbtn" id="pw-exp" ${s ? '' : 'disabled'}>書き出す（.sync.json）</button><button class="pwbtn" id="pw-imp">読み込む</button></div><div class="mut">拍の位置とショーの頭の位置だけの小さなファイルです。動画に曲を混ぜるには <code>jinkei video show.jk --music 曲.mp3 --sync show.sync.json</code>。</div>`;
  p.innerHTML = h;
  const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
  on('pw-pick', pickAudio); on('pw-rm', removeAudio); on('pw-apply', openTempoDialog); on('pw-exp', exportSync); on('pw-imp', importSync);
  on('pw-tapstart', startTap); on('pw-tapbtn', tapNow); on('pw-tapok', () => endTap(true)); on('pw-tapno', () => endTap(false));
  on('pw-half', () => { scaleBeats(2); }); on('pw-dbl', () => { scaleBeats(0.5); });
  on('pw-redo', async () => { if (!st.buf) return; st.busy = '拍を探し直しています…'; renderMusic(); await new Promise(r => setTimeout(r, 40)); const a = J.analyze(J.mixMono(st.buf), st.buf.sampleRate); Object.assign(st.sync, {bpm: a.bpm, confidence: a.confidence, beats: a.beats, anchor: 0}); recalcOffset(); saveSync(); st.busy = ''; renderMusic(); drawWave(); });
  p.querySelectorAll('[data-nudge]').forEach(b => b.onclick = () => { s.offset = Math.round((s.offset + +b.dataset.nudge) * 1000) / 1000; saveSync(); renderMusic(); drawWave(); });
  const num = (id, f) => { const e = $(id); if (e) e.onchange = () => f(e); };
  num('pw-off', e => { s.offset = +e.value || 0; saveSync(); drawWave(); });
  num('pw-anchor', e => { s.anchor = Math.max(0, Math.round(+e.value || 0)); recalcOffset(); saveSync(); renderMusic(); drawWave(); });
  num('pw-ratio', e => { s.ratio = +e.value || 1; saveSync(); drawWave(); });
  num('pw-perbar', e => { s.perBar = +e.value || 4; saveSync(); drawWave(); });
  num('pw-lat', e => { if (s) { s.latency = +e.value || 0; saveSync(); } });
  num('pw-bpm', e => { const v = +e.value; if (v > 0 && s.bpm > 0 && s.beats && s.beats.length > 1) { const k = s.bpm / v, t0 = s.beats[0]; s.beats = s.beats.map(b => t0 + (b - t0) * k); s.bpm = v; recalcOffset(); saveSync(); renderMusic(); drawWave(); } });
  num('pw-use', e => { st.useMusic = e.checked; syncBar(); }); num('pw-vol', e => { st.vol = +e.value; st.player.setVolume(st.vol); });
}
function scaleBeats(f) {   // テンポの倍・半分: 拍を間引く／間に足す
  const s = st.sync; if (!s || !s.beats.length) return;
  if (f === 2) s.beats = s.beats.filter((_, i) => i % 2 === 0); else { const b = [], bs = s.beats; for (let i = 0; i < bs.length; i++) { b.push(bs[i]); if (i + 1 < bs.length) b.push((bs[i] + bs[i + 1]) / 2); } s.beats = b; }
  s.bpm = s.bpm / f; s.anchor = Math.round((s.anchor || 0) / f); recalcOffset(); saveSync(); renderMusic(); drawWave();
}

// ============================================================ 波形のストリップ（タイムライン）
function installWave() {
  const tl = $('tltrack'); if (!tl || $('pwwave')) return;
  const w = document.createElement('div'); w.id = 'pwwave'; w.setAttribute('aria-label', '曲の波形（クリック・ドラッグで再生位置を動かす）'); w.innerHTML = '<canvas></canvas><div id="pwwph"></div><span class="pwwl"></span>';
  tl.parentNode.insertBefore(w, tl);
  let drag = false;
  const seek = e => { if (!ready()) return; const lay = tlLayout(), ppc = tlPPC(lay), x = e.clientX - w.getBoundingClientRect().left + tl.scrollLeft; stopPlay(); drawAt(seekSnap(tOfU(x / ppc, lay))); };
  w.addEventListener('pointerdown', e => { drag = true; w.setPointerCapture(e.pointerId); seek(e); e.preventDefault(); });
  w.addEventListener('pointermove', e => { if (drag) seek(e); });
  w.addEventListener('pointerup', () => { drag = false; }); w.addEventListener('pointercancel', () => { drag = false; });
  tl.addEventListener('scroll', () => { w.scrollLeft = tl.scrollLeft; });
  if (window.ResizeObserver) new ResizeObserver(() => drawWave()).observe(tl);
}
let waveRaf = 0;
function drawWave() { cancelAnimationFrame(waveRaf); waveRaf = requestAnimationFrame(drawWaveNow); }
function drawWaveNow() {
  const w = $('pwwave'); if (!w) return;
  const show = !!(st.peaks && ready() && R.data.sets.length === M.sets.length);
  w.classList.toggle('on', show); if (!show) return;
  const D = R.data, lay = tlLayout(), ppc = tlPPC(lay), tl = $('tltrack'), W = Math.max(Math.ceil(lay.utot * ppc) + 2, tl.clientWidth), H = 42, dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = w.querySelector('canvas'); cv.width = Math.floor(W * dpr); cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const off = st.sync ? (st.sync.offset || 0) : 0, P = st.peaks.data, ps = st.peaks.perSec, nb = P.length / 2, mid = H / 2;
  // 各ピクセルが、曲のどの秒の範囲か
  const secAtX = x => J.secOfCount(D, tOfU(x / ppc, lay)) + off;
  g.fillStyle = '#4b6cb7';
  let prev = secAtX(0);
  for (let x = 0; x < W; x++) {
    const nx = secAtX(x + 1), a = Math.max(0, Math.floor(Math.min(prev, nx) * ps)), b = Math.min(nb - 1, Math.ceil(Math.max(prev, nx) * ps));
    prev = nx; if (b < a || a >= nb) continue;
    let mn = 0, mx = 0; for (let i = a; i <= b; i++) { if (P[i * 2] < mn) mn = P[i * 2]; if (P[i * 2 + 1] > mx) mx = P[i * 2 + 1]; }
    const y0 = mid - mx * (mid - 2), y1 = mid - mn * (mid - 2); g.fillRect(x, y0, 1, Math.max(1, y1 - y0));
  }
  // セットの境目
  g.fillStyle = '#ffffff22'; lay.segs.forEach(sg => g.fillRect(Math.round(sg.u0 * ppc), 0, 1, H));
  // 曲の拍（縦線）。小節の頭は太く
  const s = st.sync;
  if (s && s.beats && s.beats.length) {
    const per = s.perBar || 4, anc = s.anchor || 0;
    s.beats.forEach((b, i) => {
      const c = J.countOfSec(D, b - off), x = Math.round(uOfT(c, lay) * ppc + 1);
      if (x < -2 || x > W + 2 || c < -1 || c > lay.total + 1) return;
      const bar = ((i - anc) % per + per) % per === 0;
      g.fillStyle = bar ? '#ffd23fcc' : '#ffffff55'; g.fillRect(x, bar ? 0 : H * 0.55, 1, bar ? H : H * 0.45);
    });
    w.querySelector('.pwwl').textContent = `♪ ${s.audio ? s.audio.name : ''}  ♩≈${s.bpm ? fmt1(s.bpm) : '?'}`;
  }
  onPlayhead(playheadT());
}
function onPlayhead(t) {
  const w = $('pwwave'), ph = $('pwwph'); if (!w || !ph || !w.classList.contains('on') || !ready()) return;
  const lay = tlLayout(), ppc = tlPPC(lay); ph.style.left = (uOfT(t, lay) * ppc + 1) + 'px';
  const tl = $('tltrack'); if (Math.abs(w.scrollLeft - tl.scrollLeft) > 1) w.scrollLeft = tl.scrollLeft;
}

// ============================================================ 再生の操作バー（速度・ループ・コマ送り・ジョグ）
const SPEEDS = [[0.25, '0.25×'], [0.5, '0.5×'], [0.75, '0.75×'], [1, '1×'], [1.5, '1.5×'], [2, '2×'], [4, '高速 4×']];
function installBar() {
  const tb = $('tlbar'); if (!tb || $('pwbar')) return;
  const bar = document.createElement('div'); bar.id = 'pwbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', '再生の設定');
  bar.innerHTML = `<button id="pw-sb" title="1コマ戻る（, キーでも）" aria-label="1コマ戻る">◀ コマ</button><button id="pw-sf" title="1コマ進む（. キーでも）" aria-label="1コマ進む">コマ ▶</button>
    <label title="コマ送りの幅"><select id="pw-su" aria-label="コマ送りの幅"><option value="1">1カウント</option><option value="0.5">1/2</option><option value="0.25">1/4</option></select></label>
    <label>速度<select id="pw-sp" aria-label="再生の速さ">${SPEEDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
    <label>ループ<select id="pw-lp" aria-label="ループ"><option value="off">なし</option><option value="set">今のセット</option><option value="sel">選んだセット</option><option value="all">全体</option></select></label>
    <label id="pw-musiclbl" title="曲を読み込むと使えます"><input type="checkbox" id="pw-mu"> 曲つき</label>
    <span class="sp"></span><div id="pwjog" role="slider" aria-label="ジョグ（左右にドラッグして前後に動かす。はなすと慣性で少し進みます）" tabindex="0"></div>`;
  tb.parentNode.insertBefore(bar, tb.nextSibling);
  const opt = document.createElement('button'); opt.id = 'pwopt'; opt.type = 'button'; opt.textContent = '再生設定'; opt.title = '速度・ループ・コマ送り・ジョグ'; opt.setAttribute('aria-expanded', 'true');
  const sp = tb.querySelector('.sp'); tb.insertBefore(opt, sp ? sp : null);
  const vis = on => { bar.hidden = !on; opt.setAttribute('aria-expanded', String(on)); opt.classList.toggle('on', on); lsSet('jk_pw_bar', on ? '1' : '0'); };
  vis(st.barOn == null ? !mp() : st.barOn === '1'); opt.onclick = () => vis(bar.hidden);
  $('pw-sp').value = String(st.speed); $('pw-lp').value = st.loop; $('pw-su').value = String(st.stepU);
  $('pw-sp').onchange = e => { st.speed = +e.target.value; lsSet('jk_pw_speed', st.speed); };
  $('pw-lp').onchange = e => { st.loop = e.target.value; lsSet('jk_pw_loop', st.loop); };
  $('pw-su').onchange = e => { st.stepU = +e.target.value; lsSet('jk_pw_stepu', st.stepU); };
  $('pw-mu').onchange = e => { st.useMusic = e.target.checked; renderMusic(); };
  $('pw-sb').onclick = () => stepFrame(-1); $('pw-sf').onclick = () => stepFrame(1);
  installJog($('pwjog'));
  syncBar();
}
function syncBar() { const m = $('pw-mu'); if (!m) return; m.checked = st.useMusic && !!st.buf; m.disabled = !st.buf; const l = $('pw-musiclbl'); if (l) l.style.opacity = st.buf ? 1 : 0.5; const sp = $('pw-sp'); if (sp) sp.value = String(st.speed); const lp = $('pw-lp'); if (lp) lp.value = st.loop; }
// コマ送り: いまの位置を step の倍数にそろえて動かす
function stepFrame(dir) {
  if (!ready()) return;
  stopPlay(); const u = st.stepU || 1, t = playheadT(), nt = Math.max(0, Math.min(totalOf(R.data), (dir > 0 ? Math.floor(t / u + 1e-6) + 1 : Math.ceil(t / u - 1e-6) - 1) * u));
  drawAt(nt);
}
// ジョグ: 左右にドラッグした分だけ動かし、はなすと慣性で少し進む（スマホでも指で回す感覚）
function installJog(el) {
  let d = null, raf = 0, vel = 0;
  const PX = 14;   // 1カウントあたりのピクセル
  const move = dc => { const t = Math.max(0, Math.min(totalOf(R.data), playheadT() + dc)); drawAt(t); return t; };
  el.addEventListener('pointerdown', e => {
    if (!ready()) return; stopPlay(); cancelAnimationFrame(raf); el.setPointerCapture(e.pointerId); el.classList.add('on');
    d = {x: e.clientX, last: performance.now(), v: 0}; e.preventDefault();
  });
  el.addEventListener('pointermove', e => {
    if (!d) return; const now = performance.now(), dx = e.clientX - d.x, dc = dx / (e.shiftKey ? PX * 4 : PX); d.x = e.clientX;
    move(dc); const dt = Math.max(1, now - d.last); d.v = d.v * 0.6 + (dc / dt * 1000) * 0.4; d.last = now;
  });
  const end = () => {
    if (!d) return; vel = performance.now() - d.last > 120 ? 0 : d.v; d = null; el.classList.remove('on');
    const tick = () => { if (Math.abs(vel) < 0.05 || !ready()) return; vel *= 0.92; const t0 = playheadT(); move(vel / 60); const t1 = playheadT(); if (Math.abs(t1 - t0) < 1e-6) return; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { stepFrame(-1); e.preventDefault(); } else if (e.key === 'ArrowRight') { stepFrame(1); e.preventDefault(); } });
}

// ============================================================ 再生（速度・ループ・曲つき）。使わないときは editor.html の既存の再生に任せる
function loopRange(D, total) {
  if (st.loop === 'off') return null;
  const lay = tlLayout();
  if (st.loop === 'all') return [0, total];
  let ks = st.loop === 'sel' && setSel.size ? [...setSel].sort((a, b) => a - b) : [Math.min(curSet, D.sets.length - 1)];
  const a = D.sets[ks[0]], b = D.sets[ks[ks.length - 1]];
  return [ks[0] === 0 ? 0 : a.start, b.start + b.counts + b.hold];
}
function play(D, t0, total) {
  const music = st.useMusic && st.buf && st.sync && st.player;
  const lr = loopRange(D, total);
  if (!music && st.speed === 1 && !lr) return false;
  stop(true);
  let t = t0;
  if (lr && (t < lr[0] - 1e-6 || t >= lr[1] - 1e-6)) t = lr[0];
  const run = st.run = {D, total, lr, speed: st.speed, music: !!music, base: t, wall: performance.now(), sec0: J.secOfCount(D, t), raf: 0, id: Math.random()};
  const startAudio = () => {
    run.wall = performance.now(); run.sec0 = J.secOfCount(D, run.base); run.speed = st.speed;
    if (run.music) { st.player.setVolume(st.vol); st.player.play(run.sec0, st.sync.offset || 0, run.speed, null); }
    else jkAudio.play(D, run.base, run.speed);
  };
  const countNow = () => run.music && st.player.playing ? J.countOfSec(D, st.player.showSec()) : J.countOfSec(D, run.sec0 + (performance.now() - run.wall) / 1000 * run.speed);
  startAudio();
  const frame = () => {
    if (st.run !== run || !playing) return;
    if (run.speed !== st.speed) { run.base = Math.max(0, countNow()); startAudio(); }
    let c = Math.max(run.base, countNow());
    if (run.lr && c >= run.lr[1] - 1e-6) { run.base = run.lr[0]; startAudio(); c = run.base; }
    else if (c >= total) { drawAt(total); stopPlay(); return; }
    drawAt(c); run.raf = requestAnimationFrame(frame);
  };
  run.raf = requestAnimationFrame(frame);
  return true;
}
function stop(quiet) {
  const r = st.run; st.run = null; if (r) cancelAnimationFrame(r.raf);
  if (st.player && st.player.playing && !st.tap) st.player.stop();
}
function stopPlay() { if (typeof window.stopPlay === 'function') window.stopPlay(); }

// ============================================================ 仮想クリニック
const CATN = {stride: ['歩幅', '1カウントあたりの移動量（8 to 5 換算）'], collision: ['衝突', '接近・ぶつかり'], continuity: ['連続性', '飛び・交差・速さの急変・場外'], direction: ['方向転換', '急な反転・後ろ向きの高速移動']};
let clinicCat = 'all';
function clinicParams() { return {maxstep: typeof M !== 'undefined' && M ? M.maxstep : '', clearance: R.data.clearance, turnDeg: +lsGet('jk_pw_turn') || 135}; }
function runClinic(force) {
  const p = $('pclinic'); if (!p) return;
  if (!ready()) { p.innerHTML = '<div class="hint">エラーを直すと診断できます。</div>'; return; }
  const D = R.data, key = D.sets.length + ':' + D.performers.length + ':' + JSON.stringify(D.sets.map(s => [s.counts, s.hold, s.tempo])) + ':' + JSON.stringify(clinicParams());
  const t0 = performance.now();
  st.clinic = C.analyze(D, clinicParams()); st.clinicMs = performance.now() - t0;
  renderClinic();
}
function scoreCls(v) { return v >= 80 ? 'g' : v >= 55 ? 'y' : 'r'; }
function renderClinic() {
  const p = $('pclinic'), r = st.clinic; if (!p || !r) return;
  const D = R.data, S = r.stats, hmax = Math.max(1, ...S.hist.map(h => h.n));
  const lim = S.limitText;
  let h = `<h3>仮想クリニック</h3><div class="pwcard pwscore"><div class="big ${scoreCls(r.score)}" id="pw-score">${r.score}</div><div><b>総合スコア（100点満点）</b><div class="mut">重大 ${r.counts.bad}・注意 ${r.counts.warn}・参考 ${r.counts.info}／ ${S.moves} 回の移動を診断（${fmt1(st.clinicMs)}ms）</div></div></div>`;
  h += `<div class="pwcats">${Object.keys(CATN).map(c => { const n = r.cats[c].bad + r.cats[c].warn + r.cats[c].info; return `<button class="pwcat ${clinicCat === c ? 'on' : ''}" data-cat="${c}"><span class="n" style="color:${r.cats[c].bad ? '#ff5a5a' : r.cats[c].warn ? '#ffd23f' : '#4cd964'}">${r.cats[c].score}</span><b>${CATN[c][0]}</b><span>${n ? `重大${r.cats[c].bad}・注意${r.cats[c].warn}・参考${r.cats[c].info}` : '問題なし'}</span></button>`; }).join('')}</div>`;
  h += `<div class="row"><label>歩幅の上限 <input type="text" id="pw-lim" value="${esc(M.maxstep || '')}" placeholder="${esc(lim)}" style="width:130px" title="${S.fb ? '「N to 5」の N（6 など）' : '1カウントの m（0.8 など）'}。空欄は既定"></label><label>方向転換のしきい値 <input type="number" id="pw-turn" value="${clinicParams().turnDeg}" min="60" max="180" step="5" style="width:70px">°</label><button class="pwbtn" id="pw-rerun">診断し直す</button></div>`;
  h += `<h3>歩幅（Stride）</h3><div class="mut">上限 ${esc(lim)}。平均 ${esc(S.perText(S.mean))}・95% ${esc(S.perText(S.p95))}・最大 ${esc(S.perText(S.max))}</div>`;
  h += `<div class="pwhist">${S.hist.map(b => `<span>${esc(b.label)}</span><span><i class="${b.id === 'run' ? 'bad' : ''}" style="width:${Math.round(b.n / hmax * 100)}%"></i></span><b>${b.n}</b>`).join('')}</div><div class="mut" style="font-size:11px">横軸: 5m（5ヤード）を何カウントで歩く速さか。数が小さいほど大股。</div>`;
  if (S.worst.length) h += `<div class="mut" style="margin-top:6px">大股トップ ${Math.min(5, S.worst.length)}</div>` + S.worst.slice(0, 5).map(m => `<button class="pwfind" data-jump='${JSON.stringify({set: m.k, at: D.sets[m.k].start + m.wait, who: [m.i]})}'><span class="sv ${m.per > S.limit ? 'bad' : m.per > S.limit * 0.9 ? 'warn' : 'info'}">${Math.round(m.per / S.limit * 100)}</span><span><b>${esc(D.performers[m.i].id)}</b> セット${esc(D.sets[m.k].name)}: ${esc(S.perText(m.per))}<small>${fmt1(m.moved)}${S.unit}を${fmt1(m.dur)}カウント（上限の ${Math.round(m.per / S.limit * 100)}%）</small></span></button>`).join('');
  const list = r.findings.filter(f => clinicCat === 'all' || f.cat === clinicCat);
  h += `<h3>指摘（${list.length}件）${clinicCat !== 'all' ? ` <button class="pwbtn" id="pw-all" style="padding:2px 8px">すべて表示</button>` : ''}</h3>`;
  if (!list.length) h += '<div style="color:var(--ok,#4cd964)">✓ ここには問題がありません</div>';
  const SV = {bad: ['!', '重大'], warn: ['△', '注意'], info: ['i', '参考']};
  h += list.slice(0, 200).map((f, i) => `<button class="pwfind" data-i="${r.findings.indexOf(f)}"><span class="sv ${f.sev}" title="${SV[f.sev][1]}">${SV[f.sev][0]}</span><span><b>${esc(f.title)}</b>　${esc(f.msg)}<small>セット${esc(D.sets[f.set].name)}・${fmt1(f.at)}カウント${f.who && f.who.length ? '・' + f.who.slice(0, 4).map(i => esc(D.performers[i].id)).join('、') + (f.who.length > 4 ? ' ほか' : '') : ''} → タップで移動</small></span></button>`).join('');
  if (list.length > 200) h += `<div class="mut">ほか ${list.length - 200} 件（重大なものから先に並べています）</div>`;
  p.innerHTML = h;
  p.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { clinicCat = clinicCat === b.dataset.cat ? 'all' : b.dataset.cat; renderClinic(); });
  const all = $('pw-all'); if (all) all.onclick = () => { clinicCat = 'all'; renderClinic(); };
  p.querySelectorAll('[data-i]').forEach(b => b.onclick = () => jumpTo(r.findings[+b.dataset.i]));
  p.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => jumpTo(JSON.parse(b.dataset.jump)));
  $('pw-rerun').onclick = () => runClinic(true);
  $('pw-turn').onchange = e => { lsSet('jk_pw_turn', e.target.value); runClinic(true); };
  $('pw-lim').onchange = e => { M.maxstep = e.target.value.trim() === '' ? '' : e.target.value.trim(); edited(true); };
}
function jumpTo(f) {
  if (!ready() || !f) return;
  stopPlay(); playT = null; curSet = Math.max(0, Math.min(f.set, R.data.sets.length - 1)); curStmt = -1; tlFocus = false; setSel.clear();
  sel = new Set((f.who || []).filter(i => i >= 0 && i < R.data.performers.length));
  refresh(true); updateSel();
  const s = R.data.sets[curSet];
  if (f.at != null && Math.abs(f.at - (s.start + s.counts)) > 1e-6) drawAt(f.at); else drawAt(s.start + s.counts);
  if (f.msg) $('info').textContent = f.msg;
  if (window.jkSheet && mp()) window.jkSheet.set('peek', true);
}

// ============================================================ 制作表（プロダクションシート）とカウント編集
function setMetaOf(k) { return RP.meta.get(M.sets[k].note, 'set') || {}; }
function setMetas() { return M.sets.map((_, k) => setMetaOf(k)); }
function writeSetMeta(k, patch) { const cur = setMetaOf(k), nw = Object.assign({}, cur, patch); M.sets[k].note = RP.meta.set(M.sets[k].note, 'set', nw); }
function renderProd() {
  const p = $('pprod'); if (!p) return;
  if (!ready()) { p.innerHTML = '<div class="hint">エラーを直すと表示できます。</div>'; return; }
  const D = R.data, tm = RP.showSecs(D), mt = sh.meta(), tot = D.sets.reduce((a, s) => a + s.counts + s.hold, 0);
  let h = `<h3>制作表（プロダクションシート）</h3><div class="hint">セットごとに、リハーサル記号・曲の小節番号・ページタブの色・メモを書き込めます。これらは .jk のコメント行（<code># @jk</code>）に入り、セットを動かすと一緒に動きます。</div>`;
  h += `<div class="row"><b>全${D.sets.length}セット・${fmt1(tot)}カウント・${RP.mmss(tm.total)}</b><button class="pwbtn" id="pw-cnt">カウント編集…</button><button class="pwbtn pri" id="pw-pprint">印刷</button><button class="pwbtn" id="pw-pcsv">CSVでコピー</button></div>`;
  h += `<div style="overflow-x:auto"><table class="pwtbl"><thead><tr><th>セット</th><th>カウント</th><th>ホールド</th><th>テンポ</th><th>時刻</th><th>リハ</th><th>小節</th><th>色</th><th>メモ</th></tr></thead><tbody>`;
  D.sets.forEach((s, k) => {
    const m = setMetaOf(k), ms = M.sets[k];
    h += `<tr data-k="${k}"><td class="k"><a href="#" data-go="${k}" style="color:inherit">${esc(s.name)}</a></td><td>${k ? `<input data-f="counts" value="${esc(ms.counts)}" inputmode="decimal" style="width:54px">` : '—'}</td><td><input data-f="hold" value="${esc(ms.hold)}" inputmode="decimal" style="width:54px"></td><td><input data-f="tempo" value="${esc(ms.tempo == null ? '' : ms.tempo)}" placeholder="${fmt1(s.tempo || D.tempo)}" inputmode="decimal" style="width:62px"></td><td class="mut" style="white-space:nowrap">${RP.mmss(tm.per[k].from)}</td><td><input data-m="r" value="${esc(m.r || '')}" style="width:50px" maxlength="8"></td><td><input data-m="m" value="${esc(m.m || '')}" style="width:70px" maxlength="16"></td><td><input type="color" data-m="c" value="${esc(m.c || '#4b6cb7')}" data-set="${m.c ? 1 : 0}"></td><td><input data-m="n" value="${esc(m.n || '')}" style="min-width:110px"></td></tr>`;
  });
  h += `</tbody></table></div><h3>表紙の情報</h3><div class="row"><label>題名 <input type="text" id="pw-t" value="${esc(mt.title || '')}" placeholder="${esc(D.name)}" style="width:170px"></label><label>会場 <input type="text" id="pw-v" value="${esc(mt.venue || '')}" style="width:150px"></label></div><div class="row"><label>日付 <input type="text" id="pw-d" value="${esc(mt.date || '')}" placeholder="2026-12-01" style="width:130px"></label><label>団体・作者 <input type="text" id="pw-b" value="${esc(mt.by || '')}" style="width:150px"></label></div><div class="row"><label style="flex:1">メモ（表紙に載ります）<br><textarea id="pw-memo" rows="2" style="width:100%;background:#12151a;color:inherit;border:1px solid #333a48;border-radius:6px;padding:6px">${esc(mt.memo || '')}</textarea></label></div>`;
  p.innerHTML = h;
  p.querySelectorAll('[data-go]').forEach(a => a.onclick = e => { e.preventDefault(); setCurrentSet(+a.dataset.go); refresh(true); });
  p.querySelectorAll('tr[data-k] input[data-f]').forEach(inp => inp.onchange = () => {
    const k = +inp.closest('tr').dataset.k, f = inp.dataset.f, v = inp.value.trim();
    if (f === 'tempo') M.sets[k].tempo = v === '' ? null : String(numOf(v));
    else { const n = numOf(v); if (!(n >= 0)) { inp.value = M.sets[k][f]; return; } M.sets[k][f] = String(n); }
    edited(true);
  });
  p.querySelectorAll('tr[data-k] input[data-m]').forEach(inp => inp.onchange = () => { const k = +inp.closest('tr').dataset.k; writeSetMeta(k, {[inp.dataset.m]: inp.value.trim()}); edited(false); inp.dataset.set = '1'; renderTimelineMarks(); });
  const showFields = {pw_t: 'title', pw_v: 'venue', pw_d: 'date', pw_b: 'by', pw_memo: 'memo'};
  Object.keys(showFields).forEach(id => { const e = $(id.replace('_', '-')); if (e) e.onchange = () => { M.header = RP.meta.set(M.header, 'show', Object.assign({}, sh.meta(), {[showFields[id]]: e.value.trim()})); edited(false); }; });
  $('pw-cnt').onclick = openCountEditor; $('pw-pprint').onclick = () => openReports('prod'); $('pw-pcsv').onclick = () => copyCsv();
}
function copyCsv() {
  const D = R.data, tm = RP.showSecs(D), mm = setMetas();
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['セット', 'カウント', 'ホールド', 'テンポ', '開始カウント', '時刻', 'リハ', '小節', '色', 'メモ'].map(q).join(',')].concat(D.sets.map((s, k) => [s.name, s.counts, s.hold, s.tempo || D.tempo, s.start, RP.mmss(tm.per[k].from), mm[k].r, mm[k].m, mm[k].c, mm[k].n].map(q).join(',')));
  const txt = rows.join('\n');
  (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('表をコピーしました（表計算ソフトに貼り付けできます）', 'ok'), () => { dialog('CSV', `<textarea readonly style="min-height:240px">${esc(txt)}</textarea>`, [{label: '閉じる'}]); });
}
function renderTimelineMarks() {
  if (!ready()) return;
  document.querySelectorAll('#tltrack .tlb').forEach(b => { const k = +b.dataset.k, m = M.sets[k] ? setMetaOf(k) : {}; if (m.c) { b.dataset.pwc = '1'; b.style.setProperty('--pwc', m.c); } else { delete b.dataset.pwc; b.style.removeProperty('--pwc'); } });
}
// カウント編集: いまの位置にNカウントを入れる／抜く（あとのセットは自動でずれる）
function openCountEditor() {
  if (!ready()) return;
  const D = R.data, t = playheadT(), k = jkSetAt(D, t), s = D.sets[k], tot = D.sets.reduce((a, x) => a + x.counts + x.hold, 0);
  const inHold = t >= s.start + s.counts - 1e-9;
  const d = dialog('カウント編集', `<div class="pwcard"><b>ショー全体: ${fmt1(tot)} カウント（${RP.mmss(RP.showSecs(D).total)}）</b><div class="mut">いまの位置: セット ${esc(s.name)}・${fmt1(t)} カウント目（${inHold ? 'ホールドの中' : '移動の途中'}）</div></div>
    <div class="row"><label>カウント数 <input type="number" id="pw-cn" value="8" min="0.5" step="0.5" style="width:84px"></label></div>
    <div class="row"><button class="pwbtn pri" id="pw-ins">いまの位置に入れる（＋）</button><button class="pwbtn" id="pw-del">いまの位置から抜く（−）</button></div>
    <div class="mut">移動の途中なら、そのセットの移動カウントが増減します（動きがゆっくり／速くなります）。ホールドの中なら、ホールドが増減します。あとのセットは自動でずれます。<br>セットとセットの間に空白（ホールド）を入れたいときは、前のセットのホールドを増やします。</div>
    <div class="row"><label>全体を <input type="number" id="pw-to" value="${fmt1(tot)}" step="1" style="width:84px"> カウントにそろえる（最後のセットのホールドで調整）</label><button class="pwbtn" id="pw-fit">そろえる</button></div>`, [{label: '閉じる'}]);
  const apply = sign => {
    const n = Math.abs(+d.querySelector('#pw-cn').value) * sign; if (!n) return;
    const ms = M.sets[k]; let field = inHold || k === 0 ? 'hold' : 'counts';
    const cur = numOf(ms[field]) || 0, nv = cur + n;
    if (nv < 0) { toast(`これ以上は抜けません（今 ${fmt1(cur)}）`, 'info'); return; }
    if (field === 'counts' && nv < 0.5) { toast('移動のカウントは 0.5 以上にしてください', 'info'); return; }
    ms[field] = String(Math.round(nv * 100) / 100); edited(true); d.close(); toast(`セット ${s.name} の${field === 'hold' ? 'ホールド' : '移動'}を ${n > 0 ? '+' : ''}${n} カウントしました`, 'ok');
  };
  d.querySelector('#pw-ins').onclick = () => apply(1); d.querySelector('#pw-del').onclick = () => apply(-1);
  d.querySelector('#pw-fit').onclick = () => {
    const to = +d.querySelector('#pw-to').value, diff = to - tot, last = M.sets[M.sets.length - 1], cur = numOf(last.hold) || 0;
    if (!isFinite(to) || cur + diff < 0) { toast('最後のセットのホールドだけでは足りません', 'info'); return; }
    last.hold = String(Math.round((cur + diff) * 100) / 100); edited(true); d.close(); toast(`全体を ${fmt1(to)} カウントにしました`, 'ok');
  };
}

// ============================================================ レポートと印刷
function ensurePrintCss() {
  if (window.jkField) { let a = $('jkprintcss'); if (!a) { a = document.createElement('style'); a.id = 'jkprintcss'; a.textContent = jkField.PRINT_CSS; document.head.appendChild(a); } }
  let b = $('jkprintcss2'); if (!b) { b = document.createElement('style'); b.id = 'jkprintcss2'; b.textContent = RP.CSS + `
@media print{html{color-scheme:light!important;background:#fff!important}#print .rp .rpg{padding:0!important;width:auto!important;min-height:0!important;overflow:visible!important}
#print .rp .rpg.a4p{page:jka4p}#print .rp .rpg.a4l{page:jka4l}#print .rp .rpg.a5{page:jka5}
#print .rp .sheet2{page:jkbk;width:297mm;height:210mm;margin:0;overflow:hidden}#print .rp .sheet2 .rpg{padding:8mm!important;width:148.5mm!important;height:210mm!important;overflow:hidden!important;page:auto}
#print .rp .foot{position:static;margin-top:4mm}}
@page jka4p{size:A4 portrait;margin:10mm}@page jka4l{size:A4 landscape;margin:8mm}@page jka5{size:A5 portrait;margin:8mm}@page jkbk{size:A4 landscape;margin:0}`; document.head.appendChild(b); }
}
function printHtml(html) {
  ensurePrintCss(); const box = $('print'); if (!box) return;
  box.innerHTML = html;
  const done = () => { box.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 50);
}
function pagesBase() {
  const saved = lsGet('jk_pw_pages'); if (saved) return saved;
  return /github\.io$/.test(location.hostname) ? location.origin + location.pathname.replace(/[^/]*$/, '') : PAGES_URL;
}
const DEF_REP = {cover: true, cast: true, director: true, perf: true, charts: false, prod: false, size: 'a5', who: 'all', qr: true, every: 0, sets: ''};
function parseSets(txt, n) {
  const out = new Set(); (txt || '').split(/[,、\s]+/).filter(Boolean).forEach(tok => { const m = /^(\d+)\s*[-〜~]\s*(\d+)$/.exec(tok); if (m) for (let i = +m[1]; i <= +m[2]; i++) out.add(i - 1); else if (/^\d+$/.test(tok)) out.add(+tok - 1); });
  return [...out].filter(i => i >= 0 && i < n).sort((a, b) => a - b);
}
async function buildReports(o) {
  const D = R.data, meta = {show: sh.meta(), cast: sh.cast(), pcmember: RP.meta.get(M.header, 'pcmember') || {}}, setMeta = setMetas(), parts = [], stamp = new Date().toLocaleDateString('ja-JP');
  const base = {meta, setMeta, stamp, model: M};
  let share = null;
  if (o.qr && (o.cover || o.perf)) { const sl = await RP.shareLinks(currentSource(), o.pages || pagesBase()); share = sl; }
  if (o.cover) parts.push(RP.coverSheet(D, Object.assign({share}, base)));
  if (o.cast) parts.push(RP.castSheet(D, base));
  if (o.director) parts.push(RP.directorReport(D, base));
  if (o.perf) {
    let who = null;
    if (o.who === 'sel' && sel.size) who = [...sel].sort((a, b) => a - b); else if (/^sec:/.test(o.who)) { const si = +o.who.slice(4); who = D.performers.map((p, i) => p.sec === si ? i : -1).filter(i => i >= 0); }
    parts.push(RP.performerSheets(D, Object.assign({share: o.qr ? share : null, size: o.size === 'a4' ? 'a4' : 'a5', booklet: o.size === 'booklet', who}, base)));
  }
  if (o.charts) { const ks = parseSets(o.sets, D.sets.length); parts.push(RP.charts(D, Object.assign({sets: ks.length ? ks : null, every: +o.every || 0}, base))); }
  if (o.prod) parts.push(RP.productionSheet(D, setMetas(), base));
  return {html: parts.join(''), share};
}
function openReports(preset) {
  if (!ready()) { toast('エラーを直してから使ってください', 'info'); return; }
  const D = R.data;
  let o = Object.assign({}, DEF_REP, st.reportOpts || {});
  if (preset === 'director') o = Object.assign({}, o, {cover: false, cast: false, director: true, perf: false, charts: false, prod: false});
  else if (preset === 'prod') o = Object.assign({}, o, {cover: false, cast: false, director: false, perf: false, charts: false, prod: true});
  else if (preset === 'perf') o = Object.assign({}, o, {cover: false, cast: false, director: false, perf: true, charts: false, prod: false});
  const secOpts = D.sections.map((s, i) => `<option value="sec:${i}" ${o.who === 'sec:' + i ? 'selected' : ''}>パート: ${esc(s.label)}</option>`).join('');
  const d = dialog('レポートと冊子・QR', `
    <fieldset><legend>入れるもの</legend>
      <label class="ck"><input type="checkbox" id="pw-r-cover" ${o.cover ? 'checked' : ''}> 表紙（題名・会場・日付・人数・長さ）</label>
      <label class="ck"><input type="checkbox" id="pw-r-cast" ${o.cast ? 'checked' : ''}> 名簿（人・パート・楽器・名前・最初の位置）</label>
      <label class="ck"><input type="checkbox" id="pw-r-director" ${o.director ? 'checked' : ''}> 指導者レポート（セットごとに、パートの動きを日本語で）</label>
      <label class="ck"><input type="checkbox" id="pw-r-perf" ${o.perf ? 'checked' : ''}> 個人ドリルブック（1人1ページ・自分の位置と歩数）</label>
      <label class="ck"><input type="checkbox" id="pw-r-charts" ${o.charts ? 'checked' : ''}> 隊形図（セットごと）</label>
      <label class="ck"><input type="checkbox" id="pw-r-prod" ${o.prod ? 'checked' : ''}> 制作表（セット・テンポ・リハ記号・小節・メモ）</label>
    </fieldset>
    <fieldset><legend>個人ドリルブック</legend>
      <div class="row"><label>用紙 <select id="pw-r-size"><option value="a5" ${o.size === 'a5' ? 'selected' : ''}>A5（1人1ページ）</option><option value="a4" ${o.size === 'a4' ? 'selected' : ''}>A4（1人1ページ・大きく）</option><option value="booklet" ${o.size === 'booklet' ? 'selected' : ''}>冊子（A4横に2面付け・中綴じ）</option></select></label>
      <label>対象 <select id="pw-r-who"><option value="all">全員（${D.performers.length}人）</option><option value="sel" ${o.who === 'sel' ? 'selected' : ''} ${sel.size ? '' : 'disabled'}>選んだ人（${sel.size}人）</option>${secOpts}</select></label></div>
      <label class="ck"><input type="checkbox" id="pw-r-qr" ${o.qr ? 'checked' : ''}> QRコードを付ける（スマホで読むと自分のシートが開く）</label>
      <div class="row"><label>QRのリンク先 <input type="text" id="pw-r-pages" value="${esc(pagesBase())}" style="width:min(340px,70vw)"></label></div>
      <div class="mut" id="pw-r-qrinfo">…</div></fieldset>
    <fieldset><legend>隊形図の範囲</legend><div class="row"><label>セット <input type="text" id="pw-r-sets" value="${esc(o.sets)}" placeholder="空欄＝全部 / 1-5, 8" style="width:150px"></label><label>途中経過 <select id="pw-r-every"><option value="0">なし</option>${[2, 4, 8].map(n => `<option value="${n}" ${+o.every === n ? 'selected' : ''}>${n}カウントごと</option>`).join('')}</select></label></div></fieldset>
    <div class="row"><button class="pwbtn" id="pw-r-roster">名簿の名前を入力…</button><button class="pwbtn" id="pw-r-info">表紙の情報（会場・日付）…</button></div>`, [
    {label: '閉じる'}, {label: 'プレビュー', id: 'pw-r-prev', keep: true, run: d => showReportPreview(read(d))}, {label: '印刷 / PDFに保存', pri: true, id: 'pw-r-print', run: async d => { const oo = read(d); const b = await buildReports(oo); if (!b.html) { toast('入れるものを選んでください', 'info'); return false; } printHtml(b.html); }}]);
  const read = dd => { const g = id => dd.querySelector('#' + id); const oo = {cover: g('pw-r-cover').checked, cast: g('pw-r-cast').checked, director: g('pw-r-director').checked, perf: g('pw-r-perf').checked, charts: g('pw-r-charts').checked, prod: g('pw-r-prod').checked, size: g('pw-r-size').value, who: g('pw-r-who').value, qr: g('pw-r-qr').checked, pages: g('pw-r-pages').value.trim(), every: g('pw-r-every').value, sets: g('pw-r-sets').value}; st.reportOpts = Object.assign({}, oo); if (oo.pages) lsSet('jk_pw_pages', oo.pages); return oo; };
  d.querySelector('#pw-r-who').value = o.who;
  RP.shareLinks(currentSource(), pagesBase()).then(sl => { const e = d.querySelector('#pw-r-qrinfo'); if (e) e.textContent = sl.tooBig ? `このショーは大きい（圧縮後 ${sl.bytes}バイト）ので、QRにはリンク先と人のIDだけを入れます。受け取った人は .jk ファイルを開くと自分のシートが出ます。` : `ショー全体（圧縮後 ${sl.bytes}バイト）をQRに入れます。ネットにつながなくても、読み取ったページで自分のシートが開きます。`; });
  d.querySelector('#pw-r-roster').onclick = () => openRoster();
  d.querySelector('#pw-r-info').onclick = () => { d.close(); openPane('pprod'); };
}
function openRoster() {
  if (!ready()) return;
  const D = R.data, cast = sh.cast();
  const d = dialog('名簿の名前', `<div class="mut">1行に「ID 名前」。空欄の人は名前なしで印刷されます。</div><textarea id="pw-ro" spellcheck="false" style="min-height:300px">${D.performers.map(p => p.id + ' ' + (cast[p.id] || '')).join('\n')}</textarea>`, [{label: 'キャンセル'}, {label: '保存', pri: true, run: dd => {
    const o = {}; dd.querySelector('#pw-ro').value.split('\n').forEach(l => { const m = /^\s*(\S+)\s+(.+?)\s*$/.exec(l); if (m && D.performers.some(p => p.id === m[1])) o[m[1]] = m[2]; });
    M.header = RP.meta.set(M.header, 'cast', o); edited(false); toast(`${Object.keys(o).length}人の名前を保存しました（.jk のコメント行）`, 'ok');
  }}]);
}
async function showReportPreview(o) {
  const b = await buildReports(o); if (!b.html) { toast('入れるものを選んでください', 'info'); return; }
  ensurePrintCss();
  const pv = document.createElement('dialog'); pv.className = 'pwview';
  pv.innerHTML = `<div class="pwpv" style="position:static;height:100%"><div class="pwpvh"><b>プレビュー</b><button class="pwbtn pri" id="pw-pv-print">印刷 / PDFに保存</button><button class="pwbtn" id="pw-pv-close">閉じる</button></div><div class="pages">${b.html}</div></div>`;
  document.body.appendChild(pv); pv.showModal();
  pv.addEventListener('close', () => pv.remove());
  pv.querySelector('#pw-pv-close').onclick = () => pv.close();
  pv.querySelector('#pw-pv-print').onclick = () => { pv.close(); printHtml(b.html); };
}

// ============================================================ 印刷メニューに足す
function printMenu(m) {
  if (m.querySelector('.pwsep')) return;
  const sep = document.createElement('div'); sep.className = 'pwsep'; m.appendChild(sep);
  const add = (label, sub, f) => { const b = document.createElement('button'); b.innerHTML = `${label}<small>${sub}</small>`; b.onclick = () => { m.hidden = true; f(); }; m.appendChild(b); };
  add('レポートと冊子・QR…', '表紙・名簿・指導者レポート・個人ドリルブック（A5/A4/冊子）', () => openReports());
  add('指導者レポート', 'セットごとに、パートの動きを日本語で', () => openReports('director'));
  add('制作表', 'セット・テンポ・リハ記号・小節・メモ', () => openReports('prod'));
}

// ============================================================ QRで開く、読み取り専用の個人シート
let sharedDone = false;
async function maybeShared() {
  if (sharedDone) return; sharedDone = true;
  const q = new URLSearchParams(location.search);
  if (!q.get('performer') && !/(^#|&)jk=/.test(location.hash)) return;
  const sh0 = await RP.parseShare(location.search, location.hash);
  openViewer(sh0);
}
async function compileSource(src) { const r = await fetch('/api/compile', {method: 'POST', body: src}).then(r => r.json()); if (!r.ok) throw new Error((r.error && r.error.msg) || 'ショーを読めません'); return r; }
function openViewer(info) {
  ensurePrintCss();
  const d = document.createElement('dialog'); d.className = 'pwview'; d.id = 'pw-viewer';
  d.innerHTML = `<div class="pwpv" style="position:static;height:100%"><div class="pwpvh"><b id="pwv-title">個人シート</b><select id="pwv-who" aria-label="人を選ぶ"></select><button class="pwbtn" id="pwv-print">印刷</button><button class="pwbtn" id="pwv-edit" hidden>エディタで開く</button><button class="pwbtn" id="pwv-close">閉じる</button></div><div class="pages rp" id="pwv-body"></div></div>`;
  document.body.appendChild(d); d.showModal(); d.addEventListener('close', () => { d.remove(); try { history.replaceState(null, '', location.pathname); } catch (e) { /* */ } });
  const body = d.querySelector('#pwv-body'), selWho = d.querySelector('#pwv-who');
  let D = null, src = info.source;
  d.querySelector('#pwv-close').onclick = () => d.close();
  d.querySelector('#pwv-print').onclick = () => { d.close(); const i = selWho.selectedIndex; printHtml(RP.performerSheets(D, {who: [i], size: 'a5', meta: {show: {}, cast: {}}})); };
  const show = async s => {
    try {
      const r = await compileSource(s); D = r.data; src = s;
      selWho.innerHTML = D.performers.map(p => `<option value="${esc(p.id)}">${esc(p.id)}（${esc(D.sections[p.sec].label)}）</option>`).join('');
      let i = D.performers.findIndex(p => p.id === info.who); if (i < 0) i = 0; selWho.selectedIndex = i;
      const draw = () => { body.innerHTML = RP.performerSheets(D, {who: [selWho.selectedIndex], size: 'a5', meta: {show: {}, cast: {}}}); };
      selWho.onchange = draw; draw(); d.querySelector('#pwv-title').textContent = D.name;
      const eb = d.querySelector('#pwv-edit'); eb.hidden = false; eb.onclick = () => { d.close(); if (typeof loadLocal === 'function') loadLocal(s, (D.name || '共有されたショー') + '.jk', null); };
    } catch (e) { body.innerHTML = `<div class="rpg a5" style="margin:20px auto;background:#fff;color:#000;padding:16px">${esc(e.message || e)}</div>`; }
  };
  if (src) show(src);
  else body.innerHTML = `<div class="rpg a5" style="margin:20px auto;background:#fff;color:#000;padding:16px"><h2>${esc(info.who || '')} のシート</h2><p>${info.error ? esc(info.error) + '。' : 'このQRにはショーのデータが入っていません。'}先生から受け取った <b>.jk</b> ファイルを選んでください。</p><input type="file" id="pwv-file" accept=".jk,text/plain" style="min-height:44px"></div>`;
  const f = d.querySelector('#pwv-file'); if (f) f.onchange = async () => { if (f.files[0]) show(await f.files[0].text()); };
}

// ============================================================ 操作の登録（キー・コマンド検索）
window.jkPwActions = function (def, addGroup) {
  addGroup('pw', '音楽・分析・レポート');
  const cl = (id, name, keys, o) => def(id, name, 'pw', keys || [], Object.assign({icon: 'gen', need: 'show'}, o));
  cl('pw-clinic', '仮想クリニックで診断する（歩幅・衝突・連続性・方向転換）', ['Shift+K'], {icon: 'search', kw: 'くりにっく しんだん あなりざー ほはば しょうとつ れんぞく ほうこう clinic stride collision analyzer continuity direction', run: () => { openPane('pclinic'); }});
  cl('pw-music', '音楽を読み込んで同期する…', [], {icon: 'music', kw: 'おんがく きょく どうき みゅーじっく music audio sync まっぷ ふぁいる よみこみ', run: () => { openPane('pmusic'); }});
  cl('pw-music-load', '音楽ファイルを選ぶ', [], {icon: 'music', kw: 'おんがく きょく ふぁいる えらぶ mp3 wav m4a audio load', run: () => { openPane('pmusic'); pickAudio(); }});
  cl('pw-music-apply', 'カウントを音楽に合わせる（テンポを自動設定）', [], {icon: 'music', kw: 'かうんと おんがく あわせる てんぽ sync tempo map ばいぱー', run: () => { openTempoDialog(); }});
  cl('pw-music-tap', '拍をタップして刻む', ['t'], {icon: 'music', kw: 'たっぷ はく くぎる tap beat', need: null, run: () => { if (st.tap) { tapNow(); return; } if (!st.buf) return false; openPane('pmusic'); startTap(); }});
  cl('pw-sync-export', '同期ファイルを書き出す（.sync.json）', [], {icon: 'save', kw: 'どうき ふぁいる かきだし export sync json', run: () => { exportSync(); }});
  cl('pw-sync-import', '同期ファイルを読み込む', [], {icon: 'save', kw: 'どうき ふぁいる よみこみ import sync json', run: () => { importSync(); }});
  cl('pw-loop', 'ループ再生を切り替える（今のセット／オフ）', ['Shift+L'], {icon: 'play', kw: 'るーぷ くりかえし loop repeat', run: () => { st.loop = st.loop === 'off' ? 'set' : 'off'; lsSet('jk_pw_loop', st.loop); syncBar(); toast('ループ: ' + (st.loop === 'off' ? 'なし' : '今のセット'), 'info'); }});
  cl('pw-speed-down', '再生を遅くする（0.25×〜）', ['Shift+Z'], {icon: 'play', kw: 'おそく ゆっくり すろー slow speed さいせい そくど', run: () => { stepSpeed(-1); }});
  cl('pw-speed-up', '再生を速くする（〜高速4×）', ['Shift+X'], {icon: 'play', kw: 'はやく こうそく ふぁすと fast speed さいせい そくど', run: () => { stepSpeed(1); }});
  cl('pw-count-editor', 'カウント編集（入れる・抜く・全体の長さ）…', [], {icon: 'gen', kw: 'かうんと へんしゅう いれる ぬく のばす count editor insert delete', run: () => { openCountEditor(); }});
  cl('pw-prod', '制作表（プロダクションシート）を開く', [], {icon: 'gen', kw: 'せいさくひょう ぷろだくしょん しーと production sheet りはーさる きごう しょうせつ', run: () => { openPane('pprod'); }});
  cl('pw-reports', 'レポートと冊子・QRを印刷する…', [], {icon: 'save', kw: 'れぽーと いんさつ ぴーでぃーえふ くりにっく しどうしゃ こじん どりるぶっく めいぼ ひょうし きゅーあーる report print booklet qr cast cover', run: () => { openReports(); }});
  cl('pw-report-director', '指導者レポートを印刷', [], {icon: 'save', kw: 'しどうしゃ れぽーと director report いんさつ', run: () => { openReports('director'); }});
  cl('pw-report-perf', '個人ドリルブックを印刷（1人1ページ・QR）', [], {icon: 'save', kw: 'こじん どりるぶっく performer report いんさつ qr きゅーあーる', run: () => { openReports('perf'); }});
};
function stepSpeed(dir) {
  const i = SPEEDS.findIndex(s => s[0] === st.speed), ni = Math.max(0, Math.min(SPEEDS.length - 1, (i < 0 ? 3 : i) + dir));
  st.speed = SPEEDS[ni][0]; lsSet('jk_pw_speed', st.speed); syncBar(); toast('再生の速さ: ' + SPEEDS[ni][1], 'info');
}

// ============================================================ 公開
let firstRefresh = true;
window.jkPw = {
  onRefresh(full) {
    if (firstRefresh) { firstRefresh = false; wrapTimeline(); maybeShared(); }
    restoreForShow();
    syncBar(); drawWave(); renderTimelineMarks();
    const act = id => $(id) && $(id).classList.contains('on');
    clearTimeout(st.clinicTimer);
    if (act('pclinic') || act('pprod')) st.clinicTimer = setTimeout(() => { if (act('pclinic') && !$('pclinic').contains(document.activeElement)) runClinic(); if (act('pprod') && !$('pprod').contains(document.activeElement)) renderProd(); }, 250);
  },
  onPlayhead(t) { onPlayhead(t); },
  play, stop, printMenu,
  // 外から使える（テスト・コマンド）
  state: st, openReports, openPane, jumpTo, runClinic, openCountEditor, openTempoDialog, loadAudioBlob, stepFrame, buildReports, printHtml, ensurePrintCss, openViewer,
};
function wrapTimeline() {
  const o = window.renderTimeline; if (typeof o !== 'function' || o.__pw) return;
  const w = function () { const r = o.apply(this, arguments); try { renderTimelineMarks(); drawWave(); } catch (e) { /* 起動前 */ } return r; }; w.__pw = true; window.renderTimeline = w;
}
// タブ・波形・操作バーは、スマホ用の mobile.js がタブを探す前（いま）に作る
installTabs(); installWave(); installBar();
document.addEventListener('keydown', e => { if (st.tap && e.key === 'Escape') { endTap(false); e.stopPropagation(); } }, true);
})();
