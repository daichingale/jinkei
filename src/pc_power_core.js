// PC の便利機能の「計算だけ」の部分（画面なし。ブラウザでは window.JKPC、Node では module.exports。tests/pc_power.js で検証）。
// 座標はエディタと同じ「フィールド単位」（体育館・ステージ・フロアは 1 = 1m、フットボールは 1 = 1歩）。x は上手が +、y は奥が +。
// 画面側（src/pc_power.js）は、ここで計算した位置を setIndividual で書き込むだけ。
const JKPC = (function () {
  'use strict';
  const R3 = v => Math.round(v * 1000) / 1000;
  const sum = a => a.reduce((s, v) => s + v, 0);
  const mean = a => (a.length ? sum(a) / a.length : 0);

  // ===================================================================== 単位・フィールド
  const unitM = D => (D && (D.unit_m || (D.field && D.field.unit_m))) || 1;
  const strideM = D => (D && D.field && D.field.stride_m) || 0.625;
  const toMeters = (D, v) => v * unitM(D);
  const toSteps = (D, v) => v * unitM(D) / strideM(D);
  // 「前・奥」「上手・下手」を分ける中央（x = 0 は全会場の中心。y は会場ごと）
  function fieldMid(D) {
    const F = (D && D.field) || {type: 'gym'};
    if (F.type === 'football') return [0, (F.bsl || 53.3 * 1.0) / 2];
    if (F.type === 'stage' || F.type === 'floor') return [0, (F.d || 0) / 2];
    return [0, 0];
  }
  function fieldBox(D) {
    const F = (D && D.field) || {type: 'gym', w: 30, d: 30};
    if (F.type === 'football') return {x0: -96, x1: 96, y0: 0, y1: F.bsl || 85};
    if (F.type === 'gym') return {x0: -F.w / 2, x1: F.w / 2, y0: -F.d / 2, y1: F.d / 2};
    return {x0: -F.w / 2, x1: F.w / 2, y0: 0, y1: F.d};
  }

  // ===================================================================== 整列・配分（pos: 全員の [x,y] の配列、ids: 対象の番号。戻り値は Map(番号 → [x,y])）
  const pick = (pos, ids) => ids.filter(i => pos[i]).map(i => ({i, p: pos[i]}));
  const ALIGN_MODES = ['left', 'right', 'front', 'back', 'hcenter', 'vcenter'];
  function align(pos, ids, mode) {
    const L = pick(pos, ids), out = new Map();
    if (L.length < 2) return out;
    const xs = L.map(o => o.p[0]), ys = L.map(o => o.p[1]);
    const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
    for (const {i, p} of L) {
      let q = [p[0], p[1]];
      if (mode === 'left') q[0] = minx;
      else if (mode === 'right') q[0] = maxx;
      else if (mode === 'front') q[1] = miny;
      else if (mode === 'back') q[1] = maxy;
      else if (mode === 'hcenter') q[0] = (minx + maxx) / 2;
      else if (mode === 'vcenter') q[1] = (miny + maxy) / 2;
      else throw new Error('unknown align mode: ' + mode);
      out.set(i, [R3(q[0]), R3(q[1])]);
    }
    return out;
  }
  // 端の2人は動かさず、そのあいだを等間隔に（axis: 'x' | 'y'。並び順は座標順）
  function distribute(pos, ids, axis) {
    const a = axis === 'y' ? 1 : 0, b = 1 - a, L = pick(pos, ids), out = new Map();
    if (L.length < 3) return out;
    L.sort((p, q) => p.p[a] - q.p[a] || p.p[b] - q.p[b] || p.i - q.i);
    const lo = L[0].p[a], hi = L[L.length - 1].p[a];
    L.forEach((o, j) => { const q = [o.p[0], o.p[1]]; q[a] = R3(lo + (hi - lo) * j / (L.length - 1)); q[b] = R3(q[b]); out.set(o.i, q); });
    return out;
  }
  // 点の並び順（線に沿って）。一番長く伸びている向き（主軸）で並べ、曲がった列は最近傍でつなぐ
  function principalAxis(pts) {
    const cx = mean(pts.map(p => p[0])), cy = mean(pts.map(p => p[1]));
    let sxx = 0, sxy = 0, syy = 0;
    for (const p of pts) { const dx = p[0] - cx, dy = p[1] - cy; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    return [Math.cos(th), Math.sin(th)];
  }
  function chainOrder(pts) {
    const n = pts.length;
    if (n <= 2) return pts.map((_, i) => i);
    const ax = principalAxis(pts), proj = pts.map(p => p[0] * ax[0] + p[1] * ax[1]);
    const byProj = pts.map((_, i) => i).sort((i, j) => proj[i] - proj[j] || i - j);
    // 主軸の並びがほぼまっすぐなら、それで決まり。曲がっている（弧・円）ときは、端から最近傍でたどる
    const dev = pts.map(p => Math.abs((p[0] - pts[byProj[0]][0]) * ax[1] - (p[1] - pts[byProj[0]][1]) * ax[0]));
    const len = proj[byProj[n - 1]] - proj[byProj[0]];
    if (Math.max(...dev) <= 0.2 * len + 1e-9) return byProj;
    const used = new Array(n).fill(false), order = [];
    // 始点: 重心から一番遠い点
    const cx = mean(pts.map(p => p[0])), cy = mean(pts.map(p => p[1]));
    let cur = 0, bd = -1;
    pts.forEach((p, i) => { const d = Math.hypot(p[0] - cx, p[1] - cy); if (d > bd + 1e-12) { bd = d; cur = i; } });
    for (let s = 0; s < n; s++) {
      used[cur] = true; order.push(cur);
      let nx = -1, nd = Infinity;
      for (let j = 0; j < n; j++) if (!used[j]) { const d = Math.hypot(pts[j][0] - pts[cur][0], pts[j][1] - pts[cur][1]); if (d < nd - 1e-12) { nd = d; nx = j; } }
      if (nx < 0) break; cur = nx;
    }
    return order;
  }
  // 折れ線 pts に沿って、始点から長さ s の点（終点を越えたら最後の線分を延長）
  function pointAlong(pts, s) {
    if (pts.length === 1) return pts[0].slice();
    let rest = s;
    for (let j = 0; j < pts.length - 1; j++) {
      const a = pts[j], b = pts[j + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (rest <= d + 1e-12 || j === pts.length - 2) { const t = d > 1e-12 ? rest / d : 0; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
      rest -= d;
    }
    return pts[pts.length - 1].slice();
  }
  const polyLen = pts => { let L = 0; for (let j = 0; j < pts.length - 1; j++) L += Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]); return L; };
  // 今の並びの線に沿って、端から端まで等間隔に
  function distributePath(pos, ids) {
    const L = pick(pos, ids), out = new Map();
    if (L.length < 3) return out;
    const ord = chainOrder(L.map(o => o.p)).map(j => L[j]), pts = ord.map(o => o.p), tot = polyLen(pts);
    if (tot < 1e-9) return out;
    ord.forEach((o, j) => { const q = pointAlong(pts, tot * j / (ord.length - 1)); out.set(o.i, [R3(q[0]), R3(q[1])]); });
    return out;
  }
  // 並びの形はそのまま、隣どうしの間を d（フィールド単位）にそろえる。全体の中心は動かさない
  function equalizeSpacing(pos, ids, d) {
    const L = pick(pos, ids), out = new Map();
    if (L.length < 2 || !(d > 0)) return out;
    const ord = chainOrder(L.map(o => o.p)).map(j => L[j]), pts = ord.map(o => o.p);
    const mk = [];
    ord.forEach((o, j) => mk.push(pointAlong(pts, d * j)));
    const dx = mean(pts.map(p => p[0])) - mean(mk.map(p => p[0])), dy = mean(pts.map(p => p[1])) - mean(mk.map(p => p[1]));
    ord.forEach((o, j) => out.set(o.i, [R3(mk[j][0] + dx), R3(mk[j][1] + dy)]));
    return out;
  }
  // 中心線（axis 'x': x = c の縦線 / 'y': y = c の横線）をはさんで位置を鏡のように入れ替える（人は同じ人のまま）
  function mirrorAcross(pos, ids, axis, c) {
    const out = new Map();
    for (const {i, p} of pick(pos, ids)) out.set(i, axis === 'y' ? [R3(p[0]), R3(2 * c - p[1])] : [R3(2 * c - p[0]), R3(p[1])]);
    return out;
  }
  // 左右対称にする: source 側（'left' = 下手 / 'right' = 上手）の人はそのまま、反対側の人を鏡像の位置へ（いちばん近い鏡像から順に）
  function makeSymmetric(pos, ids, c, source) {
    const L = pick(pos, ids), out = new Map();
    const srcSide = source === 'right' ? 1 : -1;
    const src = L.filter(o => (o.p[0] - c) * srcSide > 1e-9), oth = L.filter(o => (o.p[0] - c) * srcSide <= 1e-9 && !src.includes(o));
    const targets = src.map(o => [2 * c - o.p[0], o.p[1]]);
    const free = oth.slice(), left = [];
    // 近い組から順に割り当てる（貪欲法）
    const pairs = [];
    free.forEach((o, a) => targets.forEach((t, b) => pairs.push({a, b, d: Math.hypot(o.p[0] - t[0], o.p[1] - t[1])})));
    pairs.sort((u, v) => u.d - v.d || u.a - v.a || u.b - v.b);
    const ua = new Set(), ub = new Set();
    for (const pr of pairs) { if (ua.has(pr.a) || ub.has(pr.b)) continue; ua.add(pr.a); ub.add(pr.b); out.set(free[pr.a].i, [R3(targets[pr.b][0]), R3(targets[pr.b][1])]); }
    free.forEach((o, a) => { if (!ua.has(a)) left.push(o.i); });
    return {moves: out, unmatched: left, sourceCount: src.length};
  }
  // 歩の格子（歩幅 step、原点 origin）に最も近い点へ
  function snapLattice(pos, ids, step, origin) {
    const o = origin || [0, 0], out = new Map();
    if (!(step > 0)) return out;
    for (const {i, p} of pick(pos, ids)) out.set(i, [R3(o[0] + Math.round((p[0] - o[0]) / step) * step), R3(o[1] + Math.round((p[1] - o[1]) / step) * step)]);
    return out;
  }
  // 数値で動かす: 移動 (dx, dy)・回転（度。正 = 画面で時計回り）・拡大（%）を pivot を中心に。順序: 拡大 → 回転 → 移動
  function transform(pos, ids, o) {
    const out = new Map(), L = pick(pos, ids);
    if (!L.length) return out;
    const pv = o.pivot || [mean(L.map(q => q.p[0])), mean(L.map(q => q.p[1]))];
    const sc = (o.scale == null ? 100 : o.scale) / 100, th = -(o.rot || 0) * Math.PI / 180, co = Math.cos(th), si = Math.sin(th);
    for (const {i, p} of L) {
      const x = (p[0] - pv[0]) * sc, y = (p[1] - pv[1]) * sc;
      out.set(i, [R3(pv[0] + x * co - y * si + (o.dx || 0)), R3(pv[1] + x * si + y * co + (o.dy || 0))]);
    }
    return out;
  }
  function centerOf(pos, ids, mode, D) {
    const L = pick(pos, ids);
    if (mode === 'field') return fieldMid(D);
    if (mode === 'first' && L.length) return L[0].p.slice();
    if (mode === 'bbox' && L.length) { const xs = L.map(o => o.p[0]), ys = L.map(o => o.p[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; }
    return [mean(L.map(o => o.p[0])), mean(L.map(o => o.p[1]))];
  }
  // 場所の順に並べる。order: 'lr-fb'（左→右、同じなら前→奥）, 'fb-lr'（前→奥、同じなら左→右）, 'rl-fb', 'bf-lr'
  function orderOnField(pos, ids, order) {
    const L = pick(pos, ids), q = 0.01, key = {
      'lr-fb': (a, b) => Math.round(a.p[0] / q) - Math.round(b.p[0] / q) || a.p[1] - b.p[1],
      'rl-fb': (a, b) => Math.round(b.p[0] / q) - Math.round(a.p[0] / q) || a.p[1] - b.p[1],
      'fb-lr': (a, b) => Math.round(a.p[1] / q) - Math.round(b.p[1] / q) || a.p[0] - b.p[0],
      'bf-lr': (a, b) => Math.round(b.p[1] / q) - Math.round(a.p[1] / q) || a.p[0] - b.p[0],
    }[order || 'lr-fb'];
    return L.sort((a, b) => key(a, b) || a.i - b.i).map(o => o.i);
  }

  // ===================================================================== 計測
  function measure(D, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], u = Math.hypot(dx, dy);
    let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang < 0) ang += 360;
    return {units: u, m: toMeters(D, u), steps: toSteps(D, u), dx, dy, dxSteps: toSteps(D, dx), dySteps: toSteps(D, dy), angle: Math.round(ang * 10) / 10, angle180: Math.round(ang > 180 ? (ang - 360) * 10 : ang * 10) / 10};
  }
  // 2本の線分 (a→b) と (b→c) のあいだの角（度、0〜180）。3点の計測用
  function angleAt(a, b, c) {
    const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], nu = Math.hypot(...u), nv = Math.hypot(...v);
    if (nu < 1e-12 || nv < 1e-12) return 0;
    return Math.round(Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (nu * nv)))) * 1800 / Math.PI) / 10;
  }

  // ===================================================================== 目盛り（定規）。lo..hi の範囲に、画面の間隔 minPx 以上で引ける「きりのよい」刻み
  function rulerTicks(lo, hi, pxPerUnit, opts) {
    opts = opts || {};
    const minPx = opts.minPx || 7, labelPx = opts.labelPx || 46, base = opts.base || 1;    // base: 1つの目盛りの単位（m なら 1、歩なら歩幅）
    const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500];
    const minor = nice.find(n => n * base * pxPerUnit >= minPx) || nice[nice.length - 1];
    const major = nice.find(n => n >= minor && n * base * pxPerUnit >= labelPx) || nice[nice.length - 1];
    const ticks = [], s = minor * base, k0 = Math.ceil(lo / s - 1e-9), k1 = Math.floor(hi / s + 1e-9);
    if (k1 - k0 > 2000) return {ticks: [], minor, major};
    for (let k = k0; k <= k1; k++) { const n = Math.round(k * minor), v = k * s; ticks.push({v, n, major: n % major === 0}); }
    return {ticks, minor, major};
  }

  // ===================================================================== 選ぶ（条件式）
  // 文字の比較用: 全角→半角・大文字→小文字・カタカナ→ひらがな
  const normT = s => String(s == null ? '' : s).normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).trim();
  const KEYS = {
    '楽器': 'instr', 'がっき': 'instr', 'instrument': 'instr', 'inst': 'instr',
    'パート': 'part', 'ぱーと': 'part', 'セクション': 'part', 'せくしょん': 'part', '部': 'part', 'part': 'part', 'section': 'part', 'sec': 'part',
    'id': 'id', 'ID': 'id', 'メンバー': 'id', '人': 'id', 'member': 'id',
    '名前': 'name', 'なまえ': 'name', '氏名': 'name', 'name': 'name',
    '番号': 'num', 'ばんごう': 'num', 'no': 'num', 'num': 'num', 'number': 'num',
    'x': 'x', 'y': 'y', 'ｘ': 'x', 'ｙ': 'y',
  };
  const WORDS = {   // 単独で書ける条件
    '上手側': 'kami', '上手': 'kami', 'かみて': 'kami', 'かみて側': 'kami', '右側': 'kami', '右半分': 'kami', '右': 'kami',
    '下手側': 'shimo', '下手': 'shimo', 'しもて': 'shimo', 'しもて側': 'shimo', '左側': 'shimo', '左半分': 'shimo', '左': 'shimo',
    '前側': 'front', '前': 'front', '客席側': 'front', '前半分': 'front', '手前': 'front', '前列': 'front',
    '奥側': 'back', '奥': 'back', '後ろ': 'back', '後ろ側': 'back', '後半分': 'back', '後列': 'back', '後ろ半分': 'back',
    '中央': 'center', 'センター': 'center', '真ん中': 'center',
    '奇数': 'odd', '偶数': 'even', '選択中': 'selected', '選んだ人': 'selected', '警告': 'warn', 'ロック中': 'locked', '非表示': 'hidden',
  };
  function tokenize(text) {
    let s = String(text == null ? '' : text).normalize('NFKC');
    s = s.replace(/かつ|そして|および|かつ、/g, ' && ').replace(/または|もしくは|あるいは/g, ' || ').replace(/ではない|でない|以外/g, ' NEGPOST ');
    s = s.replace(/\band\b/gi, ' && ').replace(/\bor\b/gi, ' || ').replace(/\bnot\b/gi, ' ! ');
    s = s.replace(/&&|＆＆|&/g, ' && ').replace(/\|\||\||｜/g, ' || ').replace(/([()])/g, ' $1 ');
    s = s.replace(/(^|[\s(])!(?!=)/g, '$1 ! ').replace(/、|,/g, ' && ');
    const raw = s.split(/\s+/).filter(Boolean), out = [];
    for (let t of raw) {
      // 「楽器 = トランペット」のように空白が入った比較は、前後の語とつなぎ直す
      out.push(t);
    }
    // 演算子だけの語を前後とつなぐ
    const merged = [];
    for (let i = 0; i < out.length; i++) {
      const t = out[i];
      if (/^(=|==|!=|≠|~|>=|<=|>|<)$/.test(t) && merged.length && i + 1 < out.length && !/^(&&|\|\||\(|\)|!|NEGPOST)$/.test(merged[merged.length - 1]) && !/^(&&|\|\||\(|\)|!|NEGPOST)$/.test(out[i + 1])) { merged[merged.length - 1] += t + out[i + 1]; i++; continue; }
      if (/^(=|==|!=|≠|~|>=|<=|>|<).+/.test(t) && merged.length && !/^(&&|\|\||\(|\)|!|NEGPOST)$/.test(merged[merged.length - 1])) { merged[merged.length - 1] += t; continue; }
      merged.push(t);
    }
    return merged;
  }
  function parseAtom(t, D) {
    const m = t.match(/^(.+?)(==|!=|≠|>=|<=|=|~|>|<)(.+)$/);
    if (m) {
      const key = KEYS[m[1].trim()] || KEYS[normT(m[1])];
      if (!key) throw new Error(`「${m[1]}」という項目はありません（楽器・パート・ID・名前・番号・x・y）`);
      let op = m[2] === '==' ? '=' : m[2] === '≠' ? '!=' : m[2];
      return {t: 'cmp', key, op, val: m[3].trim()};
    }
    const w = WORDS[t] || WORDS[normT(t)];
    if (w) return {t: 'word', w};
    // 単独の語: パート名・楽器名・IDのどれかに当たれば、それで選ぶ
    if (D) {
      const nt = normT(t);
      if (D.performers.some(p => normT(p.id) === nt)) return {t: 'cmp', key: 'id', op: '=', val: t};
      if (D.sections.some(s => [s.id, s.label, s.instrument].some(v => normT(v) === nt || (nt.length >= 2 && normT(v).includes(nt))))) return {t: 'cmp', key: 'part', op: '=', val: t};
    }
    throw new Error(`「${t}」の意味がわかりません`);
  }
  // 式 → 構文木。not > and > or。空白だけで続く語は and
  function parseFilter(text, D) {
    try {
      const toks = tokenize(text);
      if (!toks.length) return {ok: false, error: '条件を入れてください（例: 楽器=トランペット かつ 上手側）'};
      let p = 0;
      const peek = () => toks[p], next = () => toks[p++];
      function primary() { let e = primary0(); while (peek() === 'NEGPOST') { next(); e = {t: 'not', e}; } return e; }
      function primary0() {
        const t = next();
        if (t === undefined) throw new Error('条件が途中で終わっています');
        if (t === '(') { const e = orExpr(); if (next() !== ')') throw new Error('かっこが閉じていません'); return e; }
        if (t === '!') return {t: 'not', e: primary()};
        if (t === ')' || t === '&&' || t === '||' || t === 'NEGPOST') throw new Error(`「${t === '&&' ? 'かつ' : t === '||' ? 'または' : t}」の位置がおかしいです`);
        return parseAtom(t, D);
      }
      function andExpr() {
        let e = primary();
        while (p < toks.length && peek() !== '||' && peek() !== ')') { if (peek() === '&&') next(); e = {t: 'and', a: e, b: primary()}; }
        return e;
      }
      function orExpr() { let e = andExpr(); while (peek() === '||') { next(); e = {t: 'or', a: e, b: andExpr()}; } return e; }
      const ast = orExpr();
      if (p < toks.length) throw new Error(`「${toks[p]}」が余っています`);
      return {ok: true, ast};
    } catch (e) { return {ok: false, error: e.message}; }
  }
  // 人ごとの情報（評価用）
  function buildMembers(D, k, extra) {
    extra = extra || {};
    const set = D.sets[Math.max(0, Math.min(k, D.sets.length - 1))], mid = fieldMid(D), warn = new Set();
    for (const w of D.warnings || []) if (w.set === k) for (const i of w.who || []) warn.add(i);
    const cnt = {};
    return D.performers.map((p, i) => {
      const sec = D.sections[p.sec], m = String(p.id).match(/(\d+)$/), num = m ? +m[1] : (cnt[p.sec] = (cnt[p.sec] || 0) + 1);
      return {i, id: p.id, num, sec, secIndex: p.sec, x: set.pos[i][0], y: set.pos[i][1], mid, instrJa: extra.instrName ? extra.instrName(sec.instrument) : '',
        name: (extra.cast && extra.cast[p.id]) || '', selected: !!(extra.selected && extra.selected.has(i)), warn: warn.has(i), locked: !!(extra.locked && extra.locked.has(i)), hidden: !!(extra.hidden && extra.hidden.has(i))};
    });
  }
  function evalAtom(a, m) {
    if (a.t === 'word') {
      const [mx, my] = m.mid, e = 1e-9;
      switch (a.w) {
        case 'kami': return m.x > mx + e; case 'shimo': return m.x < mx - e;
        case 'front': return m.y < my - e; case 'back': return m.y > my + e;
        case 'center': return Math.abs(m.x - mx) < 1e-9;
        case 'odd': return m.num % 2 === 1; case 'even': return m.num % 2 === 0;
        case 'selected': return m.selected; case 'warn': return m.warn; case 'locked': return m.locked; case 'hidden': return m.hidden;
      }
      return false;
    }
    const v = a.val, nv = normT(v), op = a.op;
    const textMatch = cands => {
      const c = cands.map(normT).filter(Boolean);
      const hit = op === '~' ? c.some(x => x.includes(nv)) : c.some(x => x === nv) || (nv.length >= 2 && c.some(x => x.includes(nv)));
      return op === '!=' ? !hit : hit;
    };
    switch (a.key) {
      case 'instr': return textMatch([m.sec.instrument, m.instrJa, m.sec.label]);
      case 'part': return textMatch([m.sec.id, m.sec.label]);
      case 'id': { const hit = op === '~' ? normT(m.id).includes(nv) : normT(m.id) === nv; return op === '!=' ? !hit : hit; }
      case 'name': { const hit = normT(m.name).includes(nv) && nv !== ''; return op === '!=' ? !hit : hit; }
      case 'num': case 'x': case 'y': {
        const n = parseFloat(v), x = a.key === 'num' ? m.num : a.key === 'x' ? m.x : m.y;
        if (!isFinite(n)) return false;
        switch (op) { case '=': return Math.abs(x - n) < 1e-6; case '!=': return Math.abs(x - n) >= 1e-6; case '>': return x > n; case '<': return x < n; case '>=': return x >= n - 1e-9; case '<=': return x <= n + 1e-9; case '~': return Math.abs(x - n) < 0.5; }
      }
    }
    return false;
  }
  function evalFilter(ast, m) {
    switch (ast.t) {
      case 'and': return evalFilter(ast.a, m) && evalFilter(ast.b, m);
      case 'or': return evalFilter(ast.a, m) || evalFilter(ast.b, m);
      case 'not': return !evalFilter(ast.e, m);
      default: return evalAtom(ast, m);
    }
  }
  // 条件に合う人の番号の配列
  function selectBy(D, k, text, extra) {
    const f = parseFilter(text, D);
    if (!f.ok) return {ok: false, error: f.error, ids: []};
    return {ok: true, ids: buildMembers(D, k, extra).filter(m => evalFilter(f.ast, m)).map(m => m.i)};
  }
  // 選び方いろいろ
  const sameSection = (D, ids) => { const s = new Set(ids.map(i => D.performers[i] && D.performers[i].sec)); return D.performers.map((p, i) => s.has(p.sec) ? i : -1).filter(i => i >= 0); };
  const sameInstrument = (D, ids) => { const s = new Set(ids.map(i => D.performers[i] && D.sections[D.performers[i].sec].instrument)); return D.performers.map((p, i) => s.has(D.sections[p.sec].instrument) ? i : -1).filter(i => i >= 0); };
  const invert = (n, ids) => { const s = new Set(ids); const o = []; for (let i = 0; i < n; i++) if (!s.has(i)) o.push(i); return o; };

  // ===================================================================== 移動の経路が交差する人
  function segInter(p, p2, q, q2) {
    const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const d1 = d(q, q2, p), d2 = d(q, q2, p2), d3 = d(p, p2, q), d4 = d(p, p2, q2), e = 1e-9;
    return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
  }
  // paths[i] = 折れ線 [[x,y],…]（動かない人は点が1つ以下）。交差している人の番号と、その組
  function crossingMembers(paths) {
    const hit = new Set(), pairs = [];
    const bb = paths.map(pl => { if (!pl || pl.length < 2) return null; const xs = pl.map(p => p[0]), ys = pl.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
    for (let a = 0; a < paths.length; a++) {
      if (!bb[a]) continue;
      for (let b = a + 1; b < paths.length; b++) {
        if (!bb[b] || bb[a][2] < bb[b][0] || bb[b][2] < bb[a][0] || bb[a][3] < bb[b][1] || bb[b][3] < bb[a][1]) continue;
        let x = false;
        for (let s = 0; s < paths[a].length - 1 && !x; s++) for (let t = 0; t < paths[b].length - 1; t++) if (segInter(paths[a][s], paths[a][s + 1], paths[b][t], paths[b][t + 1])) { x = true; break; }
        if (x) { hit.add(a); hit.add(b); pairs.push([a, b]); }
      }
    }
    return {ids: [...hit].sort((u, v) => u - v), pairs};
  }

  // ===================================================================== 名前をつけた選択（slot: 0〜8）。ids は人の ID（tp3 など）で持つので、人数が変わっても使える
  function saveNamed(list, slot, name, idNames) {
    const out = (list || []).slice();
    while (out.length <= slot) out.push(null);
    out[slot] = {name: String(name || `選択${slot + 1}`), ids: [...idNames]};
    return out;
  }
  function recallNamed(list, slot, D) {
    const it = list && list[slot];
    if (!it) return null;
    const idx = new Map(D.performers.map((p, i) => [p.id, i]));
    return it.ids.map(n => idx.get(n)).filter(i => i != null);
  }

  // ===================================================================== 見せ方
  // 前後のセットを薄く重ねる（残像）。offset < 0 が前、> 0 が後ろ。不透明度は遠いほど薄い
  function onionData(D, k, nPrev, nNext, o) {
    o = o || {};
    const out = [], base = o.base == null ? 0.5 : o.base, n = D.sets.length;
    for (let d = 1; d <= nPrev; d++) { const j = k - d; if (j < 0) break; out.push({k: j, offset: -d, op: Math.round(base / d * 1000) / 1000, pos: D.sets[j].pos}); }
    for (let d = 1; d <= nNext; d++) { const j = k + d; if (j >= n) break; out.push({k: j, offset: d, op: Math.round(base / d * 1000) / 1000, pos: D.sets[j].pos}); }
    return out;
  }
  // 1カウントあたりの歩数（歩）。静止は 0
  function stepsPerCount(D, k, i, moveInfo) {
    if (k <= 0 || !D.sets[k]) return 0;
    const mi = moveInfo ? moveInfo(D, k, i) : null;
    let per, moved, dur;
    if (mi) { per = mi.per; moved = mi.moved; dur = mi.dur; }
    else { const a = D.sets[k - 1].pos[i], b = D.sets[k].pos[i]; moved = Math.hypot(b[0] - a[0], b[1] - a[1]); dur = D.sets[k].counts; per = dur > 0 ? moved / dur : 0; }
    return {perCount: toSteps(D, per), steps: toSteps(D, moved), meters: toMeters(D, moved), counts: dur, moved};
  }
  const HEAT = [[0.0001, '#6b7280', '止まっている'], [0.5, '#3b82f6', '〜0.5歩/カウント'], [0.9, '#22c55e', '〜0.9'], [1.1, '#a3e635', '〜1.1（標準）'], [1.3, '#facc15', '〜1.3'], [1.6, '#fb923c', '〜1.6'], [Infinity, '#ef4444', '1.6より速い']];
  function heatColor(perCount) { for (const [mx, c] of HEAT) if (perCount < mx) return c; return HEAT[HEAT.length - 1][1]; }
  // 2つのセットの比較（ghost 側と今の側）
  function compareSets(D, ka, kb) {
    const A = D.sets[ka].pos, B = D.sets[kb].pos, rows = [];
    let moved = 0, maxd = 0, maxwho = -1;
    for (let i = 0; i < A.length; i++) { const d = Math.hypot(A[i][0] - B[i][0], A[i][1] - B[i][1]); if (d > 1e-6) moved++; if (d > maxd) { maxd = d; maxwho = i; } rows.push(d); }
    return {moved, same: A.length - moved, maxDist: maxd, maxWho: maxwho, dist: rows};
  }
  // 2つのショー（スナップショットの比較）。セット名で突き合わせる
  function diffShows(Da, Db) {
    const byName = new Map(Db.sets.map((s, k) => [s.name, k])), sets = [];
    Da.sets.forEach((s, ka) => {
      const kb = byName.get(s.name);
      if (kb == null) { sets.push({name: s.name, status: 'removed'}); return; }
      const idb = new Map(Db.performers.map((p, i) => [p.id, i]));
      let moved = 0, maxd = 0;
      Da.performers.forEach((p, i) => { const j = idb.get(p.id); if (j == null) return; const a = s.pos[i], b = Db.sets[kb].pos[j], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 1e-6) moved++; if (d > maxd) maxd = d; });
      const cd = s.counts !== Db.sets[kb].counts;
      sets.push({name: s.name, status: moved || cd ? 'changed' : 'same', moved, maxDist: maxd, counts: [s.counts, Db.sets[kb].counts]});
    });
    const names = new Set(Da.sets.map(s => s.name));
    Db.sets.forEach(s => { if (!names.has(s.name)) sets.push({name: s.name, status: 'added'}); });
    const ida = new Set(Da.performers.map(p => p.id)), idb2 = new Set(Db.performers.map(p => p.id));
    return {sets, membersAdded: Db.performers.filter(p => !ida.has(p.id)).map(p => p.id), membersRemoved: Da.performers.filter(p => !idb2.has(p.id)).map(p => p.id), changed: sets.filter(s => s.status !== 'same').length};
  }

  // ===================================================================== 編集の内容を一行で（元に戻す履歴用）
  function describeEdit(prev, next) {
    if (prev === next) return '変更なし';
    const a = String(prev || '').split('\n'), b = String(next || '').split('\n');
    let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
    let ea = a.length - 1, eb = b.length - 1; while (ea >= s && eb >= s && a[ea] === b[eb]) { ea--; eb--; }
    const header = (arr, idx) => { for (let j = Math.min(idx, arr.length - 1); j >= 0; j--) { const m = arr[j].match(/^\s*set\s+("[^"]*"|\S+)/); if (m) return m[1].replace(/"/g, ''); if (/^\s*show\b/.test(arr[j])) return null; } return null; };
    const setsTouched = new Set();
    for (let j = s; j <= Math.max(eb, s); j++) { const h = header(b, j); if (h != null) setsTouched.add(h); }
    const names = [...setsTouched];
    const dl = (eb - s + 1) - (ea - s + 1), n = Math.max(ea - s + 1, eb - s + 1);
    let what = '編集';
    if (ea < s && eb >= s) what = '追加'; else if (eb < s && ea >= s) what = '削除';
    else if (names.length === 0) what = '設定を編集';
    const head = names.length ? `セット ${names.slice(0, 3).join('・')}${names.length > 3 ? ' ほか' : ''} を${what}` : (/設定/.test(what) ? 'ショー設定を編集' : `ショー設定を${what}`);
    return `${head}（${Math.max(1, n)}行${dl > 0 ? `・+${dl}` : dl < 0 ? `・${dl}` : ''}）`;
  }

  // ===================================================================== データの出し入れ
  const cell = v => { const s = String(v == null ? '' : v); return /[",\r\n\t]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const num = (v, n) => String(Math.round(v * Math.pow(10, n == null ? 3 : n)) / Math.pow(10, n == null ? 3 : n));
  // 全セットの座標表。units: 'both' | 'm' | 'steps'。cast: {ID: 名前}
  function coordsRows(D, o) {
    o = o || {};
    const units = o.units || 'both', cast = o.cast || {}, sets = o.sets || D.sets.map((_, k) => k), instrName = o.instrName || (x => x || '');
    const head = ['セット', 'セット名', '開始カウント', 'カウント数', 'ID', 'パート', '楽器', '名前'];
    if (units !== 'steps') head.push('X(m)', 'Y(m)');
    if (units !== 'm') head.push('X(歩)', 'Y(歩)');
    head.push('向き(度)');
    const rows = [head], u = unitM(D), st = strideM(D);
    for (const k of sets) {
      const s = D.sets[k]; if (!s) continue;
      D.performers.forEach((p, i) => {
        const sec = D.sections[p.sec], q = s.pos[i], r = [k + 1, s.name, s.start, s.counts, p.id, sec.label, instrName(sec.instrument), cast[p.id] || ''];
        if (units !== 'steps') r.push(num(q[0] * u), num(q[1] * u));
        if (units !== 'm') r.push(num(q[0] * u / st, 2), num(q[1] * u / st, 2));
        const f = s.face && s.face[i]; r.push(f == null ? '' : num(((f + 90) % 360 + 360) % 360, 1));
        rows.push(r);
      });
    }
    return rows;
  }
  const toCSV = (rows, o) => (o && o.bom === false ? '' : '﻿') + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  const toTSV = rows => rows.map(r => r.map(c => String(c == null ? '' : c).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
  // 区切り文字を判定して、引用符つきのセルも読める表の読み取り（CSV・TSV・Excel からの貼り付け）
  function parseTable(text) {
    let t = String(text == null ? '' : text).replace(/^﻿/, '');
    // 区切りの判定: 最初の行（引用符の外）にある文字を数える
    const cnts = {'\t': 0, ',': 0, ';': 0, '，': 0};
    { let qq = false, seen = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === '"') { qq = !qq; seen = true; continue; } if (qq) continue; if (c === '\n') { if (seen) break; continue; } if (c in cnts) cnts[c]++; if (!/\s/.test(c)) seen = true; } }
    const first = t.split(/\r?\n/).find(l => l.trim()) || '';
    let d = cnts['\t'] > 0 ? '\t' : cnts[','] > 0 ? ',' : cnts[';'] > 0 ? ';' : cnts['，'] > 0 ? '，' : /\s{2,}/.test(first) ? 'ws2' : ' ';
    const rows = []; let row = [], cur = '', q = false, any = false;
    const push = () => { row.push(cur.trim()); cur = ''; };
    const endRow = () => { push(); if (row.some(c => c !== '')) rows.push(row); row = []; any = false; };
    if (d === 'ws2' || d === ' ') {
      for (const line of t.split(/\r?\n/)) { if (!line.trim()) continue; rows.push((d === 'ws2' ? line.trim().split(/\s{2,}|\t/) : line.trim().split(/\s+/)).map(c => c.trim())); }
      return rows;
    }
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
      if (c === '"' && cur === '') { q = true; any = true; continue; }
      if (c === d) { push(); any = true; continue; }
      if (c === '\r') continue;
      if (c === '\n') { endRow(); continue; }
      cur += c; any = true;
    }
    if (any || cur !== '' || row.length) endRow();
    return rows;
  }
  const HEAD_WORDS = /^(id|名前|氏名|なまえ|パート|楽器|番号|name|part|instrument|no\.?|ふりがな|メンバー|section|セクション|担当|学年|役)$/i;
  function looksLikeHeader(row) { return row.filter(c => HEAD_WORDS.test(String(c).trim())).length >= 1 && row.every(c => !/^[a-z]{1,4}\d{1,3}$/i.test(String(c).trim())); }
  // 名簿の取り込み。opts: {header: 'auto'|true|false, idCol, nameCol, partCol, mode: 'auto'|'id'|'order'|'part-num', order}
  function mapCast(rows, D, o) {
    o = o || {};
    const body = (o.header === true || (o.header !== false && rows.length && looksLikeHeader(rows[0]))) ? rows.slice(1) : rows.slice();
    const head = body === rows ? null : rows[0];
    const ncol = Math.max(0, ...rows.map(r => r.length));
    const findCol = (re) => head ? head.findIndex(c => re.test(String(c).trim())) : -1;
    let idCol = o.idCol != null ? o.idCol : findCol(/^(id|番号|no\.?|メンバー)$/i), nameCol = o.nameCol != null ? o.nameCol : findCol(/^(名前|氏名|なまえ|name)$/i);
    let partCol = o.partCol != null ? o.partCol : findCol(/^(パート|楽器|part|section|セクション|instrument|担当)$/i);
    const ids = new Set(D.performers.map(p => p.id.toLowerCase()));
    if (idCol == null || idCol < 0) { // ID らしい列を探す
      let best = -1, bs = 0;
      for (let c = 0; c < ncol; c++) { const n = body.filter(r => ids.has(String(r[c] || '').trim().toLowerCase())).length; if (n > bs) { bs = n; best = c; } }
      if (best >= 0 && bs >= Math.max(1, body.length * 0.5)) idCol = best; else idCol = -1;
    }
    if (nameCol == null || nameCol < 0) {
      nameCol = -1;
      const cand = []; for (let c = 0; c < ncol; c++) if (c !== idCol && c !== partCol) cand.push(c);
      nameCol = (idCol >= 0 ? cand.find(c => c > idCol) : undefined) ?? cand[0] ?? -1;
    }
    let mode = o.mode || 'auto';
    if (mode === 'auto') mode = idCol >= 0 ? 'id' : (partCol >= 0 ? 'part-num' : 'order');
    const assign = {}, problems = [];
    const secKey = s => [s.id, s.label, s.instrument].map(normT);
    if (mode === 'id') {
      for (const r of body) {
        const id = String(r[idCol] || '').trim(), nm = String(r[nameCol] == null ? '' : r[nameCol]).trim(), p = D.performers.find(q => q.id.toLowerCase() === id.toLowerCase());
        if (!p) { if (id || nm) problems.push(`「${id}」という人がいません`); continue; }
        if (nm) assign[p.id] = nm;
      }
    } else if (mode === 'part-num') {
      const cnt = {};
      for (const r of body) {
        const pn = normT(r[partCol] || ''), nm = String(r[nameCol] == null ? '' : r[nameCol]).trim();
        const si = D.sections.findIndex(s => secKey(s).includes(pn) || (pn && secKey(s).some(k => k.includes(pn))));
        if (si < 0) { if (nm) problems.push(`パート「${r[partCol]}」が見つかりません`); continue; }
        cnt[si] = (cnt[si] || 0) + 1;
        const p = D.performers.filter(q => q.sec === si)[cnt[si] - 1];
        if (!p) { problems.push(`${D.sections[si].label} の人数をこえました（${nm}）`); continue; }
        if (nm) assign[p.id] = nm;
      }
    } else { // order: 並びの順（o.order に人の番号の並びを渡せる。なければ名簿の順）
      const order = o.order && o.order.length ? o.order : D.performers.map((_, i) => i);
      body.forEach((r, j) => {
        const nm = String(r[nameCol < 0 ? 0 : nameCol] == null ? '' : r[nameCol < 0 ? 0 : nameCol]).trim();
        if (j >= order.length) { if (nm) problems.push(`人数（${order.length}）をこえました: ${nm}`); return; }
        if (nm) assign[D.performers[order[j]].id] = nm;
      });
    }
    return {assign, problems, mode, idCol, nameCol, partCol, rows: body.length, header: !!head};
  }
  // ふつうの文字から連番の名前を作る（「メンバー{n}」の {n} を 1, 2, 3 … または 01, 02 …）
  function serialNames(pattern, n, start, pad) {
    const out = [];
    for (let j = 0; j < n; j++) { const v = String((start == null ? 1 : start) + j); out.push(String(pattern).replace(/\{n\}/g, pad ? v.padStart(pad, '0') : v)); }
    return out;
  }

  // ===================================================================== カウント計算
  function countCalc(o) {
    const bpm = +o.bpm, counts = +o.counts;
    if (!(bpm > 0)) return null;
    const spc = 60 / bpm, beatsPerBar = o.beatsPerBar || 4;
    const mm = s => { const m = Math.floor(s / 60); return `${m}:${(s - m * 60 < 10 ? '0' : '') + (s - m * 60).toFixed(1)}`; };
    const out = {secPerCount: spc, bars: isFinite(counts) ? counts / beatsPerBar : NaN};
    if (isFinite(counts)) { out.seconds = counts * spc; out.mmss = mm(out.seconds); }
    if (o.seconds != null && isFinite(+o.seconds)) { out.countsFor = +o.seconds / spc; }
    out.perMinute = bpm;
    return out;
  }

  // ===================================================================== 矢印キーで「次の人」を探す（Alt+矢印）
  // 現在の人 cur から dir（'l','r','u','d'。u = 奥）の向きにいちばん近い人。45°以内を優先、なければ反対側以外
  function nearestInDirection(pos, cur, dir, skip) {
    const c = pos[cur], v = {l: [-1, 0], r: [1, 0], u: [0, 1], d: [0, -1]}[dir];
    if (!c || !v) return -1;
    let best = -1, bs = Infinity;
    pos.forEach((p, i) => {
      if (i === cur || (skip && skip(i))) return;
      const dx = p[0] - c[0], dy = p[1] - c[1], along = dx * v[0] + dy * v[1], d = Math.hypot(dx, dy);
      if (along <= 1e-9) return;
      const cross = Math.abs(dx * v[1] - dy * v[0]), score = along + 2.2 * cross + (d < 1e-9 ? 1e9 : 0);
      if (score < bs - 1e-12) { bs = score; best = i; }
    });
    return best;
  }

  const api = {
    unitM, strideM, toMeters, toSteps, fieldMid, fieldBox,
    ALIGN_MODES, align, distribute, distributePath, equalizeSpacing, mirrorAcross, makeSymmetric, snapLattice, transform, centerOf, orderOnField, chainOrder, pointAlong, polyLen, principalAxis,
    measure, angleAt, rulerTicks,
    normT, tokenize, parseFilter, evalFilter, buildMembers, selectBy, sameSection, sameInstrument, invert, segInter, crossingMembers, saveNamed, recallNamed,
    onionData, stepsPerCount, heatColor, HEAT, compareSets, diffShows, describeEdit,
    coordsRows, toCSV, toTSV, parseTable, mapCast, looksLikeHeader, serialNames, countCalc, nearestInDirection,
  };
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = JKPC;
else if (typeof window !== 'undefined') window.JKPC = JKPC;
