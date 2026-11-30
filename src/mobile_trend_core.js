// スマホの「流行りのアプリっぽい操作」の計算部分（ブラウザ・node 共用。画面は mobile_trend.js）
//   JKTrend.REACTIONS                 リアクション 6 種（👍了解 ❓質問 ⚠️要注意 ✅できた 🔁もう一回 🎉）
//   JKTrend.rx.*  / JKTrend.th.*      セットごとのリアクションとトーク（.jk の「# @jk set {…}」に rx / th として入る。サーバ不要）
//   JKTrend.social.read / write       モデルのコメント行 ↔ {n, rx, th}
//   JKTrend.story.*                   ストーリー再生の状態機械（タップ・長押し・スワイプ → 次へ／前へ／一時停止／閉じる／相手の切替）
//   JKTrend.log.*                     練習ログ（日ごとのまとめ・カレンダー・連続日数・未読・まとめ動画の台本）
//   JKTrend.share.*                   共有リンク（ストーリー・部員用）と、共有シートへ渡す内容
const JKTrend = (function () {
  'use strict';
  const META = () => { const R = typeof JKReports !== 'undefined' ? JKReports : require('./reports.js'); return R.meta; };
  const REACTIONS = [
    {id: 'ok', e: '\u{1F44D}', l: '了解'}, {id: 'q', e: '❓', l: '質問'}, {id: 'warn', e: '⚠️', l: '要注意'},
    {id: 'done', e: '✅', l: 'できた'}, {id: 'again', e: '\u{1F501}', l: 'もう一回'}, {id: 'party', e: '\u{1F389}', l: 'いいね'},
  ];
  const RX_BY = Object.fromEntries(REACTIONS.map(r => [r.id, r]));
  const ROLES = {teacher: '指導者', student: '部員'};
  const MAX_TH = 200, MAX_TEXT = 300;

  // ---------- リアクション ----------
  // 保存の形: [種類, だれ, 時刻(ms), 人(任意: tp3 など)]。同じ(種類・だれ・人)をもう一度押すと取り消し
  const rx = {
    toggle(list, e) {
      list = (list || []).filter(Array.isArray).slice();
      const m = e.m || '', i = list.findIndex(x => x[0] === e.k && x[1] === e.w && (x[3] || '') === m);
      if (i >= 0) { list.splice(i, 1); return {list, on: false}; }
      if (!RX_BY[e.k]) return {list, on: false};
      list.push(m ? [e.k, e.w, e.t || Date.now(), m] : [e.k, e.w, e.t || Date.now()]);
      return {list, on: true};
    },
    summary(list, me) {
      const out = [];
      for (const r of REACTIONS) {
        const hit = (list || []).filter(x => x[0] === r.id);
        if (hit.length) out.push({k: r.id, e: r.e, l: r.l, n: hit.length, who: hit.map(x => ({w: x[1], t: x[2], m: x[3] || ''})), mine: !!me && hit.some(x => x[1] === me)});
      }
      return out;
    },
    has(list, k, w, m) { return (list || []).some(x => x[0] === k && x[1] === w && (x[3] || '') === (m || '')); },
    count(list) { return (list || []).length; },
  };
  // ---------- トーク（セットごとのメモの流れ） ----------
  // 保存の形: [だれ, 役(t=指導者 / s=部員), 時刻(ms), 本文]
  const th = {
    add(list, msg) {
      const text = String(msg.text == null ? '' : msg.text).replace(/\s+$/g, '').slice(0, MAX_TEXT);
      list = (list || []).filter(Array.isArray).slice();
      if (!text.trim()) return list;
      list.push([String(msg.w || ROLES.student).slice(0, 12), msg.role === 'teacher' ? 't' : 's', msg.t || Date.now(), text]);
      return list.length > MAX_TH ? list.slice(list.length - MAX_TH) : list;
    },
    remove(list, i) { list = (list || []).slice(); if (i >= 0 && i < list.length) list.splice(i, 1); return list; },
    list(list) { return (list || []).filter(Array.isArray).map((x, i) => ({i, w: x[0], role: x[1] === 't' ? 'teacher' : 'student', t: x[2], text: x[3]})); },
  };
  // ---------- モデルのコメント行との出入り ----------
  const social = {
    read(note) { const m = META().get(note || [], 'set') || {}; return {n: m.n || '', rx: Array.isArray(m.rx) ? m.rx : [], th: Array.isArray(m.th) ? m.th : []}; },
    write(note, patch) {
      const cur = META().get(note || [], 'set') || {}, nw = Object.assign({}, cur);
      for (const k of ['rx', 'th', 'n']) if (patch[k] !== undefined) nw[k] = patch[k];
      return META().set(note || [], 'set', nw);
    },
    // 共有リンクには、メモ(n)だけ残す（トークとリアクションは長くなるので外す）
    stripSource(source) {
      return String(source).split('\n').map(l => {
        const m = /^(\s*#\s*@jk set )(\{.*\})\s*$/.exec(l);
        if (!m) return l;
        try { const o = JSON.parse(m[2]); delete o.rx; delete o.th; return Object.keys(o).length ? m[1] + JSON.stringify(o) : null; } catch (e) { return l; }
      }).filter(l => l !== null).join('\n');
    },
  };

  // ---------- ストーリー再生 ----------
  const story = {
    LEFT: 0.3, MIN_SEC: 3, MAX_SEC: 12,
    // 1 セット = 1 本の帯。サブセット（3A など）は細い帯
    segments(D, o) {
      o = o || {};
      const out = [];
      D.sets.forEach((s, k) => {
        const tempo = s.tempo || D.tempo || 120, counts = (+s.counts || 0), hold = (+s.hold || 0), real = (counts + hold) * 60 / tempo;
        const dur = Math.min(story.MAX_SEC, Math.max(story.MIN_SEC, real)) / (o.speed || 1);
        out.push({k, name: s.name, t0: s.start, t1: s.start + counts + hold, counts, hold, dur, sub: !!s.sub && k > 0});
      });
      return out;
    },
    // 相手の並び: 全体 → セクション → 人
    whos(D) {
      const out = [{id: 'all', kind: 'all', label: '全体'}];
      D.sections.forEach((s, si) => out.push({id: 'sec:' + si, kind: 'sec', si, label: s.label, color: s.color, instrument: s.instrument}));
      D.performers.forEach((p, i) => out.push({id: p.id, kind: 'one', i, si: p.sec, label: p.id, color: D.sections[p.sec].color, instrument: D.sections[p.sec].instrument}));
      return out;
    },
    whoIndex(whos, id) { const i = whos.findIndex(w => w.id === id); return i < 0 ? 0 : i; },
    // 位置（0〜1 の x）と動きから、何をしたか
    classify(g) {
      const dx = g.dx || 0, dy = g.dy || 0, ax = Math.abs(dx), ay = Math.abs(dy), dt = g.dt || 0;
      if (ay > 70 && ay > ax * 1.2) return dy > 0 ? 'swipeDown' : 'swipeUp';
      if (ax > 50 && ax > ay * 1.2) return dx < 0 ? 'swipeLeft' : 'swipeRight';
      if (ax < 12 && ay < 12) {
        if (dt >= 260) return 'hold';
        return (g.x != null ? g.x : 0.5) < story.LEFT ? 'tapLeft' : 'tapRight';
      }
      return null;
    },
    create(o) {
      const segs = o.segs, nWho = o.nWho || 1;
      const S = {i: Math.max(0, Math.min(segs.length - 1, o.i || 0)), p: 0, who: Math.max(0, Math.min(nWho - 1, o.who || 0)), held: false, paused: false, closed: false, ended: false, segs, nWho};
      const ev = (name, extra) => Object.assign({ev: name, i: S.i, who: S.who}, extra || {});
      S.tick = dt => {
        if (S.closed || S.paused || S.held || S.ended) return null;
        S.p += dt / segs[S.i].dur;
        if (S.p < 1) return null;
        if (S.i < segs.length - 1) { S.i++; S.p = 0; return ev('next'); }
        S.p = 1; S.ended = true; return ev('end');
      };
      S.next = () => {
        if (S.i < segs.length - 1) { S.i++; S.p = 0; S.ended = false; return ev('next'); }
        if (S.who < nWho - 1) { S.who++; S.i = 0; S.p = 0; S.ended = false; return ev('who'); }
        S.closed = true; return ev('close');
      };
      S.prev = () => { if (S.i > 0) { S.i--; S.p = 0; S.ended = false; return ev('prev'); } S.p = 0; S.ended = false; return ev('restart'); };
      S.goto = i => { S.i = Math.max(0, Math.min(segs.length - 1, i)); S.p = 0; S.ended = false; return ev('goto'); };
      S.setWho = w => { S.who = Math.max(0, Math.min(nWho - 1, w)); S.i = 0; S.p = 0; S.ended = false; return ev('who'); };
      S.hold = on => { S.held = !!on; return ev(on ? 'pause' : 'resume'); };
      S.close = () => { S.closed = true; return ev('close'); };
      S.swipe = dir => {
        if (dir === 'down') return S.close();
        if (dir === 'left') { if (S.who < nWho - 1) { S.who++; S.i = 0; S.p = 0; S.ended = false; return ev('who'); } return S.close(); }
        if (dir === 'right') { if (S.who > 0) { S.who--; S.i = 0; S.p = 0; S.ended = false; return ev('who'); } return ev('none'); }
        if (dir === 'up') return ev('thread');
        return ev('none');
      };
      // classify の結果を状態に反映（画面は結果のイベントだけ見て描き直す）
      S.apply = name => ({tapLeft: () => S.prev(), tapRight: () => S.next(), hold: () => S.hold(true), swipeLeft: () => S.swipe('left'), swipeRight: () => S.swipe('right'), swipeDown: () => S.swipe('down'), swipeUp: () => S.swipe('up')}[name] || (() => ev('none')))();
      // 帯の埋まり具合（0〜1）: 過ぎたセット = 1、今 = p、これから = 0
      S.fill = j => (j < S.i ? 1 : j === S.i ? S.p : 0);
      // いまのセットの中の時刻（カウント）
      S.time = () => { const g = segs[S.i]; return g.t0 + (g.t1 - g.t0) * Math.min(1, S.p); };
      return S;
    },
  };

  // ---------- 練習ログ ----------
  const pad = n => (n < 10 ? '0' : '') + n;
  const log = {
    dayKey(ms) { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); },
    // entries: [{t, kind, ...}] → {日: [その日の(古い順)]}
    groupByDay(entries) {
      const g = {};
      for (const e of entries || []) { if (!e || !(e.t > 0)) continue; (g[log.dayKey(e.t)] = g[log.dayKey(e.t)] || []).push(e); }
      for (const k of Object.keys(g)) g[k].sort((a, b) => a.t - b.t);
      return g;
    },
    // その月のカレンダー（日曜はじまり・6 週）。cell = {key, day, inMonth, n, today}
    monthGrid(y, m, counts, todayKey) {
      const first = new Date(y, m, 1), start = new Date(y, m, 1 - first.getDay()), weeks = [];
      for (let w = 0; w < 6; w++) {
        const row = [];
        for (let d = 0; d < 7; d++) {
          const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d), key = log.dayKey(dt.getTime());
          row.push({key, day: dt.getDate(), inMonth: dt.getMonth() === m, n: (counts && counts[key]) || 0, today: key === todayKey});
        }
        weeks.push(row);
      }
      return weeks;
    },
    monthLabel(y, m) { return `${y}年${m + 1}月`; },
    shiftMonth(y, m, d) { const t = new Date(y, m + d, 1); return {y: t.getFullYear(), m: t.getMonth()}; },
    // 今日から数えて、何日続けて練習したか（今日まだなら昨日から）
    streak(days, todayKey) {
      const has = new Set(Array.isArray(days) ? days : Object.keys(days || {}));
      const t = new Date(todayKey + 'T12:00:00');
      let n = 0, cur = new Date(t.getTime());
      if (!has.has(log.dayKey(cur.getTime()))) cur = new Date(cur.getTime() - 86400000);
      while (has.has(log.dayKey(cur.getTime()))) { n++; cur = new Date(cur.getTime() - 86400000); }
      return n;
    },
    // 自分以外の人（名前が違う人）が、最後に見た時刻より後に足したメッセージ・リアクション（kinds で種類を絞れる）
    unread(entries, lastSeen, myName, kinds) { return (entries || []).filter(e => e.t > (lastSeen || 0) && e.w && e.w !== myName && e.kind !== 'check' && (!kinds || kinds.includes(e.kind))).length; },
    dayTitle(key) { const d = new Date(key + 'T12:00:00'); return `${d.getMonth() + 1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）`; },
    // その日に練習したセット（記録のあるセットの名前、番号の順）
    setsWorked(entries) { const s = new Set(); for (const e of entries || []) if (e.set != null && e.set !== '') s.add(String(e.set)); return [...s]; },
    // まとめ動画の台本: タイトル → 練習したセット(最大 maxSets) → 写真(最大 maxPhotos) → おわり
    summaryPlan(entries, o) {
      o = o || {};
      const maxSets = o.maxSets || 5, maxPhotos = o.maxPhotos || 4, sets = log.setsWorked(entries).slice(0, maxSets);
      const photos = (entries || []).filter(e => e.kind === 'check').slice(0, maxPhotos);
      const scenes = [{type: 'intro', dur: 1.4}];
      for (const s of sets) scenes.push({type: 'set', set: s, dur: o.setSec || 2.6});
      for (const p of photos) scenes.push({type: 'photo', id: p.id, set: p.set, dur: o.photoSec || 2.2, late: !!p.late});
      scenes.push({type: 'outro', dur: 1.2});
      let t = 0; for (const s of scenes) { s.t0 = t; t += s.dur; s.t1 = t; }
      return {scenes, total: t};
    },
  };

  // ---------- 練習チェック（BeReal 風）の計算 ----------
  const check = {
    LIMIT: 120,
    fmt(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + pad(sec % 60); },
    remaining(startedAt, now, limit) { return Math.max(0, (limit || check.LIMIT) - (now - startedAt) / 1000); },
    late(startedAt, now, limit) { const over = (now - startedAt) / 1000 - (limit || check.LIMIT); return {late: over > 0, over: Math.max(0, Math.round(over))}; },
    label(c) { return c.late ? `遅れて投稿（+${check.fmt(c.over || 0)}）` : '制限時間内'; },
  };

  // ---------- 共有 ----------
  const share = {
    // 追加のパラメータを URL の # に足す（&区切り。 #jk=… はそのまま残る）
    addFrag(url, obj) {
      const ps = Object.keys(obj).filter(k => obj[k] != null && obj[k] !== '').map(k => k + '=' + encodeURIComponent(obj[k]));
      if (!ps.length) return url;
      return url + (url.includes('#') ? '&' : '#') + ps.join('&');
    },
    // links = JKReports.shareLinks の結果。kind: 'book'（個人ドリルブック）| 'story'（セットのストーリー）| 'member'（部員用・ストーリーで開く）
    link(links, kind, o) {
      o = o || {};
      if (kind === 'book') return links.url(o.who || '');
      if (kind === 'story') return share.addFrag(links.showUrl, {story: o.set, who: o.who});
      if (kind === 'member') return share.addFrag(links.url(o.who || ''), {mode: 'story', story: o.set});
      return links.showUrl;
    },
    // 開いた URL から取り出す（読み取り専用のストーリー表示用）
    parse(search, hash) {
      const q = new URLSearchParams(search || ''), h = new URLSearchParams(String(hash || '').replace(/^#/, ''));
      const story = h.get('story'), mode = h.get('mode');
      return {who: q.get('performer') || h.get('who') || null, story: story != null ? story : null, mode: mode === 'story' || story != null ? 'story' : null};
    },
    // 共有シートに渡す内容（使えなければ画面側がリンクをコピーする）
    payload(title, text, url) { return {title, text: text ? text + '\n' + url : url, url}; },
    lineUrl(text) { return 'https://line.me/R/msg/text/?' + encodeURIComponent(text); },
  };
  // 長押しのクイック操作（種類ごと）
  const QUICK = {
    one: [['duplicate', '複製', 'copy'], ['delete', '削除', 'trash'], ['arr', '整列', 'grid'], ['face', '向き', 'face'], ['memo', 'メモ', 'memo'], ['copy', 'コピー', 'copy2']],
    set: [['dup-sets', '複製', 'copy'], ['del-set', '削除', 'trash'], ['mirror-sets', '反転', 'swap'], ['split-here', '分割', 'cut'], ['memo', 'メモ', 'memo'], ['copy-sets', 'コピー', 'copy2']],
  };

  return {REACTIONS, RX_BY, ROLES, rx, th, social, story, log, check, share, QUICK};
})();
if (typeof module !== 'undefined') module.exports = JKTrend;
