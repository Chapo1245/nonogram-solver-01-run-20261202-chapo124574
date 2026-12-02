// Nonogram solver: exact line solving by DP + propagation + probing + backtracking.
// Node 22, built-ins only. Deterministic: the search budget is counted in work
// units (line solves), never in wall-clock time, so two runs write identical bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const IN = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const U = 0, E = 1, F = 2; // unknown, empty, filled

let work = 0; // deterministic work counter (one unit per line solve / branch)
let workLimit = 0; // per-puzzle cap, set by the driver before each puzzle

function parsePuzzle(text) {
  const lines = text.trim().split('\n');
  const [w, h] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(' ').map(Number));
  return { w, h, rows: lines.slice(1, 1 + h).map(clue), cols: lines.slice(1 + h, 1 + h + w).map(clue) };
}

// Exact line solve. known: Int8Array length n (U/E/F), clue: block lengths.
// Returns an Int8Array of forced values (0 = not forced, else E/F), or null when
// no placement of the blocks is consistent with the known cells.
// Method: forward table Fw[i][p] = first i blocks fit in [0,p) with every cell
// decided; backward table Bw[i][p] = blocks i.. fit in [p,n). Both are built in
// O(k*n) with a running OR. A cell is forced filled iff it is covered by some
// feasible placement and by no feasible placement that leaves it empty, and
// vice versa for forced empty.
function lineSolve(known, clue) {
  const n = known.length, k = clue.length;
  work++;
  const pf = new Int32Array(n + 1), pe = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) {
    pf[i + 1] = pf[i] + (known[i] === F ? 1 : 0);
    pe[i + 1] = pe[i] + (known[i] === E ? 1 : 0);
  }
  const noF = (a, b) => pf[b] - pf[a] === 0;
  const noE = (a, b) => pe[b] - pe[a] === 0;
  const Fw = [];
  for (let i = 0; i <= k; i++) Fw.push(new Uint8Array(n + 1));
  for (let p = 0; p <= n; p++) Fw[0][p] = noF(0, p) ? 1 : 0;
  for (let i = 0; i < k; i++) {
    const b = clue[i];
    let run = 0;
    for (let p = 0; p <= n; p++) {
      if (p > 0 && known[p - 1] === F) run = 0;
      const s = p - b;
      if (s >= 0) {
        const pre = s === 0 ? (i === 0 ? 1 : 0) : (Fw[i][s - 1] && known[s - 1] !== F ? 1 : 0);
        if (pre && noE(s, p)) run = 1;
      }
      Fw[i + 1][p] = run;
    }
  }
  if (!Fw[k][n]) return null;
  const Bw = [];
  for (let i = 0; i <= k; i++) Bw.push(new Uint8Array(n + 2));
  for (let p = 0; p <= n + 1; p++) Bw[k][p] = p > n ? 1 : (noF(p, n) ? 1 : 0);
  for (let i = k - 1; i >= 0; i--) {
    const b = clue[i];
    let run = 0;
    for (let p = n; p >= 0; p--) {
      if (known[p] === F) run = 0;
      const e = p + b;
      if (e <= n && noE(p, e) && (e === n || known[e] !== F) && Bw[i + 1][e + 1]) run = 1;
      Bw[i][p] = run;
    }
  }
  const forced = new Int8Array(n);
  const diff = new Int32Array(n + 1);
  for (let i = 0; i < k; i++) {
    const b = clue[i];
    for (let s = 0; s + b <= n; s++) {
      const e = s + b;
      const pre = s === 0 ? (i === 0 ? 1 : 0) : (Fw[i][s - 1] && known[s - 1] !== F ? 1 : 0);
      if (pre && noE(s, e) && (e === n || known[e] !== F) && Bw[i + 1][e + 1]) {
        diff[s]++;
        diff[e]--;
      }
    }
  }
  let cov = 0;
  for (let c = 0; c < n; c++) {
    cov += diff[c];
    const canFill = cov > 0;
    let canEmpty = false;
    if (known[c] !== F) {
      for (let i = 0; i <= k; i++) {
        if (Fw[i][c] && Bw[i][c + 1]) { canEmpty = true; break; }
      }
    }
    if (!canFill && !canEmpty) return null;
    if (canFill && !canEmpty) forced[c] = F;
    else if (canEmpty && !canFill) forced[c] = E;
  }
  return forced;
}

// Propagate line solving to a fixed point, re-solving only lines whose crossing
// line changed (dirty queue). Returns 'solved' | 'stalled' | 'contra'. Mutates g.
function propagate(g, w, h, rows, cols) {
  const line = new Int8Array(Math.max(w, h));
  const dR = new Uint8Array(h).fill(1);
  const dC = new Uint8Array(w).fill(1);
  let changed = true;
  while (changed) {
    changed = false;
    for (let y = 0; y < h; y++) {
      if (!dR[y]) continue;
      dR[y] = 0;
      for (let x = 0; x < w; x++) line[x] = g[y * w + x];
      const f = lineSolve(line.subarray(0, w), rows[y]);
      if (!f) return 'contra';
      for (let x = 0; x < w; x++) {
        if (f[x] && g[y * w + x] === U) { g[y * w + x] = f[x]; dC[x] = 1; changed = true; }
      }
    }
    for (let x = 0; x < w; x++) {
      if (!dC[x]) continue;
      dC[x] = 0;
      for (let y = 0; y < h; y++) line[y] = g[y * w + x];
      const f = lineSolve(line.subarray(0, h), cols[x]);
      if (!f) return 'contra';
      for (let y = 0; y < h; y++) {
        if (f[y] && g[y * w + x] === U) { g[y * w + x] = f[y]; dR[y] = 1; changed = true; }
      }
    }
    if (work > workLimit) return 'stalled';
  }
  for (let i = 0; i < w * h; i++) if (g[i] === U) return 'stalled';
  return 'solved';
}

// The most constrained line with unknown cells: smallest slack
// (n - blocks - gaps), tie-broken by fewest unknowns, rows first, lowest index.
// Returns {isRow, idx, clue, cells} where cells lists the unknown positions.
function pickLine(g, w, h, rows, cols) {
  let best = null;
  for (let y = 0; y < h; y++) {
    const clue = rows[y];
    let sum = clue.length - 1, unk = 0;
    const cells = [];
    for (let i = 0; i < clue.length; i++) sum += clue[i];
    for (let x = 0; x < w; x++) if (g[y * w + x] === U) { unk++; cells.push(x); }
    if (!unk) continue;
    const slack = w - sum;
    if (!best || slack < best.slack || (slack === best.slack && unk < best.unk)) {
      best = { isRow: true, idx: y, clue, cells, slack, unk };
    }
  }
  for (let x = 0; x < w; x++) {
    const clue = cols[x];
    let sum = clue.length - 1, unk = 0;
    const cells = [];
    for (let i = 0; i < clue.length; i++) sum += clue[i];
    for (let y = 0; y < h; y++) if (g[y * w + x] === U) { unk++; cells.push(y); }
    if (!unk) continue;
    const slack = h - sum;
    if (!best || slack < best.slack || (slack === best.slack && unk < best.unk)) {
      best = { isRow: false, idx: x, clue, cells, slack, unk };
    }
  }
  return best;
}

function setCell(g, w, L, pos, v) {
  if (L.isRow) g[L.idx * w + pos] = v;
  else g[pos * w + L.idx] = v;
}

// Backtracking search: propagate, then probe the most constrained line (trying
// both values of its unknown cells — a contradiction on one side forces the
// other), then branch on a single cell. Returns true when g holds a solution.
function search(g, w, h, rows, cols, depth) {
  for (;;) {
    if (work > workLimit || depth > 500) return false;
    const st = propagate(g, w, h, rows, cols);
    if (st === 'contra' || work > workLimit) return false;
    if (st === 'solved') return true;
    // Probing: at most 12 cells of the most constrained line, stop the round
    // after 6 forced cells. Each probe is independent given the current state.
    const L = pickLine(g, w, h, rows, cols);
    if (!L) return false;
    const found = [];
    let attempts = 0;
    for (const pos of L.cells) {
      if (found.length >= 6 || attempts >= 24 || work > workLimit) break;
      for (const v of [F, E]) {
        attempts++;
        const g2 = g.slice();
        setCell(g2, w, L, pos, v);
        const r = propagate(g2, w, h, rows, cols);
        if (r === 'solved') { g.set(g2); return true; }
        if (r === 'contra') { found.push([pos, v === F ? E : F]); break; }
        if (work > workLimit) return false;
      }
    }
    if (found.length) {
      for (const [pos, v] of found) setCell(g, w, L, pos, v);
      continue;
    }
    break;
  }
  // Branch on the first unknown cell of the most constrained line.
  const L = pickLine(g, w, h, rows, cols);
  if (!L) return false;
  const pos = L.cells[0];
  for (const v of [F, E]) {
    work++;
    const g2 = g.slice();
    setCell(g2, w, L, pos, v);
    if (search(g2, w, h, rows, cols, depth + 1)) { g.set(g2); return true; }
    if (work > workLimit) return false;
  }
  return false;
}

function solvePuzzle(p) {
  const { w, h, rows, cols } = p;
  const g = new Int8Array(w * h);
  const startWork = work;
  // Flat deterministic work budget per puzzle. The practice set shows the
  // small puzzles solve in <1k work while the large random ones stay in the
  // frozen regime (line solving determines ~0.1% of cells, single guesses do
  // not cascade), so a large budget only burns wall time without solving
  // them; a small budget fails fast and keeps the whole set far under the
  // 60 s wall on any machine. Calibrated on the practice set.
  workLimit = startWork + 15000;
  const ok = search(g, w, h, rows, cols, 0);
  return { g, ok, workUsed: work - startWork };
}

function main() {
  const ids = readdirSync(IN).sort();
  for (const id of ids) {
    const p = parsePuzzle(readFileSync(join(IN, id, 'puzzle.txt'), 'utf8'));
    const { g } = solvePuzzle(p);
    const lines = [];
    for (let y = 0; y < p.h; y++) {
      let s = '';
      for (let x = 0; x < p.w; x++) s += g[y * p.w + x] === F ? '#' : '.';
      lines.push(s);
    }
    mkdirSync(join(OUT, id), { recursive: true });
    writeFileSync(join(OUT, id, 'solution.txt'), lines.join('\n') + '\n');
  }
}

main();
