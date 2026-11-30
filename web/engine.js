// 陣形 (Jinkei) エンジンの純JavaScript移植。ブラウザ（<script>）でも node（require）でも使える。
// Rust版 src/{syntax,field,geom,build,analyze,fix,model,output,server}.rs の忠実な移植。
//   jinkeiCompile(src) -> POST /api/compile と同じオブジェクト
//   jinkeiFix(src)     -> POST /api/fix と同じオブジェクト
//   jinkeiModel(src)   -> `jinkei model` と同じ編集モデル（解析に失敗したら {ok:false,...}）
(function (root) {
'use strict';

// ============================================================ 数値ユーティリティ（Rust互換）
class JkErr {
  constructor(line, col, msg) { this.line = line; this.col = col; this.msg = msg; }
}
const at_ = (line, col, msg) => new JkErr(line, col, msg);

/** Rust の f64 Display（{}）: 整数は ".0" なし、指数表記にしない */
function fdisp(v) {
  if (Number.isNaN(v)) return 'NaN';
  if (v === Infinity) return 'inf';
  if (v === -Infinity) return '-inf';
  if (Object.is(v, -0)) return '-0';
  let s = String(v);
  if (s.indexOf('e') < 0) return s;
  const neg = s[0] === '-';
  if (neg) s = s.slice(1);
  const [m, ex] = s.split('e');
  const e = parseInt(ex, 10);
  let [ip, fp = ''] = m.split('.');
  let digits = ip + fp;
  let point = ip.length + e;
  let out;
  if (point <= 0) out = '0.' + '0'.repeat(-point) + digits;
  else if (point >= digits.length) out = digits + '0'.repeat(point - digits.length);
  else out = digits.slice(0, point) + '.' + digits.slice(point);
  return (neg ? '-' : '') + out;
}
/** syntax::fmt_num */
function fmtNum(v) {
  if (Number.isInteger(v)) return v === 0 ? '0' : fdisp(v);
  return fdisp(v);
}
/** Rust f64::round（0.5 は 0 から遠い方へ） */
function rround(x) { return x < 0 ? -Math.round(-x) : Math.round(x); }
/** Rust の {:.N}（正確な10進展開に対する偶数丸め） */
function rfixed(v, d) {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'NaN' : (v < 0 ? '-inf' : 'inf');
  const neg = v < 0 || Object.is(v, -0);
  const a = Math.abs(v);
  let s;
  const p = Math.pow(10, d);
  const x = a * p;
  const fl = Math.floor(x);
  if (x - fl === 0.5 && fl % 2 === 0 && x < 9e15 && a.toFixed(100).slice(-(100 - d)) === '5' + '0'.repeat(99 - d)) {
    s = (fl / p).toFixed(d); // 厳密な同点（2進で正確に表せる）: 偶数側へ
  } else if (a >= 1e21) {
    s = BigInt(a).toString() + (d > 0 ? '.' + '0'.repeat(d) : '');
  } else {
    s = a.toFixed(d);
  }
  return (neg ? '-' : '') + s;
}
/** output::num（小数3桁、末尾の0を削る、-0 → 0） */
function numS(v) {
  let s = rfixed(v, 3);
  s = s.replace(/0+$/, '').replace(/\.+$/, '');
  return s === '-0' ? '0' : s;
}
const N = (v) => Number(numS(v));
const RAD = Math.PI / 180.0;
const DEG = 180.0 / Math.PI;
const toRad = (d) => d * RAD;
const toDeg = (r) => r * DEG;

// ============================================================ 字句解析
const SYM2 = ['..', '->'];
const SYM1 = ['{', '}', '(', ')', ',', ':', '+', '-', '*', '/', ';'];
const reAlpha = /^\p{Alphabetic}$/u;
const reAlnum = /^[\p{Alphabetic}\p{N}]$/u;
const reWs = /^\p{White_Space}$/u;
const isDigit = (c) => c >= '0' && c <= '9';

/** 直前のトークン列が `part 名前 for 対象` の形か（その直後の `{` は本文の始まり） */
function partHeader(out) {
  let j = out.length - 1;
  while (j > 0) {
    j--;
    const t = out[j];
    if (t.t === 'raw' || (t.t === 'sym' && (t.v === '{' || t.v === '}' || t.v === ';'))) return false;
    if (t.t === 'id' && (t.v === 'part' || t.v === 'パート')) {
      const kw = out[j + 2];
      const afterItem = j > 0 && out[j - 1].t === 'id' && (out[j - 1].v === 'set' || out[j - 1].v === 'section');
      return !afterItem && !!kw && kw.t === 'id' && (kw.v === 'for' || kw.v === '対象');
    }
  }
  return false;
}

function lexFull(src) {
  const comments = [];
  const cs = Array.from(src);
  let i = 0, line = 1, col = 1;
  const out = [];
  while (i < cs.length) {
    const c = cs[i];
    if (c === '\n') { i++; line++; col = 1; continue; }
    if (reWs.test(c)) { i++; col++; continue; }
    if (c === '#') {
      const st = i;
      while (i < cs.length && cs[i] !== '\n') i++;
      let txt = cs.slice(st + 1, i).join('');
      if (txt[0] === ' ') txt = txt.slice(1);
      txt = txt.replace(/\p{White_Space}+$/u, '');
      comments.push([line, col, txt]);
      col += i - st;
      continue;
    }
    const sl = line, sc = col;
    const push = (t, v) => out.push({ t, v, line: sl, col: sc });
    if (isDigit(c)) {
      const st = i;
      while (i < cs.length && isDigit(cs[i])) i++;
      if (i + 1 < cs.length && cs[i] === '.' && isDigit(cs[i + 1])) {
        i++;
        while (i < cs.length && isDigit(cs[i])) i++;
      }
      const s = cs.slice(st, i).join('');
      col += i - st;
      push('num', Number(s));
      continue;
    }
    if (c === '"') {
      i++; col++;
      let s = '';
      for (;;) {
        if (i >= cs.length || cs[i] === '\n') throw at_(sl, sc, '文字列が閉じられていません');
        if (cs[i] === '"') { i++; col++; break; }
        s += cs[i]; i++; col++;
      }
      push('str', s);
      continue;
    }
    if (reAlpha.test(c) || c === '_') {
      const st = i;
      while (i < cs.length && (reAlnum.test(cs[i]) || cs[i] === '_')) i++;
      col += i - st;
      push('id', cs.slice(st, i).join(''));
      continue;
    }
    if (i + 1 < cs.length) {
      const two = cs[i] + cs[i + 1];
      if (SYM2.indexOf(two) >= 0) { push('sym', two); i += 2; col += 2; continue; }
    }
    if (SYM1.indexOf(c) >= 0) {
      push('sym', c); i++; col++;
      if (c === '{' && partHeader(out)) {
        // part の本文は記法が違うので、対応する } までを文字列のまま取り出す
        const bl = line, bc = col;
        const st = i;
        let depth = 1;
        while (i < cs.length) {
          const ch = cs[i];
          if (ch === '#' || (ch === '/' && cs[i + 1] === '/')) {
            while (i < cs.length && cs[i] !== '\n') { i++; col++; }
            continue;
          }
          if (ch === '{') depth++;
          else if (ch === '}') { depth--; if (depth === 0) break; }
          if (ch === '\n') { line++; col = 1; } else col++;
          i++;
        }
        if (depth !== 0) throw at_(bl, Math.max(bc - 1, 1), "part の '{' が '}' で閉じられていません");
        out.push({ t: 'raw', v: cs.slice(st, i).join(''), line: bl, col: bc });
      }
      continue;
    }
    throw at_(sl, sc, `使えない文字です: '${c}'`);
  }
  out.push({ t: 'eof', v: null, line, col });
  return [out, comments];
}

// ============================================================ 楽譜（part）本文の解析（src/score.rs の移植）
const SC_EPS = 1e-6;
const SC_MAX_ITEMS = 200000;
const SC_DEFAULT_VEL = 0.7;
const SC_RAMP_OPEN = 0.25;
const SC_DYN = { pp: 0.25, p: 0.4, mp: 0.55, mf: 0.7, f: 0.85, ff: 1.0 };
const scR3 = (v) => Math.round(v * 1000) / 1000;
const isPow2 = (n) => n !== 0 && (n & (n - 1)) === 0;
const isAlnumC = (c) => reAlnum.test(c);

class Sc {
  constructor(src, line, col) {
    this.cs = Array.from(src); this.i = 0; this.line = line; this.col = col;
    this.div = 16; this.dotted = false; this.den = 4; this.meter = null; this.start = null;
    this.startPos = [line, col]; this.any = false; this.cuts = []; this.tup = null;
  }
  peek() { return this.i < this.cs.length ? this.cs[this.i] : null; }
  peek2() { return this.i + 1 < this.cs.length ? this.cs[this.i + 1] : null; }
  adv() {
    const c = this.cs[this.i++];
    if (c === '\n') { this.line++; this.col = 1; } else this.col++;
    return c;
  }
  err(m) { return at_(this.line, this.col, m); }
  skip() {
    for (;;) {
      const c = this.peek();
      if (c === null) break;
      if (reWs.test(c)) this.adv();
      else if (c === '#' || (c === '/' && this.peek2() === '/')) {
        while (this.peek() !== null && this.peek() !== '\n') this.adv();
      } else break;
    }
  }
  skipInline() { while (this.peek() === ' ' || this.peek() === '\t') this.adv(); }
  digits() {
    let s = '';
    while (this.peek() !== null && isDigit(this.peek())) s += this.adv();
    return s;
  }
  divDur() { return this.den / this.div * (this.dotted ? 1.5 : 1.0); }
  slot() { return this.tup ? this.tup[0] : this.divDur(); }
  tickTup() { if (this.tup) this.tup[1]++; }
  word() {
    let j = this.i, s = '';
    while (j < this.cs.length && reAlpha.test(this.cs[j])) { s += this.cs[j]; j++; }
    return s;
  }
  items(depth) {
    const out = [];
    for (;;) {
      this.skip();
      const c = this.peek();
      if (c === null) {
        if (this.tup) throw this.err("'[' が ']' で閉じられていません");
        if (depth > 0) throw this.err("くり返しの '{' が '}' で閉じられていません");
        break;
      }
      if (out.length > SC_MAX_ITEMS) throw this.err('音符が多すぎます');
      const NOTUP = '連符の中には音符・休符・タイだけを書けます';
      if (c === '|') {
        if (this.tup) throw this.err(NOTUP);
        this.adv(); this.any = true; out.push({ k: 'bar' });
      } else if (c === '}') {
        if (depth > 0 && !this.tup) { this.adv(); break; }
        throw this.err("対応する '{' のない '}' です");
      } else if (c === '{') {
        throw this.err("'{' は repeat N { ... } の形でだけ使えます");
      } else if (c === ']') {
        if (!this.tup) throw this.err("対応する '[' のない ']' です");
        const [, n, need] = this.tup;
        if (n !== need) throw this.err(`${need}[ ] の中は${need}個分の音符・休符が必要です（今は${n}個）`);
        this.adv(); this.tup = null;
      } else if (c === '-') {
        this.adv(); this.any = true; this.tickTup(); out.push({ k: 'rest', dur: this.slot() });
      } else if (c === '~') {
        const l = this.line, cl = this.col;
        this.adv(); this.any = true; this.tickTup(); out.push({ k: 'tie', dur: this.slot(), l, c: cl });
      } else if (isDigit(c)) {
        if (this.tup) throw this.err(NOTUP);
        const l = this.line, cl = this.col;
        const ds = this.digits();
        const n = Number(ds) > 4294967295 ? 4294967295 : Number(ds);
        if (this.peek() === '.' && this.peek2() === ':') {
          this.checkDiv(n, l, cl); this.adv(); this.adv(); this.div = n; this.dotted = true;
        } else if (this.peek() === ':') {
          this.checkDiv(n, l, cl); this.adv(); this.div = n; this.dotted = false;
        } else if (this.peek() === '[') {
          if (!(n >= 2 && n <= 32)) throw at_(l, cl, '連符の数は2〜32にしてください');
          this.adv();
          let p;
          if (isPow2(n)) p = n / 2;
          else { p = 1; while (p * 2 < n) p *= 2; }
          this.tup = [p * this.divDur() / n, 0, n];
          this.any = true;
        } else {
          throw at_(l, cl, `数字「${ds}」の後には ':'（分割の指定。例 16:）か '['（連符。例 3[ r l r ]）が必要です`);
        }
      } else if (reAlpha.test(c)) {
        const w = this.word();
        if (w === 'meter' || w === '拍子' || w === 'start' || w === '開始' || w === 'repeat' || w === 'くり返し') {
          if (this.tup) throw this.err(NOTUP);
          this.keyword(w, depth, out);
        } else if (w === 'cresc' || w === 'decresc' || w === 'dim') {
          for (let q = 0; q < w.length; q++) this.adv();
          out.push({ k: 'ramp', sign: w === 'cresc' ? 1 : -1 });
        } else if (Object.prototype.hasOwnProperty.call(SC_DYN, w)) {
          for (let q = 0; q < w.length; q++) this.adv();
          out.push({ k: 'dyn', v: SC_DYN[w] });
        } else {
          const it = this.note();
          this.any = true; this.tickTup(); out.push(it);
        }
      } else if (c === '>' || c === '^') {
        const it = this.note();
        this.any = true; this.tickTup(); out.push(it);
      } else {
        throw this.err(`使えない文字です: '${c}'`);
      }
    }
    return out;
  }
  checkDiv(n, l, c) {
    if (!isPow2(n) || n > 64) throw at_(l, c, `分割「${n}:」は 1 / 2 / 4 / 8 / 16 / 32 / 64 のどれかにしてください`);
  }
  keyword(w, depth, out) {
    const k0 = this.i, kl = this.line, kc = this.col;
    for (let q = 0; q < Array.from(w).length; q++) this.adv();
    if (w === 'meter' || w === '拍子') {
      if (this.any || depth > 0) throw at_(kl, kc, '拍子（meter）は音符より前に、1回だけ書いてください');
      if (this.meter) throw at_(kl, kc, '拍子（meter）は1回だけ書いてください');
      this.skipInline();
      const l = this.line, c = this.col;
      const a = this.digits();
      if (a === '' || this.peek() !== '/') throw at_(l, c, '拍子は 4/4 や 6/8 の形で書いてください');
      this.adv();
      const b = this.digits();
      const n = a === '' ? 0 : Number(a), d = b === '' ? 0 : Number(b);
      if (n === 0 || n > 64 || !isPow2(d) || d > 32) throw at_(l, c, '拍子の分子は1〜64、分母は 1 / 2 / 4 / 8 / 16 / 32 にしてください');
      this.meter = [n, d]; this.den = d;
      this.cuts.push([k0, this.i]);
    } else if (w === 'start' || w === '開始') {
      if (this.any || depth > 0) throw at_(kl, kc, '開始（start）は音符より前に、1回だけ書いてください');
      if (this.start) throw at_(kl, kc, '開始（start）は1回だけ書いてください');
      this.skipInline();
      const l = this.line, c = this.col;
      this.startPos = [l, c];
      if (this.word() === 'set') {
        for (let q = 0; q < 3; q++) this.adv();
        this.skipInline();
        const nl = this.line, nc = this.col;
        let name;
        if (this.peek() === '"') {
          this.adv();
          name = '';
          for (;;) {
            const ch = this.peek();
            if (ch === null || ch === '\n') throw at_(nl, nc, '文字列が閉じられていません');
            if (ch === '"') { this.adv(); break; }
            name += this.adv();
          }
        } else {
          let s = '';
          for (;;) {
            const ch = this.peek();
            if (ch === null) break;
            if (isAlnumC(ch) || ch === '_' || (ch === '.' && this.peek2() !== null && isDigit(this.peek2()) && /^\d*$/.test(s) && s !== '')) s += this.adv();
            else break;
          }
          if (s === '') throw at_(nl, nc, 'start set の後にはセット名が必要です');
          if (isDigit(s[0]) && /^[\d.]+$/.test(s)) name = fmtNum(Number(s));
          else name = s;
        }
        this.start = { k: 'set', v: name };
      } else {
        let s = this.digits();
        if (s === '') throw at_(l, c, 'start の後にはカウント数か `set セット名` が必要です');
        if (this.peek() === '.' && this.peek2() !== null && isDigit(this.peek2())) { this.adv(); s += '.' + this.digits(); }
        this.start = { k: 'count', v: Number(s) };
      }
      this.cuts.push([k0, this.i]);
    } else {
      this.skip();
      const l = this.line, c = this.col;
      const ds = this.digits();
      const n = ds === '' ? 0 : Number(ds);
      if (ds === '' || !(n >= 1 && n <= 999)) throw at_(l, c, 'くり返しの回数は1〜999の整数にしてください（例: repeat 2 { ... }）');
      this.skip();
      if (this.peek() !== '{') throw this.err("repeat N の後に '{' が必要です");
      this.adv(); this.any = true;
      const body = this.items(depth + 1);
      if (body.length * n > SC_MAX_ITEMS) throw at_(l, c, 'くり返しで音符が多くなりすぎます');
      for (let q = 0; q < n; q++) for (const b of body) out.push(b);
    }
  }
  note() {
    let acc = 0, kind = null, had = false;
    for (;;) {
      const ch = this.peek();
      let k = null;
      if (ch === '>') acc = Math.max(acc, 1);
      else if (ch === '^') acc = 2;
      else if (ch === 'x') k = 'click';
      else if (ch === 'f') k = 'flam';
      else if (ch === 'd') k = 'diddle';
      else if (ch === 'z') k = 'buzz';
      else if (ch === 'o') k = 'rimshot';
      else if (ch === 'm') k = 'mute';
      else if (ch === 'g') k = 'gock';
      else if (ch === 's') k = 'scrape';
      else if (ch === 'k') k = 'stickclick';
      else break;
      if (k !== null) {
        if (kind !== null) throw this.err('奏法の指定（x f d z o m g s k）は1音に1つだけです');
        kind = k;
      }
      had = true;
      this.adv();
    }
    const ch = this.peek();
    let hand;
    if (ch === 'r' || ch === 'l' || ch === 'b') hand = ch.toUpperCase();
    else if (ch === 'R' || ch === 'L' || ch === 'B') { acc = Math.max(acc, 1); hand = ch; }
    else if (ch === null) throw this.err('音符の手（R / L / B）が必要です');
    else throw this.err(had ? '音符の手（R / L / B）が必要です' : `使えない文字です: '${ch}'（音符は R L B r l b。休符 - ・タイ ~）`);
    this.adv();
    let ev = [[hand, 0]];
    if (this.peek() === '[') {
      const l = this.line, c = this.col;
      this.adv();
      const pads = [];
      for (;;) {
        const d = this.peek();
        if (d !== null && isDigit(d) && d !== '0') { pads.push(d.charCodeAt(0) - 48); this.adv(); }
        else if (d === ']') { this.adv(); break; }
        else throw at_(l, c, "和音 [ ] の中はドラム番号（1〜9）を並べて ']' で閉じてください（例: R[135]、B[12]）");
      }
      if (pads.length === 0) throw at_(l, c, '和音 [ ] の中にドラム番号がありません（例: R[135]）');
      if (hand === 'B') {
        if (pads.length === 1) ev = [['B', pads[0]]];
        else if (pads.length === 2) ev = [['R', pads[0]], ['L', pads[1]]];
        else throw at_(l, c, 'B[ ] は1つ（両手で同じドラム）か2つ（右手・左手）のドラム番号を書いてください');
      } else ev = pads.map((p) => [hand, p]);
    } else {
      const d = this.peek();
      if (d !== null && isDigit(d)) { ev[0][1] = d.charCodeAt(0) - 48; this.adv(); }
    }
    return { k: 'note', dur: this.slot(), accent: acc, kind: kind === null ? 'tap' : kind, ev };
  }
}

function normalizeSrc(cs, cuts) {
  let s = '';
  for (let i = 0; i < cs.length; i++) {
    if (cuts.some(([a, b]) => i >= a && i < b)) continue;
    s += cs[i];
  }
  const lines = s.split('\n').map((l) => l.replace(/\p{White_Space}+$/u, ''));
  while (lines.length && lines[0] === '') lines.shift();
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  const ind = (l) => { let n = 0; for (const c of Array.from(l)) { if (c === ' ' || c === '\t') n++; else break; } return n; };
  const nz = lines.filter((l) => l !== '').map(ind);
  const m = nz.length ? Math.min(...nz) : 0;
  return lines.map((l) => (l === '' ? '' : Array.from(l).slice(m).join(''))).join('\n');
}

function scoreParseBody(src, line, col) {
  const sc = new Sc(src, line, col);
  const items = sc.items(0);
  const meter = sc.meter || [4, 4];
  const want = meter[0];
  const notes = [], bars = [], issues = [];
  let t = 0, barStart = 0, barNo = 1, has = false, pending = 0, last = null;
  const open = () => { if (pending !== null) { bars.push(pending); pending = null; } };
  let cur = SC_DEFAULT_VEL, ramp = null;
  const settle = (r, t1, v1) => {
    for (let q = r.from; q < notes.length; q++) {
      const n = notes[q];
      const f = t1 - r.t0 > 1e-9 ? Math.min(1, Math.max(0, (n.t - r.t0) / (t1 - r.t0))) : 1;
      n.vel = scR3(r.v0 + (v1 - r.v0) * f);
    }
  };
  for (const it of items) {
    if (it.k === 'note') {
      open();
      const a = notes.length;
      for (const [hand, pad] of it.ev) notes.push({ t, dur: it.dur, hand, accent: it.accent, kind: it.kind, pad, vel: scR3(cur) });
      last = [a, notes.length]; t += it.dur; has = true;
    } else if (it.k === 'dyn') {
      if (ramp) { settle(ramp, t, it.v); ramp = null; }
      cur = it.v;
    } else if (it.k === 'ramp') {
      if (ramp) {
        const v = Math.min(1, Math.max(0.05, ramp.v0 + ramp.sign * SC_RAMP_OPEN));
        settle(ramp, t, v); cur = v;
      }
      ramp = { t0: t, v0: cur, sign: it.sign, from: notes.length };
    } else if (it.k === 'rest') {
      open(); last = null; t += it.dur; has = true;
    } else if (it.k === 'tie') {
      if (last === null) throw at_(it.l, it.c, 'タイ ~ の前に音符がありません（休符や先頭の後には使えません）');
      open(); for (let q = last[0]; q < last[1]; q++) notes[q].dur += it.dur; t += it.dur; has = true;
    } else if (has) {
      if (Math.abs(t - barStart - want) > SC_EPS) issues.push({ bar: barNo, got: t - barStart, want, at: barStart });
      barNo++; barStart = t; has = false; pending = t;
    }
  }
  if (ramp) settle(ramp, t, Math.min(1, Math.max(0.05, ramp.v0 + ramp.sign * SC_RAMP_OPEN)));
  if (has && Math.abs(t - barStart - want) > SC_EPS) issues.push({ bar: barNo, got: t - barStart, want, at: barStart });
  return { meter: sc.meter, start: sc.start, startPos: sc.startPos, notes, bars, len: t, issues, src: normalizeSrc(sc.cs, sc.cuts) };
}

// ============================================================ 構文解析
function describeTok(t) {
  switch (t.t) {
    case 'id': return `「${t.v}」`;
    case 'num': return `数値 ${fdisp(t.v)}`;
    case 'str': return `文字列 "${t.v}"`;
    case 'sym': return `記号 '${t.v}'`;
    case 'raw': return '楽譜';
    default: return '終わり';
  }
}

const FACE_NAMES = {
  front: 'front', '客席': 'front', back: 'back', '奥': 'back', kami: 'kami', '上手': 'kami',
  shimo: 'shimo', '下手': 'shimo', center: 'center', '中心': 'center', out: 'out', '外': 'out',
  travel: 'travel', '進行方向': 'travel',
};
const STEP_NAMES = {
  glide: 'glide', 'グライド': 'glide', back: 'back', 'バック': 'back', slide: 'slide', 'スライド': 'slide',
  jazz: 'jazz', 'ジャズ': 'jazz', high: 'high', 'ハイ': 'high',
};
const ACTION_NAMES = {
  spin: 'spin', 'スピン': 'spin', toss: 'toss', 'トス': 'toss', swing: 'swing', 'スイング': 'swing', rest: 'rest', 'レスト': 'rest',
};
const POSE_NAMES = {
  attention: 'attention', '気をつけ': 'attention', rest: 'rest', '休め': 'rest', wide: 'wide', '足開き': 'wide',
  cross: 'cross', 'クロス': 'cross', kneel: 'kneel', '片膝': 'kneel', kneel2: 'kneel2', '膝つき': 'kneel2',
  lunge: 'lunge', 'ランジ': 'lunge', crouch: 'crouch', 'しゃがみ': 'crouch', toe: 'toe', 'つま先': 'toe',
};
const CARRY_NAMES = {
  play: 'play', '演奏': 'play', right: 'right', '右手': 'right', left: 'left', '左手': 'left',
  front: 'front', '正面': 'front', diag: 'diag', '斜め': 'diag',
};
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

class Parser {
  constructor(toks, comments) {
    this.toks = toks; this.p = 0; this.comments = comments; this.ci = 0; this.lastLine = 0;
  }
  lead() {
    const l = this.cur().line, c = this.cur().col;
    const v = [];
    while (this.ci < this.comments.length) {
      const [cl, cc, t] = this.comments[this.ci];
      if (cl < l || (cl === l && cc < c)) { v.push(t); this.ci++; } else break;
    }
    return v;
  }
  tail() {
    if (this.ci < this.comments.length && this.comments[this.ci][0] === this.lastLine) {
      const t = this.comments[this.ci][2];
      this.ci++;
      return t;
    }
    return null;
  }
  cur() { return this.toks[this.p]; }
  pos() { return { line: this.cur().line, col: this.cur().col }; }
  bump() {
    const t = this.toks[this.p];
    this.lastLine = t.line;
    if (this.p + 1 < this.toks.length) this.p++;
    return t;
  }
  err(m) {
    const p = this.pos();
    return at_(p.line, p.col, `${m}（ここにあるのは${describeTok(this.cur())}）`);
  }
  isSym(s) { const t = this.cur(); return t.t === 'sym' && t.v === s; }
  eatSym(s) { if (this.isSym(s)) { this.bump(); return true; } return false; }
  expectSym(s) { if (!this.eatSym(s)) throw this.err(`'${s}' が必要です`); }
  isKw(k) { const t = this.cur(); return t.t === 'id' && t.v === k; }
  eatKw(k) { if (this.isKw(k)) { this.bump(); return true; } return false; }
  expectKw(k) { if (!this.eatKw(k)) throw this.err(`'${k}' が必要です`); }
  ident() {
    const p = this.pos();
    const t = this.cur();
    if (t.t === 'id') { this.bump(); return [t.v, p]; }
    throw this.err('名前が必要です');
  }
  name() {
    const t = this.cur();
    if (t.t === 'str' || t.t === 'id') { this.bump(); return t.v; }
    if (t.t === 'num') { this.bump(); return fmtNum(t.v); }
    throw this.err('名前が必要です');
  }
  string() {
    const t = this.cur();
    if (t.t === 'str') { this.bump(); return t.v; }
    throw this.err('文字列が必要です');
  }
  num() {
    const neg = this.eatSym('-');
    const t = this.cur();
    if (t.t === 'num') { this.bump(); return neg ? -t.v : t.v; }
    throw this.err('数値が必要です');
  }

  // ---- floor ブロック（床の印）----
  onoff() {
    const t = this.cur();
    if (t.t === 'id') {
      if (['on', 'オン', 'あり', 'true', 'yes'].includes(t.v)) { this.bump(); return true; }
      if (['off', 'オフ', 'なし', 'false', 'no'].includes(t.v)) { this.bump(); return false; }
    }
    throw this.err('on / off が必要です');
  }
  pt2() {
    this.expectSym('(');
    const x = this.num();
    this.expectSym(',');
    const y = this.num();
    this.expectSym(')');
    return [x, y];
  }
  posNum(what) {
    const p = this.pos();
    const v = this.num();
    if (!(v > 0.0)) throw at_(p.line, p.col, `${what}は正の数にしてください`);
    return v;
  }
  floorBlock() {
    this.expectSym('{');
    const fl = { size: null, marks: [] };
    for (;;) {
      if (this.isSym('}')) { this.bump(); break; }
      if (this.eatSym(';')) continue;
      const note = this.lead();
      if (this.cur().t === 'eof') throw this.err("'}' で閉じられていません");
      const [kw, kp] = this.ident();
      if (kw === 'size' || kw === '大きさ') {
        const w = this.posNum('フロアの大きさ');
        this.expectKw('x');
        const d = this.posNum('フロアの大きさ');
        fl.size = [w, d];
        continue;
      }
      const kind = Object.prototype.hasOwnProperty.call(FLOOR_ALIAS, kw) ? FLOOR_ALIAS[kw] : null;
      if (kind === null) throw at_(kp.line, kp.col, `floor の中の「${kw}」が分かりません（size / frame / square / rect / cross / points / grid / line / circle / point / text / hatch / venue）`);
      const m = newMark(kind);
      m.note = note;
      switch (kind) {
        case 'square': { const v = this.posNum('正方形の大きさ'); m.kind = 'rect'; m.w = v; m.d = v; break; }
        case 'rect': { const w = this.posNum('四角の大きさ'); this.expectKw('x'); const d = this.posNum('四角の大きさ'); m.w = w; m.d = d; break; }
        case 'points':
          if (this.cur().t === 'num') {
            const p = this.pos();
            const v = this.num();
            if (!(v >= 0.5 && v <= 100.0)) throw at_(p.line, p.col, 'points（ポイントの間隔）は 0.5〜100 で書いてください');
            m.step = v;
          }
          break;
        case 'grid':
          if (this.eatKw('step') || this.eatKw('stride') || this.eatKw('歩')) { /* 歩ごと */ }
          else if (this.cur().t === 'num') {
            const p = this.pos();
            const v = this.num();
            if (!(v >= 0.1 && v <= 50.0)) throw at_(p.line, p.col, 'grid（格子の間隔）は 0.1〜50 で書いてください（歩ごとなら grid step）');
            m.step = v;
          }
          break;
        case 'line': case 'hatch':
          m.a = this.pt2();
          if (!(this.eatSym('->') || this.eatKw('to'))) throw this.err("'->' が必要です（例: line (-15, 0) -> (15, 0)）");
          m.b = this.pt2();
          break;
        case 'circle': m.r = this.posNum('円の半径'); break;
        case 'point': m.at = this.pt2(); break;
        case 'text': m.text = this.string(); break;
        default: break;
      }
      for (;;) {
        const t = this.cur();
        if (t.t !== 'id') break;
        const k = t.v;
        if (k === 'at' || k === '位置') { this.bump(); m.at = this.pt2(); }
        else if (k === 'name' || k === '名前') { this.bump(); m.name = this.string(); }
        else if (k === 'color' || k === '色') { this.bump(); m.color = this.string(); }
        else if (k === 'width' || k === '太さ') { this.bump(); m.width = this.posNum('太さ'); }
        else if (k === 'style' || k === '線種') {
          this.bump();
          const sp = this.cur();
          if (sp.t !== 'id' && sp.t !== 'str') throw this.err('style の後には solid / dash / dot');
          this.bump();
          if (sp.v === 'solid' || sp.v === '実線') m.style = 'solid';
          else if (sp.v === 'dash' || sp.v === 'dashed' || sp.v === '破線') m.style = 'dash';
          else if (sp.v === 'dot' || sp.v === 'dotted' || sp.v === '点線') m.style = 'dot';
          else throw at_(sp.line, sp.col, `線種「${sp.v}」が分かりません（solid / dash / dot）`);
        }
        else if (k === 'label' || k === 'ラベル') { this.bump(); m.label = this.onoff(); }
        else if (k === 'hidden' || k === '非表示') { this.bump(); m.hidden = true; }
        else if (k === 'lock' || k === 'locked' || k === '固定') { this.bump(); m.locked = true; }
        else if (k === 'outside' || k === '外側') { this.bump(); m.outside = this.onoff(); }
        else if ((k === 'size' || k === '大きさ') && m.kind === 'text') { this.bump(); m.size = this.posNum('文字の大きさ'); }
        else if ((k === 'gap' || k === '間隔') && m.kind === 'hatch') { this.bump(); m.gap = this.posNum('斜線の間隔'); }
        else break;
      }
      m.tail = this.tail();
      fl.marks.push(m);
    }
    return fl;
  }

  expr() {
    let l = this.term();
    for (;;) {
      let op;
      if (this.eatSym('+')) op = '+';
      else if (this.eatSym('-')) op = '-';
      else break;
      const r = this.term();
      l = { k: 'bin', op, a: l, b: r };
    }
    return l;
  }
  term() {
    let l = this.unary();
    for (;;) {
      let op;
      if (this.eatSym('*')) op = '*';
      else if (this.eatSym('/')) op = '/';
      else break;
      const r = this.unary();
      l = { k: 'bin', op, a: l, b: r };
    }
    return l;
  }
  unary() {
    if (this.eatSym('-')) return { k: 'neg', a: this.unary() };
    const p = this.pos();
    const t = this.cur();
    if (t.t === 'num') { this.bump(); return { k: 'num', v: t.v }; }
    if (t.t === 'id') {
      this.bump();
      if (this.eatSym('(')) {
        const args = [];
        if (!this.isSym(')')) {
          for (;;) {
            args.push(this.expr());
            if (!this.eatSym(',')) break;
          }
        }
        this.expectSym(')');
        return { k: 'call', n: t.v, args, pos: p };
      }
      return { k: 'name', n: t.v, pos: p };
    }
    if (t.t === 'sym' && t.v === '(') {
      this.bump();
      const e = this.expr();
      this.expectSym(')');
      return e;
    }
    throw this.err('式が必要です');
  }
  point() {
    this.expectSym('(');
    const x = this.expr();
    this.expectSym(',');
    const y = this.expr();
    this.expectSym(')');
    return [x, y];
  }
  points() {
    const v = [this.point()];
    for (;;) {
      this.eatSym('->');
      this.eatSym(',');
      if (this.isSym('(')) v.push(this.point()); else break;
    }
    return v;
  }

  group() {
    const v = [];
    for (;;) {
      if (this.eatKw('all')) v.push({ k: 'all' });
      else {
        const [a, p] = this.ident();
        if (this.eatSym('..')) {
          const [b] = this.ident();
          v.push({ k: 'range', a, b, pos: p });
        } else v.push({ k: 'name', n: a, pos: p });
      }
      if (!this.eatSym('+') && !this.eatSym(',')) break;
    }
    return v;
  }

  shape() {
    const [kw, kp] = this.ident();
    switch (kw) {
      case 'line': {
        const a = this.point();
        if (!this.eatSym('->')) this.expectKw('to');
        const b = this.point();
        return { k: 'line', a, b };
      }
      case 'arc': {
        this.eatKw('center');
        const c = this.point();
        this.expectKw('radius');
        const r = this.expr();
        this.expectKw('from');
        const a1 = this.expr();
        this.expectKw('to');
        const a2 = this.expr();
        return { k: 'arc', c, r, a1, a2 };
      }
      case 'circle': {
        this.eatKw('center');
        const c = this.point();
        this.expectKw('radius');
        const r = this.expr();
        const start = this.eatKw('start') ? this.expr() : null;
        return { k: 'circle', c, r, start };
      }
      case 'block': {
        this.eatKw('center');
        const c = this.point();
        this.expectKw('cols');
        const cols = this.expr();
        let spacing = null, rowsp = null;
        for (;;) {
          if (this.eatKw('spacing')) spacing = this.expr();
          else if (this.eatKw('rows')) rowsp = this.expr();
          else break;
        }
        return { k: 'block', c, cols, spacing, rowsp };
      }
      case 'curve': return { k: 'curve', pts: this.points() };
      case 'poly': return { k: 'poly', pts: this.points() };
      case 'bezier': return { k: 'bezier', pts: this.points() };
      case 'polygon': return { k: 'polygon', pts: this.points() };
      case 'fill': {
        const pts = this.points();
        const spacing = this.eatKw('spacing') ? this.expr() : null;
        return { k: 'fill', pts, spacing };
      }
      case 'spiral': {
        this.eatKw('center');
        const c = this.point();
        this.expectKw('radius');
        const r0 = this.expr();
        this.expectKw('to');
        const r1 = this.expr();
        this.expectKw('turns');
        const turns = this.expr();
        const start = this.eatKw('start') ? this.expr() : null;
        return { k: 'spiral', c, r0, r1, turns, start };
      }
      case 'oval': {
        this.eatKw('center');
        const c = this.point();
        this.expectKw('radius');
        const rx = this.expr();
        this.expectKw('by');
        const ry = this.expr();
        const start = this.eatKw('start') ? this.expr() : null;
        return { k: 'oval', c, rx, ry, start };
      }
      case 'at': return { k: 'at', p: this.point() };
      case 'same': case 'hold': return { k: 'same' };
      case 'follow': {
        const pts = this.points();
        const spacing = this.eatKw('spacing') ? this.expr() : null;
        return { k: 'follow', pts, spacing };
      }
      default:
        throw at_(kp.line, kp.col, `不明な隊形「${kw}」（line / arc / circle / block / curve / poly / bezier / spiral / fill / polygon / oval / follow / at / same が使えます）`);
    }
  }

  named(table, msg) {
    const t = this.cur();
    if (t.t === 'id' && has(table, t.v)) { this.bump(); return table[t.v]; }
    throw this.err(msg);
  }

  face() {
    const t = this.cur();
    if (t.t === 'id') {
      if (has(FACE_NAMES, t.v)) { this.bump(); return { k: 'named', n: FACE_NAMES[t.v] }; }
      if (t.v === 'toward' || t.v === '方へ') { this.bump(); return { k: 'toward', p: this.point() }; }
    }
    if (t.t === 'num' || (t.t === 'sym' && (t.v === '-' || t.v === '('))) return { k: 'deg', e: this.expr() };
    throw this.err('face の後には front / back / kami / shimo / center / out / travel / toward (x, y) / 角度 のどれか');
  }

  stmt() {
    const note = this.lead();
    const pos = this.pos();
    const group = this.group();
    this.expectSym(':');
    // 「:」の直後が pose / carry / face / step / action なら、位置を変えない指定
    const shape = ['pose', 'carry', '構え', 'face', 'step', 'action'].some((k) => this.isKw(k)) ? { k: 'attr' } : this.shape();
    const xf = [];
    let assign = null, skip = [], wait = null, within = null, bend = null, face = null, step = null, action = null, pose = null, carry = null;
    for (;;) {
      if (this.eatKw('carry') || this.eatKw('構え')) {
        carry = this.named(CARRY_NAMES, 'carry（構え）の後には play / right / left / front / diag（演奏・右手・左手・正面・斜め）');
        continue;
      }
      if (this.eatKw('pose')) {
        pose = this.named(POSE_NAMES, 'pose の後には attention / rest / wide / cross / kneel / kneel2 / lunge / crouch / toe（気をつけ・休め・足開き・クロス・片膝・膝つき・ランジ・しゃがみ・つま先）');
        continue;
      }
      if (this.eatKw('step')) {
        step = this.named(STEP_NAMES, 'step の後には glide / back / slide / jazz / high');
        continue;
      }
      if (this.eatKw('action')) {
        action = this.named(ACTION_NAMES, 'action の後には spin / toss / swing / rest');
        continue;
      }
      if (this.eatKw('skip') || this.eatKw('空き')) {
        for (;;) {
          const t = this.cur();
          if (t.t === 'num' && t.v >= 1 && Number.isInteger(t.v) && t.v < 100000) {
            this.bump();
            if (!skip.includes(t.v)) skip.push(t.v);
          } else throw this.err('skip（空き）の後には席の番号（1以上の整数。複数なら 2, 5 のように）');
          if (!this.eatSym(',') && !(this.cur().t === 'num')) break;
        }
        skip.sort((x, y) => x - y);
        continue;
      }
      if (this.eatKw('bend')) { bend = this.expr(); continue; }
      if (this.eatKw('face')) { face = this.face(); continue; }
      if (this.eatKw('wait')) { wait = this.expr(); continue; }
      if (this.eatKw('in')) { within = this.expr(); continue; }
      if (this.eatKw('rotate')) {
        const a = this.expr();
        const about = this.eatKw('about') ? this.point() : null;
        xf.push({ k: 'rotate', a, about });
      } else if (this.eatKw('shift')) {
        xf.push({ k: 'shift', d: this.point() });
      } else if (this.eatKw('scale')) {
        xf.push({ k: 'scale', s: this.expr() });
      } else if (this.eatKw('assign')) {
        if (this.eatKw('auto')) assign = 'auto';
        else if (this.eatKw('keep')) assign = 'keep';
        else throw this.err('assign の後には auto か keep');
      } else break;
    }
    const tail = this.tail();
    if (shape.k === 'attr' && (xf.length || assign !== null || skip.length || wait !== null || within !== null || bend !== null)) {
      throw at_(pos.line, pos.col, '位置を変えない指定（隊形なし）では pose / carry / face / step / action だけが使えます');
    }
    return { group, shape, xf, assign, skip, wait, within, bend, face, step, action, pose, carry, pos, note, tail };
  }

  set(note) {
    const pos = this.pos();
    // 名前は省略できる（サブセットのときだけ）: `set sub counts 8 { ... }` → 親の名前 + A, B, C…
    const name = (this.isKw('sub') || this.isKw('サブ')) ? '' : this.name();
    let counts = 0, hold = 0, tempo = null, mark = false, sub = false, letter = null, tabcolor = null;
    for (;;) {
      if (this.eatKw('letter') || this.eatKw('記号')) {
        const t = this.cur();
        if (t.t === 'id' || t.t === 'str') { this.bump(); letter = String(t.v); }
        else if (t.t === 'num') { this.bump(); letter = fmtNum(t.v); }
        else throw this.err('letter の後にはリハーサル記号（A など）');
      } else if (this.eatKw('tabcolor') || this.eatKw('タブ色')) tabcolor = this.string();
      else if (this.eatKw('counts')) counts = this.num();
      else if (this.eatKw('tempo')) {
        const t = this.num();
        if (t <= 0) throw this.err('tempo は正の数にしてください');
        tempo = t;
      } else if (this.eatKw('mark')) mark = true;
      else if (this.eatKw('sub') || this.eatKw('サブ')) sub = true;
      else if (this.eatKw('hold')) hold = this.num();
      else break;
    }
    if (counts < 0 || hold < 0) throw at_(pos.line, pos.col, 'counts / hold は0以上にしてください');
    if (name === '' && !sub) throw at_(pos.line, pos.col, 'セットの名前が必要です（名前を省けるのは sub のときだけです）');
    this.expectSym('{');
    const tail = this.tail();
    const stmts = [];
    let foot;
    for (;;) {
      if (this.isSym('}')) { foot = this.lead(); this.bump(); break; }
      if (this.eatSym(';')) continue;
      if (this.cur().t === 'eof') throw this.err("'}' で閉じられていません");
      stmts.push(this.stmt());
    }
    return { name, counts, hold, tempo, mark, sub, letter, tabcolor, stmts, pos, note, tail, foot };
  }

  show() {
    const header = this.lead();
    this.expectKw('show');
    const name = this.name();
    this.expectSym('{');
    const s = {
      header, settings_notes: [], foot: [], field_given: false, name,
      field: { k: 'gym', w: 30, d: 30 }, tempo: 120, clearance: null, maxstep: null, stride: null, look: null, grid: null, floor: null, sections: [], sets: [], parts: [],
    };
    const t0 = this.tail();
    if (t0 !== null) s.settings_notes.push(t0);
    for (;;) {
      if (this.isSym('}')) { s.foot = this.lead(); this.bump(); break; }
      if (this.eatSym(';')) continue;
      const note = this.lead();
      const isItem = this.isKw('set') || this.isKw('section') || this.isKw('part') || this.isKw('パート');
      if (!isItem) for (const n of note) s.settings_notes.push(n);
      if (this.cur().t === 'eof') throw this.err("'}' で閉じられていません");
      const [kw, kp] = this.ident();
      switch (kw) {
        case 'field': {
          s.field_given = true;
          if (this.eatKw('football')) {
            let k = 'hs';
            const t = this.cur();
            if (t.t === 'id' && (t.v === 'hs' || t.v === 'college' || t.v === 'nfl')) { this.bump(); k = t.v; }
            s.field = { k: 'football', level: k };
          } else if (this.eatKw('floor')) {
            const w = this.num();
            this.expectKw('x');
            const d = this.num();
            if (w <= 0 || d <= 0) throw at_(kp.line, kp.col, 'フロアの大きさは正の数にしてください');
            s.field = { k: 'floor', w, d };
          } else if (this.eatKw('gym')) {
            let w = 30, d = 30;
            if (this.cur().t === 'num') { w = this.num(); this.expectKw('x'); d = this.num(); }
            if (w <= 0 || d <= 0) throw at_(kp.line, kp.col, '大きさは正の数にしてください');
            s.field = { k: 'gym', w, d };
          } else if (this.eatKw('stage')) {
            let w = 16, d = 10, wing = 4;
            if (this.cur().t === 'num') { w = this.num(); this.expectKw('x'); d = this.num(); }
            if (this.eatKw('wings')) wing = this.num();
            if (w <= 0 || d <= 0 || wing < 0) throw at_(kp.line, kp.col, '大きさは正の数にしてください');
            s.field = { k: 'stage', w, d, wing };
          } else throw this.err('field の後には gym / stage / football / floor');
          break;
        }
        case 'tempo': s.tempo = this.num(); break;
        case 'clearance': s.clearance = this.num(); break;
        case 'maxstep': s.maxstep = this.num(); break;
        case 'stride': case '歩幅': {
          const sp = this.cur();
          const v = this.num();
          if (!(v >= 20.0 && v <= 150.0)) throw at_(sp.line, sp.col, 'stride（1歩の長さ）は 20〜150 cm で書いてください（例: stride 62.5）');
          s.stride = v; break;
        }
        case 'grid': case '格子': {
          const gp = this.cur();
          const sp = this.num();
          if (!(sp >= 0.1 && sp <= 50.0)) throw at_(gp.line, gp.col, 'grid（格子の間隔）は 0.1〜50 で書いてください（例: grid 1.25 origin 0 0 color "#44aa66"）');
          let ox = 0, oy = 0, color = null;
          for (;;) {
            if (this.eatKw('origin')) { ox = this.num(); oy = this.num(); }
            else if (this.eatKw('color')) color = this.string();
            else break;
          }
          s.grid = { sp, ox, oy, color };
          break;
        }
        case 'floor': case 'フロア': s.floor = this.floorBlock(); break;
        case 'look': case '見た目': {
          const lt = this.cur();
          if (lt.t !== 'id' && lt.t !== 'str') throw this.err('look の後には real / illust');
          this.bump();
          const ln = String(lt.v).toLowerCase();
          if (ln === 'real' || ln === 'リアル') s.look = 'real';
          else if (ln === 'illust' || ln === 'イラスト') s.look = 'illust';
          else throw at_(lt.line, lt.col, `見た目「${lt.v}」が分かりません（real / illust）`);
          break;
        }
        case 'section': {
          const [id, p] = this.ident();
          const label = this.cur().t === 'str' ? this.string() : id;
          const n = this.num();
          if (n < 1 || n !== Math.trunc(n)) throw at_(p.line, p.col, '人数は1以上の整数にしてください');
          let color = null;
          let instrument = null;
          for (;;) {
            if (this.eatKw('color')) color = this.string();
            else if (this.eatKw('instrument')) {
              const ip = this.pos();
              const t = this.cur();
              if (t.t !== 'id' && t.t !== 'str') throw this.err('instrument の後には楽器名');
              this.bump();
              const name = t.v;
              const iid = instrumentIsId(name) ? name : detectInstrument(name, '');
              if (iid === 'none' && name !== 'none') {
                throw at_(ip.line, ip.col, `楽器「${name}」が分かりません（使えるもの: ${INSTRUMENTS.map((x) => x[0]).join(', ')}）`);
              }
              instrument = iid;
            } else break;
          }
          const tail = this.tail();
          s.sections.push({ id, label, n, color, instrument, pos: p, note, tail });
          break;
        }
        case 'set': s.sets.push(this.set(note)); break;
        case 'part': case 'パート': {
          const name = this.name();
          if (!(this.eatKw('for') || this.eatKw('対象'))) throw this.err("'for' が必要です（例: part \"名前\" for sn { ... }）");
          const group = this.group();
          this.expectSym('{');
          const rt = this.cur();
          if (rt.t !== 'raw') throw this.err('part の本文が必要です');
          this.bump();
          this.expectSym('}');
          const body = scoreParseBody(rt.v, rt.line, rt.col);
          s.parts.push({ name, group, pos: kp, body, note });
          break;
        }
        default:
          throw at_(kp.line, kp.col, `不明なキーワード「${kw}」（field / tempo / section / set / part / clearance / maxstep / stride / look / grid / floor が使えます）`);
      }
      if (!isItem) {
        const t = this.tail();
        if (t !== null) s.settings_notes.push(t);
      }
    }
    if (this.cur().t !== 'eof') throw this.err('show の後に余分なものがあります');
    return s;
  }
}

function parse(src) {
  const [toks, comments] = lexFull(src);
  return new Parser(toks, comments).show();
}

// ---- Display
function prec(e) {
  switch (e.k) {
    case 'bin': return (e.op === '+' || e.op === '-') ? 1 : 2;
    case 'neg': return 3;
    default: return 4;
  }
}
function exprStr(e) {
  switch (e.k) {
    case 'num': return fmtNum(e.v);
    case 'name': return e.n;
    case 'call': return `${e.n}(${e.args.map(exprStr).join(', ')})`;
    case 'neg': return prec(e.a) < 3 ? `-(${exprStr(e.a)})` : `-${exprStr(e.a)}`;
    default: {
      const p = prec(e);
      let s = prec(e.a) < p ? `(${exprStr(e.a)})` : exprStr(e.a);
      s += ` ${e.op} `;
      if (prec(e.b) < p || (prec(e.b) === p && (e.op === '-' || e.op === '/'))) s += `(${exprStr(e.b)})`;
      else s += exprStr(e.b);
      return s;
    }
  }
}
function groupTermStr(g) {
  switch (g.k) {
    case 'name': return g.n;
    case 'range': return `${g.a}..${g.b}`;
    default: return 'all';
  }
}
function faceStr(f) {
  switch (f.k) {
    case 'named': return f.n;
    case 'toward': return `toward (${exprStr(f.p[0])}, ${exprStr(f.p[1])})`;
    default: return exprStr(f.e);
  }
}

// ============================================================ field
const STEP_M = 0.5715;
const GYM_MARGIN = 5.0;
const BSL = 160.0 * 12.0 / 22.5;
const DEFAULT_STRIDE_CM = 62.5;

function mkField(a) {
  switch (a.k) {
    case 'football': {
      const level = a.level;
      const inches = level === 'college' ? 60.0 * 12.0 : level === 'nfl' ? 70.0 * 12.0 + 9.0 : 53.0 * 12.0 + 4.0;
      return { kind: 'football', level, hash: inches / 22.5, unit_m: STEP_M, stride_m: STEP_M };
    }
    case 'floor': return { kind: 'floor', w: a.w, d: a.d, unit_m: 1.0, stride_m: DEFAULT_STRIDE_CM / 100.0 };
    case 'gym': return { kind: 'gym', w: a.w, d: a.d, unit_m: 1.0, stride_m: DEFAULT_STRIDE_CM / 100.0 };
    default: return { kind: 'stage', w: a.w, d: a.d, wing: a.wing, unit_m: 1.0, stride_m: DEFAULT_STRIDE_CM / 100.0 };
  }
}
const isFootball = (f) => f.kind === 'football';
const unitName = (f) => (isFootball(f) ? '歩' : 'm');

/** 定数名 → 値。なければ null */
function fconst(f, name) {
  switch (f.kind) {
    case 'football':
      switch (name) {
        case 'FSL': return 0.0;
        case 'FH': return f.hash;
        case 'BH': return BSL - f.hash;
        case 'BSL': return BSL;
        case 'MID': return BSL / 2.0;
        default: return null;
      }
    case 'floor':
      switch (name) {
        case 'FRONT': return 0.0;
        case 'BACK': return f.d;
        case 'LEFT': case 'SHIMO': return -f.w / 2.0;
        case 'RIGHT': case 'KAMI': return f.w / 2.0;
        case 'MID': return f.d / 2.0;
        default: return null;
      }
    case 'gym':
      switch (name) {
        case 'FRONT': return -f.d / 2.0;
        case 'BACK': return f.d / 2.0;
        case 'LEFT': case 'SHIMO': return -f.w / 2.0;
        case 'RIGHT': case 'KAMI': return f.w / 2.0;
        case 'MID': case 'CENTER': return 0.0;
        case 'FRONT20': return -10.0;
        case 'BACK20': return 10.0;
        case 'SHIMO20': return -10.0;
        case 'KAMI20': return 10.0;
        default: return null;
      }
    default:
      switch (name) {
        case 'FRONT': return 0.0;
        case 'BACK': return f.d;
        case 'LEFT': case 'SHIMO': return -f.w / 2.0;
        case 'RIGHT': case 'KAMI': return f.w / 2.0;
        case 'MID': return f.d / 2.0;
        case 'SHIMOWING': return -f.w / 2.0 - f.wing / 2.0;
        case 'KAMIWING': return f.w / 2.0 + f.wing / 2.0;
        default: return null;
      }
  }
}
function constantNames(f) {
  switch (f.kind) {
    case 'football': return 'FSL, FH, BH, BSL, MID / 関数 s1(ヤード), s2(ヤード), yd(ヤード数), m(メートル)';
    case 'gym': return 'FRONT, BACK, KAMI, SHIMO, MID, FRONT20, BACK20, KAMI20, SHIMO20 / 関数 kami(m), shimo(m), mae(m), oku(m)';
    case 'stage': return 'FRONT, BACK, KAMI, SHIMO, MID, KAMIWING, SHIMOWING / 関数 kami(m), shimo(m)';
    default: return 'FRONT, BACK, LEFT, RIGHT, MID / 関数 kami(m), shimo(m)';
  }
}
function inBounds(f, x, y) {
  const e = 1e-6;
  switch (f.kind) {
    case 'football': return Math.abs(x) <= 96.0 + e && y >= -e && y <= BSL + e;
    case 'floor': return Math.abs(x) <= f.w / 2.0 + e && y >= -e && y <= f.d + e;
    case 'gym': return Math.abs(x) <= f.w / 2.0 + GYM_MARGIN - 0.5 + e && Math.abs(y) <= f.d / 2.0 + GYM_MARGIN - 0.5 + e;
    default: return Math.abs(x) <= f.w / 2.0 + f.wing + e && y >= -e && y <= f.d + e;
  }
}
// 5m ポイントと歩で表した長さ（a は m）。Rust の Field::point_steps と同じ
function pointSteps(f, a) {
  const st = f.stride_m, n = 5.0 / st;
  let p = Math.floor(a / 5.0 + 1e-9);
  let s = Math.round((a - p * 5.0) / st * 10.0) / 10.0;
  if (s >= n - 0.05) { p += 1; s = 0.0; }
  const num = (v) => { const t = Math.round(v * 10.0); return t % 10 === 0 ? String(t / 10) : `${Math.trunc(t / 10)}.${t % 10}`; };
  const parts = [];
  if (p > 0) parts.push(`${p}ポイント`);
  if (s > 0) parts.push(`${num(s)}歩`);
  return parts.length ? parts.join('+') : '0歩';
}
function describeX(f, x) {
  switch (f.kind) {
    case 'football': {
      if (Math.abs(x) < 0.05) return '50ydライン上';
      const side = x < 0.0 ? 'サイド1' : 'サイド2';
      const ax = Math.abs(x);
      const k = Math.min(rround(ax / 8.0), 10.0);
      const yl = 50.0 - 5.0 * k;
      const line = yl <= 0.0 ? 'ゴールライン' : `${Math.trunc(yl)}ydライン`;
      const off = ax - 8.0 * k;
      if (Math.abs(off) < 0.05) return `${side}: ${line}上`;
      return `${side}: ${line}から${off > 0.0 ? '外' : '内'}へ ${rfixed(Math.abs(off), 2)}歩`;
    }
    case 'floor': case 'gym':
      if (Math.abs(x) < 0.005) return 'センター';
      return `センターから${x < 0.0 ? '下手' : '上手'}へ ${pointSteps(f, Math.abs(x))}（${rfixed(Math.abs(x), 2)}m）`;
    default:
      if (Math.abs(x) < 0.005) return 'センター';
      if (Math.abs(x) > f.w / 2.0 + 1e-9) return `${x < 0.0 ? '下手' : '上手'}袖（センターから${x < 0.0 ? '下手' : '上手'}へ ${pointSteps(f, Math.abs(x))}（${rfixed(Math.abs(x), 2)}m））`;
      return `センターから${x < 0.0 ? '下手' : '上手'}へ ${pointSteps(f, Math.abs(x))}（${rfixed(Math.abs(x), 2)}m）`;
  }
}
function describeY(f, y) {
  switch (f.kind) {
    case 'football': {
      const refs = [[0.0, 'フロントサイドライン'], [f.hash, 'フロントハッシュ'], [BSL - f.hash, 'バックハッシュ'], [BSL, 'バックサイドライン']];
      let best = refs[0];
      for (let i = 1; i < refs.length; i++) if (Math.abs(y - refs[i][0]) < Math.abs(y - best[0])) best = refs[i];
      const off = y - best[0];
      if (Math.abs(off) < 0.05) return `${best[1]}上`;
      return `${best[1]}から${off > 0.0 ? '後ろ' : '前'}へ ${rfixed(Math.abs(off), 2)}歩`;
    }
    case 'floor':
      if (Math.abs(y) < 0.005) return '前端（客席側の端）';
      return `前端から奥へ ${pointSteps(f, Math.abs(y))}（${rfixed(y, 2)}m）`;
    case 'gym':
      if (Math.abs(y) < 0.005) return 'センターライン上';
      return `センターから${y < 0.0 ? '客席側' : '奥'}へ ${pointSteps(f, Math.abs(y))}（${rfixed(Math.abs(y), 2)}m）`;
    default:
      if (Math.abs(y) < 0.005) return '舞台前端';
      return `舞台前端から奥へ ${pointSteps(f, Math.abs(y))}（${rfixed(y, 2)}m）`;
  }
}
function describeFace(f, a) {
  if (a === null || a === undefined) return '客席向き（自動）';
  let d = a + 90.0;
  while (d > 180.0) d -= 360.0;
  while (d <= -180.0) d += 360.0;
  const [r, l] = isFootball(f) ? ['サイド2', 'サイド1'] : ['上手', '下手'];
  const near = (x) => Math.abs(d - x) < 0.5;
  if (near(0.0)) return '客席向き';
  if (near(180.0) || near(-180.0)) return '奥向き';
  if (near(90.0)) return `${r}向き`;
  if (near(-90.0)) return `${l}向き`;
  if (Math.abs(d) < 90.0) return `客席から${d > 0.0 ? r : l}側へ ${rfixed(Math.abs(d), 0)}°`;
  return `奥から${d > 0.0 ? r : l}側へ ${rfixed(180.0 - Math.abs(d), 0)}°`;
}
function describeStep(f, perCount) {
  if (perCount < 1e-6) return '静止';
  if (isFootball(f)) return `${rfixed(8.0 / perCount, 1)} to 5`;
  return `歩幅 ${rfixed(perCount * 100.0, 0)}cm`;
}

// ============================================================ geom
const dist = (a, b) => Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]));
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

function gLine(a, b, n) {
  if (n === 1) return [[(a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0]];
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
function gArc(c, r, a1, a2, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const a = toRad(a1 + (a2 - a1) * t);
    out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  return out;
}
function gCircle(c, r, start, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = toRad(start + 360.0 * i / n);
    out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  return out;
}
function gBlock(c, cols, sp, rsp, n) {
  cols = Math.max(cols, 1);
  const rows = Math.ceil(n / cols);
  const v = [];
  for (let k = 0; k < rows; k++) {
    const cnt = Math.min(cols, n - k * cols);
    const y = c[1] + (k - (rows - 1) / 2.0) * rsp;
    for (let j = 0; j < cnt; j++) {
      const x = c[0] + (j - (cnt - 1) / 2.0) * sp;
      v.push([x, y]);
    }
  }
  return v;
}
function gResample(pts, n) {
  if (pts.length === 1) { const o = []; for (let i = 0; i < n; i++) o.push(pts[0]); return o; }
  const cum = [0.0];
  for (let i = 0; i + 1 < pts.length; i++) {
    const w0 = pts[i], w1 = pts[i + 1];
    const d = Math.sqrt((w1[0] - w0[0]) * (w1[0] - w0[0]) + (w1[1] - w0[1]) * (w1[1] - w0[1]));
    cum.push(cum[cum.length - 1] + d);
  }
  const total = cum[cum.length - 1];
  const out = [];
  for (let i = 0; i < n; i++) {
    const target = n === 1 ? total / 2.0 : total * i / (n - 1);
    // partition_point(c < target)
    let lo = 0, hi = cum.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid + 1; else hi = mid; }
    let j = Math.min(Math.max(lo, 1), pts.length - 1);
    while (j > 1 && cum[j - 1] > target) j--;
    const seg = cum[j] - cum[j - 1];
    const t = seg > 0.0 ? (target - cum[j - 1]) / seg : 0.0;
    const a = pts[j - 1], b = pts[j];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
function gResampleClosed(pts, n) {
  if (pts.length === 1) { const o = []; for (let i = 0; i < n; i++) o.push(pts[0]); return o; }
  const ring = pts.concat([pts[0]]);
  const cum = [0.0];
  for (let i = 0; i + 1 < ring.length; i++) {
    const w0 = ring[i], w1 = ring[i + 1];
    const d = Math.sqrt((w1[0] - w0[0]) * (w1[0] - w0[0]) + (w1[1] - w0[1]) * (w1[1] - w0[1]));
    cum.push(cum[cum.length - 1] + d);
  }
  const total = cum[cum.length - 1];
  const out = [];
  for (let i = 0; i < n; i++) {
    const target = total * i / n;
    let lo = 0, hi = cum.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid + 1; else hi = mid; }
    let j = Math.min(Math.max(lo, 1), ring.length - 1);
    while (j > 1 && cum[j - 1] > target) j--;
    const seg = cum[j] - cum[j - 1];
    const t = seg > 0.0 ? (target - cum[j - 1]) / seg : 0.0;
    const a = ring[j - 1], b = ring[j];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
/** ベジェ曲線（3次。点は 3n+1 個）。点の数が合わなければ null */
function gBezier(pts, n) {
  if (pts.length < 4 || (pts.length - 1) % 3 !== 0) return null;
  const K = 200, dense = [];
  for (let s = 0; s < (pts.length - 1) / 3; s++) {
    const p0 = pts[3 * s], p1 = pts[3 * s + 1], p2 = pts[3 * s + 2], p3 = pts[3 * s + 3];
    for (let k = 0; k < K; k++) {
      const t = k / K, u = 1.0 - t;
      const a = u * u * u, b = 3.0 * u * u * t, c = 3.0 * u * t * t, d = t * t * t;
      dense.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
    }
  }
  dense.push(pts[pts.length - 1]);
  return gResample(dense, n);
}
function gSpiral(c, r0, r1, turns, start, n) {
  const m = Math.trunc(Math.max(400.0, 200.0 * Math.ceil(Math.abs(turns))));
  const dense = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m;
    const r = r0 + (r1 - r0) * t;
    const a = toRad(start + 360.0 * turns * t);
    dense.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  return gResample(dense, n);
}
function gOval(c, rx, ry, start, n) {
  const M = 720, dense = [];
  for (let i = 0; i < M; i++) {
    const a = toRad(start + 360.0 * i / M);
    dense.push([c[0] + rx * Math.cos(a), c[1] + ry * Math.sin(a)]);
  }
  return gResampleClosed(dense, n);
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0.0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0.0;
  t = Math.min(Math.max(t, 0.0), 1.0);
  return dist(p, [a[0] + dx * t, a[1] + dy * t]);
}
function inPoly(p, poly) {
  const m = poly.length;
  let inside = false;
  for (let i = 0; i < m; i++) {
    const a = poly[i], b = poly[(i + 1) % m];
    if (segDist(p, a, b) < 1e-9) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function polyArea(poly) {
  let a = 0.0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2.0;
}
function fillLattice(poly, s) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const nx = Math.floor((x1 - x0) / s + 1e-9) + 1, ny = Math.floor((y1 - y0) / s + 1e-9) + 1;
  const ox = x0 + ((x1 - x0) - (nx - 1) * s) / 2.0, oy = y0 + ((y1 - y0) - (ny - 1) * s) / 2.0;
  const v = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = [ox + i * s, oy + j * s]; if (inPoly(p, poly)) v.push(p); }
  return v;
}
/** 塗りつぶし。失敗すると文字列（エラーメッセージ）を返す */
function gFill(poly, spacing, n) {
  if (poly.length < 3) return 'fill は3点以上の輪郭が必要です';
  const area = polyArea(poly);
  if (area <= 1e-9) return 'fill の輪郭が閉じた面になっていません（3点が一直線です）';
  if (spacing !== null && spacing <= 0.0) return 'fill の spacing は正の数にしてください';
  let s = spacing !== null ? spacing : Math.sqrt(area / Math.max(n, 1)) * 1.2;
  let pts = fillLattice(poly, s);
  let tries = 0;
  while (pts.length < n) {
    s *= 0.995;
    pts = fillLattice(poly, s);
    tries++;
    if (tries > 4000 || s < 1e-3) return 'fill: 輪郭が小さすぎて人数ぶんの位置が取れません';
  }
  if (pts.length > n) {
    const c = centroid(pts);
    const idx = pts.map((_, i) => i);
    const dd = pts.map((p) => dist(p, c));
    idx.sort((a, b) => (dd[a] < dd[b] ? -1 : dd[a] > dd[b] ? 1 : a - b));
    const keep = idx.slice(0, n).sort((a, b) => a - b);
    pts = keep.map((i) => pts[i]);
  }
  return pts;
}
function gCurve(pts, n) {
  if (pts.length < 3) return gResample(pts, n);
  const m = pts.length;
  const g = (i) => {
    if (i < 0) return [2.0 * pts[0][0] - pts[1][0], 2.0 * pts[0][1] - pts[1][1]];
    if (i >= m) return [2.0 * pts[m - 1][0] - pts[m - 2][0], 2.0 * pts[m - 1][1] - pts[m - 2][1]];
    return pts[i];
  };
  const dense = [];
  const K = 200;
  for (let s = 0; s < m - 1; s++) {
    const p0 = g(s - 1), p1 = g(s), p2 = g(s + 1), p3 = g(s + 2);
    for (let k = 0; k < K; k++) {
      const t = k / K;
      const t2 = t * t, t3 = t * t * t;
      const f = (a, b, c, d) => 0.5 * (2.0 * b + (-a + c) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t2 + (-a + 3.0 * b - 3.0 * c + d) * t3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  dense.push(pts[m - 1]);
  return gResample(dense, n);
}
function centroid(v) {
  const n = Math.max(v.length, 1);
  let sx = 0, sy = 0;
  for (const p of v) sx += p[0];
  for (const p of v) sy += p[1];
  return [sx / n, sy / n];
}
function rotated(v, deg, about) {
  const r = toRad(deg);
  const s = Math.sin(r), c = Math.cos(r);
  return v.map((p) => {
    const dx = p[0] - about[0], dy = p[1] - about[1];
    return [about[0] + dx * c - dy * s, about[1] + dx * s + dy * c];
  });
}

function hungarian(cost) {
  const n = cost.length;
  const inf = Infinity;
  const u = new Array(n + 1).fill(0), v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0), way = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(inf);
    const used = new Array(n + 1).fill(false);
    for (;;) {
      used[j0] = true;
      const i0 = p[j0];
      let delta = inf, j1 = 0;
      const row = cost[i0 - 1];
      for (let j = 1; j <= n; j++) {
        if (!used[j]) {
          const cur = row[j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      }
      j0 = j1;
      if (p[j0] === 0) break;
    }
    for (;;) {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
      if (j0 === 0) break;
    }
  }
  const ans = new Array(n).fill(0);
  for (let j = 1; j <= n; j++) if (p[j] !== 0) ans[p[j] - 1] = j - 1;
  return ans;
}
function gAssign(from, to) {
  const cost = from.map((a) => to.map((b) => { const d = dist(a, b); return d + 1e-6 * d * d; }));
  return hungarian(cost);
}

function polyLen(r) {
  let s = 0;
  for (let i = 0; i + 1 < r.length; i++) s += dist(r[i], r[i + 1]);
  return s;
}
function polyAt(r, u) {
  const total = polyLen(r);
  if (r.length < 2 || total < 1e-12) return r.length ? r[r.length - 1] : [0.0, 0.0];
  let left = total * clamp(u, 0.0, 1.0);
  for (let i = 0; i + 1 < r.length; i++) {
    const w0 = r[i], w1 = r[i + 1];
    const d = dist(w0, w1);
    if (left <= d) {
      const t = d > 0.0 ? left / d : 0.0;
      return [w0[0] + (w1[0] - w0[0]) * t, w0[1] + (w1[1] - w0[1]) * t];
    }
    left -= d;
  }
  return r[r.length - 1];
}
function polyCut(r, len) {
  const out = [r[0]];
  let left = Math.max(len, 0.0);
  for (let i = 0; i + 1 < r.length; i++) {
    const w0 = r[i], w1 = r[i + 1];
    const d = dist(w0, w1);
    if (left <= d) {
      const t = d > 0.0 ? left / d : 0.0;
      out.push([w0[0] + (w1[0] - w0[0]) * t, w0[1] + (w1[1] - w0[1]) * t]);
      return out;
    }
    out.push(w1);
    left -= d;
  }
  return out;
}
function arcPoint(a, b, bend, u) {
  const d0 = b[0] - a[0], d1 = b[1] - a[1];
  const l = Math.sqrt(d0 * d0 + d1 * d1);
  if (Math.abs(bend) < 1e-6 || l < 1e-9) return [a[0] + d0 * u, a[1] + d1 * u];
  const th = toRad(Math.min(Math.abs(bend), 179.0));
  const s = -Math.sign(bend);
  const dh = [d0 / l, d1 / l];
  const rot = (v, ang) => [v[0] * Math.cos(ang) - v[1] * Math.sin(ang), v[0] * Math.sin(ang) + v[1] * Math.cos(ang)];
  const t0 = rot(dh, -s * th / 2.0);
  const n0 = rot(t0, s * (Math.PI / 2));
  const r = l / (2.0 * Math.sin(th / 2.0));
  const ph = th * u;
  return [a[0] + r * (Math.sin(ph) * t0[0] + (1.0 - Math.cos(ph)) * n0[0]), a[1] + r * (Math.sin(ph) * t0[1] + (1.0 - Math.cos(ph)) * n0[1])];
}
function pathLen(a, b, bend) {
  const l = dist(a, b);
  if (Math.abs(bend) < 1e-6) return l;
  const th = toRad(Math.min(Math.abs(bend), 179.0));
  return l * th / (2.0 * Math.sin(th / 2.0));
}

// Mv = {a, b, w, e, bend, route}
function mvLength(m) { return m.route ? polyLen(m.route) : pathLen(m.a, m.b, m.bend); }
function mvBbox(m) {
  const r = m.route;
  if (r) {
    let x0 = Number.MAX_VALUE, x1 = -Number.MAX_VALUE, y0 = Number.MAX_VALUE, y1 = -Number.MAX_VALUE;
    for (const p of r) {
      if (p[0] < x0) x0 = p[0];
      if (p[0] > x1) x1 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[1] > y1) y1 = p[1];
    }
    return [x0, x1, y0, y1];
  }
  // 円弧は弦から高さ（矢高）= 弦/2·tan(θ/4) より外へは出ない
  const pad = Math.abs(m.bend) >= 1e-6 ? dist(m.a, m.b) * 0.5 * Math.tan(toRad(Math.min(Math.abs(m.bend), 179.0)) / 4.0) : 0.0;
  return [Math.min(m.a[0], m.b[0]) - pad, Math.max(m.a[0], m.b[0]) + pad, Math.min(m.a[1], m.b[1]) - pad, Math.max(m.a[1], m.b[1]) + pad];
}
/** 外接矩形が cl 以上離れていれば、最接近距離は cl 以上（警告対象外）なので厳密判定を省ける */
function mvFar(m, o, cl) {
  const a = m.bb || (m.bb = mvBbox(m)), b = o.bb || (o.bb = mvBbox(o));
  return a[1] + cl <= b[0] || b[1] + cl <= a[0] || a[3] + cl <= b[2] || b[3] + cl <= a[2];
}
/**
 * 外接矩形が cl 未満まで近い組 (a, b)（a < b）だけを昇順で返す。人数が多いときは x 方向に整列して走査（スイープ）し、
 * 全組を調べない。mvFar と同じ判定なので、返る組に入らないものは確実に cl 以上離れている。
 */
function nearPairs(mvs, cl) {
  const n = mvs.length;
  const bb = new Array(n);
  for (let i = 0; i < n; i++) bb[i] = mvs[i].bb || (mvs[i].bb = mvBbox(mvs[i]));
  const out = [];
  if (n < 24) {
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const p = bb[a], q = bb[b]; if (!(p[1] + cl <= q[0] || q[1] + cl <= p[0] || p[3] + cl <= q[2] || q[3] + cl <= p[2])) out.push(a * n + b); }
    return out;
  }
  const ord = new Array(n);
  for (let i = 0; i < n; i++) ord[i] = i;
  ord.sort((x, y) => bb[x][0] - bb[y][0] || x - y);
  for (let u = 0; u < n; u++) {
    const a = ord[u], p = bb[a], lim = p[1] + cl;
    for (let v = u + 1; v < n; v++) {
      const b = ord[v], q = bb[b];
      if (lim <= q[0]) break;
      if (p[3] + cl <= q[2] || q[3] + cl <= p[2] || q[1] + cl <= p[0]) continue;
      out.push(a < b ? a * n + b : b * n + a);
    }
  }
  out.sort((x, y) => x - y);
  return out;
}
function mvU(m, t) {
  if (m.e - m.w <= 0.0) return 1.0;
  return clamp((t - m.w) / (m.e - m.w), 0.0, 1.0);
}
/** arcPoint と同じ計算（円弧の定数部分を Mv にキャッシュ） */
function mvAt(m, t) {
  if (m.route) return polyAt(m.route, mvU(m, t));
  let ap = m.ap;
  if (ap === undefined) {
    const a = m.a, b = m.b, bend = m.bend;
    const d0 = b[0] - a[0], d1 = b[1] - a[1];
    const l = Math.sqrt(d0 * d0 + d1 * d1);
    if (Math.abs(bend) < 1e-6 || l < 1e-9) ap = m.ap = null;
    else {
      const th = toRad(Math.min(Math.abs(bend), 179.0));
      const sg = -Math.sign(bend);
      const dh0 = d0 / l, dh1 = d1 / l;
      const ang0 = -sg * th / 2.0;
      const c0 = Math.cos(ang0), s0 = Math.sin(ang0);
      const t00 = dh0 * c0 - dh1 * s0, t01 = dh0 * s0 + dh1 * c0;
      const ang1 = sg * (Math.PI / 2);
      const c1 = Math.cos(ang1), s1 = Math.sin(ang1);
      const n00 = t00 * c1 - t01 * s1, n01 = t00 * s1 + t01 * c1;
      ap = m.ap = { th, t00, t01, n00, n01, r: l / (2.0 * Math.sin(th / 2.0)), d0, d1 };
    }
  }
  const u = mvU(m, t);
  if (ap === null) return [m.a[0] + (m.b[0] - m.a[0]) * u, m.a[1] + (m.b[1] - m.a[1]) * u];
  const ph = ap.th * u;
  const sp = Math.sin(ph), cp = 1.0 - Math.cos(ph);
  return [m.a[0] + ap.r * (sp * ap.t00 + cp * ap.n00), m.a[1] + ap.r * (sp * ap.t01 + cp * ap.n01)];
}
function mvCurved(m) { return !m.route && Math.abs(m.bend) >= 1e-6 && dist(m.a, m.b) > 1e-9; }
function mvTimes(m, out) {
  out.push(m.w);
  out.push(m.e);
  if (m.route) {
    const r = m.route;
    const total = polyLen(r);
    if (total > 1e-12) {
      let acc = 0.0;
      for (let i = 0; i + 1 < r.length; i++) {
        acc += dist(r[i], r[i + 1]);
        out.push(m.w + (m.e - m.w) * acc / total);
      }
    }
  } else if (mvCurved(m)) {
    for (let j = 1; j < 16; j++) out.push(m.w + (m.e - m.w) * j / 16.0);
  }
}
const CUTS = new Float64Array(6);
let CL_T = 0.0;
/** 2人とも「直線を等速で進む」（曲線・折れ線でない）か */
function mvLinear(m) { return m.route === null || m.route === undefined ? (Math.abs(m.bend) < 1e-6 || dist(m.a, m.b) <= 1e-9) : false; }
/**
 * closest の、2人とも直線の場合の高速版（配列を作らない）。計算の順序は closest と同じなので結果は完全に一致する。
 * 返り値は最接近距離、時刻は CL_T に入る。
 */
function closestLin(a, b, c) {
  const cm = Math.max(c, 0.0);
  const cs = CUTS;
  let n = 0;
  cs[n++] = 0.0; cs[n++] = cm;
  let t = a.w; if (t >= 0.0 && t <= cm) cs[n++] = t;
  t = a.e; if (t >= 0.0 && t <= cm) cs[n++] = t;
  t = b.w; if (t >= 0.0 && t <= cm) cs[n++] = t;
  t = b.e; if (t >= 0.0 && t <= cm) cs[n++] = t;
  for (let i = 1; i < n; i++) { const v = cs[i]; let j = i - 1; while (j >= 0 && cs[j] > v) { cs[j + 1] = cs[j]; j--; } cs[j + 1] = v; }
  // 近すぎる区切りは捨てる（closest と同じ規則）
  let m = 1;
  for (let i = 1; i < n; i++) if (!(Math.abs(cs[i] - cs[m - 1]) < 1e-12)) cs[m++] = cs[i];
  const aw = a.w, ae = a.e, bw = b.w, be = b.e;
  const aa = a.a, ab = a.b, ba = b.a, bb = b.b;
  const aOk = ae - aw > 0.0, bOk = be - bw > 0.0;
  const adx = ab[0] - aa[0], ady = ab[1] - aa[1], bdx = bb[0] - ba[0], bdy = bb[1] - ba[1];
  if (m === 1) {
    const t0 = cs[0];
    const ua = aOk ? clamp((t0 - aw) / (ae - aw), 0.0, 1.0) : 1.0, ub = bOk ? clamp((t0 - bw) / (be - bw), 0.0, 1.0) : 1.0;
    const dx = (aa[0] + adx * ua) - (ba[0] + bdx * ub), dy = (aa[1] + ady * ua) - (ba[1] + bdy * ub);
    CL_T = t0;
    return Math.sqrt(dx * dx + dy * dy);
  }
  let best = Number.MAX_VALUE, bestT = c;
  let ua0 = aOk ? clamp((cs[0] - aw) / (ae - aw), 0.0, 1.0) : 1.0, ub0 = bOk ? clamp((cs[0] - bw) / (be - bw), 0.0, 1.0) : 1.0;
  let d0x = (aa[0] + adx * ua0) - (ba[0] + bdx * ub0), d0y = (aa[1] + ady * ua0) - (ba[1] + bdy * ub0);
  for (let i = 0; i + 1 < m; i++) {
    const t0 = cs[i], t1 = cs[i + 1];
    const ua1 = aOk ? clamp((t1 - aw) / (ae - aw), 0.0, 1.0) : 1.0, ub1 = bOk ? clamp((t1 - bw) / (be - bw), 0.0, 1.0) : 1.0;
    const d1x = (aa[0] + adx * ua1) - (ba[0] + bdx * ub1), d1y = (aa[1] + ady * ua1) - (ba[1] + bdy * ub1);
    const dvx = d1x - d0x, dvy = d1y - d0y;
    const vv = dvx * dvx + dvy * dvy;
    const u = vv < 1e-12 ? 1.0 : clamp(-(d0x * dvx + d0y * dvy) / vv, 0.0, 1.0);
    const ex = d0x + dvx * u, ey = d0y + dvy * u;
    const d = Math.sqrt(ex * ex + ey * ey);
    if (d < best - 1e-12) { best = d; bestT = t0 + (t1 - t0) * u; }
    d0x = d1x; d0y = d1y;
  }
  CL_T = bestT;
  return best;
}
const CUTS2 = new Float64Array(48);
let PX = 0.0, PY = 0.0;
/** mvAt の座標だけ版（配列を作らない）。結果は PX/PY に入る。route があるものは扱わない */
function mvAtXY(m, t) {
  let ap = m.ap;
  if (ap === undefined) { mvAt(m, t); ap = m.ap; }   // 円弧の定数をキャッシュさせる
  const u = m.e - m.w <= 0.0 ? 1.0 : clamp((t - m.w) / (m.e - m.w), 0.0, 1.0);
  if (ap === null) { PX = m.a[0] + (m.b[0] - m.a[0]) * u; PY = m.a[1] + (m.b[1] - m.a[1]) * u; return; }
  const ph = ap.th * u;
  const sp = Math.sin(ph), cp = 1.0 - Math.cos(ph);
  PX = m.a[0] + ap.r * (sp * ap.t00 + cp * ap.n00);
  PY = m.a[1] + ap.r * (sp * ap.t01 + cp * ap.n01);
}
/** closest の、曲線（bend）を含む場合の高速版。折れ線（route）は含まない */
function closestCurved(a, b, c) {
  const cm = Math.max(c, 0.0);
  const cs = CUTS2;
  let n = 0;
  cs[n++] = 0.0; cs[n++] = cm;
  const push = (t) => { if (t >= 0.0 && t <= cm) cs[n++] = t; };
  for (let q = 0; q < 2; q++) {
    const m = q === 0 ? a : b;
    push(m.w); push(m.e);
    if (mvCurved(m)) for (let j = 1; j < 16; j++) push(m.w + (m.e - m.w) * j / 16.0);
  }
  for (let i = 1; i < n; i++) { const v = cs[i]; let j = i - 1; while (j >= 0 && cs[j] > v) { cs[j + 1] = cs[j]; j--; } cs[j + 1] = v; }
  let k = 1;
  for (let i = 1; i < n; i++) if (!(Math.abs(cs[i] - cs[k - 1]) < 1e-12)) cs[k++] = cs[i];
  if (k === 1) {
    mvAtXY(a, cs[0]); const ax = PX, ay = PY; mvAtXY(b, cs[0]);
    CL_T = cs[0];
    return Math.sqrt((ax - PX) * (ax - PX) + (ay - PY) * (ay - PY));
  }
  let best = Number.MAX_VALUE, bestT = c;
  mvAtXY(a, cs[0]); let ax0 = PX, ay0 = PY; mvAtXY(b, cs[0]);
  let d0x = ax0 - PX, d0y = ay0 - PY;
  for (let i = 0; i + 1 < k; i++) {
    const t0 = cs[i], t1 = cs[i + 1];
    mvAtXY(a, t1); const ax1 = PX, ay1 = PY; mvAtXY(b, t1);
    const d1x = ax1 - PX, d1y = ay1 - PY;
    const dvx = d1x - d0x, dvy = d1y - d0y;
    const vv = dvx * dvx + dvy * dvy;
    const u = vv < 1e-12 ? 1.0 : clamp(-(d0x * dvx + d0y * dvy) / vv, 0.0, 1.0);
    const ex = d0x + dvx * u, ey = d0y + dvy * u;
    const d = Math.sqrt(ex * ex + ey * ey);
    if (d < best - 1e-12) { best = d; bestT = t0 + (t1 - t0) * u; }
    d0x = d1x; d0y = d1y;
  }
  CL_T = bestT;
  return best;
}
/** 最接近距離だけ欲しいとき */
function closestDist(a, b, c) {
  if (!a.route && !b.route) return mvLinear(a) && mvLinear(b) ? closestLin(a, b, c) : closestCurved(a, b, c);
  return closestSlow(a, b, c)[0];
}
/** 2人の動きの最接近距離と時刻 [距離, 時刻] */
function closest(a, b, c) {
  if (!a.route && !b.route) { const d = mvLinear(a) && mvLinear(b) ? closestLin(a, b, c) : closestCurved(a, b, c); return [d, CL_T]; }
  return closestSlow(a, b, c);
}
/** 折れ線（フォロー）を含む場合や、元の計算（照合用） */
function closestSlow(a, b, c) {
  let cuts = [0.0, Math.max(c, 0.0)];
  mvTimes(a, cuts);
  mvTimes(b, cuts);
  const cm = Math.max(c, 0.0);
  cuts = cuts.filter((t) => t >= 0.0 && t <= cm);
  cuts.sort((x, y) => x - y);
  const dd = [];
  for (const t of cuts) {
    if (dd.length && Math.abs(t - dd[dd.length - 1]) < 1e-12) continue;
    dd.push(t);
  }
  cuts = dd;
  let best = Number.MAX_VALUE, bestT = c;
  if (cuts.length === 1) {
    const pa = mvAt(a, cuts[0]), pb = mvAt(b, cuts[0]);
    return [dist(pa, pb), cuts[0]];
  }
  for (let i = 0; i + 1 < cuts.length; i++) {
    const t0 = cuts[i], t1 = cuts[i + 1];
    const pa0 = mvAt(a, t0), pb0 = mvAt(b, t0), pa1 = mvAt(a, t1), pb1 = mvAt(b, t1);
    const d0x = pa0[0] - pb0[0], d0y = pa0[1] - pb0[1];
    const d1x = pa1[0] - pb1[0], d1y = pa1[1] - pb1[1];
    const dvx = d1x - d0x, dvy = d1y - d0y;
    const vv = dvx * dvx + dvy * dvy;
    const u = vv < 1e-12 ? 1.0 : clamp(-(d0x * dvx + d0y * dvy) / vv, 0.0, 1.0);
    const ex = d0x + dvx * u, ey = d0y + dvy * u;
    const d = Math.sqrt(ex * ex + ey * ey);
    if (d < best - 1e-12) { best = d; bestT = t0 + (t1 - t0) * u; }
  }
  return [best, bestT];
}
function assignAvoiding(from, to, w, e, bend, others, c, clearance) {
  const obox = others.map(mvBbox);
  const cost = from.map((a) => to.map((b) => {
    const d = dist(a, b);
    let cst = d + 1e-6 * d * d;
    const me = { a, b, w, e, bend, route: null };
    let [minx, maxx, miny, maxy] = mvBbox(me);
    minx -= clearance; maxx += clearance; miny -= clearance; maxy += clearance;
    for (let oi = 0; oi < others.length; oi++) {
      const ob = obox[oi];
      if (ob[1] < minx || ob[0] > maxx || ob[3] < miny || ob[2] > maxy) continue;
      const dd = closestDist(me, others[oi], c);
      if (dd < clearance) cst += 1000.0 * (1.0 + clearance - dd);
    }
    return cst;
  }));
  return hungarian(cost);
}

// ============================================================ build
const PALETTE = ['#e6194b', '#3cb4ff', '#ffe119', '#f58231', '#a66cff', '#3cd070', '#f032e6', '#bcf60c', '#fabebe', '#ffffff'];

function evalE(field, e) {
  switch (e.k) {
    case 'num': return e.v;
    case 'neg': return -evalE(field, e.a);
    case 'bin': {
      const x = evalE(field, e.a), y = evalE(field, e.b);
      switch (e.op) {
        case '+': return x + y;
        case '-': return x - y;
        case '*': return x * y;
        default: return x / y;
      }
    }
    case 'name': {
      const v = fconst(field, e.n);
      if (v === null) throw at_(e.pos.line, e.pos.col, `「${e.n}」はこのフィールドでは使えません（使えるもの: ${constantNames(field)}）`);
      return v;
    }
    default: { // call
      const f = e.n, args = e.args, p = e.pos;
      const need = (k) => { if (args.length !== k) throw at_(p.line, p.col, `${f} の引数は${k}個です`); };
      const fb = isFootball(field);
      if ((f === 's1' || f === 's2') && fb) {
        need(1);
        const y = evalE(field, args[0]);
        if (!(y >= 0.0 && y <= 50.0)) throw at_(p.line, p.col, 'ヤードラインは0〜50で指定してください');
        const x = (50.0 - y) * 1.6;
        return f === 's1' ? -x : x;
      }
      if (f === 'yd' && fb) { need(1); return evalE(field, args[0]) * 1.6; }
      if (f === 'm') { need(1); return evalE(field, args[0]) / field.unit_m; }
      if ((f === 'kami' || f === 'oku') && !fb) { need(1); return evalE(field, args[0]); }
      if ((f === 'shimo' || f === 'mae') && !fb) { need(1); return -evalE(field, args[0]); }
      throw at_(p.line, p.col, `関数「${f}」はこのフィールドでは使えません（使えるもの: ${constantNames(field)}）`);
    }
  }
}
const evalPt = (field, p) => { const x = evalE(field, p[0]); return [x, evalE(field, p[1])]; };

function resolveGroup(terms, performers, secs, ids) {
  const out = [];
  const add = (i) => { if (out.indexOf(i) < 0) out.push(i); };
  for (const t of terms) {
    if (t.k === 'all') {
      for (let i = 0; i < performers.length; i++) add(i);
    } else if (t.k === 'name') {
      if (secs.has(t.n)) {
        const s = secs.get(t.n);
        for (let i = 0; i < performers.length; i++) if (performers[i].section === s) add(i);
      } else if (ids.has(t.n)) add(ids.get(t.n));
      else throw at_(t.pos.line, t.pos.col, `「${t.n}」というセクション・メンバーはいません`);
    } else {
      if (!ids.has(t.a) || !ids.has(t.b)) throw at_(t.pos.line, t.pos.col, `${t.a}..${t.b} のメンバーが見つかりません`);
      const ia = ids.get(t.a), ib = ids.get(t.b);
      if (performers[ia].section !== performers[ib].section || ia > ib) {
        throw at_(t.pos.line, t.pos.col, `${t.a}..${t.b} は同じセクション内で小さい番号から指定してください`);
      }
      for (let i = ia; i <= ib; i++) add(i);
    }
  }
  return out;
}

function mvOf(i, pv, pos, tm) {
  return { a: pv[i], b: pos[i], w: tm.wait[i], e: tm.end[i], bend: tm.bend[i], route: tm.route[i] };
}
function pathCost(i, mvs, c, cl) {
  const me = mvs[i];
  let cost = mvLength(me);
  for (let k = 0; k < mvs.length; k++) {
    if (k === i) continue;
    if (mvFar(me, mvs[k], cl)) continue;
    const d = closestDist(me, mvs[k], c);
    if (d < cl) cost += 1000.0 * (1.0 + cl - d);
  }
  return cost;
}
function untangle(group, pv, pos, tm, c, cl) {
  const mvs = pos.map((_, i) => mvOf(i, pv, pos, tm));
  const refresh = (i) => { mvs[i] = mvOf(i, pv, pos, tm); };
  for (let it = 0; it < 50; it++) {
    let improved = false;
    for (let x = 0; x < group.length; x++) {
      for (let y = x + 1; y < group.length; y++) {
        const a = group[x], b = group[y];
        if (mvFar(mvs[a], mvs[b], cl)) continue;
        const d = closestDist(mvs[a], mvs[b], c);
        if (d >= cl) continue;
        const before = pathCost(a, mvs, c, cl) + pathCost(b, mvs, c, cl);
        let t = pos[a]; pos[a] = pos[b]; pos[b] = t;
        refresh(a); refresh(b);
        const after = pathCost(a, mvs, c, cl) + pathCost(b, mvs, c, cl);
        if (after + 1e-9 < before) improved = true;
        else { t = pos[a]; pos[a] = pos[b]; pos[b] = t; refresh(a); refresh(b); }
      }
    }
    if (!improved) break;
  }
}

// ---------------------------------------------------------------- 楽器（src/instruments.rs）
const INSTRUMENTS = [
  ['trumpet', 'トランペット'], ['mellophone', 'メロフォン'], ['marching_horn', 'マーチングホルン'], ['horn', 'ホルン'],
  ['trombone', 'トロンボーン'], ['euphonium', 'ユーフォニアム'], ['marching_euphonium', 'マーチングユーフォニアム'],
  ['tuba', 'チューバ'], ['marching_tuba', 'マーチングチューバ'], ['sousaphone', 'スーザフォン'],
  ['piccolo', 'ピッコロ'], ['flute', 'フルート'], ['oboe', 'オーボエ'], ['bassoon', 'ファゴット'],
  ['eb_clarinet', 'E♭クラリネット'], ['clarinet', 'クラリネット'], ['alto_clarinet', 'アルトクラリネット'], ['bass_clarinet', 'バスクラリネット'],
  ['soprano_sax', 'ソプラノサックス'], ['alto_sax', 'アルトサックス'], ['tenor_sax', 'テナーサックス'], ['baritone_sax', 'バリトンサックス'],
  ['snare', 'スネアドラム'], ['tenors', 'テナードラム'], ['bass_drum', 'バスドラム（メンバー順に小→大）'],
  ['bass1', 'バスドラム1（最小）'], ['bass2', 'バスドラム2'], ['bass3', 'バスドラム3'], ['bass4', 'バスドラム4'], ['bass5', 'バスドラム5（最大）'],
  ['cymbals_mid', 'シンバル（ミドルポジション）'], ['cymbals_high', 'シンバル（ハイポジション）'],
  ['glockenspiel', 'グロッケン'], ['xylophone', 'シロフォン'], ['flag', 'カラーガード（フラッグ）'], ['none', '楽器なし'],
];
function instrumentIsId(s) { return INSTRUMENTS.some((x) => x[0] === s); }
const ID_INSTR = {
  tp: 'trumpet', tpt: 'trumpet', mel: 'mellophone', mello: 'mellophone', hn: 'horn', hr: 'horn', tb: 'trombone', tbn: 'trombone',
  eu: 'euphonium', euph: 'euphonium', bar: 'euphonium', tu: 'tuba', tuba: 'tuba', sou: 'sousaphone', sz: 'sousaphone',
  fl: 'flute', pic: 'piccolo', ob: 'oboe', fg: 'bassoon', bsn: 'bassoon', cl: 'clarinet', bcl: 'bass_clarinet',
  sx: 'alto_sax', as: 'alto_sax', ts: 'tenor_sax', bs: 'baritone_sax', sn: 'snare', sd: 'snare', td: 'tenors', qd: 'tenors',
  bd: 'bass_drum', cy: 'cymbals_mid', cym: 'cymbals_mid', gl: 'glockenspiel', glk: 'glockenspiel', xy: 'xylophone', xyl: 'xylophone',
  cg: 'flag', gd: 'flag', pc: 'snare', perc: 'snare', ww: 'clarinet',
};
function detectInstrument(label, id) {
  const l = label.toLowerCase();
  const has = (ws) => ws.some((w) => l.includes(w));
  const sax = has(['サックス', 'サクソフォン', 'sax']);
  if (has(['ガード', 'guard', 'フラッグ', 'flag'])) return 'flag';
  if (has(['バスドラ', 'bass drum', 'bassdrum'])) {
    for (const [d, idd] of [['1', 'bass1'], ['2', 'bass2'], ['3', 'bass3'], ['4', 'bass4'], ['5', 'bass5']]) if (l.endsWith(d)) return idd;
    return 'bass_drum';
  }
  if (has(['テナードラム', 'クイント', 'クワッド', 'quad', 'quint', 'tenor drum']) || (has(['テナー', 'tenor']) && !sax)) return 'tenors';
  if (has(['スネア', 'snare'])) return 'snare';
  if (has(['シンバル', 'cymbal'])) return has(['ハイ', 'high']) ? 'cymbals_high' : 'cymbals_mid';
  if (has(['グロッケン', 'ベルリラ', 'glock', 'lyre', '鉄琴'])) return 'glockenspiel';
  if (has(['シロフォン', '木琴', 'xylo', 'マリンバ', 'marimba'])) return 'xylophone';
  if (has(['スーザ', 'sousa'])) return 'sousaphone';
  if (has(['マーチングチューバ', 'marching tuba', '低音'])) return 'marching_tuba';
  if (has(['チューバ', 'テューバ', 'tuba'])) return 'tuba';
  if (has(['マーチングユーフォ', 'マーチングバリトン', 'marching euph', 'marching baritone'])) return 'marching_euphonium';
  if (has(['ユーフォ', 'euph']) || (has(['バリトン', 'baritone']) && !sax)) return 'euphonium';
  if (has(['マーチングホルン', 'marching horn'])) return 'marching_horn';
  if (has(['メロフォン', 'mello'])) return 'mellophone';
  if (has(['ホルン', 'horn'])) return 'horn';
  if (has(['トロンボーン', 'trombone'])) return 'trombone';
  if (has(['トランペット', 'コルネット', 'フリューゲル', 'trumpet', 'cornet', 'flugel'])) return 'trumpet';
  if (has(['ピッコロ', 'piccolo'])) return 'piccolo';
  if (has(['フルート', 'flute'])) return 'flute';
  if (has(['オーボエ', 'oboe'])) return 'oboe';
  if (has(['ファゴット', 'バスーン', 'bassoon', 'fagott'])) return 'bassoon';
  if (sax) {
    if (has(['ソプラノ', 'soprano'])) return 'soprano_sax';
    if (has(['テナー', 'tenor'])) return 'tenor_sax';
    if (has(['バリトン', 'バリサク', 'baritone', 'bari'])) return 'baritone_sax';
    return 'alto_sax';
  }
  if (has(['クラ', 'clarinet'])) {
    if (has(['エスクラ', 'esクラ', 'e♭', 'eb', 'es '])) return 'eb_clarinet';
    if (has(['バスクラ', 'bass clar'])) return 'bass_clarinet';
    if (has(['アルトクラ', 'alto clar'])) return 'alto_clarinet';
    return 'clarinet';
  }
  if (has(['打楽器', 'パーカッション', 'バッテリー', 'ドラム', 'perc', 'drum', 'battery'])) return 'snare';
  if (has(['木管', 'woodwind'])) return 'clarinet';
  if (has(['金管', 'brass'])) return 'trumpet';
  const k = id.toLowerCase();
  return Object.prototype.hasOwnProperty.call(ID_INSTR, k) ? ID_INSTR[k] : 'none';
}

// 表示名: 本セットはその名前。サブセットは名前があればそれ、なければ 親の名前 + A, B, C…（26個を超えたら AA, AB…）
function setDisplayNames(sets) {
  const letters = (n) => { let v = ''; for (;;) { v = String.fromCharCode(65 + (n % 26)) + v; if (n < 26) break; n = Math.floor(n / 26) - 1; } return v; };
  const out = []; let parent = '', idx = 0;
  for (const s of sets) {
    if (s.sub) { out.push(s.name === '' ? parent + letters(idx) : s.name); idx++; }
    else { parent = s.name; idx = 0; out.push(s.name); }
  }
  return out;
}

// ---- 組み立ての使い回し（差分コンパイル）----
// 1セットの結果は「そのセットの AST」と「直前のセットの結果」だけで決まる。だから、同じ入力なら前回の結果をそのまま返せる。
// 一部の文だけ変えて再計算する（ドラッグ・自動修正の候補・人の追加の試行）ときは、変えたセットだけが組み立て直しになり、
// そのあとのセットも「直前の結果が前回と同じ」なら使い回される（値が同じかどうかを比べるので、結果は毎回まったく同じ）。
const BUILD_MEMO = new Map();      // gid → Map(セットASTのキー文字列 → [{prev, name, first, res, gen}])
const GKEY_IDS = new Map();
const AST_KEY = new WeakMap();
const MEMO = { gen: 0, cells: 0, limit: 240000, hits: 0, miss: 0, evals: 0 };
function setKeyOf(sa) {
  let k = AST_KEY.get(sa);
  if (k === undefined) { k = JSON.stringify(sa); AST_KEY.set(sa, k); }
  return k;
}
function gidOf(a) {
  const g = JSON.stringify([a.field, a.stride, a.clearance, a.tempo, a.sections.map((x) => [x.id, x.n, x.pos.line, x.pos.col])]);
  let id = GKEY_IDS.get(g);
  if (id === undefined) { id = GKEY_IDS.size + 1; GKEY_IDS.set(g, id); }
  return id;
}
function eqPos(p, q) {
  if (p === q) return true;
  if (p.length !== q.length) return false;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = q[i]; if (a !== b && (a[0] !== b[0] || a[1] !== b[1])) return false; }
  return true;
}
function eqArr(p, q) {
  if (p === q) return true;
  for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return false;
  return true;
}
/** 次のセットの組み立てに影響する、直前のセットの中身が同じか */
function sameIn(p, q) {
  if (p === q) return true;
  if (p === null || q === null) return false;
  return p.tempo === q.tempo && p.start === q.start && p.counts === q.counts && p.hold === q.hold &&
    eqArr(p.face, q.face) && eqArr(p.pose, q.pose) && eqArr(p.carry, q.carry) && eqPos(p.pos, q.pos);
}
function buildSetMemo(bc, gid, k, prevSet) {
  const sa = bc.a.sets[k], key = setKeyOf(sa), name = bc.setNames[k], first = k === 0;
  let m = BUILD_MEMO.get(gid);
  if (m === undefined) { m = new Map(); BUILD_MEMO.set(gid, m); }
  let list = m.get(key);
  if (list !== undefined) {
    for (const e of list) {
      if (e.name === name && e.first === first && sameIn(e.prev, prevSet)) { e.gen = MEMO.gen; MEMO.hits++; return e.res; }
    }
  } else { list = []; m.set(key, list); }
  MEMO.miss++;
  const res = buildSetBody(bc, k, prevSet);
  list.push({ prev: prevSet, name, first, res, gen: MEMO.gen });
  MEMO.cells += bc.n;
  return res;
}
function memoPrune() {
  if (MEMO.cells <= MEMO.limit) return;
  const gens = [];
  for (const m of BUILD_MEMO.values()) for (const list of m.values()) for (const e of list) gens.push(e.gen);
  gens.sort((x, y) => x - y);
  const cut = gens[Math.floor(gens.length / 2)];
  let cells = 0;
  for (const [gid, m] of BUILD_MEMO) {
    for (const [key, list] of m) {
      const keep = list.filter((e) => e.gen > cut);
      cells += keep.length * (keep.length ? keep[0].res.set.pos.length : 0);
      if (keep.length) m.set(key, keep); else m.delete(key);
    }
    if (m.size === 0) BUILD_MEMO.delete(gid);
  }
  MEMO.cells = cells;
}
function memoClear() { BUILD_MEMO.clear(); MEMO.cells = 0; }

/** 1セットぶんの組み立て。入力は AST のセットと直前のセットの結果だけ（なので結果を使い回せる）。 */
function buildSetBody(bc, k, prevSet) {
  const { a, field, ev, pt, performers, secs, ids, n, setNames, fb } = bc;
    const sa = a.sets[k];
    if (sa.sub && k === 0) throw at_(sa.pos.line, sa.pos.col, '最初のセットはサブセットにできません（前の本セットがありません）');
    const prev = prevSet ? prevSet.pos : null;
    let curTempo = prevSet ? prevSet.tempo : a.tempo;
    const start = prevSet ? prevSet.start + (prevSet.counts + prevSet.hold) : 0.0;
    const recs = [];
    const setHandles = [], setMembers = [];
    for (const st of sa.stmts) {
      const group = resolveGroup(st.group, performers, secs, ids);
      let tw = 0.0, te = sa.counts;
      let tb = 0.0;
      if (st.bend !== null) {
        const v = ev(st.bend);
        if (Math.abs(v) >= 180.0) throw at_(st.pos.line, st.pos.col, 'bend は -179〜179 度にしてください');
        if (k === 0 && v !== 0.0) throw at_(st.pos.line, st.pos.col, '最初のセットでは bend は使えません');
        tb = v;
      }
      if (st.wait !== null || st.within !== null) {
        if (k === 0) throw at_(st.pos.line, st.pos.col, '最初のセットでは wait / in は使えません');
        const w = st.wait !== null ? ev(st.wait) : 0.0;
        const d = st.within !== null ? ev(st.within) : sa.counts - w;
        if (w < 0.0 || d <= 0.0 || w + d > sa.counts + 1e-9) {
          throw at_(st.pos.line, st.pos.col, `wait ${fdisp(w)} + in ${fdisp(d)} がセットの counts（${fdisp(sa.counts)}）に収まりません`);
        }
        tw = w;
        te = w + d;
      }
      const g = group.length;
      const sh = st.shape;
      const isSame = sh.k === 'same';
      const h = (r, p) => [r, p[0], p[1]];
      let handles;
      switch (sh.k) {
        case 'line': { const a1 = pt(sh.a); const b1 = pt(sh.b); handles = [h('a', a1), h('b', b1)]; break; }
        case 'arc': {
          const c = pt(sh.c); const r = ev(sh.r);
          const atd = (deg) => [c[0] + r * Math.cos(toRad(deg)), c[1] + r * Math.sin(toRad(deg))];
          const p1 = atd(ev(sh.a1)); const p2 = atd(ev(sh.a2));
          handles = [h('c', c), h('a1', p1), h('a2', p2)];
          break;
        }
        case 'circle': {
          const c = pt(sh.c); const r = ev(sh.r);
          const s0 = sh.start !== null ? ev(sh.start) : 270.0;
          handles = [h('c', c), h('r', [c[0] + r * Math.cos(toRad(s0)), c[1] + r * Math.sin(toRad(s0))])];
          break;
        }
        case 'block': handles = [h('c', pt(sh.c))]; break;
        case 'spiral': {
          const c = pt(sh.c), r0 = ev(sh.r0), r1 = ev(sh.r1), turns = ev(sh.turns);
          const s0 = sh.start !== null ? ev(sh.start) : 270.0;
          const atd = (r, deg) => [c[0] + r * Math.cos(toRad(deg)), c[1] + r * Math.sin(toRad(deg))];
          handles = [h('c', c), h('r0', atd(r0, s0)), h('r', atd(r1, s0 + 360.0 * turns))];
          break;
        }
        case 'oval': {
          const c = pt(sh.c), rx = ev(sh.rx), ry = ev(sh.ry);
          handles = [h('c', c), h('rx', [c[0] + rx, c[1]]), h('ry', [c[0], c[1] + ry])];
          break;
        }
        case 'curve': case 'poly': case 'follow': case 'bezier': case 'polygon': case 'fill': {
          handles = [];
          sh.pts.forEach((p, i) => { const x = ev(p[0]); handles.push([`p${i}`, x, ev(p[1])]); });
          break;
        }
        case 'at': handles = [h('p', pt(sh.p))]; break;
        default: handles = [];
      }
      setHandles.push(handles);
      setMembers.push(group.slice());

      // 空き: 席数 = 人数 + 空きの数。席の並びは変えず、空けた席だけ取り除く
      const skips = st.skip;
      if (skips.length) {
        if (['at', 'same', 'follow', 'attr'].includes(sh.k)) throw at_(st.pos.line, st.pos.col, 'skip（空き）は line / arc / circle / block / curve / poly / bezier / spiral / fill / polygon / oval の隊形で使えます');
        const total = g + skips.length;
        const bad = skips.find((x) => x > total);
        if (bad !== undefined) throw at_(st.pos.line, st.pos.col, `skip（空き）の席 ${bad} が席数（${g}人 + 空き${skips.length} = ${total}）を超えています`);
      }
      const gt = g + skips.length;
      let spots;
      switch (sh.k) {
        case 'line': { const p1 = pt(sh.a); const p2 = pt(sh.b); spots = gLine(p1, p2, gt); break; }
        case 'arc': { const c = pt(sh.c); const r = ev(sh.r); const a1 = ev(sh.a1); const a2 = ev(sh.a2); spots = gArc(c, r, a1, a2, gt); break; }
        case 'circle': {
          const s0 = sh.start !== null ? ev(sh.start) : 270.0;
          const c = pt(sh.c); const r = ev(sh.r);
          spots = gCircle(c, r, s0, gt);
          break;
        }
        case 'block': {
          const cols = ev(sh.cols);
          if (cols < 1.0) throw at_(st.pos.line, st.pos.col, 'cols は1以上にしてください');
          const def = fb ? 2.0 : 1.5;
          const sp = sh.spacing !== null ? ev(sh.spacing) : def;
          const rsp = sh.rowsp !== null ? ev(sh.rowsp) : sp;
          spots = gBlock(pt(sh.c), rround(cols), sp, rsp, gt);
          break;
        }
        case 'curve': spots = gCurve(sh.pts.map(pt), gt); break;
        case 'poly': spots = gResample(sh.pts.map(pt), gt); break;
        case 'bezier': {
          const v = sh.pts.map(pt);
          spots = gBezier(v, gt);
          if (spots === null) throw at_(st.pos.line, st.pos.col, `bezier の点は 3n+1 個（始点・制御2・終点…）で書いてください（今は ${v.length} 個）`);
          break;
        }
        case 'polygon': {
          const v = sh.pts.map(pt);
          if (v.length < 3) throw at_(st.pos.line, st.pos.col, 'polygon は3点以上で書いてください');
          spots = gResampleClosed(v, gt);
          break;
        }
        case 'fill': {
          const r = gFill(sh.pts.map(pt), sh.spacing !== null ? ev(sh.spacing) : null, gt);
          if (typeof r === 'string') throw at_(st.pos.line, st.pos.col, r);
          spots = r;
          break;
        }
        case 'spiral': spots = gSpiral(pt(sh.c), ev(sh.r0), ev(sh.r1), ev(sh.turns), sh.start !== null ? ev(sh.start) : 270.0, gt); break;
        case 'oval': spots = gOval(pt(sh.c), ev(sh.rx), ev(sh.ry), sh.start !== null ? ev(sh.start) : 270.0, gt); break;
        case 'at':
          if (g !== 1) throw at_(st.pos.line, st.pos.col, `at は1人用です（${g}人指定されています）`);
          spots = [pt(sh.p)];
          break;
        case 'same':
          if (prev === null) throw at_(st.pos.line, st.pos.col, '最初のセットでは same は使えません');
          spots = group.map((i) => prev[i]);
          break;
        case 'attr': spots = []; break;
        default: spots = sh.pts.map(pt); // follow
      }
      for (const x of st.xf) {
        if (x.k === 'rotate') {
          const c = x.about !== null ? pt(x.about) : centroid(spots);
          spots = rotated(spots, ev(x.a), c);
        } else if (x.k === 'shift') {
          const d = pt(x.d);
          spots = spots.map((p) => [p[0] + d[0], p[1] + d[1]]);
        } else {
          const s = ev(x.s);
          const c = centroid(spots);
          spots = spots.map((p) => [c[0] + (p[0] - c[0]) * s, c[1] + (p[1] - c[1]) * s]);
        }
      }
      if (spots.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) {
        throw at_(st.pos.line, st.pos.col, '座標が計算できません（0で割っていませんか）');
      }
      const cenFull = skips.length ? centroid(spots) : null;
      const keep = [];
      for (let i = 0; i < spots.length; i++) if (!skips.includes(i + 1)) keep.push(i);
      if (skips.length) spots = keep.map((i) => spots[i]);
      let routes = null;
      if (sh.k === 'follow') {
        if (prev === null) throw at_(st.pos.line, st.pos.col, '最初のセットでは follow は使えません');
        const r = spots.slice();
        const sp = sh.spacing !== null ? ev(sh.spacing) : (fb ? 2.0 : 1.2);
        let order;
        if (st.assign === 'keep') {
          order = [];
          for (let i = 0; i < g; i++) order.push(i);
        } else {
          const left = [];
          for (let i = 0; i < g; i++) left.push(i);
          order = [];
          let cur = r[0];
          while (left.length) {
            let j = 0;
            let bd = dist(prev[group[left[0]]], cur);
            for (let x = 1; x < left.length; x++) {
              const dx = dist(prev[group[left[x]]], cur);
              if (dx < bd) { bd = dx; j = x; }
            }
            const gi = left.splice(j, 1)[0];
            cur = prev[group[gi]];
            order.push(gi);
          }
        }
        const leadTrail = [prev[group[order[0]]]].concat(r);
        const lLead = polyLen(leadTrail);
        const fin = new Array(g);
        const rts = new Array(g);
        for (let j = 0; j < order.length; j++) {
          const gi = order[j];
          let trail = [];
          for (let q = j; q >= 0; q--) trail.push(prev[group[order[q]]]);
          const chain = polyLen(trail);
          trail = trail.concat(r);
          const path = polyCut(trail, chain + Math.max(lLead - j * sp, 0.0));
          fin[gi] = path[path.length - 1];
          rts[gi] = path;
        }
        spots = fin;
        routes = rts;
      }
      const mode = st.assign !== null ? st.assign : (isSame ? 'keep' : 'auto');
      const isAttr = sh.k === 'attr';
      const auto = prev !== null && mode === 'auto' && routes === null && !isAttr;
      let order;
      if (isAttr) {
        order = [];
      } else if (prev !== null && auto) {
        order = gAssign(group.map((i) => prev[i]), spots);
      } else {
        order = [];
        for (let i = 0; i < g; i++) order.push(i);
      }
      const assigned = [];
      if (!isAttr) for (let gi = 0; gi < g; gi++) assigned.push(spots[order[gi]]);
      const cen = isAttr ? [0, 0] : (skips.length ? cenFull : centroid(spots));
      let face;
      if (st.face === null) {
        face = st.step === 'slide' ? { t: 'angle', v: -90.0 } : { t: 'auto' };
      } else if (st.face.k === 'named') {
        switch (st.face.n) {
          case 'front': face = { t: 'angle', v: -90.0 }; break;
          case 'back': face = { t: 'angle', v: 90.0 }; break;
          case 'kami': face = { t: 'angle', v: 0.0 }; break;
          case 'shimo': face = { t: 'angle', v: 180.0 }; break;
          case 'center': face = { t: 'center', v: cen }; break;
          case 'out': face = { t: 'out', v: cen }; break;
          default: face = { t: 'auto' };
        }
      } else if (st.face.k === 'toward') {
        face = { t: 'toward', v: pt(st.face.p) };
      } else {
        face = { t: 'angle', v: -90.0 + ev(st.face.e) };
      }
      recs.push({ group, spots, auto, assigned, order, keep: skips.length ? keep : spots.map((_, i) => i), w: tw, e: te, bend: tb, face, routes, step: st.step, action: st.action, pose: st.pose, carry: st.carry, attr: isAttr, faceGiven: st.face !== null });
    }
    const owner = new Array(n).fill(null);
    recs.forEach((r, si) => { if (!r.attr) r.group.forEach((i, gi) => { owner[i] = [si, gi]; }); });
    const wait = new Array(n).fill(0.0);
    const end = new Array(n).fill(sa.counts);
    const bend = new Array(n).fill(0.0);
    const route = new Array(n).fill(null);
    const step = new Array(n).fill(null);
    const action = new Array(n).fill(null);
    const pose = new Array(n).fill(null);
    const carry = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      if (owner[i]) {
        const [si, gi] = owner[i];
        wait[i] = recs[si].w;
        end[i] = recs[si].e;
        bend[i] = recs[si].bend;
        route[i] = recs[si].routes ? recs[si].routes[gi] : null;
        step[i] = recs[si].step;
        action[i] = recs[si].action;
        pose[i] = recs[si].pose;
        carry[i] = recs[si].carry;
      }
    }
    const compose = () => {
      const o = new Array(n);
      for (let i = 0; i < n; i++) o[i] = owner[i] ? recs[owner[i][0]].assigned[owner[i][1]] : null;
      return o;
    };
    let pos0 = compose();
    let pos;
    if (prev !== null) {
      pos = pos0.map((p, i) => (p !== null ? p : prev[i]));
    } else {
      const missing = [];
      pos0.forEach((p, i) => { if (p === null) missing.push(performers[i].id); });
      if (missing.length) throw at_(sa.pos.line, sa.pos.col, `最初のセットで位置が決まっていないメンバーがいます: ${missing.join(', ')}`);
      pos = pos0;
    }
    if (prev !== null) {
      const pv = prev;
      const cl = a.clearance !== null ? a.clearance : (fb ? 1.0 : 0.6);
      for (let it = 0; it < 3; it++) {
        let changed = false;
        for (let si = 0; si < recs.length; si++) {
          if (!recs[si].auto) continue;
          const r = recs[si];
          const inGroup = new Set(r.group);
          const others = [];
          for (let i = 0; i < n; i++) {
            if (inGroup.has(i)) continue;
            others.push({ a: pv[i], b: pos[i], w: wait[i], e: end[i], bend: bend[i], route: route[i] });
          }
          const from = r.group.map((i) => pv[i]);
          const ord = assignAvoiding(from, r.spots, r.w, r.e, r.bend, others, sa.counts, cl);
          const assigned = [];
          for (let gi = 0; gi < r.group.length; gi++) assigned.push(r.spots[ord[gi]]);
          for (let gi = 0; gi < assigned.length; gi++) if (dist(assigned[gi], r.assigned[gi]) > 1e-9) { changed = true; break; }
          recs[si].assigned = assigned;
          recs[si].order = ord;
          const comp = compose();
          for (let i = 0; i < n; i++) if (comp[i] !== null) pos[i] = comp[i];
        }
        if (!changed) break;
      }
      const tm = { wait, end, bend, route };
      recs.forEach((r, si) => {
        if (r.auto) {
          const owned = r.group.filter((i) => owner[i] !== null && owner[i][0] === si);
          untangle(owned, pv, pos, tm, sa.counts, cl);
        }
      });
    }
    const counts = k === 0 ? 0.0 : sa.counts;
    if (k > 0 && counts === 0.0 && prev !== null) {
      for (let i = 0; i < n; i++) {
        if (dist(prev[i], pos[i]) > 1e-6) { throw at_(sa.pos.line, sa.pos.col, `セット${setNames[k]} は counts が0なのに移動があります`); }
      }
    }
    const angf = (v) => (Math.hypot(v[0], v[1]) < 1e-9 ? -90.0 : toDeg(Math.atan2(v[1], v[0])));
    let faceArr = [];
    for (let i = 0; i < n; i++) {
      if (owner[i] === null) { faceArr.push(null); continue; }
      const p = pos[i];
      const f = recs[owner[i][0]].face;
      switch (f.t) {
        case 'auto': faceArr.push(null); break;
        case 'angle': faceArr.push(f.v); break;
        case 'toward': case 'center': faceArr.push(angf([f.v[0] - p[0], f.v[1] - p[1]])); break;
        default: faceArr.push(angf([p[0] - f.v[0], p[1] - f.v[1]]));
      }
    }
    const lastSet = prevSet;
    const touched = owner.map((o) => o !== null);
    // 位置を変えない指定: 後に書いたものが優先（その人の位置を決めた文より後なら上書き）
    recs.forEach((r, si) => {
      if (!r.attr) return;
      const cen = centroid(r.group.map((i) => pos[i]));
      for (const i of r.group) {
        if (owner[i] !== null && owner[i][0] > si) continue;
        if (!touched[i]) {
          if (lastSet) { faceArr[i] = lastSet.face[i]; pose[i] = lastSet.pose[i]; carry[i] = lastSet.carry[i]; }
          touched[i] = true;
        }
        if (r.faceGiven) {
          const f = r.face;
          const p = pos[i];
          switch (f.t) {
            case 'auto': faceArr[i] = null; break;
            case 'angle': faceArr[i] = f.v; break;
            case 'toward': faceArr[i] = angf([f.v[0] - p[0], f.v[1] - p[1]]); break;
            case 'center': faceArr[i] = angf([cen[0] - p[0], cen[1] - p[1]]); break;
            default: faceArr[i] = angf([p[0] - cen[0], p[1] - cen[1]]);
          }
        }
        if (r.pose !== null) pose[i] = r.pose;
        if (r.carry !== null) carry[i] = r.carry;
        if (r.step !== null) step[i] = r.step;
        if (r.action !== null) action[i] = r.action;
      }
    });
    // このセットで触れなかった人は、向きと姿勢を前のセットから引き継ぐ
    for (let i = 0; i < n; i++) {
      if (!touched[i] && lastSet) { faceArr[i] = lastSet.face[i]; pose[i] = lastSet.pose[i]; carry[i] = lastSet.carry[i]; }
    }
    // エディタ用: 文ごとに、各メンバーがその文の隊形の何番目の席（1始まり。空きを含む）にいるか
    const slots = recs.map((r, si) => {
      if (r.attr) return [];
      return r.group.map((i, gi) => {
        let j = r.order[gi];
        if (owner[i] !== null && owner[i][0] === si && owner[i][1] === gi) {
          const q = r.spots.findIndex((p) => dist(p, pos[i]) < 1e-9);
          if (q >= 0) j = q;
        }
        return r.keep[j] + 1;
      });
    });
    curTempo = sa.tempo !== null ? sa.tempo : curTempo;
    const setObj = {
      name: setNames[k], sub: sa.sub, counts, hold: sa.hold, start, pos, wait, end, bend, face: faceArr, route, step, action, pose, carry,
      tempo: curTempo, mark: sa.mark, line: sa.pos.line, slots,
    };
    return { set: setObj, handles: setHandles, members: setMembers, owner: owner.map((o) => (o ? o[0] : -1)) };
}

// ============================================================ floor（床の印）: 既定・既定値埋め・JSON
const FLOOR_ALIAS = {
  frame: 'frame', '枠': 'frame', 'フロア枠': 'frame', square: 'square', '正方形': 'square', rect: 'rect', '四角': 'rect', '長方形': 'rect',
  cross: 'cross', '十字': 'cross', 'センター十字': 'cross', points: 'points', 'ポイント': 'points', 'ポイント格子': 'points',
  grid: 'grid', '格子': 'grid', line: 'line', '線': 'line', circle: 'circle', '円': 'circle', point: 'point', '点': 'point',
  text: 'text', '文字': 'text', hatch: 'hatch', '斜線': 'hatch', venue: 'venue', '会場': 'venue',
};
function newMark(kind) {
  return { kind, name: null, color: null, width: null, style: null, label: null, hidden: false, locked: false, outside: null, at: null, a: null, b: null, w: null, d: null, r: null, step: null, size: null, gap: null, text: null, note: [], tail: null };
}
function floorArea(f) {
  switch (f.kind) {
    case 'football': return [-96.0, 96.0, 0.0, BSL];
    case 'floor': return [-f.w / 2.0, f.w / 2.0, 0.0, f.d];
    case 'gym': return [-f.w / 2.0, f.w / 2.0, -f.d / 2.0, f.d / 2.0];
    default: return [-f.w / 2.0, f.w / 2.0, 0.0, f.d];
  }
}
function floorRoom(f) {
  const a = floorArea(f);
  if (f.kind === 'gym') return [a[0] - GYM_MARGIN, a[1] + GYM_MARGIN, a[2] - GYM_MARGIN, a[3] + GYM_MARGIN];
  if (f.kind === 'stage') return [a[0] - f.wing, a[1] + f.wing, a[2], a[3]];
  return a;
}
function defaultMarks(f) {
  const mk = (kind, o) => Object.assign(newMark(kind), o || {});
  const grid1 = () => mk('grid', { hidden: true, step: 1.0 });
  switch (f.kind) {
    case 'gym': {
      const v = [mk('frame')];
      if (f.w >= 22.0 && f.d >= 22.0) v.push(mk('rect', { w: 20.0, d: 20.0 }));
      v.push(mk('cross'), mk('points'), mk('grid'), grid1());
      return v;
    }
    case 'floor': return [mk('frame'), mk('line', { a: [0.0, 0.0], b: [0.0, f.d], width: 0.05 }), mk('points'), mk('grid'), grid1()];
    case 'stage': return [mk('venue'), mk('points'), mk('grid'), grid1()];
    default: return [mk('venue'), mk('points'), mk('grid')];
  }
}
function resolveMark(m, f) {
  const a = floorArea(f);
  const c = [(a[0] + a[1]) / 2.0, (a[2] + a[3]) / 2.0];
  const fb = isFootball(f), unit = fb ? 8.0 : 5.0, kind = m.kind;
  const stride = kind === 'grid' && m.step === null;
  let step;
  if (kind === 'grid') step = m.step === null ? f.stride_m / f.unit_m : m.step;
  else if (kind === 'points') step = m.step === null ? unit : m.step;
  else step = m.step === null ? 0.0 : m.step;
  const dw = kind === 'points' || kind === 'point' ? 0.075 : kind === 'grid' ? 0.02 : kind === 'hatch' ? 0.04 : 0.09;
  return {
    kind, name: m.name, color: m.color !== null ? m.color : (kind === 'hatch' ? '#ffd23f' : '#ffffff'), width: m.width !== null ? m.width : dw,
    style: m.style !== null ? m.style : 'solid', label: m.label !== null ? m.label : kind === 'points', visible: !m.hidden, locked: m.locked,
    outside: m.outside !== null ? m.outside : (kind === 'grid' || kind === 'points'),
    at: m.at !== null ? m.at : c, a: m.a !== null ? m.a : [0.0, 0.0], b: m.b !== null ? m.b : [0.0, 0.0],
    w: m.w !== null ? m.w : 0.0, d: m.d !== null ? m.d : 0.0, r: m.r !== null ? m.r : 0.0, step, stride,
    size: m.size !== null ? m.size : (fb ? 1.8 : 1.0), gap: m.gap !== null ? m.gap : (fb ? 1.0 : 0.6), text: m.text !== null ? m.text : '',
  };
}
function resolveMarks(fl, f) {
  return (fl ? fl.marks : defaultMarks(f)).map((m) => resolveMark(m, f));
}
function markData(m) {
  const p2 = (p) => [N(p[0]), N(p[1])];
  const o = { kind: m.kind, name: m.name, color: m.color, width: N(m.width), style: m.style, label: m.label, visible: m.visible, locked: m.locked, outside: m.outside };
  switch (m.kind) {
    case 'rect': o.at = p2(m.at); o.w = N(m.w); o.d = N(m.d); break;
    case 'cross': case 'point': o.at = p2(m.at); break;
    case 'points': o.step = N(m.step); break;
    case 'grid': o.step = N(m.step); o.stride = m.stride; break;
    case 'line': o.a = p2(m.a); o.b = p2(m.b); break;
    case 'circle': o.at = p2(m.at); o.r = N(m.r); break;
    case 'text': o.at = p2(m.at); o.text = m.text; o.size = N(m.size); break;
    case 'hatch': o.a = p2(m.a); o.b = p2(m.b); o.gap = N(m.gap); break;
    default: break;
  }
  return o;
}
function fieldTail(f) {
  const r4 = (r) => ({ x0: N(r[0]), x1: N(r[1]), y0: N(r[2]), y1: N(r[3]) });
  return { area: r4(floorArea(f)), room: r4(floorRoom(f)), custom: f.custom, marks: f.marks.map(markData) };
}
function floorModel(fl) {
  if (!fl) return null;
  const nn = (v) => (v === null ? null : Number(fmtNum(v)));
  const np = (p) => (p === null ? null : [Number(fmtNum(p[0])), Number(fmtNum(p[1]))]);
  return {
    size: fl.size ? [Number(fmtNum(fl.size[0])), Number(fmtNum(fl.size[1]))] : null,
    marks: fl.marks.map((m) => ({
      kind: m.kind, name: m.name, color: m.color, width: nn(m.width), style: m.style, label: m.label, hidden: m.hidden, locked: m.locked, outside: m.outside,
      at: np(m.at), a: np(m.a), b: np(m.b), w: nn(m.w), d: nn(m.d), r: nn(m.r), step: nn(m.step), size: nn(m.size), gap: nn(m.gap), text: m.text,
      note: m.note.slice(), tail: m.tail,
    })),
  };
}

function build(a, noParts) {
  const field = mkField(a.field);
  const fl_ = a.floor || null;
  if (fl_ && fl_.size && !isFootball(field)) { field.w = fl_.size[0]; field.d = fl_.size[1]; }
  if (!isFootball(field) && a.stride !== null) field.stride_m = a.stride / 100.0;
  field.marks = resolveMarks(fl_, field);
  field.custom = fl_ !== null;
  const ev = (e) => evalE(field, e);
  const pt = (p) => evalPt(field, p);
  const sections = [];
  const performers = [];
  const secs = new Map();
  const ids = new Map();
  a.sections.forEach((s, si) => {
    if (secs.has(s.id)) throw at_(s.pos.line, s.pos.col, `セクション「${s.id}」が重複しています`);
    secs.set(s.id, si);
    sections.push({ id: s.id, label: s.label, color: s.color !== null ? s.color : PALETTE[si % PALETTE.length], color_given: s.color !== null, instrument: s.instrument !== null ? s.instrument : detectInstrument(s.label, s.id) });
    for (let k = 1; k <= s.n; k++) {
      const id = `${s.id}${k}`;
      if (ids.has(id)) throw at_(s.pos.line, s.pos.col, `メンバー名「${id}」が重複します（セクション名を変えてください）`);
      ids.set(id, performers.length);
      performers.push({ id, section: si });
    }
  });
  if (performers.length === 0) throw at_(0, 0, 'section がありません');
  if (a.sets.length === 0) throw at_(0, 0, 'set がありません');

  const n = performers.length;
  const setNames = setDisplayNames(a.sets);
  const sets = [];
  const allHandles = [], allMembers = [], allOwner = [];
  const fb = isFootball(field);
  const bc = { a, field, ev, pt, performers, secs, ids, n, setNames, fb };
  const gid = gidOf(a);
  MEMO.gen++;
  for (let k = 0; k < a.sets.length; k++) {
    const r = buildSetMemo(bc, gid, k, sets.length ? sets[sets.length - 1] : null);
    sets.push(r.set);
    allHandles.push(r.handles);
    allMembers.push(r.members);
    allOwner.push(r.owner);
  }
  memoPrune();
  // ---- 楽譜パート ----
  const parts = [], partWarnings = [];
  for (const pa of noParts ? [] : a.parts) {
    const members = resolveGroup(pa.group, performers, secs, ids);
    const b = pa.body;
    let pstart = 0.0;
    if (b.start !== null) {
      if (b.start.k === 'count') pstart = b.start.v;
      else {
        const f = sets.find((x) => x.name === b.start.v);
        if (!f) throw at_(b.startPos[0], b.startPos[1], `start set「${b.start.v}」というセットがありません`);
        pstart = f.start;
      }
    }
    const pi = parts.length;
    for (const is of b.issues) {
      partWarnings.push({ part: pi, msg: `パート「${pa.name}」の${is.bar}小節目が拍子と合いません（${numS(is.got)}/${numS(is.want)}拍）`, at: pstart + is.at });
    }
    parts.push({
      name: pa.name, members, meter: b.meter || [4, 4], start: pstart, end: pstart + b.len,
      notes: b.notes.map((x) => ({ t: pstart + x.t, dur: x.dur, hand: x.hand, accent: x.accent, kind: x.kind, pad: x.pad, vel: x.vel })),
      bars: b.bars.map((x) => pstart + x),
    });
  }
  if (sets.length) {
    const lastSet = sets[sets.length - 1];
    const showEnd = lastSet.start + lastSet.counts + lastSet.hold;
    let partEnd = 0.0;
    for (const p of parts) partEnd = Math.max(partEnd, p.end);
    if (partEnd > showEnd + 1e-6) sets[sets.length - 1] = Object.assign({}, lastSet, { hold: lastSet.hold + Math.ceil((partEnd - showEnd) * 1000.0) / 1000.0 });
  }
  return {
    name: a.name, field, tempo: a.tempo,
    clearance: a.clearance !== null ? a.clearance : (fb ? 1.0 : 0.6),
    maxstep: a.maxstep !== null ? a.maxstep : (fb ? 6.0 : 0.8),
    look: a.look || 'real',
    sections, performers, sets, handles: allHandles, members: allMembers, owner: allOwner, parts, partWarnings,
  };
}

// ============================================================ analyze
const STEP_TXT = { back: '・バックマーチ', slide: '・スライド', jazz: '・ジャズラン', high: '・ハイステップ', glide: '・グライド' };
const POSE_TXT = {
  attention: '・姿勢: 気をつけ', rest: '・姿勢: 休め', wide: '・姿勢: 足開き', cross: '・姿勢: 足クロス', kneel: '・姿勢: 片膝つき',
  kneel2: '・姿勢: 両膝つき', lunge: '・姿勢: ランジ', crouch: '・姿勢: しゃがみ', toe: '・姿勢: つま先立ち',
};
const CARRY_TXT = { play: '・構え: 演奏', right: '・構え: 右手に持つ', left: '・構え: 左手に持つ', front: '・構え: 正面', diag: '・構え: 斜め' };
const ACTION_TXT = { spin: '・動作: スピン', toss: '・動作: トス', swing: '・動作: スイング', rest: '・動作: レスト' };

/** 1セットぶんの解析（歩幅・場外・衝突）。set k の中身と直前のセットの位置だけで決まる */
function analyzeSetBody(s, k) {
  const f = s.field;
  const n = s.performers.length;
  const u = unitName(f);
  const warnings = [];
  const dotsK = [];
  {
    const set = s.sets[k];
    let mx = 0.0;
    for (let i = 0; i < n; i++) {
      const p = set.pos[i];
      let moved;
      if (k === 0) moved = 0.0;
      else if (set.route[i]) moved = polyLen(set.route[i]);
      else moved = pathLen(s.sets[k - 1].pos[i], p, set.bend[i]);
      const dur = set.end[i] - set.wait[i];
      const per = dur > 0.0 ? moved / dur : 0.0;
      mx = Math.max(mx, per);
      let stepS;
      if (k === 0) stepS = '—';
      else if ((set.wait[i] > 0.0 || set.end[i] < set.counts) && moved > 1e-9) {
        stepS = `${describeStep(f, per)}（${fmtNum(set.wait[i] + 1.0)}〜${fmtNum(set.end[i])}カウント目で移動）`;
      } else stepS = describeStep(f, per);
      if (set.route[i] && moved > 1e-9) stepS += '・フォロー';
      else if (Math.abs(set.bend[i]) > 1e-6 && moved > 1e-9) stepS += `・カーブ${fmtNum(set.bend[i])}°`;
      stepS += set.step[i] !== null && has(STEP_TXT, set.step[i]) ? STEP_TXT[set.step[i]] : '';
      stepS += set.pose[i] !== null && has(POSE_TXT, set.pose[i]) ? POSE_TXT[set.pose[i]] : '';
      stepS += set.carry[i] !== null && has(CARRY_TXT, set.carry[i]) ? CARRY_TXT[set.carry[i]] : '';
      stepS += set.action[i] !== null && has(ACTION_TXT, set.action[i]) ? ACTION_TXT[set.action[i]] : '';
      dotsK.push({ x: p[0], y: p[1], h: describeX(f, p[0]), v: describeY(f, p[1]), step: stepS, face: describeFace(f, set.face[i]), moved });
      if (k > 0 && per > 1e-9) {
        const tooBig = isFootball(f) ? 8.0 / per < s.maxstep : per > s.maxstep;
        if (tooBig) {
          warnings.push({
            set: k, kind: '大股',
            msg: `セット${set.name}: ${s.performers[i].id} の歩幅が大きすぎます（${describeStep(f, per)}、${rfixed(moved, 1)}${u}を${fmtNum(dur)}カウント）`,
            who: [i], at: set.start,
          });
        }
      }
      if (!inBounds(f, p[0], p[1])) {
        warnings.push({
          set: k, kind: '場外',
          msg: `セット${set.name}: ${s.performers[i].id} がフィールドの外です（${describeX(f, p[0])} / ${describeY(f, p[1])}）`,
          who: [i], at: set.start + set.counts,
        });
      }
    }
    const prev = k === 0 ? set.pos : s.sets[k - 1].pos;
    const cl = s.clearance;
    const c = set.counts;
    const mvs = [];
    for (let i = 0; i < n; i++) mvs.push({ a: prev[i], b: set.pos[i], w: set.wait[i], e: set.end[i], bend: set.bend[i], route: set.route[i] });
    for (const code of nearPairs(mvs, cl)) {
      const a = Math.floor(code / n), b = code - a * n;
      const [best, bestT] = closest(mvs[a], mvs[b], c);
      if (best < cl) {
        const moving = k > 0 && bestT < c - 1e-9;
        warnings.push({
          set: k, kind: '衝突',
          msg: moving
            ? `セット${set.name}への移動中（${rfixed(bestT, 1)}カウント目）: ${s.performers[a].id} と ${s.performers[b].id} が ${rfixed(best, 2)}${u} まで接近`
            : `セット${set.name}: ${s.performers[a].id} と ${s.performers[b].id} の間隔が ${rfixed(best, 2)}${u} しかありません（最低 ${fdisp(cl)}${u}）`,
          who: [a, b], at: set.start + (moving ? bestT : c),
        });
      }
    }
    return { dots: dotsK, warnings, mx };
  }
}
/** 解析の使い回し: セットの中身・直前の位置・基準（歩幅の上限と間隔）が同じなら前回の結果をそのまま返す */
const AN_MEMO = new WeakMap();
function anMemo(s, k, kind, body) {
  const set = s.sets[k];
  const prevPos = k === 0 ? set.pos : s.sets[k - 1].pos;
  let list = AN_MEMO.get(set);
  if (list === undefined) { list = []; AN_MEMO.set(set, list); }
  // set は組み立ての使い回しの単位で作られるので、同じ set なら会場・メンバー・単位も同じ
  let ent = null;
  for (const e of list) if (e.k === k && e.maxstep === s.maxstep && e.clearance === s.clearance && eqPos(e.prevPos, prevPos)) { ent = e; break; }
  if (ent === null) { ent = { k, maxstep: s.maxstep, clearance: s.clearance, prevPos }; list.push(ent); }
  if (ent[kind] === undefined) ent[kind] = body(s, k);
  return ent[kind];
}
function analyze(s) {
  const n = s.performers.length;
  const warnings = [];
  const dots = [];
  for (let i = 0; i < n; i++) dots.push([]);
  const maxPerCount = [];
  for (let k = 0; k < s.sets.length; k++) {
    const r = anMemo(s, k, 'full', analyzeSetBody);
    for (let i = 0; i < n; i++) dots[i].push(r.dots[i]);
    for (const w of r.warnings) warnings.push(w);
    maxPerCount.push(r.mx);
  }
  // 楽譜パート: 拍子の合わない小節
  for (const w of s.partWarnings) {
    let k = 0;
    for (let q = s.sets.length - 1; q >= 0; q--) if (s.sets[q].start <= w.at + 1e-9) { k = q; break; }
    warnings.push({ set: k, kind: '拍子', msg: w.msg, who: s.parts[w.part].members.slice(), at: w.at });
  }
  const last = s.sets.length ? s.sets[s.sets.length - 1] : null;
  const totalCounts = last ? last.start + last.counts + last.hold : 0.0;
  return { dots, warnings, max_per_count: maxPerCount, total_counts: totalCounts };
}

/** 警告の「件数」だけ（文字列を作らない）。analyzeSetBody と同じ条件で数える → [衝突, ほかの警告] */
function setCountsBody(s, k) {
  const f = s.field;
  const n = s.performers.length;
  const set = s.sets[k];
  let other = 0, coll = 0;
  const fb = isFootball(f);
  const prev = k === 0 ? set.pos : s.sets[k - 1].pos;
  for (let i = 0; i < n; i++) {
    const p = set.pos[i];
    if (k > 0) {
      const moved = set.route[i] ? polyLen(set.route[i]) : pathLen(prev[i], p, set.bend[i]);
      const dur = set.end[i] - set.wait[i];
      const per = dur > 0.0 ? moved / dur : 0.0;
      if (per > 1e-9 && (fb ? 8.0 / per < s.maxstep : per > s.maxstep)) other++;
    }
    if (!inBounds(f, p[0], p[1])) other++;
  }
  const cl = s.clearance;
  const c = set.counts;
  const mvs = [];
  for (let i = 0; i < n; i++) mvs.push({ a: prev[i], b: set.pos[i], w: set.wait[i], e: set.end[i], bend: set.bend[i], route: set.route[i] });
  for (const code of nearPairs(mvs, cl)) {
    const a = Math.floor(code / n), b = code - a * n;
    if (closestDist(mvs[a], mvs[b], c) < cl) coll++;
  }
  return [coll, other];
}

// ============================================================ output（データJSON）
function minCounts(s, r, k) {
  if (k === 0) return null;
  const per = isFootball(s.field) ? 8.0 / s.maxstep : s.maxstep;
  let need = 0.0;
  for (let i = 0; i < r.dots.length; i++) {
    const d = r.dots[i];
    const v = d[k].moved > 1e-9 ? s.sets[k].wait[i] + d[k].moved / per : 0.0;
    need = Math.max(need, v);
  }
  return Math.ceil(need - 1e-9);
}

function dataJson(s, r) {
  const f = s.field;
  let field;
  switch (f.kind) {
    case 'football': field = { type: 'football', level: f.level, hash: N(f.hash), bsl: N(BSL), stride_m: N(f.stride_m), ...fieldTail(f) }; break;
    case 'floor': field = { type: 'floor', w: N(f.w), d: N(f.d), stride_m: N(f.stride_m), ...fieldTail(f) }; break;
    case 'gym': field = { type: 'gym', w: N(f.w), d: N(f.d), margin: N(GYM_MARGIN), stride_m: N(f.stride_m), ...fieldTail(f) }; break;
    default: field = { type: 'stage', w: N(f.w), d: N(f.d), wing: N(f.wing), stride_m: N(f.stride_m), ...fieldTail(f) };
  }
  const sets = s.sets.map((set, k) => {
    const mc = minCounts(s, r, k);
    return {
      name: set.name, counts: N(set.counts), hold: N(set.hold), start: N(set.start),
      min_counts: mc === null ? null : N(mc),
      max_step: k === 0 ? '—' : describeStep(f, r.max_per_count[k]),
      wait: set.wait.map(N), end: set.end.map(N), bend: set.bend.map(N),
      face: set.face.map((x) => (x === null ? null : N(x))),
      route: set.route.map((rt) => (rt === null ? null : rt.map((p) => [N(p[0]), N(p[1])]))),
      step: set.step.slice(), action: set.action.slice(), pose: set.pose.slice(), carry: set.carry.slice(),
      tempo: N(set.tempo), mark: set.mark, sub: set.sub, slots: set.slots.map((r) => r.slice()),
      pos: set.pos.map((p) => [N(p[0]), N(p[1])]),
    };
  });
  return {
    name: s.name, tempo: N(s.tempo), look: s.look, unit: unitName(f), unit_m: N(f.unit_m), clearance: N(s.clearance), field,
    total: N(r.total_counts),
    sections: s.sections.map((x) => ({ id: x.id, label: x.label, color: x.color, color_given: x.color_given, instrument: x.instrument })),
    performers: s.performers.map((p) => ({ id: p.id, sec: p.section })),
    sets,
    dots: r.dots.map((ds) => ds.map((d) => ({ h: d.h, v: d.v, step: d.step, face: d.face, moved: N(d.moved) }))),
    warnings: r.warnings.map((w) => ({ set: w.set, kind: w.kind, msg: w.msg, at: N(w.at), who: w.who.slice() })),
    parts: s.parts.map((p) => ({
      name: p.name, members: p.members.slice(), meter: [p.meter[0], p.meter[1]], start: N(p.start), end: N(p.end),
      bars: p.bars.map(N), notes: p.notes.map((n) => [N(n.t), N(n.dur), n.hand, n.accent, n.kind, n.pad, N(n.vel)]),
    })),
  };
}

// ============================================================ model（エディタ用の編集モデル）
const oe = (e) => (e === null || e === undefined ? null : exprStr(e));
const ptS = (p) => [exprStr(p[0]), exprStr(p[1])];
function shapeModel(s) {
  switch (s.k) {
    case 'line': return { kind: 'line', a: ptS(s.a), b: ptS(s.b) };
    case 'arc': return { kind: 'arc', c: ptS(s.c), r: exprStr(s.r), a1: exprStr(s.a1), a2: exprStr(s.a2) };
    case 'circle': return { kind: 'circle', c: ptS(s.c), r: exprStr(s.r), start: oe(s.start) };
    case 'block': return { kind: 'block', c: ptS(s.c), cols: exprStr(s.cols), spacing: oe(s.spacing), rows: oe(s.rowsp) };
    case 'curve': case 'poly': case 'bezier': case 'polygon': return { kind: s.k, pts: s.pts.map(ptS) };
    case 'fill': return { kind: 'fill', pts: s.pts.map(ptS), spacing: oe(s.spacing) };
    case 'spiral': return { kind: 'spiral', c: ptS(s.c), r0: exprStr(s.r0), r1: exprStr(s.r1), turns: exprStr(s.turns), start: oe(s.start) };
    case 'oval': return { kind: 'oval', c: ptS(s.c), rx: exprStr(s.rx), ry: exprStr(s.ry), start: oe(s.start) };
    case 'at': return { kind: 'at', p: ptS(s.p) };
    case 'same': return { kind: 'same' };
    case 'attr': return { kind: 'attr' };
    default: return { kind: 'follow', pts: s.pts.map(ptS), spacing: oe(s.spacing) };
  }
}
function stmtModel(st) {
  return {
    group: st.group.map(groupTermStr).join(' + '),
    shape: shapeModel(st.shape),
    xf: st.xf.map((x) => {
      if (x.k === 'rotate') return { kind: 'rotate', a: exprStr(x.a), about: x.about ? ptS(x.about) : null };
      if (x.k === 'shift') return { kind: 'shift', d: ptS(x.d) };
      return { kind: 'scale', k: exprStr(x.s) };
    }),
    assign: st.assign, skip: st.skip.slice(),
    wait: oe(st.wait), within: oe(st.within), bend: oe(st.bend),
    face: st.face ? faceStr(st.face) : null,
    step: st.step, action: st.action, pose: st.pose, carry: st.carry,
    note: st.note.slice(), tail: st.tail, line: st.pos.line,
  };
}
function nameTok(s) {
  const ident = /^[\p{Alphabetic}_][\p{Alphabetic}\p{N}_]*$/u.test(s);
  if (ident || /^\d+(\.\d+)?$/.test(s)) return s;
  return '"' + s.replace(/"/g, '”') + '"';
}
function modelJson(a) {
  const f = a.field;
  let field;
  switch (f.k) {
    case 'football': field = { type: 'football', level: f.level }; break;
    case 'floor': field = { type: 'floor', w: Number(fmtNum(f.w)), d: Number(fmtNum(f.d)) }; break;
    case 'gym': field = { type: 'gym', w: Number(fmtNum(f.w)), d: Number(fmtNum(f.d)) }; break;
    default: field = { type: 'stage', w: Number(fmtNum(f.w)), d: Number(fmtNum(f.d)), wing: Number(fmtNum(f.wing)) };
  }
  return {
    name: a.name, header: a.header.slice(), settings_notes: a.settings_notes.slice(), foot: a.foot.slice(),
    field, field_given: a.field_given, tempo: Number(fmtNum(a.tempo)),
    clearance: a.clearance === null ? null : fmtNum(a.clearance),
    maxstep: a.maxstep === null ? null : fmtNum(a.maxstep),
    stride: a.stride === null ? null : fmtNum(a.stride),
    look: a.look || null,
    grid: a.grid ? { sp: Number(fmtNum(a.grid.sp)), ox: Number(fmtNum(a.grid.ox)), oy: Number(fmtNum(a.grid.oy)), color: a.grid.color } : null,
    floor: floorModel(a.floor),
    sections: a.sections.map((s) => ({ id: s.id, label: s.label, n: s.n, color: s.color, instrument: s.instrument, note: s.note.slice(), tail: s.tail })),
    sets: a.sets.map((s) => ({
      name: s.name, counts: Number(fmtNum(s.counts)), hold: Number(fmtNum(s.hold)),
      tempo: s.tempo === null ? null : fmtNum(s.tempo), mark: s.mark, sub: s.sub, letter: s.letter, tabcolor: s.tabcolor,
      note: s.note.slice(), tail: s.tail, foot: s.foot.slice(), line: s.pos.line,
      stmts: s.stmts.map(stmtModel),
    })),
    parts: a.parts.map((p) => ({
      name: p.name, group: p.group.map(groupTermStr).join(' + '),
      meter: p.body.meter ? `${p.body.meter[0]}/${p.body.meter[1]}` : null,
      start: p.body.start === null ? null : (p.body.start.k === 'count' ? fmtNum(p.body.start.v) : `set ${nameTok(p.body.start.v)}`),
      src: p.body.src, note: p.note.slice(), line: p.pos.line,
    })),
  };
}

// ============================================================ fix
/** 衝突の数・ほかの警告の数・セットごとの衝突数。パートの拍子警告は文の wait/in/bend では変わらないので、最初の1回だけ数える */
function fixScore(ast, partOther) {
  MEMO.evals++;
  let show;
  try { show = build(ast, partOther !== undefined); } catch (e) { if (e instanceof JkErr) return null; throw e; }
  const perSet = new Array(show.sets.length).fill(0);
  let coll = 0, other = partOther === undefined ? show.partWarnings.length : partOther;
  for (let k = 0; k < show.sets.length; k++) {
    const c = anMemo(show, k, 'cnt', setCountsBody);
    perSet[k] = c[0]; coll += c[0]; other += c[1];
  }
  return [coll, other, perSet, show.partWarnings.length, show];
}
function editText(e) {
  switch (e.t) {
    case 'wb': return `wait ${fmtNum(e.w)} bend ${fmtNum(e.b)}`;
    case 'wait': return `wait ${fmtNum(e.v)}`;
    case 'in': return `in ${fmtNum(e.v)}`;
    default: return `bend ${fmtNum(e.v)}`;
  }
}
function editExplain(e) {
  switch (e.t) {
    case 'wb': return `${fmtNum(e.w)}カウント待ってから、${e.b > 0.0 ? '左' : '右'}側にふくらむカーブ（${fmtNum(Math.abs(e.b))}°）で進む`;
    case 'wait': return `${fmtNum(e.v)}カウント待ってから出る`;
    case 'in': return `${fmtNum(e.v)}カウントで先に着く`;
    default: return `${e.v > 0.0 ? '左' : '右'}側にふくらむカーブ（${fmtNum(Math.abs(e.v))}°）で進む`;
  }
}
const numE = (v) => ({ k: 'num', v });
/** 文 si だけを差し替えた AST（他は共有） */
function withStmt(ast, k, si, st) {
  const sets = ast.sets.slice();
  const set = Object.assign({}, sets[k]);
  const stmts = set.stmts.slice();
  stmts[si] = st;
  set.stmts = stmts;
  sets[k] = set;
  return Object.assign({}, ast, { sets });
}
// ---------------------------------------------------------------- 判断AI（候補の並べ替え）
// 自動修正は、1つの文に「待つ・早着き・カーブ」を足した候補を1つずつ組み立て直して比べる（総当たり）。
// その候補を「直せそうな順」に並べるための小さな学習モデル（勾配ブースティング木、約 8KB）。
// 並べるだけ: 衝突がそのセットで全部消える候補が見つかった時点で打ち切る。見つからなければ全部試す（総当たりに戻る）。
// モデルは tools/train_fix_ai.js が作り、assets/fix_model.json と下の印の間に書き込む（Rust 版も同じ JSON を読む）。
/*FIXMODEL*/
const FIX_MODEL = {"v":1,"nf":30,"base":0.0071,"trees":[{"f":[27,6,6,20,27,9,14,-1,-1,-1,-1,-1,-1,-1,-1],"t":[1.02138,0,0,0.48426,0.69876,0.59725,0.69325,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0129,-0.0444,-0.0052,0.0224,-0.0267,-0.0063,0.1225,0.0076]},{"f":[27,6,6,21,27,9,15,-1,-1,-1,-1,-1,-1,-1,-1],"t":[1.02138,0.5,0,0,0.60579,0.64864,0.06866,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0078,-0.0303,-0.0038,0.0329,-0.0211,-0.0035,-0.0242,0.0952]},{"f":[27,6,6,11,27,6,14,-1,-1,-1,-1,-1,-1,-1,-1],"t":[1.02138,0.5,0.5,0.2,0.39378,0,0.8789,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0086,-0.0426,-0.0053,0.0225,-0.0117,0.0364,0.1038,-0.0197]},{"f":[27,29,6,6,9,6,14,-1,-1,-1,-1,-1,-1,-1,-1],"t":[1.02138,0.00222,0.5,0,0.59725,0,0.33562,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0101,0.003,-0.03,-0.0086,-0.0093,0.0292,-0.0343,0.0826]},{"f":[27,17,6,27,9,15,15,-1,-1,-1,-1,-1,-1,-1,-1],"t":[1.02138,0.32189,0.5,0.60579,0.73241,0.49603,0.49603,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0009,0.0226,-0.0143,0.0059,0.018,-0.0153,0.0759,-0.0003]},{"f":[27,17,6,6,9,14,14,-1,-1,-1,-1,-1,-1,-1,-1],"t":[1.22933,0.38918,0,0.5,0.7993,0.48869,0.90792,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0021,0.0139,-0.0146,0.0051,-0.0195,-0.0044,0.0525,-0.0352]},{"f":[14,20,15,13,9,6,21,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.45718,0.48426,0.49603,0.66321,0.69315,0.5,0,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0092,0.0222,-0.0325,-0.007,0.0027,0.0419,0.0007,-0.0226]},{"f":[27,21,29,13,9,14,4,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.80639,0,-0.10513,0.4255,0.69315,0.53611,0.375,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0028,0.0046,-0.0242,0.0055,0.0409,-0.0042,-0.0225,0.0103]},{"f":[6,11,27,27,9,15,10,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0,0.33333,0.69876,0.12784,0.53648,0.06866,0.66667,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0026,-0.011,-0.0704,-0.0301,-0.0101,0.0003,-0.0307,0.026]},{"f":[17,19,9,21,29,21,27,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.38918,0.57346,0.87969,0,-0.10513,0,0.60579,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0027,-0.0112,0.0316,-0.0032,-0.0028,-0.0189,0.0008,0.0215]},{"f":[27,11,14,14,13,6,6,-1,-1,-1,-1,-1,-1,-1,-1],"t":[1.22933,0.125,0.08221,0.42059,0.66321,0,0,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0082,0.0023,-0.019,0.0321,-0.0038,-0.0613,-0.0012,0.0289]},{"f":[14,29,20,12,27,13,9,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.53611,-0.15795,0.43492,0.78571,0.19844,0.80477,0.73241,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0056,0.026,0.001,-0.0118,-0.004,0.0161,-0.016,0.001]},{"f":[17,27,9,11,6,27,9,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.38918,0.60579,0.73241,0.33333,0.5,0.19844,1.04516,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0008,-0.0447,0.0027,0.0334,0.0006,-0.0167,0.0007,0.0193]},{"f":[10,27,27,11,9,13,6,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.8421,0.19844,0.69876,0.33333,0.73241,0.80477,0.5,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0007,-0.0811,-0.0258,-0.0016,-0.0021,0.0243,0.0034,0.0266]},{"f":[9,17,17,27,20,16,9,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.59725,0.13863,0.41589,0.29019,0.48426,0.4375,1.04516,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0003,0.0335,-0.0009,-0.0127,0.0046,0.0293,-0.0033,0.0138]},{"f":[14,29,10,6,14,22,14,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.53611,-0.32639,0.8421,0.5,0.45718,0,0.93074,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0047,0.0297,-0.0065,0.0018,-0.0192,-0.0014,-0.0002,-0.0105]},{"f":[10,27,17,11,12,14,9,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.8421,0.29019,0.27726,0.05882,0.5,0.84054,0.59725,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0002,-0.0218,-0.0226,-0.002,0.0216,-0.0085,-0.0051,0.005]},{"f":[19,20,15,27,9,6,17,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.64075,0.54174,0.06866,0.60579,0.4621,0,0.41589,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.001,0.0058,-0.03,-0.0013,0.0071,-0.0292,0.0173,-0.0005]},{"f":[17,27,28,11,6,15,9,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.38918,0.39378,0,0.33333,0,0.28485,0.69315,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0015,-0.0537,-0.0045,0.0152,0.0729,0.0011,-0.0094,0.0002]},{"f":[10,27,13,6,9,9,16,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.8421,0.29019,0.80477,0.5,0.69315,0.59725,0.70833,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0022,-0.0039,-0.0193,-0.0021,-0.0029,0.0055,0.0171,0.0988]},{"f":[15,6,14,9,27,12,13,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.06866,0.5,0.51991,0.3662,0.61418,0.9,0.98389,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0124,-0.0005,-0.008,-0.0372,-0.0008,0.0142,-0.0031,0.0575]},{"f":[17,27,13,11,6,12,16,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.38918,0.39378,0.56463,0.33333,0.5,0.5,0.70833,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.001,-0.0452,0.0007,0.0176,-0.0191,-0.003,0.0016,0.0511]},{"f":[17,16,28,19,6,10,22,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.51299,0.625,0,0.71199,0.5,0.8421,0,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0008,0.0067,0.0097,0.0339,-0.008,0.053,-0.0146,-0.0021]},{"f":[9,13,27,29,16,13,17,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.59725,0.4255,0.60579,-0.32639,0.70833,0.16906,0.38918,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.001,-0.0121,0.001,0.0323,-0.002,0.002,0.0166,0.0011]},{"f":[9,21,17,13,19,16,9,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.59725,0,0.47958,0.4255,0.50781,0.5625,1.04516,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0033,0.0036,-0.0267,-0.0016,0.0023,0.0196,-0.0066,0.0075]},{"f":[12,27,17,11,12,14,9,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.85714,0.19844,0.21972,0.33333,0.5,0.84054,0.59725,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0003,0.0391,-0.0119,-0.0013,0.0191,-0.0053,-0.0032,0.0043]},{"f":[4,10,27,11,13,11,9,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.33333,0.90909,0.19844,0.05882,0.80477,0.33333,0.3662,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0006,-0.0094,0.0014,0.0176,-0.0016,0.0504,-0.0293,-0.0044]},{"f":[15,27,19,9,6,21,20,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.06866,0.69876,0.71199,0.3662,0,0,0.68251,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0105,-0.0004,0.0023,-0.0283,0.001,-0.0046,-0.1133,0.0075]},{"f":[14,6,0,11,10,27,19,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.93074,0,0,0.33333,0.90909,0.19844,0.50781,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0016,-0.0276,-0.0031,0.0066,0.0001,-0.0373,0.0053,0.0208]},{"f":[14,13,14,9,15,12,17,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.45718,0.66321,0.51991,0.3662,0.06866,0.85714,0.13863,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0145,-0.0024,-0.0097,0.0233,-0.0001,0.0121,0.0093,-0.0026]},{"f":[17,16,9,14,12,16,15,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.54161,0.70833,0.23105,0.45718,0.85714,0.70833,0.23648,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0033,0.0011,0.0811,0.0174,-0.0339,0.0355,-0.0004,-0.0145]},{"f":[4,16,9,17,17,21,17,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.16667,0.4375,0.59725,0.27726,0.41589,0,0.43944,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0029,-0.002,0.0078,0.0009,-0.0009,-0.0105,0.0027,-0.0043]},{"f":[9,13,27,17,14,11,6,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.90268,0.21956,0.41032,0.27726,0.93074,0.33333,0.5,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0046,-0.004,0.002,-0.0068,-0.0015,0.0623,0.0061,0.0214]},{"f":[9,13,27,12,15,6,17,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.59725,0.2504,0.41032,0.71429,0.06866,0,0.38918,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0194,-0.0035,-0.0068,0.0015,0.0019,-0.0028,0.0106,0.0004]},{"f":[16,11,17,18,14,6,28,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.5,0.33333,0.46052,0.375,0.13626,0.5,0,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0015,0.0033,0.1635,-0.0174,0.0033,0.0172,0.0145,-0.0047]},{"f":[9,4,27,10,27,10,6,-1,-1,-1,-1,-1,-1,-1,-1],"t":[1.04516,0.375,0.12784,0.90909,0.19844,0.77273,0,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.0016,0.0014,-0.001,-0.0092,0.0001,-0.01,0.0038,0.0181]},{"f":[9,20,16,19,19,14,17,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.59725,0.48426,0.31818,0.50781,0.50781,0.53611,0.38918,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0005,-0.1182,-0.0172,-0.0004,-0.0003,-0.006,0.0131,0.0002]},{"f":[19,20,20,13,9,8,14,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.71199,0.60783,0.68251,0.14731,0.23105,0.51699,0.03755,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,-0.002,0.0013,-0.0271,-0.0017,-0.0117,-0.0883,-0.0197,0.0044]},{"f":[15,29,0,13,7,27,13,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.9117,-0.24579,0,0.80477,0.26667,0.19844,0.56463,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0015,0.0203,0.0027,-0.0024,0.0003,-0.0334,0.0125,-0.0023]},{"f":[9,13,27,17,15,14,16,-1,-1,-1,-1,-1,-1,-1,-1],"t":[0.73241,0.21956,0.60579,0.27726,0.95919,0.33562,0.31818,0,0,0,0,0,0,0,0],"l":[1,3,5,7,9,11,13,0,0,0,0,0,0,0,0],"r":[2,4,6,8,10,12,14,0,0,0,0,0,0,0,0],"v":[0,0,0,0,0,0,0,0.0042,-0.0051,0.0012,-0.0085,0.0033,-0.0019,-0.0037,0.0088]}]};
/*ENDFIXMODEL*/
const q6 = (x) => Math.round(x * 1e6) / 1e6;
const FIX_NF = 30;
/** 1つのセット k について、特徴量の計算に使う共通の情報 */
function fixContext(show, k) {
  const set = show.sets[k], prev = show.sets[k - 1].pos, n = show.performers.length, cl = show.clearance, c = set.counts;
  const lim = isFootball(show.field) ? 8.0 / show.maxstep : show.maxstep;
  const owner = show.owner[k];
  const moved = new Array(n), mvs = [];
  for (let i = 0; i < n; i++) {
    moved[i] = set.route[i] ? polyLen(set.route[i]) : pathLen(prev[i], set.pos[i], set.bend[i]);
    mvs.push({ a: prev[i], b: set.pos[i], w: set.wait[i], e: set.end[i], bend: set.bend[i], route: set.route[i] });
  }
  const pairs = [];
  for (const code of nearPairs(mvs, cl)) {
    const a = Math.floor(code / n), b = code - a * n;
    const r = closest(mvs[a], mvs[b], c);
    if (r[0] < cl) pairs.push({ a, b, d: r[0], t: r[1] });
  }
  const stmts = show.members[k].map((_, si) => {
    const own = [];
    for (let i = 0; i < n; i++) if (owner[i] === si) own.push(i);
    return own;
  });
  return { show, set, k, n, cl, c, lim, owner, moved, mvs, pairs, stmts, movingStmts: stmts.filter((o) => o.some((i) => moved[i] > 1e-9)).length };
}
const bendFactor = (b) => { const th = toRad(Math.min(Math.abs(b), 179.0)); return th / (2.0 * Math.sin(th / 2.0)); };
/** 候補（文 si に edit e を足す）の特徴量。ぜんぶ現在の組み立て結果から安く求まるもの */
function fixFeatures(cx, si, st, e, cost) {
  const { set, n, cl, c, lim, owner, moved, mvs, pairs, stmts } = cx;
  const own = stmts[si];
  const f = new Array(FIX_NF).fill(0);
  f[e.t === 'wait' ? 0 : e.t === 'in' ? 1 : e.t === 'bend' ? 2 : 3] = 1;
  const w = e.t === 'wait' ? e.v : e.t === 'wb' ? e.w : 0.0;
  const d = e.t === 'in' ? e.v : c - w;
  const bnd = e.t === 'bend' ? e.v : e.t === 'wb' ? e.b : 0.0;
  f[4] = w / c;
  f[5] = e.t === 'in' ? e.v / c : 0.0;
  f[6] = Math.abs(bnd) / 60.0;
  f[7] = cost / 12.0;
  f[8] = Math.log2(Math.max(c, 1.0)) / 5.0;
  f[9] = Math.log(1.0 + pairs.length) / 3.0;
  let nS = 0, nBoth = 0, nOne = 0, minD = 1.0, sumT = 0.0, minT = 1.0, partnerMov = 0.0;
  for (const p of pairs) {
    const ia = owner[p.a] === si, ib = owner[p.b] === si;
    if (!ia && !ib) continue;
    nS++;
    if (ia && ib) nBoth++; else { nOne++; partnerMov += moved[ia ? p.b : p.a] > 1e-9 ? 1.0 : 0.0; }
    minD = Math.min(minD, p.d / cl);
    const tt = p.t / c;
    sumT += tt; minT = Math.min(minT, tt);
  }
  const np = Math.max(pairs.length, 1);
  f[10] = nS / np;
  f[11] = nBoth / np;
  f[12] = nOne / np;
  f[13] = minD;
  f[14] = nS ? sumT / nS : 0.5;
  f[15] = nS ? minT : 0.5;
  f[16] = own.length / n;
  f[17] = Math.log(1.0 + own.length) / 5.0;
  f[18] = cx.movingStmts / 8.0;
  let r0 = 0.0, r1 = 0.0, mv = 0.0;
  for (const i of own) {
    const dur = set.end[i] - set.wait[i];
    r0 = Math.max(r0, dur > 0.0 ? moved[i] / dur / lim : 0.0);
    const m1 = moved[i] * (e.t === 'bend' || e.t === 'wb' ? bendFactor(bnd) : 1.0);
    r1 = Math.max(r1, d > 0.0 ? m1 / d / lim : 0.0);
    mv += moved[i];
  }
  f[19] = Math.min(r0, 4.0) / 2.0;
  f[20] = Math.min(r1, 4.0) / 2.0;
  f[21] = r1 > 1.0 ? 1.0 : 0.0;
  const sk = st.shape.k;
  f[sk === 'same' ? 22 : sk === 'line' ? 23 : sk === 'arc' || sk === 'circle' ? 24 : sk === 'block' ? 25 : 26] = 1;
  f[27] = Math.min(own.length ? mv / own.length / cl : 0.0, 60.0) / 30.0;
  f[28] = nOne ? partnerMov / nOne : 0.0;
  f[29] = nS ? ((e.t === 'wait' || e.t === 'wb' ? w : e.t === 'in' ? d : 0.0) / c - sumT / nS) : 0.0;
  for (let i = 0; i < FIX_NF; i++) f[i] = q6(f[i]);
  return f;
}
function modelScore(m, x) {
  let v = m.base;
  for (const t of m.trees) {
    let i = 0;
    while (t.f[i] >= 0) i = x[t.f[i]] <= t.t[i] ? t.l[i] : t.r[i];
    v += t.v[i];
  }
  return v;
}
function fixCands(cur, k, st, si) {
  const counts = cur.sets[k].counts;
  const cands = [];
  if (st.wait === null && st.within === null) {
    for (const w of [1.0, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0]) if (w <= counts * 0.6) cands.push({ t: 'wait', v: w });
    for (const f of [0.5, 0.625, 0.75]) {
      const d = rround(counts * f);
      if (d >= 2.0 && d < counts) cands.push({ t: 'in', v: d });
    }
  }
  if (st.bend === null && st.shape.k !== 'follow') {
    for (const b of [30.0, -30.0, 60.0, -60.0]) {
      cands.push({ t: 'bend', v: b });
      if (st.wait === null && st.within === null) {
        for (const w of [2.0, 4.0, 8.0]) if (w <= counts * 0.6) cands.push({ t: 'wb', w, b });
      }
    }
  }
  return cands;
}
const candCost = (e, counts) => {
  switch (e.t) {
    case 'wb': return e.w + Math.abs(e.b) / 10.0 + 1.0;
    case 'wait': return e.v;
    case 'in': return (counts - e.v) * 0.8;
    default: return Math.abs(e.v) / 10.0;
  }
};
function candStmt(st, e) {
  const s2 = Object.assign({}, st);
  switch (e.t) {
    case 'wb': s2.wait = numE(e.w); s2.bend = numE(e.b); break;
    case 'wait': s2.wait = numE(e.v); break;
    case 'in': s2.within = numE(e.v); break;
    default: s2.bend = numE(e.v);
  }
  return s2;
}
/**
 * mode: 'exhaustive'（総当たり。従来どおり）| 'guided'（モデルで並べて、そのセットの衝突が全部消える候補が見つかったら打ち切る）
 * opts.trace(rec) があれば、各候補の特徴量と結果を渡す（学習データ作り用。総当たりで動く）
 */
function autoFixRun(ast, opts, guided) {
  const sc0 = fixScore(ast);
  if (sc0 === null) return null;
  const c0 = sc0[0], o0 = sc0[1], partN = sc0[3];
  let cur = ast;
  let cc = c0, co = o0, perSet = sc0[2], curShow = sc0[4];
  const notes = [];
  const stat = { evals: 0, early: 0, sets: 0, firstPerfectAt: [] };
  const wsum = (c_, o_) => c_ * 10 + o_;
  for (let k = 1; k < cur.sets.length; k++) {
    let tries = 0;
    while ((perSet[k] === undefined ? 0 : perSet[k]) > 0 && tries < 4) {
      tries++;
      if (opts.onProgress) opts.onProgress(k, cur.sets.length, notes.length);
      if (opts.shouldCancel && opts.shouldCancel()) return { ast: cur, notes, before: [c0, o0], after: [cc, co], stat, cancelled: true };
      const counts = cur.sets[k].counts;
      const cx = fixContext(curShow, k);
      const all = [];
      for (let si = 0; si < cur.sets[k].stmts.length; si++) {
        const st = cur.sets[k].stmts[si];
        if (st.shape.k === 'attr' || (st.shape.k === 'same' && st.xf.length === 0)) continue; // 動かない文
        for (const e of fixCands(cur, k, st, si)) {
          const cost = candCost(e, counts);
          all.push({ si, e, cost, idx: all.length, x: null, sc: 0.0 });
        }
      }
      let order = all;
      if ((guided || opts.trace) && all.length) {
        for (const cd of all) cd.x = fixFeatures(cx, cd.si, cur.sets[k].stmts[cd.si], cd.e, cd.cost);
        if (guided && FIX_MODEL) {
          for (const cd of all) cd.sc = modelScore(FIX_MODEL, cd.x);
          order = all.slice().sort((p, q) => q.sc - p.sc || p.idx - q.idx);
        }
      }
      const floor = wsum(cc - perSet[k], co);
      let best = null; // {c,o,cost,idx,si,e,a,ps,show}
      let tried = 0, perfectAt = -1;
      for (const cd of order) {
        const st = cur.sets[k].stmts[cd.si];
        const a = withStmt(cur, k, cd.si, candStmt(st, cd.e));
        const sc = fixScore(a, partN);
        tried++;
        if (sc === null) { if (opts.trace) opts.trace({ x: cd.x, y: -1.0, perfect: false, k, idx: cd.idx, setCounts: counts, cost: cd.cost }); continue; }
        const c = sc[0], o = sc[1], ps = sc[2];
        if (opts.trace) opts.trace({ x: cd.x, y: Math.max(-1.0, Math.min(1.0, (wsum(cc, co) - wsum(c, o)) / (10.0 * perSet[k]))), perfect: wsum(c, o) <= floor && c < cc, k, idx: cd.idx, setCounts: counts, cost: cd.cost });
        if (c >= cc || wsum(c, o) >= wsum(cc, co)) continue;
        const better = best === null || wsum(c, o) < wsum(best.c, best.o) || (wsum(c, o) === wsum(best.c, best.o) && (cd.cost < best.cost || (cd.cost === best.cost && cd.idx < best.idx)));
        if (better) best = { c, o, cost: cd.cost, idx: cd.idx, si: cd.si, e: cd.e, a, ps, show: sc[4] };
        if (wsum(c, o) <= floor && perfectAt < 0) perfectAt = tried;
        if (guided && wsum(c, o) <= floor) break;   // これ以上は望めない（そのセットの衝突が全部消え、ほかの警告も増えない）
      }
      stat.evals += tried; stat.sets++;
      if (perfectAt > 0) stat.firstPerfectAt.push(perfectAt);
      if (guided && best !== null && tried < order.length) stat.early++;
      if (best === null) break;
      const st = best.a.sets[k].stmts[best.si];
      const group = st.group.map(groupTermStr).join(' + ');
      notes.push(
        `セット${setDisplayNames(best.a.sets)[k]}（${st.pos.line}行目）: 「${group}」に \`${editText(best.e)}\` を追加 — ${editExplain(best.e)}（このセットの衝突 ${perSet[k]}件 → ${best.ps[k]}件${best.o > co ? `、ほかの警告 +${best.o - co}件` : ''}）`
      );
      cur = best.a;
      cc = best.c;
      co = best.o;
      perSet = best.ps;
      curShow = best.show;
    }
  }
  return { ast: cur, notes, before: [c0, o0], after: [cc, co], stat };
}
/**
 * 自動修正。既定は「判断AIで並べて早く終わる」版。次の場合は総当たりでもやり直して、良いほうを返す（= 総当たり以上の結果を保証する）:
 *  ・並べ替えで打ち切った（early）うえで、衝突が残った／ほかの警告が増えた
 */
function autoFix(ast, opts) {
  opts = opts || {};
  if (opts.exhaustive || opts.trace || !FIX_MODEL) return autoFixRun(ast, opts, false);
  const g = autoFixRun(ast, opts, true);
  if (g === null || g.cancelled) return g;
  if (!opts.noVerify && g.stat.early > 0 && (g.after[0] > 0 || g.after[1] > g.before[1])) {
    const x = autoFixRun(ast, opts, false);
    if (x !== null && !x.cancelled && x.after[0] * 10 + x.after[1] < g.after[0] * 10 + g.after[1]) { x.stat.fallback = true; x.stat.guidedEvals = g.stat.evals; return x; }
    if (x !== null) g.stat.verifyEvals = x.stat.evals;   // 結果は同じだった確認のための総当たりで使った評価数（統計用）
  }
  return g;
}

// ============================================================ 公開API
function jinkeiCompile(src) {
  let ast;
  try { ast = parse(src); } catch (e) {
    if (e instanceof JkErr) return { ok: false, stage: 'parse', error: { line: e.line, col: e.col, msg: e.msg } };
    throw e;
  }
  const model = modelJson(ast);
  let show;
  try { show = build(ast); } catch (e) {
    if (e instanceof JkErr) return { ok: false, stage: 'build', error: { line: e.line, col: e.col, msg: e.msg }, model };
    throw e;
  }
  const rep = analyze(show);
  const mins = [];
  for (let k = 0; k < show.sets.length; k++) mins.push(minCounts(show, rep, k));
  return {
    ok: true, model, data: dataJson(show, rep),
    handles: show.handles, members: show.members, owner: show.owner, min_counts: mins,
  };
}
function jinkeiFix(src, opts) {
  let r = null;
  try { const ast = parse(src); r = autoFix(ast, opts); } catch (e) { if (!(e instanceof JkErr)) throw e; }
  if (r === null) return { ok: false, error: 'エラーを直してから実行してください' };
  const out = { ok: true, model: modelJson(r.ast), notes: r.notes, before: r.before[0], after: r.after[0], others: [r.before[1], r.after[1]] };
  if (r.cancelled) out.cancelled = true;
  if (opts && opts.stats) out.stat = r.stat;
  return out;
}
function jinkeiModel(src) {
  try { return modelJson(parse(src)); } catch (e) {
    if (e instanceof JkErr) return { ok: false, stage: 'parse', error: { line: e.line, col: e.col, msg: e.msg } };
    throw e;
  }
}

const api = { jinkeiCompile, jinkeiFix, jinkeiModel, jinkeiFixTrace: (src, trace) => { const ast = parse(src); return autoFix(ast, { trace }); }, jinkeiMemoClear: memoClear, jinkeiStats: () => ({ memoHits: MEMO.hits, memoMiss: MEMO.miss, memoCells: MEMO.cells, fixEvals: MEMO.evals }) };
root.jinkeiMemoClear = memoClear;
root.jinkeiCompile = jinkeiCompile;
root.jinkeiFix = jinkeiFix;
root.jinkeiModel = jinkeiModel;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
