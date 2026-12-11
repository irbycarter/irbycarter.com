import { compare, evaluate, type Table, type Action } from './poker';

export type Odds = {win:number; tie:number; lose:number; equity:number; trials:number; exact:boolean};
export type Decision = {action:Action; hand:number; street:number; call:number; price:number; opponents:number; odds:Odds; made:number};

export function showdownOdds(cards:number[], board:number[], opponents:number):Odds {
  const remaining = Array.from({length:52},(_,i)=>i).filter(card=>!cards.includes(card) && !board.includes(card));
  const needed = 5-board.length;
  let win=0, tie=0, lose=0, equity=0;
  function count(runout:number[], holeCards:number[]) {
    const hero = evaluate([...cards,...runout]);
    let tied = 0;
    for (let i=0; i<opponents; i++) {
      const score = evaluate([...runout,holeCards[2*i],holeCards[2*i+1]]);
      const result = compare(hero,score);
      if (result < 0) { lose++; return; }
      if (result === 0) tied++;
    }
    if (tied) tie++;
    else win++;
    equity += 1/(tied+1);
  }

  const exact = needed===0 && opponents===1;
  if (exact) {
    for (let i=0; i<remaining.length; i++) {
      for (let j=i+1; j<remaining.length; j++) count(board,[remaining[i],remaining[j]]);
    }
  } else {
    const drawn = needed + 2*opponents;
    for (let trial=0; trial<2400; trial++) {
      for (let i=0; i<drawn; i++) {
        const j = i+Math.floor(Math.random()*(remaining.length-i));
        [remaining[i],remaining[j]] = [remaining[j],remaining[i]];
      }
      count([...board,...remaining.slice(0,needed)],remaining.slice(needed,drawn));
    }
  }
  const trials = win+tie+lose;
  return {win:win/trials,tie:tie/trials,lose:lose/trials,equity:equity/trials,trials,exact};
}

export function callPrice(table:Table, seat:number, call:number) {
  const cap = table.seats[seat].paid+call;
  const eligiblePot = table.seats.reduce((sum,other)=>sum+Math.min(other.paid,cap),0);
  return {eligiblePot, threshold:call ? call/(eligiblePot+call) : 0};
}

function bettingCue(street:number, opponents:number) {
  if (opponents>1) return 'Be more selective if a raise already has a caller.';
  if (street===0) return 'A re-raise deserves more caution than an opening raise.';
  if (street===3) return 'With one pair, be wary of a big river bet when a third card of one suit lands.';
  return 'One pair can call a small bet more comfortably than a big raise.';
}

export function review(decision:Decision|undefined, folded:boolean) {
  if (!decision) return 'Compare your best five cards with the winner’s. With the same pair, a higher kicker can decide it.';
  const {action,call,price,opponents,odds,made,street} = decision;
  const edge = odds.equity-price;
  const priceRead = `Calling $${call} needed ${Math.round(price*100)}% equity at showdown. You had about ${Math.round(odds.equity*100)}% against random cards.`;
  if (action==='fold') {
    if (!call) return 'Checking was free and would have let you see what happened next.';
    if (edge > .15) return `${priceRead} A call was worth considering. ${bettingCue(street,opponents)}`;
    if (edge < -.04) return `${priceRead} Folding saved chips here.`;
    return `${priceRead} It was close. ${bettingCue(street,opponents)}`;
  }
  if (action==='call' && edge < -.06) return `${priceRead} A fold was worth considering at that price.`;
  if (street>=1 && action==='check' && odds.equity>.57 && !folded) return 'You had a strong hand against random cards. Consider a small bet if a weaker pair could call.';
  if (street>=1 && opponents===1 && made<1 && (action==='check' || action==='raise')) return 'A bluff can work against one opponent. For example, a third card of one suit can put pressure on a lone pair.';
  if (action==='raise') return 'Before raising for value, name one weaker hand that would call. If you can’t, a smaller bet or a check may work better.';
  return 'A good decision can still lose. When you face a similar bet, compare the cost to call with the pot you could win.';
}
