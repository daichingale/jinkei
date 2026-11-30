// モデル（編集用JSON）→ 陣形ソース。エディタと往復テストで共用
const qs = s => '"' + String(s).replace(/"/g, '”') + '"';
const nameTok = s => (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(s) || /^\d+(\.\d+)?$/.test(s)) ? s : qs(s);
const P = p => `(${p[0]}, ${p[1]})`;
function shapeSrc(s) {
  switch (s.kind) {
    case 'line': return `line ${P(s.a)} -> ${P(s.b)}`;
    case 'arc': return `arc ${P(s.c)} radius ${s.r} from ${s.a1} to ${s.a2}`;
    case 'circle': return `circle ${P(s.c)} radius ${s.r}` + (s.start != null && s.start !== '' ? ` start ${s.start}` : '');
    case 'block': return `block ${P(s.c)} cols ${s.cols}` + (s.spacing ? ` spacing ${s.spacing}` : '') + (s.rows ? ` rows ${s.rows}` : '');
    case 'curve': case 'poly': case 'polygon': return `${s.kind} ` + s.pts.map(P).join(' -> ');
    case 'bezier': return 'bezier ' + s.pts.map(P).join(' ');
    case 'fill': return 'fill ' + s.pts.map(P).join(' -> ') + (s.spacing ? ` spacing ${s.spacing}` : '');
    case 'spiral': return `spiral ${P(s.c)} radius ${s.r0} to ${s.r1} turns ${s.turns}` + (s.start != null && s.start !== '' ? ` start ${s.start}` : '');
    case 'oval': return `oval ${P(s.c)} radius ${s.rx} by ${s.ry}` + (s.start != null && s.start !== '' ? ` start ${s.start}` : '');
    case 'at': return `at ${P(s.p)}`;
    case 'follow': return 'follow ' + s.pts.map(P).join(' -> ') + (s.spacing ? ` spacing ${s.spacing}` : '');
    case 'attr': return '';
    default: return 'same';
  }
}
function stmtSrc(st) {
  let s = shapeSrc(st.shape);
  for (const x of st.xf) {
    if (x.kind === 'rotate') s += ` rotate ${x.a}` + (x.about ? ` about ${P(x.about)}` : '');
    else if (x.kind === 'shift') s += ` shift ${P(x.d)}`;
    else s += ` scale ${x.k}`;
  }
  if (st.assign) s += ` assign ${st.assign}`;
  if (st.skip && st.skip.length) s += ` skip ${[...st.skip].sort((a, b) => a - b).join(', ')}`;
  if (st.wait != null && st.wait !== '') s += ` wait ${st.wait}`;
  if (st.within != null && st.within !== '') s += ` in ${st.within}`;
  if (st.bend != null && st.bend !== '' && +st.bend !== 0) s += ` bend ${st.bend}`;
  if (st.face != null && st.face !== '') s += ` face ${st.face}`;
  if (st.step) s += ` step ${st.step}`;
  if (st.action) s += ` action ${st.action}`;
  if (st.pose) s += ` pose ${st.pose}`;
  if (st.carry) s += ` carry ${st.carry}`;
  if (st.shape.kind === 'attr') s = s.trim();
  return s;
}
function fieldSrc(f) {
  if (f.type === 'gym') return (+f.w === 30 && +f.d === 30) ? 'field gym' : `field gym ${f.w} x ${f.d}`;
  if (f.type === 'stage') return (+f.w === 16 && +f.d === 10 && +f.wing === 4) ? 'field stage' : `field stage ${f.w} x ${f.d} wings ${f.wing}`;
  if (f.type === 'football') return `field football ${f.level || 'hs'}`;
  return `field floor ${f.w} x ${f.d}`;
}
function markSrc(m) {
  const P = p => `(${+p[0]}, ${+p[1]})`;
  let s;
  switch (m.kind) {
    case 'rect': s = +m.w === +m.d ? `square ${+m.w}` : `rect ${+m.w} x ${+m.d}`; break;
    case 'points': s = 'points' + (m.step != null ? ' ' + +m.step : ''); break;
    case 'grid': s = 'grid ' + (m.step != null ? +m.step : 'step'); break;
    case 'line': case 'hatch': s = `${m.kind} ${P(m.a)} -> ${P(m.b)}`; break;
    case 'circle': s = `circle ${+m.r}`; break;
    case 'point': s = `point ${P(m.at || [0, 0])}`; break;
    case 'text': s = `text ${qs(m.text || '')}`; break;
    default: s = m.kind;
  }
  if (m.at && m.kind !== 'point') s += ` at ${P(m.at)}`;
  if (m.name) s += ` name ${qs(m.name)}`;
  if (m.color) s += ` color ${qs(m.color)}`;
  if (m.width != null) s += ` width ${+m.width}`;
  if (m.style) s += ` style ${m.style}`;
  if (m.label != null) s += ` label ${m.label ? 'on' : 'off'}`;
  if (m.outside != null) s += ` outside ${m.outside ? 'on' : 'off'}`;
  if (m.size != null && m.kind === 'text') s += ` size ${+m.size}`;
  if (m.gap != null && m.kind === 'hatch') s += ` gap ${+m.gap}`;
  if (m.hidden) s += ' hidden';
  if (m.locked) s += ' lock';
  return s;
}
function printModel(m) {
  const L = [];
  const notes = (arr, ind) => (arr || []).forEach(n => L.push(ind + '#' + (n ? ' ' + n : '')));
  const tail = t => t ? '   # ' + t : '';
  notes(m.header, '');
  L.push(`show ${qs(m.name)} {`);
  notes(m.settings_notes, '  ');
  L.push('  ' + fieldSrc(m.field));
  L.push(`  tempo ${m.tempo}`);
  if (m.clearance != null && m.clearance !== '') L.push(`  clearance ${m.clearance}`);
  if (m.maxstep != null && m.maxstep !== '') L.push(`  maxstep ${m.maxstep}`);
  if (m.stride != null && m.stride !== '') L.push(`  stride ${m.stride}`);
  if (m.look) L.push(`  look ${m.look}`);
  if (m.grid && +m.grid.sp) L.push(`  grid ${m.grid.sp}` + (+m.grid.ox || +m.grid.oy ? ` origin ${+m.grid.ox || 0} ${+m.grid.oy || 0}` : '') + (m.grid.color ? ` color ${qs(m.grid.color)}` : ''));
  if (m.floor) {
    L.push('  floor {');
    if (m.floor.size) L.push(`    size ${+m.floor.size[0]} x ${+m.floor.size[1]}`);
    for (const k of m.floor.marks) { notes(k.note, '    '); L.push('    ' + markSrc(k) + tail(k.tail)); }
    L.push('  }');
  }
  L.push('');
  const idw = Math.max(...m.sections.map(s => s.id.length), 2);
  for (const s of m.sections) {
    notes(s.note, '  ');
    L.push(`  section ${s.id.padEnd(idw)} ${qs(s.label)} ${s.n}` + (s.instrument ? ` instrument ${s.instrument}` : '') + (s.color ? ` color ${qs(s.color)}` : '') + tail(s.tail));
  }
  for (const set of m.sets) {
    L.push('');
    notes(set.note, '  ');
    L.push('  set' + (set.sub && set.name === '' ? '' : ' ' + nameTok(set.name)) + (set.sub ? ' sub' : '') + (+set.counts ? ` counts ${set.counts}` : '') + (set.tempo != null && set.tempo !== '' ? ` tempo ${set.tempo}` : '') + (+set.hold ? ` hold ${set.hold}` : '') + (set.mark ? ' mark' : '') + (set.letter != null && set.letter !== '' ? ` letter ${nameTok(set.letter)}` : '') + (set.tabcolor ? ` tabcolor ${qs(set.tabcolor)}` : '') + ' {' + tail(set.tail));
    const gw = Math.max(0, ...set.stmts.map(st => st.group.length));
    for (const st of set.stmts) {
      notes(st.note, '    ');
      L.push(`    ${st.group.padEnd(gw)} : ${stmtSrc(st)}` + tail(st.tail));
    }
    notes(set.foot, '    ');
    L.push('  }');
  }
  for (const p of m.parts || []) {
    L.push('');
    notes(p.note, '  ');
    L.push(`  part ${qs(p.name)} for ${p.group} {`);
    if (p.meter) L.push(`    meter ${p.meter}`);
    if (p.start) L.push(`    start ${p.start}`);
    if (p.src) for (const ln of String(p.src).split('\n')) L.push(ln === '' ? '' : '    ' + ln);
    L.push('  }');
  }
  notes(m.foot, '  ');
  L.push('}');
  return L.join('\n') + '\n';
}


if (typeof module !== 'undefined') module.exports = {printModel, markSrc};
