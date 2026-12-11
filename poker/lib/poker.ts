export const startStack = 200;
export const bigBlind = 5;
export const smallBlind = 2;
export const seatCounts = [3,4,5,6,7,8];
export const practiceNames = ['Maya','Theo','Iris','Jules','Nico','Rae','Sam','Kai'];
export type Blinds = readonly [number,number];
export type PotAward = {amount:number; winners:number[]; payouts:number[]};
export const streets = ['Preflop', 'Flop', 'Turn', 'River'];
export const ranks = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
export type Seat = {name:string; stack:number; cards:number[]; folded:boolean; paid:number; bet:number; acted:number; note:string};
export type Table = {seats:Seat[]; deck:number[]; board:number[]; dealer:number; turn:number; street:number; high:number; raise:number; hand:number; log:string[]; awards:string[]; showdown:boolean; blinds?:Blinds; pots?:PotAward[]; paidOut?:number[]; returned?:number};
export type HandRecord = {hand:number; log:string[]; awards:string[]; round?:string};
export type Action = 'fold'|'check'|'call'|'raise';

export function cardParts(card:number) {
  return {value:card % 13 + 2, suit:Math.floor(card / 13)};
}

function straightHigh(mask:number) {
  if (mask & (1 << 14)) mask |= 1 << 1;
  for (let top=14; top>=5; top--) {
    if (((mask >> (top-4)) & 31) === 31) return top;
  }
  return 0;
}

function highest(mask:number, count:number) {
  const values:number[] = [];
  for (let value=14; value>=2 && values.length<count; value--) {
    if (mask & (1 << value)) values.push(value);
  }
  return values;
}

export function compare(a:number[], b:number[]) {
  for (let i=0; i<Math.max(a.length,b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

export function evaluate(cards:number[]) {
  if (cards.length < 5) return [-1];
  const counts = new Uint8Array(15);
  const suits = [0,0,0,0];
  const suitCounts = [0,0,0,0];
  let mask = 0;
  for (const card of cards) {
    const value = card % 13 + 2;
    const suit = Math.floor(card / 13);
    counts[value]++;
    suits[suit] |= 1 << value;
    suitCounts[suit]++;
    mask |= 1 << value;
  }
  const flush = suitCounts.findIndex(count => count >= 5);
  if (flush >= 0) {
    const straightFlush = straightHigh(suits[flush]);
    return straightFlush ? [8,straightFlush] : [5,...highest(suits[flush],5)];
  }
  const pairs:number[] = [];
  let trips = 0;
  for (let value=14; value>=2; value--) {
    if (counts[value] === 4) return [7,value,...highest(mask ^ (1 << value),1)];
    if (counts[value] === 3 && !trips) trips = value;
    else if (counts[value] >= 2) pairs.push(value);
  }
  if (trips && pairs.length) return [6,trips,pairs[0]];
  const straight = straightHigh(mask);
  if (straight) return [4,straight];
  if (trips) return [3,trips,...highest(mask ^ (1 << trips),2)];
  if (pairs.length >= 2) return [2,...pairs.slice(0,2),...highest(mask ^ (1 << pairs[0]) ^ (1 << pairs[1]),1)];
  if (pairs.length) return [1,pairs[0],...highest(mask ^ (1 << pairs[0]),3)];
  return [0,...highest(mask,5)];
}

export function bestFive(board:number[], hole:number[]) {
  const cards = [...board,...hole];
  if (cards.length < 5) return [];
  const target = evaluate(cards);
  for (let i=0;i<cards.length-4;i++) {
    for (let j=i+1;j<cards.length-3;j++) {
      for (let k=j+1;k<cards.length-2;k++) {
        for (let l=k+1;l<cards.length-1;l++) {
          for (let m=l+1;m<cards.length;m++) {
            const five = [cards[i],cards[j],cards[k],cards[l],cards[m]];
            if (compare(evaluate(five),target)===0) return five;
          }
        }
      }
    }
  }
  return [];
}

function shuffledDeck() {
  const deck = Array.from({length:52}, (_,i) => i);
  const roll = new Uint32Array(1);
  for (let i=51; i>0; i--) {
    const limit = 4294967296 - (4294967296 % (i+1));
    do { crypto.getRandomValues(roll); } while (roll[0] >= limit);
    const j = roll[0] % (i+1);
    [deck[i],deck[j]] = [deck[j],deck[i]];
  }
  return deck;
}

const next = (table:Table, i:number) => (i+1) % table.seats.length;
const ordered = (table:Table, after:number) => table.seats.map((_,i) => (after+i+1)%table.seats.length);
const live = (table:Table) => table.seats.map((_,i) => i).filter(i => !table.seats[i].folded);
export const pot = (table:Table) => table.seats.reduce((sum,seat) => sum+seat.paid,0);

export function completedHand(table:Table, round?:string):HandRecord {
  return {hand:table.hand, log:table.log, awards:table.awards, round};
}

function record(table:Table, entry:string) {
  table.log.unshift(entry);
}

function pay(seat:Seat, amount:number) {
  const chips = Math.min(amount,seat.stack);
  seat.stack -= chips;
  seat.bet += chips;
  seat.paid += chips;
  return chips;
}

export function deal(names:string[], previous?:Table, blinds:Blinds=[smallBlind,bigBlind]):Table {
  const [small,big] = blinds;
  const dealer = previous ? next(previous,previous.dealer) : 0;
  const table:Table = {
    seats:names.map((name,i) => ({name, stack:previous?.seats[i].stack || startStack, cards:[], folded:false, paid:0, bet:0, acted:-1, note:''})),
    deck:shuffledDeck(), board:[], dealer, turn:-1, street:0, high:big, raise:big, blinds,
    hand:(previous?.hand ?? 0)+1, log:[], awards:[], showdown:false
  };
  for (let round=0; round<2; round++) {
    for (const index of ordered(table,dealer)) table.seats[index].cards.push(table.deck.pop()!);
  }
  if (previous) previous.seats.filter(s => s.stack === 0).forEach(s => record(table,`${s.name} reloaded $200 in practice chips.`));
  const sb = names.length === 2 ? dealer : next(table,dealer);
  const bb = next(table,sb);
  for (const [index,amount,label] of [[sb,small,'small blind'],[bb,big,'big blind']] as const) {
    const seat = table.seats[index];
    seat.note = `$${pay(seat,amount)} ${label}`;
    record(table,`${seat.name} posts ${seat.note}.`);
  }
  advance(table,bb);
  return table;
}

export function options(table:Table, index:number) {
  const seat = table.seats[index];
  const owed = Math.max(0,table.high-seat.bet);
  const max = seat.bet+seat.stack;
  const min = Math.min(max,table.high+table.raise);
  const reopened = seat.acted < 0 || table.high-seat.acted >= table.raise;
  const opponentCanCall = table.seats.some((other,i) => i !== index && !other.folded && other.stack+other.bet > table.high && other.stack > 0);
  return {owed, call:Math.min(owed,seat.stack), min,max, canRaise:reopened && max > table.high && opponentCanCall};
}

export function act(table:Table,index:number,action:Action,target?:number) {
  if (table.turn !== index || table.awards.length) throw new Error('Wait for your turn.');
  const seat = table.seats[index];
  const legal = options(table,index);
  switch (action) {
    case 'fold':
      seat.folded = true;
      seat.note = 'Folds';
      break;
    case 'check':
      if (legal.owed) throw new Error('Match the bet to stay in the hand.');
      seat.note = 'Checks';
      break;
    case 'call':
      if (!legal.owed) throw new Error('You can check here.');
      seat.note = `Calls $${pay(seat,legal.call)}`;
      break;
    case 'raise': {
      if (!legal.canRaise || typeof target !== 'number' || !Number.isSafeInteger(target) || target < legal.min || target > legal.max) {
        throw new Error('Choose a valid bet or raise amount.');
      }
      const oldHigh = table.high;
      pay(seat,target-seat.bet);
      if (target-oldHigh >= table.raise) table.raise = target-oldHigh;
      table.high = target;
      seat.note = oldHigh ? `Raises to $${target}` : `Bets $${target}`;
      break;
    }
    default: throw new Error('Choose a poker action.');
  }
  seat.acted = table.high;
  if (!seat.stack && !seat.folded) seat.note += ' · All-in';
  record(table,`${seat.name} ${seat.note.toLowerCase()}.`);
  advance(table,index);
}

function advance(table:Table, after:number) {
  const contenders = live(table);
  if (contenders.length === 1) {
    finish(table,contenders);
    return;
  }
  const funded = contenders.filter(i => table.seats[i].stack > 0);
  const highestPosted = Math.max(...table.seats.map(s => s.bet));
  if (funded.length <= 1) {
    if (funded.length === 1 && table.seats[funded[0]].bet < highestPosted) {
      table.high = highestPosted;
      table.turn = funded[0];
      return;
    }
    while (table.board.length < 5) reveal(table);
    finish(table,contenders);
    return;
  }
  const pending = ordered(table,after).find(i => funded.includes(i) && (table.seats[i].acted < 0 || table.seats[i].bet < table.high));
  if (pending !== undefined) {
    table.turn = pending;
    return;
  }
  if (table.street === 3) {
    finish(table,contenders);
    return;
  }
  reveal(table);
  table.high = 0;
  table.raise = table.blinds?.[1] ?? bigBlind;
  for (const seat of table.seats) {
    seat.bet = 0;
    seat.acted = -1;
    if (!seat.folded && seat.stack) seat.note = '';
  }
  advance(table,table.dealer);
}

function reveal(table:Table) {
  table.street++;
  table.deck.pop();
  const count = table.street === 1 ? 3 : 1;
  const cards = Array.from({length:count},()=>table.deck.pop()!);
  table.board.push(...cards);
  const labels = cards.map(card=>{
    const {value,suit} = cardParts(card);
    const face = ['J','Q','K','A'][value-11] ?? value;
    return `${face}${['♠','♥','♣','♦'][suit]}`;
  }).join(' ');
  record(table,`The ${streets[table.street].toLowerCase()} is dealt · ${labels}.`);
}

function finish(table:Table, contenders:number[]) {
  table.turn = -1;
  table.showdown = contenders.length > 1;
  const scores = table.seats.map((seat,i) => table.showdown && contenders.includes(i) ? evaluate([...seat.cards,...table.board]) : [-1]);
  const payouts = table.seats.map(() => 0);
  const pots:PotAward[] = [];
  const slices:{amount:number; eligible:number[]}[] = [];
  const levels = [...new Set(table.seats.map(s => s.paid).filter(Boolean))].sort((a,b) => a-b);
  let previous = 0;
  table.returned = 0;
  for (const level of levels) {
    const contributors = ordered(table,table.dealer).filter(i => table.seats[i].paid >= level);
    const amount = (level-previous)*contributors.length;
    previous = level;
    if (contributors.length === 1) {
      const seat = table.seats[contributors[0]];
      seat.stack += amount;
      table.returned += amount;
      record(table,`$${amount} in uncalled chips returned to ${seat.name}.`);
      continue;
    }
    const eligible = contributors.filter(i => contenders.includes(i));
    const last = slices.at(-1);
    if (last && (!eligible.length || last.eligible.join() === eligible.join())) last.amount += amount;
    else slices.push({amount,eligible:eligible.length ? eligible : contenders});
  }
  for (const {amount,eligible} of slices) {
    const best = eligible.reduce((a,b) => compare(scores[a],scores[b]) >= 0 ? a : b);
    const winners = eligible.filter(i => compare(scores[i],scores[best]) === 0);
    const shares = winners.map((i,place) => {
      const share = Math.floor(amount/winners.length) + Number(place < amount%winners.length);
      payouts[i] += share;
      return share;
    });
    pots.push({amount,winners,payouts:shares});
  }
  for (const [i,award] of pots.entries()) {
    const label = i === 0 ? 'Main pot' : `Side pot ${i}`;
    if (award.winners.length > 1) {
      const shares = award.winners.map((seat,j) => `${table.seats[seat].name} $${award.payouts[j]}`).join(', ');
      record(table,`${label} split · ${shares}.`);
    } else if (pots.length > 1) {
      record(table,`${table.seats[award.winners[0]].name} wins the $${award.amount} ${label.toLowerCase()}.`);
    }
  }
  table.pots = pots;
  table.paidOut = payouts;
  payouts.forEach((amount,i) => {
    if (!amount) return;
    table.seats[i].stack += amount;
    table.awards.push(`${table.seats[i].name} wins $${amount}${table.showdown ? ` · ${ranks[scores[i][0]]}` : ' · Everyone else folded'}`);
  });
  for (const award of table.awards) record(table,award);
}

export const difficultyNames = ['Mark','Rookie','Casual','Balanced','Sharp','Expert','Shark'];
export const defaultDifficulty = 3;

export function playBot(table:Table, difficulty=defaultDifficulty, stage=0) {
  const index = table.turn;
  const seat = table.seats[index];
  const legal = options(table,index);
  const [a,b] = seat.cards.map(cardParts);
  const category = evaluate([...seat.cards,...table.board])[0];
  const big = table.blinds?.[1] ?? bigBlind;
  const strong = table.street ? category >= 2 : a.value === b.value || (a.value >= 11 && b.value >= 11);
  const weak = table.street ? category < 1 : a.value !== b.value && a.value+b.value < 19;
  const aggression = [.025,.04,.055,.075,.095,.115,.14][difficulty] + stage*.035;
  const valueRaise = [.25,.31,.38,.45,.50,.55,.61][difficulty] + stage*.055;
  const roll = Math.random();
  if (legal.canRaise && roll < (strong ? valueRaise : aggression)) {
    const extra = roll < (strong ? valueRaise*.52 : aggression*.4) ? big*(1+Number(difficulty>=5 || stage>=2)) : 0;
    act(table,index,'raise',Math.min(legal.max,legal.min+extra));
  } else if (legal.owed) {
    const pressure = legal.call / Math.max(1,seat.stack);
    const foldChance = weak ? .25 + pressure*.45 : strong ? .015 : .08 + pressure*.32;
    const adjustment = strong ? 0 : [.12,.085,.05,.025,.015,.005,0][difficulty];
    act(table,index,legal.call >= big && roll > 1-Math.min(.92,foldChance+adjustment) ? 'fold' : 'call');
  } else {
    act(table,index,'check');
  }
}

export function visibleTable(table:Table, index:number):Table {
  return {...table, deck:[], seats:table.seats.map((seat,i) => ({
    ...seat, cards:i === index || (table.showdown && !seat.folded) ? seat.cards : []
  }))};
}
