// 音楽との同期（ブラウザ・node 共用）。曲のファイルを読み込み、拍とテンポを見つけ、ショーのカウントを曲に合わせる。
// 曲そのものは .jk には入らない（この端末の IndexedDB に、ショーの名前をキーにして保存する）。同期の結果は小さな JSON で書き出し・読み込みできる。
//
//   解析（音の配列だけで動く。AudioBuffer は不要）
//     JKSync.analyze(Float32Array mono, sampleRate, opts) -> {bpm, confidence, beats[秒], onsets[秒], duration}
//     JKSync.peaks(samples, sr, perSec) -> Float32Array [min0,max0,min1,max1,…]（波形表示用）
//     JKSync.fromTaps(秒の配列, {latency}) -> {bpm, beats}
//     JKSync.mixMono(AudioBuffer) -> Float32Array
//   カウント ⇄ 秒
//     JKSync.secOfCount(D, t) / JKSync.countOfSec(D, s)   … ショーの頭（t=0）からの秒（セットごとのテンポ。ホールド込み）
//     JKSync.beatTime(beats, pos)                         … 拍の位置（小数可）→ 秒（端は外へ延長）
//   カウントを曲に合わせる
//     JKSync.buildTempoMap(D, sync, opts) -> {tempos[セットごと BPM], showTempo, offset, drift}
//     JKSync.verify(D, sync, tempos, offset) -> {maxMs, rows}
//   書き出し・読み込み
//     JKSync.toJSON(sync) / JKSync.fromJSON(text)
//   ブラウザ専用: JKSync.store（IndexedDB）, JKSync.Player（WebAudio 再生。アニメーションの時計になる）
const JKSync = (function () {
  'use strict';

  // ---------- FFT ----------
  function makeFFT(n) {
    const lg = Math.round(Math.log2(n)), rev = new Uint32Array(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < lg; b++) if (i & (1 << b)) r |= 1 << (lg - 1 - b); rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
    return function (re, im) {
      for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (let size = 2; size <= n; size <<= 1) {
        const half = size >> 1, step = n / size;
        for (let i = 0; i < n; i += size) for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half, tr = re[l] * cos[k] - im[l] * sin[k], ti = re[l] * sin[k] + im[l] * cos[k];
          re[l] = re[j] - tr; im[l] = im[j] - ti; re[j] += tr; im[j] += ti;
        }
      }
    };
  }

  function mixMono(buf) {
    const n = buf.length, ch = buf.numberOfChannels, out = new Float32Array(n);
    for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / ch; }
    return out;
  }
  function decimate(x, f) {
    if (f <= 1) return x;
    const n = Math.floor(x.length / f), y = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < f; j++) s += x[i * f + j]; y[i] = s / f; }
    return y;
  }

  // ---------- 波形の山（表示用）----------
  function peaks(x, sr, perSec) {
    perSec = perSec || 100;
    const n = Math.max(1, Math.ceil(x.length / sr * perSec)), per = sr / perSec, out = new Float32Array(n * 2);
    for (let b = 0; b < n; b++) {
      let mn = 0, mx = 0; const a = Math.floor(b * per), e = Math.min(x.length, Math.floor((b + 1) * per));
      for (let i = a; i < e; i++) { const v = x[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      out[b * 2] = mn; out[b * 2 + 1] = mx;
    }
    return out;
  }

  // ---------- オンセット（音の立ち上がり）----------
  // スペクトルフラックス（対数圧縮）。戻りの dt は 1 フレームの秒数
  function onsetEnvelope(x, sr) {
    const f = Math.max(1, Math.floor(sr / 22050)), y = decimate(x, f), r = sr / f;
    const N = 1024, H = 256, bins = N / 2, fft = makeFFT(N), win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
    const frames = Math.max(0, Math.floor((y.length - N) / H) + 1), env = new Float32Array(frames), prev = new Float32Array(bins), re = new Float32Array(N), im = new Float32Array(N);
    const lo = Math.max(1, Math.floor(60 / (r / N))), hi = Math.min(bins, Math.floor(9000 / (r / N)));
    for (let t = 0; t < frames; t++) {
      const o = t * H;
      for (let i = 0; i < N; i++) { re[i] = y[o + i] * win[i]; im[i] = 0; }
      fft(re, im);
      let flux = 0;
      for (let k = lo; k < hi; k++) { const m = Math.log1p(Math.hypot(re[k], im[k]) * 8); const d = m - prev[k]; if (d > 0) flux += d; prev[k] = m; }
      env[t] = flux;
    }
    // 平均を引いて 0 以上に（ゆるやかな背景を除く）
    const w = 12, out = new Float32Array(frames);
    let run = 0; const cnt = i => Math.min(frames - 1, i + w) - Math.max(0, i - w) + 1;
    for (let i = 0; i <= Math.min(frames - 1, w); i++) run += env[i];
    for (let i = 0; i < frames; i++) {
      out[i] = Math.max(0, env[i] - run / cnt(i) * 1.0);
      if (i + w + 1 < frames) run += env[i + w + 1]; if (i - w >= 0) run -= env[i - w];
    }
    let mx = 0; for (let i = 0; i < frames; i++) if (out[i] > mx) mx = out[i];
    if (mx > 0) for (let i = 0; i < frames; i++) out[i] /= mx;
    // 窓の中心の時刻（フレーム i の中心 = (i*H + N/2) / r 秒）
    return {env: out, dt: H / r, t0: (N / 2) / r, sr: r, y};
  }

  // 立ち上がりの時刻を、元の波形で細かく合わせる（フレーム由来の数十ミリ秒のずれをなくす）
  function refineOnset(y, r, tGuess, span) {
    const a = Math.max(1, Math.floor((tGuess - span) * r)), b = Math.min(y.length - 1, Math.ceil((tGuess + span) * r));
    if (b <= a + 4) return tGuess;
    // 短い区間のエネルギー（差分の絶対値の移動平均）が、最大の 25% を超える最初の点
    const w = Math.max(2, Math.round(r * 0.002));
    let mx = 0, mxAt = a; const e = new Float32Array(b - a);
    let s = 0;
    for (let i = a; i < b; i++) { s += Math.abs(y[i] - y[i - 1]); if (i - w >= a) s -= Math.abs(y[i - w] - y[i - w - 1] || 0); e[i - a] = s; if (s > mx) { mx = s; mxAt = i; } }
    if (mx <= 1e-9) return tGuess;
    let i = mxAt - a; while (i > 0 && e[i - 1] > mx * 0.2) i--;
    return (a + i - w * 0.5) / r;
  }

  function pickOnsets(on) {
    const {env, dt, t0, sr, y} = on, out = [];
    const thr = 0.12;
    let last = -1;
    for (let i = 1; i < env.length - 1; i++) {
      if (env[i] < thr || env[i] < env[i - 1] || env[i] < env[i + 1]) continue;
      // 近傍 ±6 フレームの最大のとき
      let ok = true; for (let j = Math.max(0, i - 6); j <= Math.min(env.length - 1, i + 6); j++) if (env[j] > env[i]) { ok = false; break; }
      if (!ok) continue;
      const tg = t0 + i * dt;
      const t = y ? refineOnset(y, sr, tg - dt * 0.5, 0.05) : tg;
      if (last >= 0 && t - last < 0.05) continue;
      out.push({t, s: env[i]}); last = t;
    }
    return out;
  }

  // ---------- テンポ ----------
  // 立ち上がりの強さの自己相関から、60〜200 BPM の候補を探し、「120付近が多い」という傾きをかけて選ぶ
  function estimateTempo(on, opts) {
    opts = opts || {};
    const {env, dt} = on, lo = opts.min || 60, hi = opts.max || 200, n = env.length;
    const minLag = Math.floor(60 / hi / dt), maxLag = Math.min(n - 2, Math.ceil(60 / lo / dt) * 2);
    if (n < maxLag + 8) return {bpm: 0, confidence: 0, cands: []};
    let e0 = 0; for (let i = 0; i < n; i++) e0 += env[i] * env[i];
    const ac = new Float32Array(maxLag + 2);
    for (let l = 1; l <= maxLag + 1; l++) { let s = 0; for (let i = l; i < n; i++) s += env[i] * env[i - l]; ac[l] = e0 > 0 ? s / e0 * n / (n - l) : 0; }
    const centre = opts.prior || 120, cands = [];
    for (let l = minLag; l <= Math.ceil(60 / lo / dt); l++) {
      if (!(ac[l] > ac[l - 1] && ac[l] >= ac[l + 1])) continue;
      // 放物線補間で位置を細かく
      const a = ac[l - 1], b = ac[l], c = ac[l + 1], d = a - 2 * b + c, off = d ? 0.5 * (a - c) / d : 0, lag = l + off;
      const bpm = 60 / (lag * dt);
      const l2 = Math.round(lag * 2), s2 = l2 <= maxLag ? ac[l2] : 0;
      const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / centre) / 0.9, 2));
      cands.push({bpm, lag, score: (b + 0.3 * s2) * prior, raw: b});
    }
    cands.sort((p, q) => q.score - p.score);
    if (!cands.length) return {bpm: 0, confidence: 0, cands};
    return {bpm: cands[0].bpm, confidence: Math.max(0, Math.min(1, cands[0].raw)), cands: cands.slice(0, 5)};
  }

  // 周期（秒）と位相を、立ち上がりの時刻への当てはめ（反復する最小二乗）で正確に
  function fitGrid(onsets, period) {
    if (onsets.length < 4 || !(period > 0)) return {period, t0: onsets.length ? onsets[0].t : 0, hits: 0};
    let P = period, t0 = onsets[0].t, best = null;
    // 位相の候補: 強い立ち上がり上位から最も多く当たる格子を選ぶ
    const strong = onsets.slice().sort((a, b) => b.s - a.s).slice(0, 8);
    for (const c of strong) {
      let hits = 0, w = 0;
      for (const o of onsets) { const n = Math.round((o.t - c.t) / P), err = Math.abs(o.t - c.t - n * P); if (err < P * 0.12) { hits++; w += o.s; } }
      if (!best || w > best.w) best = {t0: c.t, hits, w};
    }
    t0 = best.t0;
    for (let it = 0; it < 6; it++) {
      let sn = 0, st = 0, snn = 0, snt = 0, m = 0;
      for (const o of onsets) { const n = Math.round((o.t - t0) / P), err = Math.abs(o.t - t0 - n * P); if (err < P * 0.12) { sn += n; st += o.t; snn += n * n; snt += n * o.t; m++; } }
      if (m < 3) break;
      const den = m * snn - sn * sn; if (Math.abs(den) < 1e-9) break;
      const slope = (m * snt - sn * st) / den, icpt = (st - slope * sn) / m;
      P = slope; t0 = icpt;
    }
    let hits = 0; for (const o of onsets) { const n = Math.round((o.t - t0) / P); if (Math.abs(o.t - t0 - n * P) < P * 0.12) hits++; }
    return {period: P, t0, hits};
  }

  // 拍を並べる（動的計画法。周期から大きく外れない範囲で、立ち上がりの強い所に乗せる）
  function trackBeats(on, onsets, period, grid) {
    const {env, dt, t0} = on, n = env.length;
    if (!n || !(period > 0)) return [];
    const P = period / dt, tight = 60;
    const score = new Float64Array(n), from = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      let best = 0, bj = -1;
      const jlo = Math.max(0, Math.floor(i - P * 1.6)), jhi = Math.floor(i - P * 0.6);
      for (let j = jlo; j <= jhi; j++) { if (j < 0) continue; const d = Math.log((i - j) / P); const v = score[j] - tight * d * d; if (bj < 0 || v > best) { best = v; bj = j; } }
      score[i] = env[i] + (bj >= 0 ? Math.max(0, best) : 0); from[i] = bj;
    }
    let end = 0; { let bs = -1; for (let i = Math.max(0, n - Math.ceil(P * 1.5)); i < n; i++) if (score[i] > bs) { bs = score[i]; end = i; } }
    const idx = []; for (let i = end; i >= 0; i = from[i]) { idx.push(i); if (from[i] < 0) break; }
    idx.reverse();
    let beats = idx.map(i => t0 + i * dt - dt * 0.5);
    // 近くの立ち上がりに時刻を合わせる（±min(40ms, 周期の 20%)）。格子が分かるなら、外れた拍は格子に寄せる
    const win = Math.min(0.04, period * 0.2);
    let k = 0;
    beats = beats.map(b => {
      while (k < onsets.length - 1 && onsets[k + 1].t < b - win) k++;
      let bt = null, bd = win;
      for (let j = Math.max(0, k - 1); j < onsets.length && onsets[j].t <= b + win; j++) { const d = Math.abs(onsets[j].t - b); if (d <= bd) { bd = d; bt = onsets[j].t; } }
      if (bt !== null) return bt;
      if (grid && grid.hits > 4) { const nn = Math.round((b - grid.t0) / grid.period); const g = grid.t0 + nn * grid.period; if (Math.abs(g - b) < period * 0.25) return g; }
      return b;
    });
    // 最初の立ち上がりより前・最後の立ち上がりより後の拍は捨てる（無音部分）
    if (onsets.length) {
      const first = onsets[0].t - period * 0.3, last = onsets[onsets.length - 1].t + period * 0.3;
      beats = beats.filter(b => b >= first && b <= last);
    }
    // 単調増加と重複の除去
    const out = []; for (const b of beats) if (!out.length || b - out[out.length - 1] > period * 0.4) out.push(b);
    return out;
  }

  function analyze(x, sr, opts) {
    opts = opts || {};
    const on = onsetEnvelope(x, sr), onsets = pickOnsets(on), duration = x.length / sr;
    const te = estimateTempo(on, opts);
    if (!te.bpm || onsets.length < 4) return {bpm: te.bpm || 0, confidence: 0, beats: [], onsets: onsets.map(o => o.t), duration};
    let period = 60 / te.bpm;
    const grid = fitGrid(onsets, period);
    if (grid.hits >= 4 && Math.abs(grid.period / period - 1) < 0.08) period = grid.period;
    const beats = trackBeats(on, onsets, period, grid);
    // 拍の間隔の中央値から BPM を決め直す（テンポが一定なら格子と同じ値）
    const ivs = []; for (let i = 1; i < beats.length; i++) ivs.push(beats[i] - beats[i - 1]);
    ivs.sort((a, b) => a - b);
    const med = ivs.length ? ivs[Math.floor(ivs.length / 2)] : period;
    const bpm = 60 / (grid.hits >= 8 ? period : med);
    return {bpm, confidence: te.confidence, beats, onsets: onsets.map(o => o.t), duration, candidates: te.cands.map(c => c.bpm)};
  }

  // タップで刻んだ拍
  function fromTaps(taps, o) {
    o = o || {};
    const lat = (o.latency || 0) / 1000, t = taps.map(v => v - lat).sort((a, b) => a - b);
    const ivs = []; for (let i = 1; i < t.length; i++) ivs.push(t[i] - t[i - 1]);
    ivs.sort((a, b) => a - b);
    const med = ivs.length ? ivs[Math.floor(ivs.length / 2)] : 0;
    return {bpm: med ? 60 / med : 0, beats: t};
  }

  // 拍の列を等間隔（または線形のテンポ変化）にならす: 手拍子のぶれを小さくする
  function regularize(beats) {
    if (beats.length < 4) return beats.slice();
    const n = beats.length; let sn = 0, st = 0, snn = 0, snt = 0;
    for (let i = 0; i < n; i++) { sn += i; st += beats[i]; snn += i * i; snt += i * beats[i]; }
    const den = n * snn - sn * sn, slope = (n * snt - sn * st) / den, icpt = (st - slope * sn) / n;
    return beats.map((_, i) => icpt + slope * i);
  }

  // ---------- カウント ⇄ 秒（ショーのテンポは セットごと。ホールドを含む）----------
  function tempoOf(D, s) { return s.tempo || D.tempo || 120; }
  function secOfCount(D, t) {
    let sec = 0;
    if (t < 0) return t * 60 / tempoOf(D, D.sets[0]);
    for (const s of D.sets) {
      const len = s.counts + s.hold, a = s.start;
      if (t <= a) break;
      sec += (Math.min(t, a + len) - a) * 60 / tempoOf(D, s);
    }
    const last = D.sets[D.sets.length - 1], end = last.start + last.counts + last.hold;
    if (t > end) sec += (t - end) * 60 / tempoOf(D, last);
    return sec;
  }
  function countOfSec(D, sec) {
    if (sec < 0) return sec * tempoOf(D, D.sets[0]) / 60;
    let left = sec;
    for (const s of D.sets) {
      const len = s.counts + s.hold; if (len <= 0) continue;
      const dur = len * 60 / tempoOf(D, s);
      if (left <= dur) return s.start + left * tempoOf(D, s) / 60;
      left -= dur;
    }
    const last = D.sets[D.sets.length - 1];
    return last.start + last.counts + last.hold + left * tempoOf(D, last) / 60;
  }

  // 拍の位置（0 = 最初の拍。小数可。範囲外は端の間隔で延長）→ 秒
  function beatTime(beats, pos) {
    const n = beats.length;
    if (!n) return 0;
    if (n === 1) return beats[0] + pos * 0.5;
    if (pos <= 0) return beats[0] + pos * (beats[1] - beats[0]);
    if (pos >= n - 1) return beats[n - 1] + (pos - (n - 1)) * (beats[n - 1] - beats[n - 2]);
    const i = Math.floor(pos), f = pos - i;
    return beats[i] + f * (beats[i + 1] - beats[i]);
  }
  function beatPos(beats, sec) {      // 秒 → 拍の位置
    const n = beats.length;
    if (n < 2) return 0;
    if (sec <= beats[0]) return (sec - beats[0]) / (beats[1] - beats[0]);
    if (sec >= beats[n - 1]) return n - 1 + (sec - beats[n - 1]) / (beats[n - 1] - beats[n - 2]);
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (beats[m] <= sec) lo = m; else hi = m; }
    return lo + (sec - beats[lo]) / (beats[hi] - beats[lo]);
  }

  // ---------- カウントを曲に合わせる ----------
  // sync: {beats[秒], anchor（ショーの頭 t=0 に当たる拍の番号。小数可）, ratio（1 カウントあたりの拍数。既定 1）}
  // 戻り: セットごとのテンポ（BPM）。そのセットの「カウント＋ホールド」が、曲の同じ区間の長さになる
  function buildTempoMap(D, sync, opts) {
    opts = opts || {};
    const beats = sync.beats, ratio = sync.ratio || 1, anchor = sync.anchor || 0, dec = opts.decimals == null ? 2 : opts.decimals;
    const posOf = c => anchor + c * ratio;
    const offset = beatTime(beats, posOf(0));
    const tempos = D.sets.map(s => {
      const len = s.counts + s.hold; if (len <= 0) return null;
      const dur = beatTime(beats, posOf(s.start + len)) - beatTime(beats, posOf(s.start));
      if (!(dur > 0)) return null;
      return len * 60 / dur;
    });
    const rounded = tempos.map(t => t == null ? null : (opts.snapInt && Math.abs(t - Math.round(t)) <= opts.snapInt ? Math.round(t) : +t.toFixed(dec)));
    const first = rounded.find(t => t != null) || D.tempo;
    const d = verify(D, sync, rounded, offset, first);
    return {tempos: rounded, exact: tempos, showTempo: first, offset, drift: d};
  }
  // 設定したテンポで再生したときの、曲とのずれ（セットの境目ごと）
  function verify(D, sync, tempos, offset, showTempo) {
    const beats = sync.beats, ratio = sync.ratio || 1, anchor = sync.anchor || 0, rows = [];
    let sec = 0, maxMs = 0, cur = showTempo || D.tempo;
    D.sets.forEach((s, k) => {
      const len = s.counts + s.hold; if (tempos[k] != null) cur = tempos[k];
      const target = beatTime(beats, anchor + (s.start + len) * ratio) - offset;
      sec += len > 0 ? len * 60 / cur : 0;
      const ms = (sec - target) * 1000; rows.push({k, name: s.name, ms});
      if (Math.abs(ms) > maxMs) maxMs = Math.abs(ms);
    });
    return {maxMs, rows};
  }

  // ---------- 書き出し・読み込み ----------
  function toJSON(sync) {
    const r3 = v => Math.round(v * 1000) / 1000;
    return JSON.stringify({kind: 'jinkei-sync', v: 1, audio: sync.audio || null, bpm: sync.bpm ? Math.round(sync.bpm * 100) / 100 : null, anchor: sync.anchor || 0, ratio: sync.ratio || 1, perBar: sync.perBar || 4,
      latency: sync.latency || 0, offset: r3(sync.offset || 0), beats: (sync.beats || []).map(r3)}, null, 1);
  }
  function fromJSON(text) {
    let o; try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { throw new Error('同期ファイルを読めません（JSON ではありません）'); }
    if (!o || o.kind !== 'jinkei-sync' || !Array.isArray(o.beats)) throw new Error('陣形の同期ファイルではありません');
    const beats = o.beats.map(Number).filter(v => isFinite(v)).sort((a, b) => a - b);
    return {audio: o.audio || null, bpm: o.bpm || 0, anchor: +o.anchor || 0, ratio: +o.ratio || 1, perBar: +o.perBar || 4, latency: +o.latency || 0, offset: +o.offset || 0, beats};
  }

  // ---------- ブラウザ専用 ----------
  const hasIDB = typeof indexedDB !== 'undefined';
  const store = {
    _db: null,
    open() {
      if (!hasIDB) return Promise.reject(new Error('この環境では保存できません'));
      if (this._db) return Promise.resolve(this._db);
      return new Promise((res, rej) => {
        const rq = indexedDB.open('jinkei_audio', 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore('audio', {keyPath: 'key'});
        rq.onsuccess = () => { this._db = rq.result; res(rq.result); };
        rq.onerror = () => rej(rq.error);
      });
    },
    async put(key, blob, name) {
      const db = await this.open();
      return new Promise((res, rej) => { const tx = db.transaction('audio', 'readwrite'); tx.objectStore('audio').put({key, blob, name, size: blob.size, type: blob.type, at: Date.now()}); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    },
    async get(key) {
      const db = await this.open();
      return new Promise((res, rej) => { const rq = db.transaction('audio').objectStore('audio').get(key); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => rej(rq.error); });
    },
    async del(key) {
      const db = await this.open();
      return new Promise((res, rej) => { const tx = db.transaction('audio', 'readwrite'); tx.objectStore('audio').delete(key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    },
  };
  const LSK = 'jk_sync_v1:';
  const meta = {
    load(key) { try { return JSON.parse(localStorage.getItem(LSK + key) || 'null'); } catch (e) { return null; } },
    save(key, o) { try { localStorage.setItem(LSK + key, JSON.stringify(o)); } catch (e) { /* 使えない環境 */ } },
    clear(key) { try { localStorage.removeItem(LSK + key); } catch (e) { /* */ } },
  };

  // WebAudio 再生。アニメーションの時計は、この再生位置から割り出す（音と絵がずれない）
  function Player() {
    this.ctx = null; this.buf = null; this.src = null; this.gain = null; this.t0 = 0; this.sec0 = 0; this.rate = 1; this.playing = false; this.offset = 0; this.delay = 0;
  }
  Player.prototype.ensure = function () {
    if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('このブラウザは音の再生に対応していません'); this.ctx = new AC(); this.gain = this.ctx.createGain(); this.gain.connect(this.ctx.destination); }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  };
  Player.prototype.decode = async function (arrayBuffer) {
    const ctx = this.ensure();
    this.buf = await new Promise((res, rej) => { const p = ctx.decodeAudioData(arrayBuffer, res, rej); if (p && p.catch) p.catch(rej); });
    return this.buf;
  };
  Player.prototype.setVolume = function (v) { if (this.gain) this.gain.gain.value = v; };
  // fromSec: ショーの頭からの秒（show seconds）。offset: 曲のどこがショーの頭か（秒）
  Player.prototype.play = function (fromSec, offset, rate, onEnd) {
    if (!this.buf) return false;
    this.stop(); const ctx = this.ensure();
    this.rate = rate || 1; this.offset = offset || 0; this.sec0 = fromSec;
    const m = this.offset + fromSec;                     // 曲の位置（秒）
    const src = ctx.createBufferSource(); src.buffer = this.buf; src.playbackRate.value = this.rate; src.connect(this.gain);
    const when = ctx.currentTime + 0.03;
    if (m >= 0) { src.start(when, Math.min(m, this.buf.duration - 0.001)); this.t0 = when; }
    else { const wait = -m / this.rate; src.start(when + wait, 0); this.t0 = when; }
    src.onended = () => { if (this.src === src) { this.playing = false; if (onEnd) onEnd(); } };
    this.src = src; this.playing = true;
    return true;
  };
  Player.prototype.stop = function () { const s = this.src; this.src = null; this.playing = false; if (s) { try { s.onended = null; s.stop(); } catch (e) { /* 再生前 */ } try { s.disconnect(); } catch (e) { /* */ } } };
  Player.prototype.showSec = function () { return this.sec0 + Math.max(-1, (this.ctx.currentTime - this.t0)) * this.rate; };
  Player.prototype.click = function (accent) {
    const ctx = this.ensure(), o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.25, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05); o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.06);
  };

  return {analyze, onsetEnvelope, pickOnsets, estimateTempo, fitGrid, trackBeats, peaks, fromTaps, regularize, mixMono,
    secOfCount, countOfSec, beatTime, beatPos, buildTempoMap, verify, toJSON, fromJSON, store, meta, Player};
})();
if (typeof module !== 'undefined') module.exports = JKSync;
