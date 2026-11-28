// 仮想クリニック（Pyware 3D の Stride / Collision / Continuity / Direction Change アナライザーに相当）。ブラウザ・node 共用。
// 計算済みデータ D（コンパイル結果）だけを読む。モデルや言語の項目は触らない。
//   JKClinic.analyze(D, {maxstep, clearance, turnDeg, state}) -> {findings[], stats, score, cats}
//     findings[i] = {cat: 'stride'|'collision'|'continuity'|'direction', sev: 'bad'|'warn'|'info', set, at（カウント）, who[], title, msg}
//   JKClinic.moveInfo(D, k, i) -> セット k-1 → k の動き（距離・カウント・1カウントあたり・8 to 5 換算・進行方向）
//   JKClinic.compass(D, angleDeg) -> 「上手へ」「客席側へ」など
// 動きの計算は motion.js の jkState（opts.state で差し替え可）。
const JKClinic = (function () {
  'use strict';
  const RAD = 180 / Math.PI;
  const isFB = D => D.field && D.field.type === 'football';
  const R2 = (v, n) => { const p = Math.pow(10, n || 0); return Math.round(v * p) / p; };
  const fmt = v => String(R2(v, 1));
  // 角度（フィールドの座標系: 0° = 上手(+x)、90° = 奥(+y)）の差を 0〜180 に
  const angDiff = (a, b) => { let d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const angOf = v => Math.atan2(v[1], v[0]) * RAD;
  function compass(D, a) {
    const fb = isFB(D), E = fb ? 'サイド2' : '上手', W = fb ? 'サイド1' : '下手';
    let d = ((a % 360) + 360) % 360;
    const names = [`${E}へ`, `奥・${E}寄りへ斜め`, '奥へ', `奥・${W}寄りへ斜め`, `${W}へ`, `客席側・${W}寄りへ斜め`, '客席側へ', `客席側・${E}寄りへ斜め`];
    return names[Math.round(d / 45) % 8];
  }
  const limitOf = (D, o) => {
    if (o && o.maxstep != null && o.maxstep !== '' && +o.maxstep > 0) return isFB(D) ? 8 / +o.maxstep : +o.maxstep;   // 入力は football なら「N to 5」、他は m/カウント
    return isFB(D) ? 8 / 6 : 0.8;                                                                                   // 体育館 0.8m / football 6 to 5
  };
  // 1 カウントあたりの移動量（フィールド単位）→ 「N to 5」（5m または 5ヤードを何カウントで歩くか）
  const to5 = (D, per) => per > 1e-9 ? (isFB(D) ? 8 : 5) / per * (isFB(D) ? 1 : 1) : Infinity;

  function moveInfo(D, k, i) {
    if (k <= 0 || !D.sets[k]) return null;
    const s = D.sets[k], a = D.sets[k - 1].pos[i], b = s.pos[i];
    const moved = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dur = Math.max(0, (s.end ? s.end[i] : s.counts) - (s.wait ? s.wait[i] : 0));
    const per = dur > 0 ? moved / dur : 0;
    // 進行方向: 経路があれば最初と最後の線分、なければ a → b
    let dir0 = [b[0] - a[0], b[1] - a[1]], dir1 = dir0;
    const route = s.route && s.route[i];
    if (route && route.length >= 2) {
      const f = route[1], l = route[route.length - 1], pl = route[route.length - 2];
      dir0 = [f[0] - route[0][0], f[1] - route[0][1]]; dir1 = [l[0] - pl[0], l[1] - pl[1]];
    }
    return {k, i, from: a, to: b, moved, dur, per, wait: s.wait ? s.wait[i] : 0, end: s.end ? s.end[i] : s.counts, counts: s.counts, to5: to5(D, per),
      angle: moved > 1e-6 ? angOf([b[0] - a[0], b[1] - a[1]]) : null, a0: moved > 1e-6 ? angOf(dir0) : null, a1: moved > 1e-6 ? angOf(dir1) : null,
      face: s.face ? s.face[i] : null, step: s.step ? s.step[i] : null, bend: s.bend ? s.bend[i] : 0, route: !!route};
  }

  const BUCKETS = [   // 「5m（5ヤード）を何カウントで歩くか」の区分
    {id: 'run', label: '5未満（走り）', max: 5}, {id: 'b6', label: '5〜6.5', max: 6.5}, {id: 'b7', label: '6.5〜7.5', max: 7.5}, {id: 'b8', label: '7.5〜8.5（標準 8 to 5）', max: 8.5},
    {id: 'b10', label: '8.5〜11', max: 11}, {id: 'b12', label: '11〜14', max: 14}, {id: 'b16', label: '14〜20', max: 20}, {id: 'slow', label: '20より遅い', max: Infinity},
  ];

  function segCross(p, p2, q, q2) {
    const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const d1 = d(q, q2, p), d2 = d(q, q2, p2), d3 = d(p, p2, q), d4 = d(p, p2, q2);
    return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
  }

  function analyze(D, o) {
    o = o || {};
    const F = [], nP = D.performers.length, nS = D.sets.length, fb = isFB(D);
    const id = i => D.performers[i].id, setN = k => D.sets[k].name;
    const unit = fb ? '歩' : 'm', lim = limitOf(D, o);
    const turn = o.turnDeg || 135, clearance = o.clearance || D.clearance || 0.6;
    const add = f => { f.at = f.at == null ? D.sets[f.set].start : f.at; F.push(f); };
    const stepTxt = per => per < 1e-6 ? '静止' : fb ? `${fmt(8 / per)} to 5` : `${fmt(5 / per)}カウントで5m（歩幅${R2(per * 100)}cm）`;
    // ---- 歩幅 ----
    const hist = BUCKETS.map(b => ({id: b.id, label: b.label, n: 0, max: b.max}));
    let nMove = 0, sumPer = 0, maxPer = 0, maxAt = null, nStill = 0;
    const strides = [], moves = [];   // moves[k][i]
    for (let k = 0; k < nS; k++) { moves.push([]); for (let i = 0; i < nP; i++) moves[k].push(moveInfo(D, k, i)); }
    for (let k = 1; k < nS; k++) for (let i = 0; i < nP; i++) {
      const m = moves[k][i];
      if (m.moved < 1e-6) { nStill++; continue; }
      nMove++; sumPer += m.per; strides.push(m.per);
      if (m.per > maxPer) { maxPer = m.per; maxAt = m; }
      const b = hist.find(h => m.to5 < h.max); b.n++;
      const ratio = m.per / lim;
      if (ratio > 1.0 + 1e-9) add({cat: 'stride', sev: 'bad', set: k, at: D.sets[k].start + m.wait, who: [i], ratio, title: '大股', msg: `${id(i)}（セット${setN(k)}）: ${stepTxt(m.per)}。上限を ${Math.round((ratio - 1) * 100)}% 超えています（${fmt(m.moved)}${unit}を${fmt(m.dur)}カウント）`});
      else if (ratio > 0.9) add({cat: 'stride', sev: 'warn', set: k, at: D.sets[k].start + m.wait, who: [i], ratio, title: '上限ぎりぎり', msg: `${id(i)}（セット${setN(k)}）: ${stepTxt(m.per)}。上限の ${Math.round(ratio * 100)}%（${fmt(m.moved)}${unit}を${fmt(m.dur)}カウント）`});
    }
    // 同じセット・同じパートで歩幅の差が大きい（そろって着くための速さの差）
    for (let k = 1; k < nS; k++) {
      const by = new Map();
      for (let i = 0; i < nP; i++) { const m = moves[k][i]; if (m.moved < 1e-6) continue; const sc = D.performers[i].sec; (by.get(sc) || by.set(sc, []).get(sc)).push(m); }
      for (const [sc, arr] of by) {
        if (arr.length < 3) continue;
        const mx = arr.reduce((a, b) => a.per > b.per ? a : b), mn = arr.reduce((a, b) => a.per < b.per ? a : b);
        if (mn.per > 1e-6 && mx.per / mn.per >= 4 && mx.per / lim > 0.6) add({cat: 'stride', sev: 'info', set: k, who: [mx.i, mn.i], title: '歩幅の差', msg: `セット${setN(k)}の${D.sections[sc].label}: ${id(mx.i)}は${stepTxt(mx.per)}、${id(mn.i)}は${stepTxt(mn.per)}。歩幅の差が大きい（${Math.round(mx.per / mn.per)}倍）`});
      }
    }
    const sorted = strides.slice().sort((a, b) => a - b), pct = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0;
    const worst = []; for (let k = 1; k < nS; k++) for (let i = 0; i < nP; i++) { const m = moves[k][i]; if (m.moved > 1e-6) worst.push(m); }
    worst.sort((a, b) => b.per - a.per);
    // ---- 衝突 ----
    const nBadCol = {n: 0};
    for (const w of D.warnings) if (w.kind === '衝突') { nBadCol.n++; add({cat: 'collision', sev: 'bad', set: w.set, at: w.at, who: w.who.slice(), title: '衝突', msg: w.msg}); }
    // 場外・大股はエンジンの警告も拾う（歩幅の上限が違う設定でも見落とさない）
    for (const w of D.warnings) if (w.kind === '場外') add({cat: 'continuity', sev: 'bad', set: w.set, at: w.at, who: w.who.slice(), title: '場外', msg: w.msg});
    // 近接（衝突の距離の 1.0〜1.6 倍）: 動きの途中を 0.5 カウントごとに見る
    {
      const st = o.state || (typeof jkState === 'function' ? jkState : null);
      if (st && nP > 1) {
        const seen = new Set(F.filter(f => f.cat === 'collision').map(f => f.set + ':' + [...f.who].sort().join(',')));
        for (let k = 1; k < nS; k++) {
          const s = D.sets[k]; if (s.counts <= 0) continue;
          const moving = []; for (let i = 0; i < nP; i++) if (moves[k][i].moved > 1e-6) moving.push(i);
          if (!moving.length) continue;
          const steps = Math.max(2, Math.ceil(s.counts * 2)), best = new Map();
          let prevPos = null;
          for (let q = 0; q <= steps; q++) {
            const t = s.start + s.counts * q / steps, pos = new Array(nP);
            for (let i = 0; i < nP; i++) pos[i] = moves[k][i].moved > 1e-6 ? st(D, i, t).p : s.pos[i];
            // 動く人と、その近くの全員だけを比べる
            for (const a of moving) for (let b = 0; b < nP; b++) {
              if (b === a || (moves[k][b].moved > 1e-6 && b < a)) continue;
              const d = Math.hypot(pos[a][0] - pos[b][0], pos[a][1] - pos[b][1]);
              if (d >= clearance * 1.6) continue;
              const key = a < b ? a + ',' + b : b + ',' + a, cur = best.get(key);
              if (!cur || d < cur.d) best.set(key, {d, t});
            }
            prevPos = pos;
          }
          for (const [key, v] of best) {
            if (v.d < clearance || seen.has(k + ':' + key)) continue;
            const [a, b] = key.split(',').map(Number);
            add({cat: 'collision', sev: 'warn', set: k, at: v.t, who: [a, b], title: '近い', msg: `セット${setN(k)}への移動中（${fmt(v.t - s.start)}カウント目）: ${id(a)} と ${id(b)} が ${R2(v.d, 2)}${unit} まで接近（衝突の目安 ${R2(clearance, 2)}${unit}）`});
          }
        }
      }
    }
    // ---- 連続性 ----
    for (let k = 1; k < nS; k++) for (let i = 0; i < nP; i++) {
      const m = moves[k][i];
      if (m.moved > 1e-6 && D.sets[k].counts <= 0) add({cat: 'continuity', sev: 'bad', set: k, who: [i], title: '瞬間移動', msg: `${id(i)}（セット${setN(k)}）: カウント0なのに ${fmt(m.moved)}${unit} 位置が変わります（飛んでいます）`});
      // 速さの急変（前のセットも動いていて、歩幅が 2.5 倍以上変わる）
      if (k >= 2) {
        const p = moves[k - 1][i];
        if (p.moved > 1e-6 && m.moved > 1e-6 && p.per > 0 && m.per > 0) {
          const r = m.per / p.per;
          if ((r >= 2.5 || r <= 1 / 2.5) && Math.max(m.per, p.per) / lim > 0.45) add({cat: 'continuity', sev: 'warn', set: k, who: [i], title: '速さの急変', msg: `${id(i)}: セット${setN(k - 1)}は${stepTxt(p.per)}、セット${setN(k)}は${stepTxt(m.per)}。速さが急に変わります`});
        }
      }
    }
    // 動線の交差: 同じセクションの人どうしの線が交わる（よじれ）
    for (let k = 1; k < nS; k++) {
      const s = D.sets[k]; if (s.counts <= 0) continue;
      const by = new Map();
      for (let i = 0; i < nP; i++) { if (moves[k][i].moved < 0.3) continue; const sc = D.performers[i].sec; (by.get(sc) || by.set(sc, []).get(sc)).push(i); }
      for (const [sc, arr] of by) {
        if (arr.length < 2 || arr.length > 120) continue;
        const pairs = []; let n = 0;
        for (let x = 0; x < arr.length; x++) for (let y = x + 1; y < arr.length; y++) {
          const a = moves[k][arr[x]], b = moves[k][arr[y]];
          if (a.route || b.route || Math.abs(a.bend) > 1e-6 || Math.abs(b.bend) > 1e-6) continue;
          if (segCross(a.from, a.to, b.from, b.to)) { n++; if (pairs.length < 6) pairs.push([arr[x], arr[y]]); }
        }
        if (n >= 1) {
          const involved = new Set(); pairs.forEach(p => p.forEach(v => involved.add(v)));
          add({cat: 'continuity', sev: n >= 6 ? 'warn' : 'info', set: k, who: [...involved], title: '動線の交差', msg: `セット${setN(k)}の${D.sections[sc].label}: 同じパートの動線が ${n} か所で交差（例: ${pairs.slice(0, 3).map(p => id(p[0]) + '×' + id(p[1])).join('、')}）`});
        }
      }
    }
    // 立ちっぱなし（ホールド）: 全体としてほぼ動かないのに長いカウント
    for (let k = 1; k < nS; k++) {
      const s = D.sets[k], total = s.counts + s.hold;
      if (total < 16) continue;
      const idle = []; for (let i = 0; i < nP; i++) if (moves[k][i].moved < 1e-6 && (k + 1 >= nS || moves[k + 1][i].moved < 1e-6)) idle.push(i);
      if (idle.length === nP) add({cat: 'continuity', sev: 'info', set: k, who: [], title: '全員静止', msg: `セット${setN(k)}は ${fmt(total)} カウントのあいだ誰も動きません`});
    }
    // ---- 方向転換 ----
    for (let k = 2; k < nS; k++) for (let i = 0; i < nP; i++) {
      const p = moves[k - 1][i], m = moves[k][i];
      if (p.a1 == null || m.a0 == null) continue;
      if (Math.min(p.moved, m.moved) < (D.field.stride_m || 0.625) * (fb ? 0 : 1) + (fb ? 2 : 0)) continue;   // 1歩未満の動きは除く
      const gap = D.sets[k - 1].hold + m.wait + Math.max(0, p.counts - p.end);   // 止まっている時間
      const d = angDiff(p.a1, m.a0);
      if (d >= turn && gap < 1) add({cat: 'direction', sev: d >= 165 && Math.max(p.per, m.per) / lim > 0.6 ? 'bad' : 'warn', set: k, at: D.sets[k].start + m.wait, who: [i], angle: d, title: '急な方向転換', msg: `${id(i)}: セット${setN(k - 1)}は${compass(D, p.a1)}、セット${setN(k)}は${compass(D, m.a0)}。止まらずに ${Math.round(d)}° 向きが変わります`});
      else if (d >= 165 && gap < 2) add({cat: 'direction', sev: 'info', set: k, at: D.sets[k].start + m.wait, who: [i], angle: d, title: '反転', msg: `${id(i)}: セット${setN(k - 1)}→${setN(k)}で ほぼ逆向き（${Math.round(d)}°）。間は ${fmt(gap)} カウントだけです`});
    }
    // 後ろ向きに速く進む（向きを指定していて、進行方向と大きくずれる／後ろ歩き）
    for (let k = 1; k < nS; k++) for (let i = 0; i < nP; i++) {
      const m = moves[k][i];
      if (m.angle == null || m.per / lim < 0.45) continue;
      const back = m.step === 'back';
      const off = m.face != null ? angDiff(m.face, m.angle) : 0;
      if (back || off > 120) add({cat: 'direction', sev: m.per / lim > 0.8 ? 'bad' : 'warn', set: k, at: D.sets[k].start + m.wait, who: [i], title: '後ろ向きで速い', msg: `${id(i)}（セット${setN(k)}）: ${back ? 'バックワードで' : `進行方向と ${Math.round(off)}° ずれた向きで`}${stepTxt(m.per)}。後ろ向きの高速移動は転倒しやすい動きです`});
    }
    // ---- 集計 ----
    const cats = {stride: {bad: 0, warn: 0, info: 0}, collision: {bad: 0, warn: 0, info: 0}, continuity: {bad: 0, warn: 0, info: 0}, direction: {bad: 0, warn: 0, info: 0}};
    for (const f of F) cats[f.cat][f.sev]++;
    const T = Math.max(1, (nS - 1) * nP);
    const raw = c => (c.bad * 3 + c.warn * 0.5 + c.info * 0.1) / T * 150;          // 全移動のうち、どれだけ指摘があるか
    let pen = 0;
    for (const c of Object.keys(cats)) { const r = raw(cats[c]); cats[c].score = Math.max(0, Math.round(100 - r)); pen += Math.min(35, r); }
    const all = {bad: 0, warn: 0, info: 0}; for (const f of F) all[f.sev]++;
    const score = Math.max(0, Math.round(100 - pen));
    const sevRank = {bad: 0, warn: 1, info: 2};
    F.sort((a, b) => sevRank[a.sev] - sevRank[b.sev] || a.set - b.set || a.at - b.at);
    return {
      findings: F, cats, score, counts: all,
      stats: {limit: lim, limitText: fb ? `${fmt(8 / lim)} to 5` : `${R2(lim * 100)}cm/カウント`, moves: nMove, still: nStill, mean: nMove ? sumPer / nMove : 0, p95: pct(0.95), max: maxPer, maxMove: maxAt, hist, worst: worst.slice(0, 12), unit, fb,
        perText: per => stepTxt(per)},
    };
  }
  return {analyze, moveInfo, compass, angDiff, to5, BUCKETS};
})();
if (typeof module !== 'undefined') module.exports = JKClinic;
