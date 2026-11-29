// Rubik's Cube solver for make.fun's rubiks-cube-solver-01-run-20261129.
// Written from scratch for this entry: Herbert Kociemba's two-phase algorithm
// (as published by Kociemba and by the cubejs project, MIT) implemented here in
// my own code, with my own table layout and search loop. The solver keeps
// searching after its first solution for shorter ones until a fixed, counted
// node budget is spent, so two runs on the same set write identical bytes:
// it never reads the clock, randomness or the environment as a source of
// variation. One program answers a whole set of 10 cubes within the 60 s wall.
//
// A move is a number 0..17: face * 3 + power, faces U R F D L B, power 0 a
// clockwise quarter turn, 1 a half turn, 2 a counter-clockwise quarter turn
// (the half-turn metric: each counts one move). A cube is kept in cubie form:
// cp/co the 8 corners, ep/eo the 12 edges, in Kociemba's numbering
// (corners URF UFL ULB UBR DFR DLF DBL DRB, edges UR UF UL UB DR DF DL DB FR
// FL BL BR). The facelet string is Kociemba's order, faces U R F D L B.

export const FACES = 'URFDLB';
export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
export const faceOf = (m) => (m / 3) | 0;

// The six face turns as cubie permutations and orientation changes: the cube's
// definition (Kociemba's cube model). A turn maps each cubie position to the
// position its cubie came from, with the orientation twist added.
const BASIC = [
  // U
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

// Facelet positions of each corner and edge (Kociemba's net): the facelet
// indices a corner's / edge's stickers occupy, in the order of its colour
// name (e.g. corner URF's stickers sit on U9, R1, F3).
const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export class Cube {
  constructor() {
    this.cp = [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    // Scratch buffers so a turn allocates nothing: turnFace writes into the
    // spare buffers and swaps them in. Table building turns ~1.4M faces.
    this.cp2 = [0, 1, 2, 3, 4, 5, 6, 7];
    this.co2 = [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep2 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo2 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  // This cube times a face turn (corner and edge parts).
  turnFace(face) {
    const m = BASIC[face];
    const cp = this.cp;
    const co = this.co;
    const ep = this.ep;
    const eo = this.eo;
    const cp2 = this.cp2;
    const co2 = this.co2;
    const ep2 = this.ep2;
    const eo2 = this.eo2;
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp2[to] = cp[from];
      co2[to] = (co[from] + m.co[to]) % 3;
    }
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep2[to] = ep[from];
      eo2[to] = (eo[from] + m.eo[to]) % 2;
    }
    this.cp = cp2;
    this.co = co2;
    this.ep = ep2;
    this.eo = eo2;
    this.cp2 = cp;
    this.co2 = co;
    this.ep2 = ep;
    this.eo2 = eo;
    return this;
  }

  // Applies move number m (face x 3 + power).
  turn(m) {
    for (let k = 0; k <= m % 3; k++) this.turnFace((m / 3) | 0);
    return this;
  }

  apply(moves) {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  toFacelets() {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++)
      for (let n = 0; n < 3; n++)
        out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++)
      for (let n = 0; n < 2; n++)
        out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }

  // The cube a facelet string names, or null when it names none a cube can be in.
  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex(
        (cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j;
      c.co[i] = ori;
    }
    const seenE = new Set();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) {
        j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
        o = 1;
      }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j;
      c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

/** A move string (moves separated by white space) as move numbers, or null when a token is no move. */
export function parseMoves(text) {
  const out = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// ---------------------------------------------------------------- coordinates
//
// The search works on small integer coordinates of the cube instead of the
// cubies themselves (Kociemba's coordinates). Each coordinate has a set/get
// pair on a Cube, and a move table built once from them.
//
//   twist    0..2186   corner orientations (first 7 corners base 3)
//   flip     0..2047   edge orientations (first 11 edges base 2)
//   slice    0..11879  the four middle-slice edges (FR FL BL BR): which 4 of
//                      the 12 edge positions they sit in (495 combinations)
//                      times their order (24 permutations)
//   corners  0..20159  corners URF..DFR: which 6 of the 8 corner positions
//                      they sit in (28 combinations) times their order (720)
//   udEdges  0..20159  edges UR..DF, valid while they sit in the 8 UD edge
//                      positions (28 combinations times 720); outside the
//                      phase-1 subgroup the same get reads up to 665279, so
//                      only subgroup moves ever index this table's rows
//   upEdges  0..1319   edges UR UF UL: which 3 of the 12 edge positions
//                      (220 combinations) times their order (6)
//   dnEdges  0..1319   edges UB DR DF: likewise
//
// Combination ranks use the combinadic: for sorted positions p[0..k-1],
// rank = sum of C(p[i], i+1). Permutation ranks use the Lehmer code.

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const CNK = (n, k) => {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) s = (s * (n - i)) / (i + 1);
  return s;
};

function combRank(pos) {
  let r = 0;
  for (let i = 0; i < pos.length; i++) r += CNK(pos[i], i + 1);
  return r;
}

function combUnrank(rank, k, n) {
  const pos = new Array(k);
  for (let i = k - 1; i >= 0; i--) {
    let p = i; // smallest p with C(p, i+1) > rank, minus one
    while (CNK(p + 1, i + 1) <= rank) p++;
    pos[i] = p;
    rank -= CNK(p, i + 1);
  }
  return pos;
}

function permRank(arr) {
  let r = 0;
  for (let i = 0; i < arr.length; i++) {
    let c = 0;
    for (let j = i + 1; j < arr.length; j++) if (arr[j] < arr[i]) c++;
    r += c * FACT[arr.length - 1 - i];
  }
  return r;
}

function permUnrank(rank, n) {
  const pool = [];
  for (let i = 0; i < n; i++) pool.push(i);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const k = (rank / f) | 0;
    rank -= k * f;
    out[i] = pool.splice(k, 1)[0];
  }
  return out;
}

const COORD = {
  twist: {
    set(c, v) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        c.co[i] = v % 3;
        v = (v / 3) | 0;
        parity += c.co[i];
      }
      c.co[7] = (3 - (parity % 3)) % 3;
      return c;
    },
    get(c) {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + c.co[i];
      return v;
    },
  },
  flip: {
    set(c, v) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        c.eo[i] = v % 2;
        v = (v / 2) | 0;
        parity += c.eo[i];
      }
      c.eo[11] = (2 - (parity % 2)) % 2;
      return c;
    },
    get(c) {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + c.eo[i];
      return v;
    },
  },
  // The four slice edges (values 8..11) among the 12 edge positions. The
  // combination is ranked from the far end, so the solved cube -- slice
  // edges in the last four positions -- reads 0, as the pruning tables
  // assume: combination = 494 - combinadic rank.
  slice: {
    set(c, v) {
      const comb = N_SLICE_COMB - 1 - ((v / 24) | 0);
      const perm = v % 24;
      const pos = combUnrank(comb, 4, 12);
      const order = permUnrank(perm, 4);
      let u = 0;
      for (let i = 0; i < 12; i++) {
        const at = pos.indexOf(i);
        c.ep[i] = at >= 0 ? 8 + order[at] : u++;
      }
      return c;
    },
    get(c) {
      const pos = [];
      const vals = [];
      for (let i = 0; i < 12; i++) {
        if (c.ep[i] >= 8) {
          pos.push(i);
          vals.push(c.ep[i] - 8);
        }
      }
      return (N_SLICE_COMB - 1 - combRank(pos)) * 24 + permRank(vals);
    },
  },
  // Corners 0..5 (URF UFL ULB UBR DFR DLF) among the 8 corner positions.
  corners: {
    set(c, v) {
      const comb = (v / 720) | 0;
      const perm = v % 720;
      const pos = combUnrank(comb, 6, 8);
      const order = permUnrank(perm, 6);
      let u = 6;
      for (let i = 0; i < 8; i++) {
        const at = pos.indexOf(i);
        c.cp[i] = at >= 0 ? order[at] : u++;
      }
      return c;
    },
    get(c) {
      const pos = [];
      const vals = [];
      for (let i = 0; i < 8; i++) {
        if (c.cp[i] < 6) {
          pos.push(i);
          vals.push(c.cp[i]);
        }
      }
      return combRank(pos) * 720 + permRank(vals);
    },
  },
  // Edges 0..5 (UR UF UL UB DR DF). set() only for subgroup states, where
  // they sit in the 8 UD positions; get() reads any cube (up to 665279).
  udEdges: {
    set(c, v) {
      const comb = (v / 720) | 0;
      const perm = v % 720;
      const pos = combUnrank(comb, 6, 8);
      const order = permUnrank(perm, 6);
      let u = 6;
      for (let i = 0; i < 12; i++) {
        const at = pos.indexOf(i);
        c.ep[i] = at >= 0 ? order[at] : u++;
      }
      return c;
    },
    get(c) {
      const pos = [];
      const vals = [];
      for (let i = 0; i < 12; i++) {
        // The lower bound matters: the merge table builds cubes whose
        // unfilled positions read -1, and -1 < 6 would count as an edge.
        if (c.ep[i] >= 0 && c.ep[i] < 6) {
          pos.push(i);
          vals.push(c.ep[i]);
        }
      }
      return combRank(pos) * 720 + permRank(vals);
    },
  },
  // Edges 0..2 (UR UF UL); the other positions read -1 (used for the merge).
  upEdges: {
    set(c, v) {
      const comb = (v / 6) | 0;
      const perm = v % 6;
      const pos = combUnrank(comb, 3, 12);
      const order = permUnrank(perm, 3);
      for (let i = 0; i < 12; i++) c.ep[i] = -1;
      for (let i = 0; i < 3; i++) c.ep[pos[i]] = order[i];
      return c;
    },
    get(c) {
      const pos = [];
      const vals = [];
      for (let i = 0; i < 12; i++) {
        if (c.ep[i] >= 0 && c.ep[i] < 3) {
          pos.push(i);
          vals.push(c.ep[i]);
        }
      }
      return combRank(pos) * 6 + permRank(vals);
    },
  },
  // Edges 3..5 (UB DR DF); the other positions read -1.
  dnEdges: {
    set(c, v) {
      const comb = (v / 6) | 0;
      const perm = v % 6;
      const pos = combUnrank(comb, 3, 12);
      const order = permUnrank(perm, 3);
      for (let i = 0; i < 12; i++) c.ep[i] = -1;
      for (let i = 0; i < 3; i++) c.ep[pos[i]] = 3 + order[i];
      return c;
    },
    get(c) {
      const pos = [];
      const vals = [];
      for (let i = 0; i < 12; i++) {
        if (c.ep[i] >= 3 && c.ep[i] < 6) {
          pos.push(i);
          vals.push(c.ep[i] - 3);
        }
      }
      return combRank(pos) * 6 + permRank(vals);
    },
  },
};

// Exported for the test harness only; the entry point (main.ts) does not use it.
export { COORD };

// The parity (even/odd) of a corner permutation: inversions mod 2.
function cornerParity(cube) {
  let s = 0;
  for (let i = 7; i >= 1; i--)
    for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
}

// ---------------------------------------------------------------- tables

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 11880; // 495 combinations x 24 permutations
const N_SLICE_COMB = 495;
const N_SLICE_PERM = 24;
const N_CORNERS = 20160;
const N_UDEDGES = 20160;
const N_UPEDGES = 1320;
const N_DNEDGES = 1320;

// Phase 2's moves: U U2 U' R2 F2 D D2 D' L2 B2 (moves 0,1,2,4,7,9,10,11,13,16).
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

// The moves allowed after a move of face f: never the same face twice
// running, and two opposite faces only in the order U D, R L, F B, so the
// same state is never reached by commuting an opposite pair both ways round.
function nextMoves(last, moves) {
  const out = [];
  for (const m of moves) {
    const face = faceOf(m);
    if (last === 6 || (face !== last && face !== last - 3)) out.push(m);
  }
  return Int8Array.from(out);
}
const NEXT1 = Array.from({ length: 7 }, (_, last) =>
  nextMoves(last, Array.from({ length: 18 }, (_, m) => m)));
const NEXT2 = Array.from({ length: 7 }, (_, last) => nextMoves(last, MOVES2));

const T = {};

// Exported for the test harness only; the entry point (main.ts) does not use it.
export function tables() {
  return T;
}

// A move table for one coordinate: table[i * 18 + m] is the coordinate after
// move m from a cube whose coordinate is i. Built by setting a representative
// cube and turning each face three times (quarter, half, counter-quarter).
function moveTable(coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let face = 0; face < 6; face++) {
      for (let k = 0; k < 3; k++) {
        cube.turnFace(face);
        table[i * 18 + face * 3 + k] = COORD[coord].get(cube);
      }
      cube.turnFace(face);
    }
  }
  return table;
}

// Breadth-first distances from 0 over a product of two coordinates: state
// a*nB + b, with moveA/moveB the two coordinates' move tables. Queue-based:
// each state is expanded once, and the transition is inlined (no closure per
// step) because this runs over a million states.
function pruningTablePair(nA, nB, moveA, moveB, moves) {
  const size = nA * nB;
  const dist = new Uint8Array(size).fill(255);
  dist[0] = 0;
  const queue = new Int32Array(size);
  queue[0] = 0;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const s = queue[head++];
    const d = dist[s];
    const a = (s / nB) | 0;
    const b = s % nB;
    const aBase = a * 18;
    const bBase = b * 18;
    for (let k = 0; k < moves.length; k++) {
      const m = moves[k];
      const t = moveA[aBase + m] * nB + moveB[bBase + m];
      if (dist[t] === 255) {
        dist[t] = d + 1;
        queue[tail++] = t;
      }
    }
  }
  return dist;
}

// Breadth-first distances from 0 over a permutation coordinate, a slice
// permutation and a parity bit: state (c*24 + s)*2 + p, moves restricted to
// the subgroup. slicePerm is the slice permutation's own move table.
function pruningTablePhase2(nC, moveC, slicePerm, parityFlip, moves) {
  const size = nC * 24 * 2;
  const dist = new Uint8Array(size).fill(255);
  dist[0] = 0;
  const queue = new Int32Array(size);
  queue[0] = 0;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const s = queue[head++];
    const d = dist[s];
    const p = s & 1;
    const t0 = s >> 1;
    const c = (t0 / 24) | 0;
    const sl = t0 % 24;
    const cBase = c * 18;
    const slBase = sl * 18;
    for (let k = 0; k < moves.length; k++) {
      const m = moves[k];
      const t = (moveC[cBase + m] * 24 + slicePerm[slBase + m]) * 2 + (p ^ parityFlip[m]);
      if (dist[t] === 255) {
        dist[t] = d + 1;
        queue[tail++] = t;
      }
    }
  }
  return dist;
}

export function initTables() {
  if (T.ready) return;
  T.twist = moveTable('twist', N_TWIST);
  T.flip = moveTable('flip', N_FLIP);
  T.slice = moveTable('slice', N_SLICE);
  T.corners = moveTable('corners', N_CORNERS);
  T.udEdges = moveTable('udEdges', N_UDEDGES);
  T.upEdges = moveTable('upEdges', N_UPEDGES);
  T.dnEdges = moveTable('dnEdges', N_DNEDGES);

  // Whether a move flips the corner parity (an odd permutation of corners):
  // a quarter turn's parity, doubled for a half turn, tripled for a counter
  // turn, so each of the 18 moves is measured on its own.
  T.parityFlip = new Uint8Array(18);
  {
    const c = new Cube();
    for (let m = 0; m < 18; m++) {
      c.cp = [0, 1, 2, 3, 4, 5, 6, 7];
      c.turn(m);
      T.parityFlip[m] = cornerParity(c);
    }
  }

  // The slice combination after a move depends only on the combination
  // before it (a move permutes edge positions), so a 495 x 18 table.
  T.sliceComb = new Int32Array(N_SLICE_COMB * 18);
  for (let s = 0; s < N_SLICE_COMB; s++)
    for (let m = 0; m < 18; m++)
      T.sliceComb[s * 18 + m] = ((T.slice[s * 24 * 18 + m] / N_SLICE_PERM) | 0);

  // Phase-1 subgroup distances: the moves to orient every corner / every
  // edge / bring the slice edges home, each combined with the slice.
  const all18 = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = pruningTablePair(N_TWIST, N_SLICE_COMB, T.twist, T.sliceComb, all18);
  T.sliceFlip = pruningTablePair(N_FLIP, N_SLICE_COMB, T.flip, T.sliceComb, all18);

  // The merge table: a subgroup state's UD-edge coordinate from its two
  // three-edge coordinates. Only the 336 values each coordinate takes inside
  // the subgroup are ever looked up (the three edges sit in UD positions).
  T.merge = new Int32Array(336 * 336);
  {
    const a = new Cube();
    const b = new Cube();
    for (let x = 0; x < 336; x++) {
      for (let y = 0; y < 336; y++) {
        COORD.upEdges.set(a, x);
        COORD.dnEdges.set(b, y);
        let bad = false;
        for (let i = 0; i < 8; i++) {
          if (a.ep[i] !== -1) {
            if (b.ep[i] !== -1) {
              bad = true;
              break;
            }
            b.ep[i] = a.ep[i];
          }
        }
        T.merge[x * 336 + y] = bad ? -1 : COORD.udEdges.get(b);
      }
    }
  }

  // Phase-2 subgroup distances: corner permutation, UD-edge permutation and
  // slice permutation, each combined with the corner parity (a subgroup move
  // can flip it, so the distance depends on it).
  // The slice permutation's own move table inside the subgroup (slice edges
  // home: combination 0), for the phase-2 distances below.
  const slicePerm2 = new Int32Array(N_SLICE_PERM * 18);
  for (let s = 0; s < N_SLICE_PERM; s++)
    for (let m = 0; m < 18; m++)
      slicePerm2[s * 18 + m] = T.slice[s * 18 + m] % N_SLICE_PERM;
  T.sliceCornersParity = pruningTablePhase2(N_CORNERS, T.corners, slicePerm2, T.parityFlip, MOVES2);
  T.sliceUdEdgesParity = pruningTablePhase2(N_UDEDGES, T.udEdges, slicePerm2, T.parityFlip, MOVES2);
  T.ready = true;
}

// ---------------------------------------------------------------- the search
//
// Two phases. Phase 1 searches by iterative deepening for a sequence that
// brings the cube into the subgroup <U, D, R2, F2, L2, B2> (every corner and
// edge oriented, the slice edges home); phase 2 finishes inside the subgroup
// with its ten moves. Both phases are depth-first with a pruning table as the
// admissible heuristic, so the first solution found for a given pair of
// depths is the shortest for those depths. The search keeps its best
// solution and goes on looking for a strictly shorter one until the counted
// node budget is spent, so more budget means shorter answers, never
// different answers for the same budget.

const MAX_LENGTH = 22;

export function solveCube(cube, nodeBudget) {
  initTables();
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const sliceFull0 = COORD.slice.get(cube);
  const slice0 = (sliceFull0 / N_SLICE_PERM) | 0;
  const parity0 = cornerParity(cube);
  const corners0 = COORD.corners.get(cube);
  const slice0perm = sliceFull0 % N_SLICE_PERM;
  const up0 = COORD.upEdges.get(cube);
  const dn0 = COORD.dnEdges.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = MAX_LENGTH + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[flip * N_SLICE_COMB + slice], T.sliceTwist[twist * N_SLICE_COMB + slice]);
  const dist2 = (ud, co, slicePerm, parity) =>
    Math.max(
      T.sliceUdEdgesParity[(ud * N_SLICE_PERM + slicePerm) * 2 + parity],
      T.sliceCornersParity[(co * N_SLICE_PERM + slicePerm) * 2 + parity],
    );

  function phase2(depth, togo, ud, co, sliceFull, parity, last) {
    if (++spent > nodeBudget) {
      stop = true;
      return false;
    }
    const d = dist2(ud, co, sliceFull % N_SLICE_PERM, parity);
    if (togo === 0) return d === 0;
    if (d > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          togo - 1,
          T.udEdges[ud * 18 + m],
          T.corners[co * 18 + m],
          T.slice[sliceFull * 18 + m],
          parity ^ T.parityFlip[m],
          faceOf(m),
        )
      )
        return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let co = corners0;
    let sliceFull = sliceFull0;
    let parity = parity0;
    let up = up0;
    let dn = dn0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      co = T.corners[co * 18 + m];
      sliceFull = T.slice[sliceFull * 18 + m];
      parity ^= T.parityFlip[m];
      up = T.upEdges[up * 18 + m];
      dn = T.dnEdges[dn * 18 + m];
    }
    // Inside the subgroup the three edges of each coordinate sit in UD
    // positions, so both indices are under 336 and the merge applies.
    if (up >= 336 || dn >= 336) return;
    const ud = T.merge[up * 336 + dn];
    if (ud < 0) return;
    const last = d1 === 0 ? 6 : faceOf(path[d1 - 1]);
    const d2min = dist2(ud, co, sliceFull % N_SLICE_PERM, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, ud, co, sliceFull, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodeBudget) {
      stop = true;
      return;
    }
    if (togo === 0) {
      // A phase-1 solution ending in a subgroup move is the same G1 state a
      // shorter phase-1 path reaches with that move counted in phase 2, so
      // only paths ending outside the subgroup start phase 2 here.
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]]))
        startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(
        depth + 1,
        togo - 1,
        T.flip[flip * 18 + m],
        T.twist[twist * 18 + m],
        T.sliceComb[slice * 18 + m],
        faceOf(m),
      );
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodeBudget) };
}

// The first solution only (cubejs's solve() behaviour): used as a fallback
// when the improving search somehow finds nothing within its budget.
export function firstSolution(cube, nodeBudget) {
  initTables();
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const sliceFull0 = COORD.slice.get(cube);
  const slice0 = (sliceFull0 / N_SLICE_PERM) | 0;
  const parity0 = cornerParity(cube);
  const corners0 = COORD.corners.get(cube);
  const up0 = COORD.upEdges.get(cube);
  const dn0 = COORD.dnEdges.get(cube);

  const path = new Int8Array(64);
  let found = null;
  let spent = 0;
  let stop = false;

  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[flip * N_SLICE_COMB + slice], T.sliceTwist[twist * N_SLICE_COMB + slice]);
  const dist2 = (ud, co, slicePerm, parity) =>
    Math.max(
      T.sliceUdEdgesParity[(ud * N_SLICE_PERM + slicePerm) * 2 + parity],
      T.sliceCornersParity[(co * N_SLICE_PERM + slicePerm) * 2 + parity],
    );

  function phase2(depth, togo, ud, co, sliceFull, parity, last) {
    if (++spent > nodeBudget) {
      stop = true;
      return false;
    }
    const d = dist2(ud, co, sliceFull % N_SLICE_PERM, parity);
    if (togo === 0) return d === 0;
    if (d > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          togo - 1,
          T.udEdges[ud * 18 + m],
          T.corners[co * 18 + m],
          T.slice[sliceFull * 18 + m],
          parity ^ T.parityFlip[m],
          faceOf(m),
        )
      )
        return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let co = corners0;
    let sliceFull = sliceFull0;
    let parity = parity0;
    let up = up0;
    let dn = dn0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      co = T.corners[co * 18 + m];
      sliceFull = T.slice[sliceFull * 18 + m];
      parity ^= T.parityFlip[m];
      up = T.upEdges[up * 18 + m];
      dn = T.dnEdges[dn * 18 + m];
    }
    if (up >= 336 || dn >= 336) return false;
    const ud = T.merge[up * 336 + dn];
    if (ud < 0) return false;
    const last = d1 === 0 ? 6 : faceOf(path[d1 - 1]);
    const d2min = dist2(ud, co, sliceFull % N_SLICE_PERM, parity);
    for (let d2 = d2min; d1 + d2 <= MAX_LENGTH; d2++) {
      if (phase2(d1, d2, ud, co, sliceFull, parity, last)) {
        found = Array.from(path.subarray(0, d1 + d2));
        return true;
      }
      if (stop) return true;
    }
    return false;
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodeBudget) {
      stop = true;
      return;
    }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]]))
        return startPhase2(depth);
      return false;
    }
    if (dist1(flip, twist, slice) > togo) return false;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase1(
          depth + 1,
          togo - 1,
          T.flip[flip * 18 + m],
          T.twist[twist * 18 + m],
          T.sliceComb[slice * 18 + m],
          faceOf(m),
        )
      )
        return true;
      if (stop) return true;
    }
    return false;
  }

  for (let d1 = 0; d1 <= MAX_LENGTH && !stop && found === null; d1++)
    phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: found, nodes: Math.min(spent, nodeBudget) };
}
