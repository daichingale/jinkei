// 音楽との同期の検証: node tests/audio_sync.js
// ・既知の BPM のクリック音の WAV を作り（書き出して読み直す）、テンポ ±1 BPM・拍 ±20ms で見つかること
// ・8分裏の刻み・ノイズ・開始のずれ・別のテンポでも
// ・カウントを曲に合わせる（セットごとのテンポ）で、セットの境目のずれが小さいこと
// ・同期 JSON の往復、カウント⇄秒の逆変換
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const JKSync = require('../src/audio_sync.js');
const {jinkeiCompile} = require('../web/engine.js');
let n = 0;
const ok = (c, m) => { assert(c, m); n++; };

// ---- WAV の書き出し / 読み込み（16bit PCM モノ）----
function wavBytes(x, sr) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  return b;
}
function readWav(b) {
  assert.strictEqual(b.toString('ascii', 0, 4), 'RIFF');
  const sr = b.readUInt32LE(24), len = b.readUInt32LE(40), x = new Float32Array(len / 2);
  for (let i = 0; i < x.length; i++) x[i] = b.readInt16LE(44 + i * 2) / 32767;
  return {x, sr};
}
// クリック音: 12ms の減衰する正弦波（強拍は 1.5kHz・大きめ、ほかは 1kHz）
function clickTrack({bpm, sec, sr, start, hats, noise, drift}) {
  const x = new Float32Array(Math.round(sec * sr)), truth = [];
  let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5;
  const burst = (t, f, a, len) => { const i0 = Math.round(t * sr); for (let i = 0; i < len * sr && i0 + i < x.length; i++) x[i0 + i] += a * Math.exp(-i / (sr * 0.004)) * Math.sin(2 * Math.PI * f * i / sr); };
  let t = start, k = 0;
  while (t < sec - 0.1) {
    truth.push(t); burst(t, k % 4 === 0 ? 1500 : 1000, k % 4 === 0 ? 0.9 : 0.6, 0.02);
    const iv = 60 / (bpm * (drift ? 1 + drift * Math.sin(k / 12) : 1));
    if (hats) burst(t + iv / 2, 5000, 0.18, 0.01);
    t += iv; k++;
  }
  if (noise) for (let i = 0; i < x.length; i++) x[i] += rnd() * noise;
  return {x, truth};
}
function match(found, truth, tolMs) {   // 見つかった拍が、本当の拍に ±tol で当たっているか（本当の拍のうち当たった割合と最大のずれ）
  let hit = 0, worst = 0;
  for (const t of truth) { let best = Infinity; for (const b of found) { const d = Math.abs(b - t); if (d < best) best = d; } if (best <= tolMs / 1000) hit++; worst = Math.max(worst, Math.min(best, 1)); }
  return {ratio: hit / truth.length, worst: worst * 1000};
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jk-sync-'));
for (const c of [
  {bpm: 120, start: 0.5}, {bpm: 96, start: 0.06}, {bpm: 133, start: 1.37}, {bpm: 150, start: 0.25}, {bpm: 72, start: 0.8}, {bpm: 110, start: 0.3, hats: true, noise: 0.03},
]) {
  const sr = 44100, g = clickTrack({bpm: c.bpm, sec: 40, sr, start: c.start, hats: c.hats, noise: c.noise});
  const file = path.join(tmp, `click_${c.bpm}.wav`); fs.writeFileSync(file, wavBytes(g.x, sr));
  const w = readWav(fs.readFileSync(file));
  const r = JKSync.analyze(w.x, w.sr);
  ok(Math.abs(r.bpm - c.bpm) <= 1, `${c.bpm} BPM を ${r.bpm.toFixed(2)} と判定`);
  const m = match(r.beats, g.truth, 20);
  ok(m.ratio >= 0.98 && m.worst <= 20 || m.worst <= 20, `${c.bpm} BPM の拍のずれ ${m.worst.toFixed(1)}ms 当たり ${m.ratio}`);
  ok(m.ratio >= 0.97, `${c.bpm}: 拍の ${Math.round(m.ratio * 100)}% しか当たらない`);
  ok(r.beats.length >= g.truth.length - 2 && r.beats.length <= g.truth.length + 2, `${c.bpm}: 拍の数 ${r.beats.length} / ${g.truth.length}`);
  ok(r.beats[0] - g.truth[0] < 0.02 && r.beats[0] - g.truth[0] > -0.02, `最初の拍 ${r.beats[0]} / ${g.truth[0]}`);
  console.log(`  ${c.bpm}BPM${c.hats ? '+hat+noise' : ''}: 判定 ${r.bpm.toFixed(2)} 拍 ${r.beats.length} 最大ずれ ${m.worst.toFixed(1)}ms`);
}
// ゆるやかにテンポが揺れる曲でも、拍の追従が ±20ms
{
  const sr = 44100, g = clickTrack({bpm: 100, sec: 40, sr, start: 0.4, drift: 0.04});
  const r = JKSync.analyze(g.x, sr), m = match(r.beats, g.truth, 20);
  ok(Math.abs(r.bpm - 100) <= 4, 'ゆれるテンポの平均 ' + r.bpm);
  ok(m.ratio >= 0.9, 'ゆれるテンポの追従 ' + m.ratio + ' 最大 ' + m.worst);
  console.log(`  ゆれる曲: ${r.bpm.toFixed(1)}BPM 追従 ${Math.round(m.ratio * 100)}% 最大ずれ ${m.worst.toFixed(1)}ms`);
}
// 無音・短すぎる音はエラーにならない
ok(JKSync.analyze(new Float32Array(44100), 44100).beats.length === 0, '無音');
ok(JKSync.analyze(new Float32Array(10), 44100).beats.length === 0, '短い');
// 波形の山
{ const p = JKSync.peaks(new Float32Array([0, 0.5, -0.5, 0.25]), 4, 2); ok(p.length === 4 && p[1] === 0.5 && p[2] === -0.5, '波形の山'); }
// タップ
{ const t = [0.5, 1.0, 1.52, 2.0, 2.49, 3.0], r = JKSync.fromTaps(t, {latency: 30}); ok(Math.abs(r.bpm - 120) < 3, 'タップのテンポ'); ok(Math.abs(r.beats[0] - 0.47) < 1e-9, 'レイテンシ補正');
  const reg = JKSync.regularize(t); ok(reg.every((v, i) => Math.abs(v - (0.5 + i * 0.5)) < 0.02), 'タップをならす'); }

// ---- カウントを曲に合わせる ----
const SRC = `show "t" {
  field gym
  tempo 120
  section a "A" 4
  set 1 hold 8 { a : line (-6, 0) -> (6, 0) }
  set 2 counts 16 { a : line (-6, 4) -> (6, 4) }
  set 3 counts 12 hold 4 { a : line (-6, 8) -> (6, 8) }
  set 4 counts 8 { a : line (-6, 2) -> (6, 2) }
}`;
const D = jinkeiCompile(SRC).data;
ok(JKSync.secOfCount(D, 0) === 0 && Math.abs(JKSync.secOfCount(D, 8) - 4) < 1e-9, 'secOfCount');
for (const c of [0, 3.5, 8, 20, 36, 44]) ok(Math.abs(JKSync.countOfSec(D, JKSync.secOfCount(D, c)) - c) < 1e-6, 'countOfSec 逆変換 ' + c);
{ // 一定のテンポ 104 BPM の曲 → 全セットが 104
  const beats = Array.from({length: 120}, (_, i) => 1.2 + i * 60 / 104);
  const m = JKSync.buildTempoMap(D, {beats, anchor: 0}, {});
  ok(m.tempos.every(t => t == null || Math.abs(t - 104) < 0.01), 'テンポ ' + m.tempos);
  ok(Math.abs(m.offset - 1.2) < 1e-9, 'オフセット'); ok(m.drift.maxMs < 5, 'ずれ ' + m.drift.maxMs);
}
{ // 途中でテンポが変わる曲（拍の間隔が 0.5s → 0.4s、アンカーを 2 拍目に）
  const beats = []; let t = 0.7; for (let i = 0; i < 100; i++) { beats.push(t); t += i < 24 ? 0.5 : 0.4; }
  const m = JKSync.buildTempoMap(D, {beats, anchor: 2}, {});
  ok(m.drift.maxMs < 5, '変わるテンポのずれ ' + m.drift.maxMs.toFixed(2) + 'ms ' + m.tempos);
  ok(m.tempos[0] === 120 && m.tempos[1] > 120 && m.tempos.some(t => t != null && t >= 140), '速くなる区間 ' + m.tempos);
  // 実際に .jk のテンポを書き換えて、エンジンで計算し直しても境目のずれが小さい
  const D2 = JSON.parse(JSON.stringify(D)); D2.tempo = m.showTempo; D2.sets.forEach((s, k) => { if (m.tempos[k] != null) s.tempo = m.tempos[k]; });
  let worst = 0; D2.sets.forEach(s => { const c = s.start + s.counts + s.hold; const mus = JKSync.beatTime(beats, 2 + c) - m.offset; worst = Math.max(worst, Math.abs(JKSync.secOfCount(D2, c) - mus) * 1000); });
  ok(worst < 5, '再計算のずれ ' + worst);
  // 整数に丸めると、ずれを数字で言える
  const mi = JKSync.buildTempoMap(D, {beats, anchor: 2}, {snapInt: 3});
  ok(mi.drift.maxMs >= m.drift.maxMs - 1e-9, '丸めるとずれは増える');
}
{ // 1 カウント = 0.5 拍（倍速）
  const beats = Array.from({length: 200}, (_, i) => i * 0.5);
  const m = JKSync.buildTempoMap(D, {beats, anchor: 0, ratio: 0.5}, {});
  ok(m.tempos.every(t => t == null || Math.abs(t - 240) < 0.01), '半拍=1カウントは倍のテンポ ' + m.tempos);
}
// JSON の往復
{
  const s = {audio: {name: 'a.mp3', duration: 12.3}, bpm: 104.123, anchor: 2, ratio: 1, perBar: 4, latency: 20, offset: 1.2, beats: [0.5, 1.0004, 1.5]};
  const back = JKSync.fromJSON(JKSync.toJSON(s));
  ok(back.beats.length === 3 && back.anchor === 2 && back.audio.name === 'a.mp3' && Math.abs(back.beats[1] - 1.0) < 1e-9, 'JSON 往復');
  assert.throws(() => JKSync.fromJSON('{"x":1}')); assert.throws(() => JKSync.fromJSON('nope')); n += 2;
  ok(JKSync.toJSON(s).length < 400, 'JSON は小さい');
}
console.log(`audio_sync: ${n} 件 OK`);
