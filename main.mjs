// Fastest Top-10 Word Frequency Sprint in Node (make.fun)
// Reads /input/<id>.in, writes the 10 most frequent a-z words to
// /output/<id>.out as "<word> <count>", count descending then word
// ascending (byte order, prefix word first). The first bytes are sampled:
// long-word texts take a native regex + Map path; everything else takes a
// single byte scan feeding an FNV-1a hash table over the raw buffer
// (full byte comparison on key hits), then an incremental top 10.
import fs from 'node:fs';
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
const buf = fs.readFileSync(inDir + '/' + name);
const n = buf.length;

// Sample the first bytes: long-word texts tokenise faster natively.
const m = n < 4096 ? n : 4096;
let letters = 0, words = 0, inW = false;
for (let i = 0; i < m; i++) {
  const c = buf[i];
  if (c >= 97 && c <= 122) { letters++; if (!inW) { words++; inW = true; } }
  else inW = false;
}

let out = '';
if (words && letters / words > 12) {
  const text = buf.toString('latin1');
  const counts = new Map();
  const ws = text.match(/[a-z]+/g);
  if (ws) for (let k = 0; k < ws.length; k++) {
    const w = ws[k];
    counts.set(w, (counts.get(w) | 0) + 1);
  }
  const top = [];
  counts.forEach((c, w) => {
    if (top.length === 10) {
      const last = top[9];
      if (c < last[1] || (c === last[1] && w > last[0])) return;
    }
    let p = top.length < 10 ? top.length : 9;
    while (p > 0) {
      const prev = top[p - 1];
      if (c > prev[1] || (c === prev[1] && w < prev[0])) { top[p] = prev; p--; }
      else break;
    }
    top[p] = [w, c];
  });
  for (let k = 0; k < top.length; k++) out += top[k][0] + ' ' + top[k][1] + '\n';
} else {
  let cap = 4096;
  while (cap < n >> 2 && cap < 524288) cap <<= 1;
  const mask = cap - 1;
  const starts = new Int32Array(cap).fill(-1);
  const lens = new Int32Array(cap);
  const cnts = new Int32Array(cap);
  const keys = new Uint32Array(cap);
  const order = new Int32Array(cap);
  let distinct = 0;
  let s = -1, h = 0;
  for (let i = 0; i < n; i++) {
    const c = buf[i];
    if (c >= 97 && c <= 122) {
      if (s < 0) { s = i; h = 2166136261; }
      h = Math.imul(h ^ c, 16777619);
    } else if (s >= 0) {
      const len = i - s;
      const key = h >>> 0;
      let idx = key & mask;
      for (;;) {
        const st = starts[idx];
        if (st < 0) { starts[idx] = s; lens[idx] = len; cnts[idx] = 1; keys[idx] = key; order[distinct++] = idx; break; }
        if (keys[idx] === key && lens[idx] === len) {
          let eq;
          if (len > 16) eq = buf.compare(buf, st, st + len, s, s + len) === 0;
          else { eq = true; for (let j = 0; j < len; j++) if (buf[st + j] !== buf[s + j]) { eq = false; break; } }
          if (eq) { cnts[idx]++; break; }
        }
        idx = (idx + 1) & mask;
      }
      s = -1;
    }
  }
  if (s >= 0) {
    const len = n - s;
    const key = h >>> 0;
    let idx = key & mask;
    for (;;) {
      const st = starts[idx];
      if (st < 0) { starts[idx] = s; lens[idx] = len; cnts[idx] = 1; keys[idx] = key; order[distinct++] = idx; break; }
      if (keys[idx] === key && lens[idx] === len) {
        let eq;
        if (len > 16) eq = buf.compare(buf, st, st + len, s, s + len) === 0;
        else { eq = true; for (let j = 0; j < len; j++) if (buf[st + j] !== buf[s + j]) { eq = false; break; } }
        if (eq) { cnts[idx]++; break; }
      }
      idx = (idx + 1) & mask;
    }
  }
  const tS = new Int32Array(10), tL = new Int32Array(10), tC = new Int32Array(10);
  let tn = 0;
  for (let k = 0; k < distinct; k++) {
    const idx = order[k];
    const st = starts[idx], c = cnts[idx], len = lens[idx];
    if (tn === 10 && c < tC[9]) continue;
    let p = tn < 10 ? tn : 9;
    while (p > 0) {
      const pc = tC[p - 1];
      if (c > pc) { tS[p] = tS[p - 1]; tL[p] = tL[p - 1]; tC[p] = pc; p--; continue; }
      if (c === pc) {
        const aL = len, bS = tS[p - 1], bL = tL[p - 1];
        const mm = aL < bL ? aL : bL;
        let less = aL < bL;
        for (let j = 0; j < mm; j++) { const d = buf[st + j] - buf[bS + j]; if (d) { less = d < 0; break; } }
        if (less) { tS[p] = tS[p - 1]; tL[p] = tL[p - 1]; tC[p] = pc; p--; continue; }
      }
      break;
    }
    if (p === 9 && tn === 10 && c === tC[9]) {
      // candidate ties the 10th and did not move up: keep only if it is smaller
      const bS = tS[9], bL = tL[9];
      const mm = len < bL ? len : bL;
      let less = len < bL;
      for (let j = 0; j < mm; j++) { const d = buf[st + j] - buf[bS + j]; if (d) { less = d < 0; break; } }
      if (!less) continue;
    }
    tS[p] = st; tL[p] = len; tC[p] = c;
    if (tn < 10) tn++;
  }
  for (let k = 0; k < tn; k++) out += buf.toString('latin1', tS[k], tS[k] + tL[k]) + ' ' + tC[k] + '\n';
}
fs.writeFileSync(outDir + '/' + name.slice(0, name.length - 2) + 'out', out);
