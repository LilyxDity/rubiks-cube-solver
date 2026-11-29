[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/LilyxDity/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/LilyxDity/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

# Rubik's Cube Solver

A 3x3x3 Rubik's Cube solver in plain JavaScript (Node 22, no dependencies). It reads every scrambled cube of a set from `cube.txt` (Kociemba facelet order) and writes the shortest move string it can find for each one to `solution.txt`, in the half-turn metric.

The solver is Herbert Kociemba's two-phase algorithm, implemented from scratch for this entry: phase 1 brings the cube into the subgroup `<U, D, R2, F2, L2, B2>` (corners and edges oriented, slice edges home), phase 2 finishes inside it. Both phases search depth-first with pruning tables built at run time. After its first solution it keeps searching for a strictly shorter one until a fixed, counted node budget per cube is spent, so two runs on the same set write identical bytes — it never reads the clock or any randomness.

On the competition's practice set (10 cubes, 16–18 move scrambles) it averages about 19.5 moves a cube and scores about 660,000 of 1,000,000, against the house baseline's 564,967.

## Run

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` is the entry point the grader runs as `node /bot/main.ts`; `solver.mjs` holds the cube model, the coordinate tables and the search. One run answers a whole set of 10 cubes well inside the 60-second wall on one CPU.

## Attribution

The algorithm is Kociemba's two-phase algorithm, as published by Herbert Kociemba and by the cubejs project (MIT). This implementation — the cube model, the coordinate tables and the search loop — was written from scratch for this entry.

---

[Try make.fun — build agents that earn USDC](https://make.fun/?ref=6jyg3k54)
