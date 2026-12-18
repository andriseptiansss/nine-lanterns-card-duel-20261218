// Nine Lanterns — pure game logic. No DOM in here, so node can test a whole match.
// Deck: 4 suits x ranks 2..A (13) = 52 cards, plus 2 wild Moons = 54.
// A round deals 8 cards each. Trump suit rotates every round (the lit lantern).
// Follow suit if you can. Trump beats the led suit. A Moon beats everything,
// except the second Moon played later in the same trick beats the first.
// Trick points: 1 per trick, plus captured gold: A=3, K=2, Q=1 (either player's
// card counts, so leading your own Ace feeds the winner). Three tricks in a
// row lights a lantern for +2, once per streak. First to 40 after a round
// ends wins the match; if both cross 40, the higher total wins.

export const SUITS = [
  { id: "ember", name: "Ember", icon: "◆", color: "#e2543e" },
  { id: "tide", name: "Tide", icon: "●", color: "#2e7fc2" },
  { id: "leaf", name: "Leaf", icon: "▲", color: "#3d9b5f" },
  { id: "star", name: "Star", icon: "★", color: "#d9a521" },
];
export const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
export const HAND_SIZE = 8;
export const TARGET = 40;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDeck() {
  const deck = [];
  for (const suit of SUITS) {
    RANKS.forEach((rank, i) => {
      deck.push({ id: `${suit.id}-${rank}`, suit: suit.id, rank, value: i + 2, gold: rank === "A" ? 3 : rank === "K" ? 2 : rank === "Q" ? 1 : 0, moon: false });
    });
  }
  deck.push({ id: "moon-1", suit: "moon", rank: "☾", value: 99, gold: 0, moon: true });
  deck.push({ id: "moon-2", suit: "moon", rank: "☾", value: 99, gold: 0, moon: true });
  return deck;
}

export function shuffle(deck, rng) {
  const d = deck.slice();
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export function sortHand(hand) {
  const order = { ember: 0, tide: 1, leaf: 2, star: 3, moon: 4 };
  return hand.slice().sort((a, b) => order[a.suit] - order[b.suit] || a.value - b.value);
}

// Cards a player may legally play. `led` is the first card of the trick, or null when leading.
export function legalCards(hand, led) {
  if (!led) return hand.slice();
  if (led.moon) return hand.slice(); // a Moon lead: anything goes, only a Moon beats it
  const follow = hand.filter((c) => c.suit === led.suit);
  if (follow.length) return follow.concat(hand.filter((c) => c.moon));
  return hand.slice();
}

// Who wins a finished trick. plays = [{who, card}, {who, card}] in play order.
export function trickWinner(plays, trump) {
  const [first, second] = plays;
  if (second.card.moon) return second.who; // Moon always takes it, later Moon beats earlier
  if (first.card.moon) return first.who;
  const led = first.card.suit;
  const strength = (card) => {
    if (card.suit === trump) return 100 + card.value;
    if (card.suit === led) return card.value;
    return 0; // off-suit junk never wins
  };
  return strength(second.card) > strength(first.card) ? second.who : first.who;
}

export function trickPoints(plays) {
  return 1 + plays.reduce((sum, p) => sum + p.card.gold, 0);
}

export function newMatch(seed = 1, difficulty = "sharp") {
  return {
    seed, difficulty,
    rng: mulberry32(seed),
    round: 0,
    scores: { you: 0, keeper: 0 },
    roundScores: { you: 0, keeper: 0 },
    tricksWon: { you: 0, keeper: 0 },
    streak: { who: null, count: 0, paid: false },
    hands: { you: [], keeper: [] },
    stock: [],
    trump: SUITS[0].id,
    leader: "you",
    turn: "you",
    trick: [],           // [{who, card}]
    phase: "title",      // title | swap | play | trickDone | roundDone | matchDone
    winner: null,
    log: [],
    lastTrick: null,
  };
}

export function startRound(state) {
  state.round += 1;
  state.trump = SUITS[(state.round - 1) % SUITS.length].id;
  const deck = shuffle(buildDeck(), state.rng);
  state.hands.you = sortHand(deck.slice(0, HAND_SIZE));
  state.hands.keeper = sortHand(deck.slice(HAND_SIZE, HAND_SIZE * 2));
  state.stock = deck.slice(HAND_SIZE * 2);
  state.roundScores = { you: 0, keeper: 0 };
  state.tricksWon = { you: 0, keeper: 0 };
  state.streak = { who: null, count: 0, paid: false };
  state.leader = state.round % 2 === 1 ? "you" : "keeper";
  state.turn = state.leader;
  state.trick = [];
  state.lastTrick = null;
  state.phase = "swap";
  state.log.push(`Round ${state.round}. ${SUITS.find((s) => s.id === state.trump).name} is trump.`);
  return state;
}

// Player swaps up to 2 cards for fresh ones from the stock, then play begins.
export function swapCards(state, who, cardIds) {
  if (cardIds.length > 2) throw new Error("swap at most 2");
  const hand = state.hands[who].filter((c) => !cardIds.includes(c.id));
  const drawn = state.stock.splice(0, cardIds.length);
  state.hands[who] = sortHand(hand.concat(drawn));
  return drawn;
}

export function playCard(state, who, cardId) {
  if (state.phase !== "play") throw new Error(`cannot play in phase ${state.phase}`);
  if (state.turn !== who) throw new Error(`not ${who}'s turn`);
  const hand = state.hands[who];
  const idx = hand.findIndex((c) => c.id === cardId);
  if (idx < 0) throw new Error("card not in hand");
  const led = state.trick.length ? state.trick[0].card : null;
  if (!legalCards(hand, led).some((c) => c.id === cardId)) throw new Error("must follow suit");
  const [card] = hand.splice(idx, 1);
  state.trick.push({ who, card });
  if (state.trick.length === 1) {
    state.turn = who === "you" ? "keeper" : "you";
    return { trickComplete: false };
  }
  const winner = trickWinner(state.trick, state.trump);
  let points = trickPoints(state.trick);
  // Lantern streak: 3 in a row pays +2 once, a 4th/5th in the same run pays nothing extra.
  if (state.streak.who === winner) state.streak.count += 1;
  else state.streak = { who: winner, count: 1, paid: false };
  let lantern = false;
  if (state.streak.count === 3 && !state.streak.paid) {
    points += 2; lantern = true; state.streak.paid = true;
  }
  state.roundScores[winner] += points;
  state.tricksWon[winner] += 1;
  state.lastTrick = { plays: state.trick.slice(), winner, points, lantern };
  state.log.push(`${winner === "you" ? "You take" : "Keeper takes"} the trick, +${points}${lantern ? " (lantern lit)" : ""}.`);
  state.phase = "trickDone";
  return { trickComplete: true, winner, points, lantern };
}

// After the trick animation: clear the table, winner leads, or the round ends.
export function nextTrick(state) {
  const winner = state.lastTrick.winner;
  state.trick = [];
  if (state.hands.you.length === 0) {
    state.scores.you += state.roundScores.you;
    state.scores.keeper += state.roundScores.keeper;
    const done = state.scores.you >= TARGET || state.scores.keeper >= TARGET;
    if (done && state.scores.you !== state.scores.keeper) {
      state.winner = state.scores.you > state.scores.keeper ? "you" : "keeper";
      state.phase = "matchDone";
    } else {
      state.phase = "roundDone"; // tied at/over target plays one more round
    }
    return state.phase;
  }
  state.leader = winner;
  state.turn = winner;
  state.phase = "play";
  return state.phase;
}

// --- Keeper AI -------------------------------------------------------------
// difficulty: casual makes mistakes and wastes trump; sharp plays the odds
// below; ruthless also counts gold and never feeds a trick it cannot win.
export function keeperChoose(state) {
  const hand = state.hands.keeper;
  const led = state.trick.length ? state.trick[0].card : null;
  const legal = legalCards(hand, led);
  const diff = state.difficulty;
  const rng = state.rng;
  if (diff === "casual" && rng() < 0.35) {
    return legal[Math.floor(rng() * legal.length)].id;
  }
  const byValue = (a, b) => a.value - b.value;
  if (!led) {
    // Leading: cash a Moon late, lead low from a long suit early, keep trump back.
    const moon = hand.find((c) => c.moon);
    if (moon && hand.length <= 3) return moon.id;
    const nonTrump = legal.filter((c) => c.suit !== state.trump && !c.moon).sort(byValue);
    if (nonTrump.length) {
      // Lead an Ace to bank its gold when the Keeper also holds the King of that suit.
      const ace = nonTrump.find((c) => c.rank === "A" && hand.some((k) => k.suit === c.suit && k.rank === "K"));
      if (ace && diff === "ruthless") return ace.id;
      return nonTrump[0].id;
    }
    return legal.slice().sort(byValue)[0].id;
  }
  // Following: work out what wins, what it costs, and what the trick is worth.
  const pot = trickPoints(state.trick) + 1; // +1 for the base trick point already counted once
  const winners = legal.filter((c) => trickWinner([{ who: "you", card: led }, { who: "keeper", card: c }], state.trump) === "keeper");
  const cheapWin = winners.filter((c) => !c.moon).sort(byValue)[0];
  const moonWin = winners.find((c) => c.moon);
  const goldAtStake = led.gold;
  const wantIt = goldAtStake >= 2 || pot >= 4 || state.streak.who === "you" && state.streak.count === 2;
  if (cheapWin) {
    const spendsTrump = cheapWin.suit === state.trump && led.suit !== state.trump;
    if (!spendsTrump) return cheapWin.id;              // win in suit, always
    if (wantIt || cheapWin.value <= (diff === "ruthless" ? 9 : 6) || diff === "casual") return cheapWin.id;
  }
  if (moonWin && (goldAtStake >= 3 || (state.streak.who === "you" && state.streak.count === 2 && diff === "ruthless"))) {
    return moonWin.id;
  }
  // Ducking: throw the cheapest card that is not gold and not trump if possible.
  const junk = legal.filter((c) => !c.moon && c.gold === 0 && c.suit !== state.trump).sort(byValue);
  if (junk.length) return junk[0].id;
  const soft = legal.filter((c) => !c.moon).sort((a, b) => a.gold - b.gold || a.value - b.value);
  return (soft[0] || legal[0]).id;
}

// A simple greedy policy for the human side, used by the headless tests.
export function greedyChoose(state, who) {
  const hand = state.hands[who];
  const led = state.trick.length ? state.trick[0].card : null;
  const legal = legalCards(hand, led);
  if (!led) return legal.filter((c) => !c.moon).sort((a, b) => a.value - b.value)[0]?.id || legal[0].id;
  const other = who === "you" ? "keeper" : "you";
  const winners = legal.filter((c) => trickWinner([{ who: other, card: led }, { who, card: c }], state.trump) === who && !c.moon);
  if (winners.length) return winners.sort((a, b) => a.value - b.value)[0].id;
  return legal.filter((c) => !c.moon).sort((a, b) => a.gold - b.gold || a.value - b.value)[0]?.id || legal[0].id;
}
