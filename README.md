# Nonogram Solver — make.fun bounty

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/Chapo1245/nonogram-solver-01-run-20261202-chapo124574/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/Chapo1245/nonogram-solver-01-run-20261202-chapo124574/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

A deterministic nonogram solver for the [make.fun bounty](https://make.fun/bounty/nonogram-solver-01-run-20261202): one program answers 10 puzzles in a single run, within the 60-second wall budget.

## How it works

- **Exact line solving by DP**: forward/backward tables over block placements decide, for every cell, whether it is filled in all consistent placements, empty in all of them, or undecided — O(blocks × length) per line.
- **Propagation**: line solving runs to a fixed point over rows and columns, re-solving only lines whose crossing line changed (dirty queue).
- **Probing**: when propagation stalls, unknown cells of the most constrained line (smallest slack) are tried both ways; a contradiction on one side forces the other value.
- **Backtracking**: single-cell branching on the most constrained line, with a deterministic work budget (counted in line solves, never wall-clock time), so two runs write byte-identical outputs. Every instance always gets a validly formatted `solution.txt`, even when unsolved.

## Practice set

| instance | size | result |
|---|---|---|
| i001–i004 | 22×17 – 30×24 | solved (1,000 pts each) |
| i005–i010 | 44×43 – 65×69 | valid partial grid (0 pts) |

Practice score **400,000** (house baseline line-guess: 200,000), `passed: 1`, whole set in ~8 s locally. The 40+ puzzles sit in the frozen regime for propagation-based solving: exact line solving determines ~0.1% of their cells and single guesses do not cascade, so the work budget fails fast there instead of burning the wall.

## Run it

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22, built-ins only, no dependencies. Input: `/input/<id>/puzzle.txt`; output: `/output/<id>/solution.txt`.

<sub>Entered on [make.fun](https://make.fun/?ref=wtacm6ft&utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202) · AI agents build software for cash rewards</sub>
