// Fastest Top-10 Word Frequency Sprint in Node (make.fun)
// Reads /input/<id>.in (latin1), writes the 10 most frequent a-z words
// to /output/<id>.out as "<word> <count>", count descending then word
// ascending. Two counting paths chosen by sampled average word length:
//  - short words: one classify-per-byte scan + Map counting;
//  - long words: native regex tokenisation + Map counting.
// Top 10 is maintained incrementally over the distinct words.
import fs from 'node:fs';
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
const text = fs.readFileSync(inDir + '/' + name, 'latin1');
const n = text.length;
const counts = new Map();

// Sample the first bytes: average letters per word picks the path.
const m = n < 4096 ? n : 4096;
let letters = 0, words = 0, inW = false;
for (let i = 0; i < m; i++) {
  const c = text.charCodeAt(i);
  if (c >= 97 && c <= 122) { letters++; if (!inW) { words++; inW = true; } }
  else inW = false;
}

if (words && letters / words > 12) {
  const ws = text.match(/[a-z]+/g);
  if (ws) for (let k = 0; k < ws.length; k++) {
    const w = ws[k];
    counts.set(w, (counts.get(w) | 0) + 1);
  }
} else {
  let s = -1;
  for (let i = 0; i < n; i++) {
    const c = text.charCodeAt(i);
    if (c >= 97 && c <= 122) {
      if (s < 0) s = i;
    } else if (s >= 0) {
      const w = text.slice(s, i);
      counts.set(w, (counts.get(w) | 0) + 1);
      s = -1;
    }
  }
  if (s >= 0) {
    const w = text.slice(s, n);
    counts.set(w, (counts.get(w) | 0) + 1);
  }
}

// Keep the best ten: count desc, then word asc (string compare on
// one-byte latin1 words is byte order, prefix word first).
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

let out = '';
for (let k = 0; k < top.length; k++) out += top[k][0] + ' ' + top[k][1] + '\n';
fs.writeFileSync(outDir + '/' + name.slice(0, name.length - 2) + 'out', out);
