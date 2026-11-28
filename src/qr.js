// QR コード生成（外部ライブラリなし。バイトモード・誤り訂正 L/M・バージョン1〜40）。ブラウザ・node 共用。
//   JKQR.encode(text | Uint8Array, {ecc: 'L'|'M', minVersion}) -> {size, version, get(x, y)}  （true = 黒）
//   JKQR.svg(text, {ecc, px, margin, fg, bg}) -> SVG 文字列（印刷しても崩れない矩形の集まり）
//   JKQR.capacity(ecc) -> 入れられる最大バイト数（バージョン40）
// アルゴリズムは ISO/IEC 18004 の標準どおり（Reed-Solomon は GF(256)・原始多項式 0x11D、マスク 0〜7 は減点が最小のもの）。
const JKQR = (function () {
  'use strict';
  const ECC_PER_BLOCK = {
    L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  };
  const BLOCKS = {
    L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  };
  const FMT = {L: 1, M: 0};
  function rawModules(v) {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  const dataCodewords = (v, e) => Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[e][v] * BLOCKS[e][v];
  const capacity = e => dataCodewords(40, e) - 3;
  // GF(256)
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
  const gmul = (a, b) => (a && b) ? EXP[LOG[a] + LOG[b]] : 0;
  function rsDivisor(deg) {
    const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1;
    for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = gmul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = gmul(root, 2); }
    return r;
  }
  function rsRemainder(data, div) {
    const r = new Array(div.length).fill(0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); for (let i = 0; i < div.length; i++) r[i] ^= gmul(div[i], f); }
    return r;
  }
  function utf8(s) { return typeof s === 'string' ? Array.from(new TextEncoder().encode(s)) : Array.from(s); }
  function alignPositions(v) {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, res = [6];
    for (let p = v * 4 + 10; res.length < n; p -= step) res.splice(1, 0, p);
    return res;
  }
  function encode(input, o) {
    o = o || {};
    const ecc = o.ecc === 'M' ? 'M' : 'L', bytes = utf8(input);
    let ver = Math.max(1, o.minVersion || 1);
    for (;; ver++) {
      if (ver > 40) throw new Error('QRコードに入りきりません（' + bytes.length + 'バイト）');
      const cap = dataCodewords(ver, ecc) * 8, used = 4 + (ver < 10 ? 8 : 16) + bytes.length * 8;
      if (used <= cap) break;
    }
    // ビット列: モード(0100) + 長さ + データ + 終端 + 詰め
    const bits = [];
    const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
    const capBits = dataCodewords(ver, ecc) * 8;
    put(0, Math.min(4, capBits - bits.length)); while (bits.length % 8) bits.push(0);
    for (let pad = 0xEC; bits.length < capBits; pad ^= 0xEC ^ 0x11) put(pad, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }
    // ブロックに分けて誤り訂正を付け、インターリーブ
    const nb = BLOCKS[ecc][ver], eb = ECC_PER_BLOCK[ecc][ver], raw = Math.floor(rawModules(ver) / 8);
    const short = nb - raw % nb, shortLen = Math.floor(raw / nb) - eb, div = rsDivisor(eb), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const len = shortLen + (i < short ? 0 : 1), d = data.slice(k, k + len); k += len;
      const e = rsRemainder(d, div);
      if (i < short) d.push(0);
      blocks.push(d.concat(e));
    }
    const cw = [];
    for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen || j >= short) cw.push(b[i]); });
    // 盤面
    const size = ver * 4 + 17, mod = [], fn = [];
    for (let i = 0; i < size; i++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    const setF = (x, y, v) => { mod[y][x] = v; fn[y][x] = true; };
    for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) setF(x, y, d !== 2 && d !== 4); } };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const ap = alignPositions(ver);
    for (let i = 0; i < ap.length; i++) for (let j = 0; j < ap.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    const drawFormat = mask => {
      const d = (FMT[ecc] << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const f = ((d << 10) | r) ^ 0x5412, g = i => ((f >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) setF(8, i, g(i)); setF(8, 7, g(6)); setF(8, 8, g(7)); setF(7, 8, g(8));
      for (let i = 9; i < 15; i++) setF(14 - i, 8, g(i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, g(i));
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, g(i));
      setF(8, size - 8, true);
    };
    drawFormat(0);
    if (ver >= 7) {
      let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      const bitsV = (ver << 12) | r;
      for (let i = 0; i < 18; i++) { const b = ((bitsV >>> i) & 1) !== 0, a = size - 11 + i % 3, c = Math.floor(i / 3); setF(a, c, b); setF(c, a, b); }
    }
    // データを蛇行配置
    let ci = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && ci < cw.length * 8) { mod[y][x] = ((cw[ci >>> 3] >>> (7 - (ci & 7))) & 1) !== 0; ci++; }
      }
    }
    const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const applyMask = m => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x]; };
    function penalty() {
      let res = 0;
      const line = get => {   // 連続・ファインダー様パターン
        let run = 1, prev = get(0), hist = [0, 0, 0, 0, 0, 0, 0];
        const push = l => { hist.pop(); hist.unshift(l); };
        let finderPen = 0;
        const countF = () => { const n = hist[1]; const core = n > 0 && hist[2] === n && hist[3] === n * 3 && hist[4] === n && hist[5] === n; return (core && hist[0] >= n * 4 && hist[6] >= n ? 1 : 0) + (core && hist[6] >= n * 4 && hist[0] >= n ? 1 : 0); };
        let r = 0;
        for (let i = 1; i < size; i++) {
          const c = get(i);
          if (c === prev) { run++; if (run === 5) r += 3; else if (run > 5) r++; }
          else { push(run + (hist[0] === 0 ? size : 0)); if (!prev) r += countF() * 40; run = 1; prev = c; }
        }
        push(run + (hist[0] === 0 ? size : 0)); if (prev) { r += 0; } else r += countF() * 40;
        push(size); r += countF() * 40;
        return r;
      };
      for (let y = 0; y < size; y++) res += line(i => mod[y][i]);
      for (let x = 0; x < size; x++) res += line(i => mod[i][x]);
      for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) res += 3; }
      let dark = 0; for (const row of mod) for (const c of row) if (c) dark++;
      const total = size * size; res += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
      return res;
    }
    let best = 0, bestP = Infinity;
    if (o.mask != null) best = o.mask & 7;
    else for (let m = 0; m < 8; m++) { applyMask(m); drawFormat(m); const p = penalty(); if (p < bestP) { bestP = p; best = m; } applyMask(m); }
    applyMask(best); drawFormat(best);
    return {size, version: ver, ecc, mask: best, get: (x, y) => x >= 0 && y >= 0 && x < size && y < size && mod[y][x]};
  }
  function svg(input, o) {
    o = o || {};
    const q = encode(input, o), m = o.margin == null ? 4 : o.margin, n = q.size + m * 2, px = o.px || 0;
    let d = '';
    for (let y = 0; y < q.size; y++) { let x = 0; while (x < q.size) { if (!q.get(x, y)) { x++; continue; } let e = x; while (e < q.size && q.get(e, y)) e++; d += `M${x + m} ${y + m}h${e - x}v1h${-(e - x)}z`; x = e; } }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}"${px ? ` width="${px}" height="${px}"` : ''} shape-rendering="crispEdges" role="img" aria-label="QRコード"><rect width="${n}" height="${n}" fill="${o.bg || '#fff'}"/><path d="${d}" fill="${o.fg || '#000'}"/></svg>`;
  }
  return {encode, svg, capacity, dataCodewords};
})();
if (typeof module !== 'undefined') module.exports = JKQR;
