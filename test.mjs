// Headless checks: node test.mjs
import { buildDeck, legalCards, trickWinner, trickPoints, newMatch, startRound, swapCards, playCard, nextTrick, keeperChoose, greedyChoose } from "./game/src/logic.js";

let fails = 0;
const check = (name, cond) => { console.log(cond ? "ok  " : "FAIL", name); if (!cond) fails++; };

const deck = buildDeck();
check("deck is 54 cards", deck.length === 54);
check("deck ids unique", new Set(deck.map((c) => c.id)).size === 54);
const card = (id) => deck.find((c) => c.id === id);

check("follow suit enforced", legalCards([card("ember-2"), card("tide-A")], card("ember-5")).every((c) => c.suit === "ember"));
check("moon may always be played", legalCards([card("ember-2"), card("moon-1")], card("ember-5")).length === 2);
check("void in suit: anything goes", legalCards([card("tide-2"), card("leaf-3")], card("ember-5")).length === 2);
check("higher led suit wins", trickWinner([{ who: "you", card: card("ember-9") }, { who: "keeper", card: card("ember-K") }], "tide") === "keeper");
check("trump beats led ace", trickWinner([{ who: "you", card: card("ember-A") }, { who: "keeper", card: card("tide-2") }], "tide") === "keeper");
check("off-suit ace loses", trickWinner([{ who: "you", card: card("ember-3") }, { who: "keeper", card: card("tide-A") }], "leaf") === "you");
check("moon beats trump ace", trickWinner([{ who: "you", card: card("tide-A") }, { who: "keeper", card: card("moon-1") }], "tide") === "keeper");
check("second moon beats first", trickWinner([{ who: "you", card: card("moon-1") }, { who: "keeper", card: card("moon-2") }], "tide") === "keeper");
check("trick points count gold both sides", trickPoints([{ card: card("ember-A") }, { card: card("ember-K") }]) === 1 + 3 + 2);

// Full matches, greedy human vs Keeper at each difficulty.
for (const diff of ["casual", "sharp", "ruthless"]) {
  let youWins = 0, keeperWins = 0, rounds = 0, tricks = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = newMatch(seed * 7919, diff);
    let guard = 0;
    while (s.phase !== "matchDone" && guard++ < 500) {
      startRound(s);
      swapCards(s, "you", s.hands.you.filter((c) => c.value <= 3 && c.suit !== s.trump).slice(0, 2).map((c) => c.id));
      s.phase = "play";
      while (s.hands.you.length || s.trick.length) {
        const who = s.turn;
        const id = who === "keeper" ? keeperChoose(s) : greedyChoose(s, "you");
        const r = playCard(s, who, id);
        if (r.trickComplete) { tricks++; nextTrick(s); if (s.phase === "roundDone" || s.phase === "matchDone") break; }
      }
      rounds++;
    }
    check(`${diff} seed ${seed} terminates`, s.phase === "matchDone");
    if (s.winner === "you") youWins++; else keeperWins++;
    if (fails > 5) break;
  }
  console.log(`${diff}: greedy human ${youWins} - Keeper ${keeperWins}, avg rounds ${(rounds / 60).toFixed(1)}, tricks ${tricks}`);
}
console.log(fails ? `${fails} FAILURES` : "ALL PASS");
process.exit(fails ? 1 : 0);
