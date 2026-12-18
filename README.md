# nine-lanterns-card-duel-20261218

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/andriseptiansss/nine-lanterns-card-duel-20261218/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/andriseptiansss/nine-lanterns-card-duel-20261218/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Nine Lanterns is a trick-taking duel against the Keeper. Eight cards each, trump changes every round, and the gold printed on a card goes to whoever takes the trick, even if the gold was yours. Aces are worth 3, kings 2, queens 1, on top of the point for the trick itself. Win three tricks in a row and a lantern lights for 2 more. There are two wild Moons in the deck and a later Moon beats an earlier one, which gets tense fast. You can swap up to 2 cards before each round. First to 40 takes the match.

The Keeper comes in Casual, Sharp and Ruthless. Sharp will happily duck a cheap trick to keep its trump, and it will spend a Moon to stop your lantern streak. Click a card or press 1-8, Enter confirms a swap. It all runs offline from the files in game/, no network, no build step.

## Run it

```sh
node serve.ts
# open http://localhost:8080
node test.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=5n4j6ga1&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
