// Rubik's Cube solver entry for make.fun's rubiks-cube-solver-01-run-20261129.
// Node 22 runs `node /bot/main.ts`: it reads every instance's cube.txt under
// /input/<id>/ and writes its answer as /output/<id>/solution.txt, creating
// /output/<id>/ itself. Local run on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The solver is Kociemba's two-phase algorithm (solver.mjs, written for this
// entry): it keeps searching after its first solution for shorter ones until
// a fixed, counted node budget per cube is spent. The budget is counted in
// search nodes, never in wall-clock time, so two executions on the same set
// write the same bytes. A cube that somehow finds nothing within its budget
// falls back to a first-solution search, and one that cannot be read at all
// still gets an (empty, validly formatted) answer file, so one bad instance
// never takes the other nine down with it.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, firstSolution, moveName, solveCube } from './solver.mjs';

// Search nodes spent per cube, looking for shorter solutions after the
// first one. Tuned so a set of 10 cubes finishes well inside the 60 s wall
// on one CPU: table build is about two seconds, the rest is search. 25M
// nodes a cube runs a set in ~25 s locally and scores ~660,000 on the
// practice set (house baseline: 564,967); a much larger budget gains almost
// nothing (30M: ~662,000) and risks the wall on a slower CPU.
const NODES_PER_CUBE = 25000000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

for (const id of readdirSync(I).sort()) {
  let line = '\n';
  try {
    const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
    if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
    let { moves } = solveCube(cube, NODES_PER_CUBE);
    if (moves === null) moves = firstSolution(cube, NODES_PER_CUBE).moves;
    if (moves === null) throw new Error(`no solution found for ${id}`);
    line = moves.map(moveName).join(' ') + '\n';
  } catch {
    // Keep the answer file (empty, in format) so the instance still counts
    // as answered; the other instances are unaffected.
    line = '\n';
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), line);
}
