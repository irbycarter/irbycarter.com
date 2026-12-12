export const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const suits = ['♠','♥','♦','♣'];
const botNames = ['Maya','Iris','Theo','Nico'];
export const labels = { hit:'Hit', stand:'Stand', double:'Double', split:'Split' };
export const startingBank = 1000;
export const deckCount = 6;

export function shoe(random = Math.random) {
  const cards = Array.from({length:deckCount}, () => suits.flatMap(suit => ranks.map(rank => ({rank,suit})))).flat();
  for (let index = cards.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [cards[index], cards[other]] = [cards[other], cards[index]];
  }
  return cards;
}

export function value(card) {
  return card.rank === 'A' ? 11 : Math.min(10, ranks.indexOf(card.rank) + 1);
}

export function total(cards) {
  const hard = cards.reduce((sum, card) => sum + (card.rank === 'A' ? 1 : value(card)), 0);
  const soft = hard + 10 <= 21 && cards.some(card => card.rank === 'A');
  return { number: hard + (soft ? 10 : 0), soft };
}

export function natural(hand) {
  return !hand.fromSplit && hand.cards.length === 2 && total(hand.cards).number === 21;
}

function hand(wager, cards = [], fromSplit = false) {
  return { cards, wager, fromSplit, done:false };
}

function expose(table, card) {
  table.exposed[ranks.indexOf(card.rank)]++;
}

function draw(table, visible = true) {
  const card = table.shoe.pop();
  if (visible) expose(table,card);
  return card;
}

export function restoreExposure(table) {
  if (Array.isArray(table.exposed)) return;
  // Older saves lack a ledger. All removed cards were exposed except the live hole card.
  table.exposed = ranks.map(() => 4 * deckCount);
  for (const card of table.shoe) table.exposed[ranks.indexOf(card.rank)]--;
  if (table.phase === 'play') table.exposed[ranks.indexOf(table.dealer[1].rank)]--;
}

export function newTable(count = 2) {
  return {
    bank:startingBank, shoe:shoe(), exposed:ranks.map(() => 0), shoeNumber:1,
    round:0, phase:'bet', bots:[], history:[], count
  };
}

export function legalActions(table) {
  if (table.phase !== 'play') return [];
  const current = table.hands[table.active];
  const actions = ['hit', 'stand'];
  if (current.cards.length === 2 && table.bank >= current.wager) {
    actions.push('double');
    if (table.hands.length < 4 && current.cards[0].rank === current.cards[1].rank) actions.push('split');
  }
  return actions;
}

export function advice(cards, dealerCard, actions) {
  const { number, soft } = total(cards);
  const up = value(dealerCard);
  const rank = cards[0].rank;
  const choose = (action, reason) => ({action, reason});
  const between = (low, high) => up >= low && up <= high;
  const double = (reason, fallback = 'hit') => actions.includes('double')
    ? choose('double', reason)
    : choose(fallback, fallback === 'stand'
      ? 'Keep your soft 18 against this upcard when doubling is unavailable.'
      : 'This is a good drawing hand. Take a card when doubling is unavailable.');
  if (actions.includes('split')) {
    if (rank === 'A') return choose('split','Each ace gives you a fresh chance to draw a ten-value card.');
    if (rank === '8') return choose('split','Two hands starting at 8 give you better prospects than a hard 16.');
    if (rank === '9' && (between(2,6) || between(8,9))) return choose('split','Two starting 9s are stronger against this upcard than keeping 18.');
    if ((['2','3','7'].includes(rank) && between(2,7)) ||
        (rank === '6' && between(2,6)) || (rank === '4' && between(5,6))) {
      return choose('split','This upcard favors splitting and developing two hands, with doubling available after the split.');
    }
  }
  if (soft) {
    if (number >= 19) return choose('stand','Your soft total is already strong enough to keep.');
    if (number === 18) {
      if (between(3,6)) return double('Your flexible 18 is a good doubling hand against this upcard.','stand');
      if (between(2,8)) return choose('stand','Soft 18 is strong enough to keep against this upcard.');
      return choose('hit','The dealer’s upcard can readily make a stronger total. Your ace makes a hit safe here.');
    }
    const low = number === 17 ? 3 : number >= 15 ? 4 : 5;
    if (between(low,6)) return double('Your ace keeps the hand flexible against a weak dealer upcard.');
    return choose('hit','Your ace can count as 1, so you can draw without busting on this card.');
  }
  if (number >= 17) return choose('stand','Keep your made total. A hit carries too much bust risk.');
  if ((number === 11 && up !== 11) || (number === 10 && up <= 9) || (number === 9 && between(3,6))) {
    return double('One card can give you a strong final total against this dealer upcard.');
  }
  if ((number >= 13 && between(2,6)) || (number === 12 && between(4,6))) {
    return choose('stand','Let the dealer draw against a weak upcard. Your own hit can bust this hand.');
  }
  return choose('hit', number < 12
    ? 'One more card cannot bust this total.'
    : 'The dealer can make a strong hand from this upcard, so try to improve your total.');
}

export function deal(table, wager) {
  if (table.phase === 'play' || wager < 5 || wager > table.bank || !Number.isSafeInteger(wager)) return false;
  if (table.shoe.length <= 125) {
    table.shoe = shoe();
    table.exposed.fill(0);
    table.shoeNumber++;
  }
  table.openingBank = table.bank;
  table.round++;
  table.bank -= wager;
  table.hands = [hand(wager)];
  table.bots = botNames.slice(0,table.count).map(name => ({name, hand:hand(25)}));
  table.dealer = [];
  table.active = 0;
  table.review = [];
  table.phase = 'play';
  for (let pass = 0; pass < 2; pass++) {
    for (const bot of table.bots) bot.hand.cards.push(draw(table));
    table.hands[0].cards.push(draw(table));
    table.dealer.push(draw(table,pass === 0));
  }
  if (natural(table.hands[0]) || natural({cards:table.dealer})) finish(table);
  return true;
}

export function play(table, action) {
  const actions = legalActions(table);
  if (!actions.includes(action)) return false;
  const current = table.hands[table.active];
  const { action: ideal, reason } = advice(current.cards,table.dealer[0],actions);
  const { number, soft } = total(current.cards);
  table.review.push({ action, ideal, reason, hand: `${soft ? 'soft ' : ''}${number}`, up:table.dealer[0].rank });
  if (action === 'split') {
    table.bank -= current.wager;
    const [first, second] = current.cards;
    const leftHand = hand(current.wager,[first,draw(table)],true);
    const rightHand = hand(current.wager,[second],true);
    leftHand.done = first.rank === 'A' || total(leftHand.cards).number === 21;
    table.hands.splice(table.active,1,leftHand,rightHand);
  } else {
    if (action === 'double') {
      table.bank -= current.wager;
      current.wager *= 2;
    }
    if (action !== 'stand') current.cards.push(draw(table));
    current.done = action !== 'hit' || total(current.cards).number >= 21;
  }
  while (table.hands[table.active]?.done) {
    table.active++;
    const next = table.hands[table.active];
    if (next?.cards.length === 1) {
      next.cards.push(draw(table));
      next.done = next.cards[0].rank === 'A' || total(next.cards).number === 21;
    }
  }
  if (table.active === table.hands.length) finish(table);
  return true;
}

function finish(table) {
  const dealerBlackjack = natural({cards:table.dealer});
  table.dealerSkipped = false;
  expose(table,table.dealer[1]);
  if (!dealerBlackjack) {
    for (const bot of table.bots) {
      const cards = bot.hand.cards;
      while (total(cards).number < 21 && advice(cards,table.dealer[0],['hit','stand']).action === 'hit') {
        cards.push(draw(table));
      }
    }
    const players = [...table.hands, ...table.bots.map(bot => bot.hand)];
    if (players.some(entry => !natural(entry) && total(entry.cards).number <= 21)) {
      while (total(table.dealer).number < 17) table.dealer.push(draw(table));
    } else {
      table.dealerSkipped = true;
    }
  }
  for (const entry of [...table.hands, ...table.bots.map(bot => bot.hand)]) {
    const player = total(entry.cards).number;
    const dealer = total(table.dealer).number;
    if (player > 21) entry.result = 'Bust';
    else if (natural(entry)) entry.result = dealerBlackjack ? 'Push' : 'Blackjack';
    else if (dealerBlackjack) entry.result = 'Loss';
    else if (dealer > 21 || player > dealer) entry.result = 'Win';
    else entry.result = player === dealer ? 'Push' : 'Loss';
  }
  const multipliers = { Blackjack:2.5, Win:2, Push:1, Loss:0, Bust:0 };
  table.bank += table.hands.reduce((sum, entry) => sum + entry.wager * multipliers[entry.result],0);
  table.net = table.bank - table.openingBank;
  table.phase = 'done';
  table.history.unshift({round:table.round, net:table.net, results:table.hands.map(entry => entry.result)});
  table.history.length = Math.min(30,table.history.length);
}
