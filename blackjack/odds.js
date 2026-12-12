import { advice, deckCount, ranks, total, value } from './game.js';

const cards = ranks.map(rank => ({rank}));
const values = cards.map(value);
const hitStand = ['hit','stand'];
export const trials = 12000;

export function countTag(rank) {
  if (['2','3','4','5','6'].includes(rank)) return 1;
  if (['7','8','9'].includes(rank)) return 0;
  return -1;
}

export function countShoe(exposed, cardsRemaining) {
  const running = exposed.reduce((sum,count,index) => sum + count * countTag(ranks[index]),0);
  const decks = cardsRemaining / 52;
  const trueCount = decks ? running / decks : 0;
  const trend = trueCount >= 1 ? 'warm' : trueCount <= -1 ? 'cool' : 'balanced';
  return { running, decks, trueCount, trend };
}

function randomFrom(seed) {
  return () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function draw(pool, random, excluded = 0) {
  let size = 0;
  for (let index = 0; index < cards.length; index++) {
    if (values[index] !== excluded) size += pool[index];
  }
  let choice = random() * size;
  for (let index = 0; index < cards.length; index++) {
    if (values[index] === excluded) continue;
    choice -= pool[index];
    if (choice < 0) {
      pool[index]--;
      return cards[index];
    }
  }
  throw new Error('No eligible card in the simulated shoe');
}

function compare(player, dealer) {
  if (player > 21) return 'loss';
  if (dealer > 21 || player > dealer) return 'win';
  return player === dealer ? 'push' : 'loss';
}

function hitToFinish(hand, upcard, pool, random) {
  while (total(hand).number < 21 && advice(hand,upcard,hitStand).action === 'hit') {
    hand.push(draw(pool,random));
  }
}

function outcome(action, state, hole, remaining) {
  const { hand, upcard, bots, pending } = state;
  const pool = remaining.slice();
  const random = state.random;
  const player = hand.slice();
  if (action !== 'stand') player.push(draw(pool,random));
  if (action === 'hit') hitToFinish(player,upcard,pool,random);
  const number = total(player).number;
  if (number > 21) return 'loss';

  for (const card of pending) {
    const splitHand = [card,draw(pool,random)];
    if (card.rank !== 'A') hitToFinish(splitHand,upcard,pool,random);
  }
  for (const bot of bots) hitToFinish(bot.slice(),upcard,pool,random);
  const dealer = [upcard,hole];
  while (total(dealer).number < 17) dealer.push(draw(pool,random));
  return compare(number,total(dealer).number);
}

export function estimateOdds({ exposed, hand, upcard, bots, pending, canDouble }, samples = trials) {
  const unseen = exposed.map(count => deckCount * 4 - count);
  const seed = [...exposed,...hand.map(card => ranks.indexOf(card.rank)),ranks.indexOf(upcard.rank)]
    .reduce((hash,rank) => Math.imul(hash ^ rank,16777619),2166136261);
  const random = randomFrom(seed);
  const state = { hand, upcard, bots, pending, random };
  const actions = canDouble ? ['stand','hit','double'] : ['stand','hit'];
  const results = actions.map(action => ({ action, win:0, push:0, loss:0 }));
  const upValue = value(upcard);
  // A live player decision means the dealer has already ruled out an opening blackjack.
  const excludedHoleValue = upValue === 11 ? 10 : upValue === 10 ? 11 : 0;
  for (let trial = 0; trial < samples; trial++) {
    const remaining = unseen.slice();
    const hole = draw(remaining,random,excludedHoleValue);
    for (const result of results) result[outcome(result.action,state,hole,remaining)]++;
  }
  return results;
}

export function roundPercentages(result, samples = trials) {
  const percentages = ['win','push','loss'].map(key => result[key] * 100 / samples);
  const rounded = percentages.map(Math.floor);
  const remainderOrder = [0,1,2].sort((a,b) => percentages[b] - rounded[b] - (percentages[a] - rounded[a]));
  const remainder = 100 - rounded.reduce((sum,value) => sum + value,0);
  for (const index of remainderOrder.slice(0,remainder)) rounded[index]++;
  return rounded;
}
