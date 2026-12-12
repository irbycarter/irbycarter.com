export const SUITS = ['S', 'H', 'C', 'D'];
export const SYMBOLS = {S:'♠', H:'♥', C:'♣', D:'♦'};
export const SUIT_NAMES = {S:'spades', H:'hearts', C:'clubs', D:'diamonds'};
export const NAMES = ['You', 'Maya', 'Theo', 'Iris'];
export const suit = card => card[0];
export const rank = card => Number(card.slice(1));
export const face = card => ({11:'J',12:'Q',13:'K',14:'A'})[rank(card)] ?? rank(card);
export const label = card => face(card) + SYMBOLS[suit(card)];
export const partner = player => (player + 2) % 4;
export const team = player => player % 2;
export const deck = SUITS.flatMap(s => Array.from({length:13}, (_, i) => s + (i + 2)));

export function deal(random = Math.random) {
  const cards = [...deck];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return Array.from({length:4}, (_, player) => cards.filter((_, i) => i % 4 === player)
    .sort((a,b) => SUITS.indexOf(suit(a)) - SUITS.indexOf(suit(b)) || rank(b) - rank(a)));
}

export function legalCards(hand, trick, broken) {
  if (!trick.length) {
    const plain = hand.filter(card => suit(card) !== 'S');
    return broken || !plain.length ? hand : plain;
  }
  const suited = hand.filter(card => suit(card) === suit(trick[0].card));
  return suited.length ? suited : hand;
}

export function beats(card, incumbent, lead) {
  if (suit(card) === suit(incumbent)) return rank(card) > rank(incumbent);
  return suit(card) === 'S' || (suit(incumbent) !== 'S' && suit(card) === lead);
}

export function winner(trick) {
  return trick.reduce((best, play) => beats(play.card, best.card, suit(trick[0].card)) ? play : best);
}

export function estimate(hand) {
  const spades = hand.filter(card => suit(card) === 'S');
  const aces = hand.filter(card => suit(card) !== 'S' && rank(card) === 14);
  const kings = SUITS.slice(1).map(s => hand.filter(card => suit(card) === s))
    .filter(cards => cards.length >= 2 && cards.includes(suit(cards[0]) + '13'));
  const trumps = spades.filter(card => rank(card) >= 11);
  const expected = aces.length * .90 + kings.length * .54 +
    trumps.reduce((sum, card) => sum + (rank(card) - 9) * .18, 0) +
    Math.max(0, spades.length - Math.max(2, trumps.length)) * .39;
  const nil = spades.length <= 2 && spades.every(card => rank(card) <= 9) &&
    hand.every(card => rank(card) < 12 || (rank(card) <= 12 &&
      hand.filter(other => suit(other) === suit(card)).length >= 4));
  return {bid:Math.max(1, Math.min(13, Math.round(expected))), nil, aces, trumps, spades};
}

export function startMatch(goal, difficulty, name) {
  return {goal, difficulty, name, scores:[0,0], bags:[0,0], round:0, phase:'ready'};
}

export function nextHand(state) {
  const round = state.round + 1;
  const opening = (round - 1) % 4;
  return {...state, round, opening, turn:opening, phase:'bid', hands:deal(), bids:[null,null,null,null],
    taken:[0,0,0,0], trick:[], history:[], broken:false, feedback:null, initial:null, result:null};
}

export function bid(state, player, number) {
  if (state.phase !== 'bid' || state.turn !== player || !Number.isInteger(number) || number < 0 || number > 13) return false;
  state.bids[player] = number;
  if (state.bids.every(value => value !== null)) {
    state.phase = 'play';
    state.turn = state.opening;
  } else {
    state.turn = (player + 1) % 4;
  }
  return true;
}

export function contract(state, pair) {
  return (state.bids[pair] ?? 0) + (state.bids[pair + 2] ?? 0);
}

export function countedTricks(state, pair) {
  return [pair,pair+2].reduce((sum, player) => sum + (state.bids[player] === 0 ? 0 : state.taken[player]), 0);
}

function ascending(a,b) { return rank(a) - rank(b); }

export function pick(state, player, difficulty = state.difficulty) {
  const {hands, trick, broken, bids, taken, history} = state;
  const legal = legalCards(hands[player], trick, broken);
  const sorted = [...legal].sort(ascending);
  const low = sorted[0], high = sorted.at(-1);
  const mate = partner(player), nil = bids[player] === 0 && taken[player] === 0;
  const shieldsNil = bids[mate] === 0 && taken[mate] === 0;
  const owes = countedTricks(state, team(player)) < contract(state, team(player));
  if (legal.length === 1) return {card:low, reason:'This is your only legal play.'};
  if (!trick.length) {
    if (nil) return {card:low, reason:'Lead low to give the other players room to win the trick.'};
    if (shieldsNil) return {card:high, reason:'Lead high so your partner can play under you and protect Nil.'};
    if (!owes) return {card:low, reason:'Your team has made its bid. A low lead reduces the chance of taking an extra bag.'};
    const seen = new Set(history.flatMap(entry => entry.plays.map(play => play.card)));
    const boss = [...sorted].reverse().find(card => !deck.some(other => suit(other) === suit(card) &&
      rank(other) > rank(card) && !seen.has(other) && !hands[player].includes(other)));
    const chosen = difficulty === 'expert' && boss ? boss : high;
    return {card:chosen, reason:rank(chosen) === 14 || chosen === boss
      ? 'You hold the highest remaining card in that suit. Lead it to take a trick unless someone can trump.'
      : 'Your team still needs tricks. Lead a high card to put pressure on the table.'};
  }
  const lead = suit(trick[0].card);
  const best = winner(trick);
  const wins = sorted.filter(card => beats(card, best.card, lead));
  const loses = sorted.filter(card => !wins.includes(card));
  const discard = loses.findLast(card => suit(card) !== 'S' && rank(card) >= 12) ??
    loses.find(card => suit(card) !== 'S') ?? loses[0] ?? low;
  if (nil) return {card:loses.at(-1) ?? low, reason:loses.length
    ? 'Play the highest card that still loses to the current leader. It removes a future threat to your Nil.'
    : 'Every legal card beats the current leader. Play low to give a later seat the best chance to overtake you.'};
  if (shieldsNil && best.player === mate && wins.length) return {card:wins.at(-1), reason:'Overtake your partner to keep their Nil alive.'};
  if (!owes && loses.length) return {card:discard, reason:'Your team has made its bid. Duck this trick to avoid a bag.'};
  if (best.player === mate && loses.length && (difficulty !== 'expert' || trick.length >= 2)) {
    return {card:loses.find(card => suit(card) !== 'S') ?? loses[0], reason:'Your partner is winning. Save your higher cards for another trick.'};
  }
  if (wins.length) {
    const card = trick.length === 3 ? wins[0] :
      difficulty === 'casual' ? wins[0] : (wins.find(card => suit(card) === 'S' && lead !== 'S') ?? wins.at(-1));
    return {card, reason:trick.length === 3 ? 'You play last. Use the cheapest card that wins this trick.'
      : suit(card) === 'S' && lead !== 'S' ? 'You’re out of the led suit. A spade can trump the current winner.'
      : 'Your team still needs tricks. A higher card gives the remaining players less room to overtake you.'};
  }
  return {card:discard, reason:'You can’t beat the current leader. Save your strongest cards or discard a high off-suit card if bags are a concern.'};
}

export function play(state, player, card) {
  if (state.phase !== 'play' || state.turn !== player ||
      !legalCards(state.hands[player], state.trick, state.broken).includes(card)) return false;
  const hand = state.hands[player];
  hand.splice(hand.indexOf(card), 1);
  state.trick.push({player,card});
  state.broken ||= suit(card) === 'S';
  state.turn = (player + 1) % 4;
  if (state.trick.length === 4) {
    const won = winner(state.trick).player;
    state.history.push({plays:[...state.trick], won});
    state.taken[won]++;
    state.turn = won;
    state.phase = 'settle';
  }
  return true;
}

export function scoreTeam(state, pair) {
  const target = contract(state, pair);
  const tricks = countedTricks(state, pair);
  const made = tricks >= target;
  const extra = made ? tricks - target : 0;
  const nilPoints = [pair,pair + 2].filter(player => state.bids[player] === 0)
    .reduce((sum, player) => sum + (state.taken[player] === 0 ? 100 : -100), 0);
  const failedNilBags = [pair,pair + 2].filter(player => state.bids[player] === 0)
    .reduce((sum, player) => sum + state.taken[player], 0);
  const added = extra + failedNilBags;
  const totalBags = state.bags[pair] + added;
  const penalty = Math.floor(totalBags / 10) * 100;
  const points = (made ? target * 10 + extra : -target * 10) + failedNilBags + nilPoints - penalty;
  return {target,tricks,made,extra,nilPoints,penalty,added,points,bags:totalBags % 10};
}

export function settle(state) {
  if (state.phase !== 'settle') return;
  state.trick = [];
  if (state.history.length < 13) {
    state.phase = 'play';
    return;
  }
  state.result = [scoreTeam(state,0), scoreTeam(state,1)];
  state.scores = state.scores.map((score, index) => score + state.result[index].points);
  state.bags = state.result.map(row => row.bags);
  state.phase = Math.max(...state.scores) >= state.goal && state.scores[0] !== state.scores[1] ? 'complete' : 'review';
}
