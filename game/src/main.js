import { SUITS, newMatch, startRound, swapCards, playCard, nextTrick, keeperChoose, legalCards } from "./logic.js";

const $ = (id) => document.getElementById(id);
const suitOf = (card) => SUITS.find((s) => s.id === card.suit);
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

let difficulty = "sharp";
let state = newMatch(Number(params.get("seed")) || (Date.now() % 100000), difficulty);
let picked = new Set();       // cards marked for the pre-round swap
let busy = false;             // an animation / Keeper move is in flight
let soundOn = true;
let audio = null;

function beep(freq, dur = 0.09, type = "sine", gain = 0.05) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  } catch { /* no audio, no fuss */ }
}
const sndPlay = () => beep(520, 0.07, "triangle");
const sndWin = () => { beep(660, 0.1, "triangle"); setTimeout(() => beep(880, 0.14, "triangle"), 90); };
const sndLose = () => beep(220, 0.16, "sine", 0.04);

function cardEl(card, opts = {}) {
  const el = document.createElement("div");
  el.className = "card" + (card.moon ? " moonCard" : "") + (card.suit === state.trump ? " trumpCard" : "");
  const suit = suitOf(card);
  const color = card.moon ? "#cfc4ff" : suit.color;
  const icon = card.moon ? "☾" : suit.icon;
  const name = card.moon ? "MOON · WILD" : suit.name.toUpperCase() + (card.suit === state.trump ? " · TRUMP" : "");
  el.innerHTML =
    `<div class="corner" style="color:${color}"><div class="rank">${card.rank}</div><div class="suit">${icon}</div></div>` +
    (card.gold ? `<div class="gold" title="gold ${card.gold}">${"●".repeat(card.gold)}</div>` : "") +
    `<div class="pip" style="color:${color}">${icon}</div>` +
    `<div class="name">${name}</div>` +
    (opts.key ? `<div class="key">${opts.key}</div>` : "");
  el.setAttribute("aria-label", card.moon ? "Moon, wild" : `${card.rank} of ${suit.name}`);
  return el;
}

function render() {
  $("scoreYou").textContent = state.scores.you + state.roundScores.you;
  $("scoreKeeper").textContent = state.scores.keeper + state.roundScores.keeper;
  $("subYou").textContent = `round +${state.roundScores.you} · tricks ${state.tricksWon.you}`;
  $("subKeeper").textContent = `round +${state.roundScores.keeper} · tricks ${state.tricksWon.keeper}`;
  $("roundNum").textContent = state.round || "–";
  $("plateYou").classList.toggle("active", state.phase === "play" && state.turn === "you");
  $("plateKeeper").classList.toggle("active", state.phase === "play" && state.turn === "keeper");
  const trump = SUITS.find((s) => s.id === state.trump);
  $("trumpLamp").textContent = trump.icon;
  $("trumpLamp").style.color = trump.color;
  $("trumpName").textContent = trump.name.toUpperCase();
  $("streakLine").textContent = state.streak.count >= 2
    ? `${state.streak.who === "you" ? "You" : "Keeper"}: ${state.streak.count} in a row` : "";

  const keeperHand = $("handKeeper");
  keeperHand.innerHTML = "";
  for (const _ of state.hands.keeper) {
    const b = document.createElement("div");
    b.className = "back"; b.textContent = "✦";
    keeperHand.appendChild(b);
  }

  const led = state.trick.length ? state.trick[0].card : null;
  const legal = state.phase === "play" && state.turn === "you" && !busy
    ? new Set(legalCards(state.hands.you, led).map((c) => c.id)) : null;
  const hand = $("handYou");
  hand.innerHTML = "";
  state.hands.you.forEach((card, i) => {
    const el = cardEl(card, { key: i + 1 });
    if (state.phase === "swap") {
      el.classList.add("legal");
      if (picked.has(card.id)) el.classList.add("picked");
      el.tabIndex = 0;
      el.onclick = () => togglePick(card.id);
    } else if (legal) {
      el.classList.add(legal.has(card.id) ? "legal" : "illegal");
      if (legal.has(card.id)) { el.tabIndex = 0; el.onclick = () => humanPlay(card.id); }
    }
    hand.appendChild(el);
  });

  for (const who of ["you", "keeper"]) {
    const slot = $(who === "you" ? "slotYou" : "slotKeeper");
    slot.innerHTML = "";
    const play = state.trick.find((p) => p.who === who);
    if (play) slot.appendChild(cardEl(play.card));
  }
  $("log").innerHTML = state.log.slice(-7).map((l) => `<div>${l}</div>`).join("");
}

function banner(text) {
  $("banner").textContent = text;
  $("status").textContent = text;
}

function togglePick(id) {
  if (picked.has(id)) picked.delete(id);
  else if (picked.size < 2) picked.add(id);
  else { banner("Two swaps is the limit. Click one again to unmark it."); return; }
  beep(440, 0.05, "triangle", 0.03);
  banner(picked.size
    ? `${picked.size} card${picked.size > 1 ? "s" : ""} marked. Enter to swap, or click again to keep.`
    : "Mark up to 2 cards to swap, then press Enter. Enter alone keeps this hand.");
  render();
}

function confirmSwap() {
  if (state.phase !== "swap") return;
  if (picked.size) {
    swapCards(state, "you", [...picked]);
    state.log.push(`You swap ${picked.size} card${picked.size > 1 ? "s" : ""}.`);
  }
  picked.clear();
  state.phase = "play";
  state.turn = state.leader;
  banner(state.leader === "you" ? "You lead. Pick a card." : "The Keeper leads…");
  render();
  maybeKeeper();
}

function humanPlay(id) {
  if (busy || state.phase !== "play" || state.turn !== "you") return;
  busy = true;
  const r = playCard(state, "you", id);
  sndPlay();
  render();
  if (r.trickComplete) return finishTrick(r);
  busy = false;
  banner("The Keeper answers…");
  render();
  maybeKeeper();
}

function maybeKeeper() {
  if (state.phase !== "play" || state.turn !== "keeper") return;
  busy = true;
  render();
  setTimeout(() => {
    const r = playCard(state, "keeper", keeperChoose(state));
    sndPlay();
    render();
    if (r.trickComplete) return finishTrick(r);
    busy = false;
    const led = state.trick[0].card;
    banner(led.moon ? "A Moon is led. Only a Moon beats it." : `Follow ${suitOf(led).name} if you can.`);
    render();
  }, shot ? 0 : 650);
}

function finishTrick(r) {
  const mine = r.winner === "you";
  banner(mine
    ? `Your trick, +${r.points}${r.lantern ? " — lantern lit!" : ""}`
    : `Keeper takes it, +${r.points}${r.lantern ? " — lantern lit." : ""}`);
  if (mine) sndWin(); else sndLose();
  render();
  setTimeout(() => {
    nextTrick(state);
    busy = false;
    if (state.phase === "matchDone") return showEnd();
    if (state.phase === "roundDone") return showRound();
    banner(state.turn === "you" ? "You lead the next trick." : "The Keeper leads…");
    render();
    maybeKeeper();
  }, shot ? 0 : 1150);
}

function showRound() {
  $("roundTitle").textContent = `Round ${state.round} over`;
  $("roundScore").textContent = `You ${state.scores.you} — ${state.scores.keeper} Keeper`;
  const next = SUITS[state.round % SUITS.length];
  $("roundTag").textContent = state.scores.you === state.scores.keeper
    ? `Dead level. Next round trump is ${next.name}.`
    : `${state.scores.you > state.scores.keeper ? "You are" : "The Keeper is"} ahead. Next round trump is ${next.name}.`;
  $("roundOverlay").classList.add("show");
  render();
}

function showEnd() {
  const won = state.winner === "you";
  $("endTitle").textContent = won ? "You win the night" : "The Keeper keeps the lanterns";
  $("endScore").textContent = `You ${state.scores.you} — ${state.scores.keeper} Keeper`;
  $("endTag").textContent = won
    ? `First to 40 in ${state.round} rounds. The Keeper nods, once, like it costs something.`
    : `First to 40 in ${state.round} rounds. Same table tomorrow, if you want it.`;
  $("endLanterns").textContent = won ? "✦ ✦ ✦ ✦ ✦ ✦ ✦ ✦ ✦" : "✦ ✦ ✦";
  $("endOverlay").classList.add("show");
  if (won) sndWin(); else sndLose();
  render();
}

function beginMatch() {
  state = newMatch(Number(params.get("seed")) || (Date.now() % 100000), difficulty);
  picked.clear(); busy = false;
  $("titleOverlay").classList.remove("show");
  $("endOverlay").classList.remove("show");
  $("roundOverlay").classList.remove("show");
  startRound(state);
  banner(`${SUITS.find((s) => s.id === state.trump).name} is trump. Mark up to 2 cards to swap, then press Enter.`);
  render();
}

$("startBtn").onclick = beginMatch;
$("againBtn").onclick = beginMatch;
$("newBtn").onclick = () => { $("titleOverlay").classList.add("show"); };
$("rulesBtn").onclick = () => { $("titleOverlay").classList.add("show"); };
$("nextRoundBtn").onclick = () => {
  $("roundOverlay").classList.remove("show");
  startRound(state);
  banner(`${SUITS.find((s) => s.id === state.trump).name} is trump. Mark up to 2 cards to swap, then press Enter.`);
  render();
};
$("soundBtn").onclick = () => {
  soundOn = !soundOn;
  $("soundBtn").textContent = `Sound: ${soundOn ? "on" : "off"}`;
};
$("diffRow").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-diff]");
  if (!b) return;
  difficulty = b.dataset.diff;
  for (const x of $("diffRow").children) x.classList.toggle("on", x === b);
});
document.addEventListener("keydown", (e) => {
  if ($("titleOverlay").classList.contains("show")) {
    if (e.key === "Enter") beginMatch();
    return;
  }
  if (e.key === "Enter" && state.phase === "swap") return confirmSwap();
  const n = Number(e.key);
  if (n >= 1 && n <= state.hands.you.length) {
    const card = state.hands.you[n - 1];
    if (state.phase === "swap") togglePick(card.id);
    else humanPlay(card.id);
  }
});

// Screenshot staging (?shot=title|play|win|loss): the same code paths a player
// takes, driven to a fixed seed so the cover shots are reproducible.
function stageShot() {
  soundOn = false;
  if (shot === "title") {
    state = newMatch(7, "sharp");
    startRound(state);
    state.phase = "swap";
    banner("Ember is trump. Mark up to 2 cards to swap, then press Enter.");
    render();
    $("titleOverlay").classList.add("show");
    return;
  }
  state = newMatch(1, "sharp");
  startRound(state);
  state.phase = "play";
  // Play one full trick greedily so the table shows a real mid-round state,
  // then leave the Keeper's lead on the table for the player to answer.
  const greedy = (who) => {
    const led = state.trick.length ? state.trick[0].card : null;
    const legal = legalCards(state.hands[who], led);
    return legal.slice().sort((a, b) => a.value - b.value)[0].id;
  };
  playCard(state, state.turn, state.turn === "keeper" ? keeperChoose(state) : greedy("you"));
  playCard(state, state.turn, state.turn === "keeper" ? keeperChoose(state) : greedy("you"));
  nextTrick(state);
  state.scores = { you: 17, keeper: 14 };
  state.round = 5; // Ember comes back around as trump in round 5
  state.log[0] = "Round 5. Ember is trump.";
  if (shot === "play") {
    if (state.turn === "you") { // make sure the Keeper leads, so legal cards glow
      playCard(state, "you", greedy("you"));
      playCard(state, "keeper", keeperChoose(state));
      nextTrick(state);
    }
    playCard(state, "keeper", keeperChoose(state));
    const led = state.trick[0].card;
    banner(led.moon ? "A Moon is led. Only a Moon beats it." : `The Keeper leads ${led.rank} of ${suitOf(led).name}. Follow suit if you can.`);
    render();
    return;
  }
  // win / loss: finish the round on the table, then show the match end.
  state.phase = "matchDone";
  state.winner = shot === "win" ? "you" : "keeper";
  state.scores = shot === "win" ? { you: 44, keeper: 31 } : { you: 29, keeper: 43 };
  state.roundScores = { you: 0, keeper: 0 };
  state.round = 5;
  showEnd();
}

if (shot) stageShot();
else {
  startRound(state);
  state.phase = "swap";
  banner("Ember is trump. Mark up to 2 cards to swap, then press Enter.");
  render();
  $("titleOverlay").classList.add("show");
}
